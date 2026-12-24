/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12Routes.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_ROUTE_FN_AGENT_NAME, M12_ROUTE_JOIN_AGENT_NAME, M12_ROUTES_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { ATTEMPTS_PER_UNIT, waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { DEFAULT_MAX_COST, MAX_PARALLEL, fanoutStep, joinStep, openRun, loadRoutes, prepareDeclarations, refreshPages, releaseLostCall, repairList, resetRouteRound, routeWork, unitCounts, type NamedUnits } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_ROUTES_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/routes10',
    agentDescription: 'Materialize the routes of the hexagonal path, one model call each, joined into the page file',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    await loadStepPrompt('routes10');
    const io = storEndpointsIo(parsed.project);
    const taskId = context.task?.PK || '';
    const pick: NamedUnits = { taskId, ...(parsed.onlyUnits?.length ? { onlyUnits: parsed.onlyUnits, reopenNamed: true, dry: parsed.dry === true } : {}) };
    // d1_548 s3: `refresh` joins the pages from the stored bodies and calls no model. A route named in `only` is asked, as below.
    const routes = parsed.refresh ? await loadRoutes(io, parsed.module) : null;
    if (routes && !(parsed.onlyUnits ?? []).some(name => routes.has(name))) {
      const pages = await refreshPages(io, parsed.project, parsed.module, parsed.dry === true);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(['route calls: 0', ...pages, `build ${M12_BUILD}`, (await repairList(io, parsed.module)).report].join('\n'), 3000))];
    }
    const work = await routeWork(io, parsed.module, pick);
    let pending = work.filter(item => item.pending).map(item => item.name);
    const lines = [`route calls: ${pending.length}`, ...work.map(item => `${item.name} ${item.reason}`), `call ceiling: ${parsed.calls ?? pending.length * ATTEMPTS_PER_UNIT}`, `build ${M12_BUILD}`];
    if (!pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([...lines, (await repairList(io, parsed.module)).report].join('\n'), 3000))];
    for (const name of pending) await releaseLostCall(io, parsed.module, name, taskId);
    const counts = await Promise.all(pending.map(name => unitCounts(io, parsed.module, name)));
    const flying = counts.filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts).map(item => item.name);
    pending = pending.filter(name => !flying.includes(name));
    if (flying.length && !pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([waitingReason(flying), ...lines].join('\n'), 3000))];
    if (parsed.calls !== undefined && pending.length > parsed.calls) {
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([`call cap reached: ${pending[0]} needed a model call (cap ${parsed.calls}, round needs ${pending.length})`, ...lines].join('\n'), 3000))];
    }
    await prepareDeclarations(io, parsed.project, parsed.module, taskId);
    const after = await routeWork(io, parsed.module, pick);
    const blocked = new Set(after.filter(item => !item.pending).map(item => item.name));
    pending = pending.filter(name => !blocked.has(name));
    if (!pending.length) {
      // d1_495 s6 D4: the declarations step found a use case with no .ts; those routes are notGenerated and the rest of the step reports them.
      const reasons = after.map(item => `${item.name} ${item.reason}`);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([`route calls: 0`, ...reasons, `build ${M12_BUILD}`, (await repairList(io, parsed.module)).report].join('\n'), 3000))];
    }
    const rewritten = new Set(work.filter(item => item.rewrite).map(item => item.name));
    for (const name of pending) await resetRouteRound(io, parsed.module, name, parsed.force === true || (parsed.onlyUnits ?? []).includes(name) || rewritten.has(name), taskId);
    await openRun(io, parsed.module, context.task?.PK || '', parsed.calls ?? pending.length * ATTEMPTS_PER_UNIT, parsed.maxCost ?? DEFAULT_MAX_COST);
    const prompt = runArgsJson(parsed);
    const fanId = `routes10-fns-${parsed.module}-1`;
    const fan = addM12Step(context, step.stepId, fanoutStep(M12_ROUTE_FN_AGENT_NAME, fanId, prompt, pending.length));
    const join = addM12Step(context, step.stepId, joinStep(M12_ROUTE_JOIN_AGENT_NAME, `routes10-join-${parsed.module}-1`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'in_progress', clip(lines.join('\n'), 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
