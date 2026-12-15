/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/needs.ts" enhancement="_blank"/>

import { L1_DEFS_SCHEMA_VERSION, type L1EndpointFile, type L1Gap, type L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import type { InventoryEntity, InventoryRoute, ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildRoutePackage, renderRoutePackage, type RoutePackage } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';

/** The hexagonal note of this step. There is no fase-3 text of its own; this is the usecase prompt of agentMaterializeL1 (`steps/usecases40/prompt.md`), shortened to the rule the needs call must keep. */
export const HEXAGONAL_SOURCE = 'agentMaterializeL1/steps/usecases40/prompt.md';

export const HEXAGONAL_TEXT = [
  'A hexagonal backend: the endpoint states the need, the use case applies the rules, and only a port function reads or writes.',
  'Derived fields are calculated and never written. A name that is not in the L4 or in a port function is a gap, not an invention.',
].join(' ');

export const WRITE_NEEDS = 'writeNeeds';

export const WRITE_NEEDS_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['needs', 'gaps'],
  properties: {
    needs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['needId', 'purpose', 'params', 'wants', 'writes', 'rules'],
        properties: {
          needId: { type: 'string' },
          purpose: { type: 'string' },
          params: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'type', 'from'],
              properties: {
                name: { type: 'string' },
                type: { type: 'string' },
                from: { type: 'string' },
              },
            },
          },
          wants: { type: 'array', items: { type: 'string' } },
          writes: { type: 'boolean' },
          rules: { type: 'array', items: { type: 'string' } },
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
          basedOn: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
} as const;

export interface PortFunction {
  port: string;
  name: string;
  input: string;
  output: string;
  description: string;
}

export interface NeedsFacts {
  inputLeaves: string[];
  outputLeaves: string[];
  derived: string[];
  known: string[];
}

/** The model writes `what` and `basedOn`. The code stamps `cause`: the `l4Gap.` family the Improve report already uses, named by the first thing the model could not place. */
export function stampGapCause(gap: { what: string; basedOn: string[] }): L1Gap {
  const basis = gap.basedOn.filter(item => item.length > 0);
  return {
    what: gap.what,
    basedOn: basis,
    cause: basis.length ? `l4Gap.${basis[0]}` : 'l4Gap.unplaced',
  };
}

export function routeReuseKey(contractText: string, l4Text: string): string {
  return `${packageHash(contractText)}:${packageHash(l4Text)}`;
}

/** Package of one route with an empty catalog, plus the whole L4, the port functions and the hexagonal note. */
export function renderNeedsPackage(inventory: ModuleInventory, routeId: string, l4Text: string, ports: readonly PortFunction[]): string {
  const pack = buildRoutePackage(inventory, routeId, []);
  const lines = [renderRoutePackage(pack)];
  const catalogAt = lines[0].indexOf('# Available use cases');
  const withoutCatalog = catalogAt >= 0 ? lines[0].slice(0, catalogAt).trimEnd() : lines[0];
  return [
    withoutCatalog,
    '# L4 of the module',
    l4Text.trim(),
    '# Port functions',
    ports.length ? ports.map(port => `${port.port}.${port.name} (${port.input}) -> ${port.output}: ${port.description}`).join('\n') : '(none)',
    '# Hexagonal',
    `${HEXAGONAL_SOURCE}: ${HEXAGONAL_TEXT}`,
  ].join('\n');
}

export function needsFacts(inventory: ModuleInventory, route: InventoryRoute, ports: readonly PortFunction[]): NeedsFacts {
  const known = new Set<string>();
  const derived: string[] = [];
  for (const entity of inventory.entities) {
    known.add(entity.entityId);
    if (entityRole(entity)) known.add(entityRole(entity));
    for (const field of entity.fields) {
      known.add(field.path);
      known.add(field.path.split('.').pop() ?? field.path);
      if (field.derived) derived.push(field.path);
    }
    for (const ruleId of entity.ruleIds) known.add(ruleId);
  }
  for (const rule of inventory.rules) known.add(rule.ruleId);
  for (const port of ports) known.add(port.name);
  return {
    inputLeaves: typeLeaves(route.route.input, route),
    outputLeaves: typeLeaves(route.route.output, route),
    derived,
    known: [...known],
  };
}

function entityRole(entity: InventoryEntity & { roleTag?: string }): string {
  return typeof entity.roleTag === 'string' ? entity.roleTag : '';
}

export function checkNeeds(facts: NeedsFacts, needs: readonly L1Need[]): string[] {
  const errors: string[] = [];
  const known = new Set(facts.known);
  const ids = new Set(needs.map(item => item.needId));
  const froms = needs.flatMap(item => item.params.map(param => param.from));
  for (const leaf of facts.inputLeaves) {
    const token = `input.${leaf}`;
    if (!froms.some(from => from === token || from.endsWith(`.${leaf}`))) errors.push(`input ${leaf} has no params destination`);
  }
  const wants = new Set(needs.flatMap(item => item.wants));
  for (const leaf of facts.outputLeaves) {
    if (!wants.has(leaf) && ![...wants].some(item => item.endsWith(`.${leaf}`))) errors.push(`output ${leaf} is not in wants`);
  }
  for (const need of needs) {
    for (const param of need.params) {
      if (!known.has(param.name) && !known.has(param.name.split('.').pop() ?? param.name)) errors.push(`name ${param.name} is not in the L4 or a port`);
      if (need.writes && facts.derived.some(path => path === param.name || path.endsWith(`.${param.name}`))) {
        errors.push(`derived ${param.name} is a write parameter`);
      }
      const needFrom = /^([A-Za-z_][\w]*)\.([A-Za-z_][\w.]*)$/u.exec(param.from);
      if (needFrom && !param.from.startsWith('input.') && !param.from.startsWith('session.')) {
        if (!ids.has(needFrom[1] ?? '')) errors.push(`from ${param.from} points at a need that does not exist`);
      }
    }
    for (const want of need.wants) {
      if (facts.outputLeaves.includes(want)) continue;
      if (!known.has(want) && !known.has(want.split('.').pop() ?? want)) errors.push(`name ${want} is not in the L4 or a port`);
    }
    for (const ruleId of need.rules) {
      if (!known.has(ruleId)) errors.push(`name ${ruleId} is not in the L4 or a port`);
    }
  }
  return errors;
}

export function endpointFile(page: string, contract: string, routes: L1EndpointFile['routes']): L1EndpointFile {
  const file: L1EndpointFile = {
    artifactType: 'l1Endpoint',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    page,
    contract,
    routes,
  };
  const errors = validateL1Endpoint(file);
  if (errors.length) throw new Error(`l1Endpoint is not valid: ${errors.join('; ')}`);
  return file;
}

export function renderEndpoint(file: L1EndpointFile): string {
  return `export const definition = ${JSON.stringify(file, null, 2)} as const;\n`;
}

export function parseWriteNeeds(payload: unknown): { needs: L1Need[]; gaps: Array<{ what: string; basedOn: string[] }> } {
  const root = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (root.type === 'flexible' && flexible?.toolName !== WRITE_NEEDS) throw new Error(`expected tool ${WRITE_NEEDS}`);
  if (!Array.isArray(row.needs) || !Array.isArray(row.gaps)) throw new Error('writeNeeds requires needs and gaps');
  const needs = row.needs.map((item, index) => readNeed(item, index));
  const gaps = row.gaps.map((item, index) => readGap(item, index));
  return { needs, gaps };
}

function readNeed(value: unknown, index: number): L1Need {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`needs ${index} must be an object`);
  const row = value as Record<string, unknown>;
  if (!Array.isArray(row.params)) throw new Error(`needs ${index} params must be an array`);
  return {
    needId: String(row.needId ?? ''),
    purpose: String(row.purpose ?? ''),
    params: row.params.map(param => {
      const item = param && typeof param === 'object' ? param as Record<string, unknown> : {};
      return { name: String(item.name ?? ''), type: String(item.type ?? ''), from: String(item.from ?? '') };
    }),
    wants: Array.isArray(row.wants) ? row.wants.filter((item): item is string => typeof item === 'string') : [],
    writes: row.writes === true,
    rules: Array.isArray(row.rules) ? row.rules.filter((item): item is string => typeof item === 'string') : [],
  };
}

function readGap(value: unknown, index: number): { what: string; basedOn: string[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`gaps ${index} must be an object`);
  const row = value as Record<string, unknown>;
  return {
    what: String(row.what ?? ''),
    basedOn: Array.isArray(row.basedOn) ? row.basedOn.filter((item): item is string => typeof item === 'string') : [],
  };
}

function typeLeaves(text: string, route: InventoryRoute): string[] {
  const source = text.trim();
  if (!source || source === 'void') return [];
  const iface = route.projections.find(item => item.name === source);
  const body = iface?.body ?? source;
  return objectLeaves(body);
}

function objectLeaves(body: string): string[] {
  const leaves: string[] = [];
  const seen = new Set<string>();
  const pair = /([A-Za-z_][\w]*)\s*:/gu;
  let match = pair.exec(body);
  while (match) {
    const name = match[1] ?? '';
    if (name && !seen.has(name)) {
      seen.add(name);
      leaves.push(name);
    }
    match = pair.exec(body);
  }
  return leaves;
}

export function packageShowsNoCatalog(text: string): boolean {
  return !text.includes('# Available use cases') && !text.includes('# Catalog');
}

export type { RoutePackage };
