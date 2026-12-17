/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/decisionForm.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { CallableInternal } from '/_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.js';
import type { EndpointRequest4 } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { checkDecisionForm, decideCall, parseDecisions, writeDecisionParameters, type DecisionRequest } from '/_102021_/l2/agentDefsL1/steps/stages/decide/decisionForm.js';

const CALLABLE = [
  { name: 'keepOwn', kind: 'scope', purpose: 'keep the actor rows', input: 'records', output: 'visible' },
  { name: 'keepOther', kind: 'scope', purpose: 'keep another set', input: 'records', output: 'visible' },
];

const ASSET: DecisionRequest[] = [
  {
    key: 'home.openList#one',
    entity: 'Asset',
    purpose: 'list',
    params: [],
    wants: [],
    rules: [],
    mustCall: ['keepOwn'],
    candidates: ['listItems'],
    callableInternals: CALLABLE,
  },
  {
    key: 'home.openOne#two',
    entity: 'Asset',
    purpose: 'read',
    params: [],
    wants: [],
    rules: [],
    mustCall: [],
    candidates: ['getItem'],
    callableInternals: CALLABLE,
  },
];

void test('a well formed decision has no form error', () => {
  const errors = checkDecisionForm(ASSET, [
    { key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because', scopeRules: [], scopeRulesNone: 'no chosen rule is the data scope' },
    { key: 'home.openOne#two', kind: 'reuse', usecase: 'getItem', calls: [], reason: 'because', scopeRules: [], scopeRulesNone: '' },
  ]);
  assert.deepEqual(errors, []);
});

void test('checkDecisionForm marks a reused internal, a missing scope, an extra scope, and a new name off the form', () => {
  const errors = checkDecisionForm(ASSET, [
    { key: 'home.openList#one', kind: 'reuse', usecase: 'keepOwn', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openOne#two', kind: 'extend', usecase: 'keepOther', calls: [], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: [], reason: 'because' },
    { key: 'home.openOne#two', kind: 'new', usecase: 'listItems', calls: ['keepOther'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'list items', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'ListItems', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'home', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'openList', calls: ['keepOwn'], reason: 'because' },
  ]);
  assert.equal(errors.filter(item => item.rule === 'i').length, 2);
  assert.ok(errors.some(item => item.rule === 'ii' && item.message.includes('missing')));
  assert.ok(errors.some(item => item.rule === 'ii' && item.message.includes('keepOther')));
  assert.ok(errors.some(item => item.rule === 'iii' && item.message.includes('list items')));
  assert.ok(errors.some(item => item.rule === 'iii' && item.message.includes('ListItems')));
  assert.ok(errors.some(item => item.rule === 'iii' && item.message.includes('home')));
  assert.ok(errors.some(item => item.rule === 'iii' && item.message.includes('openList')));
});

void test('reuse of a name that is not a candidate is rule iv, and a missing request is rule v', () => {
  const errors = checkDecisionForm(ASSET, [
    { key: 'home.openList#one', kind: 'reuse', usecase: 'getItem', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.missing#three', kind: 'new', usecase: 'listItems', calls: [], reason: 'because' },
  ]);
  assert.ok(errors.some(item => item.rule === 'iv' && item.key === 'home.openList#one'));
  assert.ok(errors.some(item => item.rule === 'v' && item.message.includes('missing decision') && item.key === 'home.openOne#two'));
  assert.ok(errors.some(item => item.rule === 'v' && item.key === 'home.missing#three'));
});

function schemaNode(schema: Record<string, unknown>, value: unknown): boolean {
  if (schema.enum && !(schema.enum as unknown[]).includes(value)) return false;
  if (schema.type === 'string') return typeof value === 'string';
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return false;
    const items = schema.items as Record<string, unknown>;
    return value.every(item => schemaNode(items, item));
  }
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    const properties = schema.properties as Record<string, Record<string, unknown>>;
    if (schema.additionalProperties === false && Object.keys(record).some(key => !properties[key])) return false;
    for (const name of schema.required as string[]) if (!(name in record)) return false;
    return Object.entries(record).every(([key, item]) => !properties[key] || schemaNode(properties[key], item));
  }
  return true;
}

void test('writeDecision rejects a calls name that is not an internal of the call', () => {
  const schema = writeDecisionParameters(['home.openList#one'], ['keepOwn']) as Record<string, unknown>;
  const row = (calls: string[]) => ({ decisions: [{ key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls, reason: 'because', scopeRules: [], scopeRulesNone: '' }] });
  assert.equal(schemaNode(schema, row(['keepOwn'])), true);
  assert.equal(schemaNode(schema, row(['keepOther'])), false);
  assert.equal(schemaNode(schema, row([])), true);
  assert.equal(schemaNode(schema, { decisions: [{ key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: [], reason: 'because' }] }), false);
  assert.deepEqual(parseDecisions(row(['keepOwn'])), [{ key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because', scopeRules: [], scopeRulesNone: '' }]);
});

void test('decideCall keeps one entity and its internals', () => {
  const requests: EndpointRequest4[] = [
    { key: 'home.open#list:Asset', routeId: 'home.open', kind: 'qry', entity: 'Asset', slice: 'list', wants: [], params: [], rules: [], candidateRules: [], computed: [], interpretations: [], gaps: [], mustCall: ['keepOwn'], purpose: 'list' },
    { key: 'home.open#list:Other', routeId: 'home.open', kind: 'qry', entity: 'Other', slice: 'list', wants: [], params: [], rules: [], candidateRules: [], computed: [], interpretations: [], gaps: [], mustCall: [], purpose: 'list' },
  ];
  const internals: CallableInternal[] = [
    { kind: 'scope', name: 'keepOwn', entity: 'Asset', purpose: 'keep', input: 'records: AssetRow[]', output: 'visible: AssetRow[]' },
    { kind: 'scope', name: 'keepOther', entity: 'Other', purpose: 'keep', input: '', output: '' },
  ];
  const call = decideCall(requests, { 'home.open#list:Asset': ['listItems', 'none'] }, internals, 'Asset', {
    rules: [{ ruleId: 'keepLabel', sentence: 'Keep the label.' }],
    scopes: [{ grantId: 'keepOwn', scopeDescription: 'Rows of the actor.' }],
  });
  assert.equal(call.requests.length, 1);
  assert.deepEqual(call.requests[0]?.candidates, ['listItems', 'none']);
  assert.deepEqual(call.requests[0]?.callableInternals.map(item => item.name), ['keepOwn']);
  assert.deepEqual(call.requests[0]?.mustCall, ['keepOwn']);
  assert.deepEqual(call.requests[0]?.scopeDescriptions, [{ name: 'keepOwn', scopeDescription: 'Rows of the actor.' }]);
  assert.deepEqual(call.requests[0]?.ruleTexts, []);
});

void test('scopeRules must be a chosen rule of a must-call request, and the declaration is required', () => {
  const withRule = ASSET.map(item => item.key.endsWith('#one') ? { ...item, rules: ['keepLabel'] } : item);
  const named = { key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because', scopeRules: ['keepLabel'], scopeRulesNone: '' };
  const silent = { ...named, scopeRules: [] as string[], scopeRulesNone: '' };
  const none = { ...named, scopeRules: [] as string[], scopeRulesNone: 'the scope filters by the actor, not by a rule' };
  const outside = { ...named, scopeRules: ['otherRule'] };
  const noScope = { key: 'home.openOne#two', kind: 'new', usecase: 'readItem', calls: [], reason: 'because', scopeRules: ['keepLabel'], scopeRulesNone: '' };
  assert.deepEqual(checkDecisionForm(withRule, [named, { key: 'home.openOne#two', kind: 'reuse', usecase: 'getItem', calls: [], reason: 'because', scopeRules: [], scopeRulesNone: '' }]), []);
  assert.ok(checkDecisionForm(withRule, [silent, none]).some(item => item.rule === 'viii' && item.message.includes('say scopeRules or scopeRulesNone')));
  assert.deepEqual(checkDecisionForm(withRule, [none, { key: 'home.openOne#two', kind: 'reuse', usecase: 'getItem', calls: [], reason: 'because', scopeRules: [], scopeRulesNone: '' }]), []);
  assert.ok(checkDecisionForm(withRule, [outside, none]).some(item => item.rule === 'vi' && item.message.includes('scopeRules names otherRule')));
  assert.ok(checkDecisionForm(ASSET, [none, noScope]).some(item => item.rule === 'vi' && item.message.includes('no mustCall')));
});

void test('a rule cannot be a scope rule in one request and a business rule in another', () => {
  const requests = [
    { ...ASSET[0], rules: ['keepLabel'] },
    { ...ASSET[1], key: 'home.openMore#three', rules: ['keepLabel'], mustCall: ['keepOwn'] },
  ];
  const scope = { key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because', scopeRules: ['keepLabel'], scopeRulesNone: '' };
  const business = { key: 'home.openMore#three', kind: 'new', usecase: 'listMore', calls: ['keepOwn'], reason: 'because', scopeRules: [], scopeRulesNone: 'not the data scope' };
  const errors = checkDecisionForm(requests, [scope, business]);
  assert.ok(errors.some(item => item.rule === 'vii' && item.message === 'rule keepLabel is a scope rule in home.openList#one and a business rule in home.openMore#three'));
  const prior = checkDecisionForm([requests[1]], [business], {
    requests: [{ key: 'home.openList#one', rules: ['keepLabel'] }],
    decisions: [{ key: 'home.openList#one', scopeRules: ['keepLabel'] }],
  });
  assert.ok(prior.some(item => item.rule === 'vii' && item.message.includes('keepLabel')));
});

void test('s9 r1: a reason text in scopeRulesNone on a request with no mustCall is ignored; true or false is not a reason on a must-call request', () => {
  const free = ASSET.map(item => ({ ...item, mustCall: [] as string[] }));
  const flag = free.map(item => ({ key: item.key, kind: 'new', usecase: `case${item.key.slice(-3)}`, calls: [], reason: 'because', scopeRules: [] as string[], scopeRulesNone: 'true' }));
  assert.deepEqual(checkDecisionForm(free, flag), [], 'a flag or a sentence on a request with no mustCall is not an error');
  const sentence = flag.map(row => ({ ...row, scopeRulesNone: 'No scope is called by this use case, so no scope rules apply.' }));
  assert.deepEqual(checkDecisionForm(free, sentence), []);
  const nonEmpty = flag.map(row => ({ ...row, scopeRules: ['someRule'] }));
  const refused = checkDecisionForm(free, nonEmpty);
  assert.ok(refused.length > 0 && refused.every(item => item.rule === 'vi') && refused.some(item => item.message.includes('write scopeRules as []')), refused.map(item => item.message).join('; '));
  const mustCall = [{ ...ASSET[0], mustCall: ['keepOwn'], rules: ['keepLabel'] }];
  const asFlag = { key: ASSET[0].key, kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because', scopeRules: [] as string[], scopeRulesNone: 'true' };
  assert.ok(checkDecisionForm(mustCall, [asFlag]).some(item => item.rule === 'viii' && item.message.includes('must be a reason in words, not true')));
  const withRules = { ...asFlag, scopeRules: ['keepLabel'], scopeRulesNone: 'false' };
  assert.deepEqual(checkDecisionForm(mustCall, [withRules]), [], 'scopeRulesNone is ignored when scopeRules is used');
});
