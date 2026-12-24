/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/agentM12RefusalFn.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_REFUSAL_FN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { m12PromptReady, m12ToolPayload, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { loadStepPrompt, stepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';
import { ANSWER_SCHEMA, ANSWER_TOOL, refusalFacts, systemPrompt, writeRefusalFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/refusalTexts.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_REFUSAL_FN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/refusals09',
    agentDescription: 'Write the sentences of the refusals of one module. One call, never repeated.',
    visibility: 'private',
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(parsed.diagnostic))];
  try {
    await loadStepPrompt('refusals09');
    const facts = await refusalFacts(storEndpointsIo(parsed.project), parsed.module);
    return [m12PromptReady(context, parentStep, { ...step, prompt: 'texts' }, hookSequential, {
      system: systemPrompt(stepPrompt('refusals09'), facts.language),
      human: facts.human,
      toolName: ANSWER_TOOL,
      toolDescription: 'Return the sentence of each refusal.',
      parameters: ANSWER_SCHEMA as unknown as Record<string, unknown>,
    })];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}

async function afterPromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', 'No module on the answer.')];
  try {
    let payload: unknown = null;
    let problem = '';
    try { payload = m12ToolPayload(step, ANSWER_TOOL); } catch (error) { problem = errorText(error); }
    const io = storEndpointsIo(parsed.project);
    const lines = await writeRefusalFile(io, parsed.project, parsed.module, await refusalFacts(io, parsed.module), payload);
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([...(problem ? [problem] : []), ...lines].join('\n'), 3000), 'input')];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}
