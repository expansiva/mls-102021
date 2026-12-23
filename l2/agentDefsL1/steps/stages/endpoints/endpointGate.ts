/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.ts" enhancement="_blank"/>

import { pageOperations, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { entitiesOfRule } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/routeScope.js';
import { sha256Hex } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import type { EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';

export const WRITE_ENDPOINT_NEEDS = 'writeEndpointNeeds';

const STRING_ARRAY = { type: 'array', items: { type: 'string' } } as const;

export const WRITE_ENDPOINT_NEEDS_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['needs'],
  properties: {
    needs: { ...STRING_ARRAY, description: 'Business needs of this route, one English sentence each: where each input comes from and what comes back. The use case stage reads them to choose and write use cases; the route materializer reads them as a hint.' },
  },
} as const;

export interface EndpointAnswer {
  needs: string[];
}

export interface EndpointFactEntity {
  entityId: string;
  fields: Array<{ path: string; type: string; derived: boolean; values?: string[]; collection?: true }>;
  ruleIds: string[];
  references: Array<{ field: string; to: string }>;
}

export interface EndpointFacts {
  entities: EndpointFactEntity[];
}

export function endpointFacts(inventory: ModuleInventory): EndpointFacts {
  return {
    entities: inventory.entities.map(entity => ({
      entityId: entity.entityId,
      fields: entity.fields.map(field => ({
        path: field.path,
        type: field.type,
        derived: field.derived,
        ...(field.values ? { values: [...field.values] } : {}),
        ...(field.collection === true ? { collection: true as const } : {}),
      })).sort((a, b) => a.path.localeCompare(b.path, 'en')),
      ruleIds: [...entity.ruleIds].sort((a, b) => a.localeCompare(b, 'en')),
      references: entity.references.map(ref => ({ field: ref.field, to: ref.to })).sort((a, b) => a.field.localeCompare(b.field, 'en')),
    })).sort((a, b) => a.entityId.localeCompare(b.entityId, 'en')),
  };
}

/** The host puts the tool call in `interaction.payload[0]`. */
export function parseEndpointAnswer(payload: unknown): EndpointAnswer {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (root.type === 'flexible' && flexible?.toolName !== WRITE_ENDPOINT_NEEDS) throw new Error(`expected tool ${WRITE_ENDPOINT_NEEDS}`);
  if (!Array.isArray(row.needs)) throw new Error('writeEndpointNeeds requires needs');
  return {
    needs: row.needs.map((item, index) => {
      if (typeof item !== 'string') throw new Error(`needs ${index} must be a string`);
      return item;
    }),
  };
}

/**
 * Form only. `functionName` is the name the code wrote; it must be `route` with `.` replaced by `_`.
 * When omitted, the check uses that name, so a caller that has not written the def yet does not fail it.
 */
export function checkEndpointAnswer(route: EndpointRoutePlan, answer: EndpointAnswer, functionName = route.routeId.replaceAll('.', '_')): string[] {
  const errors: string[] = [];
  if (functionName !== route.routeId.replaceAll('.', '_')) errors.push('function: must be the route with dots replaced by underscores');
  if (answer.needs.length === 0) errors.push('needs: at least one sentence');
  answer.needs.forEach((sentence, index) => {
    if (sentence.trim() === '') errors.push(`needs ${index}: empty sentence`);
  });
  return errors;
}

/** Shape of the answer a reused row stands for. A row of another shape is never reused: its prose is not in the def. */
export const ENDPOINT_FORMAT = 'needs-prose';

/**
 * Reuse key: the answer format, the route contract and the L4 of the entities the route uses.
 * `scope` names those entities (see `routeEntityScopes`); the entities of the route's own rules always count.
 * Without `scope`, every entity of the module counts.
 */
export async function endpointSignature(route: EndpointRoutePlan, inventory: ModuleInventory, format: string = ENDPOINT_FORMAT, scope?: readonly string[]): Promise<string> {
  const facts = endpointFacts(inventory);
  const rules = [...new Set(route.requests.flatMap(request => request.rules))].sort((a, b) => a.localeCompare(b, 'en'));
  const used = scope ? new Set([...scope, ...rules.flatMap(rule => entitiesOfRule(inventory, rule))]) : undefined;
  const l4 = facts.entities.filter(entity => !used || used.has(entity.entityId)).map(entity => ({
    entityId: entity.entityId,
    fields: entity.fields.map(field => ({
      path: field.path,
      type: field.type,
      derived: field.derived,
      ...(field.values ? { values: field.values } : {}),
    })),
    ruleIds: entity.ruleIds,
  }));
  const contract = {
    format,
    input: routeInput(route),
    output: routeOutput(route),
    access: route.access,
    rules,
    l4,
  };
  const operations = pageOperations(inventory, route.pageId);
  return sha256Hex(stable(operations.length ? { ...contract, operations } : contract));
}

function routeInput(route: EndpointRoutePlan): string[] {
  const first = route.requests[0];
  return (first?.params ?? []).map(param => `${param.name}:${param.type}:${param.from}`).sort((a, b) => a.localeCompare(b, 'en'));
}

function routeOutput(route: EndpointRoutePlan): string[] {
  return [...new Set(route.requests.flatMap(request => request.wants))].sort((a, b) => a.localeCompare(b, 'en'));
}

function stable(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (!value || typeof value !== 'object') return value;
  const row = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(row).sort((a, b) => a.localeCompare(b, 'en'))) out[key] = sortValue(row[key]);
  return out;
}
