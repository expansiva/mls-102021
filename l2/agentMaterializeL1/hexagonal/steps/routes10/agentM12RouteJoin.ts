/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12RouteJoin.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_ROUTE_FN_AGENT_NAME, M12_ROUTE_JOIN_AGENT_NAME, clip, errorText, parseM12StepInvocation, runArgsJson } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { readOptional, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { planWave, wantsAgain, waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { COMPILE_STOP, MAX_PARALLEL, MAX_WAVES, declareOpenRoutes, fanoutStep, joinStep, repairList, roundRoom, routeWork, unitCounts } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';
import { loadStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { infoOfModuleRef, storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_ROUTE_JOIN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/routes10',
    agentDescription: 'Join the routes into their page files and open a repair wave for the ones the conference or the compiler sent back',
    visibility: 'private',
    beforePromptStep,
  };
}

const waveNumber = (planId: string): number => { const match = /-(\d+)(?:-again)?$/u.exec(planId); return match ? Number(match[1]) : 1; };
const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/routes/_run.json`;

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
export async function scheduleRouteJoinAgain(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, project: number, moduleName: string): Promise<mls.msg.AgentIntent | null> {
  const state = await readRun(project, moduleName);
  if (!state || typeof state.joinWaited !== 'number') return null;
  const wave = waveNumber(parentStep.planning?.planId || '');
  const io = storEndpointsIo(project);
  const units = (await Promise.all((await routeWork(io, moduleName, { taskId: context.task?.PK || '' })).map(item => unitCounts(io, moduleName, item.name)))).filter((item): item is NonNullable<typeof item> => item !== null);
  if (!wantsAgain({ joinWaited: state.joinWaited }, wave, units)) return null;
  const rest = { ...state };
  delete rest.joinWaited;
  await writeRun(project, moduleName, rest);
  const prompt = parentStep.prompt || '';
  return addM12Step(context, parentStep.stepId, joinStep(M12_ROUTE_JOIN_AGENT_NAME, `routes10-join-${moduleName}-${wave}-again`, '', prompt));
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
  try {
    await loadStepPrompt('routes10');
    const io = storEndpointsIo(parsed.project);
    const work = await routeWork(io, parsed.module, { taskId: context.task?.PK || '' });
    const first = (await Promise.all(work.filter(item => item.pending).map(item => unitCounts(io, parsed.module, item.name)))).filter((item): item is NonNullable<typeof item> => item !== null && item.calls > item.attempts);
    if (first.length) {
      await markJoinWaited(parsed.project, parsed.module, waveNumber(step.planning?.planId || ''));
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(waitingReason(first.map(item => item.name)), 3000))];
    }
    const { repair, report } = await repairList(io, parsed.module);
    // Nothing left to ask, the wave cap, or no calls left (`roundRoom` 0 is `ceiling`): declare the open routes.
    if (!repair.length) {
      await declareOpenRoutes(io, parsed.project, parsed.module);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(report, 3000))];
    }
    const current = waveNumber(step.planning?.planId || '');
    const counts = (await Promise.all(repair.map(name => unitCounts(io, parsed.module, name)))).filter((item): item is NonNullable<typeof item> => item !== null);
    const next = planWave(counts, { wave: current, room: await roundRoom(io, parsed.module), maxWaves: MAX_WAVES, attemptCap: COMPILE_STOP });
    if (next.kind === 'wait') {
      await markJoinWaited(parsed.project, parsed.module, current);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${report}\n${waitingReason(next.waiting)}`, 3000))];
    }
    if (next.kind === 'ceiling') {
      await declareOpenRoutes(io, parsed.project, parsed.module);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${report}\nWave ceiling ${MAX_WAVES}: stopped. Still open: ${next.open.join(', ')}.`, 3000))];
    }
    if (next.kind === 'settled') {
      await declareOpenRoutes(io, parsed.project, parsed.module);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(report, 3000))];
    }
    const wave = current + 1;
    const prompt = runArgsJson(parsed);
    const fanId = `routes10-fns-${parsed.module}-${wave}`;
    const fan = addM12Step(context, parentStep.stepId, fanoutStep(M12_ROUTE_FN_AGENT_NAME, fanId, prompt, next.run.length));
    const join = addM12Step(context, parentStep.stepId, joinStep(M12_ROUTE_JOIN_AGENT_NAME, `routes10-join-${parsed.module}-${wave}`, fanId, prompt));
    return [
      { ...fan, executionMode: { type: 'parallel', args: next.run, maxParallel: MAX_PARALLEL } },
      join,
      updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${report}\nRepair: ${next.run.join(', ')}`, 3000)),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
