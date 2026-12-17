/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/agentM12SeedJoin.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_SEED_FN_AGENT_NAME, M12_SEED_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { readOptional, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { planWave, wantsAgain, waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { MAX_PARALLEL, MAX_WAVES, SEED_ATTEMPTS, fanoutStep, joinStep, repairList, roundRoom, seedWork, unitCounts } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { infoOfModuleRef, storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_SEED_JOIN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/seeds11',
    agentDescription: 'Join the accepted seed rows and open the next wave for a refused table or a table whose foreign keys are now ready',
    visibility: 'private',
    beforePromptStep,
  };
}

const waveNumber = (planId: string): number => { const match = /-(\d+)(?:-again)?$/u.exec(planId); return match ? Number(match[1]) : 1; };
const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/seeds/_run.json`;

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

/** One new join, and only from the child that reads the last answer still in flight. */
export async function scheduleSeedJoinAgain(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, project: number, moduleName: string): Promise<mls.msg.AgentIntent | null> {
  const state = await readRun(project, moduleName);
  if (!state || typeof state.joinWaited !== 'number') return null;
  const wave = waveNumber(parentStep.planning?.planId || '');
  const io = storEndpointsIo(project);
  const units = (await Promise.all((await seedWork(io, moduleName)).map(item => unitCounts(io, moduleName, item.tableId)))).filter((item): item is NonNullable<typeof item> => item !== null);
  if (!wantsAgain({ joinWaited: state.joinWaited }, wave, units)) return null;
  const rest = { ...state };
  delete rest.joinWaited;
  await writeRun(project, moduleName, rest);
  const prompt = parentStep.prompt || '';
  return addM12Step(context, parentStep.stepId, joinStep(M12_SEED_JOIN_AGENT_NAME, `seeds11-join-${moduleName}-${wave}-again`, '', prompt));
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    await loadStepPrompt('seeds11');
    const io = storEndpointsIo(parsed.project);
    const work = await seedWork(io, parsed.module);
    const first = (await Promise.all(work.filter(item => item.pending).map(item => unitCounts(io, parsed.module, item.tableId)))).filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts);
    if (first.length) {
      await markJoinWaited(parsed.project, parsed.module, waveNumber(step.planning?.planId || ''));
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(waitingReason(first.map(item => item.name)), 3000))];
    }
    const listed = await repairList(io, parsed.module);
    const ask = [...new Set([...listed.repair, ...listed.ready])];
    if (!ask.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(listed.report, 3000))];
    const current = waveNumber(step.planning?.planId || '');
    const counts = (await Promise.all(ask.map(name => unitCounts(io, parsed.module, name)))).filter((item): item is NonNullable<typeof item> => item !== null);
    const next = planWave(counts.map(item => listed.ready.includes(item.name) && item.status === 'pending' ? { ...item, status: 'repair' } : item), { wave: current, room: await roundRoom(io, parsed.module), maxWaves: MAX_WAVES, attemptCap: SEED_ATTEMPTS });
    if (next.kind === 'wait') {
      await markJoinWaited(parsed.project, parsed.module, current);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${listed.report}\n${waitingReason(next.waiting)}`, 3000))];
    }
    if (next.kind === 'ceiling') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${listed.report}\nWave ceiling ${MAX_WAVES}: stopped. Still open: ${next.open.join(', ')}.`, 3000))];
    if (next.kind === 'settled') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(listed.report, 3000))];
    const wave = current + 1;
    const prompt = runArgsJson(parsed);
    const fanId = `seeds11-fns-${parsed.module}-${wave}`;
    const fan = addM12Step(context, parentStep.stepId, fanoutStep(M12_SEED_FN_AGENT_NAME, fanId, prompt, next.run.length));
    const join = addM12Step(context, parentStep.stepId, joinStep(M12_SEED_JOIN_AGENT_NAME, `seeds11-join-${parsed.module}-${wave}`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: next.run, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${listed.report}\nRepair: ${next.run.join(', ')}`, 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
