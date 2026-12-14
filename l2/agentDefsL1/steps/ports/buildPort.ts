/// <mls fileReference="_102021_/l2/agentDefsL1/steps/ports/buildPort.ts" enhancement="_blank"/>

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { mdmPortMethod } from '/_102021_/l2/helpers/l1Defs/mdmPortMap.js';

export const PORT_REASONS = [
  'platformService',
  'schemaConstraint',
  'runtimeService',
  'integrationPort',
  'platformNotReady',
  'notInCatalog',
] as const;

export type PortReason = typeof PORT_REASONS[number];

export interface PortFunction {
  capability: string;
  method: string;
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
  functions: PortFunction[];
  notImplemented: PortGap[];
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
  /** Studio project number. Qualifies `fileReference` and dependency paths. */
  project?: number;
  /** Qualified def paths that already exist. The port does not read the disk. */
  existing?: readonly string[];
}

export interface CatalogHit {
  source: string;
  platform: string;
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
      });
    } else if (typeof value === 'string') {
      out.set(id, { source: '', platform: platformOf(value) });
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

export function capabilityMethod(id: string): string {
  const parts = id.split(/[^A-Za-z0-9]+/).filter(Boolean);
  return parts.map((part, index) => (index === 0 ? part.charAt(0).toLowerCase() + part.slice(1) : part.charAt(0).toUpperCase() + part.slice(1))).join('');
}

function familyOf(entity: Record<string, unknown>): 'mdm' | 'ddm' | 'tdm' {
  const source = typeof entity.source === 'string' ? entity.source : '';
  const storage = record(entity.storage);
  const kind = typeof storage?.kind === 'string' ? storage.kind : '';
  if (source.includes('mdm.defs') || entity.kind === 'role') return 'mdm';
  if (source.includes('ddm.defs') || entity.class === 'derived' || kind === 'timeSeries') return 'ddm';
  return 'tdm';
}

function lookup(id: string, family: 'mdm' | 'ddm' | 'tdm'): CatalogHit | null {
  const order = [family, 'tdm', 'ddm', 'mdm'].filter((name, index, all) => all.indexOf(name) === index) as Array<'mdm' | 'ddm' | 'tdm'>;
  for (const name of order) {
    const hit = CATALOGS[name].get(id);
    if (!hit) continue;
    // The mdm catalog words each capability as a sentence with no `source`; the same id in another catalog says who serves it.
    if (hit.source) return hit;
    const served = order.map(other => CATALOGS[other].get(id)).find(other => other && other.source);
    return served ? { ...hit, source: served.source } : hit;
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
  // Only `missing` is not ready. `partial` and an empty platform follow `source`.
  if (hit.platform === 'missing') return 'platformNotReady';
  if (hit.source === 'platform') return 'platformService';
  if (id === 'uniqueKey') return 'schemaConstraint';
  if (id === 'transaction') return 'runtimeService';
  return null;
}

function entityTypeOf(entity: Record<string, unknown>): string {
  if (typeof entity.subtype === 'string' && entity.subtype) return entity.subtype;
  if (typeof entity.class === 'string' && entity.class) return entity.class;
  return '';
}

function defFile(entityId: string): string {
  return `${entityId.charAt(0).toLowerCase()}${entityId.slice(1)}.defs.ts`;
}

export function portDependencyPaths(project: number, moduleName: string, entityId: string): { table: string; entity: string } {
  const file = defFile(entityId);
  const root = `_${project}_/l1/${moduleName}`;
  return {
    table: `${root}/layer_1_external/adapters/persistence/${file}`,
    entity: `${root}/layer_3_domain/entities/${file}`,
  };
}

function methodFor(id: string, family: 'mdm' | 'ddm' | 'tdm'): string {
  if (family === 'mdm') {
    const mapped = mdmPortMethod(id);
    if (mapped) return mapped;
  }
  return capabilityMethod(id);
}

export function buildPort(
  moduleName: string,
  entity: Record<string, unknown>,
  integration: Record<string, unknown> | null = null,
  options: PortBuildOptions = {},
): L1PortDef {
  const entityId = typeof entity.entityId === 'string' ? entity.entityId : '';
  const declared = record(entity.capabilities);
  const ids = declared ? Object.keys(declared) : [];
  const externals = externalIds(integration);
  const family = familyOf(entity);
  const functions: PortFunction[] = [];
  const notImplemented: PortGap[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const reason = reasonFor(id, lookup(id, family), externals);
    if (reason) notImplemented.push({ capability: id, reason });
    else functions.push({ capability: id, method: methodFor(id, family) });
  }
  const existing = new Set(options.existing ?? []);
  const dependencies: string[] = [];
  if (options.project !== undefined && entityId) {
    const paths = portDependencyPaths(options.project, moduleName, entityId);
    if (existing.has(paths.table)) dependencies.push(paths.table);
    if (existing.has(paths.entity)) dependencies.push(paths.entity);
  }
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Port',
    artifactId: `${entityId}Port`,
    moduleName,
    status: 'pending',
    dependencies,
    data: {
      generatedBy: 'agentDefsL1',
      entityId,
      family,
      entityType: entityTypeOf(entity),
      functions,
      notImplemented,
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
