/// <mls fileReference="_102021_/l2/agentDefsL1/steps/ports/buildPort.ts" enhancement="_blank"/>

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { mdmPortMap } from '/_102021_/l2/helpers/l1Defs/mdmPortMap.js';
import { catalogHow, platformProxyCalls, tableCapabilitySignatures, type PortCall } from '/_102021_/l2/helpers/l1Defs/portSignatures.js';

export const PORT_REASONS = [
  'schemaConstraint',
  'runtimeService',
  'integrationPort',
  'platformNotReady',
  'notInCatalog',
] as const;

export type PortReason = typeof PORT_REASONS[number];

export interface PortPlatform {
  catalog: 'tdm' | 'ddm' | 'mdm';
  promise: string;
  /** Phrase between the first and the second ` · ` of `promise`. */
  how: string;
  calls: PortCall[];
}

export interface PortFunction {
  capability: string;
  function: string;
  description: string;
  platform: PortPlatform;
  params: string[];
  returns: string;
  /** Fields this `edit_*` may change. Absent on every other function. */
  writes?: string[];
}

export interface PortField {
  name: string;
  type: string;
  required: boolean;
  enum?: string[];
}

/** A fill the L4 does not state. The fase1 report lists these; the signature stays the generic one. */
export interface GenericSignature {
  entityId: string;
  capability: string;
  missing: string;
}

export interface PortGap {
  capability: string;
  reason: PortReason;
}

/** Same list as `ENVELOPE_KEYS` in `l2/helpers/l1Defs/definition.ts`. That list is not exported. */
export const L1_PORT_ENVELOPE_KEYS = ['schemaVersion', 'artifactType', 'artifactId', 'moduleName', 'status', 'dependencies', 'data'] as const;

/** ddm ids that declare the table. They are not port functions. `read.window` stays a function. */
const DDM_TABLE_DECLARATION = new Set([
  'aggregate.byWindow',
  'store.timeSeries',
  'refresh',
  'rebuild',
  'resample',
  'retain',
  'backfill',
]);

export interface L1PortData {
  generatedBy: 'agentDefsL1';
  entityId: string;
  family: 'tdm' | 'ddm' | 'mdm';
  entityType: string;
  /** Qualified L4 file this port was read from. The materializer does not open it. */
  source: string;
  record: { fields: PortField[] };
  functions: PortFunction[];
  notImplemented: PortGap[];
}

export interface BuiltPort {
  port: L1PortDef;
  genericSignatures: GenericSignature[];
}

export interface L1PortDef {
  schemaVersion: typeof M1_DEFINITION_SCHEMA;
  artifactType: 'l1Port';
  artifactId: string;
  moduleName: string;
  status: 'pending';
  dependencies: string[];
  data: L1PortData;
}

export interface PortBuildOptions {
  /** Studio project number. Qualifies `data.source` together with `sourceFile`. */
  project?: number;
  /** Path after `_NNNNN_/`, such as `l4/<module>/ontology/<Entity>.defs.ts`. */
  sourceFile?: string;
}

export interface CatalogHit {
  source: string;
  platform: string;
  promise: string;
}

const MARK = '"generatedBy": "agentDefsL1"';

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function platformOf(sentence: string): string {
  const found = sentence.match(/platform:\s*(ready|partial|missing)/);
  return found ? found[1] : '';
}

function indexOf(raw: unknown): Map<string, CatalogHit> {
  const body = record(raw);
  const capabilities = body ? record(body.capabilities) : null;
  const out = new Map<string, CatalogHit>();
  if (!capabilities) return out;
  for (const [id, value] of Object.entries(capabilities)) {
    const item = record(value);
    if (item) {
      out.set(id, {
        source: typeof item.source === 'string' ? item.source : '',
        platform: typeof item.platform === 'string' ? item.platform : '',
        promise: typeof item.sentence === 'string' ? item.sentence : '',
      });
    } else if (typeof value === 'string') {
      out.set(id, { source: '', platform: platformOf(value), promise: value });
    }
  }
  return out;
}

const CATALOGS = {
  tdm: indexOf(tdm),
  ddm: indexOf(ddm),
  mdm: indexOf(mdm),
};

export function tableCapabilityIds(): string[] {
  const ids = new Set<string>();
  for (const catalog of [CATALOGS.tdm, CATALOGS.ddm]) {
    for (const [id, hit] of catalog) if (hit.source === 'table') ids.add(id);
  }
  return [...ids].sort();
}

/** `locate.byName` → `locate_byName`. Two capabilities of one entity must not share it. */
export function functionName(id: string): string {
  return id.replace(/\./g, '_');
}

export function refuseSharedFunctionName(entityId: string, capabilities: readonly string[]): void {
  refusePortFunctionNames(entityId, capabilities.map(id => ({ capability: id, function: functionName(id) })));
}

/** Fails when two functions share a name, or a name is not the capability with `.` replaced by `_`. */
export function refusePortFunctionNames(entityId: string, functions: ReadonlyArray<{ capability: string; function: string }>): void {
  const names = new Map<string, string>();
  for (const item of functions) {
    const expected = functionName(item.capability);
    if (item.function !== expected) {
      throw new Error(`agentDefsL1 refuses ${entityId}: ${item.function} is not ${item.capability} with '.' replaced by '_'`);
    }
    const previous = names.get(item.function);
    if (previous) throw new Error(`agentDefsL1 refuses ${entityId}: ${item.function} names both ${previous} and ${item.capability}`);
    names.set(item.function, item.capability);
  }
}

function familyOf(entity: Record<string, unknown>): 'mdm' | 'ddm' | 'tdm' {
  const source = typeof entity.source === 'string' ? entity.source : '';
  const storage = record(entity.storage);
  const kind = typeof storage?.kind === 'string' ? storage.kind : '';
  if (source.includes('mdm.defs') || entity.kind === 'role') return 'mdm';
  if (source.includes('ddm.defs') || entity.class === 'derived' || kind === 'timeSeries') return 'ddm';
  return 'tdm';
}

function lookup(id: string, family: 'mdm' | 'ddm' | 'tdm'): { hit: CatalogHit; catalog: 'mdm' | 'ddm' | 'tdm' } | null {
  const order = [family, 'tdm', 'ddm', 'mdm'].filter((name, index, all) => all.indexOf(name) === index) as Array<'mdm' | 'ddm' | 'tdm'>;
  for (const name of order) {
    const hit = CATALOGS[name].get(id);
    if (!hit) continue;
    // The mdm catalog words each capability as a sentence with no `source`; the same id in another catalog says who serves it.
    if (hit.source) return { hit, catalog: name };
    const served = order.map(other => ({ other, hit: CATALOGS[other].get(id) })).find(item => item.hit && item.hit.source);
    return served?.hit ? { hit: { ...hit, source: served.hit.source }, catalog: name } : { hit, catalog: name };
  }
  return null;
}

function externalIds(integration: Record<string, unknown> | null): string[] {
  const systems = Array.isArray(integration?.externalSystems) ? integration.externalSystems : [];
  const ids: string[] = [];
  for (const system of systems) {
    const item = record(system);
    const id = item && typeof item.id === 'string' ? item.id.trim() : '';
    if (id) ids.push(id);
  }
  return ids;
}

function reasonFor(id: string, hit: CatalogHit | null, externals: readonly string[]): PortReason | null {
  if (externals.some(systemId => id === systemId || id.startsWith(`${systemId}.`))) return 'integrationPort';
  if (!hit) return 'notInCatalog';
  // A ddm table declaration is an index or a policy on the table def, including when the catalog says `missing`.
  if (DDM_TABLE_DECLARATION.has(id)) return 'schemaConstraint';
  // Only `missing` is not ready. `partial` is a proxy, same as `ready`.
  if (hit.platform === 'missing') return 'platformNotReady';
  if (id === 'uniqueKey') return 'schemaConstraint';
  if (id === 'transaction') return 'runtimeService';
  return null;
}

/** The clause before the first ` · `. That is where the catalog says what an edit changes. */
function catalogLead(promise: string): string {
  return promise.split(' · ')[0] ?? '';
}

/**
 * `edit.platformFields` names the fields in the lead ("the name, document, addresses, consent").
 * The catch-all "the other fields the platform owns" is not a field, so it is left out.
 * `edit.moduleNamespace` is only `details[<moduleId>]`, plus each field the L4 lists under that namespace.
 */
function editWrites(id: string, moduleName: string, entity: Record<string, unknown>, promise: string): string[] | null {
  if (id !== 'edit.platformFields' && id !== 'edit.moduleNamespace') return null;
  const lead = catalogLead(promise);
  if (id === 'edit.platformFields') {
    const match = lead.match(/^Changes the (.+)$/u);
    const listed = match ? match[1].split(/\s+and the other fields\b/u)[0] : '';
    const fields = listed.split(',').map(item => item.trim()).filter(Boolean);
    if (!match || fields.length === 0) throw new Error(`agentDefsL1 cannot separate edit.platformFields writes from: ${lead}`);
    return fields;
  }
  if (!/^Changes only details\[moduleId\]/u.test(lead)) {
    throw new Error(`agentDefsL1 cannot separate edit.moduleNamespace writes from: ${lead}`);
  }
  const writes = [`details[${moduleName}]`];
  const details = record(record(record(entity.record)?.fields)?.details);
  const branch = record(record(details?.fields)?.[moduleName]);
  const fields = record(branch?.fields);
  if (fields) {
    for (const name of Object.keys(fields)) writes.push(`details.${moduleName}.${name}`);
  }
  return writes;
}

function entityTypeOf(entity: Record<string, unknown>): string {
  if (typeof entity.subtype === 'string' && entity.subtype) return entity.subtype;
  if (typeof entity.class === 'string' && entity.class) return entity.class;
  return '';
}

function callsFor(id: string, catalog: 'mdm' | 'ddm' | 'tdm'): PortCall[] {
  if (catalog === 'mdm') {
    const mapped = mdmPortMap[id];
    if (mapped) return mapped.map(item => ({ ...item }));
  }
  const table = tableCapabilitySignatures[id];
  if (table && table.calls.length > 0) return table.calls.map(item => ({ ...item }));
  const proxy = platformProxyCalls[id];
  return proxy ? proxy.map(item => ({ ...item })) : [];
}

function indexedColumns(entity: Record<string, unknown>): string[] {
  const out: string[] = [];
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    if (row.indexed === true) out.push(path);
  });
  return out;
}

function foreignKeyFields(entity: Record<string, unknown>, entityId: string): string[] {
  const relationships = record(entity.relationships);
  const names: string[] = [];
  for (const raw of Object.values(relationships ?? {})) {
    const row = record(raw);
    if (!row || typeof row.via !== 'string' || !row.via) continue;
    const owns = row.via.startsWith(`${entityId}.`) || row.direction === 'to';
    if (!owns) continue;
    const field = row.via.includes('.') ? row.via.slice(row.via.lastIndexOf('.') + 1) : row.via;
    if (field) names.push(field);
  }
  return [...new Set(names)];
}

function searchFields(entity: Record<string, unknown>): string[] | null {
  const storage = record(entity.storage);
  const listed = storage?.searchFields ?? entity.searchFields;
  if (!Array.isArray(listed)) return null;
  const names = listed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  return names.length > 0 ? names : null;
}

function enumValues(row: Record<string, unknown>): string[] {
  if (!Array.isArray(row.values)) return [];
  const values: string[] = [];
  for (const item of row.values) {
    if (typeof item === 'string' && item) values.push(item);
    else {
      const entry = record(item);
      if (entry && typeof entry.value === 'string' && entry.value) values.push(entry.value);
    }
  }
  return values;
}

function stateField(entity: Record<string, unknown>): { name: string; values: string[] } | null {
  const enums: Array<{ name: string; values: string[] }> = [];
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    if (row.type !== 'enum') return;
    const values = enumValues(row);
    if (values.length > 0) enums.push({ name: path, values });
  });
  const named = enums.filter(item => item.name === 'status' || item.name.endsWith('.status'));
  const chosen = named.length === 1 ? named[0] : enums.length === 1 ? enums[0] : null;
  if (!chosen) return null;
  const extra = transitionValues(entity);
  const values = [...new Set([...chosen.values, ...extra])];
  return { name: chosen.name, values };
}

function transitionValues(entity: Record<string, unknown>): string[] {
  if (!Array.isArray(entity.transitions)) return [];
  const values: string[] = [];
  for (const item of entity.transitions) {
    const row = record(item);
    if (!row) continue;
    for (const key of ['from', 'to', 'value']) {
      if (typeof row[key] === 'string' && row[key]) values.push(row[key] as string);
    }
  }
  return values;
}

function walkFields(fields: Record<string, unknown> | null, prefix: string, visit: (path: string, row: Record<string, unknown>) => void): void {
  if (!fields) return;
  for (const [name, raw] of Object.entries(fields)) {
    const row = record(raw);
    if (!row || typeof row.type !== 'string') continue;
    const path = prefix ? `${prefix}.${name}` : name;
    visit(path, row);
    walkFields(record(row.fields), path, visit);
  }
}

function recordShape(entity: Record<string, unknown>): { fields: PortField[] } {
  const fields: PortField[] = [];
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    const field: PortField = { name: path, type: row.type as string, required: row.required === true };
    const values = enumValues(row);
    if (values.length > 0) field.enum = values;
    fields.push(field);
  });
  return { fields };
}

const FILLED = new Set(['listByForeignKey', 'locate.byColumn', 'locate.byText', 'transition']);

function signatureOf(id: string, entity: Record<string, unknown>, entityId: string): { params: string[]; returns: string; missing: string | null } {
  const base = tableCapabilitySignatures[id];
  const params = base ? [...base.params] : [];
  const returns = base ? base.returns : '';
  if (!FILLED.has(id)) return { params, returns, missing: base ? null : 'signature' };
  if (id === 'listByForeignKey') {
    const keys = foreignKeyFields(entity, entityId);
    if (!keys.length) return { params, returns, missing: 'foreignKey' };
    return { params: [`field:${keys.join(',')}`, ...params.slice(1)], returns, missing: null };
  }
  if (id === 'locate.byColumn') {
    const columns = indexedColumns(entity);
    if (!columns.length) return { params, returns, missing: 'indexedColumns' };
    return { params: [`where:${columns.join(',')}`, ...params.slice(1)], returns, missing: null };
  }
  if (id === 'locate.byText') {
    const fields = searchFields(entity);
    if (!fields) return { params, returns, missing: 'searchFields' };
    return { params: [`ilike:${fields.join(',')}`, ...params.slice(1)], returns, missing: null };
  }
  const state = stateField(entity);
  if (!state) return { params, returns, missing: 'stateField' };
  return { params: [params[0] ?? 'id', `${state.name}:${state.values.join('|')}`], returns, missing: null };
}

export function buildPort(
  moduleName: string,
  entity: Record<string, unknown>,
  integration: Record<string, unknown> | null = null,
  options: PortBuildOptions = {},
): L1PortDef {
  return assemblePort(moduleName, entity, integration, options).port;
}

export function assemblePort(
  moduleName: string,
  entity: Record<string, unknown>,
  integration: Record<string, unknown> | null = null,
  options: PortBuildOptions = {},
): BuiltPort {
  const entityId = typeof entity.entityId === 'string' ? entity.entityId : '';
  const declared = record(entity.capabilities);
  const ids = declared ? Object.keys(declared) : [];
  refuseSharedFunctionName(entityId || moduleName, ids);
  const externals = externalIds(integration);
  const family = familyOf(entity);
  const functions: PortFunction[] = [];
  const notImplemented: PortGap[] = [];
  const genericSignatures: GenericSignature[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const found = lookup(id, family);
    const reason = reasonFor(id, found?.hit ?? null, externals);
    if (reason) {
      notImplemented.push({ capability: id, reason });
      continue;
    }
    const catalog = found?.catalog ?? family;
    const signature = signatureOf(id, entity, entityId);
    if (signature.missing) genericSignatures.push({ entityId, capability: id, missing: signature.missing });
    const description = declared && typeof declared[id] === 'string' ? declared[id] as string : '';
    const promise = found?.hit.promise ?? '';
    const fn: PortFunction = {
      capability: id,
      function: functionName(id),
      description,
      platform: {
        catalog,
        promise,
        how: catalogHow(promise),
        calls: callsFor(id, catalog),
      },
      params: signature.params,
      returns: signature.returns,
    };
    const writes = editWrites(id, moduleName, entity, promise);
    if (writes) fn.writes = writes;
    functions.push(fn);
  }
  refusePortFunctionNames(entityId || moduleName, functions);
  const source = options.project !== undefined && options.sourceFile
    ? `_${options.project}_/${options.sourceFile}`
    : '';
  return {
    genericSignatures,
    port: {
      schemaVersion: M1_DEFINITION_SCHEMA,
      artifactType: 'l1Port',
      artifactId: `${entityId}Port`,
      moduleName,
      status: 'pending',
      dependencies: [],
      data: {
        generatedBy: 'agentDefsL1',
        entityId,
        family,
        entityType: entityTypeOf(entity),
        source,
        record: recordShape(entity),
        functions,
        notImplemented,
      },
    },
  };
}

export function portRelativePath(moduleName: string, entityId: string): string {
  return path.join('l1', moduleName, 'layer_2_application', 'ports', `${entityId}Port.defs.ts`);
}

export function renderPort(port: L1PortDef, project: number): string {
  return [
    `/// <mls fileReference="_${project}_/l1/${port.moduleName}/layer_2_application/ports/${port.data.entityId}Port.defs.ts" enhancement="_blank"/>`,
    '',
    `export const definition = ${JSON.stringify(port, null, 2)} as const;`,
    '',
    'export default definition;',
    '',
  ].join('\n');
}

/** Writes the port. Refuses when the file exists and was not produced by this agent. */
export function writePort(root: string, port: L1PortDef, project: number): string {
  const relative = portRelativePath(port.moduleName, port.data.entityId);
  const target = path.join(root, relative);
  let existing: string | null = null;
  try {
    existing = readFileSync(target, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  if (existing !== null && !existing.includes(MARK)) {
    throw new Error(`agentDefsL1 refuses to overwrite ${relative}`);
  }
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, renderPort(port, project));
  return relative;
}
