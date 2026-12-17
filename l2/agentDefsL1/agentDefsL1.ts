/// <mls fileReference="_102021_/l2/agentDefsL1/agentDefsL1.ts" enhancement="_102027_/l2/enhancementAgent"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterDerived, beforeDerived, isDerivedCommand, startDerived } from '/_102021_/l2/agentDefsL1/steps/derived/runDerived.js';
import { prepareBlindPrompt, finishBlindAttempt } from '/_102021_/l2/agentDefsL1/steps/blind/runBlind.js';
import { finishCatalogAttempt, guardCatalogCall, isCatalogCommand, prepareCatalogPrompt, startCatalog } from '/_102021_/l2/agentDefsL1/steps/catalog/runCatalog.js';
import { finishRouteAttempt, prepareRoutePrompt, startRoute } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { beforeFase1, isFase1Command, startFase1 } from '/_102021_/l2/agentDefsL1/steps/fase1/runFase1.js';
import { beforeFase2, isFase2Command, startFase2 } from '/_102021_/l2/agentDefsL1/steps/fase2/runFase2.js';
import { afterFase3, beforeFase3, isFase3Command, startFase3 } from '/_102021_/l2/agentDefsL1/steps/fase3/runFase3.js';
import { beforePublish, continueAfterBlind, continueAfterRoute, guardCall, isPublishCommand, isRunCommand, startPublish, startRun } from '/_102021_/l2/agentDefsL1/steps/run/runModule.js';
import { beforeStage, isRebuildCommand, isStageCommand, startStageCommand } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { afterStageDecide, afterStageFilter, beforeStageDecide, beforeStageFilter } from '/_102021_/l2/agentDefsL1/steps/stages/decide/runDecide.js';
import { afterStageEndpoint, beforeStageEndpoint } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js';
import { afterStageActorRules, afterStageBffMap, afterStageUsecase, beforeStageActorRules, beforeStageBffMap, beforeStageUsecase } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: 'agentDefsL1',
    agentProject: 102021,
    agentFolder: 'agentDefsL1',
    agentDescription: 'L1 defs v2. /rebuild clears one module under l1 and runs stage 1. /stage runs one stage of that module. /route runs one contract route. /run runs the module. /catalog defines the use-case catalog in one call. /publish writes defs from accepted routes and blind reads, with no model call. /fase1 writes ports. /fase2 writes table and adapter defs, with no model call. /fase3 writes endpoint needs, decides reuse, create or extend, writes the use-case defs, then closes each endpoint by code.',
    visibility: 'public',
    beforePromptImplicit,
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptImplicit(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const text = userPrompt || context.message.content || '';
  if (isRebuildCommand(text) || isStageCommand(text)) return startStageCommand(agent, context, text);
  if (isDerivedCommand(text)) return startDerived(agent, context, text);
  if (isFase3Command(text)) return startFase3(agent, context, text);
  if (isFase2Command(text)) return startFase2(agent, context, text);
  if (isFase1Command(text)) return startFase1(agent, context, text);
  if (isPublishCommand(text)) return startPublish(agent, context, text);
  if (isCatalogCommand(text)) return startCatalog(agent, context, text);
  if (isRunCommand(text)) return startRun(agent, context, text);
  return startRoute(agent, context, userPrompt);
}

/**
 * A child of a fan-out reaches the hooks as a bare step (`stepId` and, in `beforePromptStep`, `args`): it has no `planning`.
 * Its plan is the plan of the fan-out step that holds it (`parentStep`).
 */
function isFase3Plan(parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep): boolean {
  const plan = step.planning?.planId || parentStep.planning?.planId || '';
  return plan.startsWith('fase3-');
}

function isDerivedPlan(parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep): boolean {
  return (step.planning?.planId || parentStep.planning?.planId || '').startsWith('derived-');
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
  if (step.planning?.planId === 'stage3-bffmap') return beforeStageBffMap(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage3-actorRules') return beforeStageActorRules(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage3-endpoint') return beforeStageEndpoint(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage4-filter') return beforeStageFilter(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage4-decide') return beforeStageDecide(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage3-usecase') return beforeStageUsecase(context, parentStep, step, hookSequential);
  if (isDerivedPlan(parentStep, step)) return beforeDerived(context, parentStep, step, hookSequential, args);
  if (isFase3Plan(parentStep, step)) {
    return beforeFase3(context, parentStep, step, hookSequential, args);
  }
  if (step.planning?.planId === 'route' || step.planning?.planId === 'blind') {
    const stopped = await guardCall(context, parentStep, step, hookSequential);
    if (stopped) return stopped;
  }
  if (step.planning?.planId === 'catalog') {
    const stopped = await guardCatalogCall(context, parentStep, step, hookSequential);
    if (stopped) return stopped;
    return prepareCatalogPrompt(context, parentStep, step, hookSequential);
  }
  if (step.planning?.planId === 'route') return prepareRoutePrompt(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'blind') return prepareBlindPrompt(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'fase1') return beforeFase1(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'fase2') return beforeFase2(context, parentStep, step, hookSequential);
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
  if (step.planning?.planId === 'stage3-bffmap') return afterStageBffMap(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage3-actorRules') return afterStageActorRules(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage3-endpoint') return afterStageEndpoint(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage4-filter') return afterStageFilter(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage4-decide') return afterStageDecide(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'stage3-usecase') return afterStageUsecase(context, parentStep, step, hookSequential);
  if (isDerivedPlan(parentStep, step)) return afterDerived(context, parentStep, step, hookSequential);
  if (isFase3Plan(parentStep, step)) {
    return afterFase3(context, parentStep, step, hookSequential);
  }
  if (step.planning?.planId === 'catalog') return finishCatalogAttempt(context, parentStep, step, hookSequential);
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
