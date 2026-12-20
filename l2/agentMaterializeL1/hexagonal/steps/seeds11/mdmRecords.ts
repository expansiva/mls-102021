/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.ts" enhancement="_blank"/>

// d1_495 s5c. MDM rows a required foreign key of a module table points at. Written by code, before the table fan-out. Person stays out.

import { adapterDefRefs, parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { storedPathOf, type StoredFieldMapEntry, type StoredLeafKind } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmStoredPath.js';
import { readOptional } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { ACTOR_SEED_AT, buildMdmSeedRows, columnsOfRepository, l4ActorsOf, mdmColumnDefaults, mdmStatusDefault, stableActorMdmId, stableUuid, type MdmSeedGap } from '/_102021_/l2/agentMaterializeL1/helpers/mdmSeedRows.js';

export const MDM_SEED_COUNT = 3;

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The MDM table and ontology of the platform, as text. The Studio reads them from the stor; a test hands in its own. */
export interface MdmSources {
  table: string;
  ontology: string;
}

async function readPlatformSources(): Promise<MdmSources> {
  const table = await readOptional({ project: 102034, level: 1, folder: 'mdm', shortName: 'persistence', extension: '.ts' });
  if (!table) throw new Error('_102034_/l1/mdm/persistence.ts was not read');
  const ontology = await readOptional({ project: 102034, level: 1, folder: 'mdm/defs', shortName: 'ontology', extension: '.ts' });
  if (!ontology) throw new Error('_102034_/l1/mdm/defs/ontology.ts was not read');
  return { table, ontology };
}

let sourceReader: () => Promise<MdmSources> = readPlatformSources;

export function useMdmSources(reader: (() => Promise<MdmSources>) | null): void {
  sourceReader = reader ?? readPlatformSources;
}

/** The MDM table and ontology the seed is reading now. A test replaces them with `useMdmSources`. */
export function mdmSources(): Promise<MdmSources> {
  return sourceReader();
}

export interface MdmSeedPlan {
  /** `foreignKeys[].to` values these rows cover. Person is never here. */
  targets: string[];
  /** Index rows, keyed by the entity the module table points at. */
  rowsByTarget: ReadonlyMap<string, Record<string, unknown>[]>;
  datasets: Array<{ tableName: string; rows: Record<string, unknown>[] }>;
  /** Rows left out because a NOT NULL column had no value and no default. */
  gaps: MdmSeedGapReport[];
  /** One line per gap. Empty when every record was emitted. */
  report: string;
}

export interface MdmSeedGapReport extends MdmSeedGap {
  /** `l4` when the column is a required field of the module ontology that stayed empty. Otherwise the column belongs to the platform. */
  origin: 'l4' | 'platform';
}

interface SeedFieldMapEntry extends StoredFieldMapEntry {
  required: boolean;
  /** Runtime kind from the adapter def. Empty when the entry names none. */
  type: string;
}

interface MdmAdapter {
  entityId: string;
  roleTag: string;
  subtype: string;
  /** Absent when the adapter def has no field map. The seed then keeps the L4 tree. */
  fieldMap: SeedFieldMapEntry[] | null;
}

function fieldMapOf(data: Record<string, unknown>): SeedFieldMapEntry[] | null {
  if (!Array.isArray(data.fieldMap)) return null;
  const entries = data.fieldMap.map(record).flatMap(row => {
    const from = text(row.from);
    const to = text(row.to);
    return from && to ? [{ from, to, required: row.required === true, type: text(row.type) }] : [];
  });
  return entries.length > 0 ? entries : null;
}

function isPerson(adapter: MdmAdapter): boolean {
  return adapter.subtype === 'Person' || adapter.entityId === 'Person';
}

/** A field that points at another entity stays empty. A required leaf is filled from its type or its first enum value. */
function entityKey(name: string, field: Record<string, unknown>): boolean {
  const type = text(field.type);
  if (type === 'ref' || type === 'entity' || type === 'record') return true;
  if (typeof field.ref === 'string' || typeof field.entity === 'string' || typeof field.target === 'string') return true;
  return type === 'uuid' && name.endsWith('Id') && name !== 'id';
}

function firstEnum(field: Record<string, unknown>): string | null {
  const values = Array.isArray(field.values) ? field.values : Array.isArray(field.enum) ? field.enum : [];
  const first = values[0];
  if (typeof first === 'string') return first;
  if (first && typeof first === 'object' && !Array.isArray(first) && typeof (first as Record<string, unknown>).value === 'string') {
    return (first as Record<string, unknown>).value as string;
  }
  return null;
}

function sample(field: Record<string, unknown>): unknown {
  const listed = firstEnum(field);
  const type = text(field.type);
  if (listed && (type === 'enum' || listed)) return listed;
  if (type === 'integer' || type === 'int' || type === 'number' || type === 'decimal') return 1;
  if (type === 'boolean' || type === 'bool') return true;
  if (type === 'date' || type === 'datetime' || type === 'timestamp') return ACTOR_SEED_AT;
  if (type === 'uuid') return '00000000-0000-5000-8000-000000000001';
  return 'sample';
}

/** Id of the actor whose `personEntity` this `record` field points at. Empty when `to` names none. */
function actorLink(field: Record<string, unknown>, personIds: ReadonlyMap<string, string>): string {
  if (text(field.type) !== 'record' || personIds.size === 0) return '';
  const named = Array.isArray(field.to) ? field.to : typeof field.to === 'string' ? [field.to] : [];
  for (const item of named) {
    if (typeof item === 'string' && personIds.has(item)) return personIds.get(item) ?? '';
  }
  return '';
}

/** Required leaves under `record.fields.details`. An optional leaf is left out. An object is kept when it holds a required leaf or an actor link. */
export function detailsFromL4(source: string, personIds: ReadonlyMap<string, string> = new Map()): Record<string, unknown> {
  let parsed: Record<string, unknown> = {};
  try { parsed = record(parseDefsText(source)); } catch { parsed = {}; }
  const details = record(record(record(parsed.record).fields).details);
  return fillObject(details, personIds) ?? {};
}

function fillObject(node: Record<string, unknown>, personIds: ReadonlyMap<string, string>): Record<string, unknown> | undefined {
  const fields = record(node.fields);
  const out: Record<string, unknown> = {};
  for (const [name, meta] of Object.entries(fields)) {
    const field = record(meta);
    const linked = actorLink(field, personIds);
    if (linked) {
      out[name] = linked;
      continue;
    }
    if (entityKey(name, field)) continue;
    // A collection is one value at its own path: one item when it has required leaves, otherwise an empty list.
    if (field.collection === true) {
      const child = Object.keys(record(field.fields)).length > 0 ? fillObject(field, personIds) : undefined;
      out[name] = child && Object.keys(child).length > 0 ? [child] : [];
      continue;
    }
    if (text(field.type) === 'object' || Object.keys(record(field.fields)).length > 0) {
      const child = fillObject(field, personIds);
      if (child && Object.keys(child).length > 0) out[name] = child;
      continue;
    }
    if (field.required !== true) continue;
    out[name] = sample(field);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function leafKindOf(name: string): StoredLeafKind {
  if (name === 'subtype' || name === 'status') return name;
  return 'field';
}

function writeStored(root: Record<string, unknown>, path: readonly string[], value: unknown): void {
  let current = root;
  for (const part of path.slice(0, -1)) {
    const next = current[part];
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      const created: Record<string, unknown> = {};
      current[part] = created;
      current = created;
    } else {
      current = next as Record<string, unknown>;
    }
  }
  const leaf = path[path.length - 1];
  if (leaf) current[leaf] = value;
}

function storedPathPresent(root: Record<string, unknown>, path: readonly string[]): boolean {
  let current: unknown = root;
  for (const part of path) {
    if (!current || typeof current !== 'object' || Array.isArray(current) || !(part in (current as Record<string, unknown>))) return false;
    current = (current as Record<string, unknown>)[part];
  }
  return path.length > 0;
}

/** A sample for a required map entry the L4 tree did not fill. An unknown kind is left absent. */
function sampleForStoredType(type: string): unknown | undefined {
  if (type === 'string') return 'sample';
  if (type === 'number' || type === 'integer') return 1;
  if (type === 'boolean') return true;
  if (type === 'list') return [];
  if (type === 'object') return {};
  return undefined;
}

function pathLeaf(path: string): string {
  const parts = path.split('.');
  return parts[parts.length - 1] ?? path;
}

/** A scalar id. A list or an object is a link that can stay empty. */
function isScalarLink(entry: StoredFieldMapEntry & { type?: string }): boolean {
  if (entry.type === 'list' || entry.type === 'object') return false;
  const named = (leaf: string) => leaf.endsWith('Id') && leaf !== 'id';
  return named(pathLeaf(entry.to)) || named(pathLeaf(entry.from));
}

/** Required scalar links the document still does not hold. The seed names them and does not invent an id. */
export function missingRequiredLinks(
  details: Record<string, unknown>,
  fieldMap: readonly (StoredFieldMapEntry & { required?: boolean; type?: string })[] | null,
): string[] {
  if (!fieldMap) return [];
  const missing: string[] = [];
  for (const entry of fieldMap) {
    if (entry.required !== true || !isScalarLink(entry)) continue;
    const path = entry.to.split('.').filter(part => part.length > 0);
    if (path.length === 0 || storedPathPresent(details, path)) continue;
    missing.push(path.join('.'));
  }
  return missing;
}

/**
 * The L4 tree placed where the adapter stores each leaf.
 * A required map entry whose path is still absent gets a sample of its type.
 * No field map: the tree stays as `detailsFromL4` built it.
 */
export function storedDetailsFromL4(
  source: string,
  personIds: ReadonlyMap<string, string> = new Map(),
  fieldMap: readonly (StoredFieldMapEntry & { required?: boolean; type?: string })[] | null = null,
): Record<string, unknown> {
  const nested = detailsFromL4(source, personIds);
  if (!fieldMap || fieldMap.length === 0) return nested;
  const out: Record<string, unknown> = {};
  for (const [group, value] of Object.entries(nested)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      writeStored(out, storedPathOf(fieldMap, group, leafKindOf(group)), value);
      continue;
    }
    for (const [leaf, leafValue] of Object.entries(value)) {
      writeStored(out, storedPathOf(fieldMap, `${group}.${leaf}`, leafKindOf(leaf)), leafValue);
    }
  }
  for (const entry of fieldMap) {
    if (entry.required !== true) continue;
    const path = entry.to.split('.').filter(part => part.length > 0);
    if (path.length === 0 || storedPathPresent(out, path) || isScalarLink(entry)) continue;
    const value = sampleForStoredType(entry.type ?? '');
    if (value === undefined) continue;
    writeStored(out, path, value);
  }
  return out;
}

/** `personEntity` of each actor that has one, mapped to `stableActorMdmId`. An actor without `personEntity` is absent. */
export async function personIdsOf(io: EndpointsIo, moduleName: string): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const actor of l4ActorsOf(await io.read(`l4/${moduleName}/access.defs.ts`))) {
    if (!actor.personEntity) continue;
    ids.set(actor.personEntity, await stableActorMdmId(moduleName, actor.actorId));
  }
  return ids;
}

async function adaptersOf(io: EndpointsIo, moduleName: string): Promise<MdmAdapter[]> {
  const refs = await adapterDefRefs(io, moduleName);
  const adapters: MdmAdapter[] = [];
  for (const ref of refs) {
    const data = record(record(parseDefsText((await io.read(ref)) ?? '')).data);
    if (data.family !== 'mdm') continue;
    const entityId = text(data.entityId);
    if (!entityId) continue;
    adapters.push({ entityId, roleTag: text(data.roleTag), subtype: text(data.subtype), fieldMap: fieldMapOf(data) });
  }
  return adapters;
}

/** Entities of the MDM that a required foreign key of a module table points at, except Person. */
export async function planMdmSeed(io: EndpointsIo, moduleName: string): Promise<MdmSeedPlan> {
  const tableRefs = (await io.list(`${moduleName}/layer_1_external/persistence`)).filter(ref => ref.endsWith('Table.defs.ts'));
  const needed = new Set<string>();
  for (const ref of tableRefs) {
    const data = record(record(parseDefsText((await io.read(ref)) ?? '')).data);
    const columns = Array.isArray(data.columns) ? data.columns : [];
    const required = new Set(columns.map(record).filter(column => column.required === true).map(column => text(column.name)));
    const keys = Array.isArray(data.foreignKeys) ? data.foreignKeys : [];
    for (const key of keys) {
      const row = record(key);
      const column = text(row.column);
      const to = text(row.to);
      if (column && to && required.has(column)) needed.add(to);
    }
  }
  const adapters = (await adaptersOf(io, moduleName)).filter(adapter => needed.has(adapter.entityId) && !isPerson(adapter));
  if (adapters.length === 0) return { targets: [], rowsByTarget: new Map(), datasets: [], gaps: [], report: '' };
  const sources = await sourceReader();
  const personIds = await personIdsOf(io, moduleName);
  const defaults = mdmColumnDefaults(sources.ontology);
  const indexColumns = columnsOfRepository(sources.table, 'mdmEntityIndex');
  const documentColumns = columnsOfRepository(sources.table, 'mdmDocumentCache');
  const records = [];
  const linkGapRows: MdmSeedGapReport[] = [];
  const l4Required = new Map<string, Set<string>>();
  const rowsByTarget = new Map<string, Record<string, unknown>[]>();
  const status = mdmStatusDefault(sources.ontology);
  for (const adapter of adapters) {
    const l4 = (await io.read(`l4/${moduleName}/ontology/${adapter.entityId}.defs.ts`)) ?? '';
    const details = l4 ? storedDetailsFromL4(l4, personIds, adapter.fieldMap) : {};
    const linkGaps = missingRequiredLinks(details, adapter.fieldMap);
    const required = requiredLeafNames(l4);
    const tags = [adapter.roleTag, moduleName].filter(tag => tag.length > 0);
    for (let index = 1; index <= MDM_SEED_COUNT; index += 1) {
      const name = `${adapter.entityId} ${index}`;
      const mdmId = await stableUuid(`${moduleName}:${adapter.entityId}:${index}`);
      l4Required.set(mdmId, required);
      if (linkGaps.length > 0) {
        for (const column of linkGaps) linkGapRows.push({ table: 'mdmDocumentCache', column, mdmId, origin: 'l4' });
        continue;
      }
      records.push({
        mdmId,
        subtype: adapter.subtype,
        name,
        tags,
        details,
        extra: {
          searchVector: `${name} ${moduleName}`.toLowerCase(),
          createdAt: ACTOR_SEED_AT,
          updatedAt: ACTOR_SEED_AT,
          version: 1,
          ...(status != null ? { status } : {}),
        },
      });
    }
  }
  const built = records.length
    ? buildMdmSeedRows(indexColumns, documentColumns, records, defaults)
    : { datasets: [], gaps: [] };
  const gaps: MdmSeedGapReport[] = [
    ...built.gaps.map(gap => ({
      ...gap,
      origin: l4Required.get(gap.mdmId)?.has(gap.column) ? 'l4' as const : 'platform' as const,
    })),
    ...linkGapRows,
  ];
  const indexRows = built.datasets.find(item => item.seedFor === 'mdmEntityIndex')?.rows ?? [];
  for (const adapter of adapters) {
    const prefix = `${adapter.entityId} `;
    rowsByTarget.set(adapter.entityId, indexRows.filter(row => typeof row.name === 'string' && row.name.startsWith(prefix)));
  }
  return {
    targets: adapters.map(adapter => adapter.entityId),
    rowsByTarget,
    datasets: built.datasets.map(item => ({ tableName: item.seedFor, rows: item.rows })),
    gaps,
    report: mdmSeedGapReport(gaps),
  };
}

/** One line per gap: the table, the column and the mdmId. */
export function mdmSeedGapReport(gaps: readonly MdmSeedGapReport[]): string {
  return gaps.map(gap => `${gap.table} ${gap.column} ${gap.mdmId}: NOT NULL column has no value and no default; the row was not seeded.`).join('\n');
}

/** Required leaf names of an l4 ontology. A gap on one of these names is a gap of the l4, not of the platform. */
function requiredLeafNames(source: string): Set<string> {
  const names = new Set<string>();
  let parsed: Record<string, unknown> = {};
  try { parsed = record(parseDefsText(source)); } catch { return names; }
  const walk = (node: Record<string, unknown>) => {
    const fields = record(node.fields);
    for (const [name, meta] of Object.entries(fields)) {
      const field = record(meta);
      if (field.required === true && Object.keys(record(field.fields)).length === 0 && field.collection !== true) names.add(name);
      if (Object.keys(record(field.fields)).length > 0) walk(field);
    }
  };
  walk(record(record(parsed.record).fields));
  const details = record(record(record(parsed.record).fields).details);
  if (Object.keys(details).length > 0) walk(details);
  return names;
}
