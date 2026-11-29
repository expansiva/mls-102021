/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/externalOptional.test.ts" enhancement="_blank"/>

// d1_357 s1 (B): an object field the l4 does not require is optional in the type of an entity kept outside the module too; its required fields stay required inside it, the other fields of an external entity are typed as before.

import assert from 'node:assert/strict';
import test from 'node:test';

import { emitDomain } from '/_102021_/l2/agentMaterializeL1/emitters/emit.js';
import { domainOptionalPaths } from '/_102021_/l2/agentMaterializeL1/emitters/domainOptional.js';
import type { M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';

function entity(storageTarget: string): M1Definition {
  return {
    schemaVersion: '2026-09-24-d1-definition-v2', artifactType: 'domainEntity', artifactId: 'telegramDeliveryStatus', moduleName: 'telegram', status: 'pending', dependencies: [],
    data: { entityId: 'TelegramDeliveryStatus', storageTarget, fields: [
      { name: 'deliveryAddressRegistered', type: 'boolean' }, { name: 'waitingMessageCount', type: 'integer' }, { name: 'note', type: 'text' },
      { name: 'lastDeliveryError', type: 'object' }, { name: 'lastDeliveryError.message', type: 'text' }, { name: 'lastDeliveryError.occurredAt', type: 'timestamp' },
    ] },
  } as unknown as M1Definition;
}

const ONTOLOGY = `export const x = ${JSON.stringify({ record: { fields: {
  deliveryAddressRegistered: { type: 'boolean', required: true }, waitingMessageCount: { type: 'integer', required: true }, note: { type: 'text' },
  lastDeliveryError: { type: 'object', fields: { message: { type: 'text', required: true }, occurredAt: { type: 'timestamp', required: true } } },
} } })} as const;\n`;

void test('an external entity: the object the l4 does not require is optional, with its required fields required inside it; a leaf the l4 does not require is typed as before', () => {
  const optional = domainOptionalPaths(entity('external'), ONTOLOGY);
  assert.deepEqual([...optional ?? []], ['lastDeliveryError']);
  const source = emitDomain(entity('external'), '_102047_/l1/telegram/layer_3_domain/entities/telegramDeliveryStatus.ts', optional ?? new Set()).source;
  assert.match(source, /lastDeliveryError\?: \{\n    message: string;\n    occurredAt: string;\n  \};/u);
  assert.match(source, /note: string;/u, 'a leaf keeps being required: only the object is');
  assert.match(source, /deliveryAddressRegistered: boolean;/u);
});

void test('an object the l4 requires stays required, and no l4 source leaves an external entity as before', () => {
  const required = ONTOLOGY.replace('"lastDeliveryError":{"type":"object"', '"lastDeliveryError":{"type":"object","required":true');
  assert.notEqual(required, ONTOLOGY);
  assert.deepEqual([...domainOptionalPaths(entity('external'), required) ?? []], []);
  assert.deepEqual([...domainOptionalPaths(entity('external'), null) ?? []], []);
});

void test('the entities the module stores and the platform ones are not read by this rule', () => {
  assert.deepEqual([...domainOptionalPaths(entity('moduleDatabase'), ONTOLOGY) ?? []].sort(), ['lastDeliveryError', 'note']);
});
