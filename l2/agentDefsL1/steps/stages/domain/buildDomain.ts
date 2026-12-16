/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.ts" enhancement="_blank"/>

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

import { folderFor, isDefFileName } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

export const DOMAIN_SCHEMA = '2026-12-16-l1-domain-v1';

/**
 * Who writes the field.
 * `system`: The platform writes it (catalog root or `filledBy: system`).
 * `organization`: The organization registry owns it; the module only reads it.
 * `module`: The module writes it.
 */
export type WrittenBy = 'module' | 'system' | 'organization';

/** Where the record lives. Read by stages 2 and 5. */
export type DomainStorage = 'mdm' | 'table';

export interface DomainFieldBase {
  path: string;
  type: string;
  required: boolean;
  enum?: readonly string[];
  /** Target entity names. The L4 may send a string or a list; the def stores a list. Read by stages 2, 3, 4 and 5. */
  to?: readonly string[];
  /** Read by stages 2, 3, 4 and 5. */
  indexed?: boolean;
  /** Read by stages 2, 3, 4 and 5. */
  pattern?: string;
  /** Read by stages 2, 3, 4 and 5. */
  default?: string | number | boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  /** Read by stage 2 (the record type), stage 5 (column and index) and the materializer. */
  open?: true;
  /** Read by stage 2 (the record type), stage 5 (column and index) and the materializer. */
  collection?: true;
  /** Read by stage 2 (the record type), stage 5 (column and index) and the materializer. */
  of?: string;
  /** Read by stage 2 (the record type), stage 5 (column and index) and the materializer. */
  unique?: true;
  /** Optional on the base. A leaf has this or `derived`, never both. */
  writtenBy?: WrittenBy;
}

/** One mark per leaf: `writtenBy` or `derived`, never both. */
export type DomainField = Omit<DomainFieldBase, 'writtenBy'> & (
  | {
      /**
       * `system`: The platform writes it (catalog root or `filledBy: system`).
       * `organization`: The organization registry owns it; the module only reads it.
       * `module`: The module writes it.
       */
      writtenBy: WrittenBy;
      derived?: never;
    }
  | {
      /** The value is not written by the module or the platform: stage 3 says where it comes from (a rule of the route, or a platform read). Read by stage 2 (left out of the written fields) and stage 3. */
      derived: true;
      writtenBy?: never;
    }
);

export interface DomainGroup {
  path: string;
  /** True when the group has at least one required L4 field. Read by stage 2 (record type) and the materializer. */
  required: boolean;
}

export interface DomainEntityData {
  storage: DomainStorage;
  groups: DomainGroup[];
  fields: DomainField[];
}

export interface DomainError {
  code: string;
  /** Read by stage 4 (category becomes a status) and stage 3 (the usecase returns `code`). */
  category: 'notFound' | 'conflict' | 'forbidden' | 'ruleViolation';
  /** Read by the materializer (message from the key). */
  i18nKey: string;
  /** Default English text next to the i18n key. Read by the materializer. */
  defaultTextEn: string;
}

export interface DomainDefinition {
  schemaVersion: typeof DOMAIN_SCHEMA;
  artifactType: 'l1DomainEntity' | 'l1DomainErrors';
  artifactId: string;
  moduleName: string;
  status: 'pending';
  dependencies: string[];
  data: DomainEntityData | { errors: DomainError[] };
}

export interface DomainSourceFile {
  /** Path after `_NNNNN_/`, such as `l4/<module>/ontology/<Entity>.defs.ts`. */
  path: string;
  text: string;
}

export interface DomainWrittenFile {
  /** Path under `l1/<module>/`, no leading slash. */
  path: string;
  content: string;
}

const FIXED_ERRORS: ReadonlyArray<{ code: string; category: DomainError['category']; defaultTextEn: string }> = [
  { code: 'NOT_FOUND', category: 'notFound', defaultTextEn: 'Not found.' },
  { code: 'VERSION_CONFLICT', category: 'conflict', defaultTextEn: 'The record changed since it was read.' },
  { code: 'FORBIDDEN_ACTOR', category: 'forbidden', defaultTextEn: 'The actor is not allowed.' },
];

/** Builds entity and error defs from the L4 ontology files. No model. */
export function buildDomain(project: number, moduleName: string, files: readonly DomainSourceFile[]): DomainWrittenFile[] {
  if (!Number.isInteger(project) || project <= 0) throw new Error('buildDomain: project is required');
  if (!moduleName || moduleName.includes('/') || moduleName.includes('.')) throw new Error('buildDomain: module name is required');
  const parsed = files.map(file => ({ path: normalizeL4Path(file.path), value: parseDefObject(file.text, file.path) }));
  const ontology = parsed.filter(file => /\/ontology\/[^/]+\.defs\.ts$/u.test(file.path) && !file.path.endsWith('/index.defs.ts'));
  if (ontology.length === 0) throw new Error('buildDomain: no ontology file');
  const qualify = (path: string): string => `_${project}_/${path}`;
  const entities = ontology.map(file => entityFrom(file.value, file.path, moduleName, [qualify(file.path)]));
  const errors = errorsDef(moduleName);
  return [...entities, errors].map(def => renderDomain(project, def));
}

function entityFrom(value: unknown, path: string, moduleName: string, dependencies: string[]): DomainDefinition {
  const record = asRecord(value, path);
  const entityId = typeof record.entityId === 'string' ? record.entityId : '';
  if (!/^[A-Za-z][A-Za-z0-9_]*$/u.test(entityId)) throw new Error(`buildDomain: ${path} has no entityId`);
  const fields: DomainField[] = [];
  const groups: DomainGroup[] = [];
  walkFields(record.record, '', fields, groups, `${path} record`, undefined);
  fields.sort((a, b) => a.path.localeCompare(b.path));
  groups.sort((a, b) => a.path.localeCompare(b.path));
  const storage: DomainStorage = record.kind === 'role' ? 'mdm' : 'table';
  const deps = [...dependencies];
  applyCatalogRoots(storage, fields, deps);
  return {
    schemaVersion: DOMAIN_SCHEMA,
    artifactType: 'l1DomainEntity',
    artifactId: entityId,
    moduleName,
    status: 'pending',
    dependencies: deps.sort((a, b) => a.localeCompare(b)),
    data: {
      storage,
      groups,
      fields,
    },
  };
}

const CATALOG_DEPENDENCY: Record<DomainStorage, string> = {
  table: '_102034_/l4/ontology/tdm.defs.ts',
  mdm: '_102034_/l4/ontology/mdm.defs.ts',
};

/** Root field names the platform catalog marks `filledBy: system` (`id`, `version`). Read by stage 1. Nested `details` stay out. */
export function catalogSystemRoots(storage: DomainStorage): ReadonlySet<string> {
  const fields = (storage === 'mdm' ? mdm : tdm).record.fields as Record<string, { filledBy?: string; fields?: unknown }>;
  const names = new Set<string>();
  for (const [name, field] of Object.entries(fields)) {
    if (!field || field.filledBy !== 'system' || field.fields) continue;
    if (name === 'details' || name.startsWith('<')) continue;
    names.add(name);
  }
  return names;
}

/** A catalog root is `writtenBy: system` and drops `derived`. The catalog def is a dependency. */
function applyCatalogRoots(storage: DomainStorage, fields: DomainField[], dependencies: string[]): void {
  const names = catalogSystemRoots(storage);
  let used = false;
  for (let index = 0; index < fields.length; index += 1) {
    const field = fields[index];
    if (field.path.includes('.') || !names.has(field.path)) continue;
    const { derived: _derived, writtenBy: _writtenBy, ...rest } = field;
    fields[index] = { ...rest, writtenBy: 'system' };
    used = true;
  }
  if (used) dependencies.push(CATALOG_DEPENDENCY[storage]);
}

function walkFields(
  node: unknown,
  prefix: string,
  fields: DomainField[],
  groups: DomainGroup[],
  where: string,
  owner: string | undefined,
): void {
  const record = asRecord(node, where);
  const bag = asRecord(record.fields, `${where}.fields`);
  for (const [name, raw] of Object.entries(bag)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name)) throw new Error(`buildDomain: bad field name at ${where}.${name}`);
    const field = asRecord(raw, `${where}.${name}`);
    const path = prefix ? `${prefix}.${name}` : name;
    const closest = typeof field.owner === 'string' ? field.owner : owner;
    const nested = field.fields && typeof field.fields === 'object';
    if (!nested) fields.push(fieldOf(path, field, closest));
    if (nested) {
      const before = groups.length;
      walkFields(field, path, fields, groups, path, closest);
      const childRequired = groups.slice(before).some(group => group.required)
        || Object.values(asRecord(field.fields, path)).some(child => asRecord(child, path).required === true);
      groups.push({ path, required: field.required === true || childRequired });
    }
  }
}

function fieldOf(path: string, field: Record<string, unknown>, owner: string | undefined): DomainField {
  const type = typeof field.type === 'string' ? field.type : '';
  if (!type) throw new Error(`buildDomain: field ${path} has no type`);
  const base: Omit<DomainFieldBase, 'writtenBy'> = {
    path,
    type,
    required: field.required === true,
  };
  if (Array.isArray(field.values)) {
    base.enum = field.values.map(item => enumValue(item, path));
  }
  const to = toList(field.to, path);
  if (to) base.to = to;
  if (typeof field.indexed === 'boolean') base.indexed = field.indexed;
  if (typeof field.pattern === 'string') base.pattern = field.pattern;
  if (isDefault(field.default)) base.default = field.default;
  if (typeof field.min === 'number') base.min = field.min;
  if (typeof field.max === 'number') base.max = field.max;
  if (typeof field.maxLength === 'number') base.maxLength = field.maxLength;
  if (field.open === true) base.open = true;
  if (field.collection === true) base.collection = true;
  if (typeof field.of === 'string' && field.of.length > 0) base.of = field.of;
  if (field.unique === true) base.unique = true;
  const writtenBy = writtenByOf(field, owner);
  if (writtenBy) return { ...base, writtenBy };
  return { ...base, derived: true };
}

/** The L4 `to` is a name or a list of names. The def always stores a list. */
function toList(value: unknown, path: string): string[] | undefined {
  if (value === undefined) return undefined;
  const items = typeof value === 'string' ? [value] : Array.isArray(value) ? value : null;
  if (!items || items.some(item => typeof item !== 'string' || item.length === 0)) {
    throw new Error(`buildDomain: field ${path} has a bad to`);
  }
  return items.length > 0 ? items : undefined;
}

function isDefault(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/** Catalog root and `filledBy: system` win, then the nearest `owner: organization`, then `derived`. The rest is `module`. `owner: platform` and `owner: module` do not change the mark. */
function writtenByOf(field: Record<string, unknown>, owner: string | undefined): WrittenBy | undefined {
  if (field.filledBy === 'system') return 'system';
  if (owner === 'organization') return 'organization';
  if (field.derived === true) return undefined;
  return 'module';
}

function enumValue(item: unknown, path: string): string {
  if (typeof item === 'string') return item;
  const record = asRecord(item, path);
  if (typeof record.value === 'string') return record.value;
  throw new Error(`buildDomain: enum at ${path} is not a string`);
}

function errorsDef(moduleName: string): DomainDefinition {
  return {
    schemaVersion: DOMAIN_SCHEMA,
    artifactType: 'l1DomainErrors',
    artifactId: 'errors',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      errors: FIXED_ERRORS.map(item => ({
        code: item.code,
        category: item.category,
        i18nKey: `${moduleName}.errors.${item.code}`,
        defaultTextEn: item.defaultTextEn,
      })),
    },
  };
}

export function renderDomain(project: number, def: DomainDefinition): DomainWrittenFile {
  const relative = relativePath(def);
  const fileName = relative.slice(relative.lastIndexOf('/') + 1);
  if (!isDefFileName(fileName)) throw new Error(`buildDomain: bad file name ${fileName}`);
  const content = [
    `/// <mls fileReference="_${project}_/l1/${def.moduleName}/${relative}" enhancement="_blank"/>`,
    '',
    `export const definition = ${JSON.stringify(def, null, 2)} as const;`,
    '',
    'export default definition;',
    '',
  ].join('\n');
  return { path: relative, content };
}

function relativePath(def: DomainDefinition): string {
  if (def.artifactType === 'l1DomainErrors') return `${folderFor('errors').folder}/errors.defs.ts`;
  return `${folderFor('entity').folder}/${def.artifactId}.defs.ts`;
}

function normalizeL4Path(path: string): string {
  const clean = path.replace(/^\/+/, '').replace(/^_\d+_\//, '');
  if (!/^l4\/[^/]+\/.+\.defs\.ts$/u.test(clean)) throw new Error(`buildDomain: not an L4 def path: ${path}`);
  return clean;
}

/** An L4 def is `import ...; export const <name> = { ... } as const;` and then a type and a default export. The object is what sits between the first `= {` and the `} as const`. */
export function parseDefObject(text: string, path: string): unknown {
  const opening = /\bexport const [A-Za-z0-9_]+\s*=\s*\{/u.exec(text);
  const end = text.lastIndexOf('} as const');
  if (!opening || end < opening.index) throw new Error(`buildDomain: ${path} has no "export const <name> = { ... } as const"`);
  const start = opening.index + opening[0].length - 1;
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`buildDomain: ${path} is not JSON: ${message}`);
  }
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`buildDomain: ${where} is not an object`);
  return value as Record<string, unknown>;
}
