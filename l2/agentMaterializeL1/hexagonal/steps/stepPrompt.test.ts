/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadStepPrompt, stepPrompt, stepPromptRef, useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

const FOLDER = 'stepPromptFixture';

void test('stepPrompt throws until the folder is loaded', () => {
  useStepPrompt(FOLDER, null);
  assert.throws(() => stepPrompt(FOLDER), /the prompt of stepPromptFixture was not loaded/);
});

void test('loadStepPrompt reads through the given stor reader and keeps the text', async () => {
  useStepPrompt(FOLDER, null);
  const ref = stepPromptRef(FOLDER);
  let calls = 0;
  const read = async (asked: string): Promise<string | null> => {
    calls += 1;
    assert.equal(asked, ref);
    return '<!-- modelType: code -->\nbody\n';
  };
  const first = await loadStepPrompt(FOLDER, read);
  const second = await loadStepPrompt(FOLDER, read);
  assert.equal(first, '<!-- modelType: code -->\nbody\n');
  assert.equal(second, first);
  assert.equal(calls, 1);
  assert.equal(stepPrompt(FOLDER), first);
  useStepPrompt(FOLDER, null);
  assert.throws(() => stepPrompt(FOLDER), /was not loaded/);
});

void test('loadStepPrompt names the missing ref', async () => {
  useStepPrompt(FOLDER, null);
  const ref = stepPromptRef(FOLDER);
  await assert.rejects(loadStepPrompt(FOLDER, async () => null), new Error(`M12_PROMPT_MISSING: ${ref}`));
});
