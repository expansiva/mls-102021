/// <mls fileReference="_102021_/l2/agentReplayDecision/agentReplayDecision.test.ts" enhancement="_blank"/>

// l1_d1_420 s1: the replay file has the questions of the recorded answers of the resolve25 classification families, in the format of the alias `decision`, in at most 5 requests.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { installStudio, seed } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1TestHost.js';
import { createAgent } from '/_102021_/l2/agentReplayDecision/agentReplayDecision.js';
import { packMessage, parsePackNumber, parseReplayFile, parseReplayRequest, replaySummary } from '/_102021_/l2/agentReplayDecision/replayPack.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEXT = readFileSync(path.join(HERE, 'replay420.json'), 'utf8');
const PROMPT = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
const REPLAY = parseReplayFile(TEXT);
const FAMILIES = ['requestSources', 'requestValue', 'derivedRead', 'fieldOrigin', 'mdmArgument', 'processOpener'];
// The decision contract (mls-base/skills/model_decision.md): ids [A-Za-z0-9_-]{1,64}, 2 to 20 options, up to 300 questions; the body of collab-llm is the Fastify default of 1 MiB.
const ID = /^[A-Za-z0-9_-]{1,64}$/u;

void test('the number of questions matches the receipts: every recorded answer is a question, except the ones the L4 left behind', () => {
  assert.equal(REPLAY.recordedTotal, Object.values(REPLAY.recordedAnswers).reduce((sum, item) => sum + item, 0));
  assert.deepEqual(Object.keys(REPLAY.recordedAnswers).sort(), [...FAMILIES].sort());
  const sent = REPLAY.packs.reduce((sum, pack) => sum + pack.questions.length, 0);
  assert.equal(sent, REPLAY.key.length);
  assert.equal(sent + REPLAY.notReproducible, REPLAY.recordedTotal, 'recorded = replayed + not reproducible today (the L4 moved)');
  assert.equal(sent, 131);
  assert.equal(REPLAY.recordedTotal, 139);
  const byFamily: Record<string, number> = {};
  for (const item of REPLAY.key) byFamily[item.family] = (byFamily[item.family] ?? 0) + 1;
  for (const family of FAMILIES) assert.ok((byFamily[family] ?? 0) <= REPLAY.recordedAnswers[family], family);
});

void test('the packs are at most 5 requests, and each one is valid for the alias decision', () => {
  assert.ok(REPLAY.packs.length >= 1 && REPLAY.packs.length <= 5);
  const ids = new Set<string>();
  for (const pack of REPLAY.packs) {
    assert.ok(pack.questions.length >= 1 && pack.questions.length <= 300);
    const message = packMessage(pack);
    assert.ok(Buffer.byteLength(message, 'utf8') < 1024 * 1024 / 4, 'far below the 1 MiB body');
    assert.deepEqual(Object.keys(JSON.parse(message) as object), ['state', 'questions']);
    for (const question of pack.questions) {
      assert.match(question.id, ID);
      assert.equal(ids.has(question.id), false, 'unique ids across the replay');
      ids.add(question.id);
      assert.ok(question.instructions.trim().length > 0);
      assert.ok(question.options.length >= 2 && question.options.length <= 20, question.id);
      assert.ok(question.options.every(option => option.trim() !== ''));
    }
  }
  assert.equal(ids.size, REPLAY.key.length);
});

void test('the answer key matches the options and is never part of what is sent', () => {
  const questions = new Map(REPLAY.packs.flatMap(pack => pack.questions.map(question => [question.id, { question, pack: pack.pack }] as const)));
  for (const item of REPLAY.key) {
    const found = questions.get(item.id);
    assert.ok(found, item.id);
    assert.equal(found.pack, item.pack);
    assert.equal(found.question.options[item.goldIndex], item.recorded, item.id);
    assert.ok(FAMILIES.includes(item.family));
  }
  for (const pack of REPLAY.packs) {
    const message = packMessage(pack);
    assert.equal(message.includes('goldIndex'), false);
    assert.equal(message.includes('recorded'), false);
    assert.equal(Object.keys(JSON.parse(message) as Record<string, unknown>).length, 2);
  }
});

void test('the "none" the reasoning recorded is an option of its question, in the order the resolve25 gives it (last)', () => {
  for (const item of REPLAY.key.filter(entry => entry.recorded === 'none')) {
    const question = REPLAY.packs.flatMap(pack => pack.questions).find(entry => entry.id === item.id)!;
    assert.equal(question.options[question.options.length - 1], 'none', item.id);
  }
});

void test('the pack number of the invocation is read, and a missing or out of range one is refused', () => {
  assert.equal(parsePackNumber('3', 5), 3);
  assert.equal(parsePackNumber('@@agentReplayDecision 2', 5), 2);
  for (const text of ['', '@@agentReplayDecision', '0', '6', 'x', '1.5']) assert.throws(() => parsePackNumber(text, 5), /pack number from 1 to 5/u);
});

const COUNTS = { replay420: 4, replay485: 4 };

void test('parseReplayRequest picks the file: a bare pack stays on replay420, and 485 <n> is replay485', () => {
  assert.deepEqual(parseReplayRequest('2', COUNTS), { file: 'replay420', pack: 2 });
  assert.deepEqual(parseReplayRequest('@@agentReplayDecision 2', COUNTS), { file: 'replay420', pack: 2 });
  assert.deepEqual(parseReplayRequest('485 3', COUNTS), { file: 'replay485', pack: 3 });
  assert.deepEqual(parseReplayRequest('@@agentReplayDecision 485 3', COUNTS), { file: 'replay485', pack: 3 });
  for (const text of ['485', '485 0', '485 5', '0']) assert.throws(() => parseReplayRequest(text, COUNTS), /@@agentReplayDecision 485 <pack>/u);
});

void test('pack 4 of replay485.json is sent as state and questions only', () => {
  const replay = parseReplayFile(readFileSync(path.join(HERE, 'replay485.json'), 'utf8'));
  const message = packMessage(replay.packs[3]);
  const sent = JSON.parse(message) as Record<string, unknown>;
  assert.deepEqual(Object.keys(sent).sort(), ['questions', 'state']);
  assert.equal(message.includes('goldIndex'), false);
  assert.equal(message.includes('"accepted"'), false);
});

function context(content: string): mls.msg.ExecutionContext {
  return { message: { orderAt: 'msg-1', threadId: 'thread-1', content, senderId: 'u' }, task: { PK: 'task-1' } } as unknown as mls.msg.ExecutionContext;
}

void test('the agent sends the marker as system and the pack as the last user message', async () => {
  const host = installStudio(102021);
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'prompt', extension: '.md' }, PROMPT, 'prompt');
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'replay420', extension: '.json' }, TEXT, 'replay420');
  const agent = createAgent();
  const meta = { agentName: 'agentReplayDecision', agentProject: 102021, agentFolder: 'agentReplayDecision', agentDescription: 'x', visibility: 'public' } as const;
  const intents = await agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 2'), '@@agentReplayDecision 2');
  const add = intents[0] as mls.msg.AgentIntentAddMessageAI;
  assert.equal(add.skipRootLLM, undefined);
  assert.deepEqual(add.request.inputAI.map(item => item.type), ['system', 'human']);
  assert.equal(add.request.inputAI[0].content.split('\n')[0], '<!-- modelType: decision -->');
  assert.equal(add.request.inputAI[1].content, packMessage(REPLAY.packs[1]));
  assert.deepEqual(add.request.longTermMemory, { pack: '2', file: 'replay420' });
  await assert.rejects(() => agent.beforePromptImplicit!(meta, context('@@agentReplayDecision'), '@@agentReplayDecision'), /pack number/u);
});

void test('485 <n> sends that pack of replay485 and remembers the file', async () => {
  const host = installStudio(102021);
  const text485 = readFileSync(path.join(HERE, 'replay485.json'), 'utf8');
  const replay485 = parseReplayFile(text485);
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'prompt', extension: '.md' }, PROMPT, 'prompt');
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'replay485', extension: '.json' }, text485, 'replay485');
  const agent = createAgent();
  const meta = { agentName: 'agentReplayDecision', agentProject: 102021, agentFolder: 'agentReplayDecision', agentDescription: 'x', visibility: 'public' } as const;
  const intents = await agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 485 3'), '@@agentReplayDecision 485 3');
  const add = intents[0] as mls.msg.AgentIntentAddMessageAI;
  assert.equal(add.request.inputAI[1].content, packMessage(replay485.packs[2]));
  assert.deepEqual(add.request.longTermMemory, { pack: '3', file: 'replay485' });
  await assert.rejects(() => agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 485'), '@@agentReplayDecision 485'), /485 <pack>/u);
});

void test('486 <n> sends that pack of replay486 and remembers the file', async () => {
  const host = installStudio(102021);
  const text486 = readFileSync(path.join(HERE, 'replay486.json'), 'utf8');
  const replay486 = parseReplayFile(text486);
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'prompt', extension: '.md' }, PROMPT, 'prompt');
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'replay486', extension: '.json' }, text486, 'replay486');
  const agent = createAgent();
  const meta = { agentName: 'agentReplayDecision', agentProject: 102021, agentFolder: 'agentReplayDecision', agentDescription: 'x', visibility: 'public' } as const;
  const intents = await agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 486 2'), '@@agentReplayDecision 486 2');
  const add = intents[0] as mls.msg.AgentIntentAddMessageAI;
  assert.equal(add.request.inputAI[1].content, packMessage(replay486.packs[1]));
  assert.equal(add.request.taskTitle, 'replay decision 486 2');
  assert.deepEqual(add.request.longTermMemory, { pack: '2', file: 'replay486' });
  await assert.rejects(() => agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 486'), '@@agentReplayDecision 486'), /486 <pack>/u);
});

void test('488 1 sends that pack of replay488 and remembers the file', async () => {
  const host = installStudio(102021);
  const text488 = readFileSync(path.join(HERE, 'replay488.json'), 'utf8');
  const replay488 = parseReplayFile(text488);
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'prompt', extension: '.md' }, PROMPT, 'prompt');
  seed(host, { project: 102021, level: 2, folder: 'agentReplayDecision', shortName: 'replay488', extension: '.json' }, text488, 'replay488');
  const agent = createAgent();
  const meta = { agentName: 'agentReplayDecision', agentProject: 102021, agentFolder: 'agentReplayDecision', agentDescription: 'x', visibility: 'public' } as const;
  const intents = await agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 488 1'), '@@agentReplayDecision 488 1');
  const add = intents[0] as mls.msg.AgentIntentAddMessageAI;
  assert.equal(add.request.inputAI[1].content, packMessage(replay488.packs[0]));
  assert.equal(add.request.taskTitle, 'replay decision 488 1');
  assert.deepEqual(add.request.longTermMemory, { pack: '1', file: 'replay488' });
  await assert.rejects(() => agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 488'), '@@agentReplayDecision 488'), /488 <pack>/u);
  await assert.rejects(() => agent.beforePromptImplicit!(meta, context('@@agentReplayDecision 488 2'), '@@agentReplayDecision 488 2'), /488 <pack>/u);
});

void test('the summary counts the answers, the ones without an index and the refused', () => {
  const pack = REPLAY.packs[0];
  const answers = pack.questions.map((question, index) => (index === 0 ? { id: question.id, index: null, refused: true } : index === 1 ? { id: question.id, index: null, error: 'timeout' } : { id: question.id, index: 0 }));
  assert.match(replaySummary(pack, answers, true), new RegExp(`pack 1: ${pack.questions.length} answers for ${pack.questions.length} questions; 2 without an index \\(1 refused\\); partial=true\\.`, 'u'));
  assert.match(replaySummary(pack, null, false), /no answers list/u);
});
