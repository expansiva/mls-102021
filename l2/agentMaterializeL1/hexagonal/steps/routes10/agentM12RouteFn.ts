/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12RouteFn.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_ROUTE_FN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { m12PromptReady, m12ToolPayload, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { scheduleRouteJoinAgain } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12RouteJoin.js';
import { ANSWER_SCHEMA, ANSWER_TOOL } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/package.js';
import { acceptRoute, askRoute, countRouteCall, failRoute, gateCall, humanFor, loadRoutes, promptAlias, promptFor } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_ROUTE_FN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/routes10',
    agentDescription: 'Write the body of one route. Never fails the fan-out and never adds a step.',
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
    await loadStepPrompt('routes10');
    const io = storEndpointsIo(parsed.project);
    if (!(await loadRoutes(io, parsed.module)).has(name)) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `${name} is not a route of this module`)];
    const asked = await askRoute(io, parsed.module, name);
    if (asked !== 'ask') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${asked === 'waiting' ? waitingReason([name]) : asked}`)];
    const gate = await gateCall(io, parsed.module, context.task?.PK || '');
    if (gate !== 'call') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${gate}`)];
    await countRouteCall(io, parsed.module, name, context.task?.PK || '');
    const human = await humanFor(io, parsed.module, name);
    return [m12PromptReady(context, parentStep, { ...step, prompt: name }, hookSequential, {
      system: promptFor(await promptAlias(io, parsed.module, name)),
      human,
      toolName: ANSWER_TOOL,
      toolDescription: 'Return the body of the route and a note when the candidates are not enough.',
      parameters: ANSWER_SCHEMA as unknown as Record<string, unknown>,
    })];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}

async function afterPromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const name = (step.prompt || '').trim();
  if (parsed.kind === 'refusal' || !name) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', 'No route on the answer.')];
  try {
    const rawTrace = (step.interaction as { trace?: unknown } | null)?.trace;
    const trace = Array.isArray(rawTrace) ? rawTrace.filter((item): item is string => typeof item === 'string') : [];
    let payload: unknown = null;
    let unusable = '';
    try { payload = m12ToolPayload(step, ANSWER_TOOL); } catch (error) { unusable = errorText(error); }
    const result = await acceptRoute(storEndpointsIo(parsed.project), parsed.project, parsed.module, name, unusable ? { unusable } : payload, trace);
    const text = result.problems.length ? result.problems.join('\n') : 'accepted';
    const again = await scheduleRouteJoinAgain(context, parentStep, parsed.project, parsed.module);
    const closed = updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${name} ${result.outcome}: ${text}`), 'input');
    return again ? [again, closed] : [closed];
  } catch (error) {
    const message = errorText(error);
    await failRoute(storEndpointsIo(parsed.project), parsed.module, name, message);
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(message))];
  }
}
