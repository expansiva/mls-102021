/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/toolDescriptions.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { WRITE_ENDPOINT_NEEDS_PARAMETERS } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';
import { WRITE_BUSINESS_CASES_PARAMETERS } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/businessCases.js';
import { WRITE_STAGE_USECASE_PARAMETERS } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { ANSWER_SCHEMA as adapterSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';
import { ANSWER_SCHEMA as usecaseSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';
import { ANSWER_SCHEMA as derivedSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derivedPackage.js';
import { ANSWER_SCHEMA as routeSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/package.js';
import { ANSWER_SCHEMA as seedSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';

const TOOLS: ReadonlyArray<{ name: string; schema: unknown }> = [
  { name: 'writeEndpointNeeds', schema: WRITE_ENDPOINT_NEEDS_PARAMETERS },
  { name: 'writeBusinessCases', schema: WRITE_BUSINESS_CASES_PARAMETERS },
  { name: 'writeStageUsecase', schema: WRITE_STAGE_USECASE_PARAMETERS },
  { name: 'answerMethod', schema: adapterSchema },
  { name: 'writeUsecase', schema: usecaseSchema },
  { name: 'writeDerived', schema: derivedSchema },
  { name: 'writeRoute', schema: routeSchema },
  { name: 'writeSeed', schema: seedSchema },
];

/** Property paths whose schema has no non-empty `description`. Walks `properties`, `items`, `anyOf`, `oneOf` and `allOf`. */
export function undescribedProperties(node: unknown, prefix = ''): string[] {
  if (!node || typeof node !== 'object') return [];
  const schema = node as Record<string, unknown>;
  const missing: string[] = [];
  const properties = schema.properties;
  if (properties && typeof properties === 'object' && !Array.isArray(properties)) {
    for (const [name, child] of Object.entries(properties)) {
      const path = prefix ? `${prefix}.${name}` : name;
      const description = child && typeof child === 'object' && !Array.isArray(child)
        ? (child as Record<string, unknown>).description
        : undefined;
      if (typeof description !== 'string' || description.trim() === '') missing.push(path);
      missing.push(...undescribedProperties(child, path));
    }
  }
  const items = schema.items;
  if (Array.isArray(items)) {
    for (const item of items) missing.push(...undescribedProperties(item, prefix));
  } else if (items) {
    missing.push(...undescribedProperties(items, prefix));
  }
  for (const key of ['anyOf', 'oneOf', 'allOf'] as const) {
    const branch = schema[key];
    if (!Array.isArray(branch)) continue;
    for (const item of branch) missing.push(...undescribedProperties(item, prefix));
  }
  return missing;
}

test('every property of the eight L1 tool schemas has a description', () => {
  const missing = TOOLS.flatMap(({ name, schema }) => undescribedProperties(schema).map(path => `${name}.${path}`));
  assert.deepEqual(missing, [], missing.join('\n'));
});

test('the walker lists a property that has no description', () => {
  assert.deepEqual(undescribedProperties({ type: 'object', properties: { a: { type: 'string' } } }), ['a']);
});
