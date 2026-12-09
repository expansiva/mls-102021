/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.test.ts" enhancement="_blank"/>

// d1_446: an arrival that creates or updates a role of the MDM and whose map carries the person id does not ask. The route is born, and the upsert names that id.
// No fk row stays ARRIVAL_ROLE_WITHOUT_KEY. An entity that is not a role stays as d1_232 made it. A stored `create` answer is not read.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1InputProblem, D1PendingArrival, D1SelectedRequest } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { arrivalNotFoundAnswers, arrivalNotFoundGaps, arrivalNotFoundKey, arrivalNotFoundOutcome, arrivalNotFoundRoute, ARRIVAL_NOT_FOUND_PATH } from '/_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.js';
import { deriveConsumeRequests, type D1ConsumeLine } from '/_102021_/l2/agentDefsL1/steps/input20/deriveConsume.js';
import { arrivalNotFoundUnits, selectionAskedUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';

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

void test('d1_446: a role found by the fk row of the map asks nothing, and the arrival is born', () => {
  const gaps = arrivalNotFoundGaps({ lines: [LINE], entities: { Invoice: INVOICE, Payer: PAYER } });
  assert.deepEqual(gaps, []);
  assert.deepEqual(arrivalNotFoundUnits(gaps), []);
  assert.deepEqual(selectionAskedUnits({ arrivalNotFoundGaps: gaps }), []);
  const out = run(LINE, 'create');
  assert.deepEqual(out.gaps, []);
  assert.deepEqual(out.requests[0]?.route, 'finance.academy.feeIssued');
  assert.deepEqual(out.requests[0]?.upserts, [{ entityId: 'Payer', key: ['id'], keyKind: 'mdmId', keyFrom: 'Invoice.payerId' }]);
  assert.deepEqual(out.held, []);
  assert.deepEqual(out.problems.map(item => item.code), ['ARRIVAL_ROLE_ATTACH_ONLY']);
});

void test('an entity that is not a role, or a role the line does not write, asks nothing', () => {
  assert.deepEqual(arrivalNotFoundGaps({ lines: [LINE], entities: { Invoice: INVOICE, Payer: { ...PAYER, kind: 'entity' } } }), []);
  assert.deepEqual(arrivalNotFoundGaps({ lines: [{ ...LINE, entries: [{ entityId: 'Invoice', effects: ['create'] }, { entityId: 'Payer', effects: ['transition'] }] }], entities: { Invoice: INVOICE, Payer: PAYER } }), []);
});

void test('d1_446: a stored create answer does not hold the arrival and does not come back as notFound', () => {
  for (const answer of ['create', 'refuse', 'skip', 'none', null, 'maybe']) {
    const out = run(LINE, answer);
    assert.equal(out.requests.length, 1, String(answer));
    assert.deepEqual(out.held, [], String(answer));
    assert.equal(out.requests[0]?.upserts?.[0] && 'notFound' in out.requests[0].upserts[0], false, String(answer));
    assert.deepEqual(out.problems.map(item => item.code), ['ARRIVAL_ROLE_ATTACH_ONLY'], String(answer));
  }
  assert.equal('code' in arrivalNotFoundOutcome(undefined, 'create', { consumes: CONSUMES, entityId: 'Payer' }), true, 'no gap, no choice');
});

void test('d1_446: role fields on the map still do not ask, and the report of attach-only stays quiet', () => {
  const full: D1ConsumeLine = { ...LINE, maps: [...MAPS, { field: 'Payer.details.identification.name', from: 'Fee.studentName' }, { field: 'Payer.details.identification.countryCode', from: 'Fee.country' }] };
  const out = run(full, 'create');
  assert.deepEqual(out.problems.map(item => item.code), []);
  assert.deepEqual(out.requests[0]?.upserts, [{ entityId: 'Payer', key: ['id'], keyKind: 'mdmId', keyFrom: 'Invoice.payerId' }]);
  assert.deepEqual(out.held, []);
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
