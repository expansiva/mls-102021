/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.ts" enhancement="_blank"/>

import { parseDefObject, type DomainField, type DomainStorage } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import type { StageRunRequest, StageRunResult, StageWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { STAGE_PORT_SCHEMA, type StagePortFunction } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import {
  adapterFunction,
  mdmFieldMap,
  mdmTargetsOf,
  tableDef,
  withSystemColumnDefaults,
  type L1AdapterDef,
  type L1TableDef,
  type TableColumn,
} from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import type { PortFunction } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { readImproveNotes, replaceImproveNotes, type ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';

export const OUTBOUND_SCHEMA = '2026-12-17-l1-outbound-v1';

/** This agent in the L1 notebook (`l1/<module>/pipeline/improveNotes.json`). */
const NOTES_PRODUCER = 'agentDefsL1';
const NOTES_LAYER = 1;

interface StorFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

export interface PersistencePortRef {
  entity: string;
  functions: readonly string[];
}

export interface PersistenceAdapterRef {
  entity: string;
  functions: readonly string[];
}

export interface PersistenceGateInput {
  ports: readonly PersistencePortRef[];
  adapters: readonly PersistenceAdapterRef[];
  /** Entity ids that received a table. */
  tables: readonly string[];
  /** `tdm` entities must have a table. `mdm` entities must not. */
  familyByEntity: ReadonlyMap<string, 'mdm' | 'tdm'>;
}

/** Code gate. A failure throws before any file is returned. */
export function assertPersistenceGate(input: PersistenceGateInput): void {
  const portByEntity = new Map(input.ports.map(port => [port.entity, port]));
  for (const port of input.ports) {
    const adapter = input.adapters.find(item => item.entity === port.entity);
    if (!adapter) throw new Error(`persistence: port ${port.entity} has no adapter`);
    for (const name of port.functions) {
      if (!adapter.functions.includes(name)) {
        throw new Error(`persistence: port ${port.entity} function ${name} has no adapter function`);
      }
    }
    if (adapter.functions.length !== port.functions.length || adapter.functions.some((name, index) => name !== port.functions[index])) {
      throw new Error(`persistence: adapter ${port.entity} functions are not the port functions in the same order`);
    }
  }
  for (const adapter of input.adapters) {
    if (!portByEntity.has(adapter.entity)) throw new Error(`persistence: adapter ${adapter.entity} has no port`);
  }
  for (const [entity, family] of input.familyByEntity) {
    const hasTable = input.tables.includes(entity);
    if (family === 'tdm' && !hasTable) throw new Error(`persistence: tdm entity ${entity} has no table`);
    if (family === 'mdm' && hasTable) throw new Error(`persistence: mdm entity ${entity} has a table`);
  }
}

interface LoadedPort {
  entity: string;
  family: 'mdm' | 'tdm';
  functions: StagePortFunction[];
  path: string;
}

/** Stage 5 runner. Adapters and tables from the stage 2 ports. No model. */
export async function runPersistenceStage5(request: StageRunRequest): Promise<StageRunResult> {
  const project = request.project;
  const moduleName = request.moduleName;
  const ports = await readPorts(project, moduleName);
  const entities = await readEntities(project, moduleName);
  const ontology = await readOntology(project, moduleName);
  const integration = await readIntegration(project, moduleName);
  const built = buildPersistence(project, moduleName, ports, entities, ontology, integration);
  const found = await newRequiredColumns(project, moduleName, built);
  await refuseExtraAdapters(project, moduleName, built);
  const notes = found.map(gap => requiredColumnNote(gap.entity, gap.column));
  // Written before the files are: when the notebook fails, the columns are still new on the next run.
  notes.push(...await updateColumnNotes(project, moduleName, found, built));
  return { files: built, ...(notes.length > 0 ? { notes } : {}) };
}

export interface RequiredColumn {
  name: string;
  required: boolean;
  default?: string | number | boolean | null;
}

/**
 * A column that is new on a table that already exists, required, and without a default.
 * `previous` null means the table file was not there. A default, including `null`, is not a gap.
 */
export function newRequiredColumnGaps(previous: readonly RequiredColumn[] | null, next: readonly RequiredColumn[]): string[] {
  if (!previous) return [];
  const had = new Set(previous.map(column => column.name));
  const gaps: string[] = [];
  for (const column of next) {
    if (had.has(column.name) || !needsValue(column)) continue;
    gaps.push(column.name);
  }
  return gaps;
}

export function requiredColumnNote(entity: string, column: string): string {
  return `Table ${entity}: new required column ${column} has no default; the publish stops until the L4 gives a default or the module is reset.`;
}

export function requiredColumnSubject(entity: string, column: string): string {
  const head = (part: string) => part ? `${part[0].toUpperCase()}${part.slice(1)}` : part;
  return `newRequiredColumn${head(entity)}${head(column)}`;
}

interface ColumnGap {
  entity: string;
  column: string;
  path: string;
}

function requiredColumnDraft(entity: string, column: string): ImproveNoteDraft {
  return {
    subject: requiredColumnSubject(entity, column),
    l4Names: [entity],
    l4Says: 'The field is required and has no default.',
    decided: requiredColumnNote(entity, column),
    ifWrong: 'The publish stops when the table already has rows.',
    l4ShouldSay: `A default for ${entity}.${column}, or that it is not required.`,
    importance: 'should',
  };
}

function columnWhere(entity: string, column: string): string {
  return `table:${entity}.${column}`;
}

/** A row that is already there has no value for this column. A default, including `null`, gives one. */
function needsValue(column: RequiredColumn): boolean {
  return column.required && column.default === undefined;
}

/** The `where` of every column of the built tables that is required and has no default. */
function openColumnWheres(files: readonly StageWrittenFile[]): Set<string> {
  const open = new Set<string>();
  for (const file of files) {
    if (!file.path.endsWith('Table.defs.ts')) continue;
    const table = columnsOfTable(file.content, file.path);
    for (const column of table.columns.filter(needsValue)) open.add(columnWhere(table.entity, column.name));
  }
  return open;
}

/**
 * One `where` per column, so a note of one column does not remove the note of another.
 * Adds the notes of the new columns and removes the ones whose column the built tables no longer leave open.
 * With nothing to add or remove the notebook is not written. One line per note the notebook refused.
 * Takes the module writer lock: never call it inside one.
 */
async function updateColumnNotes(
  project: number,
  moduleName: string,
  added: readonly ColumnGap[],
  built: readonly StageWrittenFile[],
): Promise<string[]> {
  const open = openColumnWheres(built);
  try {
    const stored = await readImproveNotes(project, moduleName, NOTES_LAYER);
    const settled = new Set((stored?.notes ?? [])
      .filter(note => note.producer === NOTES_PRODUCER && note.where.startsWith('table:') && !open.has(note.where))
      .map(note => note.where));
    if (added.length === 0 && settled.size === 0) return [];
    const result = await replaceImproveNotes(project, moduleName, NOTES_LAYER, {
      producer: NOTES_PRODUCER,
      units: [
        ...[...settled].map(where => ({ where, notes: [] })),
        ...added.map(({ entity, column }) => ({ where: columnWhere(entity, column), origin: 'code' as const, notes: [requiredColumnDraft(entity, column)] })),
      ],
    });
    return result.refused.map(item => `notebook refused a note of ${item.where}: ${item.note.subject} (${item.reason})`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`the notebook was not updated for the required columns of ${moduleName}: ${message}`, { cause: error });
  }
}

async function newRequiredColumns(project: number, moduleName: string, files: readonly StageWrittenFile[]): Promise<ColumnGap[]> {
  const gaps: ColumnGap[] = [];
  for (const file of files) {
    if (!file.path.endsWith('Table.defs.ts')) continue;
    const previousText = await readRel(project, moduleName, file.path);
    const next = columnsOfTable(file.content, file.path);
    const previous = previousText === undefined ? null : columnsOfTable(previousText, file.path).columns;
    for (const column of newRequiredColumnGaps(previous, next.columns)) {
      gaps.push({ entity: next.entity, column, path: file.path });
    }
  }
  return gaps;
}

function columnsOfTable(text: string, where: string): { entity: string; columns: RequiredColumn[] } {
  const value = asRecord(parseDefObject(text, where), where);
  const data = asRecord(value.data, `${where} data`);
  const entity = typeof data.entityId === 'string' && data.entityId
    ? data.entityId
    : typeof value.artifactId === 'string' ? value.artifactId.replace(/Table$/u, '') : '';
  const columns: RequiredColumn[] = [];
  if (Array.isArray(data.columns)) {
    for (const item of data.columns) {
      const row = asRecord(item, `${where} column`);
      if (typeof row.name !== 'string' || !row.name) continue;
      const column: RequiredColumn = { name: row.name, required: row.required === true };
      if ('default' in row) column.default = row.default as RequiredColumn['default'];
      columns.push(column);
    }
  }
  return { entity, columns };
}

function buildPersistence(
  project: number,
  moduleName: string,
  ports: readonly LoadedPort[],
  entities: ReadonlyMap<string, { storage: DomainStorage; fields: DomainField[] }>,
  ontology: readonly { entityId: string; path: string; value: Record<string, unknown> }[],
  integration: { path: string; events: OutboundEvent[] } | null,
): StageWrittenFile[] {
  if (ports.length === 0) throw new Error('persistence: no stage 2 port');
  const byId = new Map(ontology.map(item => [item.entityId, item]));
  const l4Entities = ontology.map(item => item.value);
  const adapters: L1AdapterDef[] = [];
  const tables: L1TableDef[] = [];
  const familyByEntity = new Map<string, 'mdm' | 'tdm'>();
  for (const port of ports) {
    const stage = entities.get(port.entity);
    if (!stage) throw new Error(`persistence: ${port.entity} has no stage 1 entity def`);
    const expected = stage.storage === 'mdm' ? 'mdm' : 'tdm';
    if (port.family !== expected) {
      throw new Error(`persistence: ${port.entity} family is ${port.family}, stage 1 storage says ${expected}`);
    }
    const l4 = byId.get(port.entity);
    if (!l4) throw new Error(`persistence: ${port.entity} has no L4 ontology`);
    familyByEntity.set(port.entity, expected);
    const source = l4.path;
    const table = expected === 'tdm' ? tableFromModel(moduleName, port.entity, source, l4.value, stage.fields, project) : null;
    if (table) tables.push(table);
    adapters.push(adapterFromPort(moduleName, port, l4.value, l4Entities, table, project, source));
  }
  assertPersistenceGate({
    ports: ports.map(port => ({ entity: port.entity, functions: port.functions.map(fn => fn.name) })),
    adapters: adapters.map(def => ({ entity: def.data.entityId, functions: def.data.functions.map(fn => fn.function) })),
    tables: tables.map(def => def.data.entityId),
    familyByEntity,
  });
  const persistence = folderFor('persistence').folder;
  const files: StageWrittenFile[] = [];
  for (const table of tables) {
    files.push(render(project, moduleName, `${persistence}/${table.artifactId}.defs.ts`, table));
  }
  for (const adapter of adapters) {
    files.push(render(project, moduleName, `${persistence}/${adapter.artifactId}.defs.ts`, adapter));
  }
  if (integration && integration.events.length > 0) {
    files.push(render(project, moduleName, `${folderFor('integration').folder}/outbound.defs.ts`, outboundDef(moduleName, integration)));
  }
  files.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return files;
}

/** Columns from the whole L4 record. A system key named on the lean model is added when the L4 leaf is absent. */
function tableFromModel(
  moduleName: string,
  entityId: string,
  source: string,
  entity: Record<string, unknown>,
  fields: readonly DomainField[],
  project: number,
): L1TableDef {
  const table = tableDef(moduleName, entityId, source, entity, project);
  const names = new Set(table.data.columns.map(column => column.name));
  const added: TableColumn[] = [];
  for (const field of fields) {
    if (!('writtenBy' in field) || field.writtenBy !== 'system' || field.path.includes('.')) continue;
    if (names.has(field.path)) continue;
    added.push({ name: field.path, type: field.path === 'version' ? 'integer' : 'uuid', required: true });
  }
  if (added.length > 0) {
    table.data.columns = withSystemColumnDefaults([...table.data.columns, ...added]);
    if (table.data.columns.some(column => column.name === 'id')) table.data.primaryKey = ['id'];
  }
  return table;
}

function adapterFromPort(
  moduleName: string,
  port: LoadedPort,
  entity: Record<string, unknown>,
  entities: readonly Record<string, unknown>[],
  table: L1TableDef | null,
  project: number,
  source: string,
): L1AdapterDef {
  const entityId = port.entity;
  const family = port.family;
  const functions = port.functions.map(fn => {
    const asPort: PortFunction = {
      capability: fn.capability,
      function: fn.name,
      description: '',
      params: fn.params,
      returns: fn.returns,
      ...(fn.writeFields ? { writes: [...fn.writeFields] } : {}),
    };
    return adapterFunction(asPort, family, entity, moduleName).item;
  });
  const portPath = `_${project}_/l1/${moduleName}/${port.path}`;
  const tableArtifact = `${entityId}Table`;
  const dependencies = table
    ? [portPath, `_${project}_/l1/${moduleName}/${folderFor('persistence').folder}/${tableArtifact}.defs.ts`].sort()
    : [portPath];
  const data: L1AdapterDef['data'] = {
    generatedBy: 'agentDefsL1',
    entityId,
    family,
    source,
    binding: table ? { kind: 'table', artifactId: tableArtifact } : { kind: 'mdm' },
    functions,
  };
  if (family === 'mdm') {
    const roleTag = typeof entity.roleTag === 'string' ? entity.roleTag.trim() : '';
    const subtype = typeof entity.subtype === 'string' ? entity.subtype.trim() : '';
    if (!roleTag || !subtype) throw new Error(`persistence: mdm adapter ${entityId} has no roleTag or subtype`);
    data.roleTag = roleTag;
    data.subtype = subtype;
    const mapped = mdmFieldMap(moduleName, entity);
    data.fieldMap = mapped.fieldMap;
    if (mapped.missingFromRuntime.length > 0) data.missingFromRuntime = mapped.missingFromRuntime;
  } else {
    const targets = mdmTargetsOf(moduleName, entity, entities);
    if (targets.length > 0) data.mdmTargets = targets;
  }
  return {
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'l1Adapter',
    artifactId: `${entityId}Adapter`,
    moduleName,
    status: 'pending',
    dependencies,
    data,
  };
}

interface OutboundEvent {
  id: string;
  on: string;
  entity: string;
}

function outboundDef(moduleName: string, integration: { path: string; events: OutboundEvent[] }): Record<string, unknown> {
  return {
    schemaVersion: OUTBOUND_SCHEMA,
    artifactType: 'l1Outbound',
    artifactId: 'outbound',
    moduleName,
    status: 'pending',
    dependencies: [integration.path],
    data: { events: integration.events.map(event => ({ id: event.id, on: event.on, entity: event.entity })) },
  };
}

function render(project: number, moduleName: string, relative: string, def: unknown): StageWrittenFile {
  return {
    path: relative,
    content: [
      `/// <mls fileReference="_${project}_/l1/${moduleName}/${relative}" enhancement="_blank"/>`,
      '',
      `export const definition = ${JSON.stringify(def, null, 2)} as const;`,
      '',
      'export default definition;',
      '',
    ].join('\n'),
  };
}

/** An adapter file already on disk whose entity is not a port of this run. Checked before any write. */
async function refuseExtraAdapters(project: number, moduleName: string, files: readonly StageWrittenFile[]): Promise<void> {
  const folder = `${moduleName}/${folderFor('persistence').folder}`;
  const written = new Set(files.filter(file => file.path.endsWith('Adapter.defs.ts')).map(file => file.path.slice(file.path.lastIndexOf('/') + 1, -'.defs.ts'.length)));
  for (const file of levelFiles(project, 1, moduleName)) {
    if (String(file.folder ?? '') !== folder || file.extension !== '.defs.ts') continue;
    const shortName = String(file.shortName ?? '');
    if (!shortName.endsWith('Adapter') || written.has(shortName)) continue;
    throw new Error(`persistence: adapter ${shortName.slice(0, -'Adapter'.length)} has no port`);
  }
}

async function readPorts(project: number, moduleName: string): Promise<LoadedPort[]> {
  const folder = `${moduleName}/${folderFor('port').folder}`;
  const found: LoadedPort[] = [];
  for (const file of levelFiles(project, 1, moduleName)) {
    if (String(file.folder ?? '') !== folder || file.extension !== '.defs.ts' || file.shortName === 'Ports') continue;
    const text = await readText(file);
    const value = asRecord(parseDefObject(text, `${folder}/${file.shortName}.defs.ts`), file.shortName ?? 'port');
    if (value.artifactType !== 'l1Port') continue;
    if (value.schemaVersion !== STAGE_PORT_SCHEMA) {
      throw new Error(`persistence: ${file.shortName} schema is ${String(value.schemaVersion)}`);
    }
    const data = asRecord(value.data, `${file.shortName} data`);
    const entity = typeof data.entity === 'string' ? data.entity : '';
    const family = data.family === 'mdm' || data.family === 'tdm' ? data.family : '';
    if (!entity || !family || !Array.isArray(data.functions)) throw new Error(`persistence: ${file.shortName} is not a stage 2 port`);
    found.push({
      entity,
      family,
      functions: data.functions as StagePortFunction[],
      path: `${folderFor('port').folder}/${file.shortName}.defs.ts`,
    });
  }
  found.sort((a, b) => a.entity.localeCompare(b.entity, 'en'));
  return found;
}

async function readEntities(project: number, moduleName: string): Promise<Map<string, { storage: DomainStorage; fields: DomainField[] }>> {
  const folder = `${moduleName}/${folderFor('entity').folder}`;
  const found = new Map<string, { storage: DomainStorage; fields: DomainField[] }>();
  for (const file of levelFiles(project, 1, moduleName)) {
    if (String(file.folder ?? '') !== folder || file.extension !== '.defs.ts') continue;
    const text = await readText(file);
    const value = asRecord(parseDefObject(text, `${folder}/${file.shortName}.defs.ts`), file.shortName ?? 'entity');
    if (value.artifactType !== 'l1DomainEntity') continue;
    const data = asRecord(value.data, `${file.shortName} data`);
    const storage = data.storage === 'mdm' || data.storage === 'table' ? data.storage : '';
    const entityId = typeof value.artifactId === 'string' ? value.artifactId : '';
    if (!entityId || !storage || !Array.isArray(data.fields)) throw new Error(`persistence: ${entityId || file.shortName} has no storage`);
    found.set(entityId, { storage, fields: data.fields as DomainField[] });
  }
  return found;
}

async function readOntology(project: number, moduleName: string): Promise<Array<{ entityId: string; path: string; value: Record<string, unknown> }>> {
  const found: Array<{ entityId: string; path: string; value: Record<string, unknown> }> = [];
  for (const file of levelFiles(project, 4, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.startsWith('ontology/') || !rel.endsWith('.defs.ts') || rel.endsWith('index.defs.ts')) continue;
    const path = `_${project}_/l4/${moduleName}/${rel}`;
    const value = asRecord(parseDefObject(await readText(file), path), path);
    if (typeof value.entityId !== 'string') continue;
    found.push({ entityId: value.entityId, path, value });
  }
  return found;
}

async function readIntegration(project: number, moduleName: string): Promise<{ path: string; events: OutboundEvent[] } | null> {
  for (const file of levelFiles(project, 4, moduleName)) {
    if (String(file.folder ?? '') !== moduleName || file.shortName !== 'integration' || file.extension !== '.defs.ts') continue;
    const path = `_${project}_/l4/${moduleName}/integration.defs.ts`;
    const value = asRecord(parseDefObject(await readText(file), path), path);
    const outbound = Array.isArray(value.outbound) ? value.outbound : [];
    const events: OutboundEvent[] = [];
    for (const item of outbound) {
      const row = asRecord(item, 'integration outbound');
      if (row.kind !== 'event') continue;
      const id = typeof row.id === 'string' && row.id ? row.id : typeof row.event === 'string' ? row.event : '';
      const on = typeof row.on === 'string' ? row.on : '';
      const refs = Array.isArray(row.entityRefs) ? row.entityRefs : [];
      const entity = typeof refs[0] === 'string' ? refs[0] : '';
      if (!id || !on || !entity) throw new Error('persistence: an outbound event needs id, on and entityRefs[0]');
      events.push({ id, on, entity });
    }
    return { path, events };
  }
  return null;
}

function levelFiles(project: number, level: number, moduleName: string): StorFile[] {
  const found: StorFile[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || Number(file.level) !== level || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    if (folder !== moduleName && !folder.startsWith(`${moduleName}/`)) continue;
    found.push(file);
  }
  return found;
}

function relative(moduleName: string, file: StorFile): string {
  const folder = String(file.folder ?? '');
  const rest = folder === moduleName ? '' : folder.slice(moduleName.length + 1);
  const name = `${file.shortName ?? ''}${file.extension ?? ''}`;
  return rest ? `${rest}/${name}` : name;
}

async function readRel(project: number, moduleName: string, rel: string): Promise<string | undefined> {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? moduleName : `${moduleName}/${rel.slice(0, slash)}`;
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  const info = { project, level: 1, folder: dir, shortName: base.slice(0, dot), extension: base.slice(dot) };
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!existing || existing.status === 'deleted') return undefined;
  return readText(existing);
}

async function readText(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`persistence: ${where} is not an object`);
  return value as Record<string, unknown>;
}
