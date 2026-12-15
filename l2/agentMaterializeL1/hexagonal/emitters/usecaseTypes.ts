/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.ts" enhancement="_blank"/>

import type { L1Field, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { scalarForm } from '/_102021_/l2/helpers/l1Defs/scalarTypes.js';

/** What the endpoint checks of a leaf (the same shape the generated `checkInput` reads). */
export type LeafSpec = 'string' | 'number' | 'integer' | 'decimal' | 'boolean' | 'object' | { list: LeafSpec } | { union: string[] };

export interface ParsedType {
  /** The TypeScript the code emits for the field. */
  ts: string;
  /** What the endpoint checks; null when the code does not know the type (it is then checked for presence only, and the report says which). */
  spec: LeafSpec | null;
  nullable: boolean;
  known: boolean;
}

const PRIMITIVES: Readonly<Record<string, { ts: string; spec: LeafSpec }>> = {
  string: { ts: 'string', spec: 'string' },
  number: { ts: 'number', spec: 'number' },
  integer: { ts: 'number', spec: 'integer' },
  boolean: { ts: 'boolean', spec: 'boolean' },
  object: { ts: 'Record<string, unknown>', spec: 'object' },
  // a reference to a record of another entity is its id, a text
  record: { ts: 'string', spec: 'string' },
};

function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  for (const char of text) {
    if (quote) { if (char === quote) quote = ''; current += char; continue; }
    if (char === "'" || char === '"') { quote = char; current += char; continue; }
    if (char === '<' || char === '(' || char === '{' || char === '[') depth += 1;
    if (char === '>' || char === ')' || char === '}' || char === ']') depth -= 1;
    if (char === separator && depth === 0) { parts.push(current); current = ''; continue; }
    current += char;
  }
  parts.push(current);
  return parts;
}

const literalOf = (text: string): string | null => /^(['"])([^'"]*)\1$/u.exec(text.trim())?.[2] ?? null;

/** A type the def writes as text → the TypeScript to emit and the check to make. A type the code does not know becomes `unknown` and is reported. */
export function parseType(raw: string): ParsedType {
  let nullable = false;
  const parts = splitTop(raw.trim(), '|').map(part => part.trim()).filter(part => {
    if (part === 'null') nullable = true;
    return part !== 'null' && part !== 'undefined';
  });
  const done = (ts: string, spec: LeafSpec | null, known: boolean): ParsedType => ({ ts: nullable ? `${ts} | null` : ts, spec, nullable, known });
  const literals = parts.map(literalOf);
  if (parts.length > 0 && literals.every((item): item is string => item !== null)) {
    const values = literals as string[];
    return done(values.map(value => `'${value}'`).join(' | '), { union: values }, true);
  }
  if (parts.length !== 1) return done('unknown', null, false);
  const text = parts[0] as string;
  const primitive = PRIMITIVES[text];
  if (primitive) return done(primitive.ts, primitive.spec, true);
  // The scalars of the L4 vocabulary, by the names the contract declares (`Money`, `money`): the table of the platform says what each is. An amount is an exact decimal text.
  const scalar = scalarForm(text.toLowerCase());
  if (scalar) return done(scalar.ts, text.toLowerCase() === 'money' ? 'decimal' : scalar.ts === 'string' ? 'string' : scalar.ts === 'boolean' ? 'boolean' : text.toLowerCase() === 'integer' ? 'integer' : 'number', true);
  const list = /^(.*)\[\]$/su.exec(text) ?? /^Array<(.*)>$/su.exec(text);
  if (list) {
    const inner = parseType(list[1] as string);
    return inner.known && inner.spec ? done(`Array<${inner.ts}>`, { list: inner.spec }, true) : done('unknown[]', null, false);
  }
  return done('unknown', null, false);
}

const quoteKey = (key: string): string => (/^[A-Za-z_$][\w$]*$/u.test(key) ? key : `'${key}'`);

interface Node { type?: string; required: boolean; children: Map<string, Node>; list: boolean }

function treeOf(fields: Record<string, L1Field>): Node {
  const root: Node = { required: true, children: new Map<string, Node>(), list: false };
  for (const [name, field] of Object.entries(fields)) {
    let node = root;
    const segments = name.split('.');
    segments.forEach((segment, index) => {
      const list = segment.endsWith('[]');
      const key = list ? segment.slice(0, -2) : segment;
      const next: Node = node.children.get(key) ?? { required: true, children: new Map<string, Node>(), list };
      if (list) next.list = true;
      node.children.set(key, next);
      if (index === segments.length - 1) { next.type = field.type; next.required = field.required !== false; }
      node = next;
    });
  }
  return root;
}

function renderNode(node: Node): string {
  if (node.children.size === 0) return parseType(node.type ?? 'unknown').ts;
  const members = [...node.children.entries()].map(([key, child]) => {
    const body = renderNode(child);
    return `${quoteKey(key)}${child.required ? '' : '?'}: ${child.list ? `Array<${body}>` : body}`;
  });
  return `{ ${members.join('; ')} }`;
}

/** Types of a field that the code did not know: path and type text, for the report. */
export function unknownTypes(fields: Record<string, L1Field>): Array<{ path: string; type: string }> {
  return Object.entries(fields).filter(([, field]) => field.type !== 'SessionActor' && !parseType(field.type).known).map(([path, field]) => ({ path, type: field.type }));
}

/** The types the code writes at the head of the file of a use case: the input with the actor and the output from the paths of its keys. */
export function usecaseTypesText(def: L1UsecaseDef): string {
  const input = Object.entries(def.input).map(([name, field]) => {
    const type = field.type === 'SessionActor' ? 'SessionActor' : parseType(field.type).ts;
    return `  ${quoteKey(name)}${field.required ? '' : '?'}: ${type};`;
  });
  const output = treeOf(def.output);
  const outputText = output.children.size === 0 ? 'Record<string, never>' : renderNode(output);
  return [`export interface ${def.usecaseId}Input {`, ...input, '}', '', `export type ${def.usecaseId}Output = ${outputText};`].join('\n');
}

export const usecaseFunctionNameOf = (usecaseId: string): string => usecaseId.charAt(0).toLowerCase() + usecaseId.slice(1);

/** The sentence of a 404, fixed, in the language of the module: a record the actor may not see is told as if it did not exist. */
const NOT_FOUND: Readonly<Record<'en' | 'pt' | 'es', string>> = { en: 'Not found.', pt: 'Não encontrado.', es: 'No encontrado.' };

/** The sentence of a 409, fixed, in the language of the module: someone else changed the record after it was opened. */
const CONCURRENCY_CONFLICT: Readonly<Record<'en' | 'pt' | 'es', string>> = {
  en: 'Another person changed this record after it was opened. Reload it and try again.',
  pt: 'Outra pessoa alterou este registro depois que ele foi aberto. Recarregue e tente de novo.',
  es: 'Otra persona modificó este registro después de abrirlo. Recárguelo e inténtelo de nuevo.',
};

export interface Refusal {
  /** The function the code writes in the head: the body calls it where the check says. */
  fn: string;
  code: string;
  status: number;
  /** The words of the def that say when. */
  when: string;
}

const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A rule id stays one word (`maxLoanDays`). A field path (`Book.status`) becomes one identifier (`BookStatus`). */
function refusalIdent(name: string): string {
  const parts = name.split(/[^A-Za-z0-9]+/u).filter(Boolean);
  if (parts.length <= 1) return upperFirst(parts[0] ?? 'Check');
  return parts.map(part => upperFirst(part)).join('');
}

/** One refusal for each `check` of the def, named by its rule (or its grant, for a 404); two checks with the same name are numbered. */
export function refusalsOf(def: L1UsecaseDef): Refusal[] {
  const seen = new Map<string, number>();
  return def.checks.map(check => {
    const base = check.error === 409 ? 'refuseConcurrencyConflict' : `refuse${refusalIdent((check.error === 404 ? check.grant : check.rule) ?? 'Check')}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return { fn: count === 1 ? base : `${base}${count}`, code: check.error === 404 ? 'NOT_FOUND' : check.error === 409 ? 'CONCURRENCY_CONFLICT' : (check.rule ?? 'REFUSED'), status: check.error, when: check.when };
  });
}

export interface RefusalTexts {
  /** The text of the rules of the L4, by id: the message of a 403 or a 422 is the one of its rule. */
  rules: Readonly<Record<string, string>>;
  /** The description of an L4 field, by `<Entity>.<path>`: the message when a check cites that field in `rule`. */
  fields?: Readonly<Record<string, string>>;
  /** `en`, `pt` or `es`: the language of the module. */
  language: 'en' | 'pt' | 'es';
}

/** What the model gives back for a use case: the body of the function and the helpers it needs. Never a type, never the signature. */
export interface UsecaseParts {
  body: string;
  helpers: string;
}

/**
 * The `.ts` of a use case, joined by code (as the adapter is): the head (imports, the two types, the signature) is the code's; the body and the helpers are the model's. The
 * function has the signature of the def or the file does not compile.
 */
export function emitUsecaseFile(def: L1UsecaseDef, parts: UsecaseParts, project: number, moduleName: string, texts: RefusalTexts = { rules: {}, language: 'en' }): string {
  const name = def.usecaseId;
  const indent = (text: string): string => text.trim().split('\n').map(line => (line.trim() ? `  ${line}` : '')).join('\n');
  const refusals = refusalsOf(def);
  const checkRows = def.checks.map((check, index) => ({ check, refusal: refusals[index] as Refusal }));
  const refusalText = checkRows.map(({ check, refusal }) => {
    const cited = check.rule ?? '';
    const message = check.error === 404 ? NOT_FOUND[texts.language] : check.error === 409 ? CONCURRENCY_CONFLICT[texts.language] : (cited && texts.fields?.[cited]) || (cited && texts.rules[cited]) || cited || 'Refused.';
    return [`/** ${refusal.status}: ${refusal.when.replaceAll('*/', '* /').replace(/\s+/gu, ' ').trim()} */`, `function ${refusal.fn}(): never {`, `  throw new AppError(${JSON.stringify(refusal.code)}, ${JSON.stringify(message)}, ${refusal.status});`, '}'].join('\n');
  });
  const out = [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_2_application/usecases/${name}.ts" enhancement="_blank"/>`,
    '',
    `import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';`,
    `import type { Ports, SessionActor } from '/_${project}_/l1/${moduleName}/layer_1_external/assembly.js';`,
    '',
    usecaseTypesText(def),
    '',
    ...(refusalText.length ? [refusalText.join('\n\n'), ''] : []),
    `export async function ${usecaseFunctionNameOf(name)}(input: ${name}Input, ports: Ports): Promise<${name}Output> {`,
    indent(parts.body),
    '}',
  ];
  if (parts.helpers.trim()) out.push('', parts.helpers.trim());
  return `${out.join('\n')}\n`;
}
