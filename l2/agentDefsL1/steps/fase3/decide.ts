/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/decide.ts" enhancement="_blank"/>

import { type PortFunction } from '/_102021_/l2/agentDefsL1/steps/fase3/needs.js';
import type { L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

export const WRITE_DECISION = 'writeDecision';

export const WRITE_DECISION_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['decisions', 'samePurposePairs'],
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

export interface DecisionNeed {
  endpoint: string;
  needId: string;
  purpose: string;
  params: L1Need['params'];
  wants: string[];
  writes: boolean;
  rules: string[];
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
): string {
  const needLines = needs.length
    ? needs.map(need => JSON.stringify({
      endpoint: need.endpoint,
      needId: need.needId,
      purpose: need.purpose,
      params: need.params,
      wants: need.wants,
      writes: need.writes,
      rules: need.rules,
    })).join('\n')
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
    '# Existing use cases',
    catalogLines,
    '# Port functions',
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
    if (!known.has(pair.a)) errors.push(`pair cites unknown name ${pair.a}`);
    if (!known.has(pair.b)) errors.push(`pair cites unknown name ${pair.b}`);
    if (!PAIR_DECISIONS.has(pair.decision)) errors.push(`pair ${pair.a} / ${pair.b} has no decision`);
    if (!pair.reason.trim()) errors.push(`pair ${pair.a} / ${pair.b} has no reason`);
  }
  return errors;
}

export function parseWriteDecision(payload: unknown): { decisions: DecisionRow[]; samePurposePairs: PurposePair[] } {
  // The real host puts the tool call in `interaction.payload[0]`.
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (root.type === 'flexible' && flexible?.toolName !== WRITE_DECISION) throw new Error(`expected tool ${WRITE_DECISION}`);
  if (!Array.isArray(row.decisions) || !Array.isArray(row.samePurposePairs)) {
    throw new Error('writeDecision requires decisions and samePurposePairs');
  }
  return {
    decisions: row.decisions.map((item, index) => readDecision(item, index)),
    samePurposePairs: row.samePurposePairs.map((item, index) => readPair(item, index)),
  };
}

export function decisionReport(decisions: readonly DecisionRow[], pairs: readonly PurposePair[], model?: string, cost?: number): string {
  const lines = decisions.map(row => `${row.endpoint} ${row.needId}: ${row.kind === 'new' ? 'create' : row.kind} ${row.usecase}`);
  const pairLines = pairs.length
    ? pairs.map(pair => `pair ${pair.a} / ${pair.b}: ${pair.decision} — ${pair.reason}`)
    : ['pairs: none'];
  const call = model ? [`model ${model} cost ${cost ?? 0}`] : [];
  return [...lines, ...pairLines, ...call].join('\n');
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
