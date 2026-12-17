/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1AdapterFn.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_L1ADAPTER_FN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { m12PromptReady, m12ToolPayload, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { layerUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { scheduleAdapterJoinAgain } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1AdapterJoin.js';
import { ANSWER_SCHEMA, ANSWER_TOOL, acceptAnswer, askFunction, countFunctionCall, gateCall, humanFor, isAdapterFunction, parseFunctionArg, promptAlias, promptFor, readAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_L1ADAPTER_FN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/l1adapters06',
    agentDescription: 'Write one adapter method. Never fails the fan-out and never adds a step.',
    visibility: 'private',
    beforePromptStep,
    afterPromptStep,
  };
}

function compact(args: string | undefined, step: mls.msg.AIAgentStep): string {
  const raw = args || step.prompt || '';
  return parseFunctionArg(raw) ? raw : '';
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const arg = compact(args, step);
  if (parsed.kind === 'refusal' || !arg) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(parsed.kind === 'refusal' ? parsed.diagnostic : `Skipped ${args || ''}`))];
  try {
    await loadStepPrompt('l1adapters06');
    const { selected } = await loadRun(parsed);
    const units = layerUnits(selected, 'l1adapters');
    if (!isAdapterFunction(units, arg)) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `${arg} is not a function of this adapter`)];
    // A function whose prompt is in flight (sent, answer not read) is not asked again, and one that used its calls is not asked at all (d1_475).
    const asked = await askFunction(parsed.project, parsed.module, units, arg);
    if (asked !== 'ask') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${arg}: ${asked === 'waiting' ? waitingReason([arg]) : asked}`)];
    const gate = await gateCall(parsed.project, parsed.module, context.task?.PK || '', step.stepId);
    if (gate !== 'call') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${arg}: ${gate}`)];
    await countFunctionCall(parsed.project, parsed.module, units, arg);
    const human = await humanFor(parsed.project, parsed.module, units, arg);
    const ready = m12PromptReady(context, parentStep, { ...step, prompt: arg }, hookSequential, {
      system: promptFor(await promptAlias(parsed.project, parsed.module, units, arg)),
      human,
      toolName: ANSWER_TOOL,
      toolDescription: 'Return the method body only.',
      parameters: ANSWER_SCHEMA,
    });
    return [ready];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}

async function afterPromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const arg = compact(step.prompt, step);
  if (parsed.kind === 'refusal' || !arg) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', 'No function on the answer.')];
  try {
    const { selected } = await loadRun(parsed);
    const rawTrace = (step.interaction as { trace?: unknown } | null)?.trace;
    const trace = Array.isArray(rawTrace) ? rawTrace.filter((item): item is string => typeof item === 'string') : [];
    let source = '';
    let unusable = '';
    try {
      source = readAnswer(m12ToolPayload(step, ANSWER_TOOL));
    } catch (error) {
      // The cost comes from the trace of the step, not from the accept path: an answer without a method is a paid failed attempt.
      unusable = `no usable method in the answer: ${errorText(error)}`;
    }
    const result = await acceptAnswer(parsed.project, parsed.module, layerUnits(selected, 'l1adapters'), arg, source, trace, unusable);
    const text = result.problems.length ? result.problems.join('\n') : 'accepted';
    const again = await scheduleAdapterJoinAgain(context, parentStep, parsed.project, parsed.module);
    const closed = updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${arg} ${result.outcome} (${result.attempts}): ${text}`), 'input');
    return again ? [again, closed] : [closed];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}
