/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derivedPackage.ts" enhancement="_blank"/>

import type { L1DerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { emitDerivedFile, portCallsOf } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.js';
import { emitPortExcerpt } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';

export const BODY_MARK = '/* the body is yours */';

export interface DerivedPackageInput {
  def: L1DerivedDef;
  project: number;
  moduleName: string;
  /** `l1Port` by entity id. The signatures come from `functions` and `record`, not from the `.ts` text. */
  ports: Readonly<Record<string, L1PortDef>>;
  /** The text of the rules of the L4, by id. */
  rules: Readonly<Record<string, string>>;
}

/** The rules the computed fields cite. */
export function citedRulesOf(def: L1DerivedDef): string[] {
  return [...new Set(def.fields.flatMap(field => field.answer === 'computed' ? field.rules ?? [] : []))].sort();
}

const section = (title: string, body: string): string => `# ${title}\n${body.trim()}`;

/**
 * d1_477 s2ca. What the model receives for ONE derived def: the def, the record, the ports cited in `ports` (their text, reduced),
 * the text of the rules, and the `how` and `list` of each computed field. Nothing here is written by hand for a module.
 */
export function derivedPackage(input: DerivedPackageInput): string {
  const { def } = input;
  const calls = portCallsOf(def);
  const entities = [...new Set([def.entityId, ...calls.map(call => call.entityId)])].sort();
  const missingPorts = entities.filter(entity => !input.ports[entity]);
  if (missingPorts.length) throw new Error(`the port of ${missingPorts.join(', ')} is not in the module: ${def.entityId} cannot be written`);
  const withoutAccount = def.fields.filter(field => field.answer === 'computed' && !field.how?.trim()).map(field => field.field);
  if (withoutAccount.length) throw new Error(`the field ${withoutAccount.join(', ')} of ${def.entityId} has no account in the def`);
  const rules = citedRulesOf(def);
  const missingRules = rules.filter(rule => !input.rules[rule]);
  if (missingRules.length) throw new Error(`the rule ${missingRules.join(', ')} cited by ${def.entityId} is not in the L4`);
  const head = emitDerivedFile(def, { body: BODY_MARK, helpers: '' }, input.project, input.moduleName);
  const ports = entities.map(entity => {
    const functions = calls.filter(call => call.entityId === entity).map(call => call.fn);
    return `## ${entity}\n\`\`\`ts\n${emitPortExcerpt(input.ports[entity] as L1PortDef, functions, input.project).trim()}\n\`\`\``;
  }).join('\n\n');
  const computed = def.fields.filter(field => field.answer === 'computed');
  const parts = [
    section('Derived', `${def.entityId}\n${JSON.stringify(def, null, 2)}`),
    section('Head of the file (written by the code; you write the body)', `\`\`\`ts\n${head.trim()}\n\`\`\``),
    section('Record and ports you may call', ports),
    section('Computed fields (how, and how the list is read)', computed.length ? computed.map(field => `- ${field.field}\n  how: ${field.how}\n  list: ${field.list}`).join('\n') : '(none)'),
    section('Rules cited', rules.length ? rules.map(rule => `- ${rule}: ${input.rules[rule]}`).join('\n') : '(none)'),
    section('What you return', 'The tool `writeDerived`: `body` (the statements of the function), `helpers` (functions, or an empty text) and `unexplained` (the fields the def does not account for, or an empty list). The code already copied the records into `next` and returns `next`. Set a computed field on that copy (`next[index].<path> =`). Do not `return`. A `platform` or `gap` field is not yours. Never assign on `record` or `records`.'),
  ];
  return parts.join('\n\n');
}

export const ANSWER_TOOL = 'writeDerived';
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['body', 'helpers', 'unexplained'],
  properties: {
    body: { type: 'string', description: 'Statements inside the fill function. The code writes the head: imports and signature.' },
    helpers: { type: 'string', description: 'Functions the body calls, or an empty text.' },
    unexplained: { type: 'array', items: { type: 'string' }, description: 'Computed fields the def does not account for. Empty when the def accounts for every one.' },
  },
} as const;

export interface DerivedAnswer {
  body: string;
  helpers: string;
  unexplained: string[];
}

/** The answer of the tool. A shape that is not this one is not an answer. */
export function readDerivedAnswer(payload: unknown): DerivedAnswer {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (typeof row.body !== 'string' || typeof row.helpers !== 'string' || !Array.isArray(row.unexplained)) throw new Error('the answer needs body, helpers and unexplained');
  return { body: row.body, helpers: row.helpers, unexplained: row.unexplained.filter((item): item is string => typeof item === 'string') };
}
