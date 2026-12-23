/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/agentP1Answer.ts" enhancement="_blank"/>

/**
 * Puts answer20 on the dispatch table. The step is loaded on its first use, so what it reads stays out of
 * the static graph of the agent: only `agentPlannerL4 /l4files` creates it.
 */

import { P1_STEP_HOOKS, type P1StepHooks } from '/_102021_/l2/agentPlannerL1/helpers/p1Dispatch.js';

async function answerHooks(): Promise<P1StepHooks> {
  const [run, files] = await Promise.all([
    import('/_102021_/l2/agentPlannerL1/steps/answer20/run.js'),
    import('/_102021_/l2/agentPlannerL1/steps/answer20/planFiles.js'),
  ]);
  // Takes the place of the two hooks below.
  run.registerP1AnswerStep({ load: files.loadP1AnswerInput, deliver: files.deliverP1Answers });
  return P1_STEP_HOOKS.answer20!;
}

P1_STEP_HOOKS.answer20 = {
  beforePromptStep: async (...params) => (await answerHooks()).beforePromptStep!(...params),
  afterPromptStep: async (...params) => (await answerHooks()).afterPromptStep!(...params),
};
