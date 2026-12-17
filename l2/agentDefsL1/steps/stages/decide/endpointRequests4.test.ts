/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { writeEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.js';
import { readEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FROTA = path.join(HERE, '../endpoints/fixtures/frota');

function readTree(root: string): DefsFile[] {
  const out: DefsFile[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      const rel = path.relative(root, full).split(path.sep).join('/');
      out.push({ path: rel, text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

void test('a def that omits the optional fields is read as empty', () => {
  const text = `export const definition = ${JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: [{ route: 'home.open', kind: 'qry', needs: [{ needId: 'home.open#list:Item' }] }],
  })} as const;\n`;
  const [request] = readEndpointRequests([{ path: 'layer_1_external/http_controllers/home.defs.ts', text }]);
  assert.equal(request?.key, 'home.open#list:Item');
  assert.equal(request?.routeId, 'home.open');
  assert.equal(request?.kind, 'qry');
  assert.deepEqual(request?.wants, []);
  assert.deepEqual(request?.params, []);
  assert.deepEqual(request?.rules, []);
  assert.deepEqual(request?.candidateRules, []);
  assert.deepEqual(request?.computed, []);
  assert.deepEqual(request?.mustCall, []);
  assert.equal(request?.purpose, '');
  assert.deepEqual(request?.gaps, []);
});

void test('filter fields written on the need are copied onto the parameter', () => {
  const text = `export const definition = ${JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: [{
      route: 'home.open',
      kind: 'qry',
      gaps: [{ what: 'missing order', basedOn: ['order'], cause: 'gap' }],
      needs: [{
        needId: 'home.open#list:Item',
        entity: 'Item',
        slice: 'list',
        purpose: 'list items',
        params: [{ name: 'code', type: 'string', dest: 'filter' }],
        filters: [{ param: 'code', fields: ['label'], how: 'the text is contained in the label' }],
        wants: ['label'],
        rules: ['keepLabel'],
        candidateRules: ['keepLabel'],
        mustCall: [],
      }],
    }],
  })} as const;\n`;
  const [request] = readEndpointRequests([{ path: 'layer_1_external/http_controllers/home.defs.ts', text }]);
  assert.equal(request?.entity, 'Item');
  assert.equal(request?.slice, 'list');
  assert.deepEqual(request?.params[0], { name: 'code', type: 'string', dest: 'filter', path: '', fields: ['label'], how: 'the text is contained in the label' });
  assert.deepEqual(request?.gaps.map(gap => gap.what), ['missing order']);
});

void test('stage 4 does not carry interpretations written on the endpoint', () => {
  const text = `export const definition = ${JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: [{
      route: 'home.open',
      kind: 'qry',
      needs: [{
        needId: 'home.open#list:Item',
        interpretations: [{ reading: 'the latest row wins', basedOn: ['kept'], cause: 'ambiguity.kept' }],
      }],
    }],
  })} as const;\n`;
  const [request] = readEndpointRequests([{ path: 'layer_1_external/http_controllers/home.defs.ts', text }]);
  assert.deepEqual(request?.interpretations, []);
});

void test('the endpoint fixture yields one request per need the writer emitted', () => {
  const files = readTree(FROTA);
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  const written = writeEndpointFiles(inventory.moduleName, plan, inventory.grants, stage1, stage2);
  const requests = readEndpointRequests(written.map(file => ({ path: file.path, text: file.content })));
  const expected = plan.routes.flatMap(route => route.requests.map(need => need.needId));
  assert.equal(requests.length, 24);
  assert.deepEqual(requests.map(item => item.key), expected);
  assert.ok(requests.every(item => item.routeId.length > 0 && item.kind !== ''));
});
