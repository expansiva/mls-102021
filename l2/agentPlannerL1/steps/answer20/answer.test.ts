/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/answer.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { checkBackendPlan, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { buildP1AnswersTool, readP1Answers } from '/_102021_/l2/agentPlannerL1/steps/answer20/answer.js';
import type { P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

interface Schema {
  type?: string;
  const?: string;
  minLength?: number;
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  anyOf?: Schema[];
}

function action(answerId: string, kind: P1Action['kind']): P1Action {
  return { answerId, kind, actors: [], act: 'Act', from: [], steps: [], informs: [], expects: '' };
}

const ASKED: P1Action[] = [action('web.loans.list', 'see'), action('arrival.kiosk.listLoans', 'see')];

function row(answerId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    answerId,
    answer: 'can',
    basis: ['ontology.Loan.capabilities.locate.byColumn'],
    does: 'Lists the loans.',
    refuses: [],
    reads: ['Loan'],
    writes: [],
    notes: [],
    ...extra,
  };
}

void test('the tool asks a whole condition of canIf, a whole missing of cannot, and no offers', () => {
  const parameters = buildP1AnswersTool().function.parameters as unknown as Schema;
  const variants = parameters.properties?.result.properties?.answers.items?.anyOf ?? [];

  assert.deepEqual(variants.map(item => item.properties?.answer.const), ['can', 'canIf', 'cannot']);
  assert.deepEqual(variants[1].properties?.condition.required, ['text']);
  assert.equal(variants[1].properties?.condition.properties?.owner, undefined);
  assert.deepEqual(variants[2].properties?.missing.required, ['what', 'where', 'nearest', 'whyNot']);
  assert.ok(variants[1].required?.includes('condition'));
  assert.ok(variants[2].required?.includes('missing'));
  for (const variant of variants) {
    assert.ok(variant.required?.includes('notes'));
    assert.equal(variant.properties?.does?.minLength, undefined);
    assert.ok(variant.properties?.offers);
    assert.ok(!variant.required?.includes('offers'));
    assert.ok(!variant.properties?.kind, 'the model does not write kind');
  }
});

void test('kind comes from the action, and `do` with no screen; offers are read, and absent is fine', () => {
  const offers = [{ text: 'Filters by due date.', basis: ['ontology.Loan.dueDate'] }];
  const read = readP1Answers({ answers: [
    row('web.loans.list', { kind: 'do', offers, mark: 'new' }),
    row('arrival.kiosk.listLoans', { offers: [] }),
  ] }, ASKED);

  assert.deepEqual(read.refused, []);
  assert.deepEqual(read.answers.map(answer => answer.kind), ['see', 'do']);
  assert.deepEqual(read.answers[0].offers, offers);
  assert.ok(!('offers' in read.answers[1]));
  assert.ok(!('mark' in read.answers[0]));
});

void test('an incomplete offer is left out and named apart; the answer stands', () => {
  const good = { text: 'Filters by due date.', basis: ['ontology.Loan.dueDate'] };
  const read = readP1Answers({ answers: [row('web.loans.list', { offers: [{ text: 'By date.', basis: [] }, good] })] }, ASKED.slice(0, 1));

  assert.deepEqual(read.refused, []);
  assert.deepEqual(read.answers[0].offers, [good]);
  assert.deepEqual(read.badOffers, [{ answerId: 'web.loans.list', reason: 'offers.basis is empty' }]);

  const both = readP1Answers({ answers: [row('web.loans.list', { does: '', offers: 'none' })] }, ASKED.slice(0, 1));
  assert.deepEqual(both.refused, []);
  assert.equal(both.answers[0].does, '');
  assert.deepEqual(both.badOffers, [{ answerId: 'web.loans.list', reason: 'offers must be a list' }]);
});

void test('an incomplete, repeated or unasked answer is named, never completed', () => {
  const reasonOf = (rows: Record<string, unknown>[]) => readP1Answers({ answers: rows }, ASKED.slice(0, 1)).refused[0]?.reason;

  assert.equal(reasonOf([]), 'no answer came for this action');
  assert.equal(reasonOf([row('web.loans.list'), row('web.loans.list')]), 'it was answered more than once');
  assert.match(reasonOf([row('web.loans.list', { answer: 'canIf' })]), /condition\.text is empty/);
  assert.match(reasonOf([row('web.loans.list', { answer: 'canIf', condition: { text: '' } })]), /condition\.text is empty/);
  assert.match(
    reasonOf([row('web.loans.list', { answer: 'cannot', missing: { what: 'A field.', where: 'l4', nearest: 'none' } })]),
    /missing\.whyNot is empty/,
  );
  assert.equal(reasonOf([row('web.loans.list', { does: '' })]), undefined);
  assert.match(reasonOf([row('web.loans.list', { notes: [{ subject: 'start', l4Names: [], l4Says: 'Nothing.', ifWrong: 'The person notices.', importance: 'should', l4ShouldSay: 'Say it.' }] })]), /notes\.decided is empty/);
  assert.match(reasonOf([row('web.loans.list', { reads: undefined })]), /reads must be a list of texts/);

  const extra = readP1Answers({ answers: [row('web.loans.list'), row('web.loans.other')] }, ASKED.slice(0, 1));
  assert.deepEqual(extra.notAsked, ['web.loans.other']);
  assert.equal(extra.answers.length, 1);
});

const L4 = {
  access: { actors: [], grants: [] },
  rules: { rules: [] },
  journeys: [],
  entities: [{
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Loan',
    record: { fields: { dueDate: { type: 'date' }, details: { type: 'object', fields: { shelf: { type: 'string' }, fields: { type: 'string' } } } } },
  }],
  workflows: { processes: [] },
  integration: { inbound: [], outbound: [], plugins: [] },
} as unknown as L4PlanSources;

void test('a whole note is kept, an empty list leaves no key, canIf is screen, and an empty does passes', () => {
  const note = {
    subject: 'start',
    l4Names: ['Item.date'],
    l4Says: 'The L4 says nothing about the date.',
    decided: 'The record starts without a date.',
    ifWrong: 'The person sees no date and would notice.',
    l4ShouldSay: 'A record may start without a date.',
    importance: 'should' as const,
  };
  const read = readP1Answers({ answers: [
    row('web.loans.list', { notes: [note], does: '' }),
    row('arrival.kiosk.listLoans', {
      answer: 'canIf',
      does: '',
      condition: { text: 'The screen has to ask for the date.' },
      notes: [],
    }),
  ] }, ASKED);

  assert.deepEqual(read.refused, []);
  assert.deepEqual(read.answers[0].notes, [note]);
  assert.equal(read.answers[0].does, '');
  assert.ok(!('notes' in read.answers[1]));
  assert.deepEqual(read.answers[1].answer === 'canIf' ? read.answers[1].condition : null, {
    owner: 'screen',
    text: 'The screen has to ask for the date.',
  });

  const cannot = readP1Answers({ answers: [row('web.loans.list', { answer: 'cannot', does: '', notes: [], missing: { what: 'A field.', where: 'l4', nearest: 'none', whyNot: 'Nothing serves it.' } })] }, ASKED.slice(0, 1));
  assert.equal(cannot.answers[0]?.does, '');
  assert.deepEqual(cannot.refused, []);
});

void test('a field written with the containers of the ontology file is read as the address of the plan, and what does not exist is refused', () => {
  const written = [
    'ontology.Loan.dueDate',
    'ontology.Loan.record.fields.dueDate',
    'ontology.Loan.record.fields.details.fields.shelf',
    'ontology.Loan.record.details.shelf',
    'ontology.Loan.record.details.fields.shelf',
    'ontology.Loan.record.fields.details.shelf',
    'ontology.Loan.details.fields.shelf',
    'ontology.Loan.record.fields.details.fields.fields',
    'ontology.Loan.details.fields',
  ];
  const read = [
    'ontology.Loan.dueDate',
    'ontology.Loan.dueDate',
    'ontology.Loan.details.shelf',
    'ontology.Loan.details.shelf',
    'ontology.Loan.details.shelf',
    'ontology.Loan.details.shelf',
    'ontology.Loan.details.shelf',
    'ontology.Loan.details.fields',
    'ontology.Loan.details.fields',
  ];
  const unknown = ['ontology.Loan.record.fields.details.shelve', 'ontology.Loan.record.fields.dueDate.type'];
  const unknownRead = ['ontology.Loan.details.shelve', 'ontology.Loan.dueDate.type'];
  const basis = [...written, ...unknown];
  const [answer] = readP1Answers({ answers: [
    row('web.loans.list', { basis, offers: [{ text: 'Filters by due date.', basis }] }),
  ] }, ASKED.slice(0, 1)).answers;

  assert.deepEqual(answer.basis, [...read, ...unknownRead]);
  assert.deepEqual(answer.offers?.[0].basis, [...read, ...unknownRead]);

  const refused = (where: string) => checkBackendPlan({ frontend: 'web', pages: [], answers: [answer] }, L4)
    .filter(issue => issue.where === where && issue.code === 'L4PLAN_UNKNOWN_BASIS')
    .map(issue => /^basis '([^']+)'/u.exec(issue.message)?.[1]);
  assert.deepEqual(refused('answers[web.loans.list]'), unknownRead);
  assert.deepEqual(refused('answers[web.loans.list].offers'), unknownRead);
});
