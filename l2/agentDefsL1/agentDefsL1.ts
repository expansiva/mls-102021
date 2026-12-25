/// <mls fileReference="_102021_/l2/agentDefsL1/agentDefsL1.ts" enhancement="_102027_/l2/enhancementAgent"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { prepareBlindPrompt, finishBlindAttempt } from '/_102021_/l2/agentDefsL1/steps/blind/runBlind.js';
import { finishRouteAttempt, prepareRoutePrompt, startRoute } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { beforePublish, continueAfterBlind, continueAfterRoute, guardCall, isPublishCommand, isRunCommand, startPublish, startRun } from '/_102021_/l2/agentDefsL1/steps/run/runModule.js';
import { beforeStage, isRebuildCommand, isStageCommand, startStageCommand } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { afterStageEndpoint, beforeStageEndpoint } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js';
import { afterStageCases, beforeStageCases } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: 'agentDefsL1',
    agentProject: 102021,
    agentFolder: 'agentDefsL1',
    agentDescription: 'L1 defs v2. /rebuild clears one module under l1 and runs every stage to the end. /stage <module> continues from the first stage missing; /stage <module> <n> runs that stage only. /route runs one contract route. /run runs the module. /publish writes defs from accepted routes and blind reads, with no model call.',
    visibility: 'public',
    beforePromptImplicit,
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptImplicit(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const text = userPrompt || context.message.content || '';
  if (isRebuildCommand(text) || isStageCommand(text)) return startStageCommand(agent, context, text);
  if (isPublishCommand(text)) return startPublish(agent, context, text);
  if (isRunCommand(text)) return startRun(agent, context, text);
  return startRoute(agent, context, userPrompt);
}

/** A fan-out child has no `planning`; its plan is the parent's. `stage3-join` and `stage3-join-<n>` are the single writer. */
function stage3Role(parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep): 'child' | 'join' | null {
  const plan = step.planning?.planId || parentStep.planning?.planId || '';
  if (/^stage3-join(?:-\d+)?(?:-again)?$/u.test(plan)) return 'join';
  if (plan === 'stage3-endpoint' || /^stage3-endpoint-\d+$/u.test(plan)) return 'child';
  return null;
}

async function beforePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId === 'rebuild' || step.planning?.planId === 'stage') {
    return beforeStage(context, parentStep, step, hookSequential);
  }
  if (stage3Role(parentStep, step)) return beforeStageEndpoint(context, parentStep, step, hookSequential, args);
  if (step.planning?.planId === 'stage4-list' || step.planning?.planId === 'stage4-body') return beforeStageCases(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'route' || step.planning?.planId === 'blind') {
    const stopped = await guardCall(context, parentStep, step, hookSequential);
    if (stopped) return stopped;
  }
  if (step.planning?.planId === 'route') return prepareRoutePrompt(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'blind') return prepareBlindPrompt(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'publish') return beforePublish(context, parentStep, step, hookSequential);
  return [bootstrapDone(context, parentStep, step, hookSequential)];
}

async function afterPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (stage3Role(parentStep, step) === 'child') return afterStageEndpoint(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage4-list' || step.planning?.planId === 'stage4-body') return afterStageCases(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'route') {
    const intents = await finishRouteAttempt(context, parentStep, step, hookSequential);
    return continueAfterRoute(context, parentStep, step, intents);
  }
  if (step.planning?.planId === 'blind') {
    const intents = await finishBlindAttempt(context, parentStep, step, hookSequential);
    return continueAfterBlind(context, parentStep, step, intents);
  }
  return [bootstrapDone(context, parentStep, step, hookSequential)];
}

function bootstrapDone(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): mls.msg.AgentIntentUpdateStatus {
  return {
    type: 'update-status',
    hookSequential,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    stepId: step.stepId,
    status: 'completed',
    traceMsg: 'Root bootstrap completed (no model).',
  };
}
