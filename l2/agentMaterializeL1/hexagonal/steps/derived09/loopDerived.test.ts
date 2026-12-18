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

const portDefOf = (entity: string, fn: string): string => `export const definition = ${JSON.stringify({
  artifactType: 'l1Port',
  artifactId: `${entity}Port`,
  moduleName: MODULE,
  data: {
    entityId: entity,
    family: 'tdm',
    record: { fields: [
      { name: 'id', type: 'string', required: true },
      { name: 'details', type: 'object', required: true },
      { name: 'details.amount', type: 'number', required: true },
      { name: 'details.total', type: 'number', required: true },
      { name: 'details.openCount', type: 'number', required: true },
      { name: 'details.ownerEmail', type: 'string', required: true },
    ] },
    functions: [{ capability: fn, function: fn, description: `Calls ${fn}.`, params: [{ name: 'id', type: 'string' }], returns: 'Row[]' }],
  },
})} as const;\n`;

const order = buildDerivedDef('Order', [
  { field: 'details.total', answer: 'computed', rules: ['sumOfLines'], from: ['Line.details.amount'], how: 'Sum the amount of the lines of the order.', list: 'One read of the lines of each order.', ports: ['LinePort.listByOrder'] },
]);
const shelf = buildDerivedDef('Shelf', [
  { field: 'details.openCount', answer: 'computed', rules: ['countOpenBins'], from: ['Bin.details.amount'], how: 'Count the open bins of the shelf.', list: 'One read of the bins of each shelf.', ports: ['BinPort.listOpen'] },
]);

const SHELF_BODY = [
  'for (let index = 0; index < next.length; index += 1) {',
  '  const bins = await ports.bin.listOpen(records[index].id);',
  '  next[index].details.openCount = bins.length;',
  '}',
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
    [`${MODULE}/layer_2_application/ports/OrderPort.defs.ts`]: portDefOf('Order', 'read_byId'),
    [`${MODULE}/layer_2_application/ports/OrderPort.ts`]: portOf('Order', 'read_byId'),
    [`${MODULE}/layer_2_application/ports/LinePort.defs.ts`]: portDefOf('Line', 'listByOrder'),
    [`${MODULE}/layer_2_application/ports/LinePort.ts`]: portOf('Line', 'listByOrder'),
    [`${MODULE}/layer_2_application/ports/ShelfPort.defs.ts`]: portDefOf('Shelf', 'read_byId'),
    [`${MODULE}/layer_2_application/ports/ShelfPort.ts`]: portOf('Shelf', 'read_byId'),
    [`${MODULE}/layer_2_application/ports/BinPort.defs.ts`]: portDefOf('Bin', 'listOpen'),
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

void test('d1_495 s6: two paid derived answers of 0.6 under a ceiling of 1 stop the next call', async () => {
  useDerivedCompiler(() => '');
  const io = memoryIo(seed(false));
  await openRun(io, MODULE, 'task-cost', 10, 1);
  const paid = ['provider: openai model:m cost:$0.6 llmTime: 00:00:01'];
  const first = await acceptDerived(io, PROJECT, MODULE, 'Shelf', answer(SHELF_BODY), paid);
  assert.equal(first.outcome, 'accepted');
  const second = await acceptDerived(io, PROJECT, MODULE, 'Order', answer(ORDER_BODY), paid);
  assert.equal(second.outcome, 'accepted');
  const run = JSON.parse((await io.read(`${MODULE}/pipeline/agentMaterializeL1/derived/_run.json`)) ?? '{}') as { cost: number; stoppedBy: string; calls: number };
  assert.equal(run.cost, 1.2);
  assert.equal(run.stoppedBy, 'cost');
  const calls = run.calls;
  assert.equal(await gateCall(io, MODULE, 'task-cost'), 'cost');
  const after = JSON.parse((await io.read(`${MODULE}/pipeline/agentMaterializeL1/derived/_run.json`)) ?? '{}') as { calls: number };
  assert.equal(after.calls, calls);
  useRealDerivedCompiler();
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

void test('d1_477 s2ca r3: a write on a record field outside the def is repaired; a local accumulator is accepted', async () => {
  useDerivedCompiler(() => '');
  const wroteAmount = [
    'for (let index = 0; index < next.length; index += 1) {',
    '  const lines = await ports.line.listByOrder(records[index].id);',
    '  let total = 0;',
    '  for (const line of lines) total += line.details.amount;',
    '  next[index].details.total = total;',
    '  next[index].details.amount = total;',
    '}',
  ].join('\n');
  const refused = await acceptDerived(memoryIo(seed(false)), PROJECT, MODULE, 'Order', answer(wroteAmount), []);
  assert.equal(refused.outcome, 'repair');
  assert.match(refused.problems.join('\n'), /the field details\.amount is not a computed field of the def/u);

  const reduced = [
    'const acc = records.reduce((sum, record) => { sum.total += record.details.amount; return sum; }, { total: 0 });',
    'for (let index = 0; index < next.length; index += 1) {',
    '  const lines = await ports.line.listByOrder(records[index].id);',
    '  next[index].details.total = acc.total + lines.length;',
    '}',
  ].join('\n');
  const accepted = await acceptDerived(memoryIo(seed(false)), PROJECT, MODULE, 'Order', answer(reduced), []);
  assert.deepEqual(accepted, { outcome: 'accepted', attempts: 1, problems: [] });
  useRealDerivedCompiler();
});

const ORDER_BODY = [
  'const acc = records.reduce((sum, record) => { sum.total += record.details.amount; return sum; }, { total: 0 });',
  'for (let index = 0; index < next.length; index += 1) {',
  '  const lines = await ports.line.listByOrder(records[index].id);',
  '  next[index].details.total = acc.total + lines.length;',
  '}',
].join('\n');

void test('d1_477 s4e: a derived def with only platform and gap is not asked, even with force', async () => {
  const files = seed(false);
  delete files[`${MODULE}/layer_2_application/derived/ShelfDerived.defs.ts`];
  const member = buildDerivedDef('Member', [
    { field: 'details.ownerEmail', answer: 'platform', portFunction: 'readOwner', basis: 'The owner email comes from the person record.' },
    { field: 'details.rank', answer: 'gap', gap: { what: 'the rank is not defined', basedOn: ['rank rule'] } },
  ]);
  files[`${MODULE}/layer_2_application/derived/MemberDerived.defs.ts`] = renderDerivedDef(member);
  const io = memoryIo(files);
  const work = await derivedWork(io, MODULE, false);
  assert.deepEqual(work.map(item => [item.name, item.pending, item.reason]), [
    ['Member', false, 'kept: no computed field'],
    ['Order', true, 'pending'],
  ]);
  assert.equal((await derivedWork(io, MODULE, true)).filter(item => item.pending).length, 1);
  assert.deepEqual(await derivedWork(io, MODULE, true, 'Member'), [{ name: 'Member', pending: false, reason: 'kept: no computed field' }]);
  assert.equal(await io.read(derivedFileRef(MODULE, 'Member')), null);
});

void test('d1_477 s2ca r4: a missing port or a port without record fields fails the unit and names the port', async () => {
  useDerivedCompiler(() => { throw new Error('the compiler must not run'); });
  const missing = seed(false);
  delete missing[`${MODULE}/layer_2_application/ports/OrderPort.ts`];
  const missingIo = memoryIo(missing);
  const absent = await acceptDerived(missingIo, PROJECT, MODULE, 'Order', answer(ORDER_BODY), []);
  assert.equal(absent.outcome, 'failed');
  assert.match(absent.problems.join('\n'), /OrderPort/u);
  const again = (await derivedWork(missingIo, MODULE, false)).find(item => item.name === 'Order');
  assert.deepEqual(again, { name: 'Order', pending: false, reason: 'failed: not asked again (force opens it)' });

  const bare = seed(false);
  bare[`${MODULE}/layer_2_application/ports/OrderPort.ts`] = [
    'export interface OrderPort {',
    '  read_byId(id: string): Promise<{ id: string }[]>;',
    '}',
    '',
  ].join('\n');
  const empty = await acceptDerived(memoryIo(bare), PROJECT, MODULE, 'Order', answer(ORDER_BODY), []);
  assert.equal(empty.outcome, 'failed');
  assert.match(empty.problems.join('\n'), /OrderPort/u);
  assert.match(empty.problems.join('\n'), /no record fields/u);
  useRealDerivedCompiler();
});
