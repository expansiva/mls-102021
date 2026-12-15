/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/agentM12Endpoints.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_ENDPOINTS_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { runEndpoints } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

/** The endpoints and the assembly of a module of the hexagonal path: code, no model. */
export function createAgent(): IAgentAsync {
  async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
    const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
    if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
    try {
      const run = await runEndpoints(storEndpointsIo(parsed.project), parsed.project, parsed.module, parsed.force === true, { refresh: parsed.refresh === true, dry: parsed.dry === true });
      return [updateM12Status(context, parentStep, step, hookSequential, run.failed ? 'failed' : 'completed', clip([`build ${M12_BUILD}`, ...run.lines].join('\n'), 3000))];
    } catch (error) {
      return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
    }
  }
  return { agentName: M12_ENDPOINTS_AGENT_NAME, agentProject: 102021, agentFolder: 'agentMaterializeL1/hexagonal/steps/endpoints07', agentDescription: 'Materialize the endpoints and the assembly of a module of the hexagonal path, by code', visibility: 'private', beforePromptStep };
}
