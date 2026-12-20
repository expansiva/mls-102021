/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.ts" enhancement="_blank"/>

// d1_494 s2. Domain and tables by code. One defs file, one ts file.
// The entity type is the whole L4 record. The lean model adds writtenBy, storage, and id/version.

import type { L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import type { DomainEntityData, DomainError, DomainField } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { emitTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import { scalarForm } from '/_102021_/l2/helpers/l1Defs/scalarTypes.js';

export interface DomainEntityEmitInput {
  project: number;
  moduleName: string;
  artifactId: string;
  data: DomainEntityData;
  /** Parsed L4 ontology object (`record.fields`). */
  ontology: unknown;
}

interface Slot {
  optional: boolean;
  doc: string;
  /** A `record` leaf: the entities it points at. The value is the id of the record. */
  target?: string;
  leaf?: string;
  /** A group with `fields` and `collection: true` is one list of that object. */
  list?: boolean;
  children: Map<string, Slot>;
}

export function emitDomainEntity(input: DomainEntityEmitInput): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(input.artifactId)) throw new Error(`domain entity name is not an identifier: ${input.artifactId}`);
  if (input.data.storage !== 'mdm' && input.data.storage !== 'table') throw new Error(`domain storage is not mdm or table: ${input.data.storage}`);
  const marks = new Map(input.data.fields.map(field => [field.path, markOf(field)]));
  const root: Slot = { optional: false, doc: '', children: new Map() };
  walk(ontologyRecord(input.ontology), '', root);
  ensureSystem(root, 'id', 'string');
  ensureSystem(root, 'version', 'number');
  applyMarks(root, '', marks);
  const folder = `${input.moduleName}/layer_3_domain/entities`;
  return [
    `/// <mls fileReference="_${input.project}_/l1/${folder}/${input.artifactId}.ts" enhancement="_blank"/>`,
    '',
    `export const storage = ${JSON.stringify(input.data.storage)} as const;`,
    '',
    `export type ${input.artifactId} = ${render(root, '')};`,
    '',
  ].join('\n');
}

export function emitDomainErrors(project: number, moduleName: string, errors: readonly DomainError[]): string {
  const body = errors.map(error => `  ${error.code}: ${JSON.stringify({
    category: error.category,
    i18nKey: error.i18nKey,
    defaultTextEn: error.defaultTextEn,
  })}`).join(',\n');
  return [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_3_domain/errors.ts" enhancement="_blank"/>`,
    '',
    'export const errors = {',
    body,
    '} as const;',
    '',
  ].join('\n');
}

/** The table file next to an `l1Table` def. Same text as `emitTable`. */
export function emitDomainTable(table: L1TableDef, project: number): string {
  return emitTable(table, project).source;
}

function markOf(field: DomainField): string {
  return field.writtenBy ? `writtenBy: ${field.writtenBy}` : 'derived';
}

function ontologyRecord(ontology: unknown): Record<string, unknown> {
  if (!isRecord(ontology) || !isRecord(ontology.record)) throw new Error('L4 ontology has no record');
  return ontology.record;
}

function walk(node: Record<string, unknown>, prefix: string, parent: Slot): void {
  const fields = node.fields;
  if (!isRecord(fields)) return;
  for (const [name, raw] of Object.entries(fields)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) || !isRecord(raw)) continue;
    const path = prefix ? `${prefix}.${name}` : name;
    const slot = child(parent, name);
    const nested = isRecord(raw.fields);
    if (nested) {
      slot.optional = !groupIsRequired(raw);
      slot.list = raw.collection === true;
      walk(raw, path, slot);
      continue;
    }
    slot.optional = raw.required !== true;
    slot.leaf = leafType(raw);
    const target = recordTarget(raw);
    if (target) slot.target = target;
  }
}

function ensureSystem(root: Slot, name: string, typeName: string): void {
  const slot = child(root, name);
  if (!slot.leaf && slot.children.size === 0) {
    slot.leaf = typeName;
    slot.optional = false;
  }
}

function applyMarks(slot: Slot, prefix: string, marks: ReadonlyMap<string, string>): void {
  if (prefix && marks.has(prefix)) slot.doc = marks.get(prefix) ?? '';
  for (const [name, childSlot] of slot.children) {
    applyMarks(childSlot, prefix ? `${prefix}.${name}` : name, marks);
  }
}

/**
 * A group is required when the L4 marks the group itself, or when it is a platform
 * branch with at least one direct field `required: true`. Module, organization, and
 * groups with no owner stay optional unless the group itself is required.
 */
function groupIsRequired(raw: Record<string, unknown>): boolean {
  if (raw.required === true) return true;
  if (raw.owner !== 'platform' || !isRecord(raw.fields)) return false;
  return Object.values(raw.fields).some(field => isRecord(field) && field.required === true);
}

function child(parent: Slot, name: string): Slot {
  const found = parent.children.get(name);
  if (found) return found;
  const created: Slot = { optional: true, doc: '', children: new Map() };
  parent.children.set(name, created);
  return created;
}

/**
 * TypeScript of one L4 field, a leaf or a group.
 * A group uses the same `walk` and `render` as the domain type.
 */
export function ontologyFieldType(node: Record<string, unknown>): string {
  if (!isRecord(node.fields)) return ontologyLeafType(node);
  const slot: Slot = {
    optional: !groupIsRequired(node),
    doc: '',
    list: node.collection === true,
    children: new Map(),
  };
  walk(node, '', slot);
  return render(slot, '');
}

/** TypeScript type of one ontology leaf. The domain type and the port fields share this. */
export function ontologyLeafType(field: Record<string, unknown>): string {
  if (field.type === 'record') return field.collection === true ? 'string[]' : 'string';
  if (field.open === true && !isRecord(field.fields)) return 'Record<string, unknown>';
  if (field.type === 'enum') return enumType(field.values);
  const named = typeof field.type === 'string' ? field.type : '';
  const of = typeof field.of === 'string' ? field.of : named;
  const form = scalarForm(of);
  const base = form?.ts ?? 'unknown';
  return field.collection === true ? `${base}[]` : base;
}

function leafType(field: Record<string, unknown>): string {
  return ontologyLeafType(field);
}

/** The entity ids a `record` leaf points at, `A | B`. Empty for any other leaf. */
function recordTarget(field: Record<string, unknown>): string {
  if (field.type !== 'record') return '';
  const to = typeof field.to === 'string' ? [field.to] : Array.isArray(field.to) ? field.to.filter((item): item is string => typeof item === 'string') : [];
  return to.join(' | ');
}

/** Closed values of an ontology `enum`, in order. */
export function ontologyEnumValues(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values.flatMap(value => {
    if (typeof value === 'string') return [value];
    if (isRecord(value) && typeof value.value === 'string') return [value.value];
    return [];
  });
}

function enumType(values: unknown): string {
  const names = ontologyEnumValues(values);
  return names.length > 0 ? names.map(name => JSON.stringify(name)).join(' | ') : 'string';
}

function render(slot: Slot, indent: string): string {
  if (slot.children.size === 0) return slot.leaf ?? 'unknown';
  const lines = ['{'];
  for (const [name, childSlot] of slot.children) {
    const text = [childSlot.doc, childSlot.target ? `id of ${childSlot.target}` : ''].filter(Boolean).join('; ');
    const doc = text ? `${indent}  /** ${text} */\n` : '';
    const optional = childSlot.optional ? '?' : '';
    lines.push(`${doc}${indent}  ${name}${optional}: ${render(childSlot, `${indent}  `)};`);
  }
  lines.push(`${indent}}`);
  const body = lines.join('\n');
  return slot.list ? `${body}[]` : body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
