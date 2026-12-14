/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50CallLog.ts" enhancement="_blank"/>

/** Counts proved by the log. Null is unmeasured. Zero is a measured receipt count. */
export interface D1CallAccount {
  /** Host delivered a reply payload. Not units, attempts, prompts, or cost. */
  repliesDelivered: number | null;
  repliesUnknown: string;
  /** Prompts handed to the host. Not completed calls. */
  promptsAssembled: number | null;
  /** Repair steps the barrier opened. Not calls. */
  repairsScheduled: number | null;
  /** Reply payloads of the latest invocation. A resume without a call is 0. */
  invocationReplies: number | null;
  invocationUnknown: string;
  /** finalize80 does not call a model. Local step, not the generation. */
  finalizeCalledModel: false;
  /** finalize80 does not open a repair. Local step, not the generation. */
  finalizeOpenedRepair: false;
}
