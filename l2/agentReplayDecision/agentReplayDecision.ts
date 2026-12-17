/// <mls fileReference="_102021_/l2/agentReplayDecision/agentReplayDecision.ts" enhancement="_102027_/l2/enhancementAgent"/>

// l1_d1_420 s1: a sibling of agentProvaDecision (l1_d1_419). `@@agentReplayDecision <n>` sends pack n of `replay420.json` to the alias `decision` and records the raw reply in the trace
// message of the step. l1_d1_485 s1 r2: `@@agentReplayDecision 485 <n>` sends pack n of `replay485.json`.
// l1_d1_486 s1a: `@@agentReplayDecision 486 <n>` sends pack n of `replay486.json`.
// l1_d1_488 s1: `@@agentReplayDecision 488 <n>` sends pack n of `replay488.json`. Outside every generator. No `add-step` (the host refuses it, 419).

import { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { decisionAnswers, decisionSystemMessage } from '/_102021_/l2/agentProvaDecision/decisionProof.js';
import { packMessage, parseReplayFile, parseReplayRequest, replayFileIn, replaySummary, type ReplayCounts, type ReplayFile, type ReplayRequest, type ReplaySource } from '/_102021_/l2/agentReplayDecision/replayPack.js';

const AGENT_NAME = 'agentReplayDecision';
const FOLDER = 'agentReplayDecision';

export function createAgent(): IAgentAsync {
  return {
    agentName: AGENT_NAME,
    agentProject: 102021,
    agentFolder: FOLDER,
    agentDescription: 'Replay in the alias decision: @@agentReplayDecision <n> sends one pack of replay420.json; @@agentReplayDecision 485 <n> sends one pack of replay485.json; @@agentReplayDecision 486 <n> sends one pack of replay486.json; @@agentReplayDecision 488 <n> sends one pack of replay488.json. Records the raw answer.',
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

async function replayOf(file: ReplaySource): Promise<ReplayFile> {
  return parseReplayFile(await readProjectText(file, '.json'));
}

function countsFor(file: ReplaySource, packs: number): ReplayCounts {
  return { replay420: file === 'replay420' ? packs : 0, replay485: file === 'replay485' ? packs : 0, replay486: file === 'replay486' ? packs : 0, replay488: file === 'replay488' ? packs : 0 };
}

/** The file and pack written in `longTermMemory`, when both are present and the pack is inside that file. Otherwise undefined (the caller reads the message again). */
function requestFromMemory(memory: Record<string, unknown> | undefined, replay: ReplayFile, file: ReplaySource): ReplayRequest | undefined {
  const pack = Number(memory?.pack);
  if (memory?.file !== file || !Number.isInteger(pack) || pack < 1 || pack > replay.packs.length) return undefined;
  return { file, pack };
}

async function beforePromptImplicit(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  userPrompt: string,
): Promise<mls.msg.AgentIntent[]> {
  const text = userPrompt || context.message.content || '';
  const file = replayFileIn(text);
  const replay = await replayOf(file);
  const request = parseReplayRequest(text, countsFor(file, replay.packs.length));
  const pack = replay.packs[request.pack - 1];
  const addMessageAI: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai',
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: decisionSystemMessage(await readProjectText('prompt', '.md')) },
        { type: 'human', content: packMessage(pack) },
      ],
      taskTitle: request.file === 'replay420' ? `replay decision ${request.pack}` : `replay decision ${request.file.slice('replay'.length)} ${request.pack}`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: { pack: String(request.pack), file: request.file },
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
  const text = context.message.content || '';
  const memory = context.task?.iaCompressed?.longMemory as Record<string, unknown> | undefined;
  const hinted = memory?.file === 'replay420' || memory?.file === 'replay485' || memory?.file === 'replay486' || memory?.file === 'replay488' ? memory.file : replayFileIn(text);
  let replay = await replayOf(hinted);
  let request = requestFromMemory(memory, replay, hinted);
  if (!request) {
    const file = replayFileIn(text);
    if (file !== hinted) replay = await replayOf(file);
    request = parseReplayRequest(text, countsFor(file, replay.packs.length));
  }
  const pack = replay.packs[request.pack - 1];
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
