/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.ts" enhancement="_blank"/>

import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { frameLanguage } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/unavailableMessage.js';
import { emitUsecaseFile, type RefusalTexts } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.js';

/**
 * The text of a port reduced to what the def uses: the record, and the functions of the port the def reads or writes with their comments. The rest of the port is not the
 * model's business and costs tokens.
 */
export function portSubset(source: string, entityId: string, functions: readonly string[]): string {
  const start = source.indexOf(`export interface ${entityId}Port {`);
  if (start < 0) return source;
  const open = source.indexOf('{', start);
  let depth = 0;
  let close = -1;
  for (let at = open; at < source.length; at += 1) {
    if (source.startsWith('/*', at)) {
      const end = source.indexOf('*/', at + 2);
      at = end < 0 ? source.length - 1 : end + 1;
      continue;
    }
    if (source[at] === '{') depth += 1;
    if (source[at] === '}') { depth -= 1; if (depth === 0) { close = at; break; } }
  }
  if (close < 0) return source;
  const members: string[] = [];
  let current = '';
  let level = 0;
  const body = source.slice(open + 1, close);
  for (let at = 0; at < body.length; at += 1) {
    if (body.startsWith('/*', at)) {
      const end = body.indexOf('*/', at + 2);
      const stop = end < 0 ? body.length : end + 2;
      current += body.slice(at, stop);
      at = stop - 1;
      continue;
    }
    const char = body[at] as string;
    current += char;
    if ('({[<'.includes(char)) level += 1;
    if (')}]>'.includes(char) && !(char === '>' && current.endsWith('=>'))) level -= 1;
    if (char === ';' && level <= 0) { members.push(current); current = ''; level = 0; }
  }
  const kept = members.filter(member => functions.some(name => new RegExp(`^\\s*(?:/\\*[\\s\\S]*?\\*/\\s*)?${name}\\s*[(<]`, 'u').test(member)));
  return `${source.slice(0, open + 1)}${kept.join('')}\n}${source.slice(close + 1)}`;
}

export const BODY_MARK = '/* the body is yours */';

export interface UsecasePackageInput {
  def: L1UsecaseDef;
  project: number;
  moduleName: string;
  /** `<Entity>Port.ts` by entity id: the signatures the body may call. */
  portSources: Readonly<Record<string, string>>;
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
  const missingPorts = entities.filter(entity => !input.portSources[entity]);
  if (missingPorts.length) throw new Error(`the port of ${missingPorts.join(', ')} is not in the module: ${def.usecaseId} cannot be written`);
  const rules = citedRulesOf(def).filter(rule => !texts.fields?.[rule]);
  const missingRules = rules.filter(rule => !input.rules[rule]);
  if (missingRules.length) throw new Error(`the rule ${missingRules.join(', ')} cited by ${def.usecaseId} is not in the L4`);
  const events = def.events.map(event => ({ eventId: event.eventId, entity: input.events.find(item => item.eventId === event.eventId)?.entityId ?? '' }));
  const unbound = events.filter(event => !event.entity).map(event => event.eventId);
  if (unbound.length) throw new Error(`the event ${unbound.join(', ')} of ${def.usecaseId} is not an outbound event of the module`);
  const parts = [
    section('Use case', `${def.usecaseId}: ${def.purpose}\ntransaction: ${def.transaction ?? '(none: it only reads)'}`),
    section('Head of the file (written by the code; you write the body)', `\`\`\`ts\n${head.trim()}\n\`\`\``),
    section('Ports you may call', entities.map(entity => `## ports.${entity.charAt(0).toLowerCase()}${entity.slice(1)}\n\`\`\`ts\n${portSubset(input.portSources[entity] as string, entity, [...input.def.reads, ...input.def.writes].filter(item => item.entity === entity).map(item => item.function)).trim()}\n\`\`\``).join('\n\n')),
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

export const ANSWER_TOOL = 'writeUsecase';
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['body', 'helpers', 'unexplained'],
  properties: {
    body: { type: 'string' },
    helpers: { type: 'string' },
    unexplained: { type: 'array', items: { type: 'string' } },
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
