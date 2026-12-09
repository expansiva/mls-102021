/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/prompt.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const prompt = readFileSync(new URL('./prompt.md', import.meta.url), 'utf8');

/** The derived-field bullet, from its start through the sentence kept from s3b. */
const bullet = (): string => {
  const start = prompt.indexOf('- A field the l4 ontology marks `derived`');
  const end = prompt.indexOf('- A list usecase returns', start);
  assert.ok(start >= 0 && end > start, 'the derived-field bullet is in the prompt');
  return prompt.slice(start, end);
};

void test('d1_455 s1: a text search trims the term', () => {
  assert.match(prompt, /a case-insensitive "contains" that also ignores accents and surrounding spaces \(the term is trimmed\)/u);
  const requests = readFileSync(new URL('../requests50/prompt.md', import.meta.url), 'utf8');
  assert.match(requests, /a case-insensitive "contains" that also ignores accents and surrounding spaces \(the term is trimmed\)/u);
});

void test('d1_398 s3: a read usecase returns a derived field as stored and calculates only to check a rule', () => {
  const text = bullet();
  assert.match(text, /returned by a read usecase as the record stores it/u);
  assert.match(text, /Calculate it only when the usecase needs the value to check a rule and has the port of the records the description cites/u);
  assert.ok(text.includes('Fields the system fills in this entity') && text.includes('lists is not one'));
  assert.equal(/every time it is returned/u.test(text), false);
  assert.equal(/\b(mesa|comanda|disponivel|tab|orden|entreg|github|repoHost|repository|bots)\b/iu.test(text), false);
});
