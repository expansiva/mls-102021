/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/checkDerivedBody.ts" enhancement="_blank"/>

import type { L1DerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { portCallsOf } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.js';
import type { DerivedAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derivedPackage.js';
import { BODY_MARK } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derivedPackage.js';

const FORBIDDEN: ReadonlyArray<[RegExp, string]> = [
  [/\bctx\b/u, 'ctx'],
  [/\bprocess\b/u, 'process'],
  [/\bfetch\s*\(/u, 'fetch'],
  [/\bnode:/u, 'node:*'],
  [/new AppError\s*\(/u, 'new AppError'],
];

/** `=`, `+=`, `-=`, `||=`, `??=` and the other compound writes. `==`, `===`, `<=`, `>=`, `!=` and `=>` are not writes. */
const ASSIGN = String.raw`(?:\?\?=|\|\|=|&&=|\*\*=|>>>=|>>=|<<=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|=)(?![=>])`;

/** Paths assigned as `.<path> =`, the way the package tells the model to set a field. A `!` between segments (`a!.b = x`) is a non-null assertion and still counts as `a.b`. */
export function writtenPaths(text: string): string[] {
  const re = new RegExp(String.raw`\.((?:[A-Za-z_]\w*(?:!\s*)?\.)*[A-Za-z_]\w*)\s*${ASSIGN}`, 'gu');
  return [...new Set([...text.matchAll(re)].map(match => (match[1] as string).replace(/!\s*/gu, '')))].sort();
}

/** A `return` that leaves the fill function. A `return` inside a nested function belongs to that function. */
export function hasOuterReturn(text: string): boolean {
  let index = 0;
  const stack: Array<'fn' | 'block'> = [];
  let armFunction = false;
  while (index < text.length) {
    const char = text[index] as string;
    if (char === '/' && text[index + 1] === '/') {
      const line = text.indexOf('\n', index);
      index = line < 0 ? text.length : line + 1;
      continue;
    }
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      index = end < 0 ? text.length : end + 2;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      index = skipString(text, index);
      continue;
    }
    if (armFunction) {
      if (/\s/u.test(char)) { index += 1; continue; }
      if (char === '{') { stack.push('fn'); armFunction = false; index += 1; continue; }
      armFunction = false;
    }
    if (text.startsWith('function', index) && !/\w/u.test(text[index - 1] ?? '') && !/\w/u.test(text[index + 8] ?? '')) {
      armFunction = true;
      index += 8;
      continue;
    }
    if (char === '=' && text[index + 1] === '>') { armFunction = true; index += 2; continue; }
    if (char === '{') { stack.push('block'); index += 1; continue; }
    if (char === '}') { stack.pop(); index += 1; continue; }
    if (text.startsWith('return', index) && !/\w/u.test(text[index - 1] ?? '') && !/\w/u.test(text[index + 6] ?? '') && !stack.includes('fn')) return true;
    index += 1;
  }
  return false;
}

function skipString(text: string, start: number): number {
  const quote = text[start] as string;
  let index = start + 1;
  while (index < text.length) {
    const char = text[index] as string;
    if (char === '\\') { index += 2; continue; }
    if (quote === '`' && char === '$' && text[index + 1] === '{') {
      index += 2;
      let depth = 1;
      while (index < text.length && depth > 0) {
        if (text[index] === '{') depth += 1;
        else if (text[index] === '}') depth -= 1;
        index += 1;
      }
      continue;
    }
    if (char === quote) return index + 1;
    index += 1;
  }
  return text.length;
}

/** Field paths of `export interface <Entity>Record` in a port file, or of `export interface <Entity>` in the domain file. Nested objects keep the dotted path. */
export function recordFieldPaths(source: string, entityId: string): string[] {
  const open = new RegExp(String.raw`export interface ${entityId}(?:Record)?\s*\{`, 'u').exec(source);
  if (!open || open.index === undefined) return [];
  const start = open.index + open[0].length;
  let depth = 1;
  let end = start;
  while (end < source.length && depth > 0) {
    if (source[end] === '{') depth += 1;
    else if (source[end] === '}') depth -= 1;
    end += 1;
  }
  return collectFields(source.slice(start, end - 1), '').sort();
}

function collectFields(body: string, prefix: string): string[] {
  const paths: string[] = [];
  let index = 0;
  while (index < body.length) {
    const slice = body.slice(index);
    const name = /^[\s;]*([A-Za-z_]\w*)\??\s*:/u.exec(slice);
    if (!name || name.index === undefined) break;
    index += name.index + name[0].length;
    while (index < body.length && /\s/u.test(body[index] as string)) index += 1;
    const field = `${prefix}${name[1] as string}`;
    if (body[index] === '{') {
      let depth = 1;
      const inner = index + 1;
      index += 1;
      while (index < body.length && depth > 0) {
        if (body[index] === '{') depth += 1;
        else if (body[index] === '}') depth -= 1;
        index += 1;
      }
      paths.push(...collectFields(body.slice(inner, index - 1), `${field}.`));
      continue;
    }
    paths.push(field);
    while (index < body.length && body[index] !== ';' && body[index] !== '\n') index += 1;
  }
  return paths;
}

/**
 * d1_477 s2ca. The conference of the body, by code: only `ports.<entity>.<function>` cited in `ports`, every cited function is called,
 * only computed paths are written, a `platform` or `gap` field written is refused, and the input is not written.
 * An assignment counts only when its path is a field the def knows, or a field of the record when `recordPaths` brings them.
 * `recordPaths` are the leaves of `<Entity>Record` in the port file. The loop reads that file and passes them.
 */
export function checkDerivedBody(def: L1DerivedDef, answer: DerivedAnswer, recordPaths: readonly string[] = []): string[] {
  const errors: string[] = [];
  const text = `${answer.body}\n${answer.helpers}`;
  if (!answer.body.trim()) errors.push('the body is empty');
  if (answer.body.includes(BODY_MARK)) errors.push('the body still has the mark of the head');
  if (answer.unexplained.length) errors.push(`unexplained: the field ${answer.unexplained.join(', ')} has no account in the def`);
  for (const [label, part] of [['body', answer.body], ['helpers', answer.helpers]] as const) {
    if (/^\s*(import|export)\b/mu.test(part)) errors.push(`the ${label} has an import or an export: the head of the file is the code's`);
    if (/\bfunction\s+\w+\s*\([^)]*\)\s*:\s*[^{]*\bany\b/u.test(part)) errors.push(`the ${label} uses \`any\` in a signature`);
  }
  for (const [pattern, label] of FORBIDDEN) if (pattern.test(text)) errors.push(`forbidden: ${label}`);
  const allowed = portCallsOf(def).map(call => call.call);
  const called = [...text.matchAll(/\bports\.([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*\(/gu)].map(match => `${match[1]}.${match[2]}`);
  for (const call of new Set(called)) if (!allowed.includes(call)) errors.push(`ports.${call} is not a port of the def (allowed: ${allowed.join(', ') || 'none'})`);
  for (const call of allowed) if (!called.includes(call)) errors.push(`ports.${call} is in the def and the body never calls it`);
  if (/\bports\b(?!\.)/u.test(text.replace(/\bports\.[A-Za-z_]\w*\.[A-Za-z_]\w*\s*\(/gu, ''))) errors.push('`ports` is used only as ports.<entity>.<function>(...)');
  const writesRecord = new RegExp(String.raw`\brecord\s*\.[A-Za-z_][\w.]*\s*${ASSIGN}`, 'u');
  const writesRecords = new RegExp(String.raw`\brecords\b(?:\s*\[[^\]]+\])?(?:\s*\.[A-Za-z_][\w.]*)?\s*${ASSIGN}`, 'u');
  if (writesRecord.test(text) || writesRecords.test(text) || /Object\.assign\s*\(\s*records?\b/u.test(text)) {
    errors.push('the input record is mutated: assign the computed path on next');
  }
  if (hasOuterReturn(answer.body)) errors.push('the body returns: the code returns next');
  const computed = new Set(def.fields.filter(field => field.answer === 'computed').map(field => field.field));
  const blocked = new Set(def.fields.filter(field => field.answer === 'platform' || field.answer === 'gap').map(field => field.field));
  const known = new Set<string>([...computed, ...blocked, ...recordPaths]);
  const written = writtenPaths(text).filter(path => known.has(path));
  for (const path of written) {
    if (blocked.has(path)) errors.push(`the field ${path} is ${def.fields.find(field => field.field === path)?.answer}: the body does not write it`);
    else if (!computed.has(path)) errors.push(`the field ${path} is not a computed field of the def`);
  }
  for (const path of computed) if (!written.includes(path)) errors.push(`the computed field ${path} is never written`);
  return errors;
}
