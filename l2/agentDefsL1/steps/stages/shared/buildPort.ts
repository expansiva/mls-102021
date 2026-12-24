/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.ts" enhancement="_blank"/>

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

import type { PortParam } from '/_102034_/l1/mdm/defs/ontologyTypes.js';

import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';

export type { PortParam };

export const PORT_REASONS = [
  'schemaConstraint',
  'runtimeService',
  'integrationPort',
  'platformNotReady',
  'notInCatalog',
] as const;

export type PortReason = typeof PORT_REASONS[number];

export interface PortFunction {
  capability: string;
  function: string;
  description: string;
  params: PortParam[];
  returns: string;
  /** Fields this write may change. On `edit_*` when the build can name them. On `create`, `update` and `register.createOrAttach` only when `writeFields` is given. Read by stage 2. */
  writes?: string[];
  /** What the L4 does not state in structure. Absent when the L4 states it. */
  missingFromL4?: string[];
  /** Params the catalog describes as a closed set and no runtime contract types. Absent when every such set is typed. */
  missingFromCatalog?: string[];
}

export interface PortField {
  name: string;
  type: string;
  required: boolean;
  enum?: string[];
  /** Entities this `record` field points to, copied from the L4 `to` list. */
  to?: string[];
  /** Lower bound from the L4, when the field states one. */
  min?: number;
  /** Upper bound from the L4, when the field states one. */
  max?: number;
  /** Length and shape of a text, when the L4 states them. */
  maxLength?: number;
  pattern?: string;
  /** The L4 marks the field as derived. Absent when the L4 does not say. */
  derived?: boolean;
}

/** A fill the L4 does not state. The fase1 report lists these. */
export interface GenericSignature {
  entityId: string;
  capability: string;
  missing: string;
  /** Full reason. Present when the gap is prose instead of a structured list. */
  reason?: string;
  /** L4 file, when the build was given one. */
  file?: string;
  /** Line of the capability in that file, when the source text contains it. */
  line?: number;
}

const SEARCH_FIELDS_REASON = 'the L4 does not carry the search fields structured (only prose in the description)';
const NO_MDM_FK_REASON = 'the L4 declares read.mdmRecord and no fk reaches an mdm entity';
const PLATFORM_FIELDS_NOTE = 'platform fields are not named in the L4';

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
  /** Raw L4 source. Used only to name the line of a capability the report cites. */
  sourceText?: string;
  /** L4 entities of this module. `read.mdmRecord` reads each target's family from here. */
  entities?: readonly Record<string, unknown>[];
  /** Paths the module writes, from the stage 1 entity def. When given, the write functions take their fields from here and not from the L4 text. Read by stage 2. */
  writeFields?: readonly string[];
}

export interface CatalogHit {
  source: string;
  platform: string;
  /** Catalog sentence. Used to decide readiness and what an edit may change. Not copied onto the port function. */
  sentence: string;
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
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
        sentence: typeof item.sentence === 'string' ? item.sentence : '',
      });
    } else if (typeof value === 'string') {
      out.set(id, { source: '', platform: platformOf(value), sentence: value });
    }
  }
  return out;
}

const CATALOGS = {
  tdm: indexOf(tdm),
  ddm: indexOf(ddm),
  mdm: indexOf(mdm),
};

const SIGNATURES = {
  tdm: tdm.signatures,
  ddm: ddm.signatures,
  mdm: mdm.signatures,
} as const;

/**
 * Parameters the port method takes for one catalog id.
 * `null` when that family's catalog has no signature: the id is not invented.
 * A parameter `boundBy: 'role'` stays off the method. The adapter uses its own role tag.
 */
function catalogSignature(family: 'mdm' | 'ddm' | 'tdm', id: string): { params: readonly PortParam[]; returns: string } | null {
  const table = SIGNATURES[family] as Readonly<Record<string, { params: readonly PortParam[]; returns: string }>>;
  return table[id] ?? null;
}

export function catalogMethodParams(family: 'mdm' | 'ddm' | 'tdm', id: string): PortParam[] | null {
  const signature = catalogSignature(family, id);
  if (!signature) return null;
  const params: PortParam[] = [];
  for (const item of signature.params) {
    if (item.boundBy === 'role') continue;
    const param: PortParam = { name: item.name, type: item.type };
    if (item.optional) param.optional = true;
    if (item.default !== undefined) param.default = item.default;
    params.push(param);
  }
  return params;
}

/** Catalog sentence for one capability. Empty when the catalog has no sentence. */
export function catalogSentence(id: string, family: 'mdm' | 'ddm' | 'tdm'): string {
  return lookup(id, family)?.hit.sentence ?? '';
}

export function tableCapabilityIds(): string[] {
  const ids = new Set<string>();
  for (const catalog of [CATALOGS.tdm, CATALOGS.ddm]) {
    for (const [id, hit] of catalog) if (hit.source === 'table') ids.add(id);
  }
  return [...ids].sort();
}

/** `locate.byName` → `locate_byName`. `locate.byTag` is `locate_byRole`: the adapter uses its own role tag, so the call takes no argument. Two capabilities of one entity must not share a name. */
export function functionName(id: string): string {
  if (id === 'locate.byTag') return 'locate_byRole';
  return id.replace(/\./g, '_');
}

export function refuseSharedFunctionName(entityId: string, capabilities: readonly string[]): void {
  refusePortFunctionNames(entityId, capabilities.map(id => ({ capability: id, function: functionName(id) })));
}

/** Second function of `edit.moduleNamespace`: gives the module role to a person that already exists. */
export const ASSIGN_ROLE_FUNCTION = 'assign_role';
const ASSIGN_ROLE_CAPABILITY = 'edit.moduleNamespace';
const ASSIGN_ROLE_SENTENCE = 'Gives the role to a person that already exists, with the fields of the module · entity.attachRole(mdmId, role, namespace) · who already has the role is refused with an error whose code is ALREADY_REGISTERED';
const LINK_CONTACT_NOTE = 'the value appears afterwards in details.base.contacts, in title';

/** Second function of `link.contact`: the contacts of the given records, with their type. */
export const LIST_CONTACTS_FUNCTION = 'list_contacts';
const LIST_CONTACTS_CAPABILITY = 'link.contact';
const LIST_CONTACTS_SENTENCE = 'The active contacts of the given records, with the type and the value of each. One call for a whole page; mdmId is what unlink takes · collection.relatedOfMany(HasContact) and collection.getMany';

/** Capability each second function comes from. Its name is not `functionName` of that capability. */
const SECOND_FUNCTIONS: ReadonlyMap<string, string> = new Map([
  [ASSIGN_ROLE_FUNCTION, ASSIGN_ROLE_CAPABILITY],
  [LIST_CONTACTS_FUNCTION, LIST_CONTACTS_CAPABILITY],
]);

/** Reads that filter by the module role. A person without it is not returned. */
const ROLE_ONLY_READS: ReadonlySet<string> = new Set(['read_byId', 'locate_byName', 'locate_byDocument']);
const ROLE_ONLY_NOTE = 'only records that already have the role of this module: any other record is not returned';
const ROLE_ONLY_USERS_NOTE = 'locate_users reads who does not have it yet';
const ATTACH_KEEPS_NOTE = 'a record that already exists keeps the stored data: what was sent is not written, only the role is given';

/** A platform record (mdm) that is a role of the module. */
function isPlatformRole(family: 'mdm' | 'ddm' | 'tdm', entity: Record<string, unknown>): boolean {
  return family === 'mdm' && typeof entity.roleTag === 'string' && entity.roleTag.trim() !== '';
}

/** The L4 declares the derived login e-mail inside `details.<module>`: a person without the role has no such block. */
function loginEmailInModule(entity: Record<string, unknown>, moduleName: string): boolean {
  const details = record(record(record(entity.record)?.fields)?.details);
  const branch = record(record(details?.fields)?.[moduleName]);
  return record(record(branch?.fields)?.loginEmail)?.derived === true;
}

/** What a sentence reads besides the catalog: the module, the L4 entity and the paths the function writes. */
export interface SentenceSubject {
  moduleName: string;
  entity: Record<string, unknown>;
  written: readonly string[];
}

/** Columns of each `uniqueKeys` item of the L4: a name, a list of names or `{ columns }`. */
function uniqueKeyColumns(entity: Record<string, unknown>): string[][] {
  const keys = Array.isArray(entity.uniqueKeys) ? entity.uniqueKeys : [];
  return keys
    .map(key => typeof key === 'string' ? [key] : stringList(Array.isArray(key) ? key : record(key)?.columns))
    .filter(columns => columns.length > 0);
}

/** What the function refuses or does not do, taken from the L4 entity. Each item is one more part of the sentence. */
function sentenceWarnings(name: string, family: 'mdm' | 'ddm' | 'tdm', subject: SentenceSubject): string[] {
  const { moduleName, entity, written } = subject;
  const out: string[] = [];
  if (isPlatformRole(family, entity)) {
    if (ROLE_ONLY_READS.has(name)) {
      const users = record(entity.capabilities)?.['locate.users'] !== undefined;
      out.push(users ? `${ROLE_ONLY_NOTE}; ${ROLE_ONLY_USERS_NOTE}` : ROLE_ONLY_NOTE);
    }
    if (name === 'register_createOrAttach') out.push(ATTACH_KEEPS_NOTE);
    if (name === 'locate_users' && loginEmailInModule(entity, moduleName)) {
      out.push(`each item brings loginEmail; a person without the role has no details.${moduleName}`);
    }
  }
  if (family === 'tdm') {
    const touches = (column: string) => written.some(path => path === column || path.startsWith(`${column}.`));
    for (const columns of uniqueKeyColumns(entity)) {
      // The table refuses the row with the database error as it is; nothing translates it.
      if (name === 'create' || columns.some(touches)) out.push(`a row that repeats ${columns.join(', ')} throws an error whose code is 23505`);
    }
  }
  if (family === 'mdm' && name === 'edit_platformFields' && written.some(path => path.split('.').pop() === 'docId')) {
    out.push('a document that another record already holds throws an error whose code is DUPLICATE_RECORD');
  }
  if (family === 'mdm' && name === 'listLinks' && record(entity.capabilities)?.[LIST_CONTACTS_CAPABILITY] !== undefined) {
    out.push(`contacts are not read here: ${LIST_CONTACTS_FUNCTION} reads them`);
  }
  return out;
}

/** Sentence of one port function: the catalog's, plus what the function says beyond its capability. */
export function portSentence(name: string, capability: string, family: 'mdm' | 'ddm' | 'tdm', subject: SentenceSubject): string {
  if (name === ASSIGN_ROLE_FUNCTION) return ASSIGN_ROLE_SENTENCE;
  if (name === LIST_CONTACTS_FUNCTION) return LIST_CONTACTS_SENTENCE;
  const sentence = catalogSentence(capability, family);
  // No catalog sentence stays empty: the caller reports that gap.
  if (!sentence) return sentence;
  const note = capability === 'link.contact' && family === 'mdm' ? [LINK_CONTACT_NOTE] : [];
  return [sentence, ...note, ...sentenceWarnings(name, family, subject)].join(' · ');
}

/** Fails when two functions share a name, or a name is not `functionName` of the capability (second functions excepted). */
export function refusePortFunctionNames(entityId: string, functions: ReadonlyArray<{ capability: string; function: string }>): void {
  const names = new Map<string, string>();
  for (const item of functions) {
    const expected = SECOND_FUNCTIONS.get(item.function) === item.capability ? item.function : functionName(item.capability);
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

/** The clause before the first ` · ` of the catalog sentence. That is where the catalog says what an edit changes. */
function catalogLead(sentence: string): string {
  return sentence.split(' · ')[0] ?? '';
}

/** Lower case, accents removed. Used only to match an L4 phrase to a field name or title. */
function foldToken(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Words of the clause before the first ` · `.
 * A word is a run of letters or digits after `foldToken`. There is no stop-word list.
 */
function phraseWords(phrase: string): Set<string> {
  const lead = phrase.split(' · ')[0] ?? '';
  const words = foldToken(lead).split(/[^a-z0-9]+/u).filter(word => word.length > 0);
  return new Set(words);
}

/**
 * Match rule for `edit.platformFields` (exact):
 * one word of the L4 phrase equals the field's own name (the segment after the last `.`),
 * the whole `title`, or the first word of the `title`.
 * A leaf with no `title` matches only by its own name.
 */
function phraseNamesLeaf(words: ReadonlySet<string>, leaf: PlatformLeaf): boolean {
  const own = leaf.path.split('.').pop() ?? leaf.path;
  if (words.has(foldToken(own))) return true;
  if (typeof leaf.row.title !== 'string' || leaf.row.title.trim() === '') return false;
  const title = foldToken(leaf.row.title.trim());
  if (words.has(title)) return true;
  const first = title.split(/[^a-z0-9]+/u).find(word => word.length > 0) ?? '';
  return first !== '' && words.has(first);
}

/**
 * `edit.platformFields` writes only the platform fields the L4 phrase of this entity names
 * (`details.identification.*` and `details.<subtype>.*` that the record declares).
 * Derived fields stay out. A catalog field the record does not declare stays out.
 * A field in the same group that the phrase does not name stays out.
 * `edit.moduleNamespace` is only `details[<moduleId>]`, plus each field the L4 lists under that namespace.
 */
function editWrites(id: string, moduleName: string, entity: Record<string, unknown>, sentence: string): string[] | null {
  if (id !== 'edit.platformFields' && id !== 'edit.moduleNamespace') return null;
  if (id === 'edit.platformFields') {
    const leaves = platformLeaves(entity, moduleName);
    if (leaves === 'no-record' || leaves.length === 0) {
      throw new Error('agentDefsL1: the record declares no platform field for edit.platformFields');
    }
    const declared = record(entity.capabilities);
    const phrase = declared && typeof declared[id] === 'string' ? declared[id] as string : '';
    const words = phraseWords(phrase);
    const named = leaves.filter(leaf => phraseNamesLeaf(words, leaf));
    // No named field: the function still exists and writes nothing. The caller marks `platformFields`.
    return named.map(leaf => leaf.path);
  }
  const lead = catalogLead(sentence);
  if (!/^Changes only details\[moduleId\]/u.test(lead)) {
    throw new Error(`agentDefsL1 cannot separate edit.moduleNamespace writes from: ${lead}`);
  }
  const writes = [`details[${moduleName}]`];
  const details = record(record(record(entity.record)?.fields)?.details);
  const branch = record(record(details?.fields)?.[moduleName]);
  const fields = record(branch?.fields);
  if (fields) {
    for (const [name, raw] of Object.entries(fields)) {
      if (record(raw)?.derived === true) continue;
      writes.push(`details.${moduleName}.${name}`);
    }
  }
  const writable = writes.filter(item => item.startsWith(`details.${moduleName}.`));
  if (writable.length > 0) return writes;
  // No stored field left. A structured role tag makes this function assign or clear the role.
  const tag = typeof entity.roleTag === 'string' ? entity.roleTag.trim() : '';
  if (!tag) {
    const entityId = typeof entity.entityId === 'string' ? entity.entityId : moduleName;
    throw new Error(`agentDefsL1: edit.moduleNamespace has no writable field and ${entityId} has no roleTag`);
  }
  return [`roleTag:${tag}`];
}

/** `edit.moduleNamespace` with no module field in `writeFields` assigns or clears the role tag. */
function roleTagOnly(entity: Record<string, unknown>, moduleName: string): string[] {
  const tag = typeof entity.roleTag === 'string' ? entity.roleTag.trim() : '';
  if (!tag) {
    const entityId = typeof entity.entityId === 'string' ? entity.entityId : moduleName;
    throw new Error(`agentDefsL1: edit.moduleNamespace has no writable field and ${entityId} has no roleTag`);
  }
  return [`roleTag:${tag}`];
}

/**
 * Fields one write function may change.
 * Without `writeFields`, only `edit_*` (the L4 phrase and the namespace), as before.
 * With `writeFields`, `create` and `update` take every path; `register.createOrAttach` and
 * `edit.platformFields` take the paths outside `details.<module>`; `edit.moduleNamespace`
 * takes the paths under it, or the role tag when there are none.
 */
function writeSelection(
  id: string,
  moduleName: string,
  entity: Record<string, unknown>,
  sentence: string,
  options: PortBuildOptions,
): string[] | null {
  if (!options.writeFields) return editWrites(id, moduleName, entity, sentence);
  if (id === 'create' || id === 'update') return [...options.writeFields];
  const prefix = `details.${moduleName}.`;
  const underModule = (path: string) => path === `details.${moduleName}` || path.startsWith(prefix);
  if (id === 'register.createOrAttach' || id === 'edit.platformFields') {
    return options.writeFields
      .filter(path => !underModule(path))
      .map(path => path.startsWith('details.') ? path.slice('details.'.length) : path);
  }
  if (id === 'edit.moduleNamespace') {
    const namespaced = options.writeFields.filter(underModule);
    if (namespaced.length > 0) return namespaced;
    return roleTagOnly(entity, moduleName);
  }
  return null;
}

function genericGap(entityId: string, capability: string, missing: string, phrase: string, options: PortBuildOptions): GenericSignature {
  const gap: GenericSignature = { entityId, capability, missing };
  if (capability === 'read.mdmRecord' && missing === 'mdmFk') {
    gap.reason = NO_MDM_FK_REASON;
    return gap;
  }
  if (capability === 'edit.platformFields' && missing === 'platformFields') {
    gap.reason = `${PLATFORM_FIELDS_NOTE}: ${phrase}`;
    return attachSource(gap, capability, options);
  }
  if (capability !== 'locate.byText' || missing !== 'searchFields') return gap;
  gap.reason = SEARCH_FIELDS_REASON;
  return attachSource(gap, capability, options);
}

function attachSource(gap: GenericSignature, capability: string, options: PortBuildOptions): GenericSignature {
  if (options.sourceFile) gap.file = options.sourceFile;
  if (!options.sourceText) return gap;
  const at = options.sourceText.indexOf(`"${capability}"`);
  if (at >= 0) gap.line = options.sourceText.slice(0, at).split('\n').length;
  return gap;
}

function entityTypeOf(entity: Record<string, unknown>): string {
  if (typeof entity.subtype === 'string' && entity.subtype) return entity.subtype;
  if (typeof entity.class === 'string' && entity.class) return entity.class;
  return '';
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

export function stateField(entity: Record<string, unknown>): { name: string; values: string[] } | null {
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

/**
 * Paths the `patch` of `transition` may carry, in L4 order and without repeats: every leaf marked
 * `filledBy: "module"` that is not `required: true`, plus the `payload` of the entity transitions.
 * Only paths in `writeFields` (stage 1 says the module writes them), never the state field.
 */
export function transitionPatchFields(
  entity: Record<string, unknown>,
  writeFields: readonly string[],
  stateName: string,
): string[] {
  const written = new Set(writeFields);
  const transitions = Array.isArray(entity.transitions) ? entity.transitions : [];
  const payload = new Set(transitions.flatMap(item => stringList(record(item)?.payload)));
  const paths: string[] = [];
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    if (path === stateName || !written.has(path)) return;
    if ((row.filledBy === 'module' && row.required !== true) || payload.has(path)) paths.push(path);
  });
  return paths;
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
    const to = stringList(row.to);
    if (to.length > 0) field.to = to;
    if (typeof row.min === 'number') field.min = row.min;
    if (typeof row.max === 'number') field.max = row.max;
    if (typeof row.derived === 'boolean') field.derived = row.derived;
    fields.push(field);
  });
  return { fields };
}

function tsOf(row: Record<string, unknown>): string | null {
  const type = row.type;
  const listed = (scalar: string) => row.collection === true
    ? `${scalar.includes('|') ? `(${scalar})` : scalar}[]`
    : scalar;
  if (type === 'string' || type === 'text' || type === 'uuid' || type === 'date' || type === 'datetime' || type === 'timestamp' || type === 'money' || type === 'record') return listed('string');
  if (type === 'number' || type === 'integer') return listed('number');
  if (type === 'boolean') return listed('boolean');
  if (type === 'enum') {
    const values = enumValues(row);
    return values.length > 0 ? listed(values.map(value => JSON.stringify(value)).join(' | ')) : null;
  }
  if (type === 'object' && typeof row.of === 'string') {
    const body = structural(row.of);
    if (!body) return null;
    return row.collection === true ? `${body}[]` : body;
  }
  return null;
}

function structural(typeName: string): string | null {
  const types = record(record(mdm)?.types);
  const body = types ? record(types[typeName]) : null;
  if (!body) return null;
  const parts: string[] = [];
  for (const [name, raw] of Object.entries(body)) {
    const row = record(raw);
    if (!row) return null;
    const type = tsOf(row);
    if (!type) return null;
    parts.push(`${name}${row.required === true ? '' : '?'}: ${type}`);
  }
  return `{ ${parts.join('; ')} }`;
}

function prop(name: string): string {
  return /^[A-Za-z_$][\w$]*$/u.test(name) ? name : JSON.stringify(name);
}

function indexedColumns(entity: Record<string, unknown>): { columns: Array<{ path: string; row: Record<string, unknown> }>; missing: string | null } {
  const columns: Array<{ path: string; row: Record<string, unknown> }> = [];
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    if (row.indexed === true) columns.push({ path, row });
  });
  if (columns.length === 0) return { columns: [], missing: 'indexedColumns' };
  return { columns, missing: null };
}

function whereType(entity: Record<string, unknown>): { type: string; missing: string | null } {
  const indexed = indexedColumns(entity);
  if (indexed.missing) return { type: '', missing: indexed.missing };
  const parts: string[] = [];
  for (const column of indexed.columns) {
    const type = tsOf(column.row);
    if (!type) return { type: '', missing: `type:${column.path}` };
    parts.push(`${prop(column.path)}?: ${type}`);
  }
  return { type: `{ ${parts.join('; ')} }`, missing: null };
}

/** Same indexed columns as `where`. Shape matches `IFindManyInput.orderBy` in the runtime. */
function orderByType(entity: Record<string, unknown>): { type: string; missing: string | null } {
  const indexed = indexedColumns(entity);
  if (indexed.missing) return { type: '', missing: indexed.missing };
  const union = indexed.columns.map(column => JSON.stringify(column.path)).join(' | ');
  return { type: `{ field: ${union}; direction: "asc" | "desc" }`, missing: null };
}

function recordFields(entity: Record<string, unknown>): string[] {
  const names: string[] = [];
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    if (row.type === 'record') names.push(path);
  });
  return names;
}

function fkTargets(entity: Record<string, unknown>, entityId: string): Array<{ field: string; to: string }> {
  const relationships = record(entity.relationships);
  const out: Array<{ field: string; to: string }> = [];
  for (const raw of Object.values(relationships ?? {})) {
    const row = record(raw);
    if (!row || row.mode !== 'fk' || typeof row.via !== 'string' || typeof row.to !== 'string') continue;
    const owns = row.via.startsWith(`${entityId}.`) || row.direction === 'to';
    if (!owns) continue;
    const field = row.via.includes('.') ? row.via.slice(row.via.lastIndexOf('.') + 1) : row.via;
    if (field) out.push({ field, to: row.to });
  }
  return out;
}

interface PlatformLeaf {
  /** Path under `details`, for example `identification.name` or `assetVehicle.plate`. */
  path: string;
  row: Record<string, unknown>;
}

function uncapitalize(value: string): string {
  return value ? value[0].toLowerCase() + value.slice(1) : '';
}

/**
 * Leaves of `details.identification` and of `details.<subtype>`.
 * The module namespace and derived fields stay out. `'no-record'` means the entity has no `record`.
 */
function platformLeaves(entity: Record<string, unknown>, moduleName: string): PlatformLeaf[] | 'no-record' {
  if (!record(entity.record)) return 'no-record';
  const branches = record(record(record(record(entity.record)?.fields)?.details)?.fields);
  if (!branches) return [];
  const subtype = typeof entity.subtype === 'string' ? uncapitalize(entity.subtype) : '';
  const wanted = new Set(['identification']);
  if (subtype && subtype !== moduleName) wanted.add(subtype);
  const leaves: PlatformLeaf[] = [];
  for (const [branch, raw] of Object.entries(branches)) {
    if (!wanted.has(branch)) continue;
    walkFields(record(record(raw)?.fields), branch, (path, row) => {
      if (row.derived === true) return;
      leaves.push({ path, row });
    });
  }
  return leaves;
}

/**
 * Leaves for the `writeFields` path. A branch marked `owner: 'platform'` is writable.
 * A branch with no `owner` still uses identification and the subtype: the port fixtures
 * that predate `owner` do not declare it, and those files stay outside this change.
 * Any other `owner` stays out. Derived fields stay out.
 */
function platformWriteLeaves(entity: Record<string, unknown>, moduleName: string): PlatformLeaf[] | 'no-record' {
  if (!record(entity.record)) return 'no-record';
  const branches = record(record(record(record(entity.record)?.fields)?.details)?.fields);
  if (!branches) return [];
  const subtype = typeof entity.subtype === 'string' ? uncapitalize(entity.subtype) : '';
  const unmarked = new Set(['identification']);
  if (subtype && subtype !== moduleName) unmarked.add(subtype);
  const leaves: PlatformLeaf[] = [];
  for (const [branch, raw] of Object.entries(branches)) {
    const body = record(raw);
    const owner = body?.owner;
    const accepted = owner === 'platform' || (owner === undefined && unmarked.has(branch));
    if (!accepted) continue;
    walkFields(record(body?.fields), branch, (path, row) => {
      if (row.derived === true) return;
      leaves.push({ path, row });
    });
  }
  return leaves;
}

function leafType(row: Record<string, unknown>, path: string): string {
  const type = tsOf(row);
  if (!type) throw new Error(`agentDefsL1 cannot type the platform field ${path}`);
  return type;
}

/** An optional stored leaf can be cleared. A required or derived leaf cannot. */
function nullOnOptional(row: Record<string, unknown>, type: string): string {
  if (row.required === true || row.derived === true) return type;
  return `${type} | null`;
}

/**
 * One TypeScript object.
 * `leafOptional` makes every leaf optional and nullable (an edit patch).
 * `markUnrequired` puts `?` only on a leaf that is not `required: true` (a register body). Nested objects stay required.
 */
function nestedObject(leaves: readonly PlatformLeaf[], leafOptional: boolean, markUnrequired = false): string {
  const root = new Map<string, { type: string | null; row: Record<string, unknown> | null; children: PlatformLeaf[] }>();
  for (const leaf of leaves) {
    const dot = leaf.path.indexOf('.');
    const head = dot < 0 ? leaf.path : leaf.path.slice(0, dot);
    const rest = dot < 0 ? '' : leaf.path.slice(dot + 1);
    let node = root.get(head);
    if (!node) {
      node = { type: null, row: null, children: [] };
      root.set(head, node);
    }
    if (!rest) {
      node.type = leafType(leaf.row, leaf.path);
      node.row = leaf.row;
    } else node.children.push({ path: rest, row: leaf.row });
  }
  const parts: string[] = [];
  for (const [name, node] of root) {
    const type = node.children.length > 0 ? nestedObject(node.children, leafOptional, markUnrequired) : node.type;
    if (!type) throw new Error(`agentDefsL1 cannot type the platform field ${name}`);
    const leaf = node.children.length === 0;
    const shown = leafOptional && leaf && node.row ? nullOnOptional(node.row, type) : type;
    const optional = leafOptional || (markUnrequired && leaf && node.row?.required !== true);
    parts.push(`${prop(name)}${optional ? '?' : ''}: ${shown}`);
  }
  return `{ ${parts.join('; ')} }`;
}

function documentParam(): PortParam {
  const docType = record(record(record(record(mdm)?.groups)?.identification)?.fields)?.docType;
  const docValues = record(docType) ? enumValues(record(docType) as Record<string, unknown>) : [];
  if (docValues.length === 0) throw new Error('agentDefsL1 cannot read the catalog document type');
  const union = docValues.map(value => JSON.stringify(value)).join(' | ');
  return { name: 'document', type: `{ docType: ${union}; docId: string }`, optional: true };
}

/**
 * The catalog document is a parameter only when this record declares it:
 * a `docType`, `docId` or `document` field, or the `person` branch (that branch is where the person document lives).
 */
function declaresDocument(entity: Record<string, unknown>): boolean {
  const branches = record(record(record(record(entity.record)?.fields)?.details)?.fields);
  if (branches && Object.prototype.hasOwnProperty.call(branches, 'person')) return true;
  let found = false;
  walkFields(record(record(entity.record)?.fields), '', (path) => {
    const leaf = path.split('.').pop() ?? path;
    if (leaf === 'docType' || leaf === 'docId' || leaf === 'document') found = true;
  });
  return found;
}

/** Required platform leaves, one parameter per branch, plus the optional catalog document when the record declares one. */
function registerParams(leaves: readonly PlatformLeaf[], entity: Record<string, unknown>): PortParam[] {
  const required = leaves.filter(leaf => leaf.row.required === true);
  const branches = new Map<string, PlatformLeaf[]>();
  for (const leaf of required) {
    const head = leaf.path.split('.')[0] ?? leaf.path;
    const group = branches.get(head) ?? [];
    group.push(leaf);
    branches.set(head, group);
  }
  const params: PortParam[] = [];
  for (const [name, group] of branches) {
    const body = group.map(leaf => ({ ...leaf, path: leaf.path.slice(name.length + 1) }));
    params.push({ name, type: nestedObject(body, false) });
  }
  if (declaresDocument(entity)) params.push(documentParam());
  return params;
}

/** Register parameters taken from `writeFields`, one object per platform branch. */
function paramsFromPlatformWrites(
  writes: readonly string[],
  entity: Record<string, unknown>,
  moduleName: string,
): { params: PortParam[]; missing: string | null } {
  const leaves = platformWriteLeaves(entity, moduleName);
  if (leaves === 'no-record') return { params: [], missing: null };
  const byPath = new Map(leaves.map(leaf => [leaf.path, leaf]));
  const branches = new Map<string, PlatformLeaf[]>();
  for (const write of writes) {
    const leaf = byPath.get(write);
    if (!leaf || !tsOf(leaf.row)) return { params: [], missing: `writeType:${write}` };
    const head = leaf.path.split('.')[0] ?? leaf.path;
    const group = branches.get(head) ?? [];
    group.push(leaf);
    branches.set(head, group);
  }
  const params: PortParam[] = [];
  for (const [name, group] of branches) {
    const body = group.map(leaf => ({ ...leaf, path: leaf.path.slice(name.length + 1) }));
    params.push({ name, type: nestedObject(body, false, true) });
  }
  return { params, missing: null };
}

function platformPatch(writes: readonly string[], entity: Record<string, unknown>, moduleName: string): { type: string; missing: string | null } {
  if (writes.length === 0) return { type: 'Record<string, never>', missing: 'platformFields' };
  const leaves = platformWriteLeaves(entity, moduleName);
  if (leaves === 'no-record') return { type: '', missing: 'platformFields' };
  const byPath = new Map(leaves.map(leaf => [leaf.path, leaf]));
  const chosen: PlatformLeaf[] = [];
  for (const write of writes) {
    const leaf = byPath.get(write);
    if (!leaf) return { type: '', missing: `writeType:${write}` };
    chosen.push(leaf);
  }
  return { type: nestedObject(chosen, true), missing: null };
}

/** A `collection` is a list. `fields` without `collection`, or `type: 'object'`, is an object. */
function compoundKind(row: Record<string, unknown>): 'list' | 'object' | null {
  if (row.collection === true) return 'list';
  const hasFields = !!row.fields && typeof row.fields === 'object';
  if (hasFields || row.type === 'object') return 'object';
  return null;
}

/**
 * One property per module field named in `writes`; a list or object is one model-typed property.
 * `patch`: every property may be absent and an optional one may be cleared with `null`.
 * `create`: what the L4 marks `required: true` is required, and nothing is `null`.
 */
function namespaceFields(
  writes: readonly string[],
  moduleName: string,
  entity: Record<string, unknown>,
  mode: 'patch' | 'create',
): { parts: string[]; missing: string | null } {
  const details = record(record(record(entity.record)?.fields)?.details);
  const branch = record(record(details?.fields)?.[moduleName]);
  const fields = record(branch?.fields);
  const prefix = `details.${moduleName}.`;
  const parts: string[] = [];
  const grouped = new Set<string>();
  const property = (name: string, row: Record<string, unknown>, type: string) => mode === 'patch'
    ? `${prop(name)}?: ${nullOnOptional(row, type)}`
    : `${prop(name)}${row.required === true ? '' : '?'}: ${type}`;
  for (const write of writes) {
    if (!write.startsWith(prefix)) continue;
    const name = write.slice(prefix.length);
    const segment = name.split('.')[0] ?? name;
    const head = fields ? record(fields[segment]) : null;
    if (!head) return { parts, missing: `namespace:${segment}` };
    if (compoundKind(head)) {
      if (grouped.has(segment)) continue;
      grouped.add(segment);
      parts.push(property(segment, head, `NonNullable<Row['details']['${moduleName}']>['${segment}']`));
      continue;
    }
    const row = name === segment ? head : (fields ? record(fields[name]) : null);
    if (!row) return { parts, missing: `namespace:${name}` };
    const type = tsOf(row);
    if (!type) return { parts, missing: `type:${write}` };
    parts.push(property(name, row, type));
  }
  return { parts, missing: parts.length === 0 ? 'namespaceFields' : null };
}

function namespacePatch(writes: readonly string[], moduleName: string, entity: Record<string, unknown>): { type: string; missing: string | null } {
  const { parts, missing } = namespaceFields(writes, moduleName, entity, 'patch');
  if (missing) return { type: '', missing };
  return { type: `{ details: { ${prop(moduleName)}?: { ${parts.join('; ')} } } }`, missing: null };
}

/**
 * `assign_role`, the second function of `edit.moduleNamespace`. Only for a role (`roleTag`) with a writable
 * module field and no `register.*`: there the person is picked among those that exist, and no other function
 * gives the role. `null` otherwise, also when the fields cannot be typed (the edit already reports that gap).
 */
function assignRole(
  moduleName: string,
  entity: Record<string, unknown>,
  family: 'mdm' | 'ddm' | 'tdm',
  declaredIds: readonly string[],
  writes: readonly string[],
): PortFunction | null {
  const tag = typeof entity.roleTag === 'string' ? entity.roleTag.trim() : '';
  if (family !== 'mdm' || !tag || declaredIds.some(id => id.startsWith('register.'))) return null;
  const { parts, missing } = namespaceFields(writes, moduleName, entity, 'create');
  if (missing) return null;
  return {
    capability: ASSIGN_ROLE_CAPABILITY,
    function: ASSIGN_ROLE_FUNCTION,
    description: ASSIGN_ROLE_SENTENCE,
    params: [{ name: 'mdmId', type: 'string' }, { name: 'fields', type: `{ ${parts.join('; ')} }` }],
    returns: 'Row',
    writes: [...writes],
  };
}

/** The contact type is a choice, never guessed from the value. The options are the ones of the platform contact record. */
function contactTypeParam(): PortParam {
  const channel = record(record(record(mdm)?.subtypes)?.ContactChannel);
  const contactType = record(record(channel?.fields)?.contactType);
  const values = contactType ? enumValues(contactType) : [];
  if (!values.includes('Phone')) throw new Error('agentDefsL1 cannot read the catalog contact type');
  return { name: 'contactType', type: values.map(value => JSON.stringify(value)).join(' | '), optional: true, default: 'Phone' };
}

/** `list_contacts`, the second function of `link.contact`: the record summary of a contact has no type. */
function listContacts(): PortFunction {
  const { type } = contactTypeParam();
  return {
    capability: LIST_CONTACTS_CAPABILITY,
    function: LIST_CONTACTS_FUNCTION,
    description: LIST_CONTACTS_SENTENCE,
    params: [{ name: 'mdmIds', type: 'string[]' }],
    returns: `Array<{ ownerId: string; mdmId: string; contactType: ${type}; value: string }>`,
  };
}

const PLACEHOLDER_TYPES = new Set(['Where', 'OrderBy', 'SearchFields', 'ForeignKey', 'Status', 'MdmField', 'MdmRecord', 'PlatformPatch', 'NamespacePatch']);

/** `derived` paths. Top-level ones can stay an `Omit`. A nested one needs a written type, because `Omit` does not reach inside an object. */
function derivedPaths(entity: Record<string, unknown>): { top: string[]; nested: string[] } {
  const top: string[] = [];
  const nested: string[] = [];
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    if (row.derived !== true) return;
    (path.includes('.') ? nested : top).push(path);
  });
  return { top, nested };
}

interface DerivedGroup {
  keys: string[];
  children: Map<string, DerivedGroup>;
}

/** `Omit` of each nested `derived` field. `Omit<Row, …>` does not reach inside an object, so each parent is omitted on its own. */
function nestedDerivedOmit(paths: readonly string[]): string {
  const root: DerivedGroup = { keys: [], children: new Map() };
  for (const path of paths) {
    const parts = path.split('.');
    let node = root;
    for (let index = 0; index < parts.length - 1; index += 1) {
      const part = parts[index] ?? '';
      let child = node.children.get(part);
      if (!child) {
        child = { keys: [], children: new Map() };
        node.children.set(part, child);
      }
      node = child;
    }
    node.keys.push(parts[parts.length - 1] ?? path);
  }
  const render = (group: DerivedGroup, access: string): string => {
    const parts: string[] = [];
    for (const [name, child] of group.children) {
      const next = `${access}[${JSON.stringify(name)}]`;
      const deeper = child.children.size > 0 ? render(child, next) : '';
      const omitted = child.keys.length > 0
        ? `Omit<${next}, ${child.keys.map(key => JSON.stringify(key)).join(' | ')}>`
        : '';
      const type = omitted && deeper ? `${omitted} & ${deeper}` : omitted || deeper;
      parts.push(`${prop(name)}: ${type}`);
    }
    return `{ ${parts.join('; ')} }`;
  };
  return render(root, 'Row');
}

interface PatchNode {
  type: string | null;
  nullable: boolean;
  children: Map<string, PatchNode>;
}

/** Patch of `update`: every leaf may be absent. Only an optional L4 leaf is `T | null`. Derived leaves stay out. */
function updatePatchType(entity: Record<string, unknown>): string {
  const root = new Map<string, PatchNode>();
  let leaves = 0;
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    if (row.derived === true) return;
    if (row.type === 'object' && typeof row.of !== 'string') return;
    const type = tsOf(row) ?? 'unknown';
    leaves += 1;
    const parts = path.split('.');
    let map = root;
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index] ?? '';
      let node = map.get(part);
      if (!node) {
        node = { type: null, nullable: false, children: new Map() };
        map.set(part, node);
      }
      if (index === parts.length - 1) {
        node.type = type;
        node.nullable = row.required !== true;
      } else {
        map = node.children;
      }
    }
  });
  if (leaves === 0) return 'Record<string, never>';
  const render = (nodes: Map<string, PatchNode>): string => {
    const parts: string[] = [];
    for (const [name, node] of nodes) {
      const inner = node.children.size > 0 ? render(node.children) : node.type;
      if (!inner) continue;
      const typed = node.children.size > 0 || !node.nullable ? inner : `${inner} | null`;
      parts.push(`${prop(name)}?: ${typed}`);
    }
    return `{ ${parts.join('; ')} }`;
  };
  return render(root);
}

/**
 * Type of the given record paths. A patch makes every leaf optional; only an optional leaf is `T | null`.
 * Reached only from `create` and `update` when `writeFields` is set, so a path that is not a field
 * is a declared gap instead of a throw.
 */
function objectTypeFromPaths(
  entity: Record<string, unknown>,
  paths: readonly string[],
  patch: boolean,
): { type: string; missing: string | null } {
  const rows = new Map<string, Record<string, unknown>>();
  walkFields(record(record(entity.record)?.fields), '', (path, row) => {
    rows.set(path, row);
  });
  if (paths.length === 0) return { type: 'Record<string, never>', missing: null };
  const root = new Map<string, PatchNode>();
  for (const path of paths) {
    const row = rows.get(path);
    if (!row) return { type: '', missing: `writeType:${path}` };
    const type = tsOf(row) ?? 'unknown';
    const parts = path.split('.');
    let map = root;
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index] ?? '';
      let node = map.get(part);
      if (!node) {
        node = { type: null, nullable: false, children: new Map() };
        map.set(part, node);
      }
      if (index === parts.length - 1) {
        node.type = type;
        node.nullable = row.required !== true;
      } else {
        map = node.children;
      }
    }
  }
  const render = (nodes: Map<string, PatchNode>): string => {
    const parts: string[] = [];
    for (const [name, node] of nodes) {
      const inner = node.children.size > 0 ? render(node.children) : node.type;
      if (!inner) continue;
      if (patch) {
        const typed = node.children.size > 0 || !node.nullable ? inner : `${inner} | null`;
        parts.push(`${prop(name)}?: ${typed}`);
      } else if (node.children.size > 0) {
        parts.push(`${prop(name)}: ${inner}`);
      } else {
        parts.push(`${prop(name)}${node.nullable ? '?' : ''}: ${inner}`);
      }
    }
    return `{ ${parts.join('; ')} }`;
  };
  return { type: render(root), missing: null };
}

function applyWritableRecord(params: PortParam[], entity: Record<string, unknown>): void {
  const writesRow = params.some(item => item.type === 'Row');
  if (writesRow) {
    const derived = derivedPaths(entity);
    if (derived.top.length > 0 || derived.nested.length > 0) {
      let type = derived.top.length > 0
        ? `Omit<Row, ${derived.top.map(name => JSON.stringify(name)).join(' | ')}>`
        : 'Row';
      if (derived.nested.length > 0) type = `${type} & ${nestedDerivedOmit(derived.nested)}`;
      for (const item of params) {
        if (item.type === 'Row') item.type = type;
      }
    }
  }
  if (params.some(item => item.type === 'Partial<Row>')) {
    const patch = updatePatchType(entity);
    for (const item of params) {
      if (item.type === 'Partial<Row>') item.type = patch;
    }
  }
}

function seal(params: PortParam[], returns: string, missing: string | null): { params: PortParam[]; returns: string; missing: string | null } {
  return {
    params: params.map(item => PLACEHOLDER_TYPES.has(item.type) ? { ...item, type: 'string' } : item),
    returns: PLACEHOLDER_TYPES.has(returns) ? 'string' : returns,
    missing,
  };
}

function familiesOf(entities: readonly Record<string, unknown>[] | undefined): Map<string, 'mdm' | 'ddm' | 'tdm'> | null {
  if (!entities) return null;
  const families = new Map<string, 'mdm' | 'ddm' | 'tdm'>();
  for (const entity of entities) {
    const id = typeof entity.entityId === 'string' ? entity.entityId : '';
    if (id) families.set(id, familyOf(entity));
  }
  return families;
}

function signatureOf(
  id: string,
  entity: Record<string, unknown>,
  entityId: string,
  moduleName: string,
  family: 'mdm' | 'ddm' | 'tdm',
  families: Map<string, 'mdm' | 'ddm' | 'tdm'> | null,
  options: PortBuildOptions,
): { params: PortParam[]; returns: string; missing: string | null } {
  const signature = catalogSignature(family, id);
  if (!signature) return seal([], '', 'signature');
  const params = catalogMethodParams(family, id) ?? [];
  if (!options.writeFields) applyWritableRecord(params, entity);
  let returns = signature.returns;
  const setType = (name: string, type: string) => {
    const param = params.find(item => item.name === name);
    if (param) param.type = type;
  };
  if (options.writeFields && (id === 'create' || id === 'update')) {
    const writes = writeSelection(id, moduleName, entity, '', options) ?? [];
    const typed = objectTypeFromPaths(entity, writes, id === 'update');
    if (typed.missing) return seal(params, returns, typed.missing);
    setType(id === 'create' ? 'record' : 'patch', typed.type);
  }
  if (params.some(item => item.type === 'Where')) {
    const where = whereType(entity);
    if (where.missing) return seal(params, returns, where.missing);
    setType('where', where.type);
  }
  if (params.some(item => item.type === 'OrderBy')) {
    const order = orderByType(entity);
    if (order.missing) return seal(params, returns, order.missing);
    setType('orderBy', order.type);
  }
  if (id === 'listByForeignKey') {
    const keys = recordFields(entity);
    if (keys.length === 0) return seal(params, returns, 'foreignKey');
    setType('field', keys.map(key => JSON.stringify(key)).join(' | '));
  }
  if (id === 'locate.byText') {
    const fields = searchFields(entity);
    if (!fields) {
      const text = params.filter(item => item.name === 'text');
      return seal(text.length > 0 ? text : [{ name: 'text', type: 'string' }], 'Row[]', 'searchFields');
    }
    setType('fields', fields.map(field => JSON.stringify(field)).join(' | '));
  }
  if (id === 'transition') {
    const state = stateField(entity);
    const writes = state && options.writeFields ? transitionPatchFields(entity, options.writeFields, state.name) : [];
    const patchAt = params.findIndex(item => item.name === 'patch');
    // On the stages path `patch` names only the fields of the move: with none, the function has no `patch`.
    if (options.writeFields && patchAt >= 0 && writes.length === 0) params.splice(patchAt, 1);
    if (!state) return seal(params, returns, 'stateField');
    setType('status', state.values.map(value => JSON.stringify(value)).join(' | '));
    if (patchAt >= 0 && writes.length > 0) {
      const typed = objectTypeFromPaths(entity, writes, true);
      if (typed.missing) return seal(params, returns, typed.missing);
      setType('patch', typed.type);
    }
  }
  if (id === 'link.contact') params.push(contactTypeParam());
  if (id === 'read.mdmRecord') {
    const links = fkTargets(entity, entityId);
    const mdmLinks: Array<{ field: string; to: string }> = [];
    for (const link of links) {
      const targetFamily = families?.get(link.to);
      if (!targetFamily) {
        throw new Error(`agentDefsL1 cannot tell the family of ${link.to}: it is not an entity of this module`);
      }
      if (targetFamily === 'mdm') mdmLinks.push(link);
    }
    if (mdmLinks.length === 0) return { params: [], returns: 'null', missing: 'mdmFk' };
    const fields = [...new Set(mdmLinks.map(link => link.field))];
    const targets = [...new Set(mdmLinks.map(link => link.to))];
    const record = `${targets.map(target => `${target}Record`).join(' | ')} | null`;
    if (fields.length === 1) return { params: [{ name: fields[0], type: 'string' }], returns: record, missing: null };
    return {
      params: [
        { name: 'field', type: fields.map(field => JSON.stringify(field)).join(' | ') },
        { name: 'value', type: 'string' },
      ],
      returns: record,
      missing: null,
    };
  }
  if (options.writeFields && id === 'register.createOrAttach') {
    const writes = writeSelection(id, moduleName, entity, '', options) ?? [];
    const written = paramsFromPlatformWrites(writes, entity, moduleName);
    return { params: written.params, returns, missing: written.missing };
  }
  if (options.writeFields && (id === 'edit.platformFields' || id === 'edit.moduleNamespace')) {
    const writes = writeSelection(id, moduleName, entity, '', options);
    if (!writes) return seal(params, returns, 'writes');
    if (writes.some(item => item.startsWith('roleTag:'))) {
      return {
        params: [{ name: 'mdmId', type: 'string' }, { name: 'assign', type: 'boolean' }],
        returns,
        missing: null,
      };
    }
    const directed = id === 'edit.platformFields' ? platformPatch(writes, entity, moduleName) : namespacePatch(writes, moduleName, entity);
    if (directed.type) setType('patch', directed.type);
    if (directed.missing) return seal(params, returns, directed.missing);
    return seal(params, returns, null);
  }
  if (id === 'register.createOrAttach') {
    const leaves = platformLeaves(entity, moduleName);
    if (leaves === 'no-record') return seal(params, returns, null);
    if (leaves.length === 0) throw new Error('agentDefsL1: the record declares no platform field for register.createOrAttach');
    return { params: registerParams(leaves, entity), returns, missing: null };
  }
  if (id === 'edit.platformFields' || id === 'edit.moduleNamespace') {
    const writes = editWrites(id, moduleName, entity, CATALOGS.mdm.get(id)?.sentence ?? '');
    if (!writes) return seal(params, returns, 'writes');
    if (writes.some(item => item.startsWith('roleTag:'))) {
      return {
        params: [{ name: 'mdmId', type: 'string' }, { name: 'assign', type: 'boolean' }],
        returns,
        missing: null,
      };
    }
    const patch = id === 'edit.platformFields' ? platformPatch(writes, entity, moduleName) : namespacePatch(writes, moduleName, entity);
    if (patch.type) setType('patch', patch.type);
    if (patch.missing) return seal(params, returns, patch.missing);
  }
  if (id === 'locate.users' && isPlatformRole(family, entity) && loginEmailInModule(entity, moduleName)) {
    returns = returns.replace('items: Row[]', 'items: Array<Row & { loginEmail?: string }>');
  }
  return seal(params, returns, null);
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
    const signature = signatureOf(id, entity, entityId, moduleName, family, familiesOf(options.entities), options);
    const phrase = declared && typeof declared[id] === 'string' ? declared[id] as string : '';
    const description = id === 'link.contact' && family === 'mdm' ? `${phrase} · ${LINK_CONTACT_NOTE}` : phrase;
    if (signature.missing) genericSignatures.push(genericGap(entityId, id, signature.missing, phrase, options));
    const fn: PortFunction = {
      capability: id,
      function: functionName(id),
      description,
      params: signature.params,
      returns: signature.returns,
    };
    if (id === 'locate.byText' && signature.missing === 'searchFields') fn.missingFromL4 = ['searchFields'];
    if (id === 'read.mdmRecord' && signature.missing === 'mdmFk') fn.missingFromL4 = [NO_MDM_FK_REASON];
    if (id === 'edit.platformFields' && signature.missing === 'platformFields') fn.missingFromL4 = ['platformFields'];
    const writes = writeSelection(id, moduleName, entity, found?.hit.sentence ?? '', options);
    if (writes) fn.writes = writes;
    const missingCatalog: string[] = [];
    // The catalog names attachRole. It does not name a way to clear the role (`assign: false`).
    if (writes?.some(item => item.startsWith('roleTag:'))) missingCatalog.push('removeRole');
    if (missingCatalog.length > 0) fn.missingFromCatalog = missingCatalog;
    functions.push(fn);
    if (id === ASSIGN_ROLE_CAPABILITY && writes) {
      const assign = assignRole(moduleName, entity, family, ids, writes);
      if (assign) functions.push(assign);
    }
    if (id === LIST_CONTACTS_CAPABILITY && family === 'mdm') functions.push(listContacts());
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
