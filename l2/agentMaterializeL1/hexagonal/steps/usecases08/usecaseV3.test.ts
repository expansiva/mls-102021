/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecaseV3.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { loadUsecaseDefs } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import { emitStageUsecaseFile, stageEntitiesOf, usesMoney, type StageUsecaseDef } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

const PROJECT = 102096;
const MODULE = 'shelf';
const ref = `${MODULE}/layer_2_application/usecases/ViewItem.defs.ts`;

const TYPES = `import type { Item } from '/_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/Item.js';

export type Money = string;

export interface ItemRow extends Item {
  state: "Active" | "Inactive";
  total: Money;
}

export interface ViewItemOutput {
  rows: ItemRow[];
}`;

const definition = (patch: Record<string, unknown> = {}): Record<string, unknown> => ({
  schemaVersion: '2026-12-22-l1-usecase-v3', artifactType: 'l1Usecase', name: 'ViewItem', description: 'View the items.',
  input: [{ name: 'state', type: '"Active" | "Inactive"', required: false }], output: 'ViewItemOutput',
  reads: [{ port: 'ItemPort', function: 'list', args: [] }], writes: [], rules: [], access: [], gaps: [], errors: [], events: [], transaction: false,
  ...patch,
});

const file = (types: string, patch: Record<string, unknown> = {}): string =>
  `/// <mls fileReference="_${PROJECT}_/l1/${ref}" enhancement="_blank"/>\n\n${types}\n\nexport const definition = ${JSON.stringify(definition(patch), null, 2)} as const;\n`;

async function load(text: string): Promise<{ def: StageUsecaseDef; hash: string }> {
  const found = (await loadUsecaseDefs(memoryIo({ [ref]: text }), MODULE)).defs.get('ViewItem');
  assert.ok(found);
  return found as { def: StageUsecaseDef; hash: string };
}

void test('d1_547 s1: a v3 def gives a head with its interfaces, and a body with moneySum compiles', async () => {
  const { def } = await load(file(TYPES));
  assert.deepEqual(stageEntitiesOf(def, { ItemPort: 'Item' }), ['Item']);
  assert.equal(usesMoney(def, {}), true);
  const source = emitStageUsecaseFile(def, PROJECT, MODULE, "  void ports;\n  void input;\n  const total: Money = moneySum(['1.10', '2.20'], moneyScale());\n  return { rows: [{ id: 'a', state: 'Active', total }] };", '', true);
  assert.equal(source.match(/import type \{ Item \}/gu)?.length, 1);
  assert.equal(source.match(/type Money =/gu)?.length, 1);
  assert.match(source, /Promise<ViewItemOutput>/u);
  const errors = compileUsecaseTree({
    project: PROJECT, moduleName: MODULE, usecaseRel: 'layer_2_application/usecases/ViewItem.ts', source,
    siblings: [
      { rel: 'layer_3_domain/entities/Item.ts', text: 'export interface Item { id: string }\n' },
      { rel: 'layer_2_application/ports/Ports.ts', text: 'export interface Ports { item: unknown }\n' },
    ],
  });
  assert.equal(errors, '');
});

void test('d1_547 s1: a change of the interfaces changes the hash', async () => {
  const before = await load(file(TYPES));
  const after = await load(file(TYPES.replace('total: Money;', 'total: Money;\n  count: number;')));
  assert.notEqual(before.hash, after.hash);
});

void test('d1_547 s1: an unknown version or an unreadable def stops with the path', async () => {
  await assert.rejects(() => loadUsecaseDefs(memoryIo({ [ref]: file(TYPES, { schemaVersion: '2030-01-01-l1-usecase-v9' }) }), MODULE), /ViewItem\.defs\.ts.*2030-01-01-l1-usecase-v9/u);
  await assert.rejects(() => loadUsecaseDefs(memoryIo({ [ref]: 'export const definition = {"artifactType":"l1Usecase","name":"ViewItem"} as const;' }), MODULE), /ViewItem\.defs\.ts.*\(none\)/u);
  await assert.rejects(() => loadUsecaseDefs(memoryIo({ [ref]: 'export const definition = {' }), MODULE), /ViewItem\.defs\.ts could not be read/u);
});

void test('d1_547 s1: a v2 head has no money import and keeps its own interfaces', () => {
  const def = definition({ schemaVersion: '2026-12-17-l1-usecase-v2', input: [{ name: 'id', type: 'string', required: true }], output: [{ name: 'item', type: 'Item', required: true }] }) as unknown as StageUsecaseDef;
  assert.equal(usesMoney(def, { Item: '"type": "money"' }), false);
  assert.equal(emitStageUsecaseFile(def, PROJECT, MODULE, '  return null as never;', ''), [
    `/// <mls fileReference="_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/ViewItem.ts" enhancement="_blank"/>`,
    '',
    `import type { Ports } from '/_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/Ports.js';`,
    `import type { Item } from '/_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/Item.js';`,
    '',
    'export interface ViewItemInput {',
    '  id: string;',
    '}',
    '',
    'export interface ViewItemOutput {',
    '  item: Item;',
    '}',
    '',
    'export async function viewItem(input: ViewItemInput, ports: Ports): Promise<ViewItemOutput> {',
    '  return null as never;',
    '}',
    '',
  ].join('\n'));
});
