/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/fieldOrigins.test.ts" enhancement="_blank"/>

// d1_413 s2: a field origin is one unit, and a stored answer with the same gap key is not asked again.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1FieldOriginGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { D1_RESOLVE_VERSION, type D1ResolveAttempt } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { buildResolveReceipt, callUnitsAnswered, checkResolveReply, fieldOriginUnits, keptRoutes } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { resolveCallHumanPrompt } from '/_102021_/l2/agentDefsL1/steps/resolve25/worker.js';

function gap(description: string): D1FieldOriginGap {
  return {
    entityId: 'Item',
    field: 'gearId',
    candidates: ['input', 'resolve:register.createOrAttach'],
    description,
  };
}

function unitsOf(description: string) {
  return fieldOriginUnits([gap(description)]).map((unit, index) => ({ unitId: `r${index}`, ...unit }));
}

void test('one field is one unit without none, and a kept answer is reused when the L4 text is the same', () => {
  const units = unitsOf('The gear.');
  assert.equal(units.length, 1);
  assert.equal(units[0].route, 'fieldOrigin:Item.gearId');
  assert.equal(units[0].pageId, 'fieldOrigin');
  assert.deepEqual(units[0].gaps[0].candidates, ['input', 'resolve:register.createOrAttach']);
  assert.equal(units[0].gaps[0].candidates.includes('none'), false);
  const refused = checkResolveReply(units[0], { answers: { g0: 'none' } });
  assert.equal(refused.problems.length, 1);
  assert.deepEqual(checkResolveReply(units[0], { answers: { g0: 'input' } }).answers, { g0: 'input' });
  const attempt: D1ResolveAttempt = {
    unitId: 'r0', status: 'parsed', trace: '', unitAttempts: 1, planId: 'p', calls: 1, answers: { g0: 'input' },
  };
  const receipt = buildResolveReceipt(
    { schemaVersion: D1_RESOLVE_VERSION, project: 1, moduleName: 'm', sourceKey: 'k', units, repairs: 0 },
    [attempt],
  );
  assert.equal(keptRoutes(receipt, units).get('r0')?.g0, 'input');
  assert.equal(callUnitsAnswered(receipt, units), true);
  const changed = unitsOf('The gear, rewritten.');
  assert.equal(keptRoutes(receipt, changed).has('r0'), false);
  assert.equal(callUnitsAnswered(receipt, changed), false);
  assert.match(resolveCallHumanPrompt({ unit: units[0] }), /there is no none/);
});
