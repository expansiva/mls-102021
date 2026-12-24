/// <mls fileReference="_102021_/l2/agentDefsL1/steps/inventory.ts" enhancement="_blank"/>

import { parseD2ContractV2 } from '/_102020_/l2/helpers/contractV2/render.js';
import type { D2ContractV2Projection, D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';
import { readBackendPlan, readTobeBackendPlan } from '/_102035_/l2/solution/plan/files.js';
import { planOperationItem, type PlanNote, type PlanOperation } from '/_102035_/l2/solution/plan/types.js';

/** One `.defs.ts` already read. `path` is `l2/...` or `l4/...` inside the module project. */
export interface DefsFile {
  path: string;
  text: string;
}

export interface InventoryRoute {
  pageId: string;
  /** Full id as written in the contract, `module.page.action`. */
  routeId: string;
  route: D2ContractV2Route;
  projections: D2ContractV2Projection[];
}

export interface InventoryActor {
  actorId: string;
  title: string;
  description: string;
  personEntity: string;
}

export interface InventoryGrant {
  grantId: string;
  actorRef: string;
  title: string;
  description: string;
  entityRefs: string[];
  scopeMode: string;
  scopeDescription: string;
  disclosureMode: string;
  disclosureDescription: string;
}

export interface InventoryRule {
  ruleId: string;
  text: string;
  /** Entity ids that list this rule, besides `rules.defs.ts`. */
  entities: string[];
}

export interface InventoryField {
  path: string;
  type: string;
  required: boolean;
  derived: boolean;
  description: string;
  min?: number;
  /** The value the L4 gives a required field when nobody brings one (`default` of the field, a scalar). */
  default?: string | number | boolean;
  /** `value` of each item in the L4 `values` list. Absent when the field has no list. */
  values?: string[];
  /** The L4 marks the field `collection: true`: a list of that value. Absent otherwise. */
  collection?: true;
}

export interface InventoryCapability {
  name: string;
  description: string;
}

export interface InventoryEvent {
  eventId: string;
  on: string;
  description: string;
}

export interface InventoryEntity {
  entityId: string;
  title: string;
  description: string;
  kind: string;
  className: string;
  /** The role the entity plays in the MDM (`roleTag` of the L4, `module.Entity`); empty when the L4 has none. */
  roleTag: string;
  fields: InventoryField[];
  capabilities: InventoryCapability[];
  ruleIds: string[];
  events: InventoryEvent[];
  /** Foreign keys of the entity (relationships with `mode: fk` whose `via` names this entity). Convention 45. */
  references: InventoryReference[];
}

export interface InventoryReference {
  /** The field of this entity that holds the id. */
  field: string;
  /** The entity the id points to. */
  to: string;
  required: boolean;
}

export interface ModuleInventory {
  moduleName: string;
  routes: InventoryRoute[];
  actors: InventoryActor[];
  grants: InventoryGrant[];
  rules: InventoryRule[];
  entities: InventoryEntity[];
  /** d1_477 s1d: the derived fields a derived def declared a gap for. They are not names available to a route: the route that asks for one declares the lack. */
  derivedGaps?: Array<{ entityId: string; field: string }>;
  /** The approved backend plan of the module (`backend.json`) and its notes (`tobe_backend.json`). Absent for a module with no `backend.json`. */
  plan?: InventoryPlan;
}

export interface InventoryPlan {
  operations: PlanOperation[];
  notes: PlanNote[];
}

interface StorFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent: () => Promise<unknown>;
}

export function inventoryFromFiles(files: readonly DefsFile[]): ModuleInventory {
  const contracts = files
    .filter(file => /\/web\/contracts\/[^/]+\.defs\.ts$/u.test(file.path))
    .slice()
    .sort((a, b) => a.path.localeCompare(b.path, 'en'));
  if (!contracts.length) throw new Error('No v2 contract files for this module.');
  const pages = contracts.map(file => parseD2ContractV2(file.text));
  const moduleName = pages[0].module;
  if (pages.some(page => page.module !== moduleName)) throw new Error('Contract files name more than one module.');

  const routes: InventoryRoute[] = [];
  for (const page of pages) {
    for (const route of page.routes) {
      routes.push({ pageId: page.pageId, routeId: route.route, route, projections: page.projections });
    }
  }

  const l4 = new Map<string, unknown>();
  for (const file of files) {
    if (!file.path.startsWith('l4/')) continue;
    const parsed = parseDefsJson(file.text, file.path);
    if (parsed) l4.set(file.path, parsed);
  }

  const access = readAccess([...l4.entries()].find(([path]) => path.endsWith('/access.defs.ts'))?.[1]);
  const ruleTexts = readRuleTexts([...l4.entries()].find(([path]) => path.endsWith('/rules.defs.ts'))?.[1]);
  const events = readEvents([...l4.entries()].find(([path]) => path.endsWith('/integration.defs.ts'))?.[1]);
  const entities = [...l4.entries()]
    .filter(([path]) => /\/ontology\/[^/]+\.defs\.ts$/u.test(path) && !path.endsWith('/index.defs.ts'))
    .map(([, value]) => readEntity(value))
    .filter((entity): entity is InventoryEntity => !!entity)
    .sort((a, b) => a.entityId.localeCompare(b.entityId, 'en'));
  for (const entity of entities) {
    entity.events = events.filter(event => event.entityRefs.includes(entity.entityId)).map(({ eventId, on, description }) => ({ eventId, on, description }));
  }

  const rules: InventoryRule[] = [];
  const seen = new Set<string>();
  for (const [ruleId, text] of ruleTexts) {
    seen.add(ruleId);
    rules.push({ ruleId, text, entities: entities.filter(entity => entity.ruleIds.includes(ruleId)).map(entity => entity.entityId) });
  }
  for (const entity of entities) {
    for (const ruleId of entity.ruleIds) {
      if (seen.has(ruleId)) continue;
      seen.add(ruleId);
      rules.push({ ruleId, text: '', entities: [entity.entityId] });
    }
  }

  return { moduleName, routes, actors: access.actors, grants: access.grants, rules, entities };
}

/** L4 of `moduleName` and its v2 page contracts, in page order, from the stor. */
export async function readInventoryFromStor(project: number, moduleName: string): Promise<ModuleInventory> {
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) throw new Error(`Invalid module name: ${moduleName}`);
  const files = mls.stor.files as Record<string, StorFile | undefined>;
  const found: DefsFile[] = [];
  for (const file of Object.values(files)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (file.extension !== '.defs.ts' || !file.shortName) continue;
    const folder = String(file.folder || '');
    const level = Number(file.level);
    const l4Root = level === 4 && (folder === moduleName || folder === `${moduleName}/ontology`);
    const contract = level === 2 && folder === `${moduleName}/web/contracts`;
    if (!l4Root && !contract) continue;
    const path = `l${level}/${folder}/${file.shortName}.defs.ts`;
    const text = await readStorText(file, path);
    if (text) found.push({ path, text });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const inventory = inventoryFromFiles(found);
  const derivedGaps = await readDerivedGaps(project, moduleName);
  const plan = await readPlanOfModule(project, moduleName);
  return { ...inventory, ...(derivedGaps.length ? { derivedGaps } : {}), ...(plan ? { plan } : {}) };
}

/** A plan file that cannot be read throws, with its name. */
async function readPlanOfModule(project: number, moduleName: string): Promise<InventoryPlan | undefined> {
  // The readers of the plan only read the actual project: another one would come out as a module with no plan.
  const actual = Number(mls.actualProject || 0);
  if (actual !== project) throw new Error(`The backend plan of ${moduleName} cannot be read: the project asked is ${project} and the actual project is ${actual}.`);
  const backend = await readBackendPlan(moduleName);
  if (!backend) return undefined;
  const tobe = await readTobeBackendPlan(moduleName);
  return { operations: backend.operations, notes: tobe?.notes ?? [] };
}

/** The approved operations of a screen (`web.<pageId>.*`), in the order of the file. */
export function pageOperations(inventory: ModuleInventory, pageId: string): PlanOperation[] {
  return (inventory.plan?.operations ?? []).filter(operation => operation.operationId.startsWith(`web.${pageId}.`));
}

/** The ids of the screen operations whose screen has no route in any contract. */
export function operationsWithoutRoute(inventory: ModuleInventory): string[] {
  const pages = new Set(inventory.routes.map(route => route.pageId));
  return (inventory.plan?.operations ?? [])
    .map(operation => operation.operationId)
    .filter(id => id.startsWith('web.') && !pages.has(id.split('.')[1] ?? ''));
}

/** The operations of these screens and of the events, and the notes, without those of an operation left out. */
export function planOfPages(inventory: ModuleInventory, pageIds: readonly string[]): InventoryPlan | undefined {
  if (!inventory.plan) return undefined;
  const operations = inventory.plan.operations.filter(operation => operation.operationId.startsWith('event.')
    || pageIds.some(pageId => operation.operationId.startsWith(`web.${pageId}.`)));
  const shown = new Set(operations.map(operation => planOperationItem(operation.operationId)));
  const notes = inventory.plan.notes.filter(note => !note.item?.startsWith(planOperationItem('')) || shown.has(note.item));
  return { operations, notes };
}

/** The fields a derived def of the module answers with a gap (`layer_2_application/derived/<Entity>Derived.defs.ts`). */
async function readDerivedGaps(project: number, moduleName: string): Promise<Array<{ entityId: string; field: string }>> {
  const gaps: Array<{ entityId: string; field: string }> = [];
  const folder = `${moduleName}/layer_2_application/derived`;
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted' || Number(file.level) !== 1 || file.extension !== '.defs.ts' || String(file.folder || '') !== folder) continue;
    const text = await readStorText(file, `l1/${folder}/${file.shortName}.defs.ts`);
    try {
      const def = JSON.parse(text.slice(text.indexOf('= {') + 2, text.lastIndexOf(' as const'))) as { entityId?: string; fields?: Array<{ field?: string; answer?: string }> };
      for (const item of def.fields ?? []) if (item.answer === 'gap' && item.field && def.entityId) gaps.push({ entityId: def.entityId, field: item.field });
    } catch (error) {
      // A derived def that does not read would lose its gap and the route would come out ready: the phase stops, with the name of the file.
      throw new Error(`${folder}/${file.shortName}.defs.ts could not be read: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return gaps.sort((left, right) => `${left.entityId}.${left.field}`.localeCompare(`${right.entityId}.${right.field}`, 'en'));
}

/**
 * The inventory of the L4 as it was in a revision: the copy the New Release keeps in `<module>/pipeline/releases/<revision>/l4` (root and `ontology/`),
 * read like the L4 of now, with the contracts of now. One set at a time: the copy and the L4 of now together would mix. Null when the copy is not in the stor.
 */
export async function readInventoryFromRelease(project: number, moduleName: string, revision: string): Promise<ModuleInventory | null> {
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) throw new Error(`Invalid module name: ${moduleName}`);
  if (!/^[A-Za-z0-9_-]+$/u.test(revision)) throw new Error(`Invalid revision: ${revision}`);
  const files = mls.stor.files as Record<string, StorFile | undefined>;
  const root = `${moduleName}/pipeline/releases/${revision}/l4`;
  const found: DefsFile[] = [];
  let copyFiles = 0;
  for (const file of Object.values(files)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (file.extension !== '.defs.ts' || !file.shortName) continue;
    const folder = String(file.folder || '');
    const level = Number(file.level);
    const copy = level === 4 && (folder === root || folder === `${root}/ontology`);
    const contract = level === 2 && folder === `${moduleName}/web/contracts`;
    if (!copy && !contract) continue;
    // The copy is read as the L4 of the module: `l4/<module>/<relative>`.
    const path = copy ? `l4/${moduleName}${folder.slice(root.length)}/${file.shortName}.defs.ts` : `l${level}/${folder}/${file.shortName}.defs.ts`;
    const text = await readStorText(file, path);
    if (!text) continue;
    if (copy) copyFiles += 1;
    found.push({ path, text });
  }
  if (!copyFiles) return null;
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return inventoryFromFiles(found);
}

/** The release the New Release diff starts from, as `l4diff.json` names it. Null when the diff is not in the stor or does not say. */
export async function readDiffBaseId(project: number, moduleName: string): Promise<string | null> {
  const path = `l4/${moduleName}/pool/l1/web/l4diff.json`;
  const file = (mls.stor.files as Record<string, StorFile | undefined>)[mls.stor.getKeyToFile({ project, level: 4, folder: `${moduleName}/pool/l1/web`, shortName: 'l4diff', extension: '.json' })];
  if (!file || file.status === 'deleted') return null;
  try {
    const parsed = JSON.parse(await readStorText(file, path)) as { revision?: { baseId?: unknown } };
    const baseId = parsed.revision?.baseId;
    return typeof baseId === 'string' && baseId !== '' ? baseId : null;
  } catch (error) {
    console.warn(`${path} was not read for its base release: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/** `event` and `on` of the outbound event with this id, in the `integration.defs.ts` of now or of the copy of `revision`. Null when it has no such row. */
export async function readOutboundEvent(project: number, moduleName: string, outboundId: string, revision?: string): Promise<{ event: string; on: string } | null> {
  const folder = revision ? `${moduleName}/pipeline/releases/${revision}/l4` : moduleName;
  const file = (mls.stor.files as Record<string, StorFile | undefined>)[mls.stor.getKeyToFile({ project, level: 4, folder, shortName: 'integration', extension: '.defs.ts' })];
  if (!file || file.status === 'deleted') return null;
  const path = `l4/${folder}/integration.defs.ts`;
  const outbound = asArray(asRecord(parseDefsJson(await readStorText(file, path), path))?.outbound);
  const row = outbound.map(asRecord).find(item => item?.kind === 'event' && item.id === outboundId);
  return row && typeof row.event === 'string' ? { event: row.event, on: asString(row.on) } : null;
}

/** The texts of the L4 that the inventory reads (the root and `ontology/` of the module), without the `improve.defs.ts`: the names the L4 has come from these, never from `tobe/`, `pool/`, `pipeline/` or another module. */
export async function readL4Texts(project: number, moduleName: string): Promise<string[]> {
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) throw new Error(`Invalid module name: ${moduleName}`);
  const files = mls.stor.files as Record<string, StorFile | undefined>;
  const texts: string[] = [];
  for (const file of Object.values(files)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (file.extension !== '.defs.ts' || !file.shortName || Number(file.level) !== 4) continue;
    const folder = String(file.folder || '');
    if (folder !== moduleName && folder !== `${moduleName}/ontology`) continue;
    if (folder === moduleName && file.shortName === 'improve') continue;
    const text = await readStorText(file, `l4/${folder}/${file.shortName}.defs.ts`);
    if (text) texts.push(text);
  }
  return texts;
}

/**
 * The files of the L4 that the phase 3 does not read (`module.defs.ts`, `workflows.defs.ts`, `journeys/`), by path, in the L4 of now or in the copy of a revision.
 * A change in them asks nothing again, and the report says so. Null when the copy of that revision is not in the stor.
 */
export async function readOutsideTexts(project: number, moduleName: string, revision: string | null): Promise<Map<string, string> | null> {
  if (revision !== null && !/^[A-Za-z0-9_-]+$/u.test(revision)) throw new Error(`Invalid revision: ${revision}`);
  const files = mls.stor.files as Record<string, StorFile | undefined>;
  const root = revision === null ? moduleName : `${moduleName}/pipeline/releases/${revision}/l4`;
  const out = new Map<string, string>();
  let any = false;
  for (const file of Object.values(files)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (file.extension !== '.defs.ts' || !file.shortName || Number(file.level) !== 4) continue;
    const folder = String(file.folder || '');
    if (folder !== root && folder !== `${root}/journeys` && folder !== `${root}/ontology`) continue;
    any = true;
    const outside = folder === `${root}/journeys` || (folder === root && (file.shortName === 'module' || file.shortName === 'workflows'));
    if (!outside) continue;
    const text = await readStorText(file, `l4/${folder}/${file.shortName}.defs.ts`);
    out.set(`${folder === root ? '' : `${folder.slice(root.length + 1)}/`}${file.shortName}.defs.ts`, text);
  }
  return revision !== null && !any ? null : out;
}

export function findRoute(inventory: ModuleInventory, routeId: string): InventoryRoute {
  const matches = inventory.routes.filter(item => item.routeId === routeId || item.routeId === `${inventory.moduleName}.${routeId}`);
  if (matches.length !== 1) throw new Error(`Unknown route: ${routeId}`);
  return matches[0];
}

function parseDefsJson(text: string, path: string): Record<string, unknown> | null {
  const start = text.indexOf('= ');
  if (start < 0) return null;
  const end = text.indexOf(' as const', start);
  if (end < 0) throw new Error(`Cannot parse defs: ${path}`);
  try {
    const value: unknown = JSON.parse(text.slice(start + 2, end));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch (cause) {
    throw new Error(`Cannot parse defs: ${path}`, { cause });
  }
}

function readAccess(value: unknown): { actors: InventoryActor[]; grants: InventoryGrant[] } {
  const root = asRecord(value);
  const actors = asArray(root?.actors).map(item => {
    const row = asRecord(item);
    if (!row || typeof row.actorId !== 'string') return null;
    return {
      actorId: row.actorId,
      title: asString(row.title),
      description: asString(row.description),
      personEntity: asString(row.personEntity),
    };
  }).filter((item): item is InventoryActor => !!item);
  const grants = asArray(root?.grants).map(item => {
    const row = asRecord(item);
    if (!row || typeof row.grantId !== 'string') return null;
    const scope = asRecord(row.dataScope);
    const disclosure = asRecord(row.disclosure);
    return {
      grantId: row.grantId,
      actorRef: asString(row.actorRef),
      title: asString(row.title),
      description: asString(row.description),
      entityRefs: asArray(row.entityRefs).filter((entry): entry is string => typeof entry === 'string'),
      scopeMode: asString(scope?.mode),
      scopeDescription: asString(scope?.description),
      disclosureMode: asString(disclosure?.mode),
      disclosureDescription: asString(disclosure?.description),
    };
  }).filter((item): item is InventoryGrant => !!item);
  return { actors, grants };
}

function readRuleTexts(value: unknown): Array<[string, string]> {
  const rules = asRecord(asRecord(value)?.rules);
  if (!rules) return [];
  return Object.entries(rules).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
}

function readEvents(value: unknown): Array<InventoryEvent & { entityRefs: string[] }> {
  const outbound = asArray(asRecord(value)?.outbound);
  const events: Array<InventoryEvent & { entityRefs: string[] }> = [];
  for (const item of outbound) {
    const row = asRecord(item);
    if (!row || row.kind !== 'event' || typeof row.event !== 'string') continue;
    events.push({
      eventId: row.event,
      on: asString(row.on),
      description: asString(row.description),
      entityRefs: asArray(row.entityRefs).filter((entry): entry is string => typeof entry === 'string'),
    });
  }
  return events;
}

function readEntity(value: unknown): InventoryEntity | null {
  const root = asRecord(value);
  if (!root || typeof root.entityId !== 'string') return null;
  const capabilities = asRecord(root.capabilities) ?? {};
  const fields: InventoryField[] = [];
  walkFields(asRecord(asRecord(root.record)?.fields), '', fields);
  return {
    entityId: root.entityId,
    title: asString(root.title),
    description: asString(root.description),
    kind: asString(root.kind),
    className: asString(root.class),
    roleTag: asString(root.roleTag),
    fields,
    capabilities: Object.entries(capabilities)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      .map(([name, description]) => ({ name, description })),
    ruleIds: asArray(root.rules).filter((item): item is string => typeof item === 'string'),
    events: [],
    references: readReferences(root.entityId, asRecord(root.relationships)),
  };
}

function readReferences(entityId: string, relationships: Record<string, unknown> | null): InventoryReference[] {
  const out: InventoryReference[] = [];
  for (const raw of Object.values(relationships ?? {})) {
    const row = asRecord(raw);
    if (!row || row.mode !== 'fk') continue;
    // `via` is `<Entity>.<field>` and names who holds the key; `direction` is written on either side.
    const [owner, ...path] = asString(row.via).split('.');
    const field = path.join('.');
    const to = asString(row.to);
    if (owner === entityId && field && to) out.push({ field, to, required: row.required === true });
  }
  return out;
}

function walkFields(fields: Record<string, unknown> | null, prefix: string, out: InventoryField[]): void {
  if (!fields) return;
  for (const [name, raw] of Object.entries(fields)) {
    const row = asRecord(raw);
    if (!row || typeof row.type !== 'string') continue;
    const path = prefix ? `${prefix}.${name}` : name;
    const field: InventoryField = {
      path,
      type: row.type,
      required: row.required === true,
      derived: row.derived === true,
      description: asString(row.description),
    };
    if (typeof row.min === 'number') field.min = row.min;
    if (typeof row.default === 'string' || typeof row.default === 'number' || typeof row.default === 'boolean') field.default = row.default;
    if (Array.isArray(row.values)) {
      const values = row.values.flatMap(item => {
        const entry = asRecord(item);
        return entry && typeof entry.value === 'string' && entry.value !== '' ? [entry.value] : [];
      });
      if (values.length) field.values = values;
    }
    if (row.collection === true) field.collection = true;
    out.push(field);
    walkFields(asRecord(row.fields), path, out);
  }
}

async function readStorText(file: StorFile, path: string): Promise<string> {
  const key = mls.stor.getKeyToFile({
    project: Number(file.project),
    level: Number(file.level),
    folder: String(file.folder || ''),
    shortName: String(file.shortName),
    extension: '.defs.ts',
  });
  const stored = (mls.stor.files as Record<string, StorFile | undefined>)[key] ?? file;
  if (stored.getValueInfo) {
    const local = await stored.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  const content = await stored.getContent();
  if (typeof content === 'string') return content;
  if (content == null) return '';
  throw new Error(`Stor file is not text: ${path}`);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
