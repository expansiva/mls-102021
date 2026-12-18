/// <mls fileReference="_102021_/l2/helpers/waves/waves.ts" enhancement="_blank"/>

/**
 * d1_475 s1. One place for the rules of a fan-out, its join and the repair waves, used by every agent that asks the model one unit at a time.
 *
 * The host may run the join of a repair wave before it reads the answers of that wave. A join that looks only at the answers it has read
 * sees the unit still "in repair" and asks again, or closes the round with the answer in flight (measured four times, 15/12).
 * The rule here: a unit has `calls` (prompts sent) and `attempts` (answers read). `calls > attempts` is a call in flight.
 *
 * Pure functions: the caller reads and writes the unit files and the state; nothing here touches the stor.
 */

/** Answers read before a unit fails. A unit is also never prompted more times than this. */
export const ATTEMPTS_PER_UNIT = 2;
/** Fan-out plus join, three times. The join of wave 3 does not open a fourth. */
export const MAX_WAVES = 3;

export interface WaveUnit {
  name: string;
  /** `repair`: the last answer was refused and the unit may be asked again. */
  status: 'pending' | 'repair' | 'accepted' | 'failed' | string;
  /** Prompts sent. The child counts it before the prompt leaves. */
  calls: number;
  /** Answers read. The child counts it when the answer arrives. */
  attempts: number;
}

/** A prompt was sent and its answer is not read yet. */
export function inFlight(unit: Pick<WaveUnit, 'calls' | 'attempts'>): boolean {
  return unit.calls > unit.attempts;
}

export type AskVerdict = { ask: true } | { ask: false; why: 'waiting' | 'exhausted' };

/** What a fan-out child does before it sends a prompt: a unit with a call in flight waits, one that used its calls is not asked. */
export function askUnit(unit: Pick<WaveUnit, 'calls' | 'attempts'>, attemptCap: number = ATTEMPTS_PER_UNIT): AskVerdict {
  if (inFlight(unit)) return { ask: false, why: 'waiting' };
  if (unit.attempts >= attemptCap || unit.calls >= attemptCap) return { ask: false, why: 'exhausted' };
  return { ask: true };
}

export type WavePlan =
  /** Nothing to ask and something in flight: the join leaves the round open and schedules no next step. */
  | { kind: 'wait'; waiting: string[] }
  /** The ceiling of waves: the units still open are not asked again. */
  | { kind: 'ceiling'; open: string[]; waiting: string[] }
  /** The units to ask in the next wave, the ones the call budget cuts, and the ones still in flight. */
  | { kind: 'repair'; run: string[]; cut: string[]; waiting: string[] }
  /** Nothing in repair and nothing in flight: the round may close. */
  | { kind: 'settled' };

export interface WaveOptions {
  /** The wave this join belongs to (the first fan-out is wave 1). */
  wave: number;
  /** Calls the round may still send (the `limit` of the state minus the calls so far). */
  room: number;
  maxWaves?: number;
  /** Answers read before a unit is not asked again. Defaults to `ATTEMPTS_PER_UNIT`. */
  attemptCap?: number;
}

/**
 * What the join does. Never asks a unit in flight; never closes while one is.
 * A call in flight is a count (`calls > attempts`) in any status: the first wave of a unit that is still `pending` is in flight too.
 */
export function planWave(units: readonly WaveUnit[], options: WaveOptions): WavePlan {
  const maxWaves = options.maxWaves ?? MAX_WAVES;
  const attemptCap = options.attemptCap ?? ATTEMPTS_PER_UNIT;
  const waiting = units.filter(unit => (unit.status === 'pending' || unit.status === 'repair') && inFlight(unit)).map(unit => unit.name);
  const ask = units.filter(unit => unit.status === 'repair' && unit.attempts < attemptCap && !inFlight(unit));
  if (!ask.length) return waiting.length ? { kind: 'wait', waiting } : { kind: 'settled' };
  if (options.wave >= maxWaves) return { kind: 'ceiling', open: ask.map(unit => unit.name), waiting };
  const fit = Math.max(0, options.room);
  // No calls left: an empty `run` is a ceiling. A join must not open a parallel step with no args.
  if (fit === 0) return { kind: 'ceiling', open: ask.map(unit => unit.name), waiting };
  return { kind: 'repair', run: ask.slice(0, fit).map(unit => unit.name), cut: ask.slice(fit).map(unit => unit.name), waiting };
}

export interface RoundState {
  settled: boolean;
  inFlight: string[];
  repair: string[];
  /** Accepted units whose artifact is not rendered: an error of the round, not a valid state. */
  withoutArtifact: string[];
}

/** Is the round over? Readable without sending anything: the check before a commit. `rendered(name)` says the artifact of an accepted unit exists. */
export function roundSettled(units: readonly WaveUnit[], rendered: (name: string) => boolean = () => true): RoundState {
  const flying = units.filter(unit => inFlight(unit)).map(unit => unit.name);
  const repair = units.filter(unit => unit.status === 'repair' && unit.attempts < ATTEMPTS_PER_UNIT && !inFlight(unit)).map(unit => unit.name);
  const withoutArtifact = units.filter(unit => unit.status === 'accepted' && !rendered(unit.name)).map(unit => unit.name);
  return { settled: !flying.length && !repair.length && !withoutArtifact.length, inFlight: flying, repair, withoutArtifact };
}

/** The line a join writes while it waits. */
export function waitingReason(units: readonly string[]): string {
  return `waiting for the answer of: ${units.join(', ')}`;
}

/** The wave whose join returned `wait`. Absent when that join has not waited. */
export interface JoinRound {
  joinWaited?: number;
}

/**
 * The hook that just read an answer is the last reader, and the join of this wave already waited.
 * The hook then clears the mark and schedules the join again. The join stays the only writer of the aggregate.
 */
export function wantsAgain(round: JoinRound, wave: number, units: readonly Pick<WaveUnit, 'calls' | 'attempts'>[]): boolean {
  return round.joinWaited === wave && !units.some(unit => inFlight(unit));
}
