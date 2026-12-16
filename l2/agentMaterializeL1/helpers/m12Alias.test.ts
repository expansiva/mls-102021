/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12Alias.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { M12_MODEL_MARKER, requireM12SystemPrompt } from '/_102021_/l2/agentMaterializeL1/helpers/m12Alias.js';

test('requireM12SystemPrompt names the agent when the marker is missing', () => {
  assert.throws(
    () => requireM12SystemPrompt('agentMaterializeL1', 'a'),
    /agentMaterializeL1: systemPrompt must start with the modelType marker/u,
  );
});

test('requireM12SystemPrompt accepts a prompt that starts with the code marker', () => {
  requireM12SystemPrompt('agentMaterializeL1', `${M12_MODEL_MARKER}\nrest`);
});
