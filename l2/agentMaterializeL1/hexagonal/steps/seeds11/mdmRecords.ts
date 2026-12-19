/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.ts" enhancement="_blank"/>

// d1_495 s5c. MDM rows a required foreign key of a module table points at. Written by code, before the table fan-out. Person stays out.

import { adapterDefRefs, parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { readOptional } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { ACTOR_SEED_AT, buildMdmSeedRows, columnsOfRepository, l4ActorsOf, mdmColumnDefaults, stableActorMdmId, stableUuid } from '/_102021_/l2/agentMaterializeL1/helpers/mdmSeedRows.js';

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
}

interface MdmAdapter {
  entityId: string;
  roleTag: string;
  subtype: string;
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
    adapters.push({ entityId, roleTag: text(data.roleTag), subtype: text(data.subtype) });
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
  if (adapters.length === 0) return { targets: [], rowsByTarget: new Map(), datasets: [] };
  const sources = await sourceReader();
  const personIds = await personIdsOf(io, moduleName);
  const defaults = mdmColumnDefaults(sources.ontology);
  const indexColumns = columnsOfRepository(sources.table, 'mdmEntityIndex');
  const documentColumns = columnsOfRepository(sources.table, 'mdmDocumentCache');
  const records = [];
  const rowsByTarget = new Map<string, Record<string, unknown>[]>();
  for (const adapter of adapters) {
    const l4 = (await io.read(`l4/${moduleName}/ontology/${adapter.entityId}.defs.ts`)) ?? '';
    const details = l4 ? detailsFromL4(l4, personIds) : {};
    const tags = [adapter.roleTag, moduleName].filter(tag => tag.length > 0);
    for (let index = 1; index <= MDM_SEED_COUNT; index += 1) {
      const name = `${adapter.entityId} ${index}`;
      records.push({
        mdmId: await stableUuid(`${moduleName}:${adapter.entityId}:${index}`),
        subtype: adapter.subtype,
        name,
        tags,
        details,
        extra: {
          searchVector: `${name} ${moduleName}`.toLowerCase(),
          createdAt: ACTOR_SEED_AT,
          updatedAt: ACTOR_SEED_AT,
          version: 1,
        },
      });
    }
  }
  const built = records.length ? buildMdmSeedRows(indexColumns, documentColumns, records, defaults) : [];
  const indexRows = built.find(item => item.seedFor === 'mdmEntityIndex')?.rows ?? [];
  for (const adapter of adapters) {
    const prefix = `${adapter.entityId} `;
    rowsByTarget.set(adapter.entityId, indexRows.filter(row => typeof row.name === 'string' && row.name.startsWith(prefix)));
  }
  return {
    targets: adapters.map(adapter => adapter.entityId),
    rowsByTarget,
    datasets: built.map(item => ({ tableName: item.seedFor, rows: item.rows })),
  };
}
