/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/agentM12SeedFn.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_SEED_FN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { m12PromptReady, m12ToolPayload, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { scheduleSeedJoinAgain } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/agentM12SeedJoin.js';
import { ANSWER_SCHEMA, ANSWER_TOOL, acceptSeed, askSeed, countSeedCall, gateCall, humanFor, promptAlias, promptFor, tablesReady } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_SEED_FN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/seeds11',
    agentDescription: 'Write the seed rows of one table. Never fails the fan-out and never adds a step.',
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
    await loadStepPrompt('seeds11');
    const io = storEndpointsIo(parsed.project);
    if (!(await tablesReady(io, parsed.module)).has(name)) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `${name} is not a table of this module`)];
    const asked = await askSeed(io, parsed.module, name);
    if (asked !== 'ask') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${asked === 'waiting' ? waitingReason([name]) : asked}`)];
    const gate = await gateCall(io, parsed.module, context.task?.PK || '');
    if (gate !== 'call') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${gate}`)];
    await countSeedCall(io, parsed.module, name);
    const human = await humanFor(io, parsed.module, name);
    return [m12PromptReady(context, parentStep, { ...step, prompt: name }, hookSequential, {
      system: promptFor(await promptAlias(io, parsed.module, name)),
      human,
      toolName: ANSWER_TOOL,
      toolDescription: 'Return the seed rows of this one table.',
      parameters: ANSWER_SCHEMA as unknown as Record<string, unknown>,
    })];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}

async function afterPromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const name = (step.prompt || '').trim();
  if (parsed.kind === 'refusal' || !name) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', 'No table on the answer.')];
  try {
    const rawTrace = (step.interaction as { trace?: unknown } | null)?.trace;
    const trace = Array.isArray(rawTrace) ? rawTrace.filter((item): item is string => typeof item === 'string') : [];
    let payload = '';
    try { payload = JSON.stringify(m12ToolPayload(step, ANSWER_TOOL)); } catch (error) { payload = JSON.stringify({ rows: errorText(error) }); }
    const result = await acceptSeed(storEndpointsIo(parsed.project), parsed.project, parsed.module, name, payload, trace);
    const text = result.problems.length ? result.problems.join('\n') : 'accepted';
    const again = await scheduleSeedJoinAgain(context, parentStep, parsed.project, parsed.module);
    const closed = updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${name}: ${text}`), 'input');
    return again ? [again, closed] : [closed];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}
