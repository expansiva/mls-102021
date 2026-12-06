/// <mls fileReference="_102021_/l2/agentProvaDecision/agentProvaDecision.ts" enhancement="_102027_/l2/enhancementAgent"/>

// l1_d1_419 s1: a one-step agent that proves the alias `decision` through the normal path of the agents (the same `add-message-ai` of the other single agents).
// It is outside every generator. The raw reply goes to the task: the trace message of the step carries it verbatim after the summary, which says `answers[0].index`
// (the raw task record also keeps the reply in `interaction.payload`). No other step is added: the host refused an `add-step` without all its fields (HTTP 409, 06/12).

import { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { decisionInput, decisionSummary } from '/_102021_/l2/agentProvaDecision/decisionProof.js';

const AGENT_NAME = 'agentProvaDecision';
const PROMPT_FILE = { project: 102021, level: 2, folder: 'agentProvaDecision', shortName: 'prompt', extension: '.md' } as const;

export function createAgent(): IAgentAsync {
  return {
    agentName: AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentProvaDecision',
    agentDescription: 'Proof of the alias decision: sends the JSON { state, questions } under the marker modelType decision and records the raw answer.',
    visibility: 'public',
    beforePromptImplicit,
    afterPromptStep,
  };
}

async function readPrompt(): Promise<string> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(PROMPT_FILE)] as { status?: string; getValueInfo?: () => Promise<{ content?: unknown }>; getContent?: () => Promise<unknown> } | undefined;
  if (!stored || stored.status === 'deleted') throw new Error('agentProvaDecision: prompt.md is not in the project.');
  const local = stored.getValueInfo ? await stored.getValueInfo() : undefined;
  const content = typeof local?.content === 'string' ? local.content : stored.getContent ? await stored.getContent() : undefined;
  if (typeof content !== 'string') throw new Error('agentProvaDecision: prompt.md has no text.');
  return content;
}

async function beforePromptImplicit(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
): Promise<mls.msg.AgentIntent[]> {
  const addMessageAI: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai',
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: decisionInput(await readPrompt()),
      taskTitle: 'prova decision',
      threadId: context.message.threadId,
      userMessage: context.message.content,
    },
  };
  return [addMessageAI];
}

async function afterPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (!agent || !context || !step) throw new Error(`[afterPromptStep] invalid params, agent:${!!agent}, context:${!!context}, step:${!!step}`);
  const payload = step.interaction?.payload?.[0];
  const raw = JSON.stringify(payload ?? null);
  const summary = decisionSummary(payload);
  const updateStatus: mls.msg.AgentIntentUpdateStatus = {
    type: 'update-status',
    hookSequential,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    stepId: step.stepId,
    status: 'completed',
    traceMsg: `${summary}\nraw: ${raw}`,
  };
  return [updateStatus];
}
