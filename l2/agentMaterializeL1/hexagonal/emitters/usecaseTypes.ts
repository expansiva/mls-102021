/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.ts" enhancement="_blank"/>

import type { L1Field, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

/** What the endpoint checks of a leaf (the same shape the generated `checkInput` reads). */
export type LeafSpec = 'string' | 'number' | 'integer' | 'boolean' | 'object' | { list: LeafSpec } | { union: string[] };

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

/**
 * The types of a use case, written by code from its def: `<Name>Input` (the `input` of the def, with the actor) and `<Name>Output` (the `output`, from the paths of its
 * keys). The model that writes the use case imports them and writes none: the function it writes has this signature or it does not compile.
 */
export function emitUsecaseIo(def: L1UsecaseDef, project: number, moduleName: string): string {
  const input = Object.entries(def.input).map(([name, field]) => {
    const type = field.type === 'SessionActor' ? 'SessionActor' : parseType(field.type).ts;
    return `  ${quoteKey(name)}${field.required ? '' : '?'}: ${type};`;
  });
  const output = treeOf(def.output);
  const outputText = output.children.size === 0 ? 'Record<string, never>' : renderNode(output);
  return [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_2_application/usecases/${def.usecaseId}Io.ts" enhancement="_blank"/>`,
    '',
    `import type { SessionActor } from '/_${project}_/l1/${moduleName}/layer_1_external/assembly.js';`,
    '',
    `export interface ${def.usecaseId}Input {`,
    ...input,
    '}',
    '',
    `export type ${def.usecaseId}Output = ${outputText};`,
    '',
  ].join('\n');
}
