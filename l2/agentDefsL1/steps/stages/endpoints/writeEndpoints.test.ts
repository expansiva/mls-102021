/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { writeEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FROTA = path.join(HERE, 'fixtures', 'frota');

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

function parseDefinition(content: string): unknown {
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  return JSON.parse(content.slice(start, end + 1));
}

void test('frota fixture: one endpoint def per page, a valid authority map, stable text', async () => {
  const files = readTree(FROTA);
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/') || file.path.endsWith('/access.defs.ts'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  const written = writeEndpointFiles(inventory.moduleName, plan, inventory.grants, stage1, stage2);
  const again = writeEndpointFiles(inventory.moduleName, plan, inventory.grants, stage1, stage2);
  assert.deepEqual(again.map(file => file.content), written.map(file => file.content));

  const pages = [...new Set(plan.routes.map(route => route.pageId))].sort();
  const paths = written.map(file => file.path).sort();
  assert.deepEqual(paths, [...pages.map(page => `layer_1_external/http_controllers/${page}.defs.ts`), 'layer_1_external/auth/authorityMap.defs.ts'].sort());

  for (const file of written) {
    assert.match(file.content, new RegExp(`/// <mls fileReference="_\\d+_/l1/${inventory.moduleName}/${file.path}"`));
    const source = file.content.replace(/ as const;/g, ';');
    const loaded = await import(`data:text/javascript,${encodeURIComponent(source)}`);
    assert.deepEqual(loaded.definition, parseDefinition(file.content));
    if (!file.path.endsWith('authorityMap.defs.ts')) {
      assert.deepEqual(validateL1Endpoint(loaded.definition), []);
      for (const route of loaded.definition.routes) {
        assert.equal(route.status, 'needs');
        assert.deepEqual(route.calls, []);
        assert.deepEqual(route.authority, []);
        assert.deepEqual(route.gaps, []);
      }
    }
  }

  const map = written.find(file => file.path.endsWith('authorityMap.defs.ts'));
  assert.ok(map);
  const mapDef = parseDefinition(map.content) as { artifactType: string; data: { entries: Array<{ grantId: string; actorRef: string }> } };
  assert.equal(mapDef.artifactType, 'authorityMap');
  assert.deepEqual(mapDef.data.entries.map(entry => entry.grantId), [...mapDef.data.entries.map(entry => entry.grantId)].sort());
  assert.deepEqual(mapDef.data.entries.map(entry => `${entry.grantId}:${entry.actorRef}`), inventory.grants.map(grant => `${grant.grantId}:${grant.actorRef}`).sort(), 'one entry per grant of the module, with its own actor');
  assert.equal(mapDef.data.entries.length, inventory.grants.length);
});

void test('a module without an access file still maps the grants named on its routes', () => {
  const stage1: StageUsecaseSourceFile[] = [{ path: 'l1/bins/layer_3_domain/entities/Bin.defs.ts', text: '/// <mls fileReference="_9_/l1/bins/layer_3_domain/entities/Bin.defs.ts" enhancement="_blank"/>\n' }];
  const plan = {
    routes: [{
      pageId: 'desk',
      routeId: 'bins.desk.list',
      kind: 'qry' as const,
      actors: ['clerk'],
      access: { actors: ['clerk'], grants: ['seeBins'], scope: 'organization' },
      requests: [{
        needId: 'desk.list#list:Bin',
        entity: 'Bin',
        slice: 'list' as const,
        purpose: 'List bins.',
        params: [{ name: 'page', type: 'number', from: 'input.page', dest: 'paging' as const }],
        wants: ['rows[].id'],
        writes: false,
        rules: [],
        interpretations: [],
        paging: { page: 'input.page', pageSize: 'input.pageSize', leaves: ['hasMore'] },
      }],
      divergences: [],
    }],
  };
  const written = writeEndpointFiles('bins', plan, [{ grantId: 'seeBins', actorRef: 'clerk' }], stage1, []);
  assert.equal(written.length, 2);
  const map = parseDefinition(written[1].content) as { data: { entries: unknown[] } };
  assert.deepEqual(map.data.entries, [{ grantId: 'seeBins', actorRef: 'clerk' }]);
  const endpoint = parseDefinition(written[0].content);
  assert.deepEqual(validateL1Endpoint(endpoint), []);
});
