/// <mls fileReference="_102021_/l2/agentReplayReasoning/agentReplayReasoning.ts" enhancement="_102027_/l2/enhancementAgent"/>

// l1_d1_486 s1b: one reasoning call per entity. The root call is skipped; the child step sends `writeDecision` (the fase3 decide shape). The raw reply and the check errors go to the trace. No second call.

import { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import type { Replay488File } from '/_102021_/l2/agentReplayDecision/build488.js';
import { checkCandidates488, checkDecisionForm, checkDecisions, decisionArguments, formCall, reasoningMessage, reasoningState, waveCall, writeDecisionParameters, type FormError, type FormReplay, type ReasoningReplay, type ReasoningState } from '/_102021_/l2/agentReplayReasoning/reasoningPack.js';

const AGENT_NAME = 'agentReplayReasoning';
const FOLDER = 'agentReplayReasoning';
const WRITE_DECISION = 'writeDecision';
const ROUNDS = ['R1', 'R3'] as const;
const ENTITIES = ['Veiculo', 'Motorista', 'PlanoManutencao', 'Abastecimento'] as const;
const PLAN = 'replay-reasoning';

export type ReasoningRound = (typeof ROUNDS)[number] | '487' | '488';
export type ReasoningEntity = (typeof ENTITIES)[number];
export interface ReasoningCall { round: ReasoningRound; entity: ReasoningEntity }

export function reasoningUsage(): string {
  return `agentReplayReasoning needs a round and an entity: @@agentReplayReasoning <${ROUNDS.join('|')}> <${ENTITIES.join('|')}> or @@agentReplayReasoning 487 <${ENTITIES.join('|')}> or @@agentReplayReasoning 488 <${ENTITIES.join('|')}>.`;
}

export function parseReasoningRequest(text: string): ReasoningCall {
  const body = text.trim().replace(/^@@agentReplayReasoning\b/u, '').trim();
  const parts = body.split(/\s+/u).filter(Boolean);
  const round = parts[0];
  const entity = parts[1];
  const known = round === '487' || round === '488' || (ROUNDS as readonly string[]).includes(round);
  if (parts.length !== 2 || !known || !ENTITIES.includes(entity as ReasoningEntity)) throw new Error(reasoningUsage());
  return { round: round as ReasoningRound, entity: entity as ReasoningEntity };
}

type Stored = { status?: string; project?: number; level?: number; folder?: string; shortName?: string; extension?: string; getValueInfo?: () => Promise<{ content?: unknown }>; getContent?: () => Promise<unknown> };

async function readStored(file: Stored, label: string): Promise<string> {
  const local = file.getValueInfo ? await file.getValueInfo() : undefined;
  const content = typeof local?.content === 'string' ? local.content : file.getContent ? await file.getContent() : undefined;
  if (typeof content === 'string') return content;
  if (content && typeof content === 'object') return JSON.stringify(content);
  throw new Error(`${AGENT_NAME}: ${label} has no text.`);
}

async function readOwn(shortName: string, extension: '.md' | '.json'): Promise<string> {
  const info = { project: 102021, level: 2, folder: FOLDER, shortName, extension };
  const stored = mls.stor.files[mls.stor.getKeyToFile(info)] as Stored | undefined;
  if (!stored || stored.status === 'deleted') throw new Error(`${AGENT_NAME}: ${shortName}${extension} is not in the project.`);
  return readStored(stored, `${shortName}${extension}`);
}

async function readDecisionJson(shortName: string): Promise<string> {
  const stored = Object.values(mls.stor.files as Record<string, Stored | undefined>).find(file => file
    && file.status !== 'deleted'
    && Number(file.project) === 102021
    && Number(file.level) === 2
    && file.folder === 'agentReplayDecision'
    && file.shortName === shortName
    && file.extension === '.json');
  if (!stored) throw new Error(`${AGENT_NAME}: ${shortName}.json is not in the project.`);
  return readStored(stored, `${shortName}.json`);
}

async function readReplay487(): Promise<FormReplay> {
  return JSON.parse(await readDecisionJson('replay487')) as FormReplay;
}

async function readReplay488(): Promise<Replay488File> {
  return JSON.parse(await readDecisionJson('replay488')) as Replay488File;
}

async function readCandidates488(): Promise<Record<string, string[]>> {
  const parsed = JSON.parse(await readOwn('candidates488', '.json')) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${AGENT_NAME}: candidates488.json is not an object.`);
  return parsed as Record<string, string[]>;
}

async function readReplay(): Promise<ReasoningReplay> {
  const stored = Object.values(mls.stor.files as Record<string, Stored | undefined>).find(file => file
    && file.status !== 'deleted'
    && Number(file.project) === 102021
    && Number(file.level) === 2
    && file.folder === 'agentReplayDecision'
    && file.shortName === 'replay486'
    && file.extension === '.json');
  if (!stored) throw new Error(`${AGENT_NAME}: replay486.json is not in the project.`);
  return JSON.parse(await readStored(stored, 'replay486.json')) as ReasoningReplay;
}

async function readCandidates(): Promise<Record<string, Record<string, string[]>>> {
  const parsed = JSON.parse(await readOwn('candidates486', '.json')) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${AGENT_NAME}: candidates486.json is not an object.`);
  return parsed as Record<string, Record<string, string[]>>;
}

function systemMessage(promptFile: string): string {
  const text = promptFile.replace(/^﻿/u, '').trimEnd();
  if (!text.startsWith('<!-- modelType: reasoning -->')) throw new Error(`${AGENT_NAME}: promptReasoning.md must start with the reasoning marker.`);
  return text;
}

function childStep(call: ReasoningCall): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: `reasoning ${call.round} ${call.entity}`,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: AGENT_NAME,
    prompt: JSON.stringify(call),
    rags: [],
    planning: { planId: PLAN, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function addStep(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: '',
    threadId: context.message.threadId,
    taskId: '',
    parentStepId: 1,
    step,
  };
}

export function createAgent(): IAgentAsync {
  return {
    agentName: AGENT_NAME,
    agentProject: 102021,
    agentFolder: FOLDER,
    agentDescription: 'Replay reasoning: @@agentReplayReasoning <R1|R3> <entity> sends the needs of that entity and their candidates to writeDecision. @@agentReplayReasoning 487 <entity> sends the needs with the internals they may call. @@agentReplayReasoning 488 <entity> sends the second-wave candidates.',
    visibility: 'public',
    beforePromptImplicit,
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptImplicit(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  userPrompt: string,
): Promise<mls.msg.AgentIntent[]> {
  const call = parseReasoningRequest(userPrompt || context.message.content || '');
  const addMessageAI: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentReplayReasoning deterministic bootstrap. The root LLM is skipped.' },
        { type: 'human', content: `${call.round} ${call.entity}` },
      ],
      taskTitle: `replay reasoning ${call.round} ${call.entity}`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: { round: call.round, entity: call.entity },
    },
  };
  return [addMessageAI, addStep(context, childStep(call))];
}

async function beforePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId !== PLAN) throw new Error(`${AGENT_NAME}: unexpected step.`);
  const body = JSON.parse(step.prompt || '{}') as { round?: string; entity?: string };
  const call = parseReasoningRequest(`@@agentReplayReasoning ${body.round ?? ''} ${body.entity ?? ''}`);
  const formed = call.round === '488'
    ? waveCall(await readReplay487(), (await readReplay488()).packs[0].state.catalog, await readCandidates488(), call.entity)
    : call.round === '487' ? formCall(await readReplay487(), call.entity) : null;
  const state = formed ?? reasoningState(await readReplay(), (await readCandidates())[call.round] ?? {}, call.round, call.entity);
  const calls = formed ? formed.requests[0]?.callableInternals.map(item => item.name) ?? [] : undefined;
  const ready: mls.msg.AgentIntentPromptReady = {
    type: 'prompt_ready',
    args: step.prompt || '',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt: systemMessage(await readOwn(call.round === '488' ? 'promptReasoning488' : call.round === '487' ? 'promptReasoning487' : 'promptReasoning', '.md')),
    humanPrompt: reasoningMessage(state),
    tools: [{
      type: 'function',
      function: {
        name: WRITE_DECISION,
        description: 'Submit reuse, extend or new for every request.',
        parameters: writeDecisionParameters(state.requests.map(item => item.key), calls),
      },
    }],
    toolChoice: { type: 'function', function: { name: WRITE_DECISION } },
  };
  return [ready];
}

function callOf(step: mls.msg.AIAgentStep): ReasoningCall | null {
  if (step.planning?.planId !== PLAN) return null;
  const body = JSON.parse(step.prompt || '{}') as { round?: string; entity?: string };
  try { return parseReasoningRequest(`@@${AGENT_NAME} ${body.round ?? ''} ${body.entity ?? ''}`); } catch { return null; }
}

async function formErrors(call: ReasoningCall, rows: readonly unknown[]): Promise<FormError[]> {
  if (call.round === '488') {
    const wave = waveCall(await readReplay487(), (await readReplay488()).packs[0].state.catalog, await readCandidates488(), call.entity);
    return [...checkDecisionForm(wave.requests, rows), ...checkCandidates488(wave.requests, rows)];
  }
  return checkDecisionForm(formCall(await readReplay487(), call.entity).requests, rows);
}

async function stateOf(call: ReasoningCall): Promise<ReasoningState> {
  const candidates = (await readCandidates())[call.round] ?? {};
  return reasoningState(await readReplay(), candidates, call.round, call.entity);
}

async function afterPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (!agent || !context || !step) throw new Error(`[afterPromptStep] invalid params, agent:${!!agent}, context:${!!context}, step:${!!step}`);
  const call = callOf(step);
  if (!call) {
    return [{
      type: 'update-status',
      hookSequential,
      messageId: context.message.orderAt,
      threadId: context.message.threadId,
      taskId: context.task?.PK || '',
      parentStepId: parentStep.stepId,
      stepId: step.stepId,
      status: 'completed',
      traceMsg: 'Root bootstrap completed (no model).',
    }];
  }
  const payload = step.interaction?.payload ?? null;
  const rows = decisionArguments(payload)?.decisions;
  const listed = Array.isArray(rows);
  const form = call.round === '488' || call.round === '487' ? await formErrors(call, listed ? rows : []) : null;
  const errors = form ? form.map(item => `${item.key} (${item.rule}) ${item.message}`) : checkDecisions(await stateOf(call), payload);
  const summary = `${AGENT_NAME} ${call.round} ${call.entity}: ${!listed ? 'writeDecision has no decisions list' : errors.length ? errors.join('; ') : 'no check errors'}`;
  return [{
    type: 'update-status',
    hookSequential,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    stepId: step.stepId,
    status: 'completed',
    traceMsg: `${summary}\nform: ${JSON.stringify(form ?? [])}\nraw: ${JSON.stringify(payload)}`,
  }];
}
