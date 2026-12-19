/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecases.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_HEX_USECASES_AGENT_NAME, M12_HEX_USECASE_FN_AGENT_NAME, M12_HEX_USECASE_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { ATTEMPTS_PER_UNIT, waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { DEFAULT_MAX_COST, MAX_PARALLEL, fanoutStep, joinStep, moduleFacts, openRun, releaseLostCall, repairList, resetUsecaseRound, stubClosedStage, unitCounts, usecaseWork, type NamedUnits } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_HEX_USECASES_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/usecases08',
    agentDescription: 'Materialize the use cases of the hexagonal path, one model call each (the head of the file is the code\'s)',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    await loadStepPrompt('usecases08');
    const io = storEndpointsIo(parsed.project);
    const pick: NamedUnits | undefined = parsed.onlyUnits?.length ? { onlyUnits: parsed.onlyUnits, reopenNamed: true, dry: parsed.dry === true } : undefined;
    if (parsed.dry !== true && parsed.force !== true) await stubClosedStage(io, parsed.project, parsed.module);
    const work = await usecaseWork(io, parsed.module, parsed.force === true, parsed.onlyFunction, pick);
    let pending = work.filter(item => item.pending).map(item => item.name);
    const lines = [`use case calls: ${pending.length}`, ...work.map(item => `${item.name} ${item.reason}`), `call ceiling: ${parsed.calls ?? pending.length * ATTEMPTS_PER_UNIT}`];
    if (parsed.dry) {
      const facts = await moduleFacts(io, parsed.project, parsed.module);
      if (facts.missing.length) lines.push(`missing, listed only: ${facts.missing.join(', ')}`);
      lines.push(`build ${M12_BUILD}`);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(lines.join('\n'), 3000))];
    }
    lines.push(`build ${M12_BUILD}`);
    if (!pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([...lines, (await repairList(io, parsed.module)).report].join('\n'), 3000))];
    // A prompt still in flight for this task is not asked again. A call left by another task is asked (d1_508 s2).
    const taskId = context.task?.PK || '';
    for (const name of pending) await releaseLostCall(io, parsed.module, name, taskId);
    const counts = await Promise.all(pending.map(name => unitCounts(io, parsed.module, name)));
    const flying = counts.filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts).map(item => item.name);
    pending = pending.filter(name => !flying.includes(name));
    if (flying.length && !pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([waitingReason(flying), ...lines].join('\n'), 3000))];
    // `calls` is the cap of the round: a round that needs more calls stops here with the reason, before any prompt.
    if (parsed.calls !== undefined && pending.length > parsed.calls) {
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([`call cap reached: ${pending[0]} needed a model call (cap ${parsed.calls}, round needs ${pending.length})`, ...lines].join('\n'), 3000))];
    }
    for (const name of pending) await resetUsecaseRound(io, parsed.module, name, parsed.force === true || parsed.onlyFunction === name || (parsed.onlyUnits ?? []).includes(name), taskId);
    await openRun(io, parsed.module, context.task?.PK || '', parsed.calls ?? pending.length * ATTEMPTS_PER_UNIT, parsed.maxCost ?? DEFAULT_MAX_COST);
    const prompt = runArgsJson(parsed);
    const fanId = `usecases08-fns-${parsed.module}-1`;
    const fan = addM12Step(context, step.stepId, fanoutStep(M12_HEX_USECASE_FN_AGENT_NAME, fanId, prompt, pending.length));
    const join = addM12Step(context, step.stepId, joinStep(M12_HEX_USECASE_JOIN_AGENT_NAME, `usecases08-join-${parsed.module}-1`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'in_progress', clip(lines.join('\n'), 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
