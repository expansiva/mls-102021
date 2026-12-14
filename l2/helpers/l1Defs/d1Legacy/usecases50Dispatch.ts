/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50Dispatch.ts" enhancement="_blank"/>

import { type D1FanoutConfig, parseFanoutWorkerArg } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Fanout.js';
import type { D1PromptEvidence } from '/_102021_/l2/helpers/l1Defs/d1Legacy/usecases50Contracts.js';

/** usecases50 on the shared fan-out (`helpers/d1Fanout.ts`): one worker per selected usecase. */
const USECASES_FANOUT: D1FanoutConfig = {
  stepId: 'usecases50',
  unitKey: 'usecaseId',
  after: 'persistence40-done',
  noun: 'workers',
  barrierTitle: 'Usecases barrier',
};

interface D1WorkerArg {
  planId: string;
  moduleName: string;
  project: number;
  usecaseId: string;
  attempt: number;
  unitAttempts: number;
  globalAttempts: number;
  feedback: string;
}

export interface D1AttemptTrace {
  usecaseId: string;
  status: 'parsed' | 'repairable' | 'operational';
  trace: string;
  unitAttempts: number;
  reply: unknown;
  /** The prompt the hook assembled. Present after prepareWorker. */
  request?: D1PromptEvidence;
  /** True when the code derived the steps and the model was not called (d1_55). */
  derived?: boolean;
}

export function parseWorkerArg(value: string): D1WorkerArg | null {
  const parsed = parseFanoutWorkerArg(USECASES_FANOUT, value);
  if (!parsed) return null;
  const { unitId, ...rest } = parsed;
  return { ...rest, usecaseId: unitId };
}
