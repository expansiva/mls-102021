/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/l1adapters06/agentM12L1Adapters.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_L1ADAPTER_FN_AGENT_NAME, M12_L1ADAPTER_JOIN_AGENT_NAME, M12_L1ADAPTERS_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { layerUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { MAX_PARALLEL, emitTables, fanoutStep, functionWork, joinStep, openAdapterRun } from '/_102021_/l2/agentMaterializeL1/steps/l1adapters06/loop.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_L1ADAPTERS_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/steps/l1adapters06',
    agentDescription: 'Materialize l1 tables by code and one adapter method per model call',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    const { selected } = await loadRun(parsed);
    const units = layerUnits(selected, 'l1adapters');
    const tables = await emitTables(parsed.project, parsed.module, units);
    const work = await functionWork(parsed.project, parsed.module, units, parsed.onlyFunction);
    const pending = work.filter(item => item.pending).map(item => item.arg);
    const lines = [`adapter calls: ${pending.length}`, ...tables, `build ${M12_BUILD}`];
    if (!pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(lines.join('\n'), 3000))];
    await openAdapterRun(parsed, context.task?.PK || '', work.length);
    const prompt = runArgsJson(parsed);
    const fanId = `l1adapters06-fns-${parsed.module}-1`;
    const fan = addM12Step(context, step.stepId, fanoutStep(M12_L1ADAPTER_FN_AGENT_NAME, fanId, prompt, pending.length));
    const join = addM12Step(context, step.stepId, joinStep(M12_L1ADAPTER_JOIN_AGENT_NAME, `l1adapters06-join-${parsed.module}-1`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'in_progress', clip(lines.join('\n'), 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
