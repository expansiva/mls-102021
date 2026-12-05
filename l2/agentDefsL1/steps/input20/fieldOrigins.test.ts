/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/fieldOrigins.test.ts" enhancement="_blank"/>

// d1_413 s2: the closed question for where a system-filled field comes from.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1RequestGapAnswer } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { fieldOriginGaps, fieldOriginKey, fieldOriginRoute, readFieldOrigins } from '/_102021_/l2/agentDefsL1/steps/input20/fieldOrigins.js';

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
