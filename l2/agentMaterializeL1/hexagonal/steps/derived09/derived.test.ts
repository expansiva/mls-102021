/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derived.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { buildDerivedDef, type L1DerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { emitDerivedFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.js';
import { checkDerivedBody, recordFieldPaths, writtenPaths } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/checkDerivedBody.js';
import { ANSWER_SCHEMA, derivedPackage, readDerivedAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derivedPackage.js';

const PROJECT = 9004;
const MODULE = 'ledger';

const portOf = (entity: string, fn: string): L1PortDef => ({
  schemaVersion: M1_DEFINITION_SCHEMA,
  artifactType: 'l1Port',
  artifactId: `${entity}Port`,
  moduleName: MODULE,
  status: 'pending',
  dependencies: [],
  data: {
    generatedBy: 'agentDefsL1',
    entityId: entity,
    family: 'tdm',
    entityType: 'row',
    source: `l4/${MODULE}/ontology/${entity}.defs.ts`,
    record: { fields: ['id', 'details', 'details.amount', 'details.total', 'details.openCount', 'details.ownerEmail'].map(name => ({
      name, type: name === 'id' ? 'string' : name === 'details' ? 'object' : 'number', required: name !== 'details.ownerEmail',
    })) },
    functions: [{ capability: fn, function: fn, description: `Calls ${fn}.`, params: [{ name: 'id', type: 'string' }], returns: 'Row[]' }],
    notImplemented: [],
  },
});

const total = buildDerivedDef('Order', [
  { field: 'details.total', answer: 'computed', rules: ['sumOfLines'], from: ['Line.details.amount'], how: 'Sum the amount of the lines of the order.', list: 'One read of the lines of each order.', ports: ['LinePort.listByOrder'] },
  { field: 'details.ownerEmail', answer: 'platform', portFunction: 'read_byId', basis: 'The platform keeps the address of the owner.' },
]);

const counted = buildDerivedDef('Shelf', [
  { field: 'details.openCount', answer: 'computed', rules: ['countOpenBins'], from: ['Bin.details.amount'], how: 'Count the open bins of the shelf.', list: 'One read of the bins of each shelf.', ports: ['BinPort.listOpen'] },
]);

const TOTAL_BODY = [
  'for (let index = 0; index < next.length; index += 1) {',
  '  const record = records[index];',
  '  const lines = await ports.line.listByOrder(record.id);',
  '  let total = 0;',
  '  for (const line of lines) total += line.details.amount;',
  '  next[index].details.total = total;',
  '}',
].join('\n');

const COUNT_BODY = [
  'for (let index = 0; index < next.length; index += 1) {',
  '  const bins = await ports.bin.listOpen(records[index].id);',
  '  next[index].details.openCount = bins.length;',
  '}',
].join('\n');

const answer = (body: string, unexplained: string[] = []) => ({ body, helpers: '', unexplained });

void test('d1_479 s4: the derived package takes the asked function from the def', () => {
  const line = portOf('Line', 'listByOrder');
  const phrase = 'Lists lines; a ( and a < and a } and a { stay in the phrase.';
  line.data.functions[0]!.description = phrase;
  const text = derivedPackage({ def: total, project: PROJECT, moduleName: MODULE, ports: { Order: portOf('Order', 'read_byId'), Line: line }, rules: { sumOfLines: 'The total is the sum of the lines.' } });
  assert.match(text, /listByOrder\(id: string\): Promise<LineRecord\[\]>;/u);
  assert.match(text, /a \( and a < and a \} and a \{ stay in the phrase/u);
  assert.doesNotMatch(text, /read_byId\(id: string\)/u);
});

void test('d1_477 s2ca: a total of the items of another entity is packaged and accepted', () => {
  const text = derivedPackage({ def: total, project: PROJECT, moduleName: MODULE, ports: { Order: portOf('Order', 'read_byId'), Line: portOf('Line', 'listByOrder') }, rules: { sumOfLines: 'The total is the sum of the lines.' } });
  assert.match(text, /export async function fillOrderDerived\(records: readonly OrderRecord\[\], ports: \{ line: LinePort; \}\)/u);
  assert.match(text, /import type \{ OrderRecord \}/u);
  assert.match(text, /import type \{ LinePort \}/u);
  assert.match(text, /listByOrder\(id: string\)/u);
  assert.doesNotMatch(text, /read_byId\(id: string\)/u);
  assert.match(text, /how: Sum the amount of the lines of the order\./u);
  assert.match(text, /list: One read of the lines of each order\./u);
  assert.match(text, /sumOfLines: The total is the sum of the lines\./u);
  assert.match(text, /writeDerived/u);
  assert.deepEqual(checkDerivedBody(total, answer(TOTAL_BODY)), []);
  const head = emitDerivedFile(total, { body: TOTAL_BODY, helpers: '' }, PROJECT, MODULE);
  assert.match(head, /export async function fillOrderDerived/u);
});

void test('d1_477 s2ca: a count is packaged and accepted', () => {
  const text = derivedPackage({ def: counted, project: PROJECT, moduleName: MODULE, ports: { Shelf: portOf('Shelf', 'read_byId'), Bin: portOf('Bin', 'listOpen') }, rules: { countOpenBins: 'An open bin counts.' } });
  assert.match(text, /fillShelfDerived\(records: readonly ShelfRecord\[\], ports: \{ bin: BinPort; \}\)/u);
  assert.match(text, /how: Count the open bins of the shelf\./u);
  assert.deepEqual(checkDerivedBody(counted, answer(COUNT_BODY)), []);
});

void test('d1_477 s2ca: a value with no account in the def is refused, and so is a body that writes a platform field', () => {
  const bare = { ...total, fields: [{ field: 'details.score', answer: 'computed', rules: [], from: ['details.total'], how: '   ', list: 'One read.', ports: ['LinePort.listByOrder'] }] } as L1DerivedDef;
  assert.throws(() => derivedPackage({ def: bare, project: PROJECT, moduleName: MODULE, ports: { Order: portOf('Order', 'read_byId'), Line: portOf('Line', 'listByOrder') }, rules: {} }), /the field details\.score of Order has no account in the def/u);
  assert.match(checkDerivedBody(total, answer(TOTAL_BODY, ['details.score'])).join('\n'), /unexplained: the field details\.score has no account in the def/u);
  const wrotePlatform = TOTAL_BODY.replace('next[index].details.total = total;', 'next[index].details.total = total;\n  next[index].details.ownerEmail = lines[0].id;');
  assert.match(checkDerivedBody(total, answer(wrotePlatform)).join('\n'), /the field details\.ownerEmail is platform: the body does not write it/u);
});

void test('d1_477 s7d: a non-null assertion between segments is a write of the path, and a comparison is not', () => {
  assert.deepEqual(writtenPaths('next[i].a!.b = x;'), ['a.b']);
  assert.deepEqual(writtenPaths('next[i].a!.b!.c = x;'), ['a.b.c']);
  assert.deepEqual(writtenPaths('if (x! == y || a!.b === c) { next[i].a.b = 1; }'), ['a.b']);
  const crate = buildDerivedDef('Crate', [
    { field: 'a.b', answer: 'computed', rules: ['markNote'], from: ['Bin.details.amount'], how: 'Copy the note onto the crate.', list: 'One read of the bins.', ports: ['BinPort.listOpen'] },
    { field: 'a.c', answer: 'computed', rules: ['markNote'], from: ['Bin.details.amount'], how: 'Copy the other note.', list: 'The same read.', ports: ['BinPort.listOpen'] },
  ]);
  const body = [
    'for (let i = 0; i < next.length; i += 1) {',
    '  const bins = await ports.bin.listOpen(records[i].id);',
    '  next[i].a!.b = bins.length;',
    '}',
  ].join('\n');
  assert.deepEqual(checkDerivedBody(crate, answer(body)), ['the computed field a.c is never written']);
  assert.deepEqual(checkDerivedBody({ ...crate, fields: crate.fields.filter(field => field.field === 'a.b') }, answer(body)), []);
});

void test('d1_477 s2ca r1: a comparison is not a write; a platform field that is only read is accepted', () => {
  const sample = "if (item.status === 'open' && a.b == 1) { next.details.total = 1; } const f = (x) => x.y;";
  assert.deepEqual(writtenPaths(sample), ['details.total']);
  const compared = [
    'for (let index = 0; index < next.length; index += 1) {',
    '  const record = records[index];',
    "  if (record.details.ownerEmail === 'open' && record.details.amount == 1 && record.details.openCount >= 0) {",
    '    const lines = await ports.line.listByOrder(record.id);',
    '    next[index].details.total += lines.length;',
    '  }',
    '}',
    'const read = (x) => x.details.ownerEmail;',
  ].join('\n');
  assert.deepEqual(checkDerivedBody(total, answer(compared)), []);
  const wrotePlatform = compared.replace('next[index].details.total += lines.length;', 'next[index].details.ownerEmail = lines[0].id;\n    next[index].details.total = lines.length;');
  assert.match(checkDerivedBody(total, answer(wrotePlatform)).join('\n'), /the field details\.ownerEmail is platform: the body does not write it/u);
});

void test('d1_477 s2ca: a missing port or rule stops the package, and a mutated record or another port is refused', () => {
  const base = { def: total, project: PROJECT, moduleName: MODULE, ports: { Order: portOf('Order', 'read_byId'), Line: portOf('Line', 'listByOrder') }, rules: { sumOfLines: 'x' } };
  assert.throws(() => derivedPackage({ ...base, ports: { Order: portOf('Order', 'read_byId') } }), /the port of Line is not in the module/u);
  assert.throws(() => derivedPackage({ ...base, rules: {} }), /the rule sumOfLines cited by Order is not in the L4/u);
  assert.match(checkDerivedBody(total, answer(TOTAL_BODY.replace('next[index].details.total = total;', 'record.details.total = total;'))).join('\n'), /the input record is mutated/u);
  assert.match(checkDerivedBody(total, answer(`${TOTAL_BODY}\nawait ports.line.other(records[0].id);`)).join('\n'), /ports\.line\.other is not a port of the def/u);
  assert.match(checkDerivedBody(total, answer(TOTAL_BODY.replace('ports.line.listByOrder', 'ports.line.missing'))).join('\n'), /ports\.line\.listByOrder is in the def and the body never calls it/u);
  assert.match(checkDerivedBody(total, answer(`const x = ctx;\n${TOTAL_BODY}`)).join('\n'), /forbidden: ctx/u);
  assert.match(checkDerivedBody(total, answer(`${TOTAL_BODY}\nfetch(record.id);`)).join('\n'), /forbidden: fetch/u);
  assert.match(checkDerivedBody(total, answer(`${TOTAL_BODY}\nimport x from 'node:fs';`)).join('\n'), /forbidden: node:\*/u);
  assert.deepEqual(readDerivedAnswer([{ type: 'flexible', result: { toolName: 'writeDerived', arguments: JSON.stringify(answer(TOTAL_BODY)) } }]), answer(TOTAL_BODY));
  assert.deepEqual(ANSWER_SCHEMA.required, ['body', 'helpers', 'unexplained']);
});

function freezeDeep<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as object)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}

void test('d1_477 s2ca r2: the code copies the records, a local accumulator is not a field, and a write on records is refused', async () => {
  const reduced = [
    'const acc = records.reduce((sum, record) => { sum.total += record.details.amount; return sum; }, { total: 0 });',
    'for (let index = 0; index < next.length; index += 1) {',
    '  const lines = await ports.line.listByOrder(records[index].id);',
    '  next[index].details.total = acc.total + lines.length;',
    '}',
  ].join('\n');
  assert.deepEqual(checkDerivedBody(total, answer(reduced)), []);
  const wrotePlatform = reduced.replace('next[index].details.total = acc.total + lines.length;', 'next[index].details.ownerEmail = lines[0].id;');
  assert.match(checkDerivedBody(total, answer(wrotePlatform)).join('\n'), /the field details\.ownerEmail is platform: the body does not write it/u);
  const wroteRecords = reduced.replace('next[index].details.total = acc.total + lines.length;', 'records[index].details.total = acc.total;');
  assert.match(checkDerivedBody(total, answer(wroteRecords)).join('\n'), /the input record is mutated/u);
  const paths = recordFieldPaths('export interface OrderRecord { id: string; details: { amount: number; total: number; openCount: number; ownerEmail: string } }\n', 'Order');
  assert.deepEqual(paths, ['details.amount', 'details.openCount', 'details.ownerEmail', 'details.total', 'id']);
  const wroteId = `${reduced}\nnext[0].id = 'other';`;
  assert.match(checkDerivedBody(total, answer(wroteId), paths).join('\n'), /the field id is not a computed field of the def/u);
  assert.match(checkDerivedBody(total, answer(`${reduced}\nreturn next;`)).join('\n'), /the body returns: the code returns next/u);

  const source = emitDerivedFile(total, { body: TOTAL_BODY, helpers: '' }, PROJECT, MODULE);
  assert.match(source, /const next = structuredClone\(records\) as OrderRecord\[\];/u);
  assert.match(source, /return next;/u);
  const javascript = source
    .replace(/^import .*$/gmu, '')
    .replace(/^\/\/\/.*$/gmu, '')
    .replace(/:\s*readonly OrderRecord\[\]/gu, '')
    .replace(/:\s*\{ line: LinePort; \}/gu, '')
    .replace(/:\s*Promise<OrderRecord\[\]>/gu, '')
    .replace(/ as OrderRecord\[\]/gu, '');
  const loaded = await import(`data:text/javascript,${encodeURIComponent(javascript)}`);
  const input = freezeDeep([{ id: 'order-1', details: { amount: 1, total: 0, openCount: 0, ownerEmail: 'owner@ledger.test' } }]);
  const before = JSON.stringify(input);
  const filled = await loaded.fillOrderDerived(input, {
    line: { listByOrder: async () => [{ id: 'line-1', details: { amount: 4, total: 0, openCount: 0, ownerEmail: '' } }] },
  });
  assert.equal(filled[0].details.total, 4);
  assert.equal(JSON.stringify(input), before);
});
