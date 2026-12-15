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

/** Paths assigned as `.<path> =`, the way the package tells the model to set a field. */
export function writtenPaths(text: string): string[] {
  const re = new RegExp(String.raw`\.((?:[A-Za-z_]\w*\.)*[A-Za-z_]\w*)\s*${ASSIGN}`, 'gu');
  return [...new Set([...text.matchAll(re)].map(match => match[1] as string))].sort();
}

/**
 * d1_477 s2ca. The conference of the body, by code: only `ports.<entity>.<function>` cited in `ports`, every cited function is called,
 * only computed paths are written, a `platform` or `gap` field written is refused, and the input record is not mutated.
 */
export function checkDerivedBody(def: L1DerivedDef, answer: DerivedAnswer): string[] {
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
  const mutatesRecord = new RegExp(String.raw`\brecord\s*\.[A-Za-z_][\w.]*\s*${ASSIGN}`, 'u');
  if (mutatesRecord.test(text) || /\brecords\s*\[[^\]]+\]\s*\.[A-Za-z_]/u.test(text) || /Object\.assign\s*\(\s*records?\b/u.test(text)) {
    errors.push('the input record is mutated: assign the computed path on a new record');
  }
  const computed = new Set(def.fields.filter(field => field.answer === 'computed').map(field => field.field));
  const blocked = new Set(def.fields.filter(field => field.answer === 'platform' || field.answer === 'gap').map(field => field.field));
  for (const path of writtenPaths(text)) {
    if (blocked.has(path)) errors.push(`the field ${path} is ${def.fields.find(field => field.field === path)?.answer}: the body does not write it`);
    else if (!computed.has(path)) errors.push(`the field ${path} is not a computed field of the def`);
  }
  for (const path of computed) if (!writtenPaths(text).includes(path)) errors.push(`the computed field ${path} is never written`);
  return errors;
}
