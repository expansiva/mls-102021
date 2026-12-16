/// <mls fileReference="_102021_/l2/agentDefsL1/defsAlias.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFS_MODEL_MARKER, requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';

test('requireDefsSystemPrompt names the agent when the marker is missing', () => {
  assert.throws(
    () => requireDefsSystemPrompt('agentDefsL1', 'a'),
    /agentDefsL1: systemPrompt must start with the modelType marker/u,
  );
});

test('requireDefsSystemPrompt accepts a prompt that starts with its marker', () => {
  requireDefsSystemPrompt('agentDefsL1', `${DEFS_MODEL_MARKER}\nrest`);
});
