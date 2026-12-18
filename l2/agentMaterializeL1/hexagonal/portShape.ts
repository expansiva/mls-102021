/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/portShape.ts" enhancement="_blank"/>

/**
 * d1_495 s8. A stage port names the domain entity and points at its def.
 * An older port still carries `data.record` and `<Entity>Record`.
 */

import type { PortField } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';
import { STAGE_PORT_SCHEMA } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';

export function isStagePortValue(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const row = value as { schemaVersion?: unknown; data?: { entity?: unknown; record?: unknown } };
  return row.schemaVersion === STAGE_PORT_SCHEMA && typeof row.data?.entity === 'string' && row.data.record == null;
}

/** `Ticket` on a stage port, `TicketRecord` on the older port. */
export function rowTypeName(entityId: string, stage: boolean): string {
  return stage ? entityId : `${entityId}Record`;
}

/** Leaf paths of a stage-1 entity def. Type stays on the ontology, so a sample is text. */
export function fieldsFromDomainText(text: string): PortField[] {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  if (start < 0 || end < 0) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(text.slice(start + 2, end)); } catch { return []; }
  const data = parsed && typeof parsed === 'object' ? (parsed as { data?: { fields?: unknown } }).data : undefined;
  if (!data || !Array.isArray(data.fields)) return [];
  const fields: PortField[] = [];
  for (const item of data.fields) {
    if (!item || typeof item !== 'object') continue;
    const field = item as { path?: unknown; derived?: unknown };
    if (typeof field.path !== 'string' || !field.path) continue;
    const derived = field.derived === true;
    fields.push({ name: field.path, type: 'string', required: !derived, ...(derived ? { derived: true } : {}) });
  }
  return fields;
}

/**
 * Relative folder of an adapter file, taken from where its `.defs.ts` is stored.
 * `ledger/layer_1_external/persistence` and `layer_1_external/persistence` both yield `layer_1_external/persistence`.
 * With no folder (an emitter test that has no def), the older place remains `layer_1_external/adapters`.
 */
export function adapterRelFolder(moduleName: string, storedFolder?: string): string {
  if (!storedFolder) return 'layer_1_external/adapters';
  const prefix = `${moduleName}/`;
  return storedFolder.startsWith(prefix) ? storedFolder.slice(prefix.length) : storedFolder;
}

/** `path.join` arguments from `fromDir` to `toDir`, already quoted (`'..', 'persistence'` or `'.'`). */
export function quotedRelPath(fromDir: string, toDir: string): string {
  const from = fromDir.split('/').filter(Boolean);
  const to = toDir.split('/').filter(Boolean);
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared += 1;
  const parts = [...Array<string>(from.length - shared).fill('..'), ...to.slice(shared)];
  if (parts.length === 0) return "'.'";
  return parts.map(part => `'${part}'`).join(', ');
}

/** `_9002_/l1/<module>/layer_3_domain/entities/Ticket.defs.ts` → folder + short name under l1. */
export function entityDefLocation(entityDef: string): { folder: string; shortName: string } | null {
  const match = /^_\d+_\/l1\/(.+)\/([^/]+)\.defs\.ts$/u.exec(entityDef);
  if (!match) return null;
  return { folder: match[1] as string, shortName: match[2] as string };
}
