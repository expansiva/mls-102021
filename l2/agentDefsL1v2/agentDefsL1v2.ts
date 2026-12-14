/// <mls fileReference="_102021_/l2/agentDefsL1v2/agentDefsL1v2.ts" enhancement="_102027_/l2/enhancementAgent"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { finishRouteAttempt, prepareRoutePrompt, startRoute } from '/_102021_/l2/agentDefsL1v2/steps/design/runRoute.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: 'agentDefsL1v2',
    agentProject: 102021,
    agentFolder: 'agentDefsL1v2',
    agentDescription: 'L1 defs v2 — one contract route: inventory, route package, model answer, gate. Writes the accepted answer as pipeline/agentDefsL1v2/routes/<page>--<route>.json. Does not write defs.',
    visibility: 'public',
    beforePromptImplicit,
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptImplicit(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  return startRoute(agent, context, userPrompt);
}

async function beforePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId !== 'route') {
    return [bootstrapDone(context, parentStep, step, hookSequential)];
  }
  return prepareRoutePrompt(context, parentStep, step, hookSequential);
}

async function afterPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId !== 'route') {
    return [bootstrapDone(context, parentStep, step, hookSequential)];
  }
  return finishRouteAttempt(context, parentStep, step, hookSequential);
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
