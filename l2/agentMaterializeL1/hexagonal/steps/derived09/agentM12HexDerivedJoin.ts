/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerivedJoin.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_HEX_DERIVED_FN_AGENT_NAME, M12_HEX_DERIVED_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { planWave, waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { MAX_PARALLEL, MAX_WAVES, derivedWork, fanoutStep, joinStep, repairList, roundRoom, unitCounts } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_HEX_DERIVED_JOIN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/derived09',
    agentDescription: 'Join the derived fills after the parallel calls and open a repair wave for the ones the conference or the compiler sent back',
    visibility: 'private',
    beforePromptStep,
  };
}

const waveNumber = (planId: string): number => { const match = /-(\d+)$/u.exec(planId); return match ? Number(match[1]) : 1; };

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    const io = storEndpointsIo(parsed.project);
    const work = await derivedWork(io, parsed.module, parsed.force === true, parsed.onlyFunction);
    const first = (await Promise.all(work.filter(item => item.pending).map(item => unitCounts(io, parsed.module, item.name)))).filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts);
    if (first.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(waitingReason(first.map(item => item.name)), 3000))];
    const { repair, report } = await repairList(io, parsed.module);
    if (!repair.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(report, 3000))];
    const current = waveNumber(step.planning?.planId || '');
    const counts = (await Promise.all(repair.map(name => unitCounts(io, parsed.module, name)))).filter((item): item is NonNullable<typeof item> => item !== null);
    const next = planWave(counts, { wave: current, room: await roundRoom(io, parsed.module), maxWaves: MAX_WAVES });
    if (next.kind === 'wait') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${report}\n${waitingReason(next.waiting)}`, 3000))];
    if (next.kind === 'ceiling') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${report}\nWave ceiling ${MAX_WAVES}: stopped. Still open: ${next.open.join(', ')}.`, 3000))];
    if (next.kind === 'settled') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(report, 3000))];
    const wave = current + 1;
    const prompt = runArgsJson(parsed);
    const fanId = `derived09-fns-${parsed.module}-${wave}`;
    const fan = addM12Step(context, parentStep.stepId, fanoutStep(M12_HEX_DERIVED_FN_AGENT_NAME, fanId, prompt, next.run.length));
    const join = addM12Step(context, parentStep.stepId, joinStep(M12_HEX_DERIVED_JOIN_AGENT_NAME, `derived09-join-${parsed.module}-${wave}`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: next.run, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${report}\nRepair: ${next.run.join(', ')}`, 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
