/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/package.ts" enhancement="_blank"/>

/**
 * What answer20 hands to the model: the whole L4 of the module, what the platform offers, the screens
 * and the actions to answer. Every function takes texts and returns text, except the one that reads the stor.
 */

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

import { moduleFile, readSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { catalogMethodParams, catalogSentence } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import type { P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/types.js';

export interface P1PackageFile {
  /** Path inside the module folder: `rules.defs.ts`, `ontology/Book.defs.ts`. */
  path: string;
  text: string;
}

export interface P1PackageSources {
  files: P1PackageFile[];
  /** `tobe_frontend.json` as written; empty when the module has none. */
  frontend: string;
}

const L4_SECTIONS = ['module', 'journeys', 'ontology', 'rules', 'access', 'workflows', 'integration'] as const;
type L4Section = typeof L4_SECTIONS[number];
type Family = 'mdm' | 'tdm' | 'ddm';

const CATALOGS = { mdm, tdm, ddm };

/**
 * The section of an L4 file, or null when it does not go to the model: only the root, `ontology/`
 * and `journeys/`, and no `improve.defs.ts` (a suggestion is not L4). A root file with no section
 * of its own goes with `module`.
 */
function sectionOf(path: string): L4Section | null {
  if (!path.endsWith('.defs.ts')) return null;
  const parts = path.split('/');
  if (parts.length === 2) return parts[0] === 'journeys' || parts[0] === 'ontology' ? parts[0] : null;
  if (parts.length !== 1 || path === 'improve.defs.ts') return null;
  const name = path.slice(0, -'.defs.ts'.length);
  return name === 'rules' || name === 'access' || name === 'workflows' || name === 'integration' ? name : 'module';
}

/** The actions received from the screens, then the ones with no screen that the code takes from the L4. */
export function p1Actions(files: readonly P1PackageFile[], received: readonly P1Action[]): P1Action[] {
  const integration = artifactOf(files, 'integration.defs.ts');
  const workflows = artifactOf(files, 'workflows.defs.ts');
  const actions = [...received];
  const add = (answerId: string, kind: P1Action['kind'], act: unknown, place: string) => {
    actions.push({ answerId, actors: [], kind, act: text(act), from: [place], steps: [], informs: [], expects: '' });
  };

  for (const item of rows(integration.inbound)) {
    add(`arrival.${text(item.id)}`, 'do', item.description, `integration.inbound.${text(item.id)}`);
  }
  for (const item of rows(integration.outbound)) {
    add(`event.${text(item.id)}`, 'do', item.description, `integration.outbound.${text(item.id)}`);
  }
  for (const item of rows(integration.connections)) {
    if (item.direction !== 'serve') continue;
    const id = `${text(item.connectionId)}.${text(item.operationId)}`;
    const reads = !rows(item.entityEffects).length && (item.effect === 'list' || item.effect === 'read');
    add(`arrival.${id}`, reads ? 'see' : 'do', item.description, `integration.connections.${id}`);
  }
  for (const process of rows(workflows.processes)) {
    for (const task of rows(process.tasks)) {
      // A `human` task is already a screen action, and a `wait` asks nothing of the backend.
      if (task.kind !== 'mechanical' && task.kind !== 'llm' && task.kind !== 'alert') continue;
      const id = `${text(process.processId)}.${text(task.taskId)}`;
      add(`process.${id}`, 'do', task.description, `workflows.processes.${id}`);
    }
  }
  return actions;
}

/** `actions` is exactly what this call answers: the screens shown are the ones of those actions. */
export function buildP1Package(input: P1PackageSources & { actions: readonly P1Action[] }): string {
  const files = input.files
    .filter(file => sectionOf(file.path) !== null)
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const out: string[] = [];
  for (const section of L4_SECTIONS) {
    out.push(`## ${section}`);
    const own = files.filter(file => sectionOf(file.path) === section);
    if (!own.length) out.push('(none)');
    for (const file of own) out.push(`### ${file.path}\n${file.text}`);
  }
  out.push('## platform', platformText(files));
  out.push('## screens', JSON.stringify(screensOf(input.frontend, input.actions), null, 2));
  out.push('## actions', JSON.stringify(input.actions, null, 2));
  return `${out.join('\n\n')}\n`;
}

/** The only read of the stor. */
export async function loadP1PackageSources(moduleName: string): Promise<P1PackageSources> {
  const base = moduleFile(moduleName);
  const files: P1PackageFile[] = [];
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.status === 'deleted' || file.project !== base.project || Number(file.level) !== 4) continue;
    const folder = String(file.folder || '');
    if (folder !== base.folder && !folder.startsWith(`${base.folder}/`)) continue;
    const inside = folder === base.folder ? '' : `${folder.slice(base.folder.length + 1)}/`;
    const path = `${inside}${file.shortName}${file.extension}`;
    if (sectionOf(path) === null) continue;
    files.push({ path, text: await readSourceText(file) });
  }
  const plan: Ns5FileInfo = { ...base, shortName: 'tobe_frontend', extension: '.json' };
  const stored = mls.stor.files[mls.stor.getKeyToFile(plan)];
  return { files, frontend: stored && stored.status !== 'deleted' ? await readSourceText(plan) : '' };
}

/**
 * Sentence and signature of each capability an entity declares; then, once, what a table filters and
 * orders by, and the names alone of what no entity of the family declares.
 */
function platformText(files: readonly P1PackageFile[]): string {
  const declared: Record<Family, Set<string>> = { mdm: new Set(), tdm: new Set(), ddm: new Set() };
  const families = new Set<Family>(['mdm', 'tdm']);
  const blocks: string[] = [];
  for (const file of files) {
    if (sectionOf(file.path) !== 'ontology' || file.path === 'ontology/index.defs.ts') continue;
    const entity = parseDefs(file);
    const family = familyOf(entity);
    families.add(family);
    const lines = Object.keys(record(entity.capabilities)).map(id => {
      declared[family].add(id);
      const sentence = catalogSentence(id, family) || 'not in the platform catalog';
      return `- ${id}${signatureOf(family, id)}: ${sentence}`;
    });
    blocks.push([`### ${text(entity.entityId)} (${family})`, ...(lines.length ? lines : ['(declares no capability)'])].join('\n'));
  }
  blocks.push([
    '### What a table filters and orders by',
    `- details: ${tdm.storage.details}`,
    `- indexes: ${tdm.storage.indexes}`,
  ].join('\n'));
  blocks.push([
    '### Offered by the platform and not declared by this module (names only)',
    ...[...families].map(family => {
      const names = Object.keys(CATALOGS[family].capabilities).filter(id => !declared[family].has(id));
      return `- ${family}: ${names.join(', ')}`;
    }),
  ].join('\n'));
  return blocks.join('\n\n');
}

/** Same reading as the port build of agentDefsL1, which does not export it. */
function familyOf(entity: Record<string, unknown>): Family {
  const source = text(entity.source);
  if (source.includes('mdm.defs') || entity.kind === 'role') return 'mdm';
  if (source.includes('ddm.defs') || entity.class === 'derived' || record(entity.storage).kind === 'timeSeries') return 'ddm';
  return 'tdm';
}

/** `(id: string) -> Row | null`; empty when the catalog of the family has no signature for the id. */
function signatureOf(family: Family, id: string): string {
  const params = catalogMethodParams(family, id);
  if (!params) return '';
  const signatures: Readonly<Record<string, { returns: string }>> = CATALOGS[family].signatures;
  const list = params.map(param => {
    const fallback = param.default === undefined ? '' : ` = ${JSON.stringify(param.default)}`;
    return `${param.name}${param.optional ? '?' : ''}: ${param.type}${fallback}`;
  });
  return `(${list.join(', ')}) -> ${signatures[id].returns}`;
}

/** Label, description, actors and what is shown, of each screen that has an action to answer. */
function screensOf(frontend: string, actions: readonly P1Action[]): unknown[] {
  if (!frontend.trim()) return [];
  const plan = record(JSON.parse(frontend));
  return rows(plan.pages)
    .filter(page => {
      const prefix = `${text(plan.frontend)}.${text(page.pageId)}.`;
      return actions.some(action => action.answerId.startsWith(prefix));
    })
    .map(({ pageId, label, description, actors, shows }) => ({ pageId, label, description, actors, shows }));
}

/** A file the code cannot read would drop actions or capabilities without a word, so it throws. */
function parseDefs(file: P1PackageFile): Record<string, unknown> {
  try {
    return record(JSON.parse(extractNs4ClassicJsonObject(file.text)));
  } catch {
    throw new Error(`agentPlannerL1 cannot read ${file.path}`);
  }
}

function artifactOf(files: readonly P1PackageFile[], path: string): Record<string, unknown> {
  const file = files.find(item => item.path === path);
  return file ? parseDefs(file) : {};
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
