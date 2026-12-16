/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.ts" enhancement="_blank"/>

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

import { folderFor, isDefFileName } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

export const DOMAIN_SCHEMA = '2026-12-16-l1-domain-v1';

/** Who writes the field. `unstated` means the L4 does not say the source. Read by stages 2, 3 and 5, and the materializer. */
export type WrittenBy = 'module' | 'platform' | 'system' | 'computed' | 'unstated';

/** Where the record lives. Read by stages 2 and 5. */
export type DomainStorage = 'mdm' | 'table';

export interface DomainField {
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
  /** Read by stage 2 (port record), stage 3 (what is input), stage 5 (columns), and the materializer. */
  writtenBy: WrittenBy;
  /** The L4 rule that computes this field. Read by stage 3 (which rule computes the field). */
  computedBy?: string;
}

export interface DomainRuleInput {
  name: string;
  type: string;
  from: string;
}

export interface DomainRule {
  name: string;
  kind: 'validation' | 'computation' | 'visibility';
  inputs: DomainRuleInput[];
  output: { type: string };
  /** Read by stage 3 (the use-case package cites the rule) and the materializer (the pure function). */
  computation: string;
}

export interface DomainGroup {
  path: string;
  /** True when the group has at least one required L4 field. Read by stage 2 (record type) and the materializer. */
  required: boolean;
}

export interface DomainEntityData {
  storage: DomainStorage;
  groups: DomainGroup[];
  fields: DomainField[];
  /** Filled by s3b. Read by stage 3 (the use-case package cites the rule) and the materializer (the pure function). */
  rules: DomainRule[];
}

export interface DomainError {
  code: string;
  /** Read by stage 4 (category becomes a status) and stage 3 (the usecase returns `code`). */
  category: 'notFound' | 'conflict' | 'forbidden' | 'ruleViolation';
  rule?: string;
  /** Read by the materializer (message from the key). */
  i18nKey: string;
  /** Default English text next to the i18n key. Read by the materializer. */
  defaultTextEn?: string;
}

/** A derived L4 field, read straight from the ontology. `field` is `<Entity>.<path>`. */
export interface DerivedFieldRef {
  field: string;
  title: string;
  description: string;
  filledBy: string;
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

const FIXED_ERRORS: ReadonlyArray<{ code: string; category: DomainError['category'] }> = [
  { code: 'NOT_FOUND', category: 'notFound' },
  { code: 'VERSION_CONFLICT', category: 'conflict' },
  { code: 'FORBIDDEN_ACTOR', category: 'forbidden' },
];

/** Builds entity and error defs from L4 ontology files and `rules.defs.ts`. No model. */
export function buildDomain(project: number, moduleName: string, files: readonly DomainSourceFile[]): DomainWrittenFile[] {
  if (!Number.isInteger(project) || project <= 0) throw new Error('buildDomain: project is required');
  if (!moduleName || moduleName.includes('/') || moduleName.includes('.')) throw new Error('buildDomain: module name is required');
  const parsed = files.map(file => ({ path: normalizeL4Path(file.path), value: parseDefObject(file.text, file.path) }));
  const ontology = parsed.filter(file => /\/ontology\/[^/]+\.defs\.ts$/u.test(file.path) && !file.path.endsWith('/index.defs.ts'));
  const rules = parsed.filter(file => file.path.endsWith('/rules.defs.ts'));
  if (ontology.length === 0) throw new Error('buildDomain: no ontology file');
  if (rules.length !== 1) throw new Error(`buildDomain: expected one rules.defs.ts, found ${rules.length}`);
  const ruleKeys = ruleKeyList(rules[0].value, rules[0].path);
  if (ruleKeys.length === 0) throw new Error('buildDomain: rules.defs.ts has no rule key');
  const qualify = (path: string): string => `_${project}_/${path}`;
  const entities = ontology.map(file => entityFrom(file.value, file.path, moduleName, [qualify(file.path)]));
  const errors = errorsDef(moduleName, [qualify(rules[0].path)]);
  return [...entities, errors].map(def => renderDomain(project, def));
}

function entityFrom(value: unknown, path: string, moduleName: string, dependencies: string[]): DomainDefinition {
  const record = asRecord(value, path);
  const entityId = typeof record.entityId === 'string' ? record.entityId : '';
  if (!/^[A-Za-z][A-Za-z0-9_]*$/u.test(entityId)) throw new Error(`buildDomain: ${path} has no entityId`);
  const fields: DomainField[] = [];
  const groups: DomainGroup[] = [];
  walkFields(record.record, '', undefined, fields, groups, `${path} record`);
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
      rules: [],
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

/** When the L4 does not name a writer, a catalog root field is `system` and the catalog def is a dependency. */
function applyCatalogRoots(storage: DomainStorage, fields: DomainField[], dependencies: string[]): void {
  const names = catalogSystemRoots(storage);
  let used = false;
  for (const field of fields) {
    if (field.path.includes('.') || !names.has(field.path)) continue;
    // `derived` with no writer named is the provisional `computed` of `writtenByOf`: the catalog names the writer, so it is `system` too.
    if (field.writtenBy === 'module' || field.writtenBy === 'computed') field.writtenBy = 'system';
    if (field.writtenBy === 'system') used = true;
  }
  if (used) dependencies.push(CATALOG_DEPENDENCY[storage]);
}

function walkFields(
  node: unknown,
  prefix: string,
  inheritedOwner: string | undefined,
  fields: DomainField[],
  groups: DomainGroup[],
  where: string,
): void {
  const record = asRecord(node, where);
  const bag = asRecord(record.fields, `${where}.fields`);
  for (const [name, raw] of Object.entries(bag)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name)) throw new Error(`buildDomain: bad field name at ${where}.${name}`);
    const field = asRecord(raw, `${where}.${name}`);
    const path = prefix ? `${prefix}.${name}` : name;
    const owner = typeof field.owner === 'string' ? field.owner : inheritedOwner;
    const nested = field.fields && typeof field.fields === 'object';
    if (!nested) fields.push(fieldOf(path, field, owner));
    if (nested) {
      const before = groups.length;
      walkFields(field, path, owner, fields, groups, path);
      const childRequired = groups.slice(before).some(group => group.required)
        || Object.values(asRecord(field.fields, path)).some(child => asRecord(child, path).required === true);
      groups.push({ path, required: field.required === true || childRequired });
    }
  }
}

function fieldOf(path: string, field: Record<string, unknown>, owner: string | undefined): DomainField {
  const type = typeof field.type === 'string' ? field.type : '';
  if (!type) throw new Error(`buildDomain: field ${path} has no type`);
  const out: DomainField = {
    path,
    type,
    required: field.required === true,
    writtenBy: writtenByOf(field, owner),
  };
  if (Array.isArray(field.values)) {
    out.enum = field.values.map(item => enumValue(item, path));
  }
  const to = toList(field.to, path);
  if (to) out.to = to;
  if (typeof field.indexed === 'boolean') out.indexed = field.indexed;
  if (typeof field.pattern === 'string') out.pattern = field.pattern;
  if (isDefault(field.default)) out.default = field.default;
  if (typeof field.min === 'number') out.min = field.min;
  if (typeof field.max === 'number') out.max = field.max;
  if (typeof field.maxLength === 'number') out.maxLength = field.maxLength;
  return out;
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

function writtenByOf(field: Record<string, unknown>, owner: string | undefined): WrittenBy {
  if (field.filledBy === 'system') return 'system';
  if (owner === 'platform' || owner === 'organization') return 'platform';
  if (field.derived === true) return 'computed';
  return 'module';
}

function enumValue(item: unknown, path: string): string {
  if (typeof item === 'string') return item;
  const record = asRecord(item, path);
  if (typeof record.value === 'string') return record.value;
  throw new Error(`buildDomain: enum at ${path} is not a string`);
}

function errorsDef(moduleName: string, dependencies: string[]): DomainDefinition {
  return {
    schemaVersion: DOMAIN_SCHEMA,
    artifactType: 'l1DomainErrors',
    artifactId: 'errors',
    moduleName,
    status: 'pending',
    dependencies: [...dependencies],
    data: {
      errors: FIXED_ERRORS.map(item => ({
        code: item.code,
        category: item.category,
        i18nKey: `${moduleName}.errors.${item.code}`,
      })),
    },
  };
}

/** Derived fields of the L4 ontology, with the title and description the gate quotes. */
export function listDerivedFields(files: readonly DomainSourceFile[]): DerivedFieldRef[] {
  const found: DerivedFieldRef[] = [];
  for (const file of ontologyFiles(files)) {
    const record = asRecord(file.value, file.path);
    const entityId = typeof record.entityId === 'string' ? record.entityId : '';
    if (!entityId) throw new Error(`buildDomain: ${file.path} has no entityId`);
    const storage: DomainStorage = record.kind === 'role' ? 'mdm' : 'table';
    collectDerived(record.record, entityId, '', catalogSystemRoots(storage), found, `${file.path} record`);
  }
  found.sort((a, b) => a.field.localeCompare(b.field));
  return found;
}

function ontologyFiles(files: readonly DomainSourceFile[]): Array<{ path: string; value: unknown }> {
  return files
    .map(file => ({ path: normalizeL4Path(file.path), value: parseDefObject(file.text, file.path) }))
    .filter(file => /\/ontology\/[^/]+\.defs\.ts$/u.test(file.path) && !file.path.endsWith('/index.defs.ts'));
}

function collectDerived(node: unknown, entityId: string, prefix: string, roots: ReadonlySet<string>, found: DerivedFieldRef[], where: string): void {
  const record = asRecord(node, where);
  const bag = asRecord(record.fields, `${where}.fields`);
  for (const [name, raw] of Object.entries(bag)) {
    const field = asRecord(raw, `${where}.${name}`);
    const path = prefix ? `${prefix}.${name}` : name;
    if (!prefix && roots.has(name)) continue;
    if (field.fields && typeof field.fields === 'object') {
      collectDerived(field, entityId, path, roots, found, path);
    } else if (field.derived === true) {
      found.push({
        field: `${entityId}.${path}`,
        title: typeof field.title === 'string' ? field.title : '',
        description: typeof field.description === 'string' ? field.description : '',
        filledBy: typeof field.filledBy === 'string' ? field.filledBy : '',
      });
    }
  }
}

function ruleKeyList(value: unknown, path: string): string[] {
  const rules = asRecord(asRecord(value, path).rules, `${path} rules`);
  return Object.keys(rules).sort();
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
