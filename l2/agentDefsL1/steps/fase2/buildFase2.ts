/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase2/buildFase2.ts" enhancement="_blank"/>

import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import {
  assemblePort,
  catalogSentence,
  type PortBuildOptions,
  type PortFunction,
  type PortParam,
} from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';

export interface TableColumn {
  name: string;
  type: string;
  required: boolean;
  maxLength?: number;
  default?: string | number | boolean | null;
  enum?: string[];
}

export interface TableForeignKey {
  column: string;
  to: string;
  indexed: boolean;
}

export interface TableUniqueKey {
  columns: string[];
  where?: string;
}

export interface L1TableData {
  generatedBy: 'agentDefsL1';
  entityId: string;
  source: string;
  tableName: string;
  columns: TableColumn[];
  primaryKey: string[];
  foreignKeys: TableForeignKey[];
  indexes: string[];
  uniqueKeys: TableUniqueKey[];
  state?: { column: string; values: string[] };
  missingFromL4?: string[];
}

export interface L1TableDef {
  schemaVersion: typeof M1_DEFINITION_SCHEMA;
  artifactType: 'l1Table';
  artifactId: string;
  moduleName: string;
  status: 'pending';
  dependencies: string[];
  data: L1TableData;
}

export interface AdapterFunction {
  capability: string;
  function: string;
  params: PortParam[];
  returns: string;
  writes?: string[];
  /** What the port function says the L4 / the catalog do not carry. The adapter does not invent it (d1_473 s4). */
  missingFromL4?: string[];
  missingFromCatalog?: string[];
  catalog: string;
}

export interface L1AdapterData {
  generatedBy: 'agentDefsL1';
  entityId: string;
  family: 'tdm' | 'ddm' | 'mdm';
  source: string;
  binding: { kind: 'table'; artifactId: string } | { kind: 'mdm' };
  functions: AdapterFunction[];
  /** Canonical role tag of an mdm entity (`<module>.<Entity>`). Absent on a tdm adapter. */
  roleTag?: string;
  /** L4 subtype of an mdm entity, such as `AssetVehicle`. Absent on a tdm adapter. */
  subtype?: string;
  missingFromL4?: string[];
}

export interface L1AdapterDef {
  schemaVersion: typeof M1_DEFINITION_SCHEMA;
  artifactType: 'l1Adapter';
  artifactId: string;
  moduleName: string;
  status: 'pending';
  dependencies: string[];
  data: L1AdapterData;
}

export interface Fase2Built {
  table: L1TableDef | null;
  adapter: L1AdapterDef;
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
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

function literalDefault(value: unknown): string | number | boolean | null | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  return undefined;
}

function columnsOf(fields: Record<string, unknown> | null): { columns: TableColumn[]; gaps: string[] } {
  const columns: TableColumn[] = [];
  const gaps: string[] = [];
  if (!fields) return { columns, gaps };
  for (const [name, raw] of Object.entries(fields)) {
    const row = record(raw);
    if (!row || typeof row.type !== 'string') continue;
    const column: TableColumn = { name, type: row.type, required: row.required === true };
    if (typeof row.maxLength === 'number') column.maxLength = row.maxLength;
    if ('default' in row) {
      const copied = literalDefault(row.default);
      if (copied === undefined) gaps.push(`default:${name}`);
      else column.default = copied;
    }
    const values = enumValues(row);
    if (values.length > 0) column.enum = values;
    columns.push(column);
  }
  return { columns, gaps };
}

function foreignKeysOf(entityId: string, entity: Record<string, unknown>, columns: readonly TableColumn[]): { keys: TableForeignKey[]; gaps: string[] } {
  const relationships = record(entity.relationships);
  const keys: TableForeignKey[] = [];
  const gaps: string[] = [];
  const byName = new Map(columns.map(column => [column.name, column]));
  for (const raw of Object.values(relationships ?? {})) {
    const row = record(raw);
    if (!row || row.mode !== 'fk' || typeof row.via !== 'string' || typeof row.to !== 'string') continue;
    const owns = row.via.startsWith(`${entityId}.`) || row.direction === 'to';
    if (!owns) continue;
    const column = row.via.includes('.') ? row.via.slice(row.via.lastIndexOf('.') + 1) : row.via;
    const field = byName.get(column);
    if (!field) {
      gaps.push(`foreignKey:${column}`);
      continue;
    }
    const isIndexed = indexed(entity, column);
    if (!isIndexed) gaps.push(`foreignKeyIndexed:${column}`);
    keys.push({ column, to: row.to, indexed: isIndexed });
  }
  return { keys, gaps };
}

function indexed(entity: Record<string, unknown>, name: string): boolean {
  const fields = record(record(entity.record)?.fields);
  const row = fields ? record(fields[name]) : null;
  return row?.indexed === true;
}

function indexesOf(entity: Record<string, unknown>, columns: readonly TableColumn[], primaryKey: readonly string[]): string[] {
  return columns
    .filter(column => indexed(entity, column.name))
    .map(column => column.name)
    .filter(name => !(primaryKey.length === 1 && primaryKey[0] === name));
}

function uniqueKeysOf(entity: Record<string, unknown>): { keys: TableUniqueKey[]; gap: boolean } {
  if (!('uniqueKeys' in entity)) {
    const capabilities = record(entity.capabilities);
    return { keys: [], gap: Boolean(capabilities && 'uniqueKey' in capabilities) };
  }
  if (!Array.isArray(entity.uniqueKeys)) return { keys: [], gap: true };
  const keys: TableUniqueKey[] = [];
  for (const item of entity.uniqueKeys) {
    if (typeof item === 'string' && item) {
      keys.push({ columns: [item] });
      continue;
    }
    if (Array.isArray(item) && item.every(part => typeof part === 'string' && part)) {
      keys.push({ columns: item });
      continue;
    }
    const row = record(item);
    const columns = Array.isArray(row?.columns) ? row.columns.filter((part): part is string => typeof part === 'string' && part.length > 0) : [];
    if (!row || columns.length === 0) return { keys: [], gap: true };
    const key: TableUniqueKey = { columns };
    if (typeof row.where === 'string' && row.where) key.where = row.where;
    keys.push(key);
  }
  return { keys, gap: false };
}

function stateOf(entity: Record<string, unknown>, columns: readonly TableColumn[]): { state?: { column: string; values: string[] }; gap: boolean } {
  const capabilities = record(entity.capabilities);
  const declared = Boolean(capabilities && 'transition' in capabilities) || Array.isArray(entity.transitions) || record(entity.transition) !== null;
  if (!declared) return { gap: false };
  const enums = columns.filter(column => column.enum && column.enum.length > 0);
  const status = enums.find(column => column.name === 'status') ?? (enums.length === 1 ? enums[0] : undefined);
  if (!status?.enum) return { gap: true };
  return { state: { column: status.name, values: status.enum }, gap: false };
}

function adapterFunction(
  fn: PortFunction,
  family: 'tdm' | 'ddm' | 'mdm',
  entity: Record<string, unknown>,
  moduleName: string,
): { item: AdapterFunction; gap: string | null } {
  const catalog = catalogSentence(fn.capability, family);
  const item: AdapterFunction = {
    capability: fn.capability,
    function: fn.function,
    params: fn.params,
    returns: fn.returns,
    catalog,
  };
  // The port `writes` stay as they are (`edit.*`). The adapter adds the rest from the record and the params.
  const writes = fn.writes ?? adapterWrites(fn, family, entity, moduleName);
  if (writes) item.writes = writes;
  if (fn.missingFromL4?.length) item.missingFromL4 = [...fn.missingFromL4];
  if (family === 'mdm' && fn.capability === 'register.createOrAttach' && !declaresLookupKey(entity)) {
    item.missingFromL4 = [...(item.missingFromL4 ?? []), 'lookupKey'];
  }
  if (fn.missingFromCatalog?.length) item.missingFromCatalog = [...fn.missingFromCatalog];
  return { item, gap: catalog ? null : `catalog:${fn.function}` };
}

/** A document or a unique field the register could search before creating. The port is not changed. */
function declaresLookupKey(entity: Record<string, unknown>): boolean {
  if (Array.isArray(entity.uniqueKeys) && entity.uniqueKeys.length > 0) return true;
  let found = false;
  const walk = (fields: Record<string, unknown> | null) => {
    if (!fields || found) return;
    for (const raw of Object.values(fields)) {
      const row = record(raw);
      if (!row || typeof row.type !== 'string') continue;
      if (row.unique === true) found = true;
      walk(record(row.fields));
    }
  };
  walk(record(record(entity.record)?.fields));
  return found;
}

/**
 * Fields an adapter function may set, when the port did not already name them.
 * `delete` stays without a list: the capability is enough. Reads stay without one.
 */
function adapterWrites(
  fn: PortFunction,
  family: 'tdm' | 'ddm' | 'mdm',
  entity: Record<string, unknown>,
  moduleName: string,
): string[] | undefined {
  if (family === 'tdm' && (fn.capability === 'create' || fn.capability === 'update')) return recordLeaves(entity);
  if (fn.capability === 'register.createOrAttach') return [...paramFieldPaths(fn.params), roleTagWrite(entity, moduleName)];
  if (fn.capability === 'inactivate') return ['status'];
  return undefined;
}

/** Non-derived leaves. An object with no children is one field. A derived field is left out. */
function recordLeaves(entity: Record<string, unknown>): string[] {
  const out: string[] = [];
  const walk = (fields: Record<string, unknown> | null, prefix: string) => {
    if (!fields) return;
    for (const [name, raw] of Object.entries(fields)) {
      const row = record(raw);
      if (!row || typeof row.type !== 'string' || row.derived === true) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      const children = record(row.fields);
      if (!children || Object.keys(children).length === 0) out.push(path);
      else walk(children, path);
    }
  };
  walk(record(record(entity.record)?.fields), '');
  return out;
}

/** Paths named by the function parameters (`identification.name`, `assetVehicle.plate`). */
function paramFieldPaths(params: readonly PortParam[]): string[] {
  return params.flatMap(param => typePaths(param.type, param.name));
}

function typePaths(type: string, prefix: string): string[] {
  const text = type.trim();
  if (!text.startsWith('{')) return [prefix];
  const close = text.lastIndexOf('}');
  const inner = (close > 0 ? text.slice(1, close) : '').trim();
  if (!inner) return [prefix];
  const paths: string[] = [];
  for (const part of splitTop(inner, ';')) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    const name = part.slice(0, colon).trim().replace(/\?$/u, '').replace(/^['"]|['"]$/gu, '');
    if (!name) continue;
    paths.push(...typePaths(part.slice(colon + 1).trim(), `${prefix}.${name}`));
  }
  return paths;
}

function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    else if (char === sep && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map(part => part.trim()).filter(part => part.length > 0);
}

function roleTagWrite(entity: Record<string, unknown>, moduleName: string): string {
  const tag = typeof entity.roleTag === 'string' ? entity.roleTag.trim() : '';
  if (!tag) {
    const entityId = typeof entity.entityId === 'string' ? entity.entityId : moduleName;
    throw new Error(`agentDefsL1: register.createOrAttach has no roleTag on ${entityId}`);
  }
  return `roleTag:${tag}`;
}

function qualified(project: number | undefined, sourceFile: string | undefined): string {
  return project !== undefined && sourceFile ? `_${project}_/${sourceFile}` : '';
}

/** One table for a tdm entity, and one adapter for every entity. The port is the one `assemblePort` already built. */
export function buildFase2(
  moduleName: string,
  entity: Record<string, unknown>,
  integration: Record<string, unknown> | null,
  options: PortBuildOptions,
  project: number,
): Fase2Built {
  const built = assemblePort(moduleName, entity, integration, options);
  const port = built.port;
  const entityId = port.data.entityId;
  if (!entityId) throw new Error('Fase 2 account does not close: entity without a port');
  const source = port.data.source;
  const family = port.data.family;
  const tableArtifact = `${entityId}Table`;
  const adapterArtifact = `${entityId}Adapter`;
  const table = family === 'tdm' ? tableDef(moduleName, entityId, source, entity, project) : null;
  if (family === 'ddm') throw new Error(`Fase 2 account does not close: ${entityId} is ddm`);
  const gaps: string[] = [];
  const functions = port.data.functions.map(fn => {
    const mapped = adapterFunction(fn, family, entity, moduleName);
    if (mapped.gap) gaps.push(mapped.gap);
    return mapped.item;
  });
  const portPath = `_${project}_/l1/${moduleName}/layer_2_application/ports/${entityId}Port.defs.ts`;
  const tablePath = `_${project}_/l1/${moduleName}/layer_1_external/persistence/${tableArtifact}.defs.ts`;
  const dependencies = table ? [tablePath, portPath].sort() : [portPath];
  const data: L1AdapterData = {
    generatedBy: 'agentDefsL1',
    entityId,
    family,
    source,
    binding: table ? { kind: 'table', artifactId: tableArtifact } : { kind: 'mdm' },
    functions,
  };
  if (gaps.length > 0) data.missingFromL4 = gaps;
  if (family === 'mdm') {
    const roleTag = typeof entity.roleTag === 'string' ? entity.roleTag.trim() : '';
    const subtype = typeof entity.subtype === 'string' ? entity.subtype.trim() : '';
    if (!roleTag || !subtype) {
      throw new Error(`agentDefsL1: mdm adapter ${entityId} has no roleTag or subtype`);
    }
    data.roleTag = roleTag;
    data.subtype = subtype;
  }
  return {
    table,
    adapter: {
      schemaVersion: M1_DEFINITION_SCHEMA,
      artifactType: 'l1Adapter',
      artifactId: adapterArtifact,
      moduleName,
      status: 'pending',
      dependencies,
      data,
    },
  };
}

function tableDef(moduleName: string, entityId: string, source: string, entity: Record<string, unknown>, project: number): L1TableDef {
  const storage = record(entity.storage);
  const gaps: string[] = [];
  const tableName = typeof storage?.table === 'string' ? storage.table : '';
  if (!tableName) gaps.push('tableName');
  const fields = record(record(entity.record)?.fields);
  const columns = columnsOf(fields);
  gaps.push(...columns.gaps);
  const primaryKey = columns.columns.some(column => column.name === 'id') ? ['id'] : [];
  if (primaryKey.length === 0) gaps.push('primaryKey');
  const foreign = foreignKeysOf(entityId, entity, columns.columns);
  gaps.push(...foreign.gaps);
  const unique = uniqueKeysOf(entity);
  if (unique.gap) gaps.push('uniqueKeys');
  const state = stateOf(entity, columns.columns);
  if (state.gap) gaps.push('state');
  const data: L1TableData = {
    generatedBy: 'agentDefsL1',
    entityId,
    source,
    tableName,
    columns: columns.columns,
    primaryKey,
    foreignKeys: foreign.keys,
    indexes: indexesOf(entity, columns.columns, primaryKey),
    uniqueKeys: unique.keys,
  };
  if (state.state) data.state = state.state;
  if (gaps.length > 0) data.missingFromL4 = gaps;
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Table',
    artifactId: `${entityId}Table`,
    moduleName,
    status: 'pending',
    dependencies: [],
    data,
  };
}

export function renderFase2(def: L1TableDef | L1AdapterDef, project: number): string {
  const folder = def.artifactType === 'l1Table'
    ? `${def.moduleName}/layer_1_external/persistence`
    : `${def.moduleName}/layer_1_external/adapters`;
  return [
    `/// <mls fileReference="_${project}_/l1/${folder}/${def.artifactId}.defs.ts" enhancement="_blank"/>`,
    '',
    `export const definition = ${JSON.stringify(def, null, 2)} as const;`,
    '',
    'export default definition;',
    '',
  ].join('\n');
}

