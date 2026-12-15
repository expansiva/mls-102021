/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1AdapterJoin.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_L1ADAPTER_FN_AGENT_NAME, M12_L1ADAPTER_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { layerUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { planWave, waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { MAX_PARALLEL, MAX_WAVES, fanoutStep, functionCounts, functionWork, joinStep, planJoin, roundRoom } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_L1ADAPTER_JOIN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/l1adapters06',
    agentDescription: 'Join accepted adapter methods after the parallel calls',
    visibility: 'private',
    beforePromptStep,
  };
}

function waveNumber(planId: string): number {
  const match = /-(\d+)$/u.exec(planId);
  return match ? Number(match[1]) : 1;
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    const { selected } = await loadRun(parsed);
    const units = layerUnits(selected, 'l1adapters');
    // A function still waiting for its first answer (prompt sent, answer not read) keeps the round open: the join does not compile without it.
    const work = await functionWork(parsed.project, parsed.module, units, parsed.onlyFunction);
    const first = (await Promise.all(work.filter(item => item.pending).map(item => functionCounts(parsed.project, parsed.module, units, item.arg)))).filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts);
    if (first.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(waitingReason(first.map(item => item.name)), 3000))];
    const plan = await planJoin(parsed.project, parsed.module, units);
    if (!plan.repair.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(plan.report, 3000))];
    const current = waveNumber(step.planning?.planId || '');
    // The host may run this join before it reads the answers of the wave: a function with a prompt in flight is not asked again, and the round stays open.
    const counts = (await Promise.all(plan.repair.map(arg => functionCounts(parsed.project, parsed.module, units, arg)))).filter((item): item is NonNullable<typeof item> => item !== null);
    const next = planWave(counts.map(item => ({ ...item, status: 'repair' })), { wave: current, room: await roundRoom(parsed.project, parsed.module), maxWaves: MAX_WAVES });
    if (next.kind === 'wait') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${plan.report}\n${waitingReason(next.waiting)}`, 3000))];
    if (next.kind === 'ceiling') {
      const reason = `Wave ceiling ${MAX_WAVES}: stopped. Still open: ${next.open.join(', ')}. A later wave would repeat the same id.`;
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${plan.report}\n${reason}`, 3000))];
    }
    if (next.kind === 'settled') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(plan.report, 3000))];
    // The functions the round has no calls left for stay out of the wave (the child would refuse them at the gate anyway).
    plan.repair = plan.repair.filter(arg => next.run.includes(arg) || !counts.some(item => item.name === arg));
    const wave = current + 1;
    const prompt = runArgsJson(parsed);
    const fanId = `l1adapters06-fns-${parsed.module}-${wave}`;
    const host = parentStep.stepId;
    const fan = addM12Step(context, host, fanoutStep(M12_L1ADAPTER_FN_AGENT_NAME, fanId, prompt, plan.repair.length));
    const join = addM12Step(context, host, joinStep(M12_L1ADAPTER_JOIN_AGENT_NAME, `l1adapters06-join-${parsed.module}-${wave}`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: plan.repair, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${plan.report}\nRepair: ${plan.repair.join(', ')}`, 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
