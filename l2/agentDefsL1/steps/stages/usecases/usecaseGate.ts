/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.ts" enhancement="_blank"/>

import type { StageUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

/** Written on the def by stage 3. The model does not send it. Read by stage 4 and the materializer. */
export const STAGE_USECASE_SCHEMA = '2026-12-16-l1-usecase-v1';

/** Tool the model calls once. Read by stage 3 (the prompt step). */
export const WRITE_STAGE_USECASE = 'writeStageUsecase';

const CATEGORIES = ['notFound', 'conflict', 'forbidden', 'ruleViolation'] as const;

const fieldSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'type', 'required'],
  properties: {
    name: { type: 'string' },
    type: { type: 'string' },
    required: { type: 'boolean' },
  },
} as const;

/** Strict tool parameters. Every property is required. An empty list is `[]`. Read by stage 3. */
export const WRITE_STAGE_USECASE_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['input', 'output', 'serveMap', 'reads', 'writes', 'calls', 'checks', 'computes', 'errors', 'transaction'],
  properties: {
    input: { type: 'array', items: fieldSchema },
    output: { type: 'array', items: fieldSchema },
    serveMap: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['routeId', 'args', 'output'],
        properties: {
          routeId: { type: 'string' },
          args: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['param', 'field'],
              properties: {
                param: { type: 'string' },
                field: { type: 'string' },
              },
            },
          },
          output: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['leaf', 'field'],
              properties: {
                leaf: { type: 'string' },
                field: { type: 'string' },
              },
            },
          },
        },
      },
    },
    reads: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['port', 'function', 'args'],
        properties: {
          port: { type: 'string' },
          function: { type: 'string' },
          args: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    writes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['port', 'function', 'fields'],
        properties: {
          port: { type: 'string' },
          function: { type: 'string' },
          fields: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    calls: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['usecase', 'args'],
        properties: {
          usecase: { type: 'string' },
          args: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    checks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'category', 'when'],
        properties: {
          code: { type: 'string' },
          category: { type: 'string', enum: [...CATEGORIES] },
          when: { type: 'string' },
        },
      },
    },
    computes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field', 'from', 'formula'],
        properties: {
          field: { type: 'string' },
          from: { type: 'string' },
          formula: { type: 'string' },
        },
      },
    },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'category', 'i18nKey', 'defaultTextEn'],
        properties: {
          code: { type: 'string' },
          category: { type: 'string', enum: [...CATEGORIES] },
          i18nKey: { type: 'string' },
          defaultTextEn: { type: 'string' },
        },
      },
    },
    transaction: { type: 'boolean' },
  },
} as const;

/** One field of `input` or `output`. Read by stage 4 and the materializer. */
export interface StageUsecaseField {
  name: string;
  type: string;
  required: boolean;
}

/** One route parameter mapped to an `input` field. Read by stage 4. */
export interface StageUsecaseServeArg {
  param: string;
  field: string;
}

/** One route output leaf mapped to an `output` field. Read by stage 4. */
export interface StageUsecaseServeLeaf {
  leaf: string;
  field: string;
}

/** One served route. Read by stage 4. */
export interface StageUsecaseServe {
  routeId: string;
  args: StageUsecaseServeArg[];
  output: StageUsecaseServeLeaf[];
}

/** A port read. Read by stage 5. */
export interface StageUsecaseRead {
  port: string;
  function: string;
  args: string[];
}

/** A port write. Read by stage 5. */
export interface StageUsecaseWrite {
  port: string;
  function: string;
  fields: string[];
}

/** A call to a rule or scope use case. Read by stage 4 and the materializer. */
export interface StageUsecaseCall {
  usecase: string;
  args: string[];
}

/** A refusal without an HTTP status. Read by stage 4. */
export interface StageUsecaseCheck {
  code: string;
  category: string;
  when: string;
}

/** A calculated value. `from` is an `applies` rule id, a called use case, or `default:<field>`. Read by stage 4. */
export interface StageUsecaseCompute {
  field: string;
  from: string;
  formula: string;
}

/** A rule refusal declared on this def. Read by stage 4. */
export interface StageUsecaseError {
  code: string;
  category: string;
  i18nKey: string;
  defaultTextEn: string;
}

/** The body the model sends. Read by stage 3 (the gate) and stage 4. */
export interface StageUsecaseAnswer {
  input: StageUsecaseField[];
  output: StageUsecaseField[];
  serveMap: StageUsecaseServe[];
  reads: StageUsecaseRead[];
  writes: StageUsecaseWrite[];
  calls: StageUsecaseCall[];
  checks: StageUsecaseCheck[];
  computes: StageUsecaseCompute[];
  errors: StageUsecaseError[];
  transaction: boolean;
}

/** One function of stage 2. Read by stage 3 (the gate). */
export interface StageUsecaseGatePort {
  port: string;
  function: string;
  /** Present on a write function. A write may use only these paths. */
  writeFields?: readonly string[];
}

/** Parameters and output leaves of one served route. Read by stage 3 (the gate). */
export interface StageUsecaseGateRoute {
  routeId: string;
  params: readonly string[];
  leaves: readonly string[];
}

/** Whether an `applies` rule refuses, calculates, or both. Read by stage 3 (the gate). */
export interface StageUsecaseAppliesFact {
  ruleId: string;
  refuses: boolean;
  calculates: boolean;
}

/** Facts stage 3 passes to the gate. Read by stage 3. */
export interface StageUsecaseGateFacts {
  ports: readonly StageUsecaseGatePort[];
  /** Codes from `errors.defs.ts`. */
  fixedCodes: readonly string[];
  /** Rule ids of the module. */
  moduleRuleIds: readonly string[];
  /** HTTP parameter names. A rule or scope use case cannot take one as input. */
  routeParams: readonly string[];
  routes: readonly StageUsecaseGateRoute[];
  applies: readonly StageUsecaseAppliesFact[];
}

const MODEL_KEYS = ['input', 'output', 'serveMap', 'reads', 'writes', 'calls', 'checks', 'computes', 'errors', 'transaction'] as const;

const CODE_KEYS = ['artifactType', 'name', 'serves', 'rules', 'scopes', 'grant', 'entity', 'events', 'dependencies', 'schemaVersion'] as const;

const ACTOR = /(?:^|[^A-Za-z0-9_])(sessionActor|actor(?:\.[A-Za-z_][A-Za-z0-9_]*)?)(?=$|[^A-Za-z0-9_])/;

const HTTP_WORD = /\b(bad request|not found|internal server error|method not allowed|unauthorized|forbidden|unprocessable|notfound|badrequest)\b/i;

const THREE_DIGITS = /\b\d{3}\b/;

const ACCENT = /[\u00C0-\u024F]/;

const ACTOR_INPUT = new Set(['actor', 'sessionActor']);

/** What to fix. Empty means the answer is accepted. Read by stage 3 (the repair prompt and the report). */
export function checkStageUsecase(unit: StageUsecaseUnit, facts: StageUsecaseGateFacts, answer: StageUsecaseAnswer): string[] {
  const errors: string[] = [];
  const record = answer as unknown as Record<string, unknown>;
  for (const key of CODE_KEYS) {
    if (key in record) errors.push(`do not write ${key}; the code writes it`);
  }
  for (const key of Object.keys(record)) {
    if (!MODEL_KEYS.includes(key as typeof MODEL_KEYS[number]) && !CODE_KEYS.includes(key as typeof CODE_KEYS[number])) {
      errors.push(`remove ${key}; it is not a field of writeStageUsecase`);
    }
  }

  const allowedCalls = new Set([...unit.rules.calls, ...unit.scopes]);
  const called = new Set(answer.calls.map(call => call.usecase));
  for (const call of answer.calls) {
    if (!allowedCalls.has(call.usecase)) {
      errors.push(`call ${call.usecase} is not in rules.calls or scopes; remove it or call one of: ${[...allowedCalls].join(', ') || '(none)'}`);
    }
  }
  if (unit.artifactType === 'l1Usecase' && unit.scopes.length > 0 && !unit.scopes.some(scope => called.has(scope))) {
    errors.push(`call at least one scope use case: ${unit.scopes.join(', ')}`);
  }

  const scope = unit.artifactType === 'l1ScopeUsecase';
  if (!scope) {
    for (const read of answer.reads) {
      for (const arg of read.args) {
        if (mentionsActor(arg)) errors.push(`read ${read.port}.${read.function} uses the actor; only an l1ScopeUsecase reads the actor`);
      }
    }
    for (const call of answer.calls) {
      for (const arg of call.args) {
        if (mentionsActor(arg)) errors.push(`call ${call.usecase} passes the actor; only an l1ScopeUsecase reads the actor`);
      }
    }
    for (const check of answer.checks) {
      if (mentionsActor(check.when)) errors.push(`check ${check.code} reads the actor in when; only an l1ScopeUsecase reads the actor`);
    }
    for (const compute of answer.computes) {
      if (mentionsActor(compute.formula)) errors.push(`compute ${compute.field} reads the actor in formula; only an l1ScopeUsecase reads the actor`);
    }
  }

  for (const field of answer.input) {
    if (ACTOR_INPUT.has(field.name) || field.name.startsWith('actor.')) {
      errors.push(`input ${field.name} is the actor; read the actor from the session, not from input`);
    }
  }

  if (unit.artifactType !== 'l1Usecase') {
    if (answer.serveMap.length > 0) errors.push('serveMap must be empty; this use case serves no route');
    const params = new Set(facts.routeParams);
    for (const field of answer.input) {
      if (params.has(field.name)) errors.push(`input ${field.name} is a route parameter; a rule or scope use case takes ids or data only`);
    }
  } else {
    const byRoute = new Map<string, StageUsecaseServe[]>();
    for (const entry of answer.serveMap) {
      const list = byRoute.get(entry.routeId) ?? [];
      list.push(entry);
      byRoute.set(entry.routeId, list);
    }
    const outputNames = new Set(answer.output.map(field => field.name));
    const inputNames = new Set(answer.input.map(field => field.name));
    const serves = 'serves' in unit ? unit.serves : [];
    for (const routeId of serves) {
      const entries = byRoute.get(routeId) ?? [];
      if (entries.length === 0) {
        errors.push(`route ${routeId} has no serveMap entry`);
        continue;
      }
      if (entries.length > 1) errors.push(`route ${routeId} has more than one serveMap entry`);
      const entry = entries[0];
      if (!entry) continue;
      const route = facts.routes.find(item => item.routeId === routeId);
      const params = route?.params ?? [];
      const leaves = route?.leaves ?? [];
      if (!route) errors.push(`route ${routeId} has no parameter or leaf list in the facts`);
      for (const param of params) {
        const mapped = entry.args.find(item => item.param === param);
        if (!mapped) errors.push(`route ${routeId} parameter ${param} has no args entry`);
        else if (!inputNames.has(mapped.field)) errors.push(`route ${routeId} maps ${param} to ${mapped.field}, which is not an input field`);
      }
      for (const leaf of leaves) {
        const mapped = entry.output.find(item => item.leaf === leaf);
        if (!mapped) errors.push(`route ${routeId} leaf ${leaf} has no output entry`);
        else if (!outputNames.has(mapped.field)) errors.push(`route ${routeId} maps ${leaf} to ${mapped.field}, which is not an output field`);
      }
    }
    for (const entry of answer.serveMap) {
      if (!serves.includes(entry.routeId)) errors.push(`serveMap route ${entry.routeId} is not a route this use case serves`);
    }
  }

  const ports = new Map(facts.ports.map(port => [`${port.port}.${port.function}`, port]));
  for (const read of answer.reads) {
    const key = `${read.port}.${read.function}`;
    if (!ports.has(key)) errors.push(`read ${key} is not a function of stage 2`);
  }
  for (const write of answer.writes) {
    const key = `${write.port}.${write.function}`;
    const port = ports.get(key);
    if (!port) {
      errors.push(`write ${key} is not a function of stage 2`);
      continue;
    }
    const allowed = new Set(port.writeFields ?? []);
    for (const field of write.fields) {
      if (!allowed.has(field)) errors.push(`write ${key} field ${field} is not in writeFields`);
    }
  }
  if (answer.writes.length > 0 && answer.transaction !== true) {
    errors.push('writes is not empty; set transaction to true');
  }

  const declared = new Set(answer.errors.map(error => error.code));
  const fixed = new Set(facts.fixedCodes);
  const moduleRules = new Set(facts.moduleRuleIds);
  for (const check of answer.checks) {
    if (!CATEGORIES.includes(check.category as typeof CATEGORIES[number])) {
      errors.push(`check ${check.code} category ${check.category} must be notFound, conflict, forbidden or ruleViolation`);
    }
    if (!fixed.has(check.code) && !declared.has(check.code)) {
      errors.push(`check code ${check.code} is not a fixed error code and is not declared in errors`);
    }
    refuseHttp(`check ${check.code}`, `${check.code} ${check.when}`, errors);
  }
  for (const error of answer.errors) {
    if (!moduleRules.has(error.code)) errors.push(`errors code ${error.code} is not a rule id of the module`);
    if (!CATEGORIES.includes(error.category as typeof CATEGORIES[number])) {
      errors.push(`errors ${error.code} category ${error.category} must be notFound, conflict, forbidden or ruleViolation`);
    }
    refuseHttp(`errors ${error.code}`, `${error.code} ${error.category} ${error.i18nKey} ${error.defaultTextEn}`, errors);
    if (ACCENT.test(error.defaultTextEn)) errors.push(`errors ${error.code} defaultTextEn has an accent; write English without accents`);
  }
  for (const check of answer.checks) {
    if (ACCENT.test(check.when)) errors.push(`check ${check.code} when has an accent; write English without accents`);
  }
  for (const compute of answer.computes) {
    if (ACCENT.test(compute.formula)) errors.push(`compute ${compute.field} formula has an accent; write English without accents`);
    if (!fromIsAllowed(compute.from, unit, answer)) {
      errors.push(`compute ${compute.field} from ${compute.from} must be an applies rule, a called use case, or default:<field>`);
    }
  }

  for (const ruleId of unit.rules.applies) {
    const fact = facts.applies.find(item => item.ruleId === ruleId);
    if (!fact) {
      errors.push(`rule ${ruleId} has no applies fact`);
      continue;
    }
    if (fact.refuses && !answer.checks.some(check => check.code === ruleId)) {
      errors.push(`rule ${ruleId} refuses; add a check whose code is ${ruleId}`);
    }
    if (fact.calculates && !answer.computes.some(compute => compute.from === ruleId)) {
      errors.push(`rule ${ruleId} calculates; add a compute whose from is ${ruleId}`);
    }
  }

  return errors;
}

function fromIsAllowed(from: string, unit: StageUsecaseUnit, answer: StageUsecaseAnswer): boolean {
  if (unit.rules.applies.includes(from)) return true;
  if (answer.calls.some(call => call.usecase === from)) return true;
  if (!from.startsWith('default:')) return false;
  const field = from.slice('default:'.length);
  return field.length > 0 && answer.output.some(item => item.name === field);
}

function mentionsActor(text: string): boolean {
  return ACTOR.test(text);
}

function refuseHttp(where: string, text: string, errors: string[]): void {
  if (THREE_DIGITS.test(text) || HTTP_WORD.test(text)) {
    errors.push(`${where} names an HTTP status; use code and category, with no status number or word`);
  }
}
