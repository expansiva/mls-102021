/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/d1Fanout.ts" enhancement="_blank"/>

import { isRecord } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Artifact.js';
import type { D1StepId } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.js';

export interface D1FanoutConfig {
  stepId: D1StepId;
  /** Arg key that carries the unit id (`usecaseId`, `unitId`). */
  unitKey: string;
  /** Done-anchor the fan-out waits on. */
  after: string;
  /** Plural noun of the trace `queued N <step> <noun>`. */
  noun: string;
  /** Title of the barrier step. */
  barrierTitle: string;
}

interface D1FanoutArg {
  planId: string;
  moduleName: string;
  project: number;
  unitId: string;
  attempt: number;
  unitAttempts: number;
  globalAttempts: number;
  feedback: string;
}

const BASE_KEYS = ['attempt', 'feedback', 'globalAttempts', 'moduleName', 'planId', 'project', 'unitAttempts'];

export function parseFanoutWorkerArg(config: D1FanoutConfig, value: string): D1FanoutArg | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  for (const key of Object.keys(parsed)) {
    if (!BASE_KEYS.includes(key) && key !== config.unitKey) return null;
  }
  const planId = typeof parsed.planId === 'string' ? parsed.planId : '';
  const moduleName = typeof parsed.moduleName === 'string' ? parsed.moduleName : '';
  const rawUnit = parsed[config.unitKey];
  const unitId = typeof rawUnit === 'string' ? rawUnit : '';
  const project = parsed.project;
  if (!planId || !moduleName || !unitId) return null;
  if (typeof project !== 'number' || !Number.isInteger(project) || project <= 0) return null;
  const workerId = planId === `${config.stepId}-worker-${unitId}`;
  const repairId = new RegExp(`^${config.stepId}-repair-\\d+$`).test(planId);
  if (!workerId && !repairId) return null;
  return {
    planId,
    moduleName,
    project,
    unitId,
    attempt: numberOr(parsed.attempt),
    unitAttempts: numberOr(parsed.unitAttempts),
    globalAttempts: numberOr(parsed.globalAttempts),
    feedback: typeof parsed.feedback === 'string' ? parsed.feedback : '',
  };
}

function numberOr(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}
