/// <mls fileReference="_102021_/l2/agentReplayDecision/agentReplayDecision.ts" enhancement="_102027_/l2/enhancementAgent"/>

// l1_d1_420 s1: a sibling of agentProvaDecision (l1_d1_419). `@@agentReplayDecision <n>` sends pack n of `replay420.json` to the alias `decision` and records the raw reply in the trace
// message of the step. It is outside every generator and touches no resolve25, cm, collab-msg or organization id. No `add-step` (the host refuses it, 419).

import { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { decisionAnswers, decisionSystemMessage } from '/_102021_/l2/agentProvaDecision/decisionProof.js';
import { packMessage, parsePackNumber, parseReplayFile, replaySummary, type ReplayFile } from '/_102021_/l2/agentReplayDecision/replayPack.js';

const AGENT_NAME = 'agentReplayDecision';
const FOLDER = 'agentReplayDecision';

export function createAgent(): IAgentAsync {
  return {
    agentName: AGENT_NAME,
    agentProject: 102021,
    agentFolder: FOLDER,
    agentDescription: 'Replay of the classification families of resolve25 in the alias decision: sends one pack of replay420.json and records the raw answer.',
    visibility: 'public',
    beforePromptImplicit,
    afterPromptStep,
  };
}

async function readProjectText(shortName: string, extension: '.md' | '.json'): Promise<string> {
  const info = { project: 102021, level: 2, folder: FOLDER, shortName, extension };
  const stored = mls.stor.files[mls.stor.getKeyToFile(info)] as { status?: string; getValueInfo?: () => Promise<{ content?: unknown }>; getContent?: () => Promise<unknown> } | undefined;
  if (!stored || stored.status === 'deleted') throw new Error(`${AGENT_NAME}: ${shortName}${extension} is not in the project.`);
  const local = stored.getValueInfo ? await stored.getValueInfo() : undefined;
  const content = typeof local?.content === 'string' ? local.content : stored.getContent ? await stored.getContent() : undefined;
  if (typeof content === 'string') return content;
  if (content && typeof content === 'object') return JSON.stringify(content);
  throw new Error(`${AGENT_NAME}: ${shortName}${extension} has no text.`);
}

async function replayOf(): Promise<ReplayFile> {
  return parseReplayFile(await readProjectText('replay420', '.json'));
}

async function beforePromptImplicit(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  userPrompt: string,
): Promise<mls.msg.AgentIntent[]> {
  const replay = await replayOf();
  const number = parsePackNumber(userPrompt || context.message.content || '', replay.packs.length);
  const pack = replay.packs[number - 1];
  const addMessageAI: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai',
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: decisionSystemMessage(await readProjectText('prompt', '.md')) },
        { type: 'human', content: packMessage(pack) },
      ],
      taskTitle: `replay decision ${number}`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: { pack: String(number) },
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
  const replay = await replayOf();
  const remembered = Number((context.task?.iaCompressed?.longMemory as Record<string, unknown> | undefined)?.pack);
  const pack = replay.packs[(Number.isInteger(remembered) && remembered >= 1 && remembered <= replay.packs.length ? remembered : parsePackNumber(context.message.content || '', replay.packs.length)) - 1];
  const partial = typeof payload === 'object' && payload !== null && (payload as unknown as Record<string, unknown>).partial === true;
  const summary = replaySummary(pack, decisionAnswers(payload), partial);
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
