/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12UsecaseDts.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_USECASE_DTS_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';
import { prepareDeclarations } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';

/** Code step between M4 and M5: the `.d.ts` of the use cases, before any route call. */
export function createAgent(): IAgentAsync {
  return {
    agentName: M12_USECASE_DTS_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/usecases08',
    agentDescription: 'Emit the .d.ts of the use cases after M4, before the routes',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    if (parsed.dry) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`declarations listed only\nbuild ${M12_BUILD}`, 3000))];
    const gaps = await prepareDeclarations(storEndpointsIo(parsed.project), parsed.project, parsed.module, context.task?.PK || '');
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`declarations emitted\n${gaps}\nbuild ${M12_BUILD}`, 3000))];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(`${errorText(error)}\nbuild ${M12_BUILD}`, 3000))];
  }
}
