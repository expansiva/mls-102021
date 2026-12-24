/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/agentM12RefusalJoin.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_REFUSAL_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';
import { closeRefusals } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/refusalTexts.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_REFUSAL_JOIN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/refusals09',
    agentDescription: 'Leave the file of the refusals on disk when the call gave no answer',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    const lines = await closeRefusals(storEndpointsIo(parsed.project), parsed.project, parsed.module);
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(lines.join('\n'), 3000))];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
