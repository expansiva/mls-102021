/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/sourceKeyOpened.test.ts" enhancement="_blank"/>

// d1_430: with a new `sourceKey` (the L4 changed) the units the answers of the receipt open are not dropped: each is kept by its gapKey or asked. The net names an answer that went away with no gap that explains it.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1FieldOriginGap, D1InputSnapshot, D1MdmArgumentGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { withInputProblems } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { D1_RESOLVE_VERSION, type D1ResolveAttempt, type D1ResolveUnit } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { answersDropped, buildResolveReceipt, fieldOriginUnits, keptRoutes, mdmArgumentUnits, previousOf, unitsToAsk } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';

const artifacts = { contractTexts: {}, entities: [] as [] };
const CHOICES: Record<string, string> = {
  'registrantId': 'resolve:register.createOrAttach',
  'mdmArgument:registerToEvent.email': 'contact:email',
  'mdmArgument:registerToEvent.name': 'name',
  'mdmArgument:registerToEvent.event.id': 'none',
};

function listedUnits(): D1ResolveUnit[] {
  const gap: D1FieldOriginGap = { entityId: 'Registration', field: 'registrantId', candidates: ['resolve:register.createOrAttach', 'none'], description: 'who registers' };
  return fieldOriginUnits([gap]).map((unit, index) => ({ unitId: `r${index}`, ...unit }));
}

function openedUnits(listedCount: number, description = (field: string) => field): D1ResolveUnit[] {
  const gaps: D1MdmArgumentGap[] = (['email', 'event.id', 'name'] as const).map(field => ({ route: 'registerToEvent', field, candidates: ['contact:email', 'name', 'none'], description: description(field) }));
  return mdmArgumentUnits(gaps).map((unit, index) => ({ unitId: `r${listedCount + index}`, ...unit }));
}

function receiptOf(units: readonly D1ResolveUnit[], sourceKey: string) {
  const attempts: D1ResolveAttempt[] = units.map(unit => ({
    unitId: unit.unitId, status: 'parsed', trace: '', unitAttempts: 1, planId: 'p', calls: 1,
    answers: Object.fromEntries(unit.gaps.map(gap => [gap.gapId, CHOICES[unit.route] ?? CHOICES[gap.path] ?? 'none'])),
  }));
  return buildResolveReceipt({ schemaVersion: D1_RESOLVE_VERSION, project: 1, moduleName: 'm', sourceKey, units: [...units], repairs: 0 }, attempts);
}

void test('d1_430: the receipt of the old sourceKey keeps the three units its answers open, with no model', () => {
  const listed = listedUnits();
  const opened = openedUnits(listed.length);
  const kept = receiptOf([...listed, ...opened], 'old');
  const units = unitsToAsk({ listed, openedByAnswers: opened, kept, artifacts });
  assert.deepEqual(units.map(unit => unit.route), [...listed, ...opened].map(unit => unit.route));
  const reused = keptRoutes(kept, units);
  assert.equal(reused.size, units.length, 'every unit is kept by its gapKey');
  assert.equal(units.filter(unit => !reused.has(unit.unitId)).length, 0, 'none is asked: no model');
});

void test('d1_430: the same sourceKey gives the same units (the sourceKey is not part of the choice)', () => {
  const listed = listedUnits();
  const opened = openedUnits(listed.length);
  const sameKey = unitsToAsk({ listed, openedByAnswers: opened, kept: receiptOf([...listed, ...opened], 'k'), artifacts });
  const otherKey = unitsToAsk({ listed, openedByAnswers: opened, kept: receiptOf([...listed, ...opened], 'other'), artifacts });
  assert.deepEqual(sameKey, otherKey);
  // No receipt: the listed units only, as before.
  assert.deepEqual(unitsToAsk({ listed, openedByAnswers: opened, kept: null, artifacts }), listed);
});

void test('d1_430: an opened unit whose gapKey changed is asked, and the others are kept', () => {
  const listed = listedUnits();
  const before = openedUnits(listed.length);
  const kept = receiptOf([...listed, ...before], 'old');
  const after = openedUnits(listed.length, field => `${field} (the L4 changed)`);
  const units = unitsToAsk({ listed, openedByAnswers: after, kept, artifacts });
  const reused = keptRoutes(kept, units);
  assert.equal(units.length, 4);
  assert.equal(units.filter(unit => !reused.has(unit.unitId)).length, 3, 'the three changed gaps are asked');
  assert.equal(reused.size, 1, 'the listed unit is kept');
});

void test('d1_430: a receipt that does not cover the listed units reopens the listed ones only', () => {
  const listed = listedUnits();
  const opened = openedUnits(listed.length);
  const partial = receiptOf(opened, 'old');
  assert.deepEqual(unitsToAsk({ listed, openedByAnswers: opened, kept: partial, artifacts }).map(unit => unit.route), listed.map(unit => unit.route));
});

void test('d1_430: the net names an answer the receipt had, the inventory still asks and the final receipt lost', () => {
  const listed = listedUnits();
  const opened = openedUnits(listed.length);
  const before = receiptOf([...listed, ...opened], 'old');
  const previous = previousOf(before);
  assert.equal(previous?.length, 4);
  const lost = receiptOf(listed, 'new');
  const gaps = { mdmArgumentGaps: (['email', 'event.id', 'name'] as const).map(field => ({ route: 'registerToEvent', field, candidates: ['contact:email', 'name', 'none'], description: field })), fieldOriginGaps: [{ entityId: 'Registration', field: 'registrantId', candidates: ['resolve:register.createOrAttach', 'none'], description: 'who registers' }] };
  assert.deepEqual(answersDropped(previous, lost, gaps).map(item => [item.route, item.before, item.after]), [
    ['mdmArgument:registerToEvent.email', 1, 0],
    ['mdmArgument:registerToEvent.event.id', 1, 0],
    ['mdmArgument:registerToEvent.name', 1, 0],
  ]);
  // The question went away from the inventory: nothing to name. The receipt kept: nothing to name. No previous receipt: nothing.
  assert.deepEqual(answersDropped(previous, lost, { fieldOriginGaps: gaps.fieldOriginGaps }), []);
  assert.deepEqual(answersDropped(previous, before, gaps), []);
  assert.deepEqual(answersDropped(undefined, lost, gaps), []);
});

void test('d1_430: the problems the net adds seal the snapshot again and nothing else changes', async () => {
  const snapshot = { problems: [], snapshotHash: 'sha256:x', selection: { requests: [] }, sources: [] } as unknown as D1InputSnapshot;
  assert.equal(await withInputProblems(snapshot, []), snapshot, 'no problem, the same snapshot');
  const next = await withInputProblems(snapshot, [{ severity: 'review', code: 'RESOLVE_ANSWER_DROPPED', path: 'r', message: 'm', ownerRef: 'r' }]);
  assert.deepEqual(next.problems.map(item => item.code), ['RESOLVE_ANSWER_DROPPED']);
  assert.notEqual(next.snapshotHash, snapshot.snapshotHash);
  assert.match(next.snapshotHash, /^sha256:[0-9a-f]{64}$/u);
  assert.deepEqual(next.selection, snapshot.selection);
});
