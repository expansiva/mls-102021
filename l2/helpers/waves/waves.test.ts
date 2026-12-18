/// <mls fileReference="_102021_/l2/helpers/waves/waves.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { ATTEMPTS_PER_UNIT, MAX_WAVES, askUnit, inFlight, planWave, roundSettled, waitingReason, wantsAgain, type AskVerdict, type WavePlan, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';

const unit = (name: string, patch: Partial<WaveUnit> = {}): WaveUnit => ({ name, status: 'pending', calls: 0, attempts: 0, ...patch });

/** The behavior before d1_475: the join and the child look at the answers read only. It is here to show the defect, not to be used. */
function askNaive(unit: Pick<WaveUnit, 'attempts'>): AskVerdict {
  return unit.attempts >= ATTEMPTS_PER_UNIT ? { ask: false, why: 'exhausted' } : { ask: true };
}

function planNaive(units: readonly WaveUnit[]): WavePlan {
  const open = units.filter(unit => unit.status === 'repair' && unit.attempts < ATTEMPTS_PER_UNIT);
  return open.length ? { kind: 'repair', run: open.map(unit => unit.name), cut: [], waiting: [] } : { kind: 'settled' };
}

interface Run {
  sent: Record<string, number>;
  waves: number;
  closedWhileInFlight: boolean;
  waited: string[];
  final: Record<string, string>;
}

/**
 * The host of the defect (measured 15/12): after a repair wave sends its prompts, the host runs the JOIN of that wave BEFORE it delivers the answers.
 * The units: `a` and `c` are accepted on the first answer, `b` is refused once and accepted on the repair.
 */
function simulate(guard: boolean): Run {
  const units = new Map<string, WaveUnit>(['a', 'b', 'c'].map(name => [name, unit(name)]));
  const run: Run = { sent: {}, waves: 0, closedWhileInFlight: false, waited: [], final: {} };
  const answers = new Map<string, 'accepted' | 'refused'>([['a', 'accepted'], ['c', 'accepted']]);
  let repairAnswer: 'accepted' = 'accepted';
  const child = (name: string): void => {
    const row = units.get(name)!;
    if (!(guard ? askUnit(row) : askNaive(row)).ask) return;
    row.calls += 1;
    run.sent[name] = (run.sent[name] ?? 0) + 1;
  };
  const read = (name: string): void => {
    const row = units.get(name)!;
    if (row.calls <= row.attempts) return;
    row.attempts += 1;
    const answer = row.attempts === 1 ? answers.get(name) ?? 'refused' : repairAnswer;
    row.status = answer === 'accepted' ? 'accepted' : row.attempts >= ATTEMPTS_PER_UNIT ? 'failed' : 'repair';
  };
  const join = (wave: number): 'close' | 'wave' | 'wait' => {
    const plan = guard ? planWave([...units.values()], { wave, room: 99 }) : planNaive([...units.values()]);
    if (plan.kind === 'repair') {
      run.waves = wave + 1;
      for (const name of plan.run) child(name);
      return 'wave';
    }
    if (plan.kind === 'wait') {
      run.waited.push(waitingReason(plan.waiting));
      return 'wait';
    }
    if ([...units.values()].some(row => inFlight(row))) run.closedWhileInFlight = true;
    return 'close';
  };
  // Wave 1: every unit is asked; the host delivers the answers, then runs the join.
  run.waves = 1;
  for (const name of units.keys()) child(name);
  for (const name of units.keys()) read(name);
  assert.equal(join(1), 'wave');
  // Wave 2 sent its prompt for `b`. The host runs the join of wave 2 BEFORE it delivers the answer of `b`.
  const early = join(2);
  // Only now the answer arrives, and the join runs again.
  for (const name of units.keys()) read(name);
  const late = join(early === 'wave' ? 3 : 2);
  run.final = Object.fromEntries([...units.values()].map(row => [row.name, row.status]));
  void late;
  return run;
}

/** The invariants of a repair wave under that host. */
function check(run: Run): void {
  assert.equal(run.sent['b'], 2, `b is asked once and repaired once, not ${run.sent['b']} times`);
  assert.equal(run.closedWhileInFlight, false, 'the round never closes with an answer in flight');
  assert.ok(run.waves <= MAX_WAVES, `at most ${MAX_WAVES} waves, not ${run.waves}`);
  assert.deepEqual(run.final, { a: 'accepted', b: 'accepted', c: 'accepted' });
}

void test('d1_475 s1: with the guard the join waits for the answer in flight (the repair is asked once)', () => {
  const run = simulate(true);
  check(run);
  assert.deepEqual(run.waited, ['waiting for the answer of: b']);
});

void test('d1_475 s1: without the guard the same host asks the unit again (the defect)', () => {
  const run = simulate(false);
  assert.throws(() => check(run), /b is asked once and repaired once, not 3 times|at most 3 waves/u);
  assert.ok((run.sent['b'] ?? 0) > 2);
});

void test('d1_475 s1: a child does not prompt a unit in flight, nor one that was asked twice', () => {
  assert.deepEqual(askUnit(unit('x')), { ask: true });
  assert.deepEqual(askUnit(unit('x', { calls: 1, attempts: 1, status: 'repair' })), { ask: true });
  assert.deepEqual(askUnit(unit('x', { calls: 1, attempts: 0 })), { ask: false, why: 'waiting' });
  assert.deepEqual(askUnit(unit('x', { calls: 2, attempts: 1, status: 'repair' })), { ask: false, why: 'waiting' });
  assert.deepEqual(askUnit(unit('x', { calls: 2, attempts: 2, status: 'failed' })), { ask: false, why: 'exhausted' });
});

void test('d1_475 s1: the join plan: wait, repair with the budget, ceiling, settled', () => {
  const repair = (name: string, calls: number): WaveUnit => unit(name, { status: 'repair', calls, attempts: 1 });
  assert.deepEqual(planWave([unit('a', { status: 'accepted', calls: 1, attempts: 1 })], { wave: 1, room: 5 }), { kind: 'settled' });
  assert.deepEqual(planWave([repair('a', 2)], { wave: 2, room: 5 }), { kind: 'wait', waiting: ['a'] });
  assert.deepEqual(planWave([repair('a', 1), repair('b', 1), repair('c', 2)], { wave: 1, room: 1 }), { kind: 'repair', run: ['a'], cut: ['b'], waiting: ['c'] });
  assert.deepEqual(planWave([repair('a', 1)], { wave: MAX_WAVES, room: 5 }), { kind: 'ceiling', open: ['a'], waiting: [] });
  assert.deepEqual(planWave([repair('a', 1)], { wave: 1, room: 0 }), { kind: 'ceiling', open: ['a'], waiting: [] });
  assert.deepEqual(planWave([repair('a', 1), repair('b', 1)], { wave: 1, room: 0 }), { kind: 'ceiling', open: ['a', 'b'], waiting: [] });
  // The first wave in flight: a unit still `pending` with a prompt sent and no answer read. The join waits (it used to see nothing to do and settle).
  assert.deepEqual(planWave([unit('a', { calls: 1, attempts: 0 }), unit('b', { status: 'accepted', calls: 1, attempts: 1 })], { wave: 1, room: 5 }), { kind: 'wait', waiting: ['a'] });
});

void test('d1_477 s1kba: wantsAgain is the last reader of the wave whose join waited', () => {
  const flying = unit('a', { calls: 1, attempts: 0 });
  const read = unit('a', { status: 'accepted', calls: 1, attempts: 1 });
  assert.equal(wantsAgain({}, 1, [read]), false);
  assert.equal(wantsAgain({ joinWaited: 1 }, 2, [read]), false);
  assert.equal(wantsAgain({ joinWaited: 1 }, 1, [flying, read]), false);
  assert.equal(wantsAgain({ joinWaited: 1 }, 1, [read, unit('b', { status: 'repair', calls: 1, attempts: 1 })]), true);
});

void test('d1_477 s1kba r1: the first of two late readers does not ask again, and a round without the mark never does', () => {
  const round = { joinWaited: 1 };
  const stillFlying = unit('a', { calls: 1, attempts: 0 });
  const justRead = unit('b', { status: 'accepted', calls: 1, attempts: 1 });
  assert.equal(wantsAgain(round, 1, [stillFlying, justRead]), false);
  assert.equal(wantsAgain(round, 1, [justRead, unit('a', { status: 'repair', calls: 1, attempts: 1 })]), true);
  assert.equal(wantsAgain({}, 1, [justRead, unit('a', { status: 'accepted', calls: 1, attempts: 1 })]), false);
});

void test('d1_475 s1: the round is settled only with nothing in flight, nothing in repair and every accepted unit rendered', () => {
  const accepted = unit('a', { status: 'accepted', calls: 1, attempts: 1 });
  assert.equal(roundSettled([accepted]).settled, true);
  assert.deepEqual(roundSettled([accepted], () => false), { settled: false, inFlight: [], repair: [], withoutArtifact: ['a'] });
  assert.equal(roundSettled([unit('b', { status: 'repair', calls: 2, attempts: 1 })]).inFlight[0], 'b');
  assert.equal(roundSettled([unit('b', { status: 'repair', calls: 1, attempts: 1 })]).repair[0], 'b');
  assert.equal(roundSettled([unit('b', { status: 'failed', calls: 2, attempts: 2 })]).settled, true);
});
