/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/domain10/agentM12Domain.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_DOMAIN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { runDomainLayer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/domain10/runDomain.js';

export function createAgent(): IAgentAsync {
  async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
    const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
    if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
    try {
      const lines = await runDomainLayer(parsed);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([`build ${M12_BUILD}`, ...lines].join('\n'), 3000))];
    } catch (error) {
      return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
    }
  }
  return { agentName: M12_DOMAIN_AGENT_NAME, agentProject: 102021, agentFolder: 'agentMaterializeL1/steps/domain10', agentDescription: 'Materialize domain types, errors and tables by code, and the older domain units', visibility: 'private', beforePromptStep };
}
