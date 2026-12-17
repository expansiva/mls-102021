/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1Adapters.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_L1ADAPTER_FN_AGENT_NAME, M12_L1ADAPTER_JOIN_AGENT_NAME, M12_L1ADAPTERS_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { layerUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { MAX_PARALLEL, adapterTestDryLines, emitTables, fanoutStep, freeLostFunction, functionCounts, functionWork, joinStep, openAdapterRun, planJoin, refreshOnlyRefusal, resetFunctionRound } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_L1ADAPTERS_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/l1adapters06',
    agentDescription: 'Materialize l1 tables by code and one adapter method per model call',
    visibility: 'private',
    beforePromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    await loadStepPrompt('l1adapters06');
    const { selected } = await loadRun(parsed);
    const units = layerUnits(selected, 'l1adapters');
    const mode = { refresh: parsed.refresh === true, dry: parsed.dry === true, ...(parsed.onlyAdapters?.length ? { onlyAdapters: parsed.onlyAdapters } : {}) };
    // d1_479 s8c: refresh without named adapters rewrites tests by code. `lost` and the model stay out of that mode.
    const testsOnly = mode.refresh && !parsed.onlyAdapters?.length;
    if (mode.refresh) {
      const refusal = refreshOnlyRefusal(units, parsed.onlyAdapters, Boolean(parsed.onlyUnits?.length));
      if (refusal) return [updateM12Status(context, parentStep, step, hookSequential, 'failed', refusal)];
    }
    const tables = mode.dry ? [] : await emitTables(parsed.project, parsed.module, units);
    // `"lost"`: the answer of that function's prompt will never be read. Explicit, never automatic; `force` does not free a call in flight.
    if (parsed.lost && !testsOnly) {
      const refused = await freeLostFunction(parsed.project, parsed.module, units, parsed.lost);
      if (refused) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', refused)];
    }
    const work = await functionWork(parsed.project, parsed.module, units, parsed.onlyFunction, mode);
    let pending = work.filter(item => item.pending).map(item => item.arg);
    if (mode.dry) {
      const redo = work.filter(item => item.reason.startsWith('would redo')).map(item => item.arg);
      const tests = await adapterTestDryLines(parsed.project, parsed.module, units, redo, testsOnly);
      const dryLines = [
        `adapter calls: ${redo.length}`,
        `adapter calls max: ${redo.length * 2}`,
        ...tables,
        ...work.map(item => `${item.arg} ${item.reason}`),
        ...tests,
        `build ${M12_BUILD}`,
      ];
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(dryLines.join('\n'), 3000))];
    }
    const attention = work.filter(item => item.reason.startsWith('kept: file exists (def changed'));
    const lines = [
      ...(attention.length ? [`ATTENTION: ${attention.map(item => `${item.arg} ${item.reason}`).join('; ')}`] : []),
      `adapter calls: ${pending.length}`,
      ...tables,
      ...work.map(item => `${item.arg} ${item.reason}`),
      `build ${M12_BUILD}`,
    ];
    if (!pending.length) {
      // d1_473 s4: every function has an accepted answer, but an adapter `.ts` can still be missing (it was removed, or the last
      // compile refused it). The join runs now, with no model call; a function the compiler sends back becomes a call.
      const plan = await planJoin(parsed.project, parsed.module, units, mode);
      if (!plan.repair.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([...lines, plan.report].join('\n'), 3000))];
      pending = plan.repair;
    }
    // A function with a prompt in flight (an earlier run of this round) is not reset and not asked again: it waits for its answer.
    const flying = (await Promise.all(pending.map(arg => functionCounts(parsed.project, parsed.module, units, arg)))).filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts).map(item => item.name);
    pending = pending.filter(arg => !flying.includes(arg));
    if (flying.length && !pending.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([waitingReason(flying), ...lines].join('\n'), 3000))];
    // `"calls": n` is the cap of the round: a round that needs more calls than the cap stops here with the reason, before any prompt (d1_475).
    if (parsed.calls !== undefined && pending.length > parsed.calls) {
      const reason = `call cap reached: ${pending[0]} needed a model call (cap ${parsed.calls}, round needs ${pending.length})`;
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip([reason, ...lines].join('\n'), 3000))];
    }
    // After the cap: a round that stops at the cap writes nothing. The calls of a function are the round's: an accepted function asked again starts from zero; one that failed twice with the same input is opened only by `only` or `force`.
    for (const arg of pending) await resetFunctionRound(parsed.project, parsed.module, units, arg, parsed.force || parsed.onlyFunction === arg);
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
