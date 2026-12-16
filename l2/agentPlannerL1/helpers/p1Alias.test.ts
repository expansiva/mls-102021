/// <mls fileReference="_102021_/l2/agentPlannerL1/helpers/p1Alias.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { P1_MODEL_MARKER, requireP1SystemPrompt } from '/_102021_/l2/agentPlannerL1/helpers/p1Alias.js';

test('requireP1SystemPrompt names the agent when the marker is missing', () => {
  assert.throws(
    () => requireP1SystemPrompt('agentPlannerL1', 'a'),
    /agentPlannerL1: systemPrompt must start with the modelType marker/u,
  );
});

test('requireP1SystemPrompt accepts a prompt that starts with its marker', () => {
  requireP1SystemPrompt('agentPlannerL1', `${P1_MODEL_MARKER}\nrest`);
});
