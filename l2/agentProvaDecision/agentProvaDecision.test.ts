/// <mls fileReference="_102021_/l2/agentProvaDecision/agentProvaDecision.test.ts" enhancement="_blank"/>

// l1_d1_419 s1: the marker of the system message and the last user message of the proof, byte for byte; the reply is kept raw and the summary says answers[0].index.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { installStudio, seed } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { createAgent } from '/_102021_/l2/agentProvaDecision/agentProvaDecision.js';
import { DECISION_MARKER, DECISION_PROOF_MESSAGE, decisionAnswers, decisionInput, decisionSummary } from '/_102021_/l2/agentProvaDecision/decisionProof.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROMPT = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');

// The JSON of the proof of llm_52, written here by hand, independently of the constant.
const EXPECTED = '{"state":{"text":"preciso remarcar a consulta de amanhã"},"questions":[{"id":"intent","instructions":"What does the user want?","options":["book","reschedule","cancel","other"]}]}';

void test('prompt.md starts with the marker of the alias decision', () => {
  assert.equal(DECISION_MARKER, '<!-- modelType: decision -->');
  assert.equal(PROMPT.split('\n')[0], '<!-- modelType: decision -->');
  assert.equal(decisionInput(PROMPT)[0].type, 'system');
  assert.equal(decisionInput(PROMPT)[0].content, PROMPT.trimEnd());
  assert.throws(() => decisionInput('<!-- modelType: reasoning -->\nx'), /must start with/u);
  assert.throws(() => decisionInput('text first\n<!-- modelType: decision -->'), /must start with/u);
});

void test('the last user message is exactly the JSON of the proof, byte for byte', () => {
  const input = decisionInput(PROMPT);
  assert.equal(input.length, 2);
  assert.equal(input[1].type, 'human');
  assert.equal(input[1].content, EXPECTED);
  assert.equal(DECISION_PROOF_MESSAGE, EXPECTED);
  assert.equal(Buffer.from(input[1].content, 'utf8').equals(Buffer.from(EXPECTED, 'utf8')), true);
  assert.deepEqual(JSON.parse(input[1].content), { state: { text: 'preciso remarcar a consulta de amanhã' }, questions: [{ id: 'intent', instructions: 'What does the user want?', options: ['book', 'reschedule', 'cancel', 'other'] }] });
});

function context(): mls.msg.ExecutionContext {
  return { message: { orderAt: 'msg-1', threadId: 'thread-1', content: '@@agentProvaDecision', senderId: 'u' }, task: { PK: 'task-1' } } as unknown as mls.msg.ExecutionContext;
}

void test('the agent sends the system and the human message of the proof, with the root LLM on', async () => {
  const host = installStudio(102021);
  seed(host, { project: 102021, level: 2, folder: 'agentProvaDecision', shortName: 'prompt', extension: '.md' }, PROMPT, 'prompt');
  const agent = createAgent();
  assert.equal(agent.agentName, 'agentProvaDecision');
  const intents = await agent.beforePromptImplicit!({ agentName: 'agentProvaDecision', agentProject: 102021, agentFolder: 'agentProvaDecision', agentDescription: 'x', visibility: 'public' }, context(), '@@agentProvaDecision');
  assert.equal(intents.length, 1);
  const add = intents[0] as mls.msg.AgentIntentAddMessageAI;
  assert.equal(add.type, 'add-message-ai');
  assert.equal(add.skipRootLLM, undefined, 'the model must run');
  assert.deepEqual(add.request.inputAI.map(item => item.type), ['system', 'human']);
  assert.equal(add.request.inputAI[0].content, PROMPT.trimEnd());
  assert.equal(add.request.inputAI[1].content, EXPECTED);
});

void test('the raw reply is read wherever the orchestrator puts it, and the summary says answers[0].index', () => {
  const answers = { answers: [{ id: 'intent', index: 1, confidence: 0.9, probabilities: [0.05, 0.9, 0.03, 0.02] }] };
  for (const payload of [answers, JSON.stringify(answers), { type: 'flexible', result: JSON.stringify(answers) }, { result: answers }]) {
    assert.equal(decisionAnswers(payload)?.[0].index, 1);
    assert.match(decisionSummary(payload), /answers\[0\]\.index=1 id=intent; as expected \(reschedule\)\./u);
  }
  assert.match(decisionSummary({ answers: [{ id: 'intent', index: 2 }] }), /index=2 id=intent; expected 1\./u);
  assert.match(decisionSummary({ answers: [{ id: 'intent', index: null, error: 'provider_failed' }] }), /index=null id=intent error=provider_failed; expected 1\./u);
  for (const payload of [undefined, null, 'not json', { type: 'flexible' }, { answers: [] }]) assert.match(decisionSummary(payload), /no answers list/u);
});

void test('afterPromptStep keeps the raw reply in a result step and says the index in the summary', async () => {
  const agent = createAgent();
  const reply = { type: 'flexible', result: JSON.stringify({ answers: [{ id: 'intent', index: 1 }] }) };
  const step = { stepId: 2, interaction: { payload: [reply] } } as unknown as mls.msg.AIAgentStep;
  const parent = { stepId: 1 } as unknown as mls.msg.AIAgentStep;
  const intents = await agent.afterPromptStep!({ agentName: 'agentProvaDecision', agentProject: 102021, agentFolder: 'agentProvaDecision', agentDescription: 'x', visibility: 'public' }, context(), parent, step, 3);
  const add = intents.find((item): item is mls.msg.AgentIntentAddStep => item.type === 'add-step');
  assert.equal((add?.step as mls.msg.AIResultStep).result, JSON.stringify(reply));
  const update = intents.find((item): item is mls.msg.AgentIntentUpdateStatus => item.type === 'update-status');
  assert.equal(update?.status, 'completed');
  assert.match(update?.traceMsg ?? '', /answers\[0\]\.index=1/u);
});
