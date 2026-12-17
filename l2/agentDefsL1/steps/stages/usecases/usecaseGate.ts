/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.ts" enhancement="_blank"/>

import { scopeContract, type StageUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

/** Written on the def by stage 3. The model does not send it. Read by stage 4 and the materializer. */
export const STAGE_USECASE_SCHEMA = '2026-12-16-l1-usecase-v1';

/** Tool the model calls once. Read by stage 3 (the prompt step). */
export const WRITE_STAGE_USECASE = 'writeStageUsecase';

export const CATEGORIES = ['notFound', 'conflict', 'forbidden', 'ruleViolation', 'unavailable'] as const;

const CATEGORY_LIST = 'notFound, conflict, forbidden, ruleViolation or unavailable';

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
  required: ['input', 'output', 'reads', 'writes', 'calls', 'checks', 'computes', 'errors', 'transaction', 'serves'],
  properties: {
    input: { type: 'array', items: fieldSchema },
    output: { type: 'array', items: fieldSchema },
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
        required: ['code', 'category', 'defaultTextEn'],
        properties: {
          code: { type: 'string' },
          category: { type: 'string', enum: [...CATEGORIES] },
          defaultTextEn: { type: 'string' },
        },
      },
    },
    transaction: { type: 'boolean' },
    serves: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'args'],
        properties: {
          key: { type: 'string' },
          args: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['param', 'input'],
              properties: {
                param: { type: 'string' },
                input: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
} as const;

/** One field of `input` or `output`. Read by stage 4 and the materializer. */
export interface StageUsecaseField {
  name: string;
  type: string;
  required: boolean;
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

/** A rule refusal declared on this def. Read by stage 4. `i18nKey` is written by the code. */
export interface StageUsecaseError {
  code: string;
  category: string;
  /** `<module>.errors.<code>`. The model does not send it. Stage 4 and the materializer read it. */
  i18nKey?: string;
  defaultTextEn: string;
}

/** The key stage 3 writes on each `errors` entry. The model does not choose it. */
export function usecaseI18nKey(moduleName: string, code: string): string {
  return `${moduleName}.errors.${code}`;
}

/** One request parameter mapped onto an input. The code writes this on the def. */
export interface StageUsecaseServeArg {
  param: string;
  input: string;
}

/** One served request. An internal use case sends `[]`. */
export interface StageUsecaseServe {
  key: string;
  args: StageUsecaseServeArg[];
}

/** The body the model sends. Read by stage 3 (the gate) and stage 4. */
export interface StageUsecaseAnswer {
  input: StageUsecaseField[];
  output: StageUsecaseField[];
  reads: StageUsecaseRead[];
  writes: StageUsecaseWrite[];
  calls: StageUsecaseCall[];
  checks: StageUsecaseCheck[];
  computes: StageUsecaseCompute[];
  errors: StageUsecaseError[];
  transaction: boolean;
  /** Request key to input. `[]` on an internal use case. Older answers omit it. */
  serves?: StageUsecaseServe[];
}

/** One function of stage 2. Read by stage 3 (the gate). */
export interface StageUsecaseGatePort {
  port: string;
  function: string;
  /** Present on a write function. A write may use only these paths. */
  writeFields?: readonly string[];
  /** When present, `reads[].args` must follow these params in order. Omitted facts skip the check. */
  params?: readonly StageUsecasePortParam[];
}

/** One parameter of a stage 2 port function. A quoted `type` is a literal the read must pass. */
export interface StageUsecasePortParam {
  name: string;
  type: string;
  optional?: boolean;
}

/** One parameter of a request this use case serves. Read by the stage 4 gate. */
export interface StageUsecaseServedParam {
  name: string;
  dest: string;
}

/** One request this use case serves, as the endpoint def wrote it. Read by the stage 4 gate. */
export interface StageUsecaseServed {
  key: string;
  params: readonly StageUsecaseServedParam[];
  rules: readonly string[];
  /** Rules the request lists in its `computed` entries (the stage 3 answer). They are linked to the request too. */
  computedRules?: readonly string[];
  mustCall: readonly string[];
  entity: string;
  slice: string;
}

/** One input of an internal use case already written. Read by the stage 4 gate. */
export interface StageUsecaseCalleeInput {
  name: string;
  type: string;
  /** Absent means required, so older facts keep the previous check. */
  required?: boolean;
}

/** One output of an internal use case already written. Read by the stage 4 gate. */
export interface StageUsecaseCalleeOutput {
  name: string;
  required: boolean;
}

/** Facts stage 3 passes to the gate. Read by stage 3. */
export interface StageUsecaseGateFacts {
  ports: readonly StageUsecaseGatePort[];
  /** Codes from `errors.defs.ts`. */
  fixedCodes: readonly string[];
  /** Rule ids of the module. */
  moduleRuleIds: readonly string[];
  /** Keys of `sessionActor` on `Ports.defs.ts`. Omitted facts use the stage 2 contract. */
  sessionActor?: readonly string[];
  /**
   * Ports of the unit entity and of entities one foreign key away.
   * A read or a write outside this list is refused. Omitted facts do not apply the check.
   */
  unitPorts?: readonly string[];
  /** Names of the module's `l1RuleUsecase` units. A call may name one even when it is not in `rules.calls`. */
  ruleUsecases?: readonly string[];
  /** Module name. When set, an `errors` entry that brings `i18nKey` must be `<module>.errors.<code>`. */
  moduleName?: string;
  /** Requests this use case serves. Omitted facts skip the coverage checks. */
  served?: readonly StageUsecaseServed[];
  /** Paths of the fields the L4 marks `derived`. Omitted facts skip the derived check. */
  derivedFields?: readonly string[];
  /** Rule ids that have an internal use case. Omitted facts skip the copy check. */
  internalRules?: readonly string[];
  /** Inputs of internal use cases already written, keyed by the call name. Omitted facts skip the argument check. */
  calleeInputs?: Readonly<Record<string, readonly StageUsecaseCalleeInput[]>>;
  /** Outputs of internal use cases already written. Omitted facts skip the absent-value checks. */
  calleeOutputs?: Readonly<Record<string, readonly StageUsecaseCalleeOutput[]>>;
  /** How many `checks` each written internal has. Used only to tell a check-only internal from one that returns a value. */
  calleeCheckCounts?: Readonly<Record<string, number>>;
}

const MODEL_KEYS = ['input', 'output', 'reads', 'writes', 'calls', 'checks', 'computes', 'errors', 'transaction', 'serves'] as const;

/** HTTP form on an internal use case. An id is data and is allowed. */
const HTTP_FORM = new Set(['page', 'pageSize', 'hasMore', 'offset', 'version', 'items']);

const CODE_KEYS = ['artifactType', 'name', 'rules', 'scopes', 'grant', 'entity', 'events', 'dependencies', 'schemaVersion'] as const;

const ACTOR = /(?:^|[^A-Za-z0-9_])(sessionActor|actor(?:\.[A-Za-z_][A-Za-z0-9_]*)?)(?=$|[^A-Za-z0-9_])/;

const HTTP_STATUS = /\b[1-5]\d\d\b/;

const HTTP_WORD = /\bHTTP\b/;

const ACCENT = /[\u00C0-\u024F]/;

const ACTOR_INPUT = new Set(['actor', 'sessionActor']);

/** What to fix. Empty means the answer is accepted. Read by stage 3 (the repair prompt and the report). */
export function checkStageUsecase(unit: StageUsecaseUnit, facts: StageUsecaseGateFacts, answer: StageUsecaseAnswer): string[] {
  const errors: string[] = [];
  const record = answer as unknown as Record<string, unknown>;
  const serves = Array.isArray(answer.serves) ? answer.serves : [];
  for (const key of CODE_KEYS) {
    if (key in record) errors.push(`do not write ${key}; the code writes it`);
  }
  if (unit.artifactType === 'l1Usecase') {
    const served = new Set(unit.serves);
    const inputs = new Set(answer.input.map(field => field.name));
    for (const row of serves) {
      if (!served.has(row.key)) errors.push(`serves ${row.key}: not a request this use case serves`);
      for (const arg of row.args ?? []) {
        if (!inputs.has(arg.input)) errors.push(`serves ${row.key}: input ${arg.input} is not declared`);
      }
    }
  } else if (serves.length > 0) {
    errors.push('an internal use case writes serves as []');
  }
  for (const key of Object.keys(record)) {
    if (!MODEL_KEYS.includes(key as typeof MODEL_KEYS[number]) && !CODE_KEYS.includes(key as typeof CODE_KEYS[number])) {
      errors.push(`remove ${key}; it is not a field of writeStageUsecase`);
    }
  }

  const allowedCalls = new Set([...unit.rules.calls, ...unit.scopes, ...(facts.ruleUsecases ?? [])]);
  const called = new Set(answer.calls.map(call => call.usecase));
  for (const call of answer.calls) {
    if (!allowedCalls.has(call.usecase)) {
      errors.push(`call ${call.usecase} is not in rules.calls or scopes or a module l1RuleUsecase; remove it or call one of: ${[...allowedCalls].join(', ') || '(none)'}`);
    }
  }
  if (unit.artifactType === 'l1Usecase' && unit.scopes.length > 0 && !unit.scopes.some(scope => called.has(scope))) {
    errors.push(`call at least one scope use case: ${unit.scopes.join(', ')}`);
  }

  const scope = unit.artifactType === 'l1ScopeUsecase';
  const actorFields = new Set(facts.sessionActor ?? ['mdmId', 'organization', 'roles']);
  if (scope) {
    if (answer.writes.length || answer.checks.length) {
      errors.push('an l1ScopeUsecase filters records; writes and checks stay empty');
    }
    for (const compute of answer.computes) {
      if (/\broles\b/u.test(`${compute.from} ${compute.formula}`)) {
        errors.push(`compute ${compute.field} cites roles; the code decides the role from appliesTo and passThroughFor`);
      }
    }
    const contract = scopeContract(unit.artifactType === 'l1ScopeUsecase' ? unit.entity : '');
    if (!sameFields(answer.input, contract.input) || !sameFields(answer.output, contract.output)) {
      errors.push(`scope input is records: ${contract.input[0]?.type ?? ''}; scope output is visible: ${contract.output[0]?.type ?? ''}`);
    }
  }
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
    for (const field of [...answer.input, ...answer.output]) {
      if (HTTP_FORM.has(field.name)) {
        errors.push(`field ${field.name} is HTTP form; an internal use case takes ids or data, not page, pageSize, hasMore, offset, version or a list envelope`);
      }
    }
  }

  const ports = new Map(facts.ports.map(port => [`${port.port}.${port.function}`, port]));
  const unitPorts = facts.unitPorts ? new Set(facts.unitPorts) : null;
  for (const read of answer.reads) {
    if (unitPorts && !unitPorts.has(read.port)) {
      errors.push(`read ${read.port} is not a port of this unit`);
      continue;
    }
    const key = `${read.port}.${read.function}`;
    const port = ports.get(key);
    if (!port) errors.push(`read ${key} is not a function of stage 2`);
    else if (port.params) checkReadArgs(read, port.params, errors);
  }
  for (const write of answer.writes) {
    if (unitPorts && !unitPorts.has(write.port)) {
      errors.push(`write ${write.port} is not a port of this unit`);
      continue;
    }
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
    errors.push('writes is not empty; set transaction to true (the writes run inside Ports.transaction)');
  }

  const declared = new Set(answer.errors.map(error => error.code));
  const fixed = new Set(facts.fixedCodes);
  const moduleRules = new Set(facts.moduleRuleIds);
  for (const check of answer.checks) {
    if (!CATEGORIES.includes(check.category as typeof CATEGORIES[number])) {
      errors.push(`check ${check.code} category ${check.category} must be ${CATEGORY_LIST}`);
    }
    if (!fixed.has(check.code) && !declared.has(check.code)) {
      errors.push(`check code ${check.code} is not a fixed error code and is not declared in errors`);
    }
    refuseHttp(`check ${check.code}`, check.when, errors);
  }
  for (const error of answer.errors) {
    if (!moduleRules.has(error.code)) errors.push(`errors code ${error.code} is not a rule id of the module`);
    if (!CATEGORIES.includes(error.category as typeof CATEGORIES[number])) {
      errors.push(`errors ${error.code} category ${error.category} must be ${CATEGORY_LIST}`);
    }
    refuseHttp(`errors ${error.code}`, error.defaultTextEn, errors);
    if (ACCENT.test(error.defaultTextEn)) errors.push(`errors ${error.code} defaultTextEn has an accent; write English without accents`);
    if (facts.moduleName && error.i18nKey !== undefined && error.i18nKey !== usecaseI18nKey(facts.moduleName, error.code)) {
      errors.push(`errors ${error.code} i18nKey is ${usecaseI18nKey(facts.moduleName, error.code)}`);
    }
  }
  for (const field of answer.input) {
    if (!inputUsed(field.name, answer)) errors.push(`input ${field.name} is not used`);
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
  if (facts.derivedFields && facts.served && unit.artifactType === 'l1Usecase') {
    // "The derived field has a rule" is what stage 3 linked to the served requests, never a match by name.
    const linked = new Set<string>([
      ...facts.served.flatMap(request => [...request.rules, ...(request.computedRules ?? [])]),
      ...unit.rules.applies,
      ...unit.rules.calls,
    ]);
    for (const compute of answer.computes) {
      if (!isDerivedField(compute.field, facts.derivedFields)) continue;
      if (!linked.has(compute.from)) {
        errors.push(`compute ${compute.field} is a derived field and no rule linked to the served requests computes it (from ${compute.from}); return the field absent, do not compute it and do not read it from another source`);
      }
    }
  }

  refuseActorFields(answer, actorFields, errors);

  const internal = new Set(facts.internalRules ?? []);
  for (const ruleId of unit.rules.applies) {
    if (internal.has(ruleId)) continue;
    if (!ruleCited(ruleId, answer)) errors.push(`rule ${ruleId} in applies is cited by no check code and no computes from`);
  }
  if (facts.served && unit.artifactType === 'l1Usecase') {
    const covered = new Set(['filter', 'identity', 'writeField']);
    const declared = new Set(answer.input.map(field => field.name));
    const byKey = new Map(serves.map(row => [row.key, row]));
    const applies = new Set(unit.rules.applies);
    for (const request of facts.served) {
      const row = byKey.get(request.key);
      for (const param of request.params) {
        if (!covered.has(param.dest)) continue;
        const arg = row?.args?.find(item => item.param === param.name);
        if (!arg || !declared.has(arg.input)) errors.push(`serves ${request.key}: parameter ${param.name} has no input`);
      }
      for (const ruleId of request.rules) {
        if (applies.has(ruleId) || internal.has(ruleId)) continue;
        if (!ruleCited(ruleId, answer)) {
          errors.push(`rule ${ruleId} is cited by no check code, no computes from and no unavailable refusal`);
        }
      }
    }
  }
  if (facts.internalRules) {
    for (const ruleId of facts.internalRules) {
      if (unit.artifactType === 'l1RuleUsecase' && unit.name === ruleId) continue;
      // `computes.from` may name a use case the answer calls, and the internal of a rule is named by the rule id: when the answer calls it, that `from` uses its result and is not a copy.
      const callsIt = answer.calls.some(call => call.usecase === ruleId);
      const copied = answer.checks.some(check => check.code === ruleId)
        || (!callsIt && answer.computes.some(compute => compute.from === ruleId));
      if (!copied) continue;
      // The repair must not make the model drop the rule of this unit to obey: it names what to keep and what to remove.
      if (unit.artifactType === 'l1RuleUsecase') {
        errors.push(`keep the rule of this unit (${unit.name}); remove only the copy of ${ruleId}, which has its own internal use case`);
      } else {
        errors.push(`rule ${ruleId} has an internal use case; call it, do not copy it`);
      }
    }
  }
  if (unit.artifactType === 'l1Usecase') {
    const called = new Set(answer.calls.map(call => call.usecase));
    const readOnly = readOnlyBody(facts);
    for (const name of unit.rules.calls) {
      if (called.has(name)) continue;
      // The only way out of `rules.calls`: a read leaves out a check-only rule. The renderer then drops it from `rules.calls`.
      if (readOnly && checkOnlyInternal(facts, name)) continue;
      errors.push(`rules.calls ${name} has no call`);
    }
  }
  if (facts.calleeInputs) {
    for (const call of answer.calls) {
      const inputs = facts.calleeInputs[call.usecase];
      if (!inputs) continue;
      const names = new Set(inputs.map(input => input.name));
      const passed = new Set(call.args);
      for (const arg of call.args) {
        if (!names.has(arg)) errors.push(`call ${call.usecase} arg ${arg} is not an input of ${call.usecase}; args are the input names of the called use case: ${[...names].join(', ')}`);
      }
      for (const input of inputs) {
        if (input.required === false) continue;
        if (!passed.has(input.name)) errors.push(`call ${call.usecase} misses ${input.name}`);
      }
    }
  }
  if (unit.artifactType === 'l1Usecase' && readOnlyBody(facts)) {
    for (const call of answer.calls) {
      if (checkOnlyInternal(facts, call.usecase)) errors.push(`call ${call.usecase} runs the validation of a write; a read does not run the validation of a write`);
    }
  }
  refusePreparedInput(answer, facts, errors);
  refuseAbsentValue(answer, facts, errors);

  return errors;
}

/** Every request the body serves is a read slice (`list`, `record` or `loose`). */
function readOnlyBody(facts: StageUsecaseGateFacts): boolean {
  const served = facts.served ?? [];
  return served.length > 0 && served.every(request => request.slice === 'list' || request.slice === 'record' || request.slice === 'loose');
}

/** A read-only body may skip a rule whose internal only checks and returns nothing. The shape comes from the written def. */
function checkOnlyInternal(facts: StageUsecaseGateFacts, name: string): boolean {
  const checks = facts.calleeCheckCounts?.[name];
  const output = facts.calleeOutputs?.[name];
  if (checks === undefined || output === undefined) return false;
  return checks > 0 && output.length === 0;
}

/** The caller must not compute a field that is an input of a use case it calls. The internal reads that value. */
function refusePreparedInput(answer: StageUsecaseAnswer, facts: StageUsecaseGateFacts, errors: string[]): void {
  if (!facts.calleeInputs) return;
  for (const call of answer.calls) {
    // A scope takes the rows from its caller by contract: `records` is the caller's to build.
    if (call.usecase.startsWith('scope:')) continue;
    const inputs = facts.calleeInputs[call.usecase];
    if (!inputs) continue;
    const names = new Set(inputs.map(input => input.name));
    for (const compute of answer.computes) {
      if (!names.has(compute.field)) continue;
      errors.push(`compute ${compute.field} prepares an input of ${call.usecase}; the internal reads the value itself`);
    }
  }
}

const ABSENT = 'an absent value stays absent';

/** An optional output or input must not fill a required input, and must not become a required output. */
function refuseAbsentValue(answer: StageUsecaseAnswer, facts: StageUsecaseGateFacts, errors: string[]): void {
  const outputs = facts.calleeOutputs;
  if (!outputs) return;
  const optionalInputs = new Set(answer.input.filter(field => field.required === false).map(field => field.name));
  for (const call of answer.calls) {
    const inputs = facts.calleeInputs?.[call.usecase] ?? [];
    const requiredInputs = new Set(inputs.filter(input => input.required !== false).map(input => input.name));
    const optionalOut = new Set<string>();
    for (const other of answer.calls) {
      if (other.usecase === call.usecase) continue;
      for (const field of outputs[other.usecase] ?? []) if (!field.required) optionalOut.add(field.name);
    }
    for (const arg of call.args) {
      if (!requiredInputs.has(arg)) continue;
      if (!optionalOut.has(arg) && !optionalInputs.has(arg)) continue;
      errors.push(`call ${call.usecase} arg ${arg} fills a required input from an absent value; ${ABSENT}`);
    }
  }
  for (const field of answer.output) {
    if (!field.required) continue;
    for (const call of answer.calls) {
      const match = (outputs[call.usecase] ?? []).find(item => item.name === field.name && !item.required);
      if (!match) continue;
      errors.push(`output ${field.name} is required but ${call.usecase} returns it absent; ${ABSENT}`);
    }
  }
}

/** `reads[].args` follow the port params in order. A trailing optional param may be left out; a required one and a literal one may not. */
function checkReadArgs(read: StageUsecaseRead, params: readonly StageUsecasePortParam[], errors: string[]): void {
  const listed = params.map(param => `${param.name}${param.optional ? '?' : ''}: ${param.type}`).join(', ') || '(none)';
  let needed = 0;
  params.forEach((param, index) => { if (!param.optional) needed = index + 1; });
  if (read.args.length < needed || read.args.length > params.length) {
    errors.push(`read ${read.port}.${read.function} args must match params in order: ${listed}`);
    return;
  }
  read.args.forEach((arg, index) => {
    const param = params[index];
    if (!param) return;
    if (literalOf(param.type) === null) return;
    if (arg !== param.type) {
      errors.push(`read ${read.port}.${read.function} arg ${index + 1} must be the literal ${param.type}; params: ${listed}`);
    }
  });
}

/** A type that is one quoted literal, such as `"veiculoId"`. A union is not a literal. */
function literalOf(type: string): string | null {
  const match = /^"([^"]+)"$/u.exec(type.trim());
  return match?.[1] ?? null;
}

/** A rule is cited by a check, a compute, or an unavailable refusal that names it. */
function ruleCited(ruleId: string, answer: StageUsecaseAnswer): boolean {
  return answer.checks.some(check => check.code === ruleId)
    || answer.computes.some(compute => compute.from === ruleId)
    || answer.errors.some(error => error.code === ruleId && error.category === 'unavailable');
}

function sameFields(
  got: ReadonlyArray<{ name: string; type: string; required: boolean }>,
  expected: ReadonlyArray<{ name: string; type: string; required: true }>,
): boolean {
  if (got.length !== expected.length) return false;
  return expected.every((field, index) => {
    const item = got[index];
    return !!item && item.name === field.name && item.type === field.type && item.required === true;
  });
}

function refuseActorFields(answer: StageUsecaseAnswer, allowed: ReadonlySet<string>, errors: string[]): void {
  const texts = [
    ...answer.reads.flatMap(read => read.args),
    ...answer.calls.flatMap(call => call.args),
    ...answer.checks.map(check => check.when),
    ...answer.computes.map(compute => compute.formula),
    ...answer.errors.map(error => error.defaultTextEn),
  ];
  const seen = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(/(?:^|[^A-Za-z0-9_])(?:actor|sessionActor)\.([A-Za-z_][A-Za-z0-9_]*)/gu)) {
      const field = match[1] ?? '';
      if (!field || allowed.has(field) || seen.has(field)) continue;
      seen.add(field);
      const listed = [...allowed].join(', ') || '(none)';
      errors.push(`actor.${field} is not on sessionActor (${listed})`);
    }
  }
}

/** The compute names a derived field of the L4: the whole path, or its last segment. */
function isDerivedField(field: string, derived: readonly string[]): boolean {
  const name = field.trim();
  if (!name) return false;
  return derived.some(path => path === name || path.split('.').at(-1) === name.split('.').at(-1));
}

function fromIsAllowed(from: string, unit: StageUsecaseUnit, answer: StageUsecaseAnswer): boolean {
  if (unit.artifactType === 'l1RuleUsecase' && from.startsWith('default:')) return false;
  if (unit.rules.applies.includes(from)) return true;
  if (answer.calls.some(call => call.usecase === from)) return true;
  if (!from.startsWith('default:')) return false;
  const field = from.slice('default:'.length);
  return field.length > 0 && answer.output.some(item => item.name === field);
}

/** A write path uses input `name`: the path is the input, a group, a subpath, or the same last segment. */
function writeFieldUsesInput(name: string, field: string): boolean {
  if (field === name || field.startsWith(`${name}.`) || name.startsWith(`${field}.`)) return true;
  const last = field.slice(field.lastIndexOf('.') + 1);
  return last === name;
}

function inputUsed(name: string, answer: StageUsecaseAnswer): boolean {
  const needle = new RegExp(`(?:^|[^A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?=$|[^A-Za-z0-9_])`, 'u');
  const texts = [
    ...answer.reads.flatMap(read => read.args),
    ...answer.calls.flatMap(call => call.args),
    ...(answer.serves ?? []).flatMap(row => row.args.map(arg => arg.input)),
    ...answer.checks.map(check => check.when),
    ...answer.computes.map(compute => compute.formula),
  ];
  if (texts.some(text => needle.test(text))) return true;
  return answer.writes.some(write => write.fields.some(field => writeFieldUsesInput(name, field)));
}

function mentionsActor(text: string): boolean {
  return ACTOR.test(text);
}

function refuseHttp(where: string, text: string, errors: string[]): void {
  if (HTTP_STATUS.test(text) || HTTP_WORD.test(text)) {
    errors.push(`${where} names an HTTP status; use code and category, with no status number or word`);
  }
}
