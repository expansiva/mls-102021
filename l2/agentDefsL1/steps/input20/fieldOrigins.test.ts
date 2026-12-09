/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/fieldOrigins.test.ts" enhancement="_blank"/>

// d1_413 s2: the closed question for where a system-filled field comes from.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1RequestGapAnswer } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { codeRegisterOrigins, fieldOriginGaps, fieldOriginKey, fieldOriginRoute, readFieldOrigins } from '/_102021_/l2/agentDefsL1/steps/input20/fieldOrigins.js';

function entity(entityId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    entityId,
    kind: extra.kind ?? 'entity',
    subtype: extra.subtype,
    storage: { target: 'moduleDatabase' },
    relationships: extra.relationships ?? {},
    capabilities: extra.capabilities ?? {},
    record: { fields: extra.fields },
    ...(extra.lifecycleStates ? { lifecycleStates: extra.lifecycleStates } : {}),
  };
}

const entities = {
  Item: entity('Item', {
    relationships: {
      gear: { relationshipId: 'itemGear', to: 'Gear' },
      person: { relationshipId: 'itemPerson', to: 'Member' },
      missing: { relationshipId: 'itemGone', to: 'Nowhere' },
    },
    fields: {
      id: { type: 'uuid', derived: true, filledBy: 'system' },
      version: { type: 'integer', derived: true, filledBy: 'system' },
      openedAt: { type: 'timestamp', filledBy: 'system', description: 'When it opened.' },
      total: { type: 'money', derived: true, filledBy: 'system', description: 'A calculation the domain already states.' },
      gearId: { type: 'record', filledBy: 'system', to: ['Gear'], description: 'The gear this item names.' },
      memberId: { type: 'record', filledBy: 'system', to: ['Member'], description: 'The person of the session.' },
      note: { type: 'string', description: 'Typed by the person.' },
      status: {
        type: 'enum',
        filledBy: 'system',
        description: 'The lifecycle state.',
        values: [{ value: 'open' }, { value: 'closed' }],
      },
      currency: {
        type: 'enum',
        filledBy: 'system',
        description: 'A currency that is not the lifecycle.',
        values: [{ value: 'BRL' }, { value: 'USD' }],
      },
      details: {
        type: 'object',
        filledBy: 'system',
        fields: {
          price: { type: 'money', filledBy: 'system', description: 'Copied from the gear price.' },
        },
      },
    },
    lifecycleStates: [{ state: 'open' }, { state: 'closed' }],
  }),
  Gear: entity('Gear', {
    kind: 'role',
    subtype: 'AssetEquipment',
    capabilities: { 'register.createOrAttach': 'Create the gear.', 'read.byId': 'Read it.' },
    fields: {
      id: { type: 'uuid', derived: true },
      price: { type: 'money', description: 'Daily price.' },
      label: { type: 'string' },
    },
  }),
  Member: entity('Member', {
    kind: 'role',
    subtype: 'Person',
    capabilities: { 'register.createOrAttach': 'Attach the person.', 'read.byId': 'Read the person.' },
    fields: { id: { type: 'uuid', derived: true } },
  }),
  Idle: entity('Idle', { fields: { stamp: { type: 'string', filledBy: 'system', description: 'Never written.' } } }),
};

const usecases = [
  { entity: 'Item', operation: 'create' },
  { entity: 'Item', operation: 'list' },
  { entity: 'Idle', operation: 'list' },
];

void test('a gap is born only for a system field a write usecase stores, and the code closes the candidates', () => {
  const gaps = fieldOriginGaps({ entities, usecases });
  assert.deepEqual(gaps.map(gap => gap.field), ['currency', 'details.price', 'gearId', 'memberId']);
  const gear = gaps.find(gap => gap.field === 'gearId');
  assert.ok(gear);
  assert.equal(gear.candidates.includes('session'), false);
  assert.ok(gear.candidates.includes('input'));
  assert.ok(gear.candidates.includes('fromRelated:itemGear.price') === false);
  assert.ok(gear.candidates.includes('resolve:register.createOrAttach'));
  assert.equal(gear.candidates.includes('resolve:read.byId'), false);
  assert.equal(gear.candidates.includes('fromRelated:itemGone.label'), false);
  assert.match(gear.description, /The gear this item names/);
  assert.match(gear.description, /itemGear → Gear/);
  const member = gaps.find(gap => gap.field === 'memberId');
  assert.ok(member?.candidates.includes('session'));
  const price = gaps.find(gap => gap.field === 'details.price');
  assert.ok(price?.candidates.includes('fromRelated:itemGear.price'));
  assert.equal(price?.candidates.includes('fromRelated:itemGear.label'), false);
  assert.equal(price?.candidates.includes('session'), false);
  assert.deepEqual(price?.candidates.slice(0, 2), ['input', 'computed']);
  assert.equal(gear.candidates.includes('computed'), false);
  assert.equal(member?.candidates.includes('computed'), false);
});

void test('d1_413 s2b: the lifecycle state field is not a gap; computed is only for a field that is not a reference', () => {
  const gaps = fieldOriginGaps({ entities, usecases });
  assert.equal(gaps.some(gap => gap.field === 'status'), false);
  const currency = gaps.find(gap => gap.field === 'currency');
  assert.ok(currency);
  assert.ok(currency.candidates.includes('computed'));
  const price = gaps.find(gap => gap.field === 'details.price');
  assert.ok(price);
  const accepted = readFieldOrigins(gaps, new Map([[fieldOriginRoute('Item', 'details.price'), [{ path: fieldOriginKey('Item', 'details.price'), choice: 'computed' }]]]));
  assert.equal(accepted.origins['Item.details.price'], 'computed');
  assert.deepEqual(accepted.invalid, []);
  const refused = readFieldOrigins(gaps, new Map([[fieldOriginRoute('Item', 'gearId'), [{ path: fieldOriginKey('Item', 'gearId'), choice: 'computed' }]]]));
  assert.equal(refused.origins['Item.gearId'], undefined);
  assert.equal(refused.invalid[0]?.choice, 'computed');
});

void test('a choice outside the candidates is FIELD_ORIGIN_INVALID; a missing route stays pending', () => {
  const gaps = fieldOriginGaps({ entities, usecases });
  const gear = gaps.find(gap => gap.field === 'gearId');
  assert.ok(gear);
  const route = fieldOriginRoute('Item', 'gearId');
  const bad = new Map<string, D1RequestGapAnswer[]>([[route, [{ path: fieldOriginKey('Item', 'gearId'), choice: 'session' }]]]);
  const refused = readFieldOrigins(gaps, bad);
  assert.equal(refused.origins['Item.gearId'], undefined);
  assert.equal(refused.invalid[0]?.choice, 'session');
  assert.ok(refused.invalid[0]?.candidates.includes('input'));
  const none = new Map<string, D1RequestGapAnswer[]>([[route, [{ path: fieldOriginKey('Item', 'gearId'), choice: 'none' }]]]);
  assert.equal(readFieldOrigins(gaps, none).invalid.length, 1);
  const pending = readFieldOrigins(gaps, new Map());
  assert.deepEqual(pending.origins, {});
  assert.deepEqual(pending.invalid, []);
  const ok = new Map<string, D1RequestGapAnswer[]>([[route, [{ path: fieldOriginKey('Item', 'gearId'), choice: 'input' }]]]);
  assert.equal(readFieldOrigins(gaps, ok).origins['Item.gearId'], 'input');
});

// d1_432: the candidates two N:1 relationships away, with the path in words and the L4 description of each source; a real answer keeps its old question.
const FEE_ENTITIES = {
  Fee: entity('Fee', {
    relationships: {
      enrollment: { relationshipId: 'feeEnrollment', to: 'Enrollment', cardinality: 'N:1' },
      payments: { relationshipId: 'feePayments', to: 'Payment', cardinality: '1:N' },
    },
    fields: {
      id: { type: 'uuid', derived: true, filledBy: 'system' },
      value: { type: 'money', filledBy: 'system', description: 'Value of the fee.' },
    },
  }),
  Enrollment: entity('Enrollment', {
    relationships: {
      plan: { relationshipId: 'enrollmentPlan', to: 'Plan', cardinality: 'N:1' },
      fee: { relationshipId: 'enrollmentFee', to: 'Fee', cardinality: 'N:1' },
    },
    fields: { id: { type: 'uuid' }, price: { type: 'money', description: 'Price agreed at the enrollment.' } },
  }),
  Plan: entity('Plan', { fields: { id: { type: 'uuid' }, details: { type: 'object', fields: { value: { type: 'money', description: 'Monthly value of the plan.' } } } } }),
  Payment: entity('Payment', { fields: { id: { type: 'uuid' }, amount: { type: 'money', description: 'Paid.' } } }),
};
const FEE_USECASES = [{ entity: 'Fee', operation: 'create' }];
const FEE_ROUTE = fieldOriginRoute('Fee', 'value');
const answeredWith = (choice: string): ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>> => new Map([[FEE_ROUTE, [{ path: 'Fee.value', kind: 'fieldOrigin', choice } as D1RequestGapAnswer]]]);

void test('d1_432: a field with no real source gets the candidates two N:1 relationships away, with the path and the L4 description', () => {
  const [gap] = fieldOriginGaps({ entities: FEE_ENTITIES, usecases: FEE_USECASES });
  assert.ok(gap.candidates.includes('fromRelated:feeEnrollment.enrollmentPlan.details.value'));
  assert.ok(gap.candidates.includes('fromRelated:feeEnrollment.price'), 'the candidate of one relationship stays');
  assert.deepEqual(gap.candidates.filter(item => item.startsWith('fromRelated:') && item.slice('fromRelated:'.length).split('.').length > 2 && !item.startsWith('fromRelated:feeEnrollment.enrollmentPlan.')), [], 'no two-hop through the cycle back to the entity or through a 1:N');
  assert.match(gap.description, /Fee → Enrollment \(feeEnrollment\) → Plan \(enrollmentPlan\): Plan\.details\.value — Monthly value of the plan\./u);
});

void test('d1_432: an answer that is a real source keeps its old question; computed, none and no answer reopen with the new candidates', () => {
  const old = fieldOriginGaps({ entities: FEE_ENTITIES, usecases: FEE_USECASES, answers: answeredWith('fromRelated:feeEnrollment.price') })[0];
  assert.equal(old.candidates.some(item => item.includes('enrollmentPlan')), false);
  assert.doesNotMatch(old.description, /two relationships away/u);
  for (const choice of ['computed', 'none']) {
    const reopened = fieldOriginGaps({ entities: FEE_ENTITIES, usecases: FEE_USECASES, answers: answeredWith(choice) })[0];
    assert.ok(reopened.candidates.includes('fromRelated:feeEnrollment.enrollmentPlan.details.value'), choice);
  }
  const two = fieldOriginGaps({ entities: FEE_ENTITIES, usecases: FEE_USECASES, answers: answeredWith('fromRelated:feeEnrollment.enrollmentPlan.details.value') })[0];
  assert.ok(two.candidates.includes('fromRelated:feeEnrollment.enrollmentPlan.details.value'), 'the answered two-hop choice stays valid and the key stays');
  assert.deepEqual(readFieldOrigins([two], answeredWith('fromRelated:feeEnrollment.enrollmentPlan.details.value')).origins, { [fieldOriginKey('Fee', 'value')]: 'fromRelated:feeEnrollment.enrollmentPlan.details.value' });
});

void test('d1_432: a field whose relationships are only 1:N, or that is a reference, gets no new candidate', () => {
  const only = { A: entity('A', { relationships: { bs: { relationshipId: 'aBs', to: 'B', cardinality: '1:N' } }, fields: { v: { type: 'money', filledBy: 'system' } } }), B: entity('B', { relationships: { cs: { relationshipId: 'bCs', to: 'C', cardinality: '1:N' } }, fields: { v: { type: 'money' } } }), C: entity('C', { fields: { v: { type: 'money' } } }) };
  const [gap] = fieldOriginGaps({ entities: only, usecases: [{ entity: 'A', operation: 'create' }] });
  assert.equal(gap.candidates.some(item => item.split('.').length > 2 && item.startsWith('fromRelated:aBs')), false);
  assert.doesNotMatch(gap.description, /two relationships away/u);
});

const ORDER_ENTITIES = {
  Order: entity('Order', {
    relationships: { client: { relationshipId: 'client', to: 'Client' } },
    fields: {
      clientId: { type: 'record', required: true, to: ['Client'], description: 'The client of the order.' },
      openedAt: { type: 'timestamp', filledBy: 'system', description: 'When it opened.' },
    },
  }),
  Client: entity('Client', {
    kind: 'role',
    subtype: 'Person',
    capabilities: { 'register.createOrAttach': 'Attach the person.' },
    fields: { id: { type: 'uuid', derived: true } },
  }),
};

void test('d1_448: a create route with the person fields and without the fk closes register.createOrAttach without a question', () => {
  const routes = [{ entityId: 'Order', rootNames: ['details', 'name', 'docType', 'docId', 'countryCode', 'contacts'] }];
  const origins = codeRegisterOrigins({ entities: ORDER_ENTITIES, routes });
  assert.deepEqual(origins, { 'Order.clientId': 'resolve:register.createOrAttach' });
  const gaps = fieldOriginGaps({ entities: ORDER_ENTITIES, usecases: [{ entity: 'Order', operation: 'create' }], codeOrigins: origins });
  assert.equal(gaps.some(gap => gap.field === 'clientId'), false);
  assert.equal(gaps.some(gap => gap.field === 'openedAt'), false);
});

void test('d1_448: a route that already brings the fk, or that names the person fields differently, stays on the question', () => {
  const withFk = codeRegisterOrigins({
    entities: ORDER_ENTITIES,
    routes: [{ entityId: 'Order', rootNames: ['client', 'name', 'countryCode'] }],
  });
  assert.deepEqual(withFk, {});
  const otherNames = codeRegisterOrigins({
    entities: ORDER_ENTITIES,
    routes: [{ entityId: 'Order', rootNames: ['personName', 'country'] }],
  });
  assert.deepEqual(otherNames, {});
  const asked = fieldOriginGaps({ entities, usecases });
  assert.ok(asked.some(gap => gap.field === 'memberId'));
});
