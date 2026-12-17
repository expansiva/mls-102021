/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.ts" enhancement="_blank"/>

import type { UsecaseAnswer, UsecaseRead } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';

export interface BodyGateParam {
  name: string;
  type: string;
  optional?: boolean;
}

export interface BodyGatePort {
  port: string;
  function: string;
  params: BodyGateParam[];
  writeFields?: string[];
}

/** Facts the code already knows. The model does not send them. */
export interface BodyGateFacts {
  ports: BodyGatePort[];
  ruleIds: string[];
  actorIds: string[];
  entityIds: string[];
  derivedPaths: string[];
}

const SCALAR = new Set(['string', 'number', 'boolean']);
const HTTP_INPUT = new Set(['page', 'pageSize', 'hasMore', 'offset', 'items', 'version']);
const GAP_NAME = /^l4Gap\.[a-z][A-Za-z0-9]*$/u;

/** Empty list means the answer is accepted. One line per violation. */
export function checkUsecaseBody(facts: BodyGateFacts, answer: UsecaseAnswer): string[] {
  const errors: string[] = [];
  for (const read of answer.reads) checkRead(facts, read, errors);
  for (const write of answer.writes) checkWrite(facts, write, errors);
  checkUnique(answer.rules.map(item => item.rule), 'rules', 'rule', errors);
  checkUnique(answer.access.map(item => item.actor), 'access', 'actor', errors);
  for (const rule of answer.rules) {
    if (!facts.ruleIds.includes(rule.rule)) errors.push(`rules ${rule.rule} is not a rule id`);
    if (rule.how.trim() === '') errors.push(`rules ${rule.rule} how is empty`);
  }
  for (const access of answer.access) {
    if (!facts.actorIds.includes(access.actor)) errors.push(`access ${access.actor} is not an actor id`);
    if (access.how.trim() === '') errors.push(`access ${access.actor} how is empty`);
  }
  for (const field of [...answer.input, ...answer.output]) checkType(facts, field.name, field.type, errors);
  for (const gap of answer.gaps) checkGap(answer, gap.name, gap.text, errors);
  for (const field of answer.input) {
    if (field.required && isDerivedName(field.name, facts.derivedPaths)) {
      errors.push(`input ${field.name} is a derived field and cannot be required`);
    }
    if (HTTP_INPUT.has(field.name)) errors.push(`input ${field.name} is an HTTP form`);
  }
  const seenCode = new Set<string>();
  for (const error of answer.errors) {
    if (error.code.trim() === '') errors.push('errors code is empty');
    if (seenCode.has(error.code)) errors.push(`errors ${error.code} is duplicated`);
    seenCode.add(error.code);
  }
  return errors;
}

function checkRead(facts: BodyGateFacts, read: UsecaseRead, errors: string[]): void {
  const port = findPort(facts, read.port, read.function);
  if (!port) {
    errors.push(`read ${read.port}.${read.function} is not a port function`);
    return;
  }
  checkReadArgs(read, port.params, errors);
}

function checkWrite(
  facts: BodyGateFacts,
  write: { port: string; function: string; fields: string[] },
  errors: string[],
): void {
  const port = findPort(facts, write.port, write.function);
  if (!port) {
    errors.push(`write ${write.port}.${write.function} is not a port function`);
    return;
  }
  const allowed = port.writeFields ?? [];
  if (!port.writeFields && write.fields.length > 0) {
    errors.push(`write ${write.port}.${write.function} has no write fields`);
  }
  for (const field of write.fields) {
    if (!allowed.includes(field)) errors.push(`write ${write.port}.${write.function} field ${field} is not a write field`);
  }
}

function checkType(facts: BodyGateFacts, name: string, type: string, errors: string[]): void {
  if (SCALAR.has(type)) return;
  const entity = type.endsWith('[]') ? type.slice(0, -2) : type;
  if (!facts.entityIds.includes(entity)) {
    errors.push(`type ${name}: ${type} is not a scalar or an entity`);
  }
}

function checkGap(answer: UsecaseAnswer, name: string, text: string, errors: string[]): void {
  if (!GAP_NAME.test(name)) errors.push(`gaps ${name} is not l4Gap.<camelCase>`);
  if (text.trim() === '') errors.push(`gaps ${name} text is empty`);
  const match = answer.errors.some(error => error.code === name && error.category === 'unavailable');
  if (!match) errors.push(`gaps ${name} needs an unavailable error with the same code`);
}

function checkUnique(values: readonly string[], list: string, label: string, errors: string[]): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) errors.push(`${list} ${label} ${value} is repeated`);
    seen.add(value);
  }
}

function isDerivedName(name: string, derivedPaths: readonly string[]): boolean {
  return derivedPaths.some(path => path === name || path.split('.').at(-1) === name);
}

function findPort(facts: BodyGateFacts, port: string, fn: string): BodyGatePort | undefined {
  return facts.ports.find(item => item.port === port && item.function === fn);
}

/** `reads[].args` follow the port params in order. A trailing optional param may be left out. */
function checkReadArgs(read: UsecaseRead, params: readonly BodyGateParam[], errors: string[]): void {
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

/** A type that is one quoted literal, such as `"parentId"`. A union is not a literal. */
function literalOf(type: string): string | null {
  const match = /^"([^"]+)"$/u.exec(type.trim());
  return match?.[1] ?? null;
}
