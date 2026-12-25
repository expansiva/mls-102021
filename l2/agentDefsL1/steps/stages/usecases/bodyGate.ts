/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.ts" enhancement="_blank"/>

import ts from 'typescript';

import type { UsecaseAnswer, UsecaseRead, UsecaseWrite } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { readOutputTypes } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.js';

export interface BodyGateParam {
  name: string;
  type: string;
  optional?: boolean;
}

export interface BodyGatePort {
  port: string;
  /** `data.entity` of the port def. */
  entity: string;
  function: string;
  params: BodyGateParam[];
  writeFields?: string[];
}

/** State machine of one entity, as its L4 declares it. */
export interface BodyGateLifecycle {
  stateField: string;
  transitionIds: string[];
}

/** Facts the code already knows. The model does not send them. */
export interface BodyGateFacts {
  ports: BodyGatePort[];
  ruleIds: string[];
  /** `<Entity>.<path>` of every field in `record.fields` of the L4 ontology. `rules` may cite one. */
  l4Fields: string[];
  /** By entity, `<Entity>.<path>` of the fields marked `derived` in the L4, without root `id` and `version` and platform groups. */
  derivedFields: Record<string, string[]>;
  actorIds: string[];
  /** Actors of each route this use case serves, as the L2 contract declares them. */
  routeActors: Array<{ route: string; actors: string[] }>;
  entityIds: string[];
  /** Subjects of the notes and decisions the package shows, and the names the current def cites in `rules`. */
  noteSubjects: string[];
  /** Leaf names, by entity, that are derived or not required in the L4. */
  optionalLeaves: Record<string, string[]>;
  /** Actors whose L4 access sets a non-empty `personEntity`. */
  actorPersons: Array<{ actorId: string; personEntity: string }>;
  /** Record leaves, by entity. `to` lists the entity ids the leaf points at. */
  recordLeaves: Record<string, Array<{ name: string; to: string[] }>>;
  /** By entity, only for the entities with transitions in the L4. */
  lifecycles: Record<string, BodyGateLifecycle>;
}

const SCALAR = new Set(['string', 'number', 'boolean']);
const HTTP_INPUT = new Set(['page', 'pageSize', 'hasMore', 'offset', 'items']);
const GAP_NAME = /^l4Gap\.[a-z][A-Za-z0-9]*$/u;
const NOTE_SUBJECT = /^[a-z][A-Za-z0-9]*$/u;
/** A letter or combining mark outside ASCII. The texts of a def are English. Punctuation and symbols pass. */
const ACCENTED = /(?![A-Za-z])[\p{L}\p{M}]/u;

/** Empty list means the answer is accepted. One line per violation. */
export function checkUsecaseBody(facts: BodyGateFacts, answer: UsecaseAnswer, usecase: string): string[] {
  const types = readOutputTypes(answer.output, usecase, facts.entityIds);
  const errors: string[] = [...types.errors];
  for (const comment of commentsOf(answer.output)) {
    if (ACCENTED.test(comment)) errors.push(`output comment is not in English (accented letter): ${comment.replace(/\s+/gu, ' ')}`);
  }
  for (const read of answer.reads) checkRead(facts, read, errors);
  for (const write of answer.writes) checkWrite(facts, write, errors);
  checkUnique(answer.rules.map(item => item.rule), 'rules', 'rule', errors);
  checkUnique(answer.access.map(item => item.actor), 'access', 'actor', errors);
  for (const note of answer.notes) {
    if (!NOTE_SUBJECT.test(note.subject)) errors.push(`notes ${note.subject} subject is not camelCase`);
    if (note.decided.trim() === '') errors.push(`notes ${note.subject} decided is empty`);
  }
  const answerSubjects = answer.notes.map(note => note.subject);
  checkUnique(answerSubjects, 'notes', 'subject', errors);
  const subjects = [...facts.noteSubjects, ...answerSubjects];
  for (const rule of answer.rules) {
    if (!facts.ruleIds.includes(rule.rule) && !facts.l4Fields.includes(rule.rule) && !subjects.includes(rule.rule)) {
      errors.push(`rules ${rule.rule} is not a rule id, an L4 field or the subject of a note`);
    }
    if (rule.how.trim() === '') errors.push(`rules ${rule.rule} how is empty`);
    if (ACCENTED.test(rule.how)) errors.push(`rules ${rule.rule} how is not in English (accented letter)`);
  }
  for (const access of answer.access) {
    if (!facts.actorIds.includes(access.actor)) errors.push(`access ${access.actor} is not an actor id`);
    if (access.how.trim() === '') errors.push(`access ${access.actor} how is empty`);
    if (ACCENTED.test(access.how)) errors.push(`access ${access.actor} how is not in English (accented letter)`);
  }
  checkDerived(facts, answer, types.models, errors);
  checkRouteActors(facts, answer, errors);
  for (const field of answer.input) checkType(facts, field.name, field.type, errors);
  for (const gap of answer.gaps) checkGap(answer, subjects, gap.name, gap.text, errors);
  for (const field of answer.input) {
    if (HTTP_INPUT.has(field.name)) errors.push(`input ${field.name} is an HTTP form`);
    if (field.name === 'actor') errors.push('input actor collides with the actor the code adds');
    const actor = sessionActor(facts, answer, field.name);
    if (actor) errors.push(`input ${field.name} is the id of the acting user; the acting user comes from input.actor`);
  }
  const seenCode = new Set<string>();
  for (const error of answer.errors) {
    if (error.code.trim() === '') errors.push('errors code is empty');
    if (seenCode.has(error.code)) errors.push(`errors ${error.code} is duplicated`);
    seenCode.add(error.code);
  }
  return errors;
}

/** The comments of a TypeScript text. A string literal is not a comment. */
function commentsOf(text: string): string[] {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
  const comments: string[] = [];
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia) comments.push(scanner.getTokenText());
  }
  return comments;
}

/**
 * Each derived field of an entity the output cites is mentioned in `rules`: as the `rule`, or by the field name in a `how`.
 * The code does not judge the calculation.
 */
function checkDerived(facts: BodyGateFacts, answer: UsecaseAnswer, models: readonly string[], errors: string[]): void {
  const rules = new Set(answer.rules.map(item => item.rule));
  const words = new Set(answer.rules.flatMap(item => item.how.split(/[^A-Za-z0-9_]+/u)));
  for (const entity of models) {
    for (const path of facts.derivedFields[entity] ?? []) {
      if (rules.has(path) || words.has(lastSegment(path))) continue;
      errors.push(`output returns ${entity}: say in rules how ${path} is filled, or why it is absent`);
    }
  }
}

/** Every actor of every route served is in `access`. Only presence: the `how` prose is not read. */
function checkRouteActors(facts: BodyGateFacts, answer: UsecaseAnswer, errors: string[]): void {
  const covered = new Set(answer.access.map(item => item.actor));
  for (const { route, actors } of facts.routeActors) {
    for (const actor of actors) {
      if (!covered.has(actor)) errors.push(`access does not cover ${actor}, an actor of route ${route}`);
    }
  }
}

function checkRead(facts: BodyGateFacts, read: UsecaseRead, errors: string[]): void {
  const port = findPort(facts, read.port, read.function);
  if (!port) {
    errors.push(`read ${read.port}.${read.function} is not a port function`);
    return;
  }
  checkReadArgs(read, port.params, errors);
}

function checkWrite(facts: BodyGateFacts, write: UsecaseWrite, errors: string[]): void {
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
  checkTransition(facts, port, write, errors);
}

/** A write moves the state when it is `transition`, or is not `create` and sets the state field. */
function checkTransition(facts: BodyGateFacts, port: BodyGatePort, write: UsecaseWrite, errors: string[]): void {
  const lifecycle = facts.lifecycles[port.entity];
  if (!lifecycle) return;
  const id = write.transition ?? '';
  const moves = port.function === 'transition'
    || (port.function !== 'create' && write.fields.includes(lifecycle.stateField));
  const call = `write ${write.port}.${write.function}`;
  const ids = lifecycle.transitionIds.join(', ');
  if (!moves) {
    if (id !== '') errors.push(`${call} does not move the state; transition is empty`);
  } else if (id === '') {
    errors.push(`${call} moves ${port.entity} to another state; name the transition: ${ids}`);
  } else if (!lifecycle.transitionIds.includes(id)) {
    errors.push(`${call} transition ${id} is not a transition of ${port.entity}; use one of ${ids}`);
  }
}

function checkType(facts: BodyGateFacts, name: string, type: string, errors: string[]): void {
  const normalized = type.replace(/\s+/gu, ' ').trim();
  const base = normalized.endsWith(' | null') ? normalized.slice(0, -' | null'.length) : normalized;
  if (SCALAR.has(base)) return;
  if (isLiteralUnion(normalized)) return;
  const entity = base.endsWith('[]') ? base.slice(0, -2) : base;
  if (!facts.entityIds.includes(entity)) {
    errors.push(`type ${name}: ${type} is not a scalar, an entity or a union of literals`);
  }
}

/** Quoted literals joined by `|`, with or without `null`. */
function isLiteralUnion(type: string): boolean {
  const parts = type.split('|').map(part => part.trim());
  const literals = parts.filter(part => part !== 'null');
  return literals.length > 0 && literals.every(part => /^"[^"]*"$/u.test(part));
}

function checkGap(answer: UsecaseAnswer, subjects: readonly string[], name: string, text: string, errors: string[]): void {
  if (!GAP_NAME.test(name)) errors.push(`gaps ${name} is not l4Gap.<camelCase>`);
  if (!subjects.some(subject => name === `l4Gap.${subject}`)) errors.push(`gaps ${name} is not l4Gap.<subject> of a note`);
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
    const members = literalMembers(param.type);
    if (!members) return;
    const fixed = fixedValue(arg);
    if (fixed === null || members.includes(fixed)) return;
    const listedMembers = members.map(member => `"${member}"`).join(', ');
    errors.push(`read ${read.port}.${read.function} arg ${index + 1} must be one of ${listedMembers}; params: ${listed}`);
  });
}

/**
 * Quotes, with double quotes, the arg that is a member of a literal param or of a union of literals.
 * Sets `required: false` on a required input whose name, or its last segment, is
 * an optional leaf of an entity this use case writes.
 * `id` and `version` are not L4 leaves, so they stay as the model sent them.
 * The output is the model's TypeScript and is not touched.
 * Only for an answer the gate already accepted.
 */
export function normalizeUsecaseBody(facts: BodyGateFacts, answer: UsecaseAnswer): UsecaseAnswer {
  const writtenLeaves = leavesOf(facts, answer.writes);
  let inputChanged = false;
  const input = answer.input.map(field => {
    if (!field.required || !hitsLeaf(field.name, writtenLeaves)) return field;
    inputChanged = true;
    return { ...field, required: false };
  });
  return {
    ...answer,
    reads: answer.reads.map(read => {
      const port = findPort(facts, read.port, read.function);
      if (!port) return { ...read, args: [...read.args] };
      return {
        ...read,
        args: read.args.map((arg, index) => {
          const members = literalMembers(port.params[index]?.type ?? '');
          if (!members) return arg;
          const value = fixedValue(arg) ?? arg;
          return members.includes(value) ? `"${value}"` : arg;
        }),
      };
    }),
    input: inputChanged ? input : answer.input,
  };
}

function leavesOf(
  facts: BodyGateFacts,
  calls: ReadonlyArray<{ port: string; function: string }>,
): Set<string> {
  const leaves = new Set<string>();
  for (const call of calls) {
    const port = findPort(facts, call.port, call.function);
    if (!port) continue;
    for (const leaf of facts.optionalLeaves[port.entity] ?? []) leaves.add(leaf);
  }
  return leaves;
}

/** The name is the leaf, or its last segment after `.` is the leaf. */
function hitsLeaf(name: string, leaves: ReadonlySet<string>): boolean {
  return leaves.has(name) || leaves.has(lastSegment(name));
}

function lastSegment(name: string): string {
  return name.split('.').at(-1) ?? name;
}

/**
 * The actor id when this input is the signed-in person and the use case does
 * not write that field. Empty when any condition fails.
 */
function sessionActor(facts: BodyGateFacts, answer: UsecaseAnswer, inputName: string): string {
  if (answer.access.length === 0) return '';
  const persons: string[] = [];
  for (const access of answer.access) {
    const person = facts.actorPersons.find(row => row.actorId === access.actor)?.personEntity ?? '';
    if (person === '') return '';
    persons.push(person);
  }
  if (new Set(persons).size !== 1) return '';
  const person = persons[0];
  const leaf = lastSegment(inputName);
  const linked = Object.values(facts.recordLeaves).some(rows => rows.some(row =>
    (row.name === inputName || row.name === leaf) && row.to.includes(person),
  ));
  if (!linked) return '';
  const written = answer.writes.some(write => write.fields.some(field =>
    field === inputName || field === leaf || lastSegment(field) === leaf,
  ));
  if (written) return '';
  return answer.access.map(access => access.actor).join(', ');
}

/** One quoted literal, or a union of quoted literals. Any other type is unchecked. */
function literalMembers(type: string): string[] | null {
  const parts = type.split('|').map(part => part.trim()).filter(part => part.length > 0);
  if (parts.length === 0) return null;
  const members: string[] = [];
  for (const part of parts) {
    const match = /^"([^"]*)"$/u.exec(part);
    if (!match) return null;
    members.push(match[1]);
  }
  return members;
}

/**
 * The value the arg fixes: the whole text in double or single quotes, or one word.
 * `null` for anything else, which is a value of run time (`input.kind`, an expression, a phrase saying where it comes from).
 */
function fixedValue(arg: string): string | null {
  const text = arg.trim();
  const quoted = /^(?:"([^"]*)"|'([^']*)')$/u.exec(text);
  if (quoted) return quoted[1] ?? quoted[2];
  return /^[\p{L}\p{M}\p{N}_$]*$/u.test(text) ? text : null;
}
