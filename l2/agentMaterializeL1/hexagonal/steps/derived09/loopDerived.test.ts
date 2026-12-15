/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { acceptDerived, countDerivedCall, derivedFileRef, derivedWork, gateCall, openRun, useDerivedCompiler, useRealDerivedCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.js';

const PROJECT = 9004;
const MODULE = 'ledger';

const portOf = (entity: string, fn: string): string => [
  `export interface ${entity}Record { id: string; details: { amount: number; total: number; openCount: number; ownerEmail: string } }`,
  `export interface ${entity}Port {`,
  `  ${fn}(id: string): Promise<${entity}Record[]>;`,
  '}',
  '',
].join('\n');

const order = buildDerivedDef('Order', [
  { field: 'details.total', answer: 'computed', rules: ['sumOfLines'], from: ['Line.details.amount'], how: 'Sum the amount of the lines of the order.', list: 'One read of the lines of each order.', ports: ['LinePort.listByOrder'] },
]);
const shelf = buildDerivedDef('Shelf', [
  { field: 'details.openCount', answer: 'computed', rules: ['countOpenBins'], from: ['Bin.details.amount'], how: 'Count the open bins of the shelf.', list: 'One read of the bins of each shelf.', ports: ['BinPort.listOpen'] },
]);

const SHELF_BODY = [
  'const out: ShelfRecord[] = [];',
  'for (const record of records) {',
  '  const bins = await ports.bin.listOpen(record.id);',
  '  const next = { ...record, details: { ...record.details } };',
  '  next.details.openCount = bins.length;',
  '  out.push(next);',
  '}',
  'return out;',
].join('\n');

const answer = (body: string) => ({ body, helpers: '', unexplained: [] as string[] });

function memoryIo(seed: Record<string, string>): EndpointsIo & { files: Map<string, string> } {
  const files = new Map(Object.entries(seed));
  return {
    files,
    read: async (ref) => files.get(ref) ?? null,
    list: async (folder) => [...files.keys()].filter(ref => ref.startsWith(`${folder}/`)),
    write: async (ref, text) => { files.set(ref, text); },
  };
}

function seed(withOrderTs: boolean): Record<string, string> {
  const files: Record<string, string> = {
    [`${MODULE}/layer_2_application/derived/OrderDerived.defs.ts`]: renderDerivedDef(order),
    [`${MODULE}/layer_2_application/derived/ShelfDerived.defs.ts`]: renderDerivedDef(shelf),
    [`${MODULE}/layer_2_application/ports/OrderPort.defs.ts`]: 'export const definition = {} as const;\n',
    [`${MODULE}/layer_2_application/ports/OrderPort.ts`]: portOf('Order', 'read_byId'),
    [`${MODULE}/layer_2_application/ports/LinePort.defs.ts`]: 'export const definition = {} as const;\n',
    [`${MODULE}/layer_2_application/ports/LinePort.ts`]: portOf('Line', 'listByOrder'),
    [`${MODULE}/layer_2_application/ports/ShelfPort.defs.ts`]: 'export const definition = {} as const;\n',
    [`${MODULE}/layer_2_application/ports/ShelfPort.ts`]: portOf('Shelf', 'read_byId'),
    [`${MODULE}/layer_2_application/ports/BinPort.defs.ts`]: 'export const definition = {} as const;\n',
    [`${MODULE}/layer_2_application/ports/BinPort.ts`]: portOf('Bin', 'listOpen'),
    [`l4/${MODULE}/rules.defs.ts`]: 'export const definition = { "rules": { "sumOfLines": "The total is the sum of the lines.", "countOpenBins": "An open bin counts." } } as const;\n',
  };
  if (withOrderTs) files[derivedFileRef(MODULE, 'Order')] = 'export const already = true;\n';
  return files;
}

void test('d1_477 s2cb1: one entity is asked, the one that already has a .ts is kept, and the emitted file compiles', async () => {
  const io = memoryIo(seed(true));
  const work = await derivedWork(io, MODULE, false);
  assert.deepEqual(work.map(item => [item.name, item.pending, item.reason]), [
    ['Order', false, 'kept: file exists'],
    ['Shelf', true, 'pending'],
  ]);
  assert.equal((await derivedWork(io, MODULE, true)).filter(item => item.pending).length, 2);
  assert.deepEqual((await derivedWork(io, MODULE, false, 'Shelf')).map(item => item.name), ['Shelf']);

  useRealDerivedCompiler();
  await openRun(io, MODULE, 'task-1', 4, 3);
  assert.equal(await gateCall(io, MODULE, 'task-1'), 'call');
  await countDerivedCall(io, MODULE, 'Shelf');
  const accepted = await acceptDerived(io, PROJECT, MODULE, 'Shelf', answer(SHELF_BODY), []);
  assert.deepEqual(accepted, { outcome: 'accepted', attempts: 1, problems: [] });
  const written = await io.read(derivedFileRef(MODULE, 'Shelf'));
  assert.match(written ?? '', /export async function fillShelfDerived/u);
  assert.equal(await io.read(derivedFileRef(MODULE, 'Order')), 'export const already = true;\n');
  const calls = JSON.parse((await io.read(`${MODULE}/pipeline/agentMaterializeL1/derived/_run.json`)) ?? '{}') as { calls: number };
  assert.equal(calls.calls, 1);
});

void test('d1_477 s2cb1: an invalid answer is repaired with the exact error, and the second invalid answer fails', async () => {
  const io = memoryIo(seed(false));
  let compiled = 0;
  useDerivedCompiler(() => { compiled += 1; return ''; });
  const bad = answer('const next = { ...records[0] };\nreturn [next];');
  const first = await acceptDerived(io, PROJECT, MODULE, 'Order', bad, []);
  assert.equal(first.outcome, 'repair');
  assert.equal(compiled, 0);
  assert.match(first.problems.join('\n'), /ports\.line\.listByOrder is in the def and the body never calls it/u);
  const second = await acceptDerived(io, PROJECT, MODULE, 'Order', bad, []);
  assert.equal(second.outcome, 'failed');
  assert.match(second.problems.join('\n'), /ports\.line\.listByOrder is in the def and the body never calls it/u);
  assert.equal(await io.read(derivedFileRef(MODULE, 'Order')), null);
  useRealDerivedCompiler();
});
