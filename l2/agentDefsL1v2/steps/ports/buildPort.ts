/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/ports/buildPort.ts" enhancement="_blank"/>

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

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

export interface L1PortDef {
  schemaVersion: '2026-12-14-l1port-v1';
  artifactType: 'l1Port';
  generatedBy: 'agentDefsL1v2';
  moduleName: string;
  entityId: string;
  functions: PortFunction[];
  notImplemented: PortGap[];
}

export interface CatalogHit {
  source: string;
  platform: string;
}

const MARK = '"generatedBy": "agentDefsL1v2"';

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
  // Only `missing` is not ready. `partial` and an empty platform follow `source`.
  if (hit.platform === 'missing') return 'platformNotReady';
  if (hit.source === 'platform') return 'platformService';
  if (id === 'uniqueKey') return 'schemaConstraint';
  if (id === 'transaction') return 'runtimeService';
  return null;
}

export function buildPort(
  moduleName: string,
  entity: Record<string, unknown>,
  integration: Record<string, unknown> | null = null,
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
    else functions.push({ capability: id, method: capabilityMethod(id) });
  }
  return {
    schemaVersion: '2026-12-14-l1port-v1',
    artifactType: 'l1Port',
    generatedBy: 'agentDefsL1v2',
    moduleName,
    entityId,
    functions,
    notImplemented,
  };
}

export function portRelativePath(moduleName: string, entityId: string): string {
  return path.join('l1', moduleName, 'layer_2_application', 'ports', `${entityId}Port.defs.ts`);
}

export function renderPort(port: L1PortDef): string {
  const constName = `${port.moduleName}Port${port.entityId}`;
  return [
    `/// <mls fileReference="_1_/l1/${port.moduleName}/layer_2_application/ports/${port.entityId}Port.defs.ts" enhancement="_blank"/>`,
    '',
    `export const ${constName} = ${JSON.stringify(port, null, 2)} as const;`,
    '',
    `export default ${constName};`,
    '',
  ].join('\n');
}

/** Writes the port. Refuses when the file exists and was not produced by this agent. */
export function writePort(root: string, port: L1PortDef): string {
  const relative = portRelativePath(port.moduleName, port.entityId);
  const target = path.join(root, relative);
  let existing: string | null = null;
  try {
    existing = readFileSync(target, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  if (existing !== null && !existing.includes(MARK)) {
    throw new Error(`agentDefsL1v2 refuses to overwrite ${relative}`);
  }
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, renderPort(port));
  return relative;
}
