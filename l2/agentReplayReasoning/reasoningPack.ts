/// <mls fileReference="_102021_/l2/agentReplayReasoning/reasoningPack.ts" enhancement="_blank"/>

// One reasoning call: the needs of one entity, and the catalog entries their candidates name. The answer key stays out.

import type { Replay488CatalogItem } from '/_102021_/l2/agentReplayDecision/build488.js';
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
export function reasoningMessage(state: { requests: unknown }): string {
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

export function writeDecisionParameters(keys: readonly string[], calls?: readonly string[]): Record<string, unknown> {
  const required = ['key', 'kind', 'usecase', 'reason'];
  const properties: Record<string, unknown> = {
    key: { type: 'string', enum: [...keys] },
    kind: { type: 'string', enum: ['reuse', 'extend', 'new'] },
    usecase: { type: 'string' },
    reason: { type: 'string' },
  };
  if (calls) {
    required.push('calls');
    properties.calls = { type: 'array', items: { type: 'string', enum: [...calls] } };
  }
  return {
    type: 'object',
    additionalProperties: false,
    required: ['decisions'],
    properties: {
      decisions: {
        type: 'array',
        items: { type: 'object', additionalProperties: false, required, properties },
      },
    },
  };
}

export interface FormInternal { name: string; entity: string; kind: string; purpose: string; input: string; output: string }
export interface FormNeed {
  key: string;
  entity: string;
  purpose: unknown;
  params: unknown;
  wants: unknown;
  writes: unknown;
  rules: unknown;
  mustCall: string[];
}
export interface FormReplay { requests: FormNeed[]; internals: FormInternal[] }
export interface FormCallable { name: string; kind: string; purpose: string; input: string; output: string }
export interface FormRequest {
  key: string;
  entity: string;
  purpose: unknown;
  params: unknown;
  wants: unknown;
  writes: unknown;
  rules: unknown;
  mustCall: string[];
  callableInternals: FormCallable[];
}
export interface FormError { key: string; rule: 'i' | 'ii' | 'iii' | 'iv'; message: string }

export interface WaveRequest extends FormRequest { candidates: string[] }

/** One second-wave call: the requests of one entity, each with its candidates, and only the catalog entries those candidates name. No answer key. */
export function waveCall(
  replay: FormReplay,
  catalog: readonly Replay488CatalogItem[],
  candidates: Record<string, string[]>,
  entity: string,
): { requests: WaveRequest[]; catalog: Replay488CatalogItem[] } {
  const formed = formCall(replay, entity);
  const requests = formed.requests.map(item => ({ ...item, candidates: candidates[item.key] ?? [] }));
  const named = new Set(requests.flatMap(item => item.candidates));
  return { requests, catalog: catalog.filter(item => named.has(item.name)) };
}

/** (iv) reuse or extend of a name that is neither a candidate of the request nor a new case in this answer. */
export function checkCandidates488(requests: readonly { key: string; candidates: readonly string[] }[], decisions: readonly unknown[]): FormError[] {
  const byKey = new Map(requests.map(item => [item.key, item.candidates]));
  const created = new Set<string>();
  for (const item of decisions) {
    const row = asRecord(item);
    if (row?.kind === 'new' && typeof row.usecase === 'string' && row.usecase) created.add(row.usecase);
  }
  const errors: FormError[] = [];
  for (const item of decisions) {
    const row = asRecord(item);
    const key = typeof row?.key === 'string' ? row.key : '';
    const candidates = byKey.get(key);
    if (!candidates) continue;
    const kind = typeof row?.kind === 'string' ? row.kind : '';
    const usecase = typeof row?.usecase === 'string' ? row.usecase : '';
    if ((kind === 'reuse' || kind === 'extend') && !candidates.includes(usecase) && !created.has(usecase)) {
      errors.push({ key, rule: 'iv', message: `${kind} names ${usecase || '(empty)'}, which is not a candidate of this request` });
    }
  }
  return errors;
}

const NAME_FORM = /^[a-z][A-Za-z0-9]*$/u;

function pageOf(key: string): string {
  return key.split('.')[0] ?? '';
}

function routeOf(key: string): string {
  const head = key.split('#')[0] ?? '';
  const dot = head.indexOf('.');
  return dot < 0 ? head : head.slice(dot + 1);
}

/** One call: the requests of one entity, each with the internals of that entity. No answer key. */
export function formCall(replay: FormReplay, entity: string): { requests: FormRequest[] } {
  const callable = replay.internals.filter(item => item.entity === entity).map(item => ({
    name: item.name,
    kind: item.kind,
    purpose: item.purpose,
    input: item.input,
    output: item.output,
  }));
  const requests = replay.requests.filter(item => item.entity === entity).map(item => ({
    key: item.key,
    entity: item.entity,
    purpose: item.purpose,
    params: item.params,
    wants: item.wants,
    writes: item.writes,
    rules: item.rules,
    mustCall: item.mustCall,
    callableInternals: callable,
  }));
  return { requests };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** Form only. (i) reuse or extend of an internal. (ii) a missing must-call scope, or a scope the request did not list. (iii) a new name off the form, or equal to an internal, a page or a route. */
export function checkDecisionForm(requests: readonly FormRequest[], decisions: readonly unknown[]): FormError[] {
  const byKey = new Map(requests.map(item => [item.key, item]));
  const internals = new Set(requests.flatMap(item => item.callableInternals.map(internal => internal.name)));
  const scopes = new Set(requests.flatMap(item => item.callableInternals.filter(internal => internal.kind === 'scope').map(internal => internal.name)));
  const pages = new Set(requests.map(item => pageOf(item.key).toLowerCase()));
  const routes = new Set(requests.map(item => routeOf(item.key).toLowerCase()));
  const errors: FormError[] = [];
  decisions.forEach(item => {
    const row = asRecord(item);
    const key = typeof row?.key === 'string' ? row.key : '';
    const request = byKey.get(key);
    if (!request) return;
    const kind = typeof row?.kind === 'string' ? row.kind : '';
    const usecase = typeof row?.usecase === 'string' ? row.usecase : '';
    const calls = strings(row?.calls);
    if ((kind === 'reuse' || kind === 'extend') && internals.has(usecase)) {
      errors.push({ key, rule: 'i', message: `${kind} names the internal ${usecase}` });
    }
    const must = request.mustCall;
    if (must.length > 0 && must.some(name => !calls.includes(name))) {
      errors.push({ key, rule: 'ii', message: 'calls is missing a scope the request must call' });
    }
    const extra = calls.find(name => scopes.has(name) && !must.includes(name));
    if (extra) errors.push({ key, rule: 'ii', message: `calls names the scope ${extra}, which this request must not call` });
    if (kind === 'new') {
      const folded = usecase.toLowerCase();
      if (!NAME_FORM.test(usecase)) errors.push({ key, rule: 'iii', message: `${usecase || '(empty)'} is not a lowerCamel ASCII name` });
      else if (internals.has(usecase) || [...internals].some(name => name.toLowerCase() === folded) || pages.has(folded) || routes.has(folded)) {
        errors.push({ key, rule: 'iii', message: `${usecase} is an internal, a page or a route` });
      }
    }
  });
  return errors;
}
