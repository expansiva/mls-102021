/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { readEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import type { StageUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import {
  WRITE_STAGE_USECASE_PARAMETERS,
  checkStageUsecase,
  usecaseI18nKey,
  type StageUsecaseAnswer,
  type StageUsecaseGateFacts,
  type StageUsecaseServed,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

const PROMPT = readFileSync(fileURLToPath(new URL('./promptStageUsecase.md', import.meta.url)), 'utf8');

function routeUnit(): StageUsecaseUnit {
  return {
    name: 'saveItem',
    artifactType: 'l1Usecase',
    serves: ['shelf.desk.saveItem'],
    rules: { applies: ['titleRule'], calls: ['sharedLimit'] },
    scopes: ['scope:seeOwn'],
    events: [],
    dependencies: [],
    package: '',
  };
}

function facts(): StageUsecaseGateFacts {
  return {
    ports: [
      { port: 'ItemPort', function: 'read_byId' },
      { port: 'ItemPort', function: 'update', writeFields: ['title'] },
    ],
    fixedCodes: ['missing'],
    moduleRuleIds: ['titleRule', 'sharedLimit'],
  };
}

function good(): StageUsecaseAnswer {
  return {
    input: [
      { name: 'id', type: 'string', required: true },
      { name: 'title', type: 'string', required: true },
    ],
    output: [{ name: 'title', type: 'string', required: true }],
    reads: [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }],
    writes: [{ port: 'ItemPort', function: 'update', fields: ['title'] }],
    calls: [
      { usecase: 'sharedLimit', args: ['id'] },
      { usecase: 'scope:seeOwn', args: ['id'] },
    ],
    checks: [
      { code: 'missing', category: 'notFound', when: 'the row is absent' },
      { code: 'titleRule', category: 'ruleViolation', when: 'the title is empty' },
    ],
    computes: [{ field: 'title', from: 'titleRule', formula: 'trimmed title' }],
    errors: [{ code: 'titleRule', category: 'ruleViolation', i18nKey: 'titleRule', defaultTextEn: 'The title is empty.' }],
    transaction: true,
  };
}

test('a good answer passes and the tool schema has no optional property', () => {
  assert.deepEqual(checkStageUsecase(routeUnit(), facts(), good()), []);
  const schema = WRITE_STAGE_USECASE_PARAMETERS;
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort());
});

test('the prompt has no status number', () => {
  assert.equal(PROMPT.includes('404'), false);
  assert.equal(PROMPT.includes('403'), false);
  assert.equal(PROMPT.includes('422'), false);
  assert.equal(PROMPT.includes('409'), false);
  assert.equal(/\b[A-Za-z]+Module\b/.test(PROMPT), false);
  assert.match(PROMPT, /<!-- modelType: reasoning -->/);
  assert.match(PROMPT, /<!-- reasoningEffort: high -->/);
  assert.match(PROMPT, /A scope applies the rules listed in its own `rules\.applies`; it never calls them\./);
  assert.match(PROMPT, /When a scope returns no record, the caller refuses with `NOT_FOUND`, for a record it read and for a record it is about to write; it does not reveal that the record exists\./);
  assert.equal(/vehicle|fleet|frota|todo\//i.test(PROMPT), false);
});

test('each refusal names what to fix', () => {
  const unit = routeUnit();
  const base = facts();
  const cases: Array<{ label: string; answer?: StageUsecaseAnswer; unit?: StageUsecaseUnit; facts?: StageUsecaseGateFacts; match: RegExp }> = [];

  const unknownPort = good();
  unknownPort.reads = [{ port: 'MissingPort', function: 'read_byId', args: ['id'] }];
  cases.push({ label: 'port', answer: unknownPort, match: /MissingPort.read_byId is not a function/ });

  const badField = good();
  badField.writes = [{ port: 'ItemPort', function: 'update', fields: ['note'] }];
  cases.push({ label: 'writeFields', answer: badField, match: /note is not in writeFields/ });

  const outside = good();
  outside.calls = [{ usecase: 'otherRule', args: [] }, { usecase: 'scope:seeOwn', args: ['id'] }];
  cases.push({ label: 'call', answer: outside, match: /otherRule is not in rules.calls or scopes/ });

  const noScope = good();
  noScope.calls = [{ usecase: 'sharedLimit', args: ['id'] }];
  cases.push({ label: 'scope', answer: noScope, match: /call at least one scope use case: scope:seeOwn/ });

  const actorRead = good();
  actorRead.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['actor.roles'] }];
  cases.push({ label: 'actor read', answer: actorRead, match: /only an l1ScopeUsecase reads the actor/ });

  const actorInput = good();
  actorInput.input = [...good().input, { name: 'actor', type: 'SessionActor', required: true }];
  cases.push({ label: 'actor input', answer: actorInput, match: /input actor is the actor/ });

  const ruleUnit: StageUsecaseUnit = {
    name: 'sharedLimit',
    artifactType: 'l1RuleUsecase',
    rules: { applies: [], calls: [] },
    scopes: [],
    events: [],
    dependencies: [],
    package: '',
  };
  const ruleAnswer = good();
  ruleAnswer.input = [{ name: 'assetId', type: 'string', required: true }];
  ruleAnswer.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['assetId'] }];
  ruleAnswer.calls = [];
  ruleAnswer.writes = [];
  ruleAnswer.transaction = false;
  ruleAnswer.checks = [{ code: 'missing', category: 'notFound', when: 'absent' }];
  ruleAnswer.computes = [];
  ruleAnswer.errors = [];
  const idOk = checkStageUsecase(ruleUnit, base, ruleAnswer);
  assert.deepEqual(idOk, [], `internal id should pass: ${idOk.join('; ')}`);
  const paged = good();
  paged.input = [{ name: 'page', type: 'number', required: true }];
  paged.calls = [];
  paged.writes = [];
  paged.transaction = false;
  paged.checks = [{ code: 'missing', category: 'notFound', when: 'absent' }];
  paged.computes = [];
  paged.errors = [];
  cases.push({ label: 'page', unit: ruleUnit, answer: paged, match: /field page is HTTP form/ });

  const looseCode = good();
  looseCode.checks = [
    { code: 'madeUp', category: 'conflict', when: 'no' },
    { code: 'titleRule', category: 'ruleViolation', when: 'the title is empty' },
  ];
  cases.push({ label: 'check code', answer: looseCode, match: /madeUp is not a fixed error code/ });

  const looseError = good();
  looseError.errors = [{ code: 'notARule', category: 'ruleViolation', i18nKey: 'notARule', defaultTextEn: 'No.' }];
  cases.push({ label: 'error code', answer: looseError, match: /notARule is not a rule id/ });

  const http = good();
  http.checks = [
    { code: 'missing', category: 'notFound', when: 'return 404' },
    { code: 'titleRule', category: 'ruleViolation', when: 'the title is empty' },
  ];
  cases.push({ label: 'http', answer: http, match: /names an HTTP status/ });

  const noTx = good();
  noTx.transaction = false;
  cases.push({
    label: 'transaction',
    answer: noTx,
    match: /writes is not empty; set transaction to true \(the writes run inside Ports\.transaction\)/,
  });

  const readOnly = good();
  readOnly.writes = [];
  readOnly.transaction = false;
  readOnly.calls = [{ usecase: 'sharedLimit', args: ['id'] }, { usecase: 'scope:seeOwn', args: ['id'] }];
  const readOnlyErrors = checkStageUsecase(unit, base, readOnly);
  assert.deepEqual(readOnlyErrors, [], `read-only with transaction false should pass: ${readOnlyErrors.join('; ')}`);

  const accent = good();
  accent.computes = [{ field: 'title', from: 'titleRule', formula: 'título' }];
  cases.push({ label: 'accent', answer: accent, match: /formula has an accent/ });

  const scopeActor: StageUsecaseUnit = {
    name: 'scope:seeOwn',
    artifactType: 'l1ScopeUsecase',
    grant: 'seeOwn',
    entity: 'Item',
    rules: { applies: [], calls: [] },
    scopes: [],
    events: [],
    dependencies: [],
    package: '',
  };
  const scopeAnswer = good();
  scopeAnswer.input = [{ name: 'records', type: 'ItemRow[]', required: true }];
  scopeAnswer.output = [{ name: 'visible', type: 'ItemRow[]', required: true }];
  scopeAnswer.calls = [];
  scopeAnswer.writes = [];
  scopeAnswer.transaction = false;
  scopeAnswer.reads = [];
  scopeAnswer.checks = [];
  scopeAnswer.computes = [{ field: 'visible', from: 'default:visible', formula: 'rows of actor.mdmId in records' }];
  scopeAnswer.errors = [];
  const scopeErrors = checkStageUsecase(scopeActor, base, scopeAnswer);
  assert.deepEqual(scopeErrors, [], `scope contract should pass: ${scopeErrors.join('; ')}`);
  const scopeReads = good();
  scopeReads.input = [{ name: 'records', type: 'ItemRow[]', required: true }];
  scopeReads.output = [{ name: 'visible', type: 'ItemRow[]', required: true }];
  scopeReads.calls = [];
  scopeReads.writes = [];
  scopeReads.transaction = false;
  scopeReads.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  scopeReads.checks = [];
  scopeReads.computes = [{ field: 'visible', from: 'default:visible', formula: 'keep records' }];
  scopeReads.errors = [];
  const linkedFacts: StageUsecaseGateFacts = { ...base, unitPorts: ['ItemPort', 'NotePort'] };
  const linkedErrors = checkStageUsecase(scopeActor, linkedFacts, scopeReads);
  assert.deepEqual(linkedErrors, [], `scope read on a linked port should pass: ${linkedErrors.join('; ')}`);
  const unlinked = good();
  unlinked.input = [{ name: 'records', type: 'ItemRow[]', required: true }];
  unlinked.output = [{ name: 'visible', type: 'ItemRow[]', required: true }];
  unlinked.calls = [];
  unlinked.writes = [];
  unlinked.transaction = false;
  unlinked.reads = [{ port: 'BinPort', function: 'read_byId', args: ['id'] }];
  unlinked.checks = [];
  unlinked.computes = [{ field: 'visible', from: 'default:visible', formula: 'keep' }];
  unlinked.errors = [];
  cases.push({ label: 'scope unlinked port', unit: scopeActor, facts: linkedFacts, answer: unlinked, match: /BinPort is not a port of this unit/ });
  const scopeChecks = good();
  scopeChecks.input = [{ name: 'records', type: 'ItemRow[]', required: true }];
  scopeChecks.output = [{ name: 'visible', type: 'ItemRow[]', required: true }];
  scopeChecks.calls = [];
  scopeChecks.writes = [];
  scopeChecks.transaction = false;
  scopeChecks.reads = [];
  scopeChecks.checks = [{ code: 'missing', category: 'notFound', when: 'the row is absent' }];
  scopeChecks.computes = [{ field: 'visible', from: 'default:visible', formula: 'keep' }];
  scopeChecks.errors = [];
  cases.push({ label: 'scope checks', unit: scopeActor, answer: scopeChecks, match: /writes and checks stay empty/ });
  const actorId = good();
  actorId.input = [{ name: 'records', type: 'ItemRow[]', required: true }];
  actorId.output = [{ name: 'visible', type: 'ItemRow[]', required: true }];
  actorId.calls = [];
  actorId.writes = [];
  actorId.transaction = false;
  actorId.reads = [];
  actorId.checks = [];
  actorId.computes = [{ field: 'visible', from: 'default:visible', formula: 'actor.id' }];
  actorId.errors = [];
  cases.push({ label: 'actor.id', unit: scopeActor, answer: actorId, match: /actor\.id is not on sessionActor/ });

  const categories = good();
  categories.errors = [
    { code: 'titleRule', category: 'forbidden', i18nKey: 'titleRule', defaultTextEn: 'The row is not found.' },
  ];
  categories.checks = [
    { code: 'missing', category: 'notFound', when: 'the row is not found' },
    { code: 'titleRule', category: 'forbidden', when: 'the title is empty' },
  ];
  const foundCode = good();
  foundCode.checks = [
    { code: 'NOT_FOUND', category: 'notFound', when: 'the row is absent' },
    { code: 'titleRule', category: 'ruleViolation', when: 'the title is empty' },
  ];
  const withFound = { ...base, fixedCodes: [...base.fixedCodes, 'NOT_FOUND'] };
  const foundErrors = checkStageUsecase(unit, withFound, foundCode);
  assert.deepEqual(foundErrors, [], `NOT_FOUND should pass: ${foundErrors.join('; ')}`);

  const categoryErrors = checkStageUsecase(unit, base, categories);
  assert.deepEqual(categoryErrors, [], `forbidden and notFound should pass: ${categoryErrors.join('; ')}`);

  const statusWord = good();
  statusWord.checks = [
    { code: 'missing', category: 'notFound', when: 'HTTP status' },
    { code: 'titleRule', category: 'ruleViolation', when: 'the title is empty' },
  ];
  cases.push({ label: 'http word', answer: statusWord, match: /names an HTTP status/ });

  for (const item of cases) {
    const found = checkStageUsecase(item.unit ?? unit, item.facts ?? base, item.answer ?? good());
    assert.equal(found.some(line => item.match.test(line)), true, `${item.label}: ${found.join('; ') || '(no error)'}`);
  }
});

test('d1_484 s10: own rule, roles, unused input, i18nKey, and a module rule call', () => {
  const ruleUnit: StageUsecaseUnit = {
    name: 'sharedLimit',
    artifactType: 'l1RuleUsecase',
    rules: { applies: ['sharedLimit'], calls: [] },
    scopes: [],
    events: [],
    dependencies: [],
    package: '',
  };
  const ruleFacts: StageUsecaseGateFacts = facts();
  const own = good();
  own.writes = [];
  own.transaction = false;
  own.calls = [];
  own.checks = [];
  own.errors = [];
  own.input = [{ name: 'id', type: 'string', required: true }];
  own.output = [{ name: 'limit', type: 'number', required: true }];
  own.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  own.computes = [{ field: 'limit', from: 'sharedLimit', formula: 'the shared limit' }];
  const ownErrors = checkStageUsecase(ruleUnit, ruleFacts, own);
  assert.deepEqual(ownErrors, [], ownErrors.join('; '));
  const viaDefault = { ...own, computes: [{ field: 'limit', from: 'default:limit', formula: 'the shared limit' }] };
  assert.equal(checkStageUsecase(ruleUnit, ruleFacts, viaDefault).some(line => line.includes('default:limit')), true);

  const scopeUnit: StageUsecaseUnit = {
    name: 'scope:seeOwn',
    artifactType: 'l1ScopeUsecase',
    grant: 'seeOwn',
    entity: 'Item',
    rules: { applies: [], calls: [] },
    scopes: [],
    events: [],
    dependencies: [],
    package: '',
  };
  const roles = good();
  roles.input = [{ name: 'records', type: 'ItemRow[]', required: true }];
  roles.output = [{ name: 'visible', type: 'ItemRow[]', required: true }];
  roles.reads = [];
  roles.writes = [];
  roles.calls = [];
  roles.checks = [];
  roles.errors = [];
  roles.transaction = false;
  roles.computes = [{ field: 'visible', from: 'default:visible', formula: 'actor.roles keeps records' }];
  assert.equal(checkStageUsecase(scopeUnit, facts(), roles).some(line => line.includes('cites roles')), true);

  const unused = good();
  unused.input = [...good().input, { name: 'busca', type: 'string', required: false }];
  assert.equal(checkStageUsecase(routeUnit(), facts(), unused).some(line => line.includes('input busca is not used')), true);

  const errorItem = WRITE_STAGE_USECASE_PARAMETERS.properties.errors.items as { required: string[]; properties: Record<string, unknown> };
  assert.equal(errorItem.required.includes('i18nKey'), false);
  assert.equal('i18nKey' in errorItem.properties, false);
  assert.equal(usecaseI18nKey('shelf', 'titleRule'), 'shelf.errors.titleRule');
  const wrongKey = good();
  wrongKey.errors = [{ code: 'titleRule', category: 'ruleViolation', i18nKey: 'titleRule', defaultTextEn: 'The title is empty.' }];
  const named = { ...facts(), moduleName: 'shelf' };
  assert.equal(checkStageUsecase(routeUnit(), named, wrongKey).some(line => line.includes('shelf.errors.titleRule')), true);
  const rightKey = good();
  rightKey.errors = [{ code: 'titleRule', category: 'ruleViolation', i18nKey: 'shelf.errors.titleRule', defaultTextEn: 'The title is empty.' }];
  const rightErrors = checkStageUsecase(routeUnit(), named, rightKey);
  assert.deepEqual(rightErrors, [], rightErrors.join('; '));

  const extra = good();
  extra.calls = [...good().calls, { usecase: 'kmRule', args: ['id'] }];
  const called = checkStageUsecase(routeUnit(), { ...facts(), ruleUsecases: ['kmRule'] }, extra);
  assert.deepEqual(called, [], called.join('; '));

  assert.match(PROMPT, /The condition applies to the actors in `appliesTo`/);
  assert.match(PROMPT, /When a rule you apply depends on a value an internal rule use case computes, call it; do not copy its calculation\./);
  assert.equal(PROMPT.includes('with `i18nKey`'), false);
});

test('d1_484 s10 r1: a write field path counts as using the input', () => {
  const fields = ['details.a.b', 'details.c'];
  const gate = facts();
  gate.ports = [
    { port: 'ItemPort', function: 'read_byId' },
    { port: 'ItemPort', function: 'update', writeFields: fields },
  ];
  const written = good();
  written.input = [
    { name: 'details.a.b', type: 'string', required: true },
    { name: 'c', type: 'string', required: true },
    { name: 'details', type: 'string', required: true },
  ];
  written.reads = [];
  written.calls = [{ usecase: 'sharedLimit', args: ['id'] }, { usecase: 'scope:seeOwn', args: [] }];
  written.checks = [{ code: 'titleRule', category: 'ruleViolation', when: 'the row fails the rule' }];
  written.computes = [{ field: 'title', from: 'titleRule', formula: 'the shared limit' }];
  written.writes = [{ port: 'ItemPort', function: 'update', fields }];
  const passed = checkStageUsecase(routeUnit(), gate, written);
  assert.deepEqual(passed, [], passed.join('; '));

  const loose = { ...written, input: [...written.input, { name: 'nota', type: 'string', required: false }] };
  assert.equal(checkStageUsecase(routeUnit(), gate, loose).some(line => line.includes('input nota is not used')), true);

  const reading = good();
  reading.writes = [];
  reading.transaction = false;
  reading.input = [...good().input, { name: 'nota', type: 'string', required: false }];
  assert.equal(checkStageUsecase(routeUnit(), facts(), reading).some(line => line.includes('input nota is not used')), true);
});

test('d1_484 s10 r3: an applies rule is cited by a check or a compute, and the rule sentence is not read', () => {
  const unit = routeUnit();
  const gate = facts();
  const byCompute = good();
  byCompute.checks = [{ code: 'missing', category: 'notFound', when: 'the row is absent' }];
  byCompute.errors = [];
  byCompute.computes = [{ field: 'title', from: 'titleRule', formula: 'a value' }];
  const computeErrors = checkStageUsecase(unit, gate, byCompute);
  assert.deepEqual(computeErrors, [], computeErrors.join('; '));

  const byCheck = good();
  byCheck.computes = [];
  byCheck.checks = [
    { code: 'missing', category: 'notFound', when: 'the row is absent' },
    { code: 'titleRule', category: 'ruleViolation', when: 'the title is empty' },
  ];
  const checkErrors = checkStageUsecase(unit, gate, byCheck);
  assert.deepEqual(checkErrors, [], checkErrors.join('; '));

  const missing = good();
  missing.checks = [{ code: 'missing', category: 'notFound', when: 'the row is absent' }];
  missing.computes = [];
  missing.errors = [];
  const missingErrors = checkStageUsecase(unit, gate, missing);
  assert.equal(missingErrors.some(line => line === 'rule titleRule in applies is cited by no check code and no computes from'), true, missingErrors.join('; '));

  const sentence = 'keep the row when the actor may see it';
  assert.equal(/\b[a-z]+\.[a-z]+\b/u.test(sentence), false);
  assert.deepEqual(checkStageUsecase(unit, gate, byCompute), computeErrors);
  assert.deepEqual(checkStageUsecase(unit, gate, byCheck), checkErrors);

  assert.match(PROMPT, /Each rule in `rules\.applies` is applied here: refuse with a `checks` entry whose code is the rule id when the rule forbids the operation; compute with a `computes` entry whose `from` is the rule id when the rule yields a value or a warning\. A warning is a computed value, not a refusal\./);
  assert.equal(PROMPT.includes('When that rule refuses'), false);
  assert.equal(PROMPT.includes('When that rule calculates'), false);
});

test('unavailable is a category and serves is only form', () => {
  const unit = routeUnit();
  const base = facts();
  const accepted = good();
  accepted.errors = [{ code: 'titleRule', category: 'unavailable', defaultTextEn: 'saveItem refuses because the datum is missing.' }];
  accepted.checks = [
    { code: 'missing', category: 'notFound', when: 'the row is absent' },
    { code: 'titleRule', category: 'unavailable', when: 'the datum is missing' },
  ];
  accepted.serves = [{ key: 'shelf.desk.saveItem', args: [{ param: 'id', input: 'id' }] }];
  assert.deepEqual(checkStageUsecase(unit, base, accepted), []);
  const schema = WRITE_STAGE_USECASE_PARAMETERS.properties as { checks: { items: { properties: { category: { enum: string[] } } } }; serves: { type: string } };
  assert.equal(schema.checks.items.properties.category.enum.includes('unavailable'), true);
  assert.equal(schema.serves.type, 'array');
  const unknownKey = good();
  unknownKey.serves = [{ key: 'other.request', args: [] }];
  assert.equal(checkStageUsecase(unit, base, unknownKey).some(line => line.includes('serves other.request: not a request')), true);
  const unknownInput = good();
  unknownInput.serves = [{ key: 'shelf.desk.saveItem', args: [{ param: 'id', input: 'missing' }] }];
  assert.equal(checkStageUsecase(unit, base, unknownInput).some(line => line.includes('input missing is not declared')), true);
  const internal = {
    ...unit,
    artifactType: 'l1RuleUsecase' as const,
    serves: undefined,
    scopes: [],
    rules: { applies: ['titleRule'], calls: [] },
  };
  const copied = good();
  copied.serves = [{ key: 'shelf.desk.saveItem', args: [] }];
  copied.calls = [];
  copied.writes = [];
  copied.transaction = false;
  copied.reads = [];
  assert.equal(checkStageUsecase(internal, base, copied).some(line => line === 'an internal use case writes serves as []'), true);
  const emptyServes = { ...copied, serves: [] as StageUsecaseAnswer['serves'] };
  assert.equal(checkStageUsecase(internal, base, emptyServes).some(line => line.includes('serves')), false);
});

const COVERED = new Set(['filter', 'identity', 'writeField']);

function quiet(answer: StageUsecaseAnswer): StageUsecaseAnswer {
  return {
    ...answer,
    writes: [],
    transaction: false,
    calls: [],
    checks: [],
    computes: [],
    errors: [],
    reads: [],
  };
}

test('stage 4 conferences (a) (b) (c) (f): one pass and one refusal each', () => {
  const unit = routeUnit();
  unit.rules = { applies: [], calls: [] };
  unit.scopes = [];
  const base = facts();
  const request: StageUsecaseServed = {
    key: 'shelf.desk.saveItem',
    params: [
      { name: 'q', dest: 'filter' },
      { name: 'id', dest: 'identity' },
      { name: 'title', dest: 'writeField' },
      { name: 'page', dest: 'paging' },
    ],
    rules: ['limitRule'],
    mustCall: [],
    entity: 'Item',
    slice: 'record',
  };
  const covered = quiet(good());
  covered.input = [
    { name: 'q', type: 'string', required: false },
    { name: 'id', type: 'string', required: true },
    { name: 'title', type: 'string', required: true },
  ];
  covered.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['q', 'id', 'title'] }];
  covered.serves = [{
    key: request.key,
    args: [
      { param: 'q', input: 'q' },
      { param: 'id', input: 'id' },
      { param: 'title', input: 'title' },
    ],
  }];
  covered.checks = [{ code: 'limitRule', category: 'ruleViolation', when: 'the limit is past' }];
  covered.calls = [{ usecase: 'scope:seeOwn', args: ['records'] }];
  const passFacts: StageUsecaseGateFacts = {
    ...base,
    fixedCodes: [...base.fixedCodes, 'limitRule'],
    served: [request],
    calleeInputs: { 'scope:seeOwn': [{ name: 'records', type: 'ItemRow[]' }] },
    internalRules: ['sharedLimit'],
  };
  unit.scopes = ['scope:seeOwn'];
  const passed = checkStageUsecase(unit, passFacts, covered);
  assert.deepEqual(passed, [], passed.join('; '));

  const bare = quiet(good());
  bare.input = [];
  const missingInput = checkStageUsecase(unit, passFacts, bare);
  for (const name of ['q', 'id', 'title']) {
    assert.equal(missingInput.some(line => line === `serves ${request.key}: parameter ${name} has no input`), true, missingInput.join('; '));
  }
  assert.equal(missingInput.some(line => line.includes('parameter page')), false);

  const silent = quiet(good());
  silent.input = covered.input;
  silent.reads = covered.reads;
  silent.serves = covered.serves;
  silent.calls = covered.calls;
  const missingRule = checkStageUsecase(unit, passFacts, silent);
  assert.equal(missingRule.some(line => line === 'rule limitRule is cited by no check code, no computes from and no unavailable refusal'), true, missingRule.join('; '));
  const refused = { ...silent, errors: [{ code: 'limitRule', category: 'unavailable', defaultTextEn: 'saveItem refuses because the limit datum is missing.' }] };
  const byRefusal = checkStageUsecase(unit, { ...passFacts, moduleRuleIds: [...base.moduleRuleIds, 'limitRule'] }, refused);
  assert.equal(byRefusal.some(line => line.includes('limitRule is cited')), false, byRefusal.join('; '));

  const wrongArgs = { ...covered, calls: [{ usecase: 'scope:seeOwn', args: ['id'] }, { usecase: 'sharedLimit', args: [] }] };
  unit.rules = { applies: [], calls: ['sharedLimit'] };
  const argErrors = checkStageUsecase(unit, passFacts, wrongArgs);
  assert.equal(argErrors.some(line => line === 'call scope:seeOwn arg id is not an input of scope:seeOwn; args are the input names of the called use case: records'), true, argErrors.join('; '));
  assert.equal(argErrors.some(line => line === 'call scope:seeOwn misses records'), true, argErrors.join('; '));

  const copied = { ...covered, checks: [{ code: 'sharedLimit', category: 'ruleViolation', when: 'the limit is past' }, ...covered.checks] };
  const copyErrors = checkStageUsecase(unit, { ...passFacts, fixedCodes: [...passFacts.fixedCodes, 'sharedLimit'] }, copied);
  assert.equal(copyErrors.some(line => line === 'rule sharedLimit has an internal use case; call it, do not copy it'), true, copyErrors.join('; '));
  const called = { ...covered, calls: [...covered.calls, { usecase: 'sharedLimit', args: [] }] };
  const callErrors = checkStageUsecase(unit, passFacts, called);
  assert.equal(callErrors.some(line => line.includes('sharedLimit')), false, callErrors.join('; '));
});

test('a non-derived rule shared by two use cases is only legal as a call', () => {
  const base = facts();
  const factsWith: StageUsecaseGateFacts = { ...base, internalRules: ['sharedLimit'], fixedCodes: [...base.fixedCodes, 'sharedLimit'] };
  const caller = routeUnit();
  caller.rules = { applies: [], calls: ['sharedLimit'] };
  caller.scopes = [];
  const callsIt = quiet(good());
  callsIt.calls = [{ usecase: 'sharedLimit', args: [] }];
  callsIt.input = [{ name: 'id', type: 'string', required: true }];
  callsIt.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  const called = checkStageUsecase(caller, factsWith, callsIt);
  assert.deepEqual(called, [], called.join('; '));
  const copier = routeUnit();
  copier.name = 'otherItem';
  copier.serves = ['shelf.desk.otherItem'];
  copier.rules = { applies: [], calls: ['sharedLimit'] };
  copier.scopes = [];
  const copies = quiet(good());
  copies.checks = [{ code: 'sharedLimit', category: 'ruleViolation', when: 'copied' }];
  copies.input = [{ name: 'id', type: 'string', required: true }];
  copies.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  const copied = checkStageUsecase(copier, factsWith, copies);
  assert.equal(copied.some(line => line === 'rule sharedLimit has an internal use case; call it, do not copy it'), true, copied.join('; '));
});

function readTree(root: string): DefsFile[] {
  const out: DefsFile[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      out.push({ path: path.relative(root, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

function definitionOf(text: string): Record<string, unknown> {
  const opening = /\bexport const [A-Za-z0-9_]+\s*=\s*\{/u.exec(text);
  const end = text.lastIndexOf('} as const');
  if (!opening || end < opening.index) throw new Error('definition is not an object');
  return JSON.parse(text.slice(opening.index + opening[0].length - 1, end + 1)) as Record<string, unknown>;
}

function answerOf(body: Record<string, unknown>): StageUsecaseAnswer {
  return {
    input: body.input as StageUsecaseAnswer['input'],
    output: body.output as StageUsecaseAnswer['output'],
    reads: body.reads as StageUsecaseAnswer['reads'],
    writes: body.writes as StageUsecaseAnswer['writes'],
    calls: body.calls as StageUsecaseAnswer['calls'],
    checks: body.checks as StageUsecaseAnswer['checks'],
    computes: body.computes as StageUsecaseAnswer['computes'],
    errors: body.errors as StageUsecaseAnswer['errors'],
    transaction: body.transaction === true,
  };
}

test('round 5 bodies are refused by (a), (b) and (c)', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const round5 = path.join(here, 'fixtures', 'round5');
  const frota = path.join(here, '..', 'endpoints', 'fixtures', 'frota');
  const files = readTree(frota);
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  const requests = plan.routes.flatMap(route => route.requests);
  const byPrefix = (prefix: string) => requests.filter(request => request.needId.startsWith(prefix));
  const servedOf = (rows: typeof requests, rulesFrom: 'rules' | 'candidateRules'): StageUsecaseServed[] => rows.map(request => ({
    key: request.needId,
    params: (request.params ?? []).filter(param => COVERED.has(param.dest ?? '')).map(param => ({ name: param.name, dest: param.dest ?? '' })),
    rules: rulesFrom === 'rules' ? [...(request.rules ?? [])] : [...(request.candidateRules ?? [])],
    mustCall: [...(request.mustCall ?? [])],
    entity: request.entity ?? '',
    slice: request.slice ?? '',
  }));

  const selectBody = definitionOf(readFileSync(path.join(round5, 'selecionarVeiculo.defs.ts'), 'utf8'));
  const selectRules = selectBody.rules as { applies: string[]; calls: string[] };
  const selectUnit: StageUsecaseUnit = {
    name: 'selecionarVeiculo',
    artifactType: 'l1Usecase',
    serves: [],
    rules: selectRules,
    scopes: selectBody.scopes as string[],
    events: [],
    dependencies: [],
    package: '',
  };
  const selectServed = servedOf([
    ...byPrefix('cadastro_veiculos.listarVeiculosFrota#'),
    ...byPrefix('veiculos_da_frota_selecao.listarVeiculosFrota#'),
  ], 'rules');
  selectUnit.serves = selectServed.map(request => request.key);
  const selectErrors = checkStageUsecase(selectUnit, { ...facts(), served: selectServed, moduleRuleIds: inventory.rules.map(rule => rule.ruleId) }, answerOf(selectBody));
  assert.equal(selectErrors.some(line => line.includes('parameter busca has no input')), true, selectErrors.join('; '));
  assert.equal(selectErrors.some(line => line.includes('parameter plate has no input')), true, selectErrors.join('; '));

  const openBody = definitionOf(readFileSync(path.join(round5, 'abrirOrdem.defs.ts'), 'utf8'));
  const openRules = openBody.rules as { applies: string[]; calls: string[] };
  const openServed = servedOf(byPrefix('manutencao_veiculo.abrirOrdem#'), 'candidateRules');
  const openUnit: StageUsecaseUnit = {
    name: 'abrirOrdem',
    artifactType: 'l1Usecase',
    serves: openServed.map(request => request.key),
    rules: openRules,
    scopes: [],
    events: [],
    dependencies: [],
    package: '',
  };
  const openErrors = checkStageUsecase(openUnit, {
    ...facts(),
    ports: [{ port: 'OrdemManutencaoPort', function: 'create', writeFields: ['dataEntrada', 'dataSaida', 'details.custo', 'details.descricao', 'details.oficina', 'motivo', 'planoManutencaoId', 'veiculoId'] }],
    served: openServed,
    moduleRuleIds: inventory.rules.map(rule => rule.ruleId),
    fixedCodes: ['NOT_FOUND'],
  }, answerOf(openBody));
  assert.equal(
    openErrors.some(line => line === 'rule veiculoAlemKmProximaPreventiva is cited by no check code, no computes from and no unavailable refusal'),
    true,
    openErrors.join('; '),
  );

  const readBody = definitionOf(readFileSync(path.join(round5, 'conferirVeiculo.defs.ts'), 'utf8'));
  const readRules = readBody.rules as { applies: string[]; calls: string[] };
  const scopeBody = definitionOf(readFileSync(path.join(round5, 'scopes', 'consultarVeiculosAtribuidos.defs.ts'), 'utf8'));
  const scopeInput = (scopeBody.input as Array<{ name: string; type: string }>).map(field => ({ name: field.name, type: field.type }));
  const readUnit: StageUsecaseUnit = {
    name: 'conferirVeiculo',
    artifactType: 'l1Usecase',
    serves: [],
    rules: readRules,
    scopes: readBody.scopes as string[],
    events: [],
    dependencies: [],
    package: '',
  };
  const readErrors = checkStageUsecase(readUnit, {
    ...facts(),
    ports: [{ port: 'VeiculoPort', function: 'read_byId' }],
    moduleRuleIds: inventory.rules.map(rule => rule.ruleId),
    fixedCodes: ['NOT_FOUND'],
    calleeInputs: { 'scope:consultarVeiculosAtribuidos': scopeInput },
  }, answerOf(readBody));
  assert.equal(readErrors.some(line => line.startsWith('call scope:consultarVeiculosAtribuidos arg id is not an input of scope:consultarVeiculosAtribuidos;')), true, readErrors.join('; '));
  assert.equal(readErrors.some(line => line === 'call scope:consultarVeiculosAtribuidos misses records'), true, readErrors.join('; '));
});

test('s12: a compute of a derived field passes only with a rule the served requests link; never by name', () => {
  const served: StageUsecaseServed = { key: 'shelf.desk.saveItem', params: [], rules: [], computedRules: [], mustCall: [], entity: 'Item', slice: 'list' };
  const base: StageUsecaseGateFacts = { ...facts(), served: [served], derivedFields: ['details.card.email'], moduleRuleIds: ['titleRule', 'sharedLimit', 'emailRule'] };
  const unit = routeUnit();
  unit.rules = { applies: [], calls: [] };
  unit.scopes = [];
  const answer = quiet(good());
  answer.calls = [];
  answer.input = [{ name: 'id', type: 'string', required: true }];
  answer.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  answer.writes = [];
  answer.transaction = false;
  answer.output = [{ name: 'email', type: 'string', required: false }];
  answer.computes = [{ field: 'email', from: 'default:email', formula: 'email stays empty' }];
  const refused = checkStageUsecase(unit, base, answer);
  assert.equal(refused.some(line => line.includes('compute email is a derived field and no rule linked')), true, refused.join('; '));

  const linkedUnit = routeUnit();
  linkedUnit.rules = { applies: ['emailRule'], calls: [] };
  linkedUnit.scopes = [];
  const linkedFacts: StageUsecaseGateFacts = { ...base, served: [{ ...served, rules: ['emailRule'] }] };
  const accepted = quiet(good());
  accepted.calls = [];
  accepted.input = [{ name: 'id', type: 'string', required: true }];
  accepted.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  accepted.writes = [];
  accepted.transaction = false;
  accepted.output = [{ name: 'email', type: 'string', required: false }];
  accepted.computes = [{ field: 'email', from: 'emailRule', formula: 'the card email per the rule' }];
  const passes = checkStageUsecase(linkedUnit, linkedFacts, accepted);
  assert.equal(passes.some(line => line.includes('derived field')), false, passes.join('; '));

  const viaComputed: StageUsecaseGateFacts = { ...base, served: [{ ...served, computedRules: ['emailRule'] }] };
  const computedUnit = routeUnit();
  computedUnit.rules = { applies: ['emailRule'], calls: [] };
  computedUnit.scopes = [];
  const computedPass = checkStageUsecase(computedUnit, viaComputed, accepted);
  assert.equal(computedPass.some(line => line.includes('derived field')), false, computedPass.join('; '));

  const notDerived: StageUsecaseGateFacts = { ...base, derivedFields: ['details.card.other'] };
  const plain = checkStageUsecase(unit, notDerived, answer);
  assert.equal(plain.some(line => line.includes('derived field')), false, 'a field the L4 does not mark derived is not checked here');
});

test('s12: the two general sentences are in the body prompt', () => {
  assert.match(PROMPT, /A value the L4 does not give is absent; never invent a value for it \(no zero or empty default\)\./u);
  assert.match(PROMPT, /A field marked derived with no rule in the L4 that computes it is returned absent; do not compute it and do not read it from another source\./u);
});

test('s12: the derived field of a stage 3 request with no rule linked is refused, and passes with a linked rule (real stage 3 def of round 8)', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const stage3 = readFileSync(path.join(here, 'fixtures', 'stage3_925bf81f', 'inicio_gestor.defs.ts'), 'utf8');
  const request = readEndpointRequests([{ path: 'layer_1_external/http_controllers/inicio_gestor.defs.ts', text: stage3 }])
    .find(item => item.key === 'inicio_gestor.resumoFrota#list:Motorista');
  assert.ok(request);
  assert.deepEqual(request.rules, []);
  const inventory = inventoryFromFiles(readTree(path.join(here, '..', 'endpoints', 'fixtures', 'frota')));
  const derivedFields = inventory.entities.flatMap(entity => entity.fields.filter(field => field.derived).map(field => field.path));
  assert.ok(derivedFields.some(field => field.endsWith('loginEmail')));
  const served: StageUsecaseServed = {
    key: request.key,
    params: request.params.map(param => ({ name: param.name, dest: param.dest ?? '' })),
    rules: request.rules,
    computedRules: request.computed.flatMap(item => item.rules),
    mustCall: request.mustCall,
    entity: request.entity,
    slice: request.slice,
  };
  const unit = routeUnit();
  unit.name = 'listItems';
  unit.serves = [request.key];
  unit.rules = { applies: [], calls: [] };
  unit.scopes = [];
  const gateFacts: StageUsecaseGateFacts = { ...facts(), served: [served], derivedFields };
  const answer = quiet(good());
  answer.calls = [];
  answer.input = [{ name: 'id', type: 'string', required: true }];
  answer.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  answer.writes = [];
  answer.transaction = false;
  answer.output = [{ name: 'loginEmail', type: 'string', required: false }];
  answer.computes = [{ field: 'loginEmail', from: 'default:loginEmail', formula: 'the login email from the identity' }];
  const refused = checkStageUsecase(unit, gateFacts, answer);
  assert.equal(refused.some(line => line.includes('compute loginEmail is a derived field and no rule linked')), true, refused.join('; '));
  const linkedUnit = routeUnit();
  linkedUnit.name = 'listItems';
  linkedUnit.serves = [request.key];
  linkedUnit.rules = { applies: ['emailRule'], calls: [] };
  linkedUnit.scopes = [];
  const linked = checkStageUsecase(linkedUnit, { ...gateFacts, served: [{ ...served, rules: ['emailRule'] }], moduleRuleIds: [...gateFacts.moduleRuleIds, 'emailRule'] }, { ...answer, computes: [{ field: 'loginEmail', from: 'emailRule', formula: 'the login email per the rule' }] });
  assert.equal(linked.some(line => line.includes('derived field')), false, linked.join('; '));
});

test('s9 r3: the repair for a copied rule inside an internal rule says to keep the rule of the unit and remove only the copy', () => {
  const base = facts();
  const factsWith: StageUsecaseGateFacts = { ...base, internalRules: ['titleRule', 'sharedLimit'], moduleRuleIds: [...base.moduleRuleIds, 'titleRule', 'sharedLimit'] };
  const unit: StageUsecaseUnit = {
    name: 'titleRule',
    artifactType: 'l1RuleUsecase',
    rules: { applies: ['titleRule'], calls: [] },
    scopes: [],
    events: [],
    routes: [],
    serves: [],
    dependencies: [],
    package: '',
  } as unknown as StageUsecaseUnit;
  const answer = quiet(good());
  answer.input = [{ name: 'id', type: 'string', required: true }];
  answer.output = [{ name: 'ok', type: 'boolean', required: true }];
  answer.reads = [];
  answer.serves = [];
  answer.checks = [
    { code: 'titleRule', category: 'ruleViolation', when: 'the title is empty' },
    { code: 'sharedLimit', category: 'ruleViolation', when: 'the limit is passed' },
  ];
  answer.errors = [
    { code: 'titleRule', category: 'ruleViolation', defaultTextEn: 'The title is required.' },
    { code: 'sharedLimit', category: 'ruleViolation', defaultTextEn: 'The limit was passed.' },
  ];
  const errors = checkStageUsecase(unit, factsWith, answer);
  assert.ok(errors.includes('keep the rule of this unit (titleRule); remove only the copy of sharedLimit, which has its own internal use case'), errors.join('; '));
  assert.equal(errors.some(line => line.includes('call it, do not copy it')), false, 'an internal rule unit gets the keep-and-remove message, not the call-it message');
});

test('s9 r4: a compute that names the internal the answer calls is not a copy; without the call it is, and a check with the rule code always is', () => {
  const base = facts();
  const factsWith: StageUsecaseGateFacts = { ...base, internalRules: ['sharedLimit'], fixedCodes: [...base.fixedCodes, 'sharedLimit'] };
  const unit = routeUnit();
  unit.rules = { applies: [], calls: ['sharedLimit'] };
  unit.scopes = [];
  const base1 = quiet(good());
  base1.input = [{ name: 'id', type: 'string', required: true }];
  base1.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }];
  const viaCall = { ...base1, calls: [{ usecase: 'sharedLimit', args: ['id'] }], computes: [{ field: 'title', from: 'sharedLimit', formula: 'the result of the called use case' }] };
  const accepted = checkStageUsecase(unit, factsWith, viaCall);
  assert.equal(accepted.some(line => line.includes('has an internal use case')), false, accepted.join('; '));
  const noCall = { ...base1, calls: [], computes: [{ field: 'title', from: 'sharedLimit', formula: 'copied calculation' }] };
  const refused = checkStageUsecase(unit, factsWith, noCall);
  assert.equal(refused.some(line => line === 'rule sharedLimit has an internal use case; call it, do not copy it'), true, refused.join('; '));
  const checkCopy = { ...viaCall, checks: [{ code: 'sharedLimit', category: 'ruleViolation', when: 'copied' }] };
  const copyErrors = checkStageUsecase(unit, factsWith, checkCopy);
  assert.equal(copyErrors.some(line => line === 'rule sharedLimit has an internal use case; call it, do not copy it'), true, 'a check with the rule code is a copy even when the answer also calls the internal');
});

test('s15: an internal may call another internal, and a body must not compute that internal input', () => {
  const base = facts();
  const gate: StageUsecaseGateFacts = {
    ...base,
    ruleUsecases: ['sharedLimit', 'titleRule'],
    internalRules: ['sharedLimit', 'titleRule'],
    moduleRuleIds: ['titleRule', 'sharedLimit'],
    calleeInputs: { sharedLimit: [{ name: 'limit', type: 'number', required: true }] },
  };
  const internal: StageUsecaseUnit = {
    name: 'titleRule',
    artifactType: 'l1RuleUsecase',
    rules: { applies: ['titleRule'], calls: [] },
    scopes: [],
    events: [],
    routes: [],
    serves: [],
    dependencies: [],
    package: '',
  } as unknown as StageUsecaseUnit;
  const answer = quiet(good());
  answer.input = [{ name: 'limit', type: 'number', required: true }];
  answer.output = [{ name: 'ok', type: 'boolean', required: true }];
  answer.reads = [];
  answer.writes = [];
  answer.transaction = false;
  answer.serves = [];
  answer.calls = [{ usecase: 'sharedLimit', args: ['limit'] }];
  answer.computes = [{ field: 'ok', from: 'titleRule', formula: 'the rule holds' }];
  answer.checks = [];
  answer.errors = [];
  const accepted = checkStageUsecase(internal, gate, answer);
  assert.deepEqual(accepted, [], accepted.join('; '));
  const business = routeUnit();
  business.rules = { applies: [], calls: ['sharedLimit'] };
  business.scopes = [];
  const prepared = { ...answer, serves: [{ key: 'shelf.desk.saveItem', args: [] }], computes: [{ field: 'limit', from: 'sharedLimit', formula: 'built for the call' }] };
  const refused = checkStageUsecase(business, gate, prepared);
  assert.equal(refused.some(line => line === 'compute limit prepares an input of sharedLimit; the internal reads the value itself'), true, refused.join('; '));
  const scoped: StageUsecaseGateFacts = { ...gate, calleeInputs: { ...gate.calleeInputs, 'scope:seeOwn': [{ name: 'records', type: 'ItemRow[]', required: true }] } };
  const viaScope = { ...prepared, calls: [{ usecase: 'scope:seeOwn', args: ['records'] }], computes: [{ field: 'records', from: 'scope:seeOwn', formula: 'the proposed row' }] };
  const scopeErrors = checkStageUsecase(business, scoped, viaScope);
  assert.equal(scopeErrors.some(line => line.includes('prepares an input of')), false, scopeErrors.join('; '));
});

test('s15: an absent value stays absent', () => {
  const unit = routeUnit();
  unit.rules = { applies: [], calls: ['sharedLimit'] };
  unit.scopes = [];
  const gate: StageUsecaseGateFacts = {
    ...facts(),
    calleeInputs: { sharedLimit: [{ name: 'id', type: 'string', required: true }, { name: 'note', type: 'string', required: false }] },
    calleeOutputs: { sharedLimit: [{ name: 'title', required: false }] },
  };
  const answer = quiet(good());
  answer.writes = [];
  answer.transaction = false;
  answer.calls = [{ usecase: 'sharedLimit', args: ['id'] }];
  answer.computes = [];
  answer.checks = [];
  answer.errors = [];
  answer.input = [{ name: 'id', type: 'string', required: true }];
  answer.output = [{ name: 'title', type: 'string', required: false }];
  const accepted = checkStageUsecase(unit, gate, answer);
  assert.equal(accepted.some(line => line.includes('absent value')), false, accepted.join('; '));
  const fromOptional = { ...answer, input: [{ name: 'id', type: 'string', required: false }], calls: [{ usecase: 'sharedLimit', args: ['id'] }] };
  const refusedArg = checkStageUsecase(unit, gate, fromOptional);
  assert.equal(refusedArg.some(line => line.includes('call sharedLimit arg id fills a required input from an absent value')), true, refusedArg.join('; '));
  const requiredOut = { ...answer, output: [{ name: 'title', type: 'string', required: true }] };
  const refusedOut = checkStageUsecase(unit, gate, requiredOut);
  assert.equal(refusedOut.some(line => line.includes('output title is required but sharedLimit returns it absent')), true, refusedOut.join('; '));
});

test('s15: a read follows the port params, and a literal param receives the literal', () => {
  const unit = routeUnit();
  unit.rules = { applies: [], calls: [] };
  unit.scopes = [];
  const gate: StageUsecaseGateFacts = {
    ...facts(),
    ports: [{
      port: 'ItemPort',
      function: 'listByForeignKey',
      params: [{ name: 'field', type: '"ownerId"' }, { name: 'value', type: 'string' }],
    }],
  };
  const answer = quiet(good());
  answer.writes = [];
  answer.transaction = false;
  answer.calls = [];
  answer.computes = [];
  answer.checks = [];
  answer.errors = [];
  answer.reads = [{ port: 'ItemPort', function: 'listByForeignKey', args: ['"ownerId"', 'id'] }];
  const accepted = checkStageUsecase(unit, gate, answer);
  assert.equal(accepted.some(line => line.includes('params')), false, accepted.join('; '));
  const wrong = { ...answer, reads: [{ port: 'ItemPort', function: 'listByForeignKey', args: ['id'] }] };
  const refused = checkStageUsecase(unit, gate, wrong);
  assert.equal(refused.some(line => line.includes('read ItemPort.listByForeignKey args must match params in order')), true, refused.join('; '));
  const optionalGate: StageUsecaseGateFacts = {
    ...facts(),
    ports: [{
      port: 'ItemPort',
      function: 'locate',
      params: [{ name: 'name', type: 'string', optional: true }, { name: 'status', type: '"Active" | "all"', optional: true }, { name: 'cursor', type: 'string', optional: true }],
    }],
  };
  const leftOut = { ...answer, reads: [{ port: 'ItemPort', function: 'locate', args: ['id'] }] };
  const omitted = checkStageUsecase(unit, optionalGate, leftOut);
  assert.equal(omitted.some(line => line.includes('params')), false, omitted.join('; '));
  const tooMany = { ...answer, reads: [{ port: 'ItemPort', function: 'locate', args: ['id', 'a', 'b', 'c'] }] };
  const surplus = checkStageUsecase(unit, optionalGate, tooMany);
  assert.equal(surplus.some(line => line.includes('read ItemPort.locate args must match params in order')), true, surplus.join('; '));
});

test('s15: rules.calls needs a call, except a check-only internal on a read', () => {
  const unit = routeUnit();
  unit.scopes = [];
  unit.serves = ['shelf.desk.saveItem'];
  unit.rules = { applies: [], calls: ['sharedLimit'] };
  const answer = quiet(good());
  answer.writes = [];
  answer.transaction = false;
  answer.calls = [];
  answer.computes = [];
  answer.checks = [];
  answer.errors = [];
  const missing = checkStageUsecase(unit, facts(), answer);
  assert.equal(missing.some(line => line === 'rules.calls sharedLimit has no call'), true, missing.join('; '));
  const called = { ...answer, calls: [{ usecase: 'sharedLimit', args: ['id'] }] };
  const present = checkStageUsecase(unit, facts(), called);
  assert.equal(present.some(line => line.includes('rules.calls')), false, present.join('; '));
  const readFacts: StageUsecaseGateFacts = {
    ...facts(),
    served: [{ key: 'shelf.desk.saveItem', params: [], rules: ['sharedLimit'], mustCall: [], entity: 'Item', slice: 'list' }],
    calleeOutputs: { sharedLimit: [] },
    calleeCheckCounts: { sharedLimit: 1 },
  };
  const skipped = checkStageUsecase(unit, readFacts, answer);
  assert.equal(skipped.some(line => line.includes('rules.calls')), false, skipped.join('; '));
});

test('s15: the prompt states the internal, the port arity, the absent value and the read', () => {
  assert.match(PROMPT, /reads or calls the rest itself/);
  assert.match(PROMPT, /A read does not run the validation of a write/);
  assert.match(PROMPT, /in the same order, and a trailing optional param may be left out/);
  assert.match(PROMPT, /An absent value stays absent/);
});

test('s15 r2: a read that calls a check-only internal is refused; a write may call it', () => {
  const unit = routeUnit();
  unit.scopes = [];
  unit.serves = ['shelf.desk.saveItem'];
  unit.rules = { applies: [], calls: ['sharedLimit'] };
  const answer = quiet(good());
  answer.input = [{ name: 'id', type: 'string', required: true }];
  answer.calls = [{ usecase: 'sharedLimit', args: ['id'] }];
  answer.errors = [];
  const readFacts: StageUsecaseGateFacts = {
    ...facts(),
    served: [{ key: 'shelf.desk.saveItem', params: [], rules: ['sharedLimit'], mustCall: [], entity: 'Item', slice: 'list' }],
    calleeInputs: { sharedLimit: [{ name: 'id', type: 'string', required: true }] },
    calleeOutputs: { sharedLimit: [] },
    calleeCheckCounts: { sharedLimit: 1 },
  };
  const refused = checkStageUsecase(unit, readFacts, answer);
  assert.equal(refused.some(line => line.includes('a read does not run the validation of a write')), true, refused.join('; '));
  const writeFacts: StageUsecaseGateFacts = {
    ...readFacts,
    served: [{ key: 'shelf.desk.saveItem', params: [], rules: ['sharedLimit'], mustCall: [], entity: 'Item', slice: 'write' }],
  };
  const accepted = checkStageUsecase(unit, writeFacts, answer);
  assert.equal(accepted.some(line => line.includes('a read does not run the validation of a write')), false, accepted.join('; '));
});

test('s15 r2: a literal read arg is the quoted literal, one form only', () => {
  const unit = routeUnit();
  unit.rules = { applies: [], calls: [] };
  unit.scopes = [];
  const gate: StageUsecaseGateFacts = {
    ...facts(),
    ports: [{ port: 'ItemPort', function: 'listByForeignKey', params: [{ name: 'field', type: '"ownerId"' }, { name: 'value', type: 'string' }] }],
  };
  const answer = quiet(good());
  answer.errors = [];
  const quoted = { ...answer, reads: [{ port: 'ItemPort', function: 'listByForeignKey', args: ['"ownerId"', 'id'] }] };
  assert.equal(checkStageUsecase(unit, gate, quoted).some(line => line.includes('must be the literal')), false);
  const bare = { ...answer, reads: [{ port: 'ItemPort', function: 'listByForeignKey', args: ['ownerId', 'id'] }] };
  const refused = checkStageUsecase(unit, gate, bare);
  assert.equal(refused.some(line => line.includes('arg 1 must be the literal "ownerId"')), true, refused.join('; '));
});

test('s15 r2: a rule internal that rewrites the logic of another rule instead of calling it is refused (f)', () => {
  const gate: StageUsecaseGateFacts = {
    ...facts(),
    ruleUsecases: ['titleRule', 'sharedLimit'],
    internalRules: ['titleRule', 'sharedLimit'],
    moduleRuleIds: ['titleRule', 'sharedLimit'],
    calleeInputs: { sharedLimit: [{ name: 'limit', type: 'number', required: true }] },
  };
  const internal = {
    name: 'titleRule', artifactType: 'l1RuleUsecase', rules: { applies: ['titleRule'], calls: [] },
    scopes: [], events: [], routes: [], serves: [], dependencies: [], package: '',
  } as unknown as StageUsecaseUnit;
  const answer = quiet(good());
  answer.input = [{ name: 'limit', type: 'number', required: true }];
  answer.output = [{ name: 'ok', type: 'boolean', required: true }];
  answer.reads = [];
  answer.serves = [];
  answer.errors = [];
  const copied = { ...answer, checks: [{ code: 'sharedLimit', when: 'limit > 10', category: 'ruleViolation' as const }], computes: [{ field: 'ok', from: 'titleRule', formula: 'the rule holds' }] };
  const refused = checkStageUsecase(internal, gate, copied);
  assert.equal(refused.some(line => line.includes('keep the rule of this unit (titleRule); remove only the copy of sharedLimit')), true, refused.join('; '));
  const called = { ...answer, calls: [{ usecase: 'sharedLimit', args: ['limit'] }], computes: [{ field: 'ok', from: 'titleRule', formula: 'the rule holds' }] };
  const accepted = checkStageUsecase(internal, gate, called);
  assert.equal(accepted.some(line => line.includes('remove only the copy')), false, accepted.join('; '));
});
