/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { businessCatalog, internalsOf } from '/_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.js';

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
      out.push({ path: path.relative(root, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

void test('business catalog keeps use cases on disk and drops scopes and rule use cases', () => {
  const usecase = {
    artifactType: 'l1Usecase',
    usecaseId: 'listItems',
    purpose: 'list the items the actor may see',
    input: { code: { type: 'string', required: false } },
    output: { rows: { type: 'ItemRow[]' } },
    reads: [{ entity: 'Item' }],
    serves: [{ endpoint: 'home.open', needId: 'home.open#list:Item', args: {} }],
  };
  const files = [
    { path: 'layer_2_application/usecases/listItems.defs.ts', text: `export const definition = ${JSON.stringify(usecase)} as const;\n` },
    { path: 'layer_2_application/usecases/scopes/keepOwn.defs.ts', text: `export const definition = ${JSON.stringify({ artifactType: 'l1Usecase', usecaseId: 'keepOwn' })} as const;\n` },
    { path: 'layer_2_application/usecases/keepLabel.defs.ts', text: `export const definition = ${JSON.stringify({ artifactType: 'l1RuleUsecase', name: 'keepLabel' })} as const;\n` },
  ];
  const catalog = businessCatalog(files);
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0]?.name, 'listItems');
  assert.deepEqual(catalog[0]?.origin, ['home.open#list:Item']);
  assert.equal(catalog[0]?.entity, 'Item');
  assert.equal(catalog[0]?.input, 'code?: string');
  assert.equal(catalog[0]?.output, 'rows: ItemRow[]');
});

void test('the endpoint fixture declares two scopes and no rule internal without a derived def; a derived def that lists a rule adds it', () => {
  const files = readTree(FROTA);
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plain = internalsOf(inventory, stage1, stage2);
  const scopes = plain.filter(item => item.kind === 'scope');
  assert.equal(scopes.length, 2);
  assert.equal(plain.filter(item => item.kind === 'rule').length, 0);
  assert.ok(scopes.every(item => item.input.startsWith('records:') && item.output.startsWith('visible:')));
  const ruleId = 'quilometragemAtualIgualKmPainelAbastecimentoMaisRecente';
  assert.ok(inventory.rules.some(rule => rule.ruleId === ruleId && rule.text !== ''));
  const derivedDef = { path: 'l1/x/layer_3_domain/derived/Veiculo.defs.ts', text: `export const definition = ${JSON.stringify({ artifactType: 'l1Derived', entityId: 'Veiculo', fields: [{ field: 'quilometragemAtual', rules: [ruleId] }] })} as const;\n` };
  const withDerived = internalsOf(inventory, [...stage1, derivedDef], stage2);
  const rules = withDerived.filter(item => item.kind === 'rule');
  assert.deepEqual(rules.map(item => item.name), [ruleId]);
  assert.ok(rules[0]?.purpose.length);
});
