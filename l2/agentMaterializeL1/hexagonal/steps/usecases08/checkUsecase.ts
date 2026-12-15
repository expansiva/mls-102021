/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/checkUsecase.ts" enhancement="_blank"/>

import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { citedTexts, mentionsField, type DerivedFieldRef } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.js';
import { refusalsOf } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.js';
import type { UsecaseAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';
import { BODY_MARK } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

function callArgs(inner: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < inner.length; index += 1) {
    const ch = inner[index];
    if (ch === '(' || ch === '{' || ch === '[') depth += 1;
    else if (ch === ')' || ch === '}' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      args.push(inner.slice(start, index));
      start = index + 1;
    }
  }
  args.push(inner.slice(start));
  return args;
}

/** The port calls a def allows: `<entity>.<function>` of its reads and writes. The events are `events.<eventId>`. */
export function allowedCalls(def: L1UsecaseDef): { ports: string[]; events: string[] } {
  return {
    ports: [...new Set([...def.reads, ...def.writes].map(item => `${lowerFirst(item.entity)}.${item.function}`))].sort(),
    events: [...new Set(def.events.map(event => event.eventId))].sort(),
  };
}

const FORBIDDEN: ReadonlyArray<[RegExp, string]> = [
  [/\bctx\b/u, 'ctx: the use case receives ports, never the context'],
  [/\bsessionContext\b/u, 'the session is not read: the actor is `input.actor`'],
  [/\bprocess\./u, 'process'],
  [/\bconsole\./u, 'console'],
  [/\bfetch\(/u, 'fetch'],
  [/runInTransaction/u, 'a transaction: the code opened it'],
  [/\brequire\(/u, 'require'],
];

/**
 * d1_477 s2. The conference of what the model wrote, by code, before the compiler: only the ports and the events the def names, every read and write of the def is done, every
 * refusal of a check is thrown with its status, nothing from the context. The words of the body are the model's; this only checks what the def fixes.
 */
export function checkUsecaseAnswer(def: L1UsecaseDef, answer: UsecaseAnswer, derived?: readonly DerivedFieldRef[]): string[] {
  const errors: string[] = [];
  const text = `${answer.body}\n${answer.helpers}`;
  if (!answer.body.trim()) errors.push('the body is empty');
  if (answer.body.includes(BODY_MARK)) errors.push('the body still has the mark of the head');
  for (const [label, part] of [['body', answer.body], ['helpers', answer.helpers]] as const) {
    if (/^\s*(import|export)\b/mu.test(part)) errors.push(`the ${label} has an import or an export: the head of the file is the code's`);
    if (/\bfunction\s+\w+\s*\([^)]*\)\s*:\s*[^{]*\bany\b/u.test(part)) errors.push(`the ${label} uses \`any\` in a signature`);
  }
  for (const [pattern, label] of FORBIDDEN) if (pattern.test(text)) errors.push(`forbidden: ${label}`);
  const allowed = allowedCalls(def);
  const calledPorts = [...text.matchAll(/\bports\.([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*\(/gu)].map(match => `${match[1]}.${match[2]}`);
  for (const match of text.matchAll(/\bports\.[A-Za-z_]\w*\.locate_byRole\s*\(([^)]*)\)/gu)) {
    if ((match[1] ?? '').trim()) errors.push('locate_byRole() takes no argument; the adapter uses its own roleTag');
  }
  for (const match of text.matchAll(/\bports\.[A-Za-z_]\w*\.update\s*\(([^)]*)\)/gu)) {
    const args = callArgs(match[1] ?? '');
    const second = args[1]?.trim() ?? '';
    if (args.length >= 2 && /^-?\d+(?:\.\d+)?$/u.test(second)) {
      errors.push('a table update takes the version the caller read (input.version, or the version of the record this use case read), never a numeric literal');
    }
  }
  const events = calledPorts.filter(call => call.startsWith('events.')).map(call => call.slice('events.'.length));
  const ports = calledPorts.filter(call => !call.startsWith('events.'));
  for (const call of new Set(ports)) if (!allowed.ports.includes(call)) errors.push(`ports.${call} is not a read or a write of the def (allowed: ${allowed.ports.join(', ') || 'none'})`);
  for (const event of new Set(events)) if (!allowed.events.includes(event)) errors.push(`ports.events.${event} is not an event of the def (allowed: ${allowed.events.join(', ') || 'none'})`);
  if (/\bports\b(?!\.)/u.test(text.replace(/\bports\.[A-Za-z_]\w*\.[A-Za-z_]\w*\s*\(/gu, ''))) errors.push('`ports` is used only as ports.<entity>.<function>(...)');
  for (const call of allowed.ports) if (!ports.includes(call)) errors.push(`ports.${call} is in the def and the body never calls it`);
  for (const event of allowed.events) if (!events.includes(event)) errors.push(`ports.events.${event} is in the def and the body never publishes it`);
  // The refusals are written by the code in the head (one function for each check, with its code, its message and its status): the body only decides when to call them.
  if (/new AppError\(/u.test(text)) errors.push('the refusals are the head\'s: call refuse<Rule>() where the check says; the body does not build an AppError');
  for (const refusal of refusalsOf(def)) if (!new RegExp(`\\b${refusal.fn}\\s*\\(`, 'u').test(text)) errors.push(`${refusal.fn}() is a check of the def (${refusal.status}) and the body never calls it`);
  // A derived field the record does not carry is filled only when this def cites it. A body that reads one the def does not cite would see it empty.
  const cited = citedTexts(def);
  for (const item of derived ?? []) {
    if (mentionsField(text, item.field) && !cited.some(line => mentionsField(line, item.field))) errors.push(`${item.field} of ${item.entityId} is a derived field and this def does not cite it (output, computes, checks or from)`);
  }
  return errors;
}
