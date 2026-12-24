/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/agentM12Refusals.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_REFUSAL_FN_AGENT_NAME, M12_REFUSAL_JOIN_AGENT_NAME, M12_REFUSALS_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { fanoutStep, joinStep } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';
import { markRun, planRefusals } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/refusalTexts.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_REFUSALS_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/refusals09',
    agentDescription: 'Materialize the sentences of the refusals of a module, one model call',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    const io = storEndpointsIo(parsed.project);
    const plan = await planRefusals(io, parsed.project, parsed.module, { target: parsed.target, dry: parsed.dry === true, ...(parsed.calls === undefined ? {} : { calls: parsed.calls }) });
    const trace = clip([`build ${M12_BUILD}`, ...plan.lines].join('\n'), 3000);
    if (!plan.ask) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', trace)];
    await markRun(io, parsed.module, false);
    const prompt = runArgsJson(parsed);
    const fanId = `refusals09-fn-${parsed.module}-1`;
    const fan = addM12Step(context, step.stepId, { ...fanoutStep(M12_REFUSAL_FN_AGENT_NAME, fanId, prompt, 1), stepTitle: 'Write the sentences of the refusals' });
    const join = addM12Step(context, step.stepId, { ...joinStep(M12_REFUSAL_JOIN_AGENT_NAME, `refusals09-join-${parsed.module}-1`, fanId, prompt), stepTitle: 'Close the sentences of the refusals' });
    return [
      { ...fan, executionMode: { type: 'parallel', args: ['texts'], maxParallel: 1 } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'in_progress', trace),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
