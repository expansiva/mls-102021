/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/package.ts" enhancement="_blank"/>

/**
 * What answer20 hands to the model: the whole L4 of the module, the other side of its integration, what
 * the platform offers, the screens and the actions to answer. Every function takes what was read and
 * returns text, except the one that reads the stor.
 */

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import type { PortParam } from '/_102034_/l1/mdm/defs/ontologyTypes.js';

import { moduleFile, readSourceText } from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { checkIntegrationFit, type IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import { readIntegrationFitSiblings } from '/_102035_/l2/solution/integrationFitRun.js';
import { readNs5Siblings } from '/_102035_/l2/solution/ns5Siblings.js';
import type { PlanAction } from '/_102035_/l2/solution/plan/types.js';
import type { Ns5IntegrationArtifact, Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';
import { buildDomain, parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import { buildStagePorts, type StagePortDefinition } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { catalogMethodParams, catalogSentence } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { SESSION_ACTOR } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { p1SiblingsText } from '/_102021_/l2/agentPlannerL1/steps/answer20/integration.js';

/**
 * An action to answer: the screen action of the plan under its `answerId`
 * (`<frontend>.<pageId>.<actionId>`), or one with no screen (`event.<id>`, `arrival.<id>`,
 * `arrival.<connectionId>.<operationId>` or `process.<processId>.<taskId or functionId>`), with no actors.
 * `act` is the description of the L4 on an action with no screen, and empty on a screen action, whose
 * text is the one of its steps: empty, it does not go to the model.
 */
export type P1Action = Omit<PlanAction, 'actionId'> & { answerId: string; actors: string[]; act: string };

/** What the functions a `see` action calls already take and it does not ask for, fields as `<Entity>.<field>`. */
export interface P1Unused {
  filters?: string[];
  order?: string[];
  search?: true;
}

export interface P1PackageFile {
  /** Path inside the module folder: `rules.defs.ts`, `ontology/Book.defs.ts`. */
  path: string;
  text: string;
}

export interface P1PackageSources {
  project: number;
  moduleName: string;
  files: P1PackageFile[];
  /**
   * The plan of the screens as JSON text, `{ frontend, pages }`. The caller gives it: what is read from
   * the stor leaves it empty.
   */
  frontend: string;
  /** The other modules of the registry, as the integration fit reads them; null when one has no L4. */
  siblings: Readonly<Record<string, IntegrationFitModule | null>>;
}

const L4_SECTIONS = ['module', 'journeys', 'ontology', 'rules', 'access', 'workflows', 'integration'] as const;
type L4Section = typeof L4_SECTIONS[number];
type Family = 'mdm' | 'tdm' | 'ddm';

const CATALOGS = { mdm, tdm, ddm };
const TEXT_SEARCH: readonly string[] = ['locate.byText', 'locate.byName'];
/** The shape is the one the port emitter writes into every `Ports.ts`. */
const SESSION_BLOCK = [
  '### session',
  'What a use case knows of who is signed in. `mdmId` is null when the login is not linked to a person. Nothing else about the person comes.',
  SESSION_ACTOR,
].join('\n');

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
    actions.push({ answerId, actors: [], kind, act: text(act), from: [place], steps: [], informs: [], order: [] });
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
      add(`process.${id}`, 'do', task.description, `workflows.${id}`);
    }
    for (const fn of rows(process.functions)) {
      // A function that `receives` is already the arrival of that connection operation.
      if (text(fn.receives)) continue;
      const id = `${text(process.processId)}.${text(fn.functionId)}`;
      add(`process.${id}`, 'do', fn.description, `workflows.${id}`);
    }
  }
  return actions;
}

/**
 * `actions` is exactly what this call answers: the screens shown are the ones of those actions.
 * With `offers: false` no action gets `unused`, which is there to be offered.
 */
export function buildP1Package(input: P1PackageSources & { actions: readonly P1Action[]; offers?: boolean }): string {
  const files = input.files
    .filter(file => sectionOf(file.path) !== null)
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const entities = ontologyOf(files);
  const generated = entities.length ? generatedPorts(input, entities) : null;
  const actions = input.offers !== false && generated && !('refused' in generated)
    ? input.actions.map(action => {
      const unused = unusedOf(files, generated.ports, action);
      return unused ? { ...action, unused } : action;
    })
    : input.actions;
  const out: string[] = [];
  for (const section of L4_SECTIONS) {
    out.push(`## ${section}`);
    const own = files.filter(file => sectionOf(file.path) === section);
    if (!own.length) out.push('(none)');
    for (const file of own) out.push(`### ${file.path}\n${file.text}`);
  }
  out.push('## siblings', siblingsText({ ...input, files }));
  out.push('## platform', platformText(entities, generated));
  out.push('## screens', JSON.stringify(screensOf(input.frontend, input.actions), null, 2));
  out.push('## actions', JSON.stringify(actions.map(action => sentAction(files, action)), null, 2));
  return `${out.join('\n\n')}\n`;
}

/** Reads the L4 and the other modules from the stor. */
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
  return {
    project: base.project,
    moduleName,
    files,
    frontend: '',
    siblings: await readIntegrationFitSiblings(await readNs5Siblings(moduleName)),
  };
}

/**
 * The platform sentence of the capability a place names (`ontology.<Entity>.capabilities.<id>`, or the
 * bare id); empty when the place names no capability of a catalog.
 */
export function p1CapabilitySentence(files: readonly P1PackageFile[], place: string): string {
  const named = /^ontology\.([^.]+)\.capabilities\.(.+)$/u.exec(place);
  if (!named) {
    return catalogSentence(place, 'tdm') || catalogSentence(place, 'mdm') || catalogSentence(place, 'ddm');
  }
  const file = files.find(item => item.path === `ontology/${named[1]}.defs.ts`);
  return file ? catalogSentence(named[2], familyOf(parseDefs(file))) : '';
}

/** The action as the model reads it: each step with its text of the L4, and no empty `act`. */
function sentAction(files: readonly P1PackageFile[], action: P1Action): object {
  return {
    ...action,
    act: action.act || undefined,
    steps: action.steps.map(place => stepOf(files, action.answerId, place)),
  };
}

/** A step the L4 does not have would reach the model as an action with no text, so it throws. */
function stepOf(files: readonly P1PackageFile[], answerId: string, ref: string): { place: string; title: string; description: string } {
  const [journeyId, stepId] = ref.split('.');
  const journey = artifactOf(files, `journeys/${journeyId}.defs.ts`);
  const step = rows(record(journey.business).steps).find(item => item.stepId === stepId);
  if (!step) throw new Error(`agentPlannerL1 answer20: step '${ref}' of action '${answerId}' is not in the L4`);
  return { place: `journeys.${ref}`, title: text(step.title), description: text(step.description) };
}

function ontologyOf(files: readonly P1PackageFile[]): P1PackageFile[] {
  return files.filter(file => sectionOf(file.path) === 'ontology' && file.path !== 'ontology/index.defs.ts');
}

/** The integration fit of the module, run here over what was read, and told by `p1SiblingsText`. */
function siblingsText(input: P1PackageSources): string {
  const module: IntegrationFitModule = {
    integration: artifactOf(input.files, 'integration.defs.ts') as unknown as Ns5IntegrationArtifact,
    entities: ontologyOf(input.files).map(file => parseDefs(file) as unknown as Ns5OntologyAnyEntity),
  };
  const report = checkIntegrationFit({ moduleName: input.moduleName, module, siblings: input.siblings });
  return p1SiblingsText(report, input.siblings, module);
}

/**
 * Sentence and signature of each capability an entity declares; then, once, what the session gives a use
 * case, what a table filters and orders by, and the names alone of what no entity of the family declares.
 * The signature is the one of the function the L1 generates; when the module does not build, the catalog one.
 */
function platformText(entities: readonly P1PackageFile[], generated: GeneratedPorts | { refused: string } | null): string {
  const declared: Record<Family, Set<string>> = { mdm: new Set(), tdm: new Set(), ddm: new Set() };
  const families = new Set<Family>(['mdm', 'tdm']);
  const blocks: string[] = [];
  if (generated && 'refused' in generated) {
    blocks.push(`The functions of this module could not be generated, so the signatures below are the generic ones of the catalog. Cause: ${generated.refused}`);
  }
  for (const file of entities) {
    const entity = parseDefs(file);
    const family = familyOf(entity);
    families.add(family);
    const lines = Object.keys(record(entity.capabilities)).map(id => {
      declared[family].add(id);
      const sentence = catalogSentence(id, family) || 'not in the platform catalog';
      if (!generated || 'refused' in generated) return `- ${id}${catalogSignatureOf(family, id)}: ${sentence}`;
      return generatedLine(generated, family, text(entity.entityId), id, sentence);
    });
    blocks.push([`### ${text(entity.entityId)} (${family})`, ...(lines.length ? lines : ['(declares no capability)'])].join('\n'));
  }
  blocks.push(SESSION_BLOCK);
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

interface GeneratedPorts {
  /** Port data by entity id. */
  ports: Map<string, StagePortDefinition['data']>;
  /** `<Entity>.<capability>` to what the L4 does not state for that function. */
  missing: Map<string, string>;
}

/** The ports of the module as stages 1 and 2 of agentDefsL1 build them, in memory: nothing is written. */
function generatedPorts(input: P1PackageSources, entities: readonly P1PackageFile[]): GeneratedPorts | { refused: string } {
  const { project, moduleName } = input;
  const qualified = (file: P1PackageFile) => ({ path: `l4/${moduleName}/${file.path}`, text: file.text });
  try {
    const ontology = entities.map(qualified);
    const entityFolder = `${folderFor('entity').folder}/`;
    const domain = buildDomain(project, moduleName, ontology)
      .filter(file => file.path.startsWith(entityFolder))
      .map(file => ({ path: `l1/${moduleName}/${file.path}`, text: file.content }));
    const integration = input.files.filter(file => file.path === 'integration.defs.ts').map(qualified);
    const built = buildStagePorts(project, moduleName, [...ontology, ...integration], domain);
    const ports = new Map<string, StagePortDefinition['data']>();
    for (const file of built.files) {
      // `Ports.defs.ts` shares the folder and has no entity.
      const def = parseDefObject(file.content, file.path) as { artifactType: string };
      if (def.artifactType !== 'l1Port') continue;
      const port = def as StagePortDefinition;
      ports.set(port.data.entity, port.data);
    }
    const missing = new Map<string, string>();
    for (const gap of built.gaps) {
      if (gap.generic) missing.set(`${gap.entity}.${gap.capability}`, gap.generic.missing);
    }
    return { ports, missing };
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    console.warn(`agentPlannerL1 answer20: catalog signatures for ${moduleName}: ${cause}`);
    return { refused: cause };
  }
}

/**
 * A function the L4 does not let be typed (`signature`, `mdmFk`) would read as one that takes and gives
 * nothing: the catalog signature goes in its place, or only name and sentence when the catalog has none.
 */
function generatedLine(generated: GeneratedPorts, family: Family, entityId: string, id: string, sentence: string): string {
  const port = generated.ports.get(entityId);
  const fn = port?.functions.find(item => item.capability === id);
  if (!fn) {
    const reason = port?.notImplemented.find(item => item.capability === id)?.reason;
    return `- ${id}${reason ? ` (no function: ${reason})` : ''}: ${sentence}`;
  }
  const missing = generated.missing.get(`${entityId}.${id}`);
  const signature = missing === 'signature' || missing === 'mdmFk'
    ? catalogSignatureOf(family, id)
    : signatureOf(fn.params, fn.returns);
  // `signature` says nothing to the model: what it is shown, or not shown, is already the answer.
  const mark = missing && missing !== 'signature' ? ` [the L4 does not state: ${missing}]` : '';
  return `- ${id}${signature}: ${sentence}${mark}`;
}

/**
 * Read from the generated functions, never from a list written by hand: of the columns a list function
 * filters and orders by, the stored ones of the record (not `id`, not calculated, not inside `details`)
 * that the access shows to every actor of the action. A `record` field filters but does not order:
 * ordering by it follows the internal id, not the name of the record. Undefined when there is nothing left.
 */
function unusedOf(files: readonly P1PackageFile[], ports: GeneratedPorts['ports'], action: P1Action): P1Unused | undefined {
  if (action.kind !== 'see') return undefined;
  const grants = rows(artifactOf(files, 'access.defs.ts').grants);
  const informed = new Set(action.informs.map(item => item.field));
  const ordered = new Set(action.order);
  const filters = new Set<string>();
  const order = new Set<string>();
  let search = false;
  for (const ref of action.from) {
    const [entityId, ...rest] = ref.split('.');
    const capability = rest.join('.');
    if (!capability.startsWith('locate.') && capability !== 'listByForeignKey') continue;
    const functions = ports.get(entityId)?.functions ?? [];
    const fn = functions.find(item => item.capability === capability);
    const file = files.find(item => item.path === `ontology/${entityId}.defs.ts`);
    if (!fn || !file) continue;
    if (functions.some(item => TEXT_SEARCH.includes(item.capability))
      && !action.from.some(from => TEXT_SEARCH.some(id => from === `${entityId}.${id}`))) search = true;
    const fields = record(record(parseDefs(file).record).fields);
    // A path under `details` is not a key of `fields`.
    const offered = (name: string) => name !== 'id' && !!fields[name] && record(fields[name]).derived !== true
      && action.actors.every(actor => grants.some(grant => grant.actorRef === actor
        && strings(grant.entityRefs).includes(entityId) && showsField(grant, `${entityId}.${name}`)));
    for (const name of whereColumns(fn.params)) {
      if (offered(name) && !informed.has(`${entityId}.${name}`)) filters.add(`${entityId}.${name}`);
    }
    for (const name of orderColumns(fn.params)) {
      if (offered(name) && !ordered.has(`${entityId}.${name}`) && record(fields[name]).type !== 'record') {
        order.add(`${entityId}.${name}`);
      }
    }
  }
  if (!filters.size && !order.size && !search) return undefined;
  return {
    ...(filters.size ? { filters: [...filters] } : {}),
    ...(order.size ? { order: [...order] } : {}),
    ...(search ? { search: true as const } : {}),
  };
}

/** The keys of `where: { a?: T; "b.c"?: U }`. */
function whereColumns(params: readonly PortParam[]): string[] {
  const type = params.find(item => item.name === 'where')?.type ?? '';
  return [...type.matchAll(/[{;] "?([\w$.]+)"?\?:/gu)].map(match => match[1]);
}

/** The names in `orderBy: { field: "a" | "b"; direction: … }`. */
function orderColumns(params: readonly PortParam[]): string[] {
  const type = params.find(item => item.name === 'orderBy')?.type ?? '';
  const union = /field: ([^;]+);/u.exec(type)?.[1] ?? '';
  return [...union.matchAll(/"([^"]+)"/gu)].map(match => match[1]);
}

/**
 * Whether one grant shows the path, as the plan check of mls-102035 reads it (it does not export that).
 * An aggregate lists no record, so it shows none.
 */
function showsField(grant: Record<string, unknown>, path: string): boolean {
  const disclosure = record(grant.disclosure);
  const covers = (item: string) => item === path || path.startsWith(`${item}.`);
  if (strings(disclosure.deniedFields).some(covers)) return false;
  if (disclosure.mode !== 'fieldsOnly' && disclosure.mode !== 'summaryOnly') return disclosure.mode === 'fullRecord';
  const allowed = strings(disclosure.allowedFields);
  return !allowed.length || allowed.some(covers);
}

/** Same reading as the port build of agentDefsL1, which does not export it. */
function familyOf(entity: Record<string, unknown>): Family {
  const source = text(entity.source);
  if (source.includes('mdm.defs') || entity.kind === 'role') return 'mdm';
  if (source.includes('ddm.defs') || entity.class === 'derived' || record(entity.storage).kind === 'timeSeries') return 'ddm';
  return 'tdm';
}

/** `(id: string) -> Row | null`. */
function signatureOf(params: readonly PortParam[], returns: string): string {
  const list = params.map(param => {
    const fallback = param.default === undefined ? '' : ` = ${JSON.stringify(param.default)}`;
    return `${param.name}${param.optional ? '?' : ''}: ${param.type}${fallback}`;
  });
  return `(${list.join(', ')}) -> ${returns}`;
}

/** Empty when the catalog of the family has no signature for the id. */
function catalogSignatureOf(family: Family, id: string): string {
  const params = catalogMethodParams(family, id);
  if (!params) return '';
  const signatures: Readonly<Record<string, { returns: string }>> = CATALOGS[family].signatures;
  return signatureOf(params, signatures[id].returns);
}

/** Label, short explanation, actors and what is shown, of each screen that has an action to answer. */
function screensOf(frontend: string, actions: readonly P1Action[]): unknown[] {
  if (!frontend.trim()) return [];
  const plan = record(JSON.parse(frontend));
  return rows(plan.pages)
    .filter(page => {
      const prefix = `${text(plan.frontend)}.${text(page.pageId)}.`;
      return actions.some(action => action.answerId.startsWith(prefix));
    })
    .map(({ pageId, label, explain, actors, shows }) => ({ pageId, label, explain: record(explain).short, actors, shows }));
}

/** A file the code cannot read would drop actions or capabilities without a word, so it throws. */
function parseDefs(file: P1PackageFile): Record<string, unknown> {
  try {
    return record(JSON.parse(extractNs4ClassicJsonObject(file.text)));
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    throw new Error(`agentPlannerL1 cannot read ${file.path}: ${cause}`);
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

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.map(text) : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
