/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.ts" enhancement="_blank"/>

import ts from 'typescript';
import { readOutputTypes } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.js';
import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { emitPortExcerpt } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { frameLanguage } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/unavailableMessage.js';
import { emitUsecaseFile, type RefusalTexts } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.js';

export const BODY_MARK = '/* the body is yours */';

export interface UsecasePackageInput {
  def: L1UsecaseDef;
  project: number;
  moduleName: string;
  /** `l1Port` by entity id. The signatures come from `functions` and `record`, not from the `.ts` text. */
  ports: Readonly<Record<string, L1PortDef>>;
  /** The events of the module, with the entity each one is bound to (they come in `ports.events`). */
  events: ReadonlyArray<{ eventId: string; entityId: string }>;
  /** The text of the rules of the L4, by id. */
  rules: Readonly<Record<string, string>>;
  /** The description of an L4 field, by `<Entity>.<path>`. */
  fields?: Readonly<Record<string, string>>;
  /** The language of the module (`en`, `pt`, `es`): the one of the messages of the refusals. */
  language?: RefusalTexts['language'];
  /** `userLanguage` of the module (`pt-BR`), when `language` is not given. */
  userLanguage?: string;
}

/** The texts of the refusals, once, from the facts of the module. `language` wins; otherwise `userLanguage` (`pt-BR` is `pt`). */
export function refusalTexts(input: { rules: Readonly<Record<string, string>>; fields?: Readonly<Record<string, string>>; language?: RefusalTexts['language']; userLanguage?: string }): RefusalTexts {
  return { rules: input.rules, fields: input.fields ?? {}, language: input.language ?? frameLanguage(input.userLanguage) };
}

/** The entities whose ports the use case reads or writes. */
export function portEntitiesOf(def: L1UsecaseDef): string[] {
  return [...new Set([...def.reads, ...def.writes].map(item => item.entity))].sort();
}

/** The rules the def cites: the ones of its checks and of its computes. */
export function citedRulesOf(def: L1UsecaseDef): string[] {
  return [...new Set([...def.checks.map(check => check.rule), ...def.computes.map(compute => compute.rule)].filter((rule): rule is string => typeof rule === 'string' && rule.length > 0))].sort();
}

const section = (title: string, body: string): string => `# ${title}\n${body.trim()}`;

/**
 * d1_477 s2. What the model receives for ONE use case: the head the code writes, the ports it may call (their text), the events it may publish, the checks, the computes
 * and the text of the rules they cite, and what it gives back. Built by code from the def and the files of the module; nothing here is written by hand for a module.
 */
export function usecasePackage(input: UsecasePackageInput): string {
  const { def } = input;
  const texts = refusalTexts(input);
  const head = emitUsecaseFile(def, { body: BODY_MARK, helpers: '' }, input.project, input.moduleName, texts);
  const entities = portEntitiesOf(def);
  const missingPorts = entities.filter(entity => !input.ports[entity]);
  if (missingPorts.length) throw new Error(`the port of ${missingPorts.join(', ')} is not in the module: ${def.usecaseId} cannot be written`);
  const rules = citedRulesOf(def).filter(rule => !texts.fields?.[rule]);
  const missingRules = rules.filter(rule => !input.rules[rule]);
  if (missingRules.length) throw new Error(`the rule ${missingRules.join(', ')} cited by ${def.usecaseId} is not in the L4`);
  const events = def.events.map(event => ({ eventId: event.eventId, entity: input.events.find(item => item.eventId === event.eventId)?.entityId ?? '' }));
  const unbound = events.filter(event => !event.entity).map(event => event.eventId);
  if (unbound.length) throw new Error(`the event ${unbound.join(', ')} of ${def.usecaseId} is not an outbound event of the module`);
  const tableUpdate = entities.some(entity => {
    const port = input.ports[entity] as L1PortDef;
    const used = [...def.reads, ...def.writes].some(item => item.entity === entity && item.function === 'update');
    const fn = port.data.functions.find(item => item.function === 'update');
    return used && fn?.params.some(param => param.name === 'expectedVersion');
  });
  const versionNote = tableUpdate
    ? '\n\nA table update is update(id, expectedVersion, patch). Pass input.version when the need receives a version, otherwise the version of the record this use case read. Never a numeric literal. The engine returns 409 when that version is not current.'
    : '';
  const parts = [
    section('Use case', `${def.usecaseId}: ${def.purpose}\ntransaction: ${def.transaction ?? '(none: it only reads)'}`),
    section('Head of the file (written by the code; you write the body)', `\`\`\`ts\n${head.trim()}\n\`\`\``),
    section('Ports you may call', `${entities.map(entity => `## ports.${entity.charAt(0).toLowerCase()}${entity.slice(1)}\n\`\`\`ts\n${emitPortExcerpt(input.ports[entity] as L1PortDef, [...input.def.reads, ...input.def.writes].filter(item => item.entity === entity).map(item => item.function), input.project).trim()}\n\`\`\``).join('\n\n')}${versionNote}`),
    section('Reads', JSON.stringify(def.reads, null, 2)),
    section('Checks (refusals, in this order)', JSON.stringify(def.checks, null, 2)),
    section('Computes', JSON.stringify(def.computes, null, 2)),
    section('Writes', JSON.stringify(def.writes, null, 2)),
    section('Events (ports.events.<eventId>(record), after the write)', events.length ? events.map(event => `- ${event.eventId}: the record of ${event.entity}`).join('\n') : '(none)'),
    section('Rules cited', rules.length ? rules.map(rule => `- ${rule}: ${input.rules[rule]}`).join('\n') : '(none)'),
    section('Authority of the def', JSON.stringify(def.authority, null, 2)),
    section('What you return', 'The tool `writeUsecase`: `body` (the statements of the function), `helpers` (functions, or an empty text) and `unexplained` (the fields of the output the def does not explain, or an empty list).'),
  ];
  return parts.join('\n\n');
}

export const STAGE_USECASE_SCHEMA = '2026-12-17-l1-usecase-v2';

/** d1_547. The same def, with the output written as TypeScript above the `definition`. */
export const STAGE_USECASE_SCHEMA_V3 = '2026-12-22-l1-usecase-v3';

/** The functions of `money.js` a body may call. The code writes the import when an amount is in play. */
const MONEY_IMPORT = "import { moneyAdd, moneyCompare, moneyMul, moneyScale, moneySub, moneySum } from '/_102034_/l2/shared/money.js';";

export interface StageUsecaseField {
  name: string;
  type: string;
  required: boolean;
}

export interface StageUsecaseDef {
  schemaVersion: typeof STAGE_USECASE_SCHEMA | typeof STAGE_USECASE_SCHEMA_V3;
  artifactType: 'l1Usecase';
  name: string;
  description: string;
  input: StageUsecaseField[];
  /** v2: the fields. v3: the name of the main interface in `types`. */
  output: StageUsecaseField[] | string;
  /** v3 only, added by the loader: the text above the `definition` (imports, `Money`, interfaces). */
  types?: string;
  reads: Array<{ port: string; function: string; args: string[] }>;
  writes: Array<{ port: string; function: string; fields: string[] }>;
  rules: Array<{ rule: string; how: string }>;
  access: Array<{ actor: string; how: string }>;
  gaps: Array<{ name: string; text: string }>;
  errors: Array<{ code: string; category: string; defaultTextEn: string; i18nKey?: string }>;
  /** `publishes` and `carries` say what the notice takes, when the plan or the L4 says it. */
  events: Array<{ name: string; on: string; entity: string; publishes?: string; carries?: string[] }>;
  transaction: boolean;
  notGenerated?: boolean;
}

export function isStageUsecase(value: unknown): value is StageUsecaseDef {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  const known = row.schemaVersion === STAGE_USECASE_SCHEMA || (row.schemaVersion === STAGE_USECASE_SCHEMA_V3 && typeof row.output === 'string');
  return row.artifactType === 'l1Usecase' && known && typeof row.name === 'string';
}

/** The text above the `definition` of a v3 def, without the file reference line. */
export function typesTextOf(defText: string): string {
  const at = defText.indexOf('export const definition');
  return at < 0 ? '' : defText.slice(0, at).replace(/^\/\/\/.*$/mu, '').trim();
}

/** The models the `import type` lines of a v3 def bring. */
function importedModels(types: string): string[] {
  return [...types.matchAll(/^import type \{ (\w+) \} from '[^']*\/layer_3_domain\/entities\/\w+\.js';/gmu)].map(match => match[1] ?? '');
}

/** d1_547. Only a v3 def: an amount in the def, or a `money` field in the L4 of an entity of the package. */
export function usesMoney(def: StageUsecaseDef, l4ByEntity: Readonly<Record<string, string>>): boolean {
  if (def.schemaVersion !== STAGE_USECASE_SCHEMA_V3) return false;
  if (/\bMoney\b/u.test(def.types ?? '') || def.input.some(field => /\bmoney\b/iu.test(field.type))) return true;
  return Object.values(l4ByEntity).some(text => /["']?type["']?\s*:\s*["']money["']/u.test(text));
}

const HTTP_STATUS = /\b(?:statusCode|httpStatus|status)\s*:\s*(?:400|401|403|404|409|422|500|502)\b/u;
const BUILTIN_TYPES = new Set(['Promise', 'Array', 'Record', 'Partial', 'Readonly', 'Pick', 'Omit', 'string', 'number', 'boolean']);

function camel(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

interface FieldNode {
  field?: StageUsecaseField;
  children: Map<string, FieldNode>;
}

/** A name with dots is a path into the value: `details.name` is `{ details: { name } }`. An inner object is required when a field under it is. */
function fieldLines(fields: readonly StageUsecaseField[]): string[] {
  const root: FieldNode = { children: new Map() };
  for (const field of fields) {
    let node = root;
    for (const part of field.name.split('.')) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(part)) throw new Error(`use case field ${field.name} is not a path of identifiers`);
      let next = node.children.get(part);
      if (!next) {
        next = { children: new Map() };
        node.children.set(part, next);
      }
      if (next.field) throw new Error(`use case field ${field.name} is both a value and the start of a path`);
      node = next;
    }
    if (node.field || node.children.size > 0) throw new Error(`use case field ${field.name} is both a value and the start of a path`);
    node.field = field;
  }
  return renderNode(root, '  ');
}

function requiredIn(node: FieldNode): boolean {
  return node.field ? node.field.required : [...node.children.values()].some(requiredIn);
}

function renderNode(node: FieldNode, indent: string): string[] {
  const lines: string[] = [];
  for (const [name, child] of node.children) {
    const optional = requiredIn(child) ? '' : '?';
    if (child.field) {
      lines.push(`${indent}${name}${optional}: ${child.field.type};`);
      continue;
    }
    lines.push(`${indent}${name}${optional}: {`, ...renderNode(child, `${indent}  `), `${indent}};`);
  }
  return lines;
}

function typeNames(fields: readonly StageUsecaseField[]): string[] {
  const found = new Set<string>();
  for (const field of fields) {
    for (const match of field.type.replace(/"[^"]*"|'[^']*'/gu, '').matchAll(/\b[A-Z][A-Za-z0-9]*\b/gu)) {
      const name = match[0] ?? '';
      if (name && !BUILTIN_TYPES.has(name)) found.add(name);
    }
  }
  return [...found].sort();
}

/** The head the code writes for a stage use case. The model writes the JSDoc and the statements. */
export function emitStageUsecaseFile(def: StageUsecaseDef, project: number, moduleName: string, body: string, helpers: string, money = false): string {
  const folder = `l1/${moduleName}/layer_2_application/usecases`;
  const v3 = def.schemaVersion === STAGE_USECASE_SCHEMA_V3;
  const types = def.types ?? '';
  const outputFields = Array.isArray(def.output) ? def.output : [];
  const outputName = typeof def.output === 'string' && def.output ? def.output : `${def.name}Output`;
  const cited = typeNames([...def.input, ...outputFields]);
  const imported = v3 ? importedModels(types) : [];
  const entities = cited.filter(name => name !== 'SessionActor' && !(v3 && name === 'Money') && !imported.includes(name));
  const actor = cited.includes('SessionActor');
  // A v3 def declares `Money` only when its output cites it; an amount of the input needs it too.
  const declareMoney = v3 && cited.includes('Money') && !/\btype Money\b/u.test(types);
  // `notGenerated` has no interfaces in the def.
  const output = !v3
    ? [`export interface ${outputName} {`, ...fieldLines(outputFields), '}']
    : types ? [types] : [`export interface ${outputName} {`, '}'];
  const lines = [
    `/// <mls fileReference="_${project}_/${folder}/${def.name}.ts" enhancement="_blank"/>`,
    '',
    `import type { Ports${actor ? ', SessionActor' : ''} } from '/_${project}_/l1/${moduleName}/layer_2_application/ports/Ports.js';`,
    ...entities.map(name => `import type { ${name} } from '/_${project}_/l1/${moduleName}/layer_3_domain/entities/${name}.js';`),
    ...(money ? [MONEY_IMPORT] : []),
    '',
    ...(declareMoney ? ['export type Money = string;', ''] : []),
    ...(v3 ? [...output, ''] : []),
    `export interface ${def.name}Input {`,
    ...fieldLines(def.input),
    '}',
    '',
    ...(v3 ? [] : [...output, '']),
    `export async function ${camel(def.name)}(input: ${def.name}Input, ports: Ports): Promise<${outputName}> {`,
    body,
    '}',
    '',
  ];
  if (helpers.trim()) lines.push(helpers.trim(), '');
  return lines.join('\n');
}

/** The function left when the stage stops. It always throws USECASE_NOT_DEFINED and names the reason. */
export function emitStageNotGenerated(def: StageUsecaseDef, project: number, moduleName: string, reason: string): string {
  const body = [
    '  throw Object.assign(new Error("This use case is not defined."), {',
    '    code: "USECASE_NOT_DEFINED",',
    `    reason: ${JSON.stringify(reason)},`,
    '  });',
  ].join('\n');
  return emitStageUsecaseFile(def, project, moduleName, body, '');
}

export interface StagePackageInput {
  def: StageUsecaseDef;
  project: number;
  moduleName: string;
  /** L4 ontology text of each entity the use case reads or writes, by entity id. */
  l4ByEntity: Readonly<Record<string, string>>;
  rulesText: string;
  /** Port `.ts` the code already wrote, by file name. */
  portsTs: Readonly<Record<string, string>>;
  /** M1 types (the entity and the errors). */
  domainTs: Readonly<Record<string, string>>;
  errorsTs: string;
}

/** Entities of the ports the use case reads or writes, plus entities named in the input and output types (`Name` or `Name[]`). */
export function stageEntitiesOf(def: StageUsecaseDef, portsByArtifact: Readonly<Record<string, string>>): string[] {
  const fromPorts = [...def.reads, ...def.writes].map(item => portsByArtifact[item.port] ?? item.port.replace(/Port$/u, ''));
  const v3 = def.schemaVersion === STAGE_USECASE_SCHEMA_V3;
  const fromTypes = typeNames([...def.input, ...(Array.isArray(def.output) ? def.output : [])]).filter(name => name !== 'SessionActor' && !(v3 && name === 'Money'));
  if (v3 && def.types) fromTypes.push(...readOutputTypes(def.types, def.name, importedModels(def.types)).models);
  return [...new Set([...fromPorts, ...fromTypes])].sort();
}

/**
 * What the model receives for one stage use case: the def, the whole L4 of the entities it touches,
 * the rules, the port text, the M1 types and the errors. The head is already written.
 */
export function stageUsecasePackage(input: StagePackageInput): string {
  const { def } = input;
  const entities = Object.keys(input.l4ByEntity).sort();
  const missing = entities.filter(entity => !input.l4ByEntity[entity]?.trim());
  if (missing.length) throw new Error(`the L4 of ${missing.join(', ')} is not in the module: ${def.name} cannot be written`);
  const head = emitStageUsecaseFile(def, input.project, input.moduleName, `  ${BODY_MARK}`, '', usesMoney(def, input.l4ByEntity));
  // The interfaces are in the head; the JSON of the def does not repeat them.
  const { types: _types, ...json } = def;
  const notices = noticeLines(def.events);
  const parts = [
    section('Use case', `${def.name}: ${def.description}\ntransaction: ${def.transaction ? 'write' : 'read'}`),
    section('Def', `\`\`\`json\n${JSON.stringify(json, null, 2)}\n\`\`\``),
    section('L4 of the entities', entities.map(entity => `## ${entity}\n\`\`\`ts\n${input.l4ByEntity[entity]!.trim()}\n\`\`\``).join('\n\n') || '(none)'),
    section('Rules', input.rulesText.trim() || '(none)'),
    section('Ports', (Object.entries(input.portsTs).map(([name, text]) => `## ${name}\n\`\`\`ts\n${text.trim()}\n\`\`\``).join('\n\n') || '(none)') + (callsVersioned(def, input.portsTs) ? `\n\n${STALE_VERSION_NOTE}` : '')),
    section('Types', Object.entries(input.domainTs).map(([name, text]) => `## ${name}\n\`\`\`ts\n${text.trim()}\n\`\`\``).join('\n\n') || '(none)'),
    section('Errors', input.errorsTs.trim() ? `\`\`\`ts\n${input.errorsTs.trim()}\n\`\`\`` : '(none)'),
    ...(notices.length ? [section('Events', [...notices, NOTICE_LIMIT].join('\n'))] : []),
    section('Head of the file (written by the code; you write the JSDoc and the body)', `\`\`\`ts\n${head.trim()}\n\`\`\``),
    section('What you return', 'The tool `writeUsecase`: `body` (the JSDoc and the statements of the function), `helpers` (or an empty text) and `unexplained` (an empty list).'),
  ];
  return parts.join('\n\n');
}

const NOTICE_LIMIT = 'Leave every other optional field of the record out of the payload.';

/** One line per notice the def says something about. A notice with neither part gets no line, so the limit does not reach it. */
function noticeLines(events: StageUsecaseDef['events']): string[] {
  return events.flatMap(event => {
    const said = [
      ...(event.carries?.length ? [`carries only ${event.carries.join(', ')}.`] : []),
      ...(event.publishes ? [`Approved: "${event.publishes}"`] : []),
    ];
    return said.length ? [`- ${event.name}, after ${event.on}: ${said.join(' ')}`] : [];
  });
}

/** d1_547 s5. The code of a stale write comes from the platform (`moduleDataRuntime.ts`). */
const STALE_VERSION_NOTE = 'A write with a stale version throws an error whose code is CONFLICT. Catch it only when a rule of the def says what to do then.';

/** True when a function the def writes with takes `expectedVersion` in the port text. */
function callsVersioned(def: StageUsecaseDef, portsTs: Readonly<Record<string, string>>): boolean {
  return def.writes.some(write => Object.entries(portsTs).some(([name, text]) =>
    name.replace(/\.ts$/u, '') === write.port && new RegExp(`\\b${write.function}\\s*\\([^)]*\\bexpectedVersion\\b`, 'u').test(text)));
}

function jsDocOf(body: string): string | null {
  const match = /^\s*\/\*\*([\s\S]*?)\*\//u.exec(body);
  return match ? match[1] ?? '' : null;
}

/**
 * The conference of a stage answer, before the compiler.
 * The JSDoc is in English and cites every rule and every gap. A gap throws that error.
 * The body never assigns an HTTP status. A write uses the transaction of the context.
 */
/** Port functions whose `returns` text names `nextCursor`. Keys are `porta.função`. Absent means the check does not run. */
export function cursorPortKeys(defs: readonly { entity?: unknown; functions?: unknown }[]): ReadonlySet<string> {
  const set = new Set<string>();
  for (const data of defs) {
    if (typeof data.entity !== 'string' || data.entity.length === 0) continue;
    const porta = data.entity.charAt(0).toLowerCase() + data.entity.slice(1);
    if (!Array.isArray(data.functions)) continue;
    for (const item of data.functions) {
      if (!item || typeof item !== 'object') continue;
      const fn = item as { name?: unknown; returns?: unknown };
      if (typeof fn.name === 'string' && typeof fn.returns === 'string' && /\bnextCursor\b/u.test(fn.returns)) set.add(`${porta}.${fn.name}`);
    }
  }
  return set;
}

/** `ports`, plus the first parameter of each callback passed to `ports.transaction(...)`. */
function transactionRoots(file: ts.SourceFile): Set<string> {
  const roots = new Set<string>(['ports']);
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      if (ts.isPropertyAccessExpression(expr) && expr.name.text === 'transaction' && ts.isIdentifier(expr.expression) && expr.expression.text === 'ports') {
        for (const arg of node.arguments) {
          if (!ts.isArrowFunction(arg) && !ts.isFunctionExpression(arg)) continue;
          const first = arg.parameters[0];
          if (first && ts.isIdentifier(first.name)) roots.add(first.name.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return roots;
}

function portCallKey(expression: ts.Expression, roots: ReadonlySet<string>): string | null {
  if (!ts.isPropertyAccessExpression(expression)) return null;
  const mid = expression.expression;
  if (!ts.isPropertyAccessExpression(mid) || !ts.isIdentifier(mid.expression) || !roots.has(mid.expression.text)) return null;
  return `${mid.name.text}.${expression.name.text}`;
}

function isPageLoop(node: ts.Node): boolean {
  return ts.isWhileStatement(node) || ts.isDoStatement(node) || ts.isForStatement(node) || ts.isForInStatement(node) || ts.isForOfStatement(node);
}

/** The call passes an identifier (not the literal `undefined`) and sits in a loop that reads `nextCursor` and writes that identifier. */
function cursorCallPaged(call: ts.CallExpression): boolean {
  const names = new Set<string>();
  for (const arg of call.arguments) {
    if (ts.isIdentifier(arg) && arg.text !== 'undefined') names.add(arg.text);
  }
  if (names.size === 0) return false;
  let parent: ts.Node | undefined = call.parent;
  while (parent) {
    if (isPageLoop(parent)) {
      let reads = false;
      let updates = false;
      const walk = (node: ts.Node): void => {
        if (ts.isPropertyAccessExpression(node) && node.name.text === 'nextCursor') reads = true;
        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(node.left) && names.has(node.left.text)) updates = true;
        ts.forEachChild(node, walk);
      };
      walk(parent);
      if (reads && updates) return true;
    }
    parent = parent.parent;
  }
  return false;
}

function cursorLoopErrors(source: string, cursorFns: ReadonlySet<string> | undefined): string[] {
  if (!cursorFns || cursorFns.size === 0) return [];
  const file = ts.createSourceFile('body.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const roots = transactionRoots(file);
  const errors: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const key = portCallKey(node.expression, roots);
      if (key && cursorFns.has(key) && !cursorCallPaged(node)) {
        errors.push(`read every page: ${key} returns nextCursor; pass cursor and loop until nextCursor is absent`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return errors;
}

export function checkStageUsecase(def: StageUsecaseDef, answer: UsecaseAnswer, cursorFns?: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const text = `${answer.body}\n${answer.helpers}`;
  if (!answer.body.trim()) errors.push('the body is empty');
  const doc = jsDocOf(answer.body);
  if (doc === null) errors.push('the body has no JSDoc: say what the function does and what it does not do');
  else {
    if (/[^\n\r\t\x20-\x7E]/u.test(doc)) errors.push('the JSDoc is not in English');
    for (const rule of def.rules) if (!doc.includes(rule.rule)) errors.push(`the JSDoc does not cite the rule ${rule.rule}`);
    for (const gap of def.gaps) if (!doc.includes(gap.name)) errors.push(`the JSDoc does not cite the gap ${gap.name}`);
  }
  if (HTTP_STATUS.test(text)) errors.push('a use case returns a business error, never an HTTP status');
  if (def.gaps.length) {
    for (const gap of def.gaps) {
      if (!answer.body.includes(gap.name)) errors.push(`the gap ${gap.name} does not throw its declared error`);
    }
  }
  if (def.writes.length && !/\bports\.transaction\s*\(/u.test(text)) errors.push('a write uses the transaction of the context (`ports.transaction`)');
  errors.push(...cursorLoopErrors(text, cursorFns));
  return errors;
}

export const ANSWER_TOOL = 'writeUsecase';
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['body', 'helpers', 'unexplained'],
  properties: {
    body: { type: 'string', description: 'Statements inside the use case function. The code writes the head: imports, types and signature.' },
    helpers: { type: 'string', description: 'Functions the body calls, or an empty text.' },
    unexplained: { type: 'array', items: { type: 'string' }, description: 'Output fields the def does not explain. A non-empty list stops the use case and the def is the one fixed.' },
  },
} as const;

export interface UsecaseAnswer {
  body: string;
  helpers: string;
  unexplained: string[];
}

/** The answer of the tool. A shape that is not this one is not an answer. */
export function readUsecaseAnswer(payload: unknown): UsecaseAnswer {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (typeof row.body !== 'string' || typeof row.helpers !== 'string' || !Array.isArray(row.unexplained)) throw new Error('the answer needs body, helpers and unexplained');
  return { body: row.body, helpers: row.helpers, unexplained: row.unexplained.filter((item): item is string => typeof item === 'string') };
}
