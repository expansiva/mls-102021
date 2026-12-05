/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/mdmArguments.test.ts" enhancement="_blank"/>

// d1_414 s2a: one unit per route field, and a stored answer with the same gap key is not asked again.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1MdmArgumentGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { D1_RESOLVE_VERSION, type D1ResolveAttempt } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { buildResolveReceipt, callUnitsAnswered, checkResolveReply, keptRoutes, mdmArgumentUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { resolveCallHumanPrompt } from '/_102021_/l2/agentDefsL1/steps/resolve25/worker.js';

function gap(description: string): D1MdmArgumentGap {
  return {
    route: 'desk.save',
    field: 'email',
    candidates: ['contact:email', 'name', 'none'],
    description,
  };
}

function unitsOf(description: string) {
  return mdmArgumentUnits([gap(description)]).map((unit, index) => ({ unitId: `r${index}`, ...unit }));
}

void test('one field is one unit, and a kept answer is reused when the description is the same', () => {
  const units = unitsOf('email is the mail.');
  assert.equal(units.length, 1);
  assert.equal(units[0].route, 'mdmArgument:desk.save.email');
  assert.equal(units[0].pageId, 'mdmArgument');
  assert.deepEqual(units[0].gaps[0].candidates, ['contact:email', 'name', 'none']);
  const refused = checkResolveReply(units[0], { answers: { g0: 'session' } });
  assert.equal(refused.problems.length, 1);
  assert.deepEqual(checkResolveReply(units[0], { answers: { g0: 'contact:email' } }).answers, { g0: 'contact:email' });
  const attempt: D1ResolveAttempt = {
    unitId: 'r0', status: 'parsed', trace: '', unitAttempts: 1, planId: 'p', calls: 1, answers: { g0: 'contact:email' },
  };
  const receipt = buildResolveReceipt(
    { schemaVersion: D1_RESOLVE_VERSION, project: 1, moduleName: 'm', sourceKey: 'k', units, repairs: 0 },
    [attempt],
  );
  assert.equal(keptRoutes(receipt, units).get('r0')?.g0, 'contact:email');
  assert.equal(callUnitsAnswered(receipt, units), true);
  const changed = unitsOf('email is the mail, rewritten.');
  assert.equal(keptRoutes(receipt, changed).has('r0'), false);
  assert.equal(callUnitsAnswered(receipt, changed), false);
  assert.match(resolveCallHumanPrompt({ unit: units[0] }), /none when it feeds none/);
});
