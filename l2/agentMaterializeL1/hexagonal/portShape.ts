/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/portShape.ts" enhancement="_blank"/>

/**
 * d1_495 s8. A stage port names the domain entity and points at its def.
 * An older port still carries `data.record` and `<Entity>Record`.
 */

import type { PortField } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { STAGE_PORT_SCHEMA } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { ontologyEnumValues, ontologyFieldType } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';

export function isStagePortValue(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const row = value as { schemaVersion?: unknown; data?: { entity?: unknown; record?: unknown } };
  return row.schemaVersion === STAGE_PORT_SCHEMA && typeof row.data?.entity === 'string' && row.data.record == null;
}

/** `Ticket` on a stage port, `TicketRecord` on the older port. */
export function rowTypeName(entityId: string, stage: boolean): string {
  return stage ? entityId : `${entityId}Record`;
}

/**
 * Leaf paths of a stage-1 entity def.
 * With the ontology text, each type is `ontologyLeafType` (the domain emitter).
 * Without it, the def has paths only and the sample stays text.
 */
export function fieldsFromDomainText(text: string, ontologyText?: string): PortField[] {
  const parsed = parseDefJson(text);
  const data = parsed && typeof parsed === 'object' ? (parsed as { data?: { fields?: unknown } }).data : undefined;
  if (!data || !Array.isArray(data.fields)) return [];
  const record = ontologyRecord(ontologyText);
  const fields: PortField[] = [];
  const seen = new Set<string>();
  for (const item of data.fields) {
    if (!item || typeof item !== 'object') continue;
    const field = item as { path?: unknown; derived?: unknown };
    if (typeof field.path !== 'string' || !field.path) continue;
    const name = record ? valuePath(record, field.path) : field.path;
    if (seen.has(name)) continue;
    seen.add(name);
    const derived = field.derived === true;
    const node = record ? ontologyNode(record, name) : null;
    const values = node?.type === 'enum' ? ontologyEnumValues(node.values) : [];
    fields.push({
      name,
      type: node ? ontologyFieldType(node) : 'string',
      required: !derived,
      ...(derived ? { derived: true } : {}),
      ...(values.length > 0 ? { enum: values } : {}),
      ...(typeof node?.maxLength === 'number' ? { maxLength: node.maxLength } : {}),
      ...(typeof node?.pattern === 'string' ? { pattern: node.pattern } : {}),
    });
  }
  return fields;
}

/**
 * A list (`collection`) or an object inside a details group is one value.
 * Leaves under that path share the group path. The first leaf keeps `required` and `derived`.
 * `details` and `details.<group>` stay bags of fields, so a module without a list or an object is unchanged.
 */
function valuePath(record: Record<string, unknown>, path: string): string {
  const parts = path.split('.');
  let current: unknown = record;
  const walked: string[] = [];
  for (let index = 0; index < parts.length; index += 1) {
    if (!current || typeof current !== 'object') return path;
    const bag = (current as { fields?: unknown }).fields;
    if (!bag || typeof bag !== 'object') return path;
    const part = parts[index] ?? '';
    current = (bag as Record<string, unknown>)[part];
    if (!current || typeof current !== 'object') return path;
    const node = current as Record<string, unknown>;
    walked.push(part);
    const here = walked.join('.');
    if (node.collection === true) return here;
    const hasFields = !!node.fields && typeof node.fields === 'object';
    if (index >= 2 && (node.type === 'object' || hasFields)) return here;
  }
  return path;
}

/** `_N_/l4/<module>/ontology/<Entity>.defs.ts` among the entity def dependencies. */
export function moduleOntologyRef(entityDefText: string, entityId: string): string | null {
  const parsed = parseDefJson(entityDefText);
  const dependencies = parsed && typeof parsed === 'object' ? (parsed as { dependencies?: unknown }).dependencies : undefined;
  if (!Array.isArray(dependencies)) return null;
  const suffix = `/ontology/${entityId}.defs.ts`;
  const found = dependencies.find(item => typeof item === 'string' && item.endsWith(suffix));
  return typeof found === 'string' ? found : null;
}

function parseDefJson(text: string): unknown {
  const opening = /\bexport const [A-Za-z0-9_]+\s*=\s*\{/u.exec(text);
  const end = text.lastIndexOf('} as const');
  if (!opening || end < opening.index) return null;
  const start = opening.index + opening[0].length - 1;
  try { return JSON.parse(text.slice(start, end + 1)) as unknown; } catch { return null; }
}

function ontologyRecord(ontologyText: string | undefined): Record<string, unknown> | null {
  if (!ontologyText) return null;
  const parsed = parseDefJson(ontologyText);
  if (!parsed || typeof parsed !== 'object') return null;
  const record = (parsed as { record?: unknown }).record;
  return record && typeof record === 'object' ? record as Record<string, unknown> : null;
}

function ontologyNode(record: Record<string, unknown>, path: string): Record<string, unknown> | null {
  let current: unknown = record;
  for (const part of path.split('.')) {
    if (!current || typeof current !== 'object') return null;
    const bag = (current as { fields?: unknown }).fields;
    if (!bag || typeof bag !== 'object') return null;
    current = (bag as Record<string, unknown>)[part];
  }
  return current && typeof current === 'object' ? current as Record<string, unknown> : null;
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
