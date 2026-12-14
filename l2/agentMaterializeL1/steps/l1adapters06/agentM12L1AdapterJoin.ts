/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/l1adapters06/agentM12L1AdapterJoin.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_L1ADAPTER_FN_AGENT_NAME, M12_L1ADAPTER_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { layerUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { MAX_PARALLEL, MAX_WAVES, fanoutStep, joinStep, planJoin } from '/_102021_/l2/agentMaterializeL1/steps/l1adapters06/loop.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_L1ADAPTER_JOIN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/steps/l1adapters06',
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
    const plan = await planJoin(parsed.project, parsed.module, layerUnits(selected, 'l1adapters'));
    if (!plan.repair.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(plan.report, 3000))];
    const current = waveNumber(step.planning?.planId || '');
    if (current >= MAX_WAVES) {
      const reason = `Wave ceiling ${MAX_WAVES}: stopped. Still open: ${plan.repair.join(', ')}. A later wave would repeat the same id.`;
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${plan.report}\n${reason}`, 3000))];
    }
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
