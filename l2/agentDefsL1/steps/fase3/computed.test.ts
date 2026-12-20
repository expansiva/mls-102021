/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/computed.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import { checkNeeds, isHeldLeaf, needsFacts, parseWriteNeeds, type NeedsFacts } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
import type { InventoryEntity, InventoryRoute, ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { computedLines, computedWarnings } from '/_102021_/l2/agentDefsL1/steps/fase3/report.js';
import { describeChange, needContent } from '/_102021_/l2/agentDefsL1/steps/fase3/settle.js';
import { routeSliceInput, sliceChanges, sliceOf } from '/_102021_/l2/agentDefsL1/steps/fase3/l4Slice.js';
import { renderNeedLine, type DecisionNeed } from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';
import type { L1Need, L1NeedComputed, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

// Another domain than the one the generator was first used on: an order with lines. A total (a sum with a rule) and a count (no rule, a reading).
const facts = (patch: Partial<NeedsFacts> = {}): NeedsFacts => ({
  inputLeaves: ['orderId'],
  outputLeaves: ['order.id', 'order.total', 'order.lineCount'],
  derived: [],
  known: ['Order', 'Line', 'id', 'details.amount', 'amount', 'details.quantity', 'quantity', 'totalOfLines', 'lateOrderRule', 'orderOfLine'],
  rules: ['totalOfLines', 'lateOrderRule'],
  unavailable: [],
  ...patch,
});

const total: L1NeedComputed = { leaf: 'order.total', rules: ['totalOfLines'], from: ['amount', 'quantity'], how: 'Sum, over the lines of the order, amount times quantity.' };
const count: L1NeedComputed = { leaf: 'order.lineCount', rules: [], from: ['Line'], how: 'Count the lines of the order.' };
const reading = { reading: 'The lines counted are the ones the order holds', basedOn: ['order.lineCount'], cause: 'ambiguity.order.lineCount' };

const need = (patch: Partial<L1Need> = {}): L1Need => ({
  needId: 'show',
  purpose: 'Show the order',
  params: [{ name: 'orderId', type: 'string', from: 'input.orderId' }],
  wants: ['order.id', 'order.total', 'order.lineCount'],
  writes: false,
  rules: [],
  computed: [total, count],
  interpretations: [reading],
  paging: null,
  ...patch,
});

const check = (patch: Partial<L1Need> = {}, gaps: ReadonlyArray<{ basedOn: readonly string[] }> = [], extra: Partial<NeedsFacts> = {}): string => checkNeeds(facts(extra), [need(patch)], gaps).join('\n');

void test('d1_476 s7: a total with a rule and a count with a reading are not gaps', () => {
  assert.equal(check(), '');
});

void test('d1_476 s7: a value the L4 has no field for, with no explanation and no gap, is refused and the message says both ways out', () => {
  const refused = check({ computed: [count] });
  assert.match(refused, /name order\.total is not in the L4 or a port/);
  assert.match(refused, /explain it in computed/);
  assert.match(refused, /declare it in gaps/);
});

void test('d1_476 s7: a gap that names the leaf is still accepted, with no explanation', () => {
  assert.equal(check({ computed: [count], wants: ['order.id', 'order.lineCount'] }, [{ basedOn: ['order.total'] }]), '');
});

void test('d1_476 s7: the explanation is refused without `how`, without `from`, or with a leaf that is not asked', () => {
  assert.match(check({ computed: [{ ...total, how: '  ' }, count] }), /computed order\.total has no how/);
  assert.match(check({ computed: [{ ...total, from: [] }, count] }), /computed order\.total has no from/);
  assert.match(check({ computed: [total, count], wants: ['order.id', 'order.lineCount'] }), /computed order\.total is not in wants/);
});

void test('d1_476 s7: a rule that does not exist is refused; a datum that does not exist means the value cannot be computed', () => {
  assert.match(check({ computed: [{ ...total, rules: ['noSuchRule'] }, count] }), /name noSuchRule is not in the L4 or a port/);
  const missing = check({ computed: [{ ...total, from: ['amount', 'discount'] }, count] });
  assert.match(missing, /discount is not in the L4: the value cannot be computed, declare the gap/);
});

void test('d1_476 s7: a gap that names the missing datum does not make the datum available', () => {
  const asks = { computed: [{ ...total, from: ['amount', 'discount'] }, count] };
  assert.match(check(asks, [{ basedOn: ['discount'] }]), /discount is not in the L4: the value cannot be computed/);
});

void test('d1_476 s7: the value itself is no datum of its own calculation', () => {
  assert.match(check({ computed: [{ ...total, from: ['order.total'] }, count] }), /from order\.total is the value itself/);
});

void test('d1_476 s7b: a rule is no datum, and a datum is no rule', () => {
  // only the rule named as the data: the datum the calculation needs is left unsaid
  const ruleAsDatum = check({ computed: [{ ...total, from: ['lateOrderRule'] }, count] });
  assert.match(ruleAsDatum, /lateOrderRule is a rule, not a datum: name the data the rule uses/);
  // a field in the place of the rule
  const datumAsRule = check({ computed: [{ ...total, rules: ['amount'] }, count] });
  assert.match(datumAsRule, /amount is not a rule of the L4: cite a rule in rules and name the data in from/);
  // an entity or a field as the datum, and a rule as the rule, still pass
  assert.equal(check({ computed: [{ ...total, from: ['Line'] }, count] }), '');
  assert.equal(check({ computed: [{ ...total, from: ['Line', 'details.amount'] }, count] }), '');
  // a name that is nowhere keeps its own message
  assert.match(check({ computed: [{ ...total, rules: ['noSuchRule'] }, count] }), /name noSuchRule is not in the L4 or a port/);
});

void test('d1_476 s7: without a rule, a reading of the need must name the leaf', () => {
  assert.match(check({ interpretations: [] }), /computed order\.lineCount cites no rule and no reading names it/);
  assert.match(check({ interpretations: [{ ...reading, basedOn: ['order.other'] }] }), /cites no rule and no reading names it/);
});

void test('d1_476 s7: a leaf the L4 already has needs no row; a row for it is checked all the same', () => {
  assert.equal(check({ computed: [], wants: ['order.id'] }, [], { outputLeaves: ['order.id'] }), '');
  assert.match(check({ computed: [{ leaf: 'order.id', rules: [], from: [], how: 'x' }], wants: ['order.id'] }, [], { outputLeaves: ['order.id'] }), /has no from/);
});

void test('d1_477 s1ka: a write accepts id and version and a derived name of another entity, and refuses a derived datum of the entity it writes', () => {
  const field = (path: string, derived: boolean): InventoryEntity['fields'][number] => ({ path, type: 'string', required: true, derived, description: '' });
  const entity = (entityId: string, fields: InventoryEntity['fields']): InventoryEntity => ({
    entityId, title: entityId, description: '', kind: 'entity', className: entityId, roleTag: '', fields, capabilities: [], ruleIds: [], events: [], references: [],
  });
  const inventory: ModuleInventory = {
    moduleName: 'shelf', routes: [], actors: [], grants: [], rules: [],
    entities: [
      entity('Bin', [field('id', true), field('version', true), field('details.label', true), field('code', false)]),
      entity('Tag', [field('details.tint', true)]),
    ],
  };
  const route = {
    pageId: 'bins', routeId: 'shelf.bins.save', projections: [],
    route: { route: 'shelf.bins.save', kind: 'cmd' as const, writes: 'Bin.update', input: '{ code: string }', output: '{ code: string }', meta: { output: {}, lists: {}, params: {} }, rules: [], access: { actors: [], grants: [], scope: '' } },
  } as InventoryRoute;
  const built = needsFacts(inventory, route, []);
  assert.deepEqual(built.derived, ['details.label']);
  const save = (name: string): string[] => checkNeeds(built, [{
    needId: 'save', purpose: 'Save a bin', params: [{ name, type: 'string', from: 'input.code' }], wants: ['code'], writes: true, rules: [], interpretations: [], paging: null,
  }]);
  assert.deepEqual(save('id'), []);
  assert.deepEqual(save('version'), []);
  assert.match(save('label').join('\n'), /derived label is a write parameter/);
  assert.deepEqual(save('tint'), []);
});

void test('d1_477 s1ka: a computed from may name a leaf of a port return, and refuses a leaf or a function that is not there', () => {
  const ports = [{ port: 'X', name: 'locate', input: 'q: string', output: '{ items: Row[]; nextCursor?: string }', description: 'locate rows' }];
  const row = { ...total, from: ['X.locate.nextCursor'] };
  assert.equal(check({ computed: [row, count] }, [], { ports }), '');
  assert.match(check({ computed: [{ ...total, from: ['X.locate.absent'] }, count] }, [], { ports }), /X\.locate\.absent is not in the L4/);
  assert.match(check({ computed: [{ ...total, from: ['X.missing.nextCursor'] }, count] }, [], { ports }), /X\.missing\.nextCursor is not in the L4/);
});

void test('d1_476 s7: a gap whose name only ends like a calculated leaf does not hold it; a gap that names exactly it does', () => {
  assert.equal(isHeldLeaf('order.total', [{ basedOn: ['total'] }]), true, 'without a calculation the old reading stands');
  assert.equal(isHeldLeaf('order.total', [{ basedOn: ['total'] }], ['order.total']), false);
  assert.equal(isHeldLeaf('order.total', [{ basedOn: ['order.total'] }], ['order.total']), true);
});

const answer = (computed: unknown): unknown => ({
  needs: [{ needId: 'show', purpose: 'p', params: [{ name: 'orderId', type: 'string', from: 'input.orderId' }], wants: ['order.total'], writes: false, rules: ['totalOfLines'], computed, interpretations: [], paging: null }],
  gaps: [],
});

void test('d1_476 s7: the answer is read with `computed`; absent, null or empty is read as empty and is not written', () => {
  assert.deepEqual(parseWriteNeeds(answer([total])).needs[0]?.computed, [total]);
  for (const value of [[], null, undefined]) assert.equal('computed' in (parseWriteNeeds(answer(value)).needs[0] ?? {}), false);
  assert.throws(() => parseWriteNeeds(answer('text')), /computed must be an array/);
  // `how` is kept as the model wrote it, empty included: refusing it is the conference's job.
  assert.equal(parseWriteNeeds(answer([{ ...total, how: '' }])).needs[0]?.computed?.[0]?.how, '');
});

void test('d1_476 s7: the validator of the endpoint accepts a need with `computed`, and one without it', () => {
  const file = (needs: L1Need[]) => ({ artifactType: 'l1Endpoint', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', page: 'orders', contract: 'orders', routes: [{ routeId: 'orders.orders.show', status: 'unavailable', needs }] });
  const base = need({ computed: undefined });
  delete (base as { computed?: unknown }).computed;
  const errorsOf = (needs: L1Need[]): string[] => validateL1Endpoint(file(needs) as never).filter(line => /computed/.test(line));
  assert.deepEqual(errorsOf([base]), []);
  assert.deepEqual(errorsOf([need()]), []);
  assert.match(errorsOf([need({ computed: [{ ...total, how: '' }] })]).join('\n'), /how must be a non-empty string/);
  assert.match(errorsOf([need({ computed: [] })]).join('\n'), /computed must be a non-empty array when present/);
});

void test('d1_476 s7: the content of a need counts the rules and the data of a calculation, never its words; with none it is the one it always was', () => {
  const plain = need({ computed: undefined });
  delete (plain as { computed?: unknown }).computed;
  assert.equal(needContent(need({ computed: [] })), needContent(plain), 'an empty list is no content');
  const base = needContent(need());
  assert.equal(needContent(need({ computed: [{ ...count, how: 'Other words' }, { ...total, how: 'Other words again' }] })), base, 'the words of how are not content');
  assert.equal(needContent(need({ computed: [count, { ...total, from: ['quantity', 'amount'] }] })), base, 'the order is not content');
  assert.notEqual(needContent(need({ computed: [count, { ...total, from: ['amount', 'quantity', 'discount'] }] })), base);
  assert.notEqual(needContent(need({ computed: [count, { ...total, rules: [] }] })), base);
  assert.notEqual(needContent(need({ computed: [count] })), base);
  assert.notEqual(base, needContent(plain));
});

void test('d1_476 s7: the report of a change says which calculated value moved, and only when one did', () => {
  const lines = describeChange([need()], [need({ computed: [count, { ...total, from: ['amount'] }], wants: ['order.id', 'order.total', 'order.lineCount', 'order.extra'] })]);
  assert.match(lines.join('\n'), /computed ~order\.total/);
  assert.equal(describeChange([need()], [need({ wants: ['order.id', 'order.total'], computed: [total] })]).join('\n').includes('computed'), true);
  assert.deepEqual(describeChange([need()], [need({ computed: [{ ...count, how: 'Other words' }, total] })]), []);
});

const inventory = {
  moduleName: 'shop',
  entities: [
    { entityId: 'Order', fields: [{ path: 'id', derived: false }], references: [], ruleIds: ['totalOfLines'], events: [] },
    { entityId: 'Line', fields: [{ path: 'details.amount', derived: false }, { path: 'details.quantity', derived: false }], references: [{ field: 'orderId', to: 'Order', required: true }], ruleIds: [], events: [] },
    { entityId: 'Tax', fields: [{ path: 'details.rate', derived: false }], references: [], ruleIds: [], events: [] },
  ],
  rules: [{ ruleId: 'totalOfLines', text: 'The total is the sum of the lines.' }],
  grants: [],
  routes: [],
} as unknown as ModuleInventory;

void test('d1_476 s7: the rules and the data of a calculation reach the direct slice of the route', () => {
  const slice = (needs: L1Need[], usedInventory = inventory) => sliceOf(usedInventory, routeSliceInput(usedInventory, 'shop.orders.show', needs, [], []));
  const withTotal = slice([need({ computed: [total], wants: ['order.id', 'order.total'], rules: [] })]);
  assert.ok('rule:totalOfLines' in withTotal, 'the rule of the calculation is read');
  assert.ok('entity:Line' in withTotal, 'the entity of a datum is read, found by its field');
  assert.equal('entity:Tax' in withTotal, false);
  const changed = { ...inventory, entities: inventory.entities.map(entity => entity.entityId === 'Line' ? { ...entity, fields: [...entity.fields, { path: 'details.discount', derived: false }] } : entity) } as unknown as ModuleInventory;
  assert.deepEqual(sliceChanges(withTotal, slice([need({ computed: [total], wants: ['order.id', 'order.total'], rules: [] })], changed)), ['entity:Line']);
  const without = slice([need({ computed: [], wants: ['order.id'], rules: [] })]);
  assert.equal('entity:Line' in without, false);
});

void test('d1_476 s7: the packages of the decision and of the use case carry `computed` only when there is one', () => {
  const line = (computed?: L1NeedComputed[]): Record<string, unknown> => JSON.parse(renderNeedLine({ endpoint: 'shop.orders.show', needId: 'show', purpose: 'p', params: [], wants: ['order.total'], writes: false, rules: [], ...(computed ? { computed } : {}), held: [], heldLeaves: [] } as DecisionNeed));
  assert.deepEqual(line([total]).computed, [total]);
  assert.equal('computed' in line(), false);
  assert.equal('computed' in line([]), true === false, 'an empty list is written by the caller only when it has rows');
});

void test('d1_476 s7: the report has one line for each calculated value, with the rules or the reading, the data and the calculation', () => {
  const text = computedLines('shop.orders.show', [need()]).join('\n');
  assert.match(text, /computed order\.total \(show\): rules totalOfLines; from amount, quantity; how: Sum, over the lines/);
  assert.match(text, /computed order\.lineCount \(show\): reading: The lines counted are the ones the order holds; from Line; how: Count the lines/);
  assert.deepEqual(computedLines('shop.orders.show', [need({ computed: [] })]), []);
});

const usecase = (patch: Partial<L1UsecaseDef> = {}): L1UsecaseDef => ({
  artifactType: 'l1Usecase', usecaseId: 'showOrder', purpose: 'Show', input: {}, output: {}, reads: [{ entity: 'Order', port: 'OrderPort', function: 'read_byId' }], checks: [],
  computes: [], writes: [], events: [], authority: [], serves: [{ endpoint: 'shop.orders.show', needId: 'show', args: {} }], ...patch,
} as unknown as L1UsecaseDef);

void test('d1_476 s7: a warning, not a refusal, for a use case that serves a calculated value without writing it or reading its data', () => {
  const routes = [{ routeId: 'shop.orders.show', needs: [need({ computed: [total], wants: ['order.id', 'order.total'] })] }];
  const lines = computedWarnings(inventory, routes, [{ name: 'showOrder', def: usecase() }]);
  assert.ok(lines.some(line => /no computes entry for order\.total/.test(line)));
  assert.ok(lines.some(line => /amount \(of Line\) is not covered by a read of the use case/.test(line)));
  const good = usecase({ reads: [{ entity: 'Order' }, { entity: 'Line' }] as never, computes: [{ field: 'total', rule: 'totalOfLines', formula: 'Sum amount times quantity over the lines.' }] as never });
  assert.deepEqual(computedWarnings(inventory, routes, [{ name: 'showOrder', def: good }]), []);
});
