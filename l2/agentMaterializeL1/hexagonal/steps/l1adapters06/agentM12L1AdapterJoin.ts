/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1AdapterJoin.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_L1ADAPTER_FN_AGENT_NAME, M12_L1ADAPTER_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { readOptional, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { layerUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { planWave, wantsAgain, waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { COMPILE_STOP, MAX_PARALLEL, MAX_WAVES, fanoutStep, functionCounts, functionWork, joinStep, planJoin, roundRoom, type AdapterRunMode } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { infoOfModuleRef } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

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
  const match = /-(\d+)(?:-again)?$/u.exec(planId);
  return match ? Number(match[1]) : 1;
}

const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/adapters/run.json`;

async function readRun(project: number, moduleName: string): Promise<Record<string, unknown> | null> {
  const text = await readOptional(infoOfModuleRef(project, runRef(moduleName)));
  if (!text) return null;
  try { return JSON.parse(text) as Record<string, unknown>; } catch { return null; }
}

async function writeRun(project: number, moduleName: string, state: Record<string, unknown>): Promise<void> {
  await writeText(infoOfModuleRef(project, runRef(moduleName)), `${JSON.stringify(state, null, 2)}\n`);
}

async function markJoinWaited(project: number, moduleName: string, wave: number): Promise<void> {
  const state = await readRun(project, moduleName);
  if (!state) return;
  await writeRun(project, moduleName, { ...state, joinWaited: wave });
}

/** One new join, and only from the child that reads the last answer still in flight. The adapter round record is `adapters/run.json`. */
export async function scheduleAdapterJoinAgain(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, project: number, moduleName: string): Promise<mls.msg.AgentIntent | null> {
  await loadStepPrompt('l1adapters06');
  const state = await readRun(project, moduleName);
  if (!state || typeof state.joinWaited !== 'number') return null;
  const wave = waveNumber(parentStep.planning?.planId || '');
  const parsed = parseM12StepInvocation(parentStep.prompt || '', project);
  if (parsed.kind === 'refusal') return null;
  const { selected } = await loadRun(parsed);
  const units = layerUnits(selected, 'l1adapters');
  const counts = (await Promise.all((await functionWork(project, moduleName, units, undefined, { refresh: parsed.refresh === true, ...(parsed.onlyAdapters?.length ? { onlyAdapters: parsed.onlyAdapters } : {}) })).map(item => functionCounts(project, moduleName, units, item.arg)))).filter((item): item is NonNullable<typeof item> => item !== null);
  if (!wantsAgain({ joinWaited: state.joinWaited }, wave, counts)) return null;
  const rest = { ...state };
  delete rest.joinWaited;
  await writeRun(project, moduleName, rest);
  const prompt = parentStep.prompt || '';
  return addM12Step(context, parentStep.stepId, joinStep(M12_L1ADAPTER_JOIN_AGENT_NAME, `l1adapters06-join-${moduleName}-${wave}-again`, '', prompt));
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    await loadStepPrompt('l1adapters06');
    const { selected } = await loadRun(parsed);
    const units = layerUnits(selected, 'l1adapters');
    // A function still waiting for its first answer (prompt sent, answer not read) keeps the round open: the join does not compile without it.
    const mode: AdapterRunMode = { refresh: parsed.refresh === true, dry: parsed.dry === true, ...(parsed.onlyAdapters?.length ? { onlyAdapters: parsed.onlyAdapters } : {}) };
    const work = await functionWork(parsed.project, parsed.module, units, parsed.onlyFunction, mode);
    const first = (await Promise.all(work.filter(item => item.pending).map(item => functionCounts(parsed.project, parsed.module, units, item.arg)))).filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts);
    if (first.length) {
      await markJoinWaited(parsed.project, parsed.module, waveNumber(step.planning?.planId || ''));
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(waitingReason(first.map(item => item.name)), 3000))];
    }
    const plan = await planJoin(parsed.project, parsed.module, units, mode);
    if (!plan.repair.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(plan.report, 3000))];
    const current = waveNumber(step.planning?.planId || '');
    // The host may run this join before it reads the answers of the wave: a function with a prompt in flight is not asked again, and the round stays open.
    const counts = (await Promise.all(plan.repair.map(arg => functionCounts(parsed.project, parsed.module, units, arg)))).filter((item): item is NonNullable<typeof item> => item !== null);
    const next = planWave(counts.map(item => ({ ...item, status: 'repair' })), { wave: current, room: await roundRoom(parsed.project, parsed.module), maxWaves: MAX_WAVES, attemptCap: COMPILE_STOP });
    if (next.kind === 'wait') {
      await markJoinWaited(parsed.project, parsed.module, current);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${plan.report}\n${waitingReason(next.waiting)}`, 3000))];
    }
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
