/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/answer.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildP1AnswersTool, readP1Answers } from '/_102021_/l2/agentPlannerL1/steps/answer20/answer.js';
import type { P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

interface Schema {
  type?: string;
  const?: string;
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
    ...extra,
  };
}

void test('the tool asks a whole condition of canIf, a whole missing of cannot, and no offers', () => {
  const parameters = buildP1AnswersTool().function.parameters as unknown as Schema;
  const variants = parameters.properties?.result.properties?.answers.items?.anyOf ?? [];

  assert.deepEqual(variants.map(item => item.properties?.answer.const), ['can', 'canIf', 'cannot']);
  assert.deepEqual(variants[1].properties?.condition.required, ['owner', 'text']);
  assert.deepEqual(variants[2].properties?.missing.required, ['what', 'where', 'nearest', 'whyNot']);
  assert.ok(variants[1].required?.includes('condition'));
  assert.ok(variants[2].required?.includes('missing'));
  for (const variant of variants) {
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
  assert.equal(both.refused[0].reason, 'does is empty; offers must be a list');
  assert.deepEqual(both.badOffers, []);
});

void test('an incomplete, repeated or unasked answer is named, never completed', () => {
  const reasonOf = (rows: Record<string, unknown>[]) => readP1Answers({ answers: rows }, ASKED.slice(0, 1)).refused[0]?.reason;

  assert.equal(reasonOf([]), 'no answer came for this action');
  assert.equal(reasonOf([row('web.loans.list'), row('web.loans.list')]), 'it was answered more than once');
  assert.match(reasonOf([row('web.loans.list', { answer: 'canIf' })]), /condition\.owner must be one of/);
  assert.match(reasonOf([row('web.loans.list', { answer: 'canIf', condition: { owner: 'l4', text: '' } })]), /condition\.text is empty/);
  assert.match(
    reasonOf([row('web.loans.list', { answer: 'cannot', missing: { what: 'A field.', where: 'l4', nearest: 'none' } })]),
    /missing\.whyNot is empty/,
  );
  assert.match(reasonOf([row('web.loans.list', { does: '' })]), /does is empty/);
  assert.match(reasonOf([row('web.loans.list', { reads: undefined })]), /reads must be a list of texts/);

  const extra = readP1Answers({ answers: [row('web.loans.list'), row('web.loans.other')] }, ASKED.slice(0, 1));
  assert.deepEqual(extra.notAsked, ['web.loans.other']);
  assert.equal(extra.answers.length, 1);
});
