/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/agentM12Seeds.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_SEED_FN_AGENT_NAME, M12_SEED_JOIN_AGENT_NAME, M12_SEEDS_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { DEFAULT_MAX_COST, MAX_PARALLEL, SEED_ATTEMPTS, fanoutStep, joinStep, openRun, releaseLostCall, repairList, resetSeedRound, seedWork, unitCounts, writeMdmSeed } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_SEEDS_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/seeds11',
    agentDescription: 'Materialize the seed rows of the hexagonal path, one model call per table',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    await loadStepPrompt('seeds11');
    const io = storEndpointsIo(parsed.project);
    const mdmReport = await writeMdmSeed(io, parsed.project, parsed.module);
    const work = await seedWork(io, parsed.module);
    let pending = work.filter(item => item.pending).map(item => item.tableId);
    const lines = [`seed calls: ${pending.length}`, ...work.map(item => `${item.tableId} ${item.reason}`), `call ceiling: ${parsed.calls ?? pending.length * SEED_ATTEMPTS}`, `build ${M12_BUILD}`];
    if (mdmReport) lines.push(mdmReport);
    if (!pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([...(await repairList(io, parsed.module)).report.split('\n'), ...lines].join('\n'), 3000))];
    const taskId = context.task?.PK || '';
    for (const name of pending) await releaseLostCall(io, parsed.module, name, taskId);
    const counts = await Promise.all(pending.map(name => unitCounts(io, parsed.module, name)));
    const flying = counts.filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts).map(item => item.name);
    pending = pending.filter(name => !flying.includes(name));
    if (flying.length && !pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([waitingReason(flying), ...lines].join('\n'), 3000))];
    if (parsed.calls !== undefined && pending.length > parsed.calls) {
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([`call cap reached: ${pending[0]} needed a model call (cap ${parsed.calls}, round needs ${pending.length})`, ...lines].join('\n'), 3000))];
    }
    for (const name of pending) await resetSeedRound(io, parsed.module, name, parsed.force === true, taskId);
    await openRun(io, parsed.module, context.task?.PK || '', parsed.calls ?? pending.length * SEED_ATTEMPTS, parsed.maxCost ?? DEFAULT_MAX_COST);
    const prompt = runArgsJson(parsed);
    const fanId = `seeds11-fns-${parsed.module}-1`;
    const fan = addM12Step(context, step.stepId, fanoutStep(M12_SEED_FN_AGENT_NAME, fanId, prompt, pending.length));
    const join = addM12Step(context, step.stepId, joinStep(M12_SEED_JOIN_AGENT_NAME, `seeds11-join-${parsed.module}-1`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'in_progress', clip(lines.join('\n'), 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
