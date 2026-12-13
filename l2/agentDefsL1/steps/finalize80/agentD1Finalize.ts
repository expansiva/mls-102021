/// <mls fileReference="_102021_/l2/agentDefsL1/steps/finalize80/agentD1Finalize.ts" enhancement="_blank"/>

import { runSummaryLines } from '/_102021_/l2/agentDefsL1/helpers/d1RunSummary.js';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { finishRederive } from '/_102021_/l2/agentDefsL1/helpers/d1Rederive.js';
import { readD1Input } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import {
  displayPath,
  parseD1StepPrompt,
  pipelineFile,
  reportFile,
  taskModule,
  taskProject,
  MSG_PROJECT_MISMATCH,
  type D1PipelineState,
} from '/_102021_/l2/agentDefsL1/helpers/d1Core.js';
import {
  D1_STEP_HOOKS,
  stopStep,
  planIdOf,
  updateStatus,
} from '/_102021_/l2/agentDefsL1/helpers/d1Dispatch.js';
import { parsePipelineDocument, pipelineIssues } from '/_102021_/l2/agentDefsL1/helpers/d1Schema.js';
import { readText, writeJson } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { earlierHold, buildD1Finalize } from '/_102021_/l2/agentDefsL1/steps/finalize80/gate.js';
import type { D1CallAccount } from '/_102021_/l2/agentDefsL1/steps/usecases50/callLog.js';
import { loadFacadePlatformKeys } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import { assembleD1Finalize, writeD1Report } from '/_102021_/l2/agentDefsL1/steps/finalize80/io.js';
import { joinImproveTrace, publishDerivedImprove } from '/_102021_/l2/agentDefsL1/steps/finalize80/improvePublish.js';
import { parseFinalizeReport, type D1FinalizeReport } from '/_102021_/l2/agentDefsL1/steps/finalize80/contracts.js';
import type { PoolTraceLine } from '/_102035_/l2/solution/pool.js';
import { deleteTraced, dispatchConsumption, type DispatchConsumption } from '/_102021_/l2/agentDefsL1/steps/entry10/dispatch.js';

export async function beforeD1FinalizePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseD1StepPrompt(args || step.prompt || '');
  if (parsed.kind === 'refusal') return refuse(context, parentStep, step, hookSequential, parsed.refusal);
  const prompt = parsed.prompt;
  if (prompt.planId !== 'finalize80') {
    return refuse(context, parentStep, step, hookSequential, 'Step prompt planId must be finalize80.');
  }
  const memoryProject = taskProject(context);
  const memoryModule = taskModule(context);
  if (memoryProject === null || memoryProject !== prompt.project || memoryModule !== prompt.moduleName) {
    return refuse(context, parentStep, step, hookSequential, MSG_PROJECT_MISMATCH);
  }

  const checkpointFile = pipelineFile(prompt.project, prompt.moduleName);
  const raw = await readText(checkpointFile);
  const pipeline = raw ? parsePipelineDocument(raw) : null;
  if (!pipeline || pipeline.project !== prompt.project || pipeline.moduleName !== prompt.moduleName || pipeline.steps.entry10?.status !== 'approved') {
    return refuse(context, parentStep, step, hookSequential, 'Checkpoint is not intact. finalize80 wrote nothing.');
  }

  await loadFacadePlatformKeys();
  const assembled = await assembleD1Finalize(prompt.project, prompt.moduleName);
  if ('refusal' in assembled) return refuse(context, parentStep, step, hookSequential, assembled.refusal);
  const built = buildD1Finalize({ ...assembled.request, pipeline });
  // Optional pool transport (d1_38): the dispatches entry10 listed are traced in the report first.
  const traced = reportPool(await readText(reportFile(prompt.project, prompt.moduleName)));
  const completes = !earlierHold(pipeline) && built.defsStatus !== 'notRun' && built.outcome === 'complete';
  const consumption: DispatchConsumption = completes
    ? await dispatchConsumption(prompt.project, prompt.moduleName, entryDispatch(context), traced, new Date())
    : { lines: [], files: [] };
  const pool = [...traced, ...consumption.lines];
  let report: D1FinalizeReport = pool.length ? { ...built, pool } : built;
  await writeD1Report(prompt.project, prompt.moduleName, report);
  const published = await publishDerivedImprove(prompt.project, prompt.moduleName, assembled.request.snapshot, report, context.message.orderAt);
  if (published.trace) {
    report = published.report;
    await writeD1Report(prompt.project, prompt.moduleName, report);
  }
  const artifact = displayPath(reportFile(prompt.project, prompt.moduleName));

  if (earlierHold(pipeline) || report.defsStatus === 'notRun') {
    return stopStep(context, parentStep, step, hookSequential, joinImproveTrace(stoppedTrace(prompt.moduleName, report.blocking), published.trace));
  }

  if (report.outcome !== 'complete') {
    const held = withFinalizeHeld(pipeline, artifact, report.blocking, new Date().toISOString());
    if (JSON.stringify(held) !== JSON.stringify(pipeline)) {
      const issues = pipelineIssues(held);
      if (issues.length > 0) throw new Error(`Checkpoint schema refused: ${issues[0]}`);
      await writeJson(checkpointFile, held);
    }
    return stopStep(context, parentStep, step, hookSequential, joinImproveTrace(`finalize80 recorded the report for ${prompt.moduleName}. ${report.blocking}. The step is not approved.`, published.trace));
  }

  const approved = withFinalizeApproved(pipeline, artifact, new Date().toISOString());
  if (JSON.stringify(approved) !== JSON.stringify(pipeline)) await writeJson(checkpointFile, approved);
  await deleteTracedDispatch(prompt.project, prompt.moduleName, consumption);
  const mutationParent = findOpenParent(context, parentStep);
  // d1_228: a `/rederive` ends here: the targets of the defs that changed, and the marker is gone.
  const targets = await finishRederive(prompt.project, prompt.moduleName, (await readD1Input(prompt.project, prompt.moduleName))?.files.map(file => file.defPath) ?? []);
  const lines = runSummaryLines(allSteps(context).filter(item => item.type === 'result').map(item => String((item as mls.msg.AIResultStep).result || '')), ['domain30', 'persistence40', 'usecases50', 'controllers60', 'support70']);
  const summary = lines.length ? `\nrun summary:\n${lines.join('\n')}` : '';
  const rederived = targets ? `\nrederive: ${targets.length} def(s) changed.${targets.length ? `\n${targets.join('\n')}` : ''}` : '';
  const anchor = anchorPresent(context) ? [] : [doneAnchor(context, mutationParent, prompt.project, prompt.moduleName, artifact, report.calls, { runSummary: lines, targets: targets ?? [], rederiveChanged: targets ? targets.length : null })];
  return [
    ...anchor,
    updateStatus(context, mutationParent, step, hookSequential, 'completed', joinImproveTrace(`finalize80 recorded the report for ${prompt.moduleName} in project ${prompt.project}. Defs are complete. Future outputs stay pending. No model was called.${summary}${rederived}`, published.trace)),
  ];
}

export async function afterD1FinalizePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  return [updateStatus(context, parentStep, step, hookSequential, 'completed', 'finalize80 already recorded.')];
}

/** l1 dispatches this execution's entry10 listed (its `entry10-done` result). Empty when none. */
function entryDispatch(context: mls.msg.ExecutionContext): string[] {
  const anchor = allSteps(context).find(item => planIdOf(item as mls.msg.AIAgentStep) === 'entry10-done') as mls.msg.AIResultStep | undefined;
  try {
    const result = JSON.parse(String(anchor?.result || '{}')) as { dispatch?: unknown };
    return Array.isArray(result.dispatch) ? result.dispatch.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function reportPool(text: string | null): PoolTraceLine[] {
  const pool = parseFinalizeReport(text || '')?.pool;
  return Array.isArray(pool) ? pool : [];
}

/** Deletes each consumed dispatch only after its `processed` line is in the report on disk. */
async function deleteTracedDispatch(project: number, moduleName: string, consumption: DispatchConsumption): Promise<void> {
  if (!consumption.files.length) return;
  await deleteTraced(consumption.files, reportPool(await readText(reportFile(project, moduleName))));
}

function stoppedTrace(moduleName: string, blocking: string): string {
  const reason = blocking ? ` ${blocking}.` : '';
  return `finalize80 recorded the report for ${moduleName}. Later phases were not executed.${reason} No model was called.`;
}

function withFinalizeHeld(pipeline: D1PipelineState, artifact: string, reason: string, now: string): D1PipelineState {
  const current = pipeline.steps.finalize80;
  const paths = current?.artifactPaths || [];
  if (
    pipeline.status === 'awaitingStep'
    && pipeline.awaitingStep === 'finalize80'
    && current?.status === 'failed'
    && (current.error || '') === reason
    && paths.length === 1
    && paths[0] === artifact
  ) {
    return pipeline;
  }
  return {
    ...pipeline,
    status: 'awaitingStep',
    awaitingStep: 'finalize80',
    steps: {
      ...pipeline.steps,
      finalize80: {
        status: 'failed',
        updatedAt: now,
        artifactPaths: [artifact],
        ...(reason ? { error: reason } : {}),
      },
    },
    updatedAt: now,
  };
}

function withFinalizeApproved(pipeline: D1PipelineState, artifact: string, now: string): D1PipelineState {
  if (
    pipeline.status === 'complete'
    && pipeline.steps.finalize80?.status === 'approved'
    && (pipeline.steps.finalize80.artifactPaths || []).includes(artifact)
    && !pipeline.awaitingStep
  ) {
    return pipeline;
  }
  const next: D1PipelineState = {
    ...pipeline,
    status: 'complete',
    steps: {
      ...pipeline.steps,
      finalize80: { status: 'approved', updatedAt: now, artifactPaths: [artifact] },
    },
    updatedAt: now,
  };
  delete next.awaitingStep;
  return next;
}

function refuse(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  message: string,
): mls.msg.AgentIntent[] {
  return stopStep(context, parentStep, step, hookSequential, message);
}

function doneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  project: number,
  moduleName: string,
  artifact: string,
  calls: D1CallAccount,
  shown: { runSummary: readonly string[]; targets: readonly string[]; rederiveChanged?: number | null } = { runSummary: [], targets: [] },
): mls.msg.AgentIntentAddStep {
  // d1_255: the `traceMsg` of a status update is not kept in the task; the result of this step is. What the manager reads at the end of a run is here: one line
  // per step of what it wrote and kept, and the `@@agentMaterializeL1` line of each def a `/rederive` changed.
  const result = {
    project,
    moduleName,
    completedStep: 'finalize80' as const,
    nextStep: '' as const,
    artifact,
    calls,
    executableBackend: false,
    ...(shown.runSummary.length ? { runSummary: shown.runSummary } : {}),
    ...(shown.rederiveChanged != null ? { rederiveChanged: shown.rederiveChanged } : {}),
    ...(shown.targets.length ? { materializeTargets: shown.targets } : {}),
  };
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    step: {
      type: 'result',
      stepId: 0,
      interaction: null,
      nextSteps: [],
      stepTitle: 'Finalize done',
      status: 'completed',
      result: JSON.stringify(result),
      planning: { planId: 'finalize80-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
    } as mls.msg.AIResultStep,
  };
}

function findOpenParent(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep): mls.msg.AIAgentStep {
  const current = allSteps(context).find(item => item.stepId === parentStep.stepId);
  if (current?.type === 'agent' && current.status !== 'completed' && current.status !== 'failed') return current;
  const root = context.task?.iaCompressed?.nextSteps?.[0];
  return root?.type === 'agent' ? root : parentStep;
}

function anchorPresent(context: mls.msg.ExecutionContext): boolean {
  return allSteps(context).some(item => planIdOf(item as mls.msg.AIAgentStep) === 'finalize80-done');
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

D1_STEP_HOOKS.finalize80 = {
  beforePromptStep: beforeD1FinalizePromptStep,
  afterPromptStep: afterD1FinalizePromptStep,
};
