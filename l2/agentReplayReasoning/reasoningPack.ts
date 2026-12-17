/// <mls fileReference="_102021_/l2/agentReplayReasoning/reasoningPack.ts" enhancement="_blank"/>

// One reasoning call: the needs of one entity, and the catalog entries their candidates name. The answer key stays out.

import type { CandidateCatalogItem, CandidateNeed, CandidateReplay } from '/_102021_/l2/agentReplayReasoning/candidates486.js';

export interface ReasoningNeed extends CandidateNeed {
  purpose: unknown;
  params: unknown;
  wants: unknown;
  writes: unknown;
  rules: unknown;
}
export interface ReasoningCatalogItem extends CandidateCatalogItem {
  kind: string;
  purpose: string;
  input: string;
  output: string;
}
export interface ReasoningReplay extends CandidateReplay {
  source?: string;
  packs: Array<{ round: string; state: { needs: ReasoningNeed[]; catalog: ReasoningCatalogItem[] }; questions: CandidateReplay['packs'][number]['questions'] }>;
}

export interface ReasoningRequest {
  key: string;
  entity: string;
  purpose: unknown;
  params: unknown;
  wants: unknown;
  writes: unknown;
  rules: unknown;
  candidates: string[];
}

export interface ReasoningState {
  requests: ReasoningRequest[];
  catalog: Array<Pick<ReasoningCatalogItem, 'name' | 'entity' | 'kind' | 'purpose' | 'input' | 'output'>>;
}

export function reasoningState(replay: ReasoningReplay, candidates: Record<string, string[]>, round: string, entity: string): ReasoningState {
  const pack = replay.packs.find(item => item.round === round);
  if (!pack) throw new Error(`replay has no round ${round}.`);
  const requests = pack.state.needs.filter(need => need.entity === entity).map(need => ({
    key: need.key,
    entity: need.entity,
    purpose: need.purpose,
    params: need.params,
    wants: need.wants,
    writes: need.writes,
    rules: need.rules,
    candidates: candidates[need.key] ?? [],
  }));
  const named = new Set(requests.flatMap(item => item.candidates));
  const catalog = pack.state.catalog.filter(item => named.has(item.name)).map(item => ({
    name: item.name,
    entity: item.entity,
    kind: item.kind,
    purpose: item.purpose,
    input: item.input,
    output: item.output,
  }));
  return { requests, catalog };
}

/** The human message of one call: the state, compact, and nothing of the answer key. */
export function reasoningMessage(state: ReasoningState): string {
  return JSON.stringify(state);
}

const KINDS = new Set(['reuse', 'extend', 'new']);

function asRecord(value: unknown): Record<string, unknown> | null {
  return !!value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** The tool arguments, wherever the host put them (`payload[0]`, a flexible result, or the object itself). */
export function decisionArguments(payload: unknown): Record<string, unknown> | null {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = asRecord(call);
  if (!root) return null;
  const flexible = asRecord(root.result);
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') {
    try { args = JSON.parse(args) as unknown; } catch { return null; }
  }
  return asRecord(args);
}

/** Missing or repeated key, reuse or extend of a name that is not a candidate, new of a candidate or catalog name, empty reason. */
export function checkDecisions(request: ReasoningState, payload: unknown): string[] {
  const errors: string[] = [];
  const args = decisionArguments(payload);
  const rows = args && Array.isArray(args.decisions) ? args.decisions : null;
  if (!rows) return ['writeDecision has no decisions list'];
  const expected = new Map(request.requests.map(item => [item.key, item.candidates]));
  const catalog = new Set(request.catalog.map(item => item.name));
  const seen = new Set<string>();
  rows.forEach((item, index) => {
    const row = asRecord(item);
    const key = typeof row?.key === 'string' ? row.key : '';
    const kind = typeof row?.kind === 'string' ? row.kind : '';
    const usecase = typeof row?.usecase === 'string' ? row.usecase : '';
    const reason = typeof row?.reason === 'string' ? row.reason : '';
    const at = key || String(index + 1);
    if (!expected.has(key)) errors.push(`${at}: key is not in this call`);
    else if (seen.has(key)) errors.push(`${key}: repeated key`);
    seen.add(key);
    if (!KINDS.has(kind)) errors.push(`${at}: kind is not reuse, extend or new`);
    const candidates = expected.get(key) ?? [];
    if ((kind === 'reuse' || kind === 'extend') && !candidates.includes(usecase)) errors.push(`${at}: ${kind} names ${usecase || '(empty)'}, which is not a candidate`);
    if (kind === 'new' && (candidates.includes(usecase) || catalog.has(usecase))) errors.push(`${at}: new names ${usecase}, which is already a candidate or in the catalog`);
    if (!reason.trim()) errors.push(`${at}: reason is empty`);
  });
  for (const key of expected.keys()) if (!seen.has(key)) errors.push(`${key}: missing key`);
  return errors;
}

export function writeDecisionParameters(keys: readonly string[]): Record<string, unknown> {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['decisions'],
    properties: {
      decisions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['key', 'kind', 'usecase', 'reason'],
          properties: {
            key: { type: 'string', enum: [...keys] },
            kind: { type: 'string', enum: ['reuse', 'extend', 'new'] },
            usecase: { type: 'string' },
            reason: { type: 'string' },
          },
        },
      },
    },
  };
}
