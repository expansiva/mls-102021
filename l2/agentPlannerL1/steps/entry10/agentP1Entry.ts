/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/entry10/agentP1Entry.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { moduleFile, readJson, setModuleRoot, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import {
  P1_FLOW_STEP_IDS,
  buildP1PlannedSteps,
  executeP1Entry,
  moduleTokenOk,
  parseP1StepPrompt,
  p1BackendFile,
  type P1ExecuteResult,
} from '/_102021_/l2/agentPlannerL1/helpers/p1Core.js';
import {
  P1_STEP_HOOKS,
  drainWaitingSiblings,
  planIdOf,
  updateStatus,
} from '/_102021_/l2/agentPlannerL1/helpers/p1Dispatch.js';

export async function beforeP1EntryPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseP1StepPrompt(args || step.prompt || '');
  if (parsed.kind === 'refusal') {
    const moduleName = moduleNameFromPrompt(args || step.prompt || '');
    if (moduleName && moduleTokenOk(moduleName)) setModuleRoot(moduleName, null);
    return refuse(context, parentStep, step, hookSequential, parsed.refusal);
  }

  const source = parsed.kind === 'step'
    ? { kind: 'step' as const, moduleName: parsed.moduleName, thread: parsed.thread, file: parsed.file, candidate: parsed.candidate }
    : { kind: 'hand' as const, moduleName: parsed.moduleName, candidate: parsed.candidate };
  const result = await executeP1Entry(source, new Date());
  if ('refusal' in result) {
    // A new estimate message replans and replaces the old plan, so the stale check only answers when entry10 refuses.
    const stale = await refuseStaleL1Plan(source.moduleName);
    return refuse(context, parentStep, step, hookSequential, stale ?? result.refusal);
  }

  const mutationParent = findOpenParent(context, parentStep);
  const extras = missingPlannedSteps(context, result, parsed.candidate).map(item => addStep(context, mutationParent, item));
  return [
    ...extras,
    doneAnchor(context, mutationParent, result),
    updateStatus(
      context,
      mutationParent,
      step,
      hookSequential,
      'completed',
      `entry10 recorded thread ${result.pipeline.thread} round ${result.pipeline.round}`,
    ),
  ];
}

export async function afterP1EntryPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  return [updateStatus(context, parentStep, step, hookSequential, 'completed', 'entry10 already recorded.')];
}

const staleL1Plan = (moduleName: string): string => `the l1/${moduleName} changed after the plan; redo the pool`;

async function refuseStaleL1Plan(moduleName: string): Promise<string | null> {
  const backend = await readJson<Record<string, unknown>>(p1BackendFile(moduleName));
  if (!backend || backend.inventoryPresent !== true) return null;
  const missing = missingDoneUsecases(moduleName, backend);
  if (!missing.length) return null;
  return `${staleL1Plan(moduleName)}: ${missing.slice(0, 5).join(', ')}`;
}

function missingDoneUsecases(moduleName: string, backend: Record<string, unknown>): string[] {
  const project = moduleFile(moduleName).project;
  const missing: string[] = [];
  const usecases = Array.isArray(backend.usecases) ? backend.usecases : [];
  for (const raw of usecases) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    if (row.status !== 'done') continue;
    const existing = typeof row.existing === 'string' ? row.existing.trim() : '';
    if (!existing) continue;
    if (!l1FilePresent(project, existing)) missing.push(existing);
  }
  return missing;
}

function l1FilePresent(project: number, display: string): boolean {
  const info = parseL1Display(project, display);
  if (!info) return false;
  const file = (mls.stor.files as Record<string, { status?: string } | undefined>)[mls.stor.getKeyToFile(info)];
  return !!file && file.status !== 'deleted';
}

function parseL1Display(project: number, display: string): Ns5FileInfo | null {
  const match = /^l1\/(.+)\/([^/]+)(\.[A-Za-z0-9.]+)$/.exec(display);
  if (!match) return null;
  return {
    project,
    level: 1,
    folder: match[1],
    shortName: match[2],
    extension: match[3],
  };
}

function refuse(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  message: string,
): mls.msg.AgentIntent[] {
  return [
    ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
    updateStatus(context, parentStep, step, hookSequential, 'completed', message),
  ];
}

function missingPlannedSteps(
  context: mls.msg.ExecutionContext,
  result: Exclude<P1ExecuteResult, { refusal: string }>,
  candidate: string,
): mls.msg.AIAgentStep[] {
  const present = new Set(
    allSteps(context).map(item => planIdOf(item as mls.msg.AIAgentStep)).filter(Boolean),
  );
  return buildP1PlannedSteps(result.pipeline.moduleName, {
    thread: result.pipeline.thread,
    file: result.pipeline.messageFile,
    candidate,
  }).filter(item => {
    const id = item.planning?.planId || '';
    return id !== 'entry10' && !present.has(id);
  });
}

function doneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  result: Exclude<P1ExecuteResult, { refusal: string }>,
): mls.msg.AgentIntentAddStep {
  return addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Entry done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({
      moduleName: result.pipeline.moduleName,
      thread: result.pipeline.thread,
      round: result.pipeline.round,
      messageFile: result.pipeline.messageFile,
      sourceMessages: result.pipeline.sourceMessages,
      inventoryPresent: result.pipeline.inventory.present,
      completedStep: 'entry10',
      nextStep: P1_FLOW_STEP_IDS[1],
    }),
    planning: { planId: 'entry10-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep);
}

function addStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIPayload,
): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    step,
  };
}

function findOpenParent(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
): mls.msg.AIAgentStep {
  const current = allSteps(context).find(item => item.stepId === parentStep.stepId);
  if (isOpenAgent(current)) return current;
  const root = context.task?.iaCompressed?.nextSteps?.[0];
  return root?.type === 'agent' ? root : parentStep;
}

function isOpenAgent(step: mls.msg.AIPayload | undefined): step is mls.msg.AIAgentStep {
  return step?.type === 'agent' && step.status !== 'completed' && step.status !== 'failed';
}

function allSteps(context: mls.msg.ExecutionContext): mls.msg.AIPayload[] {
  const root = context.task?.iaCompressed?.nextSteps || [];
  const out: mls.msg.AIPayload[] = [];
  const walk = (steps: mls.msg.AIPayload[]) => {
    for (const step of steps) {
      out.push(step);
      if (step.nextSteps?.length) walk(step.nextSteps);
    }
  };
  walk(root);
  return out;
}

function moduleNameFromPrompt(prompt: string): string {
  try {
    const parsed = JSON.parse(String(prompt || '{}')) as { moduleName?: unknown };
    return typeof parsed.moduleName === 'string' ? parsed.moduleName.trim() : '';
  } catch {
    return '';
  }
}

P1_STEP_HOOKS.entry10 = {
  beforePromptStep: beforeP1EntryPromptStep,
  afterPromptStep: afterP1EntryPromptStep,
};
