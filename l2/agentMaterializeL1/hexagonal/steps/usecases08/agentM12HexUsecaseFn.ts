/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecaseFn.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_HEX_USECASE_FN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { m12PromptReady, m12ToolPayload, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { scheduleUsecaseJoinAgain } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecaseJoin.js';
import { ANSWER_SCHEMA, ANSWER_TOOL, acceptUsecase, askUsecase, countUsecaseCall, gateCall, humanFor, loadUsecaseDefs, promptAlias, promptFor } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_HEX_USECASE_FN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/usecases08',
    agentDescription: 'Write the body of one use case. Never fails the fan-out and never adds a step.',
    visibility: 'private',
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const name = (args || step.prompt || '').trim();
  if (parsed.kind === 'refusal' || !name) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(parsed.kind === 'refusal' ? parsed.diagnostic : `Skipped ${args || ''}`))];
  try {
    await loadStepPrompt('usecases08');
    const io = storEndpointsIo(parsed.project);
    if (!(await loadUsecaseDefs(io, parsed.module)).defs.has(name)) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `${name} is not a use case def of this module`)];
    // A def whose prompt is in flight (sent, answer not read) is not asked again, and one that used its calls is not asked at all.
    const asked = await askUsecase(io, parsed.module, name);
    if (asked !== 'ask') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${asked === 'waiting' ? waitingReason([name]) : asked}`)];
    const gate = await gateCall(io, parsed.module, context.task?.PK || '');
    if (gate !== 'call') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${gate}`)];
    await countUsecaseCall(io, parsed.module, name, context.task?.PK || '');
    const human = await humanFor(io, parsed.project, parsed.module, name);
    return [m12PromptReady(context, parentStep, { ...step, prompt: name }, hookSequential, {
      system: promptFor(await promptAlias(io, parsed.module, name)),
      human,
      toolName: ANSWER_TOOL,
      toolDescription: 'Return the body of the use case, its helpers and the fields of the output the def does not explain.',
      parameters: ANSWER_SCHEMA as unknown as Record<string, unknown>,
    })];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}

async function afterPromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const name = (step.prompt || '').trim();
  if (parsed.kind === 'refusal' || !name) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', 'No use case on the answer.')];
  try {
    const rawTrace = (step.interaction as { trace?: unknown } | null)?.trace;
    const trace = Array.isArray(rawTrace) ? rawTrace.filter((item): item is string => typeof item === 'string') : [];
    let payload: unknown = null;
    let unusable = '';
    try { payload = m12ToolPayload(step, ANSWER_TOOL); } catch (error) { unusable = errorText(error); }
    const result = await acceptUsecase(storEndpointsIo(parsed.project), parsed.project, parsed.module, name, unusable ? { unusable } : payload, trace);
    const text = result.problems.length ? result.problems.join('\n') : 'accepted';
    const again = await scheduleUsecaseJoinAgain(context, parentStep, parsed.project, parsed.module);
    const closed = updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${name} ${result.outcome} (${result.attempts}): ${text}`), 'input');
    return again ? [again, closed] : [closed];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}
