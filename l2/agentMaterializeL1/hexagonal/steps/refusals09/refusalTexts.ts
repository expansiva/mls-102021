/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/refusalTexts.ts" enhancement="_blank"/>

// d1_547 s4. The sentences of the refusals of a module, in one file with the i18n block of a page of the L2, so that the language agent finds it.
// Key = use case + code. `en` is written by code from the defs; the language of the module comes from ONE model call. A file that exists is made again only by its own target, and then only by a whole answer.

import { m4LocaleConst, m4LocaleKey } from '/_102020_/l2/agentMaterializeL2/helpers/locale.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { loadUsecaseDefs } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import { isStageUsecase, STAGE_USECASE_SCHEMA_V3 } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

export const ANSWER_TOOL = 'writeRefusalTexts';
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['texts'],
  properties: {
    texts: {
      type: 'array',
      description: 'One sentence for each refusal of the package.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'text'],
        properties: {
          key: { type: 'string', description: 'The key of the refusal, exactly as the package writes it.' },
          text: { type: 'string', description: 'The sentence the person reads, in the language asked.' },
        },
      },
    },
  },
} as const;

export const refusalFileRef = (moduleName: string): string => `${moduleName}/layer_1_external/refusalMessages.ts`;
const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/refusals/_run.json`;

/** The target that asks for this file again, and for nothing else. */
export function isRefusalTarget(target: string, project: number, moduleName: string): boolean {
  return target.replace(/^\/+/u, '') === `_${project}_/l1/${refusalFileRef(moduleName)}`;
}

export interface Refusal {
  key: string;
  useCase: string;
  code: string;
  category: string;
  en: string;
}

export interface RefusalFacts {
  /** Catalogue key of the language of the module (`pt-br`); `en` for any English. */
  locale: string;
  /** `userLanguage` as the module writes it. */
  language: string;
  refusals: Refusal[];
  /** The sentences of `refuses` in `backend.json`. */
  approved: string[];
  /** What the model reads. */
  human: string;
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function fieldTitles(fields: unknown, prefix: string, out: Record<string, string>): void {
  for (const [name, raw] of Object.entries(record(fields))) {
    const field = record(raw);
    if (text(field.title)) out[`${prefix}${name}`] = text(field.title);
    if (field.fields) fieldTitles(field.fields, `${prefix}${name}.`, out);
  }
}

export async function refusalFacts(io: EndpointsIo, moduleName: string): Promise<RefusalFacts> {
  const moduleDef = record(parseDefsText((await io.read(`l4/${moduleName}/module.defs.ts`)) ?? ''));
  const language = text(moduleDef.userLanguage).trim() || 'en';
  const key = m4LocaleKey(language);
  const locale = key.split('-')[0] === 'en' ? 'en' : key;

  const refusals: Refusal[] = [];
  const useCases: unknown[] = [];
  const { defs } = await loadUsecaseDefs(io, moduleName);
  for (const [name, { def }] of [...defs].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    if (!isStageUsecase(def) || def.schemaVersion !== STAGE_USECASE_SCHEMA_V3) continue;
    // The name of the function the code writes: the assembly asks by `run.name`.
    const useCase = name.charAt(0).toLowerCase() + name.slice(1);
    const own: Refusal[] = [];
    for (const error of def.errors ?? []) {
      const item = { key: `${useCase}_${error.code}`, useCase, code: error.code, category: error.category, en: text(error.defaultTextEn) };
      if (error.code && !own.some(other => other.key === item.key)) own.push(item);
    }
    if (!own.length) continue;
    refusals.push(...own);
    useCases.push({ useCase, description: def.description, refusals: own.map(({ key: id, code, category, en }) => ({ key: id, code, category, en })) });
  }

  const entities: unknown[] = [];
  for (const ref of await io.list(`l4/${moduleName}/ontology`)) {
    const entity = record(parseDefsText((await io.read(ref)) ?? ''));
    if (!text(entity.entityId)) continue;
    const fields: Record<string, string> = {};
    fieldTitles(record(entity.record).fields, '', fields);
    entities.push({ entity: entity.entityId, title: text(entity.title), fields });
  }

  let backend: Record<string, unknown> = {};
  try { backend = record(JSON.parse((await io.read(`l4/${moduleName}/backend.json`)) ?? '{}')); } catch { backend = {}; }
  const operations = list(backend.operations).map(record)
    .filter(operation => list(operation.refuses).length > 0)
    .map(operation => ({ operation: text(operation.operationId), refuses: list(operation.refuses).map(record).map(item => ({ when: text(item.when), says: text(item.says) })) }));
  const approved = [...new Set(operations.flatMap(operation => operation.refuses.map(item => item.says)).filter(Boolean))];
  const description = text(moduleDef.description) || text(record(moduleDef.research).description);
  const human = JSON.stringify({ module: { title: text(moduleDef.title) || moduleName, description }, entities, useCases, approvedOperations: operations }, null, 2);
  return { locale, language, refusals, approved, human };
}

export function systemPrompt(prompt: string, language: string): string {
  return prompt.replaceAll('<language>', language);
}

const quote = (value: string): string => `'${value.replace(/\\/gu, '\\\\').replace(/'/gu, "\\'").replace(/\r/gu, '\\r').replace(/\n/gu, '\\n').replace(/\u2028/gu, '\\u2028').replace(/\u2029/gu, '\\u2029')}'`;

const constLines = (head: string, rows: ReadonlyArray<readonly [string, string]>): string[] => [head, ...rows.map(([key, value]) => `  ${quote(key)}: ${quote(value)},`), '};'];

/** `translated` holds the sentences in the language of the module, by key; a key it lacks takes the English and marks the const. */
export function renderRefusalFile(project: number, moduleName: string, facts: Pick<RefusalFacts, 'locale' | 'refusals'>, translated: ReadonlyMap<string, string>): string {
  const lines = [
    `/// <mls fileReference="_${project}_/l1/${refusalFileRef(moduleName)}" enhancement="_blank"/>`,
    '',
    '/// **collab_i18n_start**',
    ...constLines('const pageMessage_en = {', facts.refusals.map(item => [item.key, item.en] as const)),
    'type PageMessageType = typeof pageMessage_en;',
  ];
  const catalogues = [`'en': pageMessage_en`];
  if (facts.locale !== 'en') {
    const name = `pageMessage_${m4LocaleConst(facts.locale)}`;
    const missing = facts.refusals.some(item => !translated.get(item.key));
    lines.push(...constLines(`const ${name}: PageMessageType = {${missing ? ' // collab_untranslated' : ''}`, facts.refusals.map(item => [item.key, translated.get(item.key) || item.en] as const)));
    catalogues.push(`${quote(facts.locale)}: ${name}`);
  }
  lines.push(
    `const pageMessages: Record<string, PageMessageType> = { ${catalogues.join(', ')} };`,
    '/// **collab_i18n_end**',
    '',
    `const MODULE_LANGUAGE = ${quote(facts.locale)};`,
    '',
    '/** The sentence of a refusal of a use case in the language of the module; undefined when this file does not have it. */',
    'export function refusalText(useCase: string, code: string): string | undefined {',
    '  const languages = Object.keys(pageMessages);',
    '  const own = (name: string): boolean => Object.prototype.hasOwnProperty.call(pageMessages, name);',
    '  const picked = own(MODULE_LANGUAGE) ? MODULE_LANGUAGE : languages.find(name => MODULE_LANGUAGE.substring(0, 2) === name) ?? languages[0];',
    "  const key = useCase + '_' + code;",
    '  const sentence = (catalogue: Record<string, string>): string => (Object.prototype.hasOwnProperty.call(catalogue, key) ? catalogue[key] ?? \'\' : \'\');',
    "  return sentence(pageMessages[picked ?? 'en'] ?? {}) || sentence(pageMessage_en) || undefined;",
    '}',
    '',
  );
  return lines.join('\n');
}

/** The sentences of the answer, by key, and the keys nobody asked for. Any other shape is an empty answer. */
export function readAnswer(payload: unknown, refusals: readonly Refusal[]): { texts: Map<string, string>; unasked: string[] } {
  const asked = new Set(refusals.map(item => item.key));
  const texts = new Map<string, string>();
  const unasked: string[] = [];
  for (const raw of list(record(payload).texts)) {
    const item = record(raw);
    const key = text(item.key);
    if (!key) continue;
    if (!asked.has(key)) unasked.push(key);
    else if (!texts.has(key) && text(item.text).trim()) texts.set(key, text(item.text).trim());
  }
  return { texts, unasked };
}

const named = (label: string, keys: readonly string[]): string => `${label} (${keys.length})${keys.length ? `: ${keys.join(', ')}` : ''}`;

/** Writes the file, records it for the join and gives the report. */
export async function writeRefusalFile(io: EndpointsIo, project: number, moduleName: string, facts: RefusalFacts, payload: unknown): Promise<string[]> {
  const { texts, unasked } = readAnswer(payload, facts.refusals);
  const ref = refusalFileRef(moduleName);
  const absent = facts.locale === 'en' ? [] : facts.refusals.map(item => item.key).filter(key => !texts.has(key));
  // Over a file that exists (its target), a partial answer or none would trade translations for English: the file stays.
  if (absent.length && (await io.read(ref)) !== null) {
    await markRun(io, moduleName, true);
    return [`${ref}: kept: the answer lacks ${absent.length} of ${facts.refusals.length} keys, so it does not replace the file`, named('not answered', absent), ...(unasked.length ? [named('not asked for, left out', unasked)] : [])];
  }
  await io.write(ref, renderRefusalFile(project, moduleName, facts, texts));
  const lines = [`${ref}: written, ${facts.refusals.length} keys, language ${facts.locale}`];
  if (facts.locale !== 'en') {
    const approved = new Set(facts.approved);
    const keys = facts.refusals.map(item => item.key);
    lines.push(
      named('approved sentence', keys.filter(key => approved.has(texts.get(key) ?? ''))),
      named('written', keys.filter(key => texts.has(key) && !approved.has(texts.get(key) ?? ''))),
      named('left in English', keys.filter(key => !texts.has(key))),
    );
    if (unasked.length) lines.push(named('not asked for, left out', unasked));
  }
  await markRun(io, moduleName, true);
  return lines;
}

export async function markRun(io: EndpointsIo, moduleName: string, written: boolean): Promise<void> {
  await io.write(runRef(moduleName), `${JSON.stringify({ written })}\n`);
}

export async function runWritten(io: EndpointsIo, moduleName: string): Promise<boolean> {
  try { return record(JSON.parse((await io.read(runRef(moduleName))) ?? '{}')).written === true; } catch { return false; }
}

/** After the call: with no answer at all a module with no file still gets one, in English; a file that exists stays. */
export async function closeRefusals(io: EndpointsIo, project: number, moduleName: string): Promise<string[]> {
  if (await runWritten(io, moduleName)) return [`${refusalFileRef(moduleName)}: closed by the call`];
  return ['the call gave no answer', ...await writeRefusalFile(io, project, moduleName, await refusalFacts(io, moduleName), null)];
}

export interface RefusalPlan {
  /** True: one model call has to write the file. */
  ask: boolean;
  lines: string[];
}

export interface RefusalRun {
  target?: string;
  dry?: boolean;
  /** Model calls the run may send; 0 sends none, and a module with no file still gets one, in English. */
  calls?: number;
}

/** What the step does before any call. It writes the file itself when no call is needed. */
export async function planRefusals(io: EndpointsIo, project: number, moduleName: string, run: RefusalRun = {}): Promise<RefusalPlan> {
  const facts = await refusalFacts(io, moduleName);
  const ref = refusalFileRef(moduleName);
  const current = await io.read(ref);
  // `force` and `refresh` of the module do not count here: a translation made later must survive them.
  if (current !== null && !isRefusalTarget(run.target ?? '', project, moduleName)) {
    const absent = facts.refusals.map(item => item.key).filter(key => !new RegExp(`(?<![A-Za-z0-9_])['"]?${key.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}['"]?\\s*:`, 'u').test(current));
    return { ask: false, lines: [`${ref}: kept (only its own target makes it again)`, ...(absent.length ? [named('not in the file, answered with the English of the error', absent)] : [])] };
  }
  const call = facts.locale !== 'en' && facts.refusals.length > 0;
  if (run.dry) return { ask: false, lines: [`${ref}: would be written, ${facts.refusals.length} keys, ${call ? 'one model call' : 'no model call'}`] };
  // The assembly of a v3 module always imports the file: with no call it is written all the same.
  if (call && run.calls === 0) return { ask: false, lines: [`call cap reached: ${ref} needed a model call (cap 0)`, ...await writeRefusalFile(io, project, moduleName, facts, null)] };
  if (!call) return { ask: false, lines: await writeRefusalFile(io, project, moduleName, facts, null) };
  return { ask: true, lines: [`${ref}: one model call for ${facts.refusals.length} keys, language ${facts.locale}`] };
}
