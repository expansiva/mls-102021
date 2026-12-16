/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { StageUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import {
  WRITE_STAGE_USECASE_PARAMETERS,
  checkStageUsecase,
  type StageUsecaseAnswer,
  type StageUsecaseGateFacts,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

const PROMPT = readFileSync(fileURLToPath(new URL('./promptStageUsecase.md', import.meta.url)), 'utf8');

function routeUnit(): StageUsecaseUnit {
  return {
    name: 'saveItem',
    artifactType: 'l1Usecase',
    serves: ['shelf.desk.saveItem'],
    rules: { applies: ['titleRule'], calls: ['sharedLimit'] },
    scopes: ['seeOwn'],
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
    routeParams: ['id'],
    routes: [{ routeId: 'shelf.desk.saveItem', params: ['id'], leaves: ['title'] }],
    applies: [{ ruleId: 'titleRule', refuses: true, calculates: true }],
  };
}

function good(): StageUsecaseAnswer {
  return {
    input: [
      { name: 'id', type: 'string', required: true },
      { name: 'title', type: 'string', required: true },
    ],
    output: [{ name: 'title', type: 'string', required: true }],
    serveMap: [{
      routeId: 'shelf.desk.saveItem',
      args: [{ param: 'id', field: 'id' }],
      output: [{ leaf: 'title', field: 'title' }],
    }],
    reads: [{ port: 'ItemPort', function: 'read_byId', args: ['id'] }],
    writes: [{ port: 'ItemPort', function: 'update', fields: ['title'] }],
    calls: [
      { usecase: 'sharedLimit', args: ['id'] },
      { usecase: 'seeOwn', args: ['id'] },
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
  outside.calls = [{ usecase: 'otherRule', args: [] }, { usecase: 'seeOwn', args: ['id'] }];
  cases.push({ label: 'call', answer: outside, match: /otherRule is not in rules.calls or scopes/ });

  const noScope = good();
  noScope.calls = [{ usecase: 'sharedLimit', args: ['id'] }];
  cases.push({ label: 'scope', answer: noScope, match: /call at least one scope use case: seeOwn/ });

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
  ruleAnswer.serveMap = [{ routeId: 'shelf.desk.saveItem', args: [], output: [] }];
  ruleAnswer.input = [{ name: 'id', type: 'string', required: true }];
  ruleAnswer.calls = [];
  ruleAnswer.writes = [];
  ruleAnswer.transaction = false;
  ruleAnswer.checks = [{ code: 'missing', category: 'notFound', when: 'absent' }];
  ruleAnswer.computes = [];
  ruleAnswer.errors = [];
  cases.push({ label: 'serveMap', unit: ruleUnit, answer: ruleAnswer, match: /serveMap must be empty/ });
  cases.push({ label: 'route param', unit: ruleUnit, answer: { ...ruleAnswer, serveMap: [] }, match: /input id is a route parameter/ });

  const noCheck = good();
  noCheck.checks = [{ code: 'missing', category: 'notFound', when: 'the row is absent' }];
  noCheck.errors = [];
  cases.push({ label: 'refuses', answer: noCheck, match: /titleRule refuses/ });

  const noCompute = good();
  noCompute.computes = [];
  cases.push({ label: 'calculates', answer: noCompute, match: /titleRule calculates/ });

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

  const missingRoute = good();
  missingRoute.serveMap = [];
  cases.push({ label: 'serve', answer: missingRoute, match: /shelf.desk.saveItem has no serveMap entry/ });

  const missingArg = good();
  missingArg.serveMap = [{ routeId: 'shelf.desk.saveItem', args: [], output: [{ leaf: 'title', field: 'title' }] }];
  cases.push({ label: 'args', answer: missingArg, match: /parameter id has no args entry/ });

  const missingLeaf = good();
  missingLeaf.serveMap = [{ routeId: 'shelf.desk.saveItem', args: [{ param: 'id', field: 'id' }], output: [] }];
  cases.push({ label: 'leaf', answer: missingLeaf, match: /leaf title has no output entry/ });

  const noTx = good();
  noTx.transaction = false;
  cases.push({ label: 'transaction', answer: noTx, match: /set transaction to true/ });

  const accent = good();
  accent.computes = [{ field: 'title', from: 'titleRule', formula: 'título' }];
  cases.push({ label: 'accent', answer: accent, match: /formula has an accent/ });

  const scopeActor: StageUsecaseUnit = {
    name: 'seeOwn',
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
  scopeAnswer.serveMap = [];
  scopeAnswer.input = [{ name: 'rowId', type: 'string', required: true }];
  scopeAnswer.calls = [];
  scopeAnswer.writes = [];
  scopeAnswer.transaction = false;
  scopeAnswer.reads = [{ port: 'ItemPort', function: 'read_byId', args: ['sessionActor'] }];
  scopeAnswer.checks = [{ code: 'missing', category: 'notFound', when: 'actor has no row' }];
  scopeAnswer.computes = [];
  scopeAnswer.errors = [];
  const scopeErrors = checkStageUsecase(scopeActor, base, scopeAnswer);
  assert.deepEqual(scopeErrors, [], `scope actor should pass: ${scopeErrors.join('; ')}`);

  for (const item of cases) {
    const found = checkStageUsecase(item.unit ?? unit, item.facts ?? base, item.answer ?? good());
    assert.equal(found.some(line => item.match.test(line)), true, `${item.label}: ${found.join('; ') || '(no error)'}`);
  }
});
