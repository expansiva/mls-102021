/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.ts" enhancement="_blank"/>

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { entitiesOfRule } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/routeScope.js';
import { sha256Hex } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { derivedRulesOf, type EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';

export const WRITE_ENDPOINT_NEEDS = 'writeEndpointNeeds';

const STRING_ARRAY = { type: 'array', items: { type: 'string' } } as const;

export const WRITE_ENDPOINT_NEEDS_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['needs', 'gaps'],
  properties: {
    needs: { ...STRING_ARRAY, description: 'Business needs of this route, one English sentence each: where each input comes from and what comes back. The use case stage reads them to choose and write use cases; the route materializer reads them as a hint.' },
    gaps: {
      type: 'array',
      description: 'L4 data this route needs that the L4 does not give. Each item becomes an open suggestion in Improve. [] when there is none.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['what', 'basedOn'],
        properties: {
          what: { type: 'string', description: 'What is missing from the L4, in English without accents.' },
          basedOn: { ...STRING_ARRAY, description: 'The names this gap is about. None of them exists in the L4.' },
        },
      },
    },
  },
} as const;

/** A name the L4 does not have. `what` says what is missing; `basedOn` cites that name. */
export interface EndpointGapAnswer {
  what: string;
  basedOn: string[];
}

export interface EndpointAnswer {
  needs: string[];
  gaps: EndpointGapAnswer[];
}

export interface EndpointFactEntity {
  entityId: string;
  fields: Array<{ path: string; type: string; derived: boolean; values?: string[]; collection?: true }>;
  ruleIds: string[];
  references: Array<{ field: string; to: string }>;
}

export interface EndpointFacts {
  entities: EndpointFactEntity[];
  /** Rule ids of a derived field, keyed `entityId.fieldPath`. */
  derivedRules: ReadonlyMap<string, readonly string[]>;
  /** `artifactId` of each stage-2 `l1Port`. */
  portNames: string[];
  /** `name` of each function of those ports. */
  portFunctions: string[];
}

export function endpointFacts(inventory: ModuleInventory, stage1: readonly StageUsecaseSourceFile[] = [], stage2: readonly StageUsecaseSourceFile[] = []): EndpointFacts {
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
    derivedRules: derivedRulesOf(stage1, stage2),
    ...portsOf(stage2),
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
  if (!Array.isArray(row.needs) || !Array.isArray(row.gaps)) throw new Error('writeEndpointNeeds requires needs and gaps');
  return {
    needs: row.needs.map((item, index) => {
      if (typeof item !== 'string') throw new Error(`needs ${index} must be a string`);
      return item;
    }),
    gaps: row.gaps.map((item, index) => readGap(item, index)),
  };
}

/**
 * Form only. `functionName` is the name the code wrote; it must be `route` with `.` replaced by `_`.
 * When omitted, the check uses that name, so a caller that has not written the def yet does not fail it.
 */
export function checkEndpointAnswer(route: EndpointRoutePlan, facts: EndpointFacts, answer: EndpointAnswer, functionName = route.routeId.replaceAll('.', '_')): string[] {
  const errors: string[] = [];
  if (functionName !== route.routeId.replaceAll('.', '_')) errors.push('function: must be the route with dots replaced by underscores');
  if (answer.needs.length === 0) errors.push('needs: at least one sentence');
  answer.needs.forEach((sentence, index) => {
    if (sentence.trim() === '') errors.push(`needs ${index}: empty sentence`);
  });
  const askedByL2 = l2AskedNames([route]);
  answer.gaps.forEach((gap, index) => {
    if (gap.basedOn.length === 0 || gap.basedOn.some(item => item.trim() === '')) errors.push(`gaps ${index} basedOn: empty`);
    for (const name of gap.basedOn) {
      if (name.trim() === '') continue;
      if (askedByL2.has(name)) {
        errors.push(`gaps ${index} basedOn: ${name} is a name the L2 contract asks for, not L4 data; name the L4 data that is missing`);
        continue;
      }
      if (l1PortBasedOn(facts, name)) {
        errors.push(`gaps ${index} basedOn: ${name} is a port of the L1, not L4 data; use the port functions listed`);
        continue;
      }
      if (citedInL4(facts, name)) errors.push(`gaps ${index} basedOn: ${name} exists in the L4`);
    }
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
  return sha256Hex(stable(contract));
}

function routeInput(route: EndpointRoutePlan): string[] {
  const first = route.requests[0];
  return (first?.params ?? []).map(param => `${param.name}:${param.type}:${param.from}`).sort((a, b) => a.localeCompare(b, 'en'));
}

function routeOutput(route: EndpointRoutePlan): string[] {
  return [...new Set(route.requests.flatMap(request => request.wants))].sort((a, b) => a.localeCompare(b, 'en'));
}

/** `<Port>.<rest>`, where `<Port>` is a stage-2 port. A missing port function is not L4 data. */
export function l1PortBasedOn(facts: EndpointFacts, name: string): boolean {
  const dot = name.indexOf('.');
  if (dot <= 0 || dot === name.length - 1) return false;
  return facts.portNames.includes(name.slice(0, dot));
}

/** Output leaves of these routes, plus the last segment of each path. That segment is the name the L2 contract asks for. */
export function l2AskedNames(routes: readonly EndpointRoutePlan[]): Set<string> {
  const names = new Set<string>();
  for (const route of routes) {
    for (const request of route.requests) {
      for (const want of request.wants) {
        const path = want.trim();
        if (path === '') continue;
        names.add(path);
        const leaf = path.split('.').pop()?.replace(/\[\]$/u, '') ?? '';
        if (leaf !== '') names.add(leaf);
      }
    }
  }
  return names;
}

/** A gap name the L4 already has: an entity id, a port or port function, or a stored field path. A derived field is not stored. */
export function citedInL4(facts: EndpointFacts, name: string): boolean {
  if (facts.entities.some(entity => entity.entityId === name)) return true;
  if (facts.portNames.includes(name) || facts.portFunctions.includes(name)) return true;
  for (const entity of facts.entities) {
    for (const field of entity.fields) {
      if (field.derived) continue;
      if (name === field.path || name === `${entity.entityId}.${field.path}`) return true;
    }
  }
  return false;
}

function portsOf(files: readonly StageUsecaseSourceFile[]): { portNames: string[]; portFunctions: string[] } {
  const portNames: string[] = [];
  const portFunctions: string[] = [];
  for (const file of files) {
    const value = parseDefinition(file.text);
    if (!value || value.artifactType !== 'l1Port') continue;
    if (typeof value.artifactId === 'string' && value.artifactId !== '') portNames.push(value.artifactId);
    const data = value.data && typeof value.data === 'object' && !Array.isArray(value.data) ? value.data as Record<string, unknown> : {};
    const functions = Array.isArray(data.functions) ? data.functions : [];
    for (const item of functions) {
      const fn = item && typeof item === 'object' && !Array.isArray(item) ? item as Record<string, unknown> : {};
      if (typeof fn.name === 'string' && fn.name !== '') portFunctions.push(fn.name);
    }
  }
  portNames.sort((a, b) => a.localeCompare(b, 'en'));
  portFunctions.sort((a, b) => a.localeCompare(b, 'en'));
  return { portNames, portFunctions };
}

function parseDefinition(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1)) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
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

function readGap(value: unknown, index: number): EndpointGapAnswer {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`gaps ${index} must be an object`);
  const row = value as Record<string, unknown>;
  if (typeof row.what !== 'string') throw new Error(`gaps ${index} what must be a string`);
  if (!Array.isArray(row.basedOn) || row.basedOn.some(item => typeof item !== 'string')) throw new Error(`gaps ${index} basedOn must be an array of strings`);
  return { what: row.what, basedOn: row.basedOn };
}
