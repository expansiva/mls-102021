/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.test.ts" enhancement="_blank"/>

// d1_429 s1: an arrival that creates or updates a role of the MDM finds the person by the id its fk row of the map carries; what to do when the person is not there is asked once (resolve25),
// checked by code, and a gap holds the arrival. The entity that is not a role stays as d1_232 made it.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1InputProblem, D1PendingArrival, D1SelectedRequest } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { arrivalNotFoundAnswers, arrivalNotFoundGaps, arrivalNotFoundKey, arrivalNotFoundOutcome, arrivalNotFoundRoute, ARRIVAL_NOT_FOUND_PATH } from '/_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.js';
import { deriveConsumeRequests, type D1ConsumeLine } from '/_102021_/l2/agentDefsL1/steps/input20/deriveConsume.js';
import { arrivalNotFoundUnits, checkResolveReply, isArrivalValueUnit, selectionAskedUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';

const PAYER = {
  kind: 'role',
  description: 'Person who owes the invoices.',
  capabilities: { 'read.byId': 'Reads a payer by id.', 'register.createOrAttach': 'Creates the payer when it does not exist and marks it with the financial role.' },
  record: {
    fields: {
      id: { type: 'uuid', required: true, derived: true },
      details: {
        type: 'object',
        required: true,
        fields: {
          identification: {
            type: 'object',
            fields: {
              subtype: { type: 'enum', required: true, derived: true },
              name: { type: 'string', required: true },
              countryCode: { type: 'string', required: true },
              docId: { type: 'string' },
            },
          },
        },
      },
    },
  },
};
const INVOICE = {
  relationships: { payer: { relationshipId: 'payerOfInvoice', to: 'Payer', via: 'Invoice.payerId', cardinality: 'N:1', mode: 'fk', required: true } },
};
const PRODUCT = { record: { fields: { id: { type: 'uuid' } } }, uniqueKeys: [['sku']] };

const MAPS = [
  { field: 'Invoice.payerId', from: 'Fee.studentId' },
  { field: 'Invoice.amount', from: 'Fee.value' },
];
const LINE: D1ConsumeLine = {
  from: 'academy',
  eventId: 'feeIssued',
  description: 'A monthly fee was issued.',
  entries: [{ entityId: 'Invoice', effects: ['create'] }, { entityId: 'Payer', effects: ['create', 'update'] }],
  transitionRef: '',
  maps: MAPS,
};
const CONSUMES = 'academy.feeIssued';

function run(line: D1ConsumeLine, answer: string | null, entities: Record<string, unknown> = { Invoice: INVOICE, Payer: PAYER }) {
  const problems: D1InputProblem[] = [];
  const held: D1SelectedRequest[] = [];
  const pendingArrivals: D1PendingArrival[] = [];
  const gaps = arrivalNotFoundGaps({ lines: [line], entities });
  const answers = arrivalNotFoundAnswers(gaps, new Map(answer === null ? [] : [[arrivalNotFoundRoute(CONSUMES, 'Payer'), [{ path: ARRIVAL_NOT_FOUND_PATH, choice: answer }]]]));
  const requests = deriveConsumeRequests({
    moduleName: 'finance',
    lines: [line],
    usecases: [],
    problems,
    entities,
    plannedIds: new Map(),
    removedIds: new Set(),
    takenPages: new Set(),
    held,
    pendingArrivals,
    ...(gaps.length ? { arrivalNotFound: { gaps, answers } } : {}),
  });
  // The usecases are not planned in this harness: their review (USECASE_FROM_CONTRACT) is not what is under test.
  return { requests, problems: problems.filter(item => item.severity === 'review' && item.code !== 'USECASE_FROM_CONTRACT'), held, gaps };
}

void test('the entry of a role found by the fk row of the map asks once, with what the L4 says and what the creation lacks', () => {
  const gaps = arrivalNotFoundGaps({ lines: [LINE], entities: { Invoice: INVOICE, Payer: PAYER } });
  assert.equal(gaps.length, 1);
  assert.deepEqual([gaps[0].consumes, gaps[0].entityId, gaps[0].keyFrom, gaps[0].candidates], [CONSUMES, 'Payer', 'Invoice.payerId', ['refuse', 'skip', 'create']]);
  assert.deepEqual(gaps[0].missing, ['details.identification.name', 'details.identification.countryCode'], 'the required, not derived leaves the map does not fill');
  for (const text of ['A monthly fee was issued.', 'Person who owes the invoices.', 'register.createOrAttach: Creates the payer when it does not exist', 'Invoice.payerId <- Fee.studentId']) assert.match(gaps[0].reason, new RegExp(text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'));
  const units = arrivalNotFoundUnits(gaps);
  assert.deepEqual(units.map(unit => [unit.route, unit.pageId, unit.gaps[0].candidates, unit.gaps[0].kind]), [[`arrivalNotFound:${CONSUMES}:Payer`, 'arrivalNotFound', ['refuse', 'skip', 'create', 'none'], 'arrivalNotFound']]);
  assert.equal(isArrivalValueUnit(units[0]), true);
  assert.deepEqual(selectionAskedUnits({ arrivalNotFoundGaps: gaps }).map(unit => unit.route), [`arrivalNotFound:${CONSUMES}:Payer`]);
  assert.equal(checkResolveReply({ unitId: 'r0', ...units[0] }, { answers: { g0: 'skip' } }).answers.g0, 'skip');
  assert.equal(checkResolveReply({ unitId: 'r0', ...units[0] }, { answers: { g0: 'invent' } }).problems.length, 1);
});

void test('an entity that is not a role, or a role the line does not write, asks nothing', () => {
  assert.deepEqual(arrivalNotFoundGaps({ lines: [LINE], entities: { Invoice: INVOICE, Payer: { ...PAYER, kind: 'entity' } } }), []);
  assert.deepEqual(arrivalNotFoundGaps({ lines: [{ ...LINE, entries: [{ entityId: 'Invoice', effects: ['create'] }, { entityId: 'Payer', effects: ['transition'] }] }], entities: { Invoice: INVOICE, Payer: PAYER } }), []);
});

void test('create with a required field the map does not bring is the gap ARRIVAL_NOT_FOUND_CREATE_WITHOUT_DATA, and the arrival is held (no request)', () => {
  const out = run(LINE, 'create');
  assert.deepEqual(out.problems.map(item => item.code), ['ARRIVAL_NOT_FOUND_CREATE_WITHOUT_DATA']);
  assert.match(out.problems[0].message, /details\.identification\.name, details\.identification\.countryCode/u);
  assert.deepEqual(out.requests, []);
  assert.deepEqual(out.held.map(item => item.route), ['finance.academy.feeIssued']);
});

void test('create with the map bringing the required fields is a choice: the upsert finds the person by the id of the map', () => {
  const full: D1ConsumeLine = { ...LINE, maps: [...MAPS, { field: 'Payer.details.identification.name', from: 'Fee.studentName' }, { field: 'Payer.details.identification.countryCode', from: 'Fee.country' }] };
  const out = run(full, 'create');
  assert.deepEqual(out.problems.map(item => item.code), []);
  assert.deepEqual(out.requests[0]?.upserts, [{ entityId: 'Payer', key: ['id'], keyKind: 'mdmId', keyFrom: 'Invoice.payerId', notFound: 'create' }]);
});

void test('refuse and skip need no data: the arrival is born with the choice in the upsert', () => {
  for (const choice of ['refuse', 'skip'] as const) {
    const out = run(LINE, choice);
    assert.deepEqual(out.problems.map(item => item.code), [], choice);
    assert.deepEqual(out.requests[0]?.upserts, [{ entityId: 'Payer', key: ['id'], keyKind: 'mdmId', keyFrom: 'Invoice.payerId', notFound: choice }]);
    assert.deepEqual(out.held, []);
  }
});

void test('none, no answer or an answer that is not a choice is ARRIVAL_NOT_FOUND_UNSTATED, and the arrival is held', () => {
  for (const answer of ['none', null, 'maybe']) {
    const out = run(LINE, answer);
    assert.deepEqual(out.problems.map(item => item.code), ['ARRIVAL_NOT_FOUND_UNSTATED'], String(answer));
    assert.deepEqual(out.requests, []);
    assert.equal(out.held.length, 1);
  }
  assert.equal('code' in arrivalNotFoundOutcome(undefined, 'create', { consumes: CONSUMES, entityId: 'Payer' }), true, 'no gap, no choice');
});

void test('no row of the map carries the id of the person: ARRIVAL_ROLE_WITHOUT_KEY, no question, the arrival is held', () => {
  const noKey: D1ConsumeLine = { ...LINE, maps: [{ field: 'Invoice.amount', from: 'Fee.value' }] };
  const out = run(noKey, 'refuse');
  assert.deepEqual(out.problems.map(item => item.code), ['ARRIVAL_ROLE_WITHOUT_KEY']);
  assert.deepEqual(out.gaps, []);
  assert.deepEqual(out.requests, []);
  assert.equal(out.held.length, 1);
  const emptyFrom: D1ConsumeLine = { ...LINE, maps: [{ field: 'Invoice.payerId', from: '' }] };
  assert.deepEqual(run(emptyFrom, 'refuse').problems.map(item => item.code), ['ARRIVAL_ROLE_WITHOUT_KEY'], 'a row with no origin carries nothing');
});

void test('d1_232 stays: an upsert of an entity that is not a role finds it by its key, with no keyFrom and no notFound', () => {
  const line: D1ConsumeLine = { from: 'catalog', eventId: 'productSeen', entries: [{ entityId: 'Product', effects: ['create', 'update'] }], transitionRef: '' };
  const problems: D1InputProblem[] = [];
  const requests = deriveConsumeRequests({ moduleName: 'shop', lines: [line], usecases: [], problems, entities: { Product: PRODUCT }, plannedIds: new Map(), removedIds: new Set(), takenPages: new Set() });
  assert.deepEqual(requests[0]?.upserts, [{ entityId: 'Product', key: ['sku'], keyKind: 'unique' }]);
  assert.equal(JSON.stringify(requests[0]?.upserts).includes('keyFrom'), false);
  assert.equal(arrivalNotFoundKey('a.b', 'C'), 'a.b\u0000C');
});
