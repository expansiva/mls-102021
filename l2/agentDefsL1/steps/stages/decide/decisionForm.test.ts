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
    { key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openOne#two', kind: 'reuse', usecase: 'getItem', calls: [], reason: 'because' },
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
  const row = (calls: string[]) => ({ decisions: [{ key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls, reason: 'because' }] });
  assert.equal(schemaNode(schema, row(['keepOwn'])), true);
  assert.equal(schemaNode(schema, row(['keepOther'])), false);
  assert.equal(schemaNode(schema, row([])), true);
  assert.deepEqual(parseDecisions(row(['keepOwn'])), [{ key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because' }]);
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
  const call = decideCall(requests, { 'home.open#list:Asset': ['listItems', 'none'] }, internals, 'Asset');
  assert.equal(call.requests.length, 1);
  assert.deepEqual(call.requests[0]?.candidates, ['listItems', 'none']);
  assert.deepEqual(call.requests[0]?.callableInternals.map(item => item.name), ['keepOwn']);
  assert.deepEqual(call.requests[0]?.mustCall, ['keepOwn']);
});
