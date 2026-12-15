/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.ts" enhancement="_blank"/>

import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';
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
    section('Ports you may call', `${entities.map(entity => `## ports.${entity.charAt(0).toLowerCase()}${entity.slice(1)}\n\`\`\`ts\n${emitPortExcerpt(input.ports[entity] as L1PortDef, [...input.def.reads, ...input.def.writes].filter(item => item.entity === entity).map(item => item.function)).trim()}\n\`\`\``).join('\n\n')}${versionNote}`),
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
