/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/processOpener.test.ts" enhancement="_blank"/>

// d1_418 s1: the process-opener unit of resolve25. One unit per process whose trigger is a transition of the module's own ontology; the answer is closed.

import assert from 'node:assert/strict';
import test from 'node:test';

import { D1_GAP_NONE } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { D1_RESOLVE_VERSION } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { buildResolveReceipt, callUnitsAnswered, checkResolveReply, isProcessOpenerUnit, keptRoutes, processOpenerUnits, receiptStillValid, resolveUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { resolveCallHumanPrompt } from '/_102021_/l2/agentDefsL1/steps/resolve25/worker.js';

const ENTITIES = {
  Order: { entityId: 'Order', transitions: [{ transitionId: 'submit', from: ['draft'], to: 'submitted', description: 'Send a drafted order to review.' }] },
};

function workflows(): unknown {
  return {
    processes: [
      {
        processId: 'orderReview',
        title: 'Order review',
        description: 'Reviews a submitted order.',
        trigger: { kind: 'event', event: 'Order.submit' },
        tasks: [{ taskId: 'decide', kind: 'human', description: 'Approve or reject the order.' }],
        functions: [
          { functionId: 'openOrderReview', description: 'Called when Order.submit fires. Creates the occurrence.' },
          { functionId: 'advanceOrderReview', description: 'Called when the reviewer decides.' },
        ],
      },
      // The arrival of another module: the event is not a transition of this ontology.
      { processId: 'fromOutside', title: 'From outside', description: 'x', trigger: { kind: 'event', event: 'Partner.arrived' }, tasks: [], functions: [{ functionId: 'openOutside', description: 'x' }] },
      // No event trigger.
      { processId: 'byHand', title: 'By hand', description: 'x', trigger: { kind: 'manual' }, tasks: [], functions: [{ functionId: 'openByHand', description: 'x' }] },
      // An internal trigger and nothing to choose.
      { processId: 'noFunctions', title: 'None', description: 'x', trigger: { kind: 'event', event: 'Order.submit' }, tasks: [], functions: [] },
    ],
  };
}

void test('only a process started by a transition of its own module has a unit, and the unit is closed', () => {
  const units = processOpenerUnits({ workflows: workflows(), entities: ENTITIES });
  assert.deepEqual(units.map(unit => unit.route), ['processOpener:orderReview']);
  const [unit] = units;
  assert.equal(unit.pageId, 'processOpener');
  assert.equal(isProcessOpenerUnit(unit), true);
  assert.equal(unit.gaps.length, 1);
  assert.deepEqual(unit.gaps[0].candidates, ['advanceOrderReview', 'openOrderReview', D1_GAP_NONE]);
  const reason = unit.gaps[0].reason;
  for (const piece of ['Order review', 'Reviews a submitted order.', 'Order.submit', 'draft -> submitted', 'Send a drafted order to review.', 'decide (human): Approve or reject the order.', 'openOrderReview: Called when Order.submit fires.', 'advanceOrderReview: Called when the reviewer decides.']) {
    assert.ok(reason.includes(piece), piece);
  }
  const prompt = resolveCallHumanPrompt({ unit: { unitId: 'r0', ...unit } });
  assert.match(prompt, /^Which function opens the process orderReview\./u);
  assert.ok(prompt.includes('Candidates: advanceOrderReview, openOrderReview, none.'));
});

void test('a module with no such process has no unit and resolveUnits is as before', () => {
  assert.deepEqual(processOpenerUnits({ workflows: { processes: [] }, entities: ENTITIES }), []);
  assert.deepEqual(processOpenerUnits({ workflows: null, entities: ENTITIES }), []);
  assert.deepEqual(resolveUnits({ contractTexts: {}, entities: ENTITIES }), []);
  const asked = resolveUnits({ contractTexts: {}, entities: ENTITIES, workflows: workflows() });
  assert.deepEqual(asked.map(unit => [unit.unitId, unit.route]), [['r0', 'processOpener:orderReview']]);
});

void test('the gate of resolve25 refuses an answer outside the list and takes a functionId or none', () => {
  const [unit] = resolveUnits({ contractTexts: {}, entities: ENTITIES, workflows: workflows() });
  assert.equal(checkResolveReply(unit, { answers: { g0: 'openOrderReview' } }).problems.length, 0);
  assert.equal(checkResolveReply(unit, { answers: { g0: D1_GAP_NONE } }).problems.length, 0);
  const refused = checkResolveReply(unit, { answers: { g0: 'invented' } });
  assert.match(refused.problems.join(' '), /not a candidate/u);
  assert.deepEqual(refused.answers, {});
});

void test('the unit is a new question on any receipt without its row, and is kept with it', () => {
  const units = resolveUnits({ contractTexts: {}, entities: ENTITIES, workflows: workflows() });
  const work = { schemaVersion: D1_RESOLVE_VERSION, project: 1, moduleName: 'm', sourceKey: 'k', units, repairs: 0 };
  const answered = buildResolveReceipt(work, [{ unitId: 'r0', status: 'parsed', trace: 't', unitAttempts: 0, planId: 'resolve25-worker-r0', calls: 1, answers: { g0: 'openOrderReview' } }]);
  assert.equal(answered.routes[0].answers[0].choice, 'openOrderReview');
  const input = { sourceKey: 'k', artifacts: { contractTexts: {}, entities: ENTITIES }, units, openedByAnswers: [] };
  assert.equal(receiptStillValid({ ...input, kept: answered }), true);
  assert.equal(keptRoutes(answered, units).get('r0')?.g0, 'openOrderReview');
  // A receipt from before the family has no such row, whatever else it has: the unit is asked.
  const old = { ...answered, routes: [] };
  assert.equal(callUnitsAnswered(old, units), false);
  assert.equal(receiptStillValid({ ...input, kept: old }), false);
  assert.equal(keptRoutes(old, units).size, 0);
  // The description of the process changed: the answer is asked again.
  const changed = resolveUnits({ contractTexts: {}, entities: ENTITIES, workflows: JSON.parse(JSON.stringify(workflows()).replace('Reviews a submitted order.', 'Reviews and routes a submitted order.')) });
  assert.equal(keptRoutes(answered, changed).size, 0);
});
