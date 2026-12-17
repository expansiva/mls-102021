/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/decisionForm.ts" enhancement="_blank"/>

import type { CallableInternal } from '/_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.js';
import type { EndpointRequest4 } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';

export const WRITE_DECISION = 'writeDecision';

const NAME_FORM = /^[a-z][A-Za-z0-9]*$/u;
const KINDS = new Set(['reuse', 'extend', 'new']);

export interface DecisionRow {
  key: string;
  kind: string;
  usecase: string;
  calls: string[];
  reason: string;
  /** Rules of this request that the must-call scope implements. Empty when none apply. */
  scopeRules: string[];
  /** Why no rule of this request is a scope rule. Empty when `scopeRules` is used, or when the request has no must-call scope. */
  scopeRulesNone: string;
}

export interface DecisionCallable {
  name: string;
  kind: string;
  purpose: string;
  input: string;
  output: string;
}

/** One request in the decision call, with the candidates the filter kept. */
export interface DecisionRequest {
  key: string;
  entity: string;
  purpose: string;
  params: EndpointRequest4['params'];
  wants: string[];
  rules: string[];
  mustCall: string[];
  candidates: string[];
  callableInternals: DecisionCallable[];
  /** `scopeDescription` of each grant in `mustCall`. Empty when the request has no must-call scope. */
  scopeDescriptions: Array<{ name: string; scopeDescription: string }>;
  /** Sentence of each chosen rule of this request. Empty when the request has no must-call scope. */
  ruleTexts: Array<{ ruleId: string; sentence: string }>;
}

export interface DecisionFacts {
  rules?: readonly { ruleId: string; sentence: string }[];
  scopes?: readonly { grantId: string; scopeDescription: string }[];
}

/** Decisions already accepted for other entities. A scope rule there cannot be a business rule here. */
export interface PriorDecisions {
  requests: readonly { key: string; rules: readonly string[] }[];
  decisions: readonly { key: string; scopeRules?: readonly string[] }[];
}

export interface FormError {
  key: string;
  rule: 'i' | 'ii' | 'iii' | 'iv' | 'v' | 'vi' | 'vii' | 'viii';
  message: string;
}

/** Strict tool. `calls` may name only the internals of this call. */
export function writeDecisionParameters(keys: readonly string[], calls: readonly string[]): Record<string, unknown> {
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
          required: ['key', 'kind', 'usecase', 'calls', 'reason', 'scopeRules', 'scopeRulesNone'],
          properties: {
            key: { type: 'string', enum: [...keys] },
            kind: { type: 'string', enum: ['reuse', 'extend', 'new'] },
            usecase: { type: 'string' },
            calls: { type: 'array', items: { type: 'string', enum: [...calls] } },
            reason: { type: 'string' },
            scopeRules: { type: 'array', items: { type: 'string' } },
            scopeRulesNone: { type: 'string' },
          },
        },
      },
    },
  };
}

/** Reads the tool payload. The host puts the call in `payload[0]`. */
export function parseDecisions(payload: unknown): DecisionRow[] {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = record(call);
  const flexible = record(root.result);
  let args: unknown = root.type === 'flexible' ? flexible.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args) as unknown;
  const row = record(args);
  if (root.type === 'flexible' && flexible.toolName !== WRITE_DECISION) throw new Error(`expected tool ${WRITE_DECISION}`);
  if (!Array.isArray(row.decisions)) throw new Error('writeDecision requires decisions');
  return row.decisions.map((item, index) => {
    const decision = record(item);
    if (!decision.key && !decision.kind && !decision.usecase) throw new Error(`decisions ${index} must be an object`);
    return {
      key: text(decision.key),
      kind: text(decision.kind),
      usecase: text(decision.usecase),
      calls: strings(decision.calls),
      reason: text(decision.reason),
      scopeRules: strings(decision.scopeRules),
      scopeRulesNone: text(decision.scopeRulesNone),
    };
  });
}

/** The package of one entity: its requests, their candidates and must-call scopes, and the internals it may call. */
export function decideCall(
  requests: readonly EndpointRequest4[],
  candidates: Readonly<Record<string, readonly string[]>>,
  internals: readonly CallableInternal[],
  entity: string,
  facts: DecisionFacts = {},
): { requests: DecisionRequest[] } {
  const callable = internals.filter(item => item.entity === entity).map(callableOf);
  const sentenceOf = new Map((facts.rules ?? []).map(rule => [rule.ruleId, rule.sentence]));
  const scopeOf = new Map((facts.scopes ?? []).map(scope => [scope.grantId, scope.scopeDescription]));
  return {
    requests: requests.filter(item => item.entity === entity).map(item => ({
      key: item.key,
      entity: item.entity,
      purpose: item.purpose,
      params: item.params,
      wants: item.wants,
      rules: item.rules,
      mustCall: item.mustCall,
      candidates: [...(candidates[item.key] ?? [])],
      callableInternals: callable,
      scopeDescriptions: item.mustCall.length === 0 ? [] : item.mustCall.map(name => ({
        name,
        scopeDescription: scopeOf.get(name) || callable.find(internal => internal.name === name)?.purpose || '',
      })),
      ruleTexts: item.mustCall.length === 0 ? [] : item.rules.map(ruleId => ({ ruleId, sentence: sentenceOf.get(ruleId) ?? '' })),
    })),
  };
}

/**
 * Form only.
 * (i) reuse or extend of an internal.
 * (ii) a must-call scope missing from `calls`, or a scope this request must not call.
 * (iii) a new name off lowerCamel ASCII, or equal to an internal, a page or a route.
 * (iv) reuse or extend of a name that is not a candidate of the request.
 * (v) a missing request, a repeated key, or a key that is not a request.
 * (vi) `scopeRules` names a rule this request did not choose, or is set when the request has no must-call scope.
 * (vii) one rule is a scope rule in one request and a business rule in another, including decisions already accepted.
 * (viii) a must-call request names neither `scopeRules` nor `scopeRulesNone`.
 * A scope rule applies only to the scopes in `mustCall` of its request. `calls` outside that list is already (ii).
 */
export function checkDecisionForm(
  requests: readonly DecisionRequest[],
  decisions: readonly unknown[],
  prior?: PriorDecisions,
): FormError[] {
  const byKey = new Map(requests.map(item => [item.key, item]));
  const internals = new Set(requests.flatMap(item => item.callableInternals.map(internal => internal.name)));
  const internalsFolded = new Set([...internals].map(name => name.toLowerCase()));
  const scopes = new Set(requests.flatMap(item => item.callableInternals.filter(internal => internal.kind === 'scope').map(internal => internal.name)));
  const pages = new Set(requests.map(item => pageOf(item.key).toLowerCase()));
  const routes = new Set(requests.map(item => routeOf(item.key).toLowerCase()));
  const errors: FormError[] = [];
  const seen = new Set<string>();
  decisions.forEach(item => {
    const row = record(item);
    const key = text(row.key);
    const request = byKey.get(key);
    if (!request) {
      errors.push({ key, rule: 'v', message: `${key || '(empty)'} is not a request of this call` });
      return;
    }
    if (seen.has(key)) errors.push({ key, rule: 'v', message: 'repeated key' });
    seen.add(key);
    const kind = text(row.kind);
    const usecase = text(row.usecase);
    const calls = strings(row.calls);
    if (!KINDS.has(kind)) errors.push({ key, rule: 'v', message: 'kind is not reuse, extend or new' });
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
      else if (internals.has(usecase) || internalsFolded.has(folded) || pages.has(folded) || routes.has(folded)) {
        errors.push({ key, rule: 'iii', message: `${usecase} is an internal, a page or a route` });
      }
    }
    if ((kind === 'reuse' || kind === 'extend') && !request.candidates.includes(usecase)) {
      errors.push({ key, rule: 'iv', message: `${kind} names ${usecase || '(empty)'}, which is not a candidate of this request` });
    }
    const scopeRules = strings(row.scopeRules);
    const scopeRulesNone = text(row.scopeRulesNone).trim();
    if (request.mustCall.length === 0) {
      // A reason text in `scopeRulesNone` on a request with no must-call scope is harmless and ignored; only a non-empty `scopeRules` is wrong here.
      if (scopeRules.length > 0) {
        errors.push({ key, rule: 'vi', message: `scopeRules is not empty on a request with no mustCall: write scopeRules as []` });
      }
    } else if (scopeRules.length === 0 && scopeRulesNone === '') {
      errors.push({ key, rule: 'viii', message: `request ${key} has a must-call scope: say scopeRules or scopeRulesNone` });
    } else if (scopeRules.length === 0 && /^(true|false|yes|no)$/iu.test(scopeRulesNone)) {
      errors.push({ key, rule: 'viii', message: `request ${key} has a must-call scope and no scopeRules: scopeRulesNone must be a reason in words, not ${scopeRulesNone}` });
    }
    for (const ruleId of scopeRules) {
      if (!request.rules.includes(ruleId)) {
        errors.push({ key, rule: 'vi', message: `scopeRules names ${ruleId}, which is not a rule of this request` });
      }
    }
  });
  for (const key of byKey.keys()) {
    if (!seen.has(key)) errors.push({ key, rule: 'v', message: 'missing decision' });
  }
  errors.push(...scopeRuleConflicts(requests, decisions, prior));
  return errors;
}

function scopeRuleConflicts(
  requests: readonly DecisionRequest[],
  decisions: readonly unknown[],
  prior: PriorDecisions | undefined,
): FormError[] {
  const rulesOf = new Map<string, readonly string[]>();
  for (const item of requests) rulesOf.set(item.key, item.rules);
  for (const item of prior?.requests ?? []) if (!rulesOf.has(item.key)) rulesOf.set(item.key, item.rules);
  const currentKeys = new Set(decisions.map(item => text(record(item).key)));
  const rows: Array<{ key: string; scopeRules: string[] }> = [];
  for (const item of decisions) {
    const row = record(item);
    const key = text(row.key);
    if (!rulesOf.has(key)) continue;
    rows.push({ key, scopeRules: strings(row.scopeRules) });
  }
  for (const item of prior?.decisions ?? []) {
    if (currentKeys.has(item.key) || !rulesOf.has(item.key)) continue;
    rows.push({ key: item.key, scopeRules: [...(item.scopeRules ?? [])] });
  }
  const scopeKeys = new Map<string, string[]>();
  const businessKeys = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, ruleId: string, key: string): void => {
    const keys = map.get(ruleId) ?? [];
    if (!keys.includes(key)) keys.push(key);
    map.set(ruleId, keys);
  };
  for (const row of rows) {
    const rules = rulesOf.get(row.key) ?? [];
    for (const ruleId of row.scopeRules) add(scopeKeys, ruleId, row.key);
    for (const ruleId of rules) if (!row.scopeRules.includes(ruleId)) add(businessKeys, ruleId, row.key);
  }
  const errors: FormError[] = [];
  for (const [ruleId, scopes] of scopeKeys) {
    const business = businessKeys.get(ruleId) ?? [];
    if (scopes.length === 0 || business.length === 0) continue;
    const here = [...scopes, ...business].find(key => currentKeys.has(key)) ?? scopes[0] ?? '';
    errors.push({
      key: here,
      rule: 'vii',
      message: `rule ${ruleId} is a scope rule in ${scopes[0]} and a business rule in ${business[0]}`,
    });
  }
  return errors;
}

function callableOf(item: CallableInternal): DecisionCallable {
  return { name: item.name, kind: item.kind, purpose: item.purpose, input: item.input, output: item.output };
}

function pageOf(key: string): string {
  return key.split('.')[0] ?? '';
}

function routeOf(key: string): string {
  const head = key.split('#')[0] ?? '';
  const dot = head.indexOf('.');
  return dot < 0 ? head : head.slice(dot + 1);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
