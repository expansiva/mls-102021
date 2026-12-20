/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/decide.ts" enhancement="_blank"/>

import { PORT_HEADER, type PortFunction } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
import type { L1Need, L1NeedComputed } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

export const WRITE_DECISION = 'writeDecision';

/** A gap of step 1, with the route it belongs to. A gap is named `<endpoint>#<n>` (n from 1, in the order of the route). */
export interface DecisionGap {
  endpoint: string;
  what: string;
  basedOn: string[];
}

/** One group of gaps: one cause, the routes it touches, and what is missing. The cause is one name the gaps of step 1 cite. */
export interface GapGroup {
  cause: string;
  routes: string[];
  what: string;
}

/** The causes the model may name: every name some gap of step 1 cites, in order. */
export function gapCauses(gaps: readonly DecisionGap[]): string[] {
  return [...new Set(gaps.flatMap(gap => gap.basedOn))].sort((a, b) => a.localeCompare(b, 'en'));
}

/** The tool schema of step 2. `cause` and `routes` are closed enums built from the gaps, so a group cannot name anything else. */
export function decisionParameters(gaps: readonly DecisionGap[]): typeof WRITE_DECISION_PARAMETERS {
  const causes = gapCauses(gaps);
  const routes = [...new Set(gaps.map(gap => gap.endpoint))];
  const groups = causes.length
    ? {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['cause', 'routes', 'what'],
        properties: {
          cause: { type: 'string', enum: causes },
          routes: { type: 'array', items: { type: 'string', enum: routes } },
          what: { type: 'string' },
        },
      },
    }
    : { type: 'array', maxItems: 0, items: { type: 'string' } };
  return {
    ...WRITE_DECISION_PARAMETERS,
    properties: { ...WRITE_DECISION_PARAMETERS.properties, gapGroups: groups },
  } as unknown as typeof WRITE_DECISION_PARAMETERS;
}

export const WRITE_DECISION_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['decisions', 'samePurposePairs', 'gapGroups'],
  properties: {
    decisions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['endpoint', 'needId', 'kind', 'usecase'],
        properties: {
          endpoint: { type: 'string' },
          needId: { type: 'string' },
          kind: { type: 'string', enum: ['reuse', 'new', 'extend'] },
          usecase: { type: 'string' },
        },
      },
    },
    gapGroups: { type: 'array', items: { type: 'object' } },
    samePurposePairs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['a', 'b', 'decision', 'reason'],
        properties: {
          a: { type: 'string' },
          b: { type: 'string' },
          decision: { type: 'string', enum: ['one', 'two'] },
          reason: { type: 'string' },
        },
      },
    },
  },
} as const;

/** What the L4 does not give yet: a gap of the route of a need. The use case does not compute it, return it or check it. */
export interface HeldGap {
  what: string;
  basedOn: string[];
}

export interface DecisionNeed {
  endpoint: string;
  needId: string;
  purpose: string;
  params: L1Need['params'];
  wants: string[];
  writes: boolean;
  rules: string[];
  /** Values of the output worked out from data of the L4 (d1_476 s7): the use case reads every `from` and writes the calculation in `computes`. Absent when the need has none. */
  computed?: L1NeedComputed[];
  /** The gaps of the route of this need (every need of a route carries the same list). */
  held: HeldGap[];
  /** The names the gaps of the route cite that this need does not ask for (`heldNames`): the step-3 check refuses them in the output and in the computes. */
  heldLeaves: string[];
}

/** The line of a need in the packages of the decision and of a use case. */
export function renderNeedLine(need: DecisionNeed): string {
  return JSON.stringify({
    endpoint: need.endpoint,
    needId: need.needId,
    purpose: need.purpose,
    params: need.params.filter(param => !param.from.startsWith('session.person.')),
    wants: need.wants,
    writes: need.writes,
    rules: need.rules,
    ...(need.computed?.length ? { computed: need.computed } : {}),
    held: need.held,
  });
}

export interface CatalogUsecase {
  name: string;
  file: string;
  purpose: string;
  input: unknown;
  output: unknown;
}

export interface DecisionRow {
  endpoint: string;
  needId: string;
  kind: 'reuse' | 'new' | 'extend';
  usecase: string;
}

export interface PurposePair {
  a: string;
  b: string;
  decision: 'one' | 'two';
  reason: string;
}

const KINDS = new Set(['reuse', 'new', 'extend']);
const PAIR_DECISIONS = new Set(['one', 'two']);

/** One call sees every accepted need, the use cases already on disk, the ports and the same hexagonal note as step 1. */
export function renderDecisionPackage(
  needs: readonly DecisionNeed[],
  catalog: readonly CatalogUsecase[],
  ports: readonly PortFunction[],
  hexagonal: string,
  gaps: readonly DecisionGap[] = [],
): string {
  const needLines = needs.length
    ? needs.map(renderNeedLine).join('\n')
    : '(none)';
  const catalogLines = catalog.length
    ? catalog.map(item => JSON.stringify({
      name: item.name,
      file: item.file,
      purpose: item.purpose,
      input: item.input,
      output: item.output,
    })).join('\n')
    : '(none)';
  const portLines = ports.length
    ? ports.map(port => `${port.port}.${port.name} (${port.input}) -> ${port.output}: ${port.description}`).join('\n')
    : '(none)';
  return [
    '# Needs',
    needLines,
    '# Gaps',
    gapLines(gaps),
    '# Existing use cases',
    catalogLines,
    '# Port functions',
    PORT_HEADER,
    portLines,
    '# Hexagonal',
    hexagonal.trim(),
  ].join('\n');
}

/**
 * Points at a decision that does not match the needs or the catalog.
 * Does not choose a use case. A new key may be shared by several needs; it is one group.
 */
export function checkDecision(
  needs: readonly DecisionNeed[],
  catalog: readonly CatalogUsecase[],
  decisions: readonly DecisionRow[],
  pairs: readonly PurposePair[],
  gaps: readonly DecisionGap[] = [],
  gapGroups: readonly GapGroup[] = [],
): string[] {
  const errors: string[] = [];
  const expected = new Map<string, number>();
  for (const need of needs) expected.set(keyOf(need.endpoint, need.needId), 0);
  for (const row of decisions) {
    const key = keyOf(row.endpoint, row.needId);
    if (!expected.has(key)) {
      errors.push(`decision ${row.endpoint} ${row.needId} is not a need`);
      continue;
    }
    expected.set(key, (expected.get(key) ?? 0) + 1);
    if (!KINDS.has(row.kind)) errors.push(`kind ${row.kind} is not reuse, new or extend`);
    if (!row.usecase) errors.push(`decision ${row.endpoint} ${row.needId} has no usecase`);
  }
  for (const [key, count] of expected) {
    if (count === 0) errors.push(`need ${key} is missing from decisions`);
    if (count > 1) errors.push(`need ${key} is repeated`);
  }
  const catalogNames = new Set(catalog.map(item => item.name));
  const groups = new Map<string, Set<string>>();
  for (const row of decisions) {
    if (!row.usecase) continue;
    const kinds = groups.get(row.usecase) ?? new Set<string>();
    kinds.add(row.kind);
    groups.set(row.usecase, kinds);
  }
  for (const [name, kinds] of groups) {
    if (kinds.size > 1) errors.push(`usecase ${name} is not one group`);
    if (kinds.has('new') && catalogNames.has(name)) errors.push(`new ${name} already exists`);
    if ((kinds.has('reuse') || kinds.has('extend')) && !catalogNames.has(name)) {
      const kind = kinds.has('reuse') ? 'reuse' : 'extend';
      errors.push(`${kind} ${name} is not in the catalog`);
    }
  }
  const known = new Set<string>([...catalogNames, ...groups.keys()]);
  for (const pair of pairs) {
    if (!known.has(pair.a)) errors.push(`pair cites unknown name ${pair.a}: a pair names two use cases (a catalog name or the usecase of a decision), not an endpoint or a need`);
    if (!known.has(pair.b)) errors.push(`pair cites unknown name ${pair.b}: a pair names two use cases (a catalog name or the usecase of a decision), not an endpoint or a need`);
    if (!PAIR_DECISIONS.has(pair.decision)) errors.push(`pair ${pair.a} / ${pair.b} has no decision`);
    if (!pair.reason.trim()) errors.push(`pair ${pair.a} / ${pair.b} has no reason`);
  }
  errors.push(...checkGapGroups(gaps, gapGroups));
  return errors;
}

/** `<endpoint>#<n>`: the name of a gap in the package and in the errors. */
export function gapName(gaps: readonly DecisionGap[], index: number): string {
  const gap = gaps[index];
  const before = gaps.slice(0, index).filter(item => item.endpoint === gap?.endpoint).length;
  return `${gap?.endpoint ?? ''}#${before + 1}`;
}

function gapLines(gaps: readonly DecisionGap[]): string {
  if (!gaps.length) return '(none)';
  return gaps.map((gap, index) => JSON.stringify({ gap: gapName(gaps, index), what: gap.what, basedOn: gap.basedOn })).join('\n');
}

/** Every gap falls in exactly one group: the group's cause is one of the names the gap cites, and the group names the gap's route. */
export function checkGapGroups(gaps: readonly DecisionGap[], groups: readonly GapGroup[]): string[] {
  const errors: string[] = [];
  const causes = new Set(gapCauses(gaps));
  const routes = new Set(gaps.map(gap => gap.endpoint));
  groups.forEach((group, index) => {
    if (!causes.has(group.cause)) errors.push(`gapGroups ${index + 1} cause ${group.cause} is not a name the gaps cite`);
    if (!group.routes.length) errors.push(`gapGroups ${index + 1} has no routes`);
    for (const route of group.routes) if (!routes.has(route)) errors.push(`gapGroups ${index + 1} names ${route}, which has no gap`);
    if (!group.what.trim()) errors.push(`gapGroups ${index + 1} has no what`);
  });
  gaps.forEach((gap, index) => {
    const hit = groups.filter(group => gap.basedOn.includes(group.cause) && group.routes.includes(gap.endpoint));
    if (hit.length === 0) errors.push(`gap ${gapName(gaps, index)} is in no group`);
    if (hit.length > 1) errors.push(`gap ${gapName(gaps, index)} is in more than one group (${hit.map(group => group.cause).join(', ')})`);
  });
  groups.forEach((group, index) => {
    if (!gaps.some(gap => gap.basedOn.includes(group.cause) && group.routes.includes(gap.endpoint))) errors.push(`gapGroups ${index + 1} (${group.cause}) holds no gap`);
  });
  return errors;
}

export function parseWriteDecision(payload: unknown): { decisions: DecisionRow[]; samePurposePairs: PurposePair[]; gapGroups: GapGroup[] } {
  // The real host puts the tool call in `interaction.payload[0]`.
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (root.type === 'flexible' && flexible?.toolName !== WRITE_DECISION) throw new Error(`expected tool ${WRITE_DECISION}`);
  if (!Array.isArray(row.decisions) || !Array.isArray(row.samePurposePairs) || !Array.isArray(row.gapGroups)) {
    throw new Error('writeDecision requires decisions, samePurposePairs and gapGroups');
  }
  return {
    decisions: row.decisions.map((item, index) => readDecision(item, index)),
    samePurposePairs: row.samePurposePairs.map((item, index) => readPair(item, index)),
    gapGroups: row.gapGroups.map((item, index) => readGroup(item, index)),
  };
}

export function decisionReport(decisions: readonly DecisionRow[], pairs: readonly PurposePair[], model?: string, cost?: number, groups: readonly GapGroup[] = []): string {
  const lines = decisions.map(row => `${row.endpoint} ${row.needId}: ${row.kind === 'new' ? 'create' : row.kind} ${row.usecase}`);
  const pairLines = pairs.length
    ? pairs.map(pair => `pair ${pair.a} / ${pair.b}: ${pair.decision} — ${pair.reason}`)
    : ['pairs: none'];
  const groupLines = groups.length
    ? groups.map(group => `gap group ${group.cause} (${group.routes.join(', ')}): ${group.what}`)
    : ['gap groups: none'];
  const call = model ? [`model ${model} cost ${cost ?? 0}`] : [];
  return [...lines, ...pairLines, ...groupLines, ...call].join('\n');
}

function readDecision(value: unknown, index: number): DecisionRow {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`decisions ${index} must be an object`);
  const row = value as Record<string, unknown>;
  const kind = String(row.kind ?? '');
  if (!KINDS.has(kind)) throw new Error(`decisions ${index} kind is not reuse, new or extend`);
  return {
    endpoint: String(row.endpoint ?? ''),
    needId: String(row.needId ?? ''),
    kind: kind as DecisionRow['kind'],
    usecase: String(row.usecase ?? ''),
  };
}

function readGroup(value: unknown, index: number): GapGroup {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`gapGroups ${index} must be an object`);
  const row = value as Record<string, unknown>;
  return {
    cause: String(row.cause ?? ''),
    routes: Array.isArray(row.routes) ? row.routes.filter((item): item is string => typeof item === 'string') : [],
    what: String(row.what ?? ''),
  };
}

function readPair(value: unknown, index: number): PurposePair {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`samePurposePairs ${index} must be an object`);
  const row = value as Record<string, unknown>;
  const decision = String(row.decision ?? '');
  if (!PAIR_DECISIONS.has(decision)) throw new Error(`samePurposePairs ${index} decision is not one or two`);
  return {
    a: String(row.a ?? ''),
    b: String(row.b ?? ''),
    decision: decision as PurposePair['decision'],
    reason: String(row.reason ?? ''),
  };
}

function keyOf(endpoint: string, needId: string): string {
  return `${endpoint} ${needId}`;
}
