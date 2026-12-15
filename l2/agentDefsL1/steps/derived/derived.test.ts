/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/derived.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { adapterFilledLeaves } from '/_102021_/l2/helpers/l1Defs/derivedFill.js';
import { buildDerivedDef, checkDerivedShape, derivedDefRef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { checkDerivedAnswer, type DerivedFacts } from '/_102021_/l2/agentDefsL1/steps/derived/checkDerived.js';
import { derivedPackage, readDerivedAnswer } from '/_102021_/l2/agentDefsL1/steps/derived/derivedPackage.js';
import { derivedOfEntity, entitiesNeedingDerived } from '/_102021_/l2/agentDefsL1/steps/derived/derivedFacts.js';
import type { InventoryEntity, ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

// A restaurant: a tab sums its items; a member of the staff has a login e-mail the platform gives and loyalty points the module counts.
const field = (path: string, derived = false, type = 'string') => ({ path, type, required: false, derived, description: `The ${path}.` });
const TAB = { entityId: 'Tab', title: 'Tab', description: 'The bill of a table.', kind: 'entity', ruleIds: ['tabTotalIsSumOfItems'], events: [], fields: [field('id', true, 'uuid'), field('version', true, 'integer'), field('details', true, 'object'), field('details.total', true, 'money'), field('details.openedAt', false)] } as unknown as InventoryEntity;
const ITEM = { entityId: 'TabItem', title: 'Item', description: 'An item of a tab.', kind: 'entity', ruleIds: [], events: [], fields: [field('id', true, 'uuid'), field('tabId'), field('details.price', false, 'money'), field('details.quantity', false, 'integer')] } as unknown as InventoryEntity;
const STAFF = { entityId: 'Staff', title: 'Staff', description: 'A person that serves.', kind: 'role', ruleIds: [], events: [], fields: [field('details.identification.status', true), field('details.identification.name'), field('details.restaurant.loginEmail', true), field('details.restaurant.points', true, 'integer')] } as unknown as InventoryEntity;
const INVENTORY = { entities: [TAB, ITEM, STAFF], rules: [{ ruleId: 'tabTotalIsSumOfItems', text: 'The total of a tab is the sum of price times quantity of its items.', entities: ['Tab'] }], routes: [], grants: [] } as unknown as ModuleInventory;

void test('d1_477 s1d: the record carries id, version and the keys of the platform catalog of a role; the rest is the module\'s to explain, by kind and by the catalog, never by a name of ours', () => {
  assert.deepEqual(derivedOfEntity(TAB, 'restaurant'), { entityId: 'Tab', carried: ['id', 'version'], notCarried: ['details.total'] }, 'a container of derived fields is not a leaf');
  assert.deepEqual(derivedOfEntity(STAFF, 'restaurant'), { entityId: 'Staff', carried: ['details.identification.status'], notCarried: ['details.restaurant.loginEmail', 'details.restaurant.points'] });
  assert.deepEqual(derivedOfEntity(ITEM, 'restaurant'), { entityId: 'TabItem', carried: ['id'], notCarried: [] });
  assert.deepEqual(entitiesNeedingDerived([TAB, ITEM, STAFF], 'restaurant').map(item => item.entityId), ['Staff', 'Tab']);
});

const ADAPTER = `export class StaffAdapter {
  async read_byId(id: string) {
    const loginEmail = await this.ctx.mdm.identity.getLoginEmail(id);
    return { id, details: { restaurant: { loginEmail } } };
  }
  async locate_users() {
    return { items: [] };
  }
}`;

const facts = (entity: ReturnType<typeof derivedOfEntity>, patch: Partial<DerivedFacts> = {}): DerivedFacts => ({
  entity,
  fields: [
    { entityId: 'Tab', path: 'details.total', notCarried: true },
    { entityId: 'TabItem', path: 'details.price', notCarried: false },
    { entityId: 'TabItem', path: 'details.quantity', notCarried: false },
    { entityId: 'TabItem', path: 'details.total', notCarried: false },
    { entityId: 'TabItem', path: 'tabId', notCarried: false },
    { entityId: 'Staff', path: 'details.restaurant.loginEmail', notCarried: true },
    { entityId: 'Staff', path: 'details.restaurant.points', notCarried: true },
  ],
  rules: new Set(['tabTotalIsSumOfItems']),
  portFunctions: new Set(['TabItemPort.listByForeignKey', 'StaffPort.read_byId', 'TabPort.read_byId']),
  ownFunctions: new Set(['read_byId', 'locate_users']),
  adapterSource: null,
  ...patch,
});
const TAB_FACTS = facts(derivedOfEntity(TAB, 'restaurant'), { ownFunctions: new Set(['read_byId']) });
const COMPUTED_TOTAL = { field: 'details.total', answer: 'computed' as const, rules: ['tabTotalIsSumOfItems'], from: ['details.price', 'details.quantity'], how: 'Sum price times quantity over the items of the tab.', list: 'One read of the items of each tab.', ports: ['TabItemPort.listByForeignKey'] };

void test('d1_477 s1d: a computed answer with the rule, the data and the port that reads them passes; the rules and the data are the L4\'s', () => {
  assert.deepEqual(checkDerivedAnswer(TAB_FACTS, { fields: [COMPUTED_TOTAL], unexplained: [] }), { errors: [], pending: [] });
  const bad = checkDerivedAnswer(TAB_FACTS, { fields: [{ ...COMPUTED_TOTAL, rules: ['noSuchRule'], from: ['tabTotalIsSumOfItems', 'details.total', 'discount'], ports: ['TabItemPort.sum'] }], unexplained: [] }).errors.join('\n');
  assert.match(bad, /noSuchRule is not a rule of the L4/u);
  assert.match(bad, /tabTotalIsSumOfItems is a rule, not a datum/u);
  assert.match(bad, /details\.total is the field itself and also a field of TabItem: name the one you mean with its entity, as <Entity>\.<path>/u);
  assert.match(bad, /discount is not in the L4: the value cannot be computed, declare the gap/u);
  assert.match(bad, /TabItemPort\.sum is not a function of a port of the module/u);
});

void test('d1_477 s1d: each field the record lacks has ONE answer: a missing one, an extra one and a double one are refused, with the name', () => {
  assert.match(checkDerivedAnswer(TAB_FACTS, { fields: [], unexplained: [] }).errors.join('\n'), /details\.total has no answer: computed, platform or gap/u);
  assert.match(checkDerivedAnswer(TAB_FACTS, { fields: [COMPUTED_TOTAL, { ...COMPUTED_TOTAL, field: 'details.openedAt' }], unexplained: [] }).errors.join('\n'), /details\.openedAt is not a derived field that the record of Tab lacks/u);
  assert.match(checkDerivedAnswer(TAB_FACTS, { fields: [COMPUTED_TOTAL, COMPUTED_TOTAL], unexplained: [] }).errors.join('\n'), /details\.total is answered twice/u);
});

void test('d1_477 s1d: a gap says what is missing; a field the system records at a moment stops the unit with its name', () => {
  const gap = { field: 'details.total', answer: 'gap' as const, gap: { what: 'The discount of a tab is not in the L4.', basedOn: ['discount'] } };
  assert.deepEqual(checkDerivedAnswer(TAB_FACTS, { fields: [gap], unexplained: [] }), { errors: [], pending: [] });
  assert.match(checkDerivedAnswer(TAB_FACTS, { fields: [{ ...gap, gap: { what: '', basedOn: [] } }], unexplained: [] }).errors.join('\n'), /gap needs what and basedOn/u);
  assert.match(checkDerivedAnswer(TAB_FACTS, { fields: [], unexplained: ['details.total'] }).errors.join('\n'), /STOPPED Tab: details\.total is recorded by the system at a moment/u);
});

void test('d1_477 s1d: "platform" is checked in the adapter: said for what the adapter fills it passes; said for what it does not fill (a sum of the module) is refused and the repair asks for the account', () => {
  const staff = derivedOfEntity(STAFF, 'restaurant');
  const withAdapter = facts(staff, { adapterSource: ADAPTER });
  const login = { field: 'details.restaurant.loginEmail', answer: 'platform' as const, portFunction: 'read_byId', basis: 'The login e-mail is read from the platform login.' };
  const points = { field: 'details.restaurant.points', answer: 'computed' as const, rules: [], from: ['details.price'], how: 'Count the points of the member.', list: 'One read for each member.', ports: ['StaffPort.read_byId'] };
  assert.deepEqual(checkDerivedAnswer(withAdapter, { fields: [login, points], unexplained: [] }).errors, []);
  // the control: "platform" for the field the module counts, which no adapter fills from a platform call
  const lie = checkDerivedAnswer(withAdapter, { fields: [login, { field: points.field, answer: 'platform', portFunction: 'read_byId', basis: 'The platform keeps the points.' }], unexplained: [] }).errors.join('\n');
  assert.match(lie, /the adapter does not fill points from a platform call in read_byId: the platform does not give it; explain the account \(computed, with the rule and the data\) or declare the gap/u);
  // a function the adapter fills in another place is not the one said
  assert.match(checkDerivedAnswer(withAdapter, { fields: [{ ...login, portFunction: 'locate_users' }, points], unexplained: [] }).errors.join('\n'), /does not fill loginEmail from a platform call in locate_users/u);
  assert.match(checkDerivedAnswer(withAdapter, { fields: [{ ...login, portFunction: 'ghost' }, points], unexplained: [] }).errors.join('\n'), /ghost is not a function of the port of Staff/u);
});

void test('d1_477 s1d: with no adapter yet, "platform" stays pending with the name, and what the adapter fills is read by method', () => {
  const staff = facts(derivedOfEntity(STAFF, 'restaurant'));
  const login = { field: 'details.restaurant.loginEmail', answer: 'platform' as const, portFunction: 'read_byId', basis: 'From the platform login.' };
  const points = { field: 'details.restaurant.points', answer: 'gap' as const, gap: { what: 'The points rule is not in the L4.', basedOn: ['pointsRule'] } };
  const check = checkDerivedAnswer(staff, { fields: [login, points], unexplained: [] });
  assert.deepEqual(check.errors, []);
  assert.match(check.pending.join('\n'), /details\.restaurant\.loginEmail \(read_byId\): the adapter of Staff is not written yet/u);
  assert.deepEqual(adapterFilledLeaves(ADAPTER, ['loginEmail', 'points']), { read_byId: ['loginEmail'] });
});

void test('d1_477 s1d: the answer of the tool is read as the def keeps it, each answer with only what it needs; the def has its file and its shape', () => {
  const answer = readDerivedAnswer([{ type: 'flexible', result: { toolName: 'writeDerived', arguments: JSON.stringify({ fields: [
    { field: 'details.total', answer: 'computed', rules: ['tabTotalIsSumOfItems'], from: ['details.price'], how: 'Sum.', list: 'One read for each tab.', ports: ['TabItemPort.listByForeignKey'], portFunction: '', basis: '', gapWhat: '', gapBasedOn: [] },
    { field: 'details.restaurant.loginEmail', answer: 'platform', rules: [], from: [], how: '', list: '', ports: [], portFunction: 'read_byId', basis: 'From the login.', gapWhat: '', gapBasedOn: [] },
    { field: 'details.restaurant.points', answer: 'gap', rules: [], from: [], how: '', list: '', ports: [], portFunction: '', basis: '', gapWhat: 'No rule.', gapBasedOn: ['pointsRule'] },
  ], unexplained: [] }) } }]);
  assert.deepEqual(Object.keys(answer.fields[0] ?? {}).sort(), ['answer', 'field', 'from', 'how', 'list', 'ports', 'rules']);
  assert.deepEqual(Object.keys(answer.fields[1] ?? {}).sort(), ['answer', 'basis', 'field', 'portFunction']);
  assert.deepEqual(answer.fields[2]?.gap, { what: 'No rule.', basedOn: ['pointsRule'] });
  const def = buildDerivedDef('Staff', answer.fields);
  assert.deepEqual(checkDerivedShape(def), []);
  assert.equal(derivedDefRef('restaurant', 'Staff'), 'restaurant/layer_2_application/derived/StaffDerived.defs.ts');
  assert.match(renderDerivedDef(def), /^export const definition = \{[\s\S]*"artifactType": "l1Derived"/u);
  assert.throws(() => readDerivedAnswer({ arguments: { fields: [] } }), /needs fields and unexplained/u);
});

void test('d1_477 s1d: the package says which fields the record lacks, the words of the L4, the data of the other entities, the rules, the ports and the adapter', () => {
  const text = derivedPackage({ inventory: INVENTORY, entity: TAB, derived: derivedOfEntity(TAB, 'restaurant'), portLines: ['TabItemPort.listByForeignKey (field, value) -> Row[]: Lists the items of a tab.'], adapterSource: null });
  assert.match(text, /# Derived fields the record does NOT carry[\s\S]*- details\.total \(money\): The details\.total\./u);
  assert.match(text, /# Derived fields the record carries[\s\S]*- id\n- version/u);
  assert.match(text, /# Fields of the other entities[\s\S]*- TabItem \(entity\): id\?, tabId|- TabItem \(entity\):/u);
  assert.match(text, /- tabTotalIsSumOfItems: The total of a tab is the sum of price times quantity of its items\./u);
  assert.match(text, /TabItemPort\.listByForeignKey/u);
  assert.match(text, /# Adapter of the entity\n\(not written yet\)/u);
});

void test('d1_477 s1e: the platform catalog counts only OUTSIDE the block of the module: a key of the catalog inside `details.<module>` is the module\'s to explain', () => {
  const shop = { entityId: 'Order', title: 'Order', description: 'An order.', kind: 'role', ruleIds: [], events: [], fields: [field('details.shop.status', true), field('details.identification.status', true)] } as unknown as InventoryEntity;
  assert.deepEqual(derivedOfEntity(shop, 'shop'), { entityId: 'Order', carried: ['details.identification.status'], notCarried: ['details.shop.status'] });
  assert.deepEqual(derivedOfEntity(shop, 'other'), { entityId: 'Order', carried: ['details.identification.status', 'details.shop.status'], notCarried: [] });
});

void test('d1_477 s1e: the total of an order from the total of its lines is the commonest datum there is: the same path of ANOTHER entity is not "the value itself"', () => {
  const order = derivedOfEntity(TAB, 'restaurant');
  const orderFacts = facts(order, { ownFunctions: new Set(['read_byId']) });
  const qualified = { ...COMPUTED_TOTAL, from: ['TabItem.details.total'] };
  assert.deepEqual(checkDerivedAnswer(orderFacts, { fields: [qualified], unexplained: [] }).errors, []);
  assert.match(checkDerivedAnswer(orderFacts, { fields: [{ ...COMPUTED_TOTAL, from: ['Tab.details.total'] }], unexplained: [] }).errors.join('\n'), /from Tab\.details\.total is the value itself/u);
});

void test('d1_477 s1e: a derived field of ANOTHER entity that its record does not carry is no datum (it would be read empty); one of the same entity is', () => {
  const staff = derivedOfEntity(STAFF, 'restaurant');
  const staffFacts = facts(staff, { adapterSource: null });
  const useOther = { field: 'details.restaurant.points', answer: 'computed' as const, rules: [], from: ['Tab.details.total'], how: 'Count what the tab owes.', list: 'One read.', ports: ['TabPort.read_byId'] };
  assert.match(checkDerivedAnswer(staffFacts, { fields: [useOther, { field: 'details.restaurant.loginEmail', answer: 'gap', gap: { what: 'x', basedOn: ['y'] } }], unexplained: [] }).errors.join('\n'), /Tab\.details\.total is a derived field of Tab that its record does not carry: use the data it is worked out from/u);
  const same = { ...useOther, from: ['Staff.details.restaurant.loginEmail'] };
  assert.doesNotMatch(checkDerivedAnswer(staffFacts, { fields: [same, { field: 'details.restaurant.loginEmail', answer: 'gap', gap: { what: 'x', basedOn: ['y'] } }], unexplained: [] }).errors.join('\n'), /does not carry/u);
});

void test('d1_477 s1e: what the answers rest on is recorded, by name and hash; a rule or a datum that changes in the L4 changes it', async () => {
  const { derivedSlice, sliceChanged } = await import('/_102021_/l2/agentDefsL1/steps/derived/derivedSlice.js');
  const before = derivedSlice(INVENTORY, 'Tab', [COMPUTED_TOTAL]);
  assert.deepEqual(Object.keys(before).sort(), ['data:TabItem.details.price', 'data:TabItem.details.quantity', 'field:Tab.details.total', 'rule:tabTotalIsSumOfItems']);
  assert.deepEqual(sliceChanged(before, derivedSlice(INVENTORY, 'Tab', [COMPUTED_TOTAL])), []);
  const ruleChanged = { ...INVENTORY, rules: [{ ...INVENTORY.rules[0]!, text: 'The total of a tab is the sum of its items, less the discount.' }] } as unknown as ModuleInventory;
  assert.deepEqual(sliceChanged(before, derivedSlice(ruleChanged, 'Tab', [COMPUTED_TOTAL])), ['rule:tabTotalIsSumOfItems']);
  const dataChanged = { ...INVENTORY, entities: INVENTORY.entities.map(item => item.entityId === 'TabItem' ? { ...item, fields: [...item.fields, field('details.price', false, 'integer')] } : item) } as unknown as ModuleInventory;
  assert.deepEqual(sliceChanged(before, derivedSlice(dataChanged, 'Tab', [COMPUTED_TOTAL])), ['data:TabItem.details.price']);
  assert.deepEqual(sliceChanged(undefined, before), ['(no slice recorded)']);
});
