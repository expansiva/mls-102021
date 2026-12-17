/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.ts" enhancement="_blank"/>

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { sha256Hex } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { derivedRulesOf, type EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

export const WRITE_ENDPOINT_NEEDS = 'writeEndpointNeeds';

const STRING_ARRAY = { type: 'array', items: { type: 'string' } } as const;

export const WRITE_ENDPOINT_NEEDS_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['slices'],
  properties: {
    slices: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'purpose', 'filters', 'rules', 'computed', 'interpretations', 'gaps'],
        properties: {
          key: { type: 'string' },
          purpose: { type: 'string' },
          filters: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['param', 'fields', 'how'],
              properties: {
                param: { type: 'string' },
                fields: STRING_ARRAY,
                how: { type: 'string' },
              },
            },
          },
          rules: STRING_ARRAY,
          computed: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['leaf', 'rules', 'from', 'how'],
              properties: {
                leaf: { type: 'string' },
                rules: STRING_ARRAY,
                from: STRING_ARRAY,
                how: { type: 'string' },
              },
            },
          },
          interpretations: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['reading', 'basedOn'],
              properties: {
                reading: { type: 'string' },
                basedOn: STRING_ARRAY,
              },
            },
          },
          gaps: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['what', 'basedOn'],
              properties: {
                what: { type: 'string' },
                basedOn: STRING_ARRAY,
              },
            },
          },
        },
      },
    },
  },
} as const;

export interface EndpointFilterAnswer {
  param: string;
  fields: string[];
  how: string;
}

export interface EndpointComputedAnswer {
  leaf: string;
  rules: string[];
  from: string[];
  how: string;
}

export interface EndpointSliceAnswer {
  key: string;
  purpose: string;
  filters: EndpointFilterAnswer[];
  rules: string[];
  computed: EndpointComputedAnswer[];
  interpretations: Array<{ reading: string; basedOn: string[] }>;
  gaps: Array<{ what: string; basedOn: string[] }>;
}

export interface EndpointAnswer {
  slices: EndpointSliceAnswer[];
}

export interface EndpointFactEntity {
  entityId: string;
  fields: Array<{ path: string; type: string; derived: boolean; values?: string[] }>;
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
  if (!Array.isArray(row.slices)) throw new Error('writeEndpointNeeds requires slices');
  return { slices: row.slices.map((item, index) => readSlice(item, index)) };
}

export function checkEndpointAnswer(route: EndpointRoutePlan, facts: EndpointFacts, answer: EndpointAnswer): string[] {
  const errors: string[] = [];
  const expected = route.requests.map(request => request.needId);
  const seen = new Map<string, number>();
  for (const slice of answer.slices) {
    seen.set(slice.key, (seen.get(slice.key) ?? 0) + 1);
    if (!expected.includes(slice.key)) errors.push(`slice ${slice.key} key: not a request of this route`);
    if ((seen.get(slice.key) ?? 0) > 1) errors.push(`slice ${slice.key} key: repeated`);
  }
  for (const key of expected) {
    if (!seen.has(key)) errors.push(`slice ${key} key: missing`);
  }
  for (const slice of answer.slices) {
    const request = route.requests.find(item => item.needId === slice.key);
    if (!request) continue;
    const filters = request.params.filter(param => param.dest === 'filter').map(param => param.name);
    const named = slice.filters.map(filter => filter.param);
    for (const name of filters) {
      if (!named.includes(name)) errors.push(`slice ${slice.key} filters: parameter ${name} has no entry`);
    }
    for (const filter of slice.filters) {
      if (!filters.includes(filter.param)) errors.push(`slice ${slice.key} filters.param: ${filter.param} is not a filter`);
      for (const field of filter.fields) {
        if (!fieldKnown(facts, request.entity ?? '', field)) errors.push(`slice ${slice.key} filters.fields: ${field} is not a field of the slice`);
      }
      if (!isAscii(filter.how)) errors.push(`slice ${slice.key} filters.how: text is not English ASCII`);
    }
    for (const ruleId of slice.rules) {
      if (!(request.candidateRules ?? []).includes(ruleId)) errors.push(`slice ${slice.key} rules: ${ruleId} is not a candidate`);
    }
    for (const computed of slice.computed) {
      if (!request.wants.includes(computed.leaf)) errors.push(`slice ${slice.key} computed.leaf: ${computed.leaf} is not in wants`);
      if (isDerivedLeaf(facts, request.entity ?? '', computed.leaf)) errors.push(`slice ${slice.key} computed.leaf: ${computed.leaf} is derived by an L4 rule`);
      if (computed.from.length === 0 || computed.from.some(item => item.trim() === '')) errors.push(`slice ${slice.key} computed.from: empty`);
      if (!isAscii(computed.how)) errors.push(`slice ${slice.key} computed.how: text is not English ASCII`);
    }
    for (const row of slice.interpretations) {
      if (row.basedOn.length === 0 || row.basedOn.some(item => item.trim() === '')) errors.push(`slice ${slice.key} interpretations.basedOn: empty`);
      if (!isAscii(row.reading)) errors.push(`slice ${slice.key} interpretations.reading: text is not English ASCII`);
    }
    for (const gap of slice.gaps) {
      if (gap.basedOn.length === 0 || gap.basedOn.some(item => item.trim() === '')) errors.push(`slice ${slice.key} gaps.basedOn: empty`);
      for (const name of gap.basedOn) {
        if (name.trim() !== '' && citedInL4(facts, name)) {
          errors.push(`slice ${slice.key} gaps.basedOn: ${name} exists in the L4; a reading the L4 leaves open goes to interpretations`);
        }
      }
      if (!isAscii(gap.what)) errors.push(`slice ${slice.key} gaps.what: text is not English ASCII`);
    }
    if (!isAscii(slice.purpose)) errors.push(`slice ${slice.key} purpose: text is not English ASCII`);
  }
  return errors;
}

/** Reuse key: the route contract and the L4 of every entity of the module. */
export async function endpointSignature(route: EndpointRoutePlan, inventory: ModuleInventory): Promise<string> {
  const facts = endpointFacts(inventory);
  const l4 = facts.entities.map(entity => ({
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
    input: routeInput(route),
    output: routeOutput(route),
    access: route.access,
    rules: [...new Set(route.requests.flatMap(request => request.rules))].sort((a, b) => a.localeCompare(b, 'en')),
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

/** A gap name the L4 already has: an entity id, a port or port function, or a stored field path. A derived field is not stored. */
function citedInL4(facts: EndpointFacts, name: string): boolean {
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

function fieldKnown(facts: EndpointFacts, entityId: string, field: string): boolean {
  const entity = facts.entities.find(item => item.entityId === entityId);
  if (!entity) return false;
  const owners = [entity, ...entity.references.map(ref => facts.entities.find(item => item.entityId === ref.to)).filter((item): item is EndpointFactEntity => Boolean(item))];
  return owners.some(owner => owner.fields.some(item => item.path === field || item.path.endsWith(`.${field}`) || field.endsWith(`.${item.path}`)));
}

function isDerivedLeaf(facts: EndpointFacts, entityId: string, leaf: string): boolean {
  const name = leaf.replaceAll('[]', '').split('.').pop() ?? leaf;
  const entity = facts.entities.find(item => item.entityId === entityId);
  const field = entity?.fields.find(item => item.path === name || item.path.endsWith(`.${name}`));
  if (!field) return false;
  return (facts.derivedRules.get(`${entityId}.${field.path}`) ?? []).length > 0;
}

function isAscii(text: string): boolean {
  return /^[\u0000-\u007F]*$/u.test(text);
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

function readSlice(value: unknown, index: number): EndpointSliceAnswer {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`slices ${index} must be an object`);
  const row = value as Record<string, unknown>;
  if (!Array.isArray(row.filters) || !Array.isArray(row.rules) || !Array.isArray(row.computed) || !Array.isArray(row.interpretations) || !Array.isArray(row.gaps)) {
    throw new Error(`slices ${index} requires filters, rules, computed, interpretations and gaps`);
  }
  return {
    key: String(row.key ?? ''),
    purpose: String(row.purpose ?? ''),
    filters: row.filters.map((item, itemIndex) => readFilter(item, index, itemIndex)),
    rules: strings(row.rules),
    computed: row.computed.map((item, itemIndex) => readComputed(item, index, itemIndex)),
    interpretations: row.interpretations.map((item, itemIndex) => {
      const read = readBased(item, index, 'interpretations', itemIndex);
      return { reading: read.reading, basedOn: read.basedOn };
    }),
    gaps: row.gaps.map((item, itemIndex) => {
      const read = readBased(item, index, 'gaps', itemIndex);
      return { what: read.what, basedOn: read.basedOn };
    }),
  };
}

function readFilter(value: unknown, index: number, itemIndex: number): EndpointFilterAnswer {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`slices ${index} filters ${itemIndex} must be an object`);
  const row = value as Record<string, unknown>;
  return { param: String(row.param ?? ''), fields: strings(row.fields), how: String(row.how ?? '') };
}

function readComputed(value: unknown, index: number, itemIndex: number): EndpointComputedAnswer {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`slices ${index} computed ${itemIndex} must be an object`);
  const row = value as Record<string, unknown>;
  return { leaf: String(row.leaf ?? ''), rules: strings(row.rules), from: strings(row.from), how: String(row.how ?? '') };
}

function readBased(value: unknown, index: number, label: string, itemIndex: number): { reading: string; basedOn: string[]; what: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`slices ${index} ${label} ${itemIndex} must be an object`);
  const row = value as Record<string, unknown>;
  return {
    reading: String(row.reading ?? ''),
    what: String(row.what ?? ''),
    basedOn: strings(row.basedOn),
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
