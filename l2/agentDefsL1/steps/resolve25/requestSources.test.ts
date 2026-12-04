/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/requestSources.test.ts" enhancement="_blank"/>

// d1_399 s2: the two request-source units of resolve25. A set without them stays byte for byte as before.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1CallInputGap, D1DerivedSourcesGap, D1RequestSourcesGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { buildResolveReceipt, callUnitsAnswered, isRequestSourcesUnit, requestSourcesUnits, resolveUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { D1_RESOLVE_VERSION } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { resolveCallHumanPrompt } from '/_102021_/l2/agentDefsL1/steps/resolve25/worker.js';

const FIELD = 'Sum of the lines on the board.';
const PROCESSING = 'Adds the lines and returns one number.';

function entityGap(): D1RequestSourcesGap {
  return {
    entityId: 'Board',
    description: FIELD,
    candidates: [
      { entityId: 'Line', title: 'Line', relationship: 'lines of the board' },
      { entityId: 'Cell', title: 'Cell', relationship: '' },
    ],
  };
}

function valueGap(): D1RequestSourcesGap {
  return {
    route: 'desk.board.total',
    description: PROCESSING,
    candidates: [{ entityId: 'Line', title: 'Line', relationship: '' }],
  };
}

void test('an entity and a value route become two units the model answers per candidate', () => {
  const [entity, value] = requestSourcesUnits([valueGap(), entityGap()]);
  assert.equal(entity.route, 'requestSources:Board');
  assert.equal(entity.pageId, 'requestSources');
  assert.equal(value.route, 'requestValue:desk.board.total');
  assert.equal(value.pageId, 'requestValue');
  assert.deepEqual(entity.gaps.map(gap => [gap.gapId, gap.path, gap.candidates]), [
    ['g0', 'source.Line', ['Line', 'none']],
    ['g1', 'source.Cell', ['Cell', 'none']],
  ]);
  assert.ok(entity.gaps[0].reason.includes(FIELD));
  assert.ok(entity.gaps[0].reason.includes('Line'));
  assert.ok(entity.gaps[0].reason.includes('lines of the board'));
  assert.match(entity.gaps[0].reason, /none/u);
  assert.match(entity.gaps[0].reason, /record itself/u);
  assert.ok(value.gaps[0].reason.includes(PROCESSING));
  assert.equal(isRequestSourcesUnit(entity), true);
  assert.equal(isRequestSourcesUnit({ route: 'derivedRead:Board' }), false);

  const entityPrompt = resolveCallHumanPrompt({ unit: { unitId: 'r0', ...entity } });
  assert.match(entityPrompt, /^Calculated fields of Board\./u);
  assert.ok(entityPrompt.includes(FIELD));
  assert.ok(entityPrompt.includes('lines of the board'));
  const valuePrompt = resolveCallHumanPrompt({ unit: { unitId: 'r1', ...value } });
  assert.match(valuePrompt, /^Value returned by desk\.board\.total\./u);
  assert.ok(valuePrompt.includes(PROCESSING));
});

void test('units that are not request sources stay byte for byte the same', () => {
  const call: D1CallInputGap = {
    usecaseId: 'readBoard',
    call: 'store.list',
    field: 'boardId',
    candidates: ['input:boardId'],
    reason: 'which board',
  };
  const derived: D1DerivedSourcesGap = { entityId: 'Panel', candidates: ['Board'], description: 'a panel' };
  const artifacts = { contractTexts: {} as Record<string, string>, entities: {} };
  const units = resolveUnits(artifacts, [call], [derived]);
  assert.equal(JSON.stringify(units), JSON.stringify([
    {
      unitId: 'r0',
      route: 'usecase:readBoard',
      pageId: 'usecase',
      gaps: [{
        gapId: 'g0',
        path: 'store.list.boardId',
        kind: 'callInput',
        reason: 'which board',
        candidates: ['input:boardId', 'none'],
      }],
    },
    {
      unitId: 'r1',
      route: 'derivedRead:Panel',
      pageId: 'derivedRead',
      gaps: [{
        gapId: 'g0',
        path: 'source.Board',
        kind: 'derivedSource',
        reason: 'The read of Panel is computed when it is read, from the lists of other entities of the module. Its description in L4: a panel Is Board one of the entities it is computed from?',
        candidates: ['Board', 'none'],
      }],
    },
  ]));
  assert.deepEqual(resolveUnits(artifacts, [call], [derived], [entityGap()]).map(item => item.route), [
    'usecase:readBoard',
    'derivedRead:Panel',
    'requestSources:Board',
  ]);
});

void test('a saved receipt without the new units still counts as answered', () => {
  const call: D1CallInputGap = {
    usecaseId: 'readBoard',
    call: 'store.list',
    field: 'boardId',
    candidates: ['input:boardId'],
    reason: 'which board',
  };
  const derived: D1DerivedSourcesGap = { entityId: 'Panel', candidates: ['Board'], description: 'a panel' };
  const artifacts = { contractTexts: {} as Record<string, string>, entities: {} };
  const prior = resolveUnits(artifacts, [call], [derived]);
  const receipt = buildResolveReceipt({
    schemaVersion: D1_RESOLVE_VERSION,
    project: 1,
    moduleName: 'desk',
    sourceKey: 'k',
    units: prior,
    repairs: 0,
  }, prior.map(unit => ({
    unitId: unit.unitId,
    status: 'parsed' as const,
    trace: '',
    unitAttempts: 1,
    planId: 'p',
    calls: 1,
    answers: Object.fromEntries(unit.gaps.map(gap => [gap.gapId, gap.candidates[0]])),
  })));
  const withNew = resolveUnits(artifacts, [call], [derived], [entityGap(), valueGap()]);
  assert.ok(withNew.some(unit => unit.route === 'requestSources:Board'));
  assert.ok(withNew.some(unit => unit.route === 'requestValue:desk.board.total'));
  assert.equal(receipt.routes.some(row => row.route.startsWith('requestSources:') || row.route.startsWith('requestValue:')), false);
  assert.equal(callUnitsAnswered(receipt, withNew), true);
});

void test('without a receipt, resolveUnits includes the new units', () => {
  const artifacts = { contractTexts: {} as Record<string, string>, entities: {} };
  assert.deepEqual(resolveUnits(artifacts, [], [], [valueGap(), entityGap()]).map(unit => unit.route), [
    'requestSources:Board',
    'requestValue:desk.board.total',
  ]);
});
