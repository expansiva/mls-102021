/// <mls fileReference="_102021_/l2/helpers/l1Defs/disclosure.ts" enhancement="_blank"/>

/**
 * The one disclosure rule for a projected path (t1_10 r2, d1_63), read by the D1 controller plan
 * (controllers60) and by the M1 request service (emit.ts) through `nodeDisclosure`. Every entity path rule lives in
 * `pathDisclosure`.
 */

export interface DisclosureGrant {
  disclosure: string;
  /** `Entity.path` entries. `Entity` alone is the whole record. */
  allowedFields: readonly string[];
  /** Entities the grant is about. Empty: the grant is about every entity of the route. */
  entityRefs: readonly string[];
  /** Actor the grant belongs to. Absent: every such grant is the same single actor. */
  actorRef?: string;
}

/** `disclosed`; `carrier` = a grant names a sub-path of it (the container is not released); `blocked`. */
export type PathDisclosure = 'disclosed' | 'carrier' | 'blocked';

/** Grants that speak for one entity's output: `entityRefs` names it, or the grant has no `entityRefs`. */
export function coveringGrants<T extends DisclosureGrant>(grants: readonly T[], entity: string): T[] {
  return grants.filter(grant => grant.entityRefs.length === 0 || grant.entityRefs.includes(entity));
}

/**
 * Covering grants are grouped by `actorRef` (absent is one actor). Inside an actor a path leaves
 * only when every grant of that actor discloses it. Across actors the path is `disclosed` when
 * some actor discloses it, `carrier` when none does and some actor holds it as a container, else
 * `blocked`. An actor with no grant on the entity is not in the group and does not block.
 * `fullRecord` discloses all; `fieldsOnly`/`summaryOnly` the `<entity>.` allowed fields and what
 * is under them; any other mode nothing.
 * The entity's system paths (primary key and declared concurrency field) leave with any covering
 * grant. They are not business data, so `allowedFields` does not have to name them. A grant that
 * does not cover the entity still discloses nothing.
 */
export function pathDisclosure(
  grants: readonly DisclosureGrant[],
  entity: string,
  path: string,
  entityDefinition?: unknown,
): PathDisclosure {
  const covering = coveringGrants(grants, entity);
  if (covering.length === 0) return 'blocked';
  if (systemFieldPaths(entityDefinition).includes(path)) return 'disclosed';
  let carrier = false;
  for (const group of grantsByActor(covering).values()) {
    const verdict = actorPathDisclosure(group, entity, path);
    if (verdict === 'disclosed') return 'disclosed';
    if (verdict === 'carrier') carrier = true;
  }
  return carrier ? 'carrier' : 'blocked';
}

/**
 * One projected contract path, classified by what it is in the ontology (d1_63). Both the D1 plan (controllers60) and
 * the M1 request service take them from the request tree of the def (`requestTree.ts` `outputViews`, d1_61).
 * - `entity`: a field of `entity` at the ontology `path` (direct, mapped, a field of an N:1 entity, or a field of a
 *   nested relation, whose `entity` is the related one). Checked by `pathDisclosure`.
 * - `computed`: a readonly value that is no ontology path of `entity`, the entity that owns the output. `entity` is
 *   empty for an aggregate no entity owns (d1_65).
 * - `paging`: a paging key of a list page. Not entity data.
 */
export type DisclosureNode =
  | { kind: 'entity'; field: string; entity: string; path: string }
  | { kind: 'computed'; field: string; entity: string }
  | { kind: 'paging'; field: string };

/**
 * The nodes of one output. A view of the request tree (`requestTree.ts` `outputViews`, d1_61) carries them; a def
 * written before the tree (`outputs`) has none, and each path is read as a path of its entity.
 */
export function outputNodes(output: { entity: string; fields: readonly string[]; disclosure?: readonly DisclosureNode[] }): DisclosureNode[] {
  return output.disclosure
    ? [...output.disclosure]
    : output.fields.map(field => ({ kind: 'entity' as const, field, entity: output.entity, path: field }));
}

/** `computed`: a calculated value without a `fullRecord` grant of its entity (`COMPUTED_NOT_DISCLOSED`). */
export type NodeDisclosure = PathDisclosure | 'computed';

/**
 * The one rule for a classified path. An entity path goes through `pathDisclosure` on its ontology path. A paging key
 * leaves. A calculated value leaves when some actor's grants on its entity are all `fullRecord`, and there is one:
 * an aggregate of records may reveal what the fields do not, so it is closed by default. An actor with no grant
 * on the entity does not block the others.
 */
export function nodeDisclosure(
  grants: readonly DisclosureGrant[],
  node: DisclosureNode,
  entityDefinition: (entity: string) => unknown,
): NodeDisclosure {
  if (node.kind === 'paging') return 'disclosed';
  if (node.kind === 'entity') return pathDisclosure(grants, node.entity, node.path, entityDefinition(node.entity));
  // d1_65: an aggregate no entity owns has no entity field to check. It leaves to whoever holds the route authority
  // (`grants` are the grants of the route), and is closed without one, or when a grant has no declared mode (an
  // undeclared grant read as `{}`). Alpha risk: a count or a sum may reveal records whose fields the actor does not
  // see; the L4 reviewer chooses the page grants.
  if (!node.entity) return grants.length > 0 && grants.every(grant => DECLARED_MODES.includes(grant.disclosure)) ? 'disclosed' : 'computed';
  const covering = coveringGrants(grants, node.entity);
  for (const group of grantsByActor(covering).values()) {
    if (group.every(grant => grant.disclosure === 'fullRecord')) return 'disclosed';
  }
  return 'computed';
}

/** Absent `actorRef` is one actor. Callers that pass the whole grant keep its actor. */
function grantsByActor(grants: readonly DisclosureGrant[]): Map<string, DisclosureGrant[]> {
  const groups = new Map<string, DisclosureGrant[]>();
  for (const grant of grants) {
    const key = grant.actorRef ?? '';
    const group = groups.get(key);
    if (group) group.push(grant);
    else groups.set(key, [grant]);
  }
  return groups;
}

/** Today's rule, for the grants of one actor. */
function actorPathDisclosure(grants: readonly DisclosureGrant[], entity: string, path: string): PathDisclosure {
  const refusing = grants.filter(grant => !grantDiscloses(grant, entity, path));
  if (refusing.length === 0) return 'disclosed';
  return refusing.every(grant => allowedOf(grant, entity).some(item => item.startsWith(`${path}.`))) ? 'carrier' : 'blocked';
}

/**
 * Primary key and concurrency field of one entity, for a domain def or an ontology entity.
 * The identity is the derived `uuid`, else the first derived field; the concurrency field is the
 * single other derived integer or number. A field that is not marked is not included. Not a name list.
 * `domainOptional` reads these two; it does not keep a second copy of the marks.
 */
export function systemIdentity(entityDefinition: unknown): string {
  const fields = markedFields(entityDefinition);
  const uuid = fields.find(field => field.derived && field.type === 'uuid');
  const identity = uuid ?? fields.find(field => field.derived);
  return identity && isIdent(identity.name) ? identity.name : '';
}

/** The single other derived integer or number, or '' when the entity does not declare exactly one. */
export function systemVersion(entityDefinition: unknown, identity: string): string {
  const versions = markedFields(entityDefinition).filter(field => field.derived && field.name !== identity && (field.type === 'integer' || field.type === 'number'));
  return versions.length === 1 && isIdent(versions[0].name) ? versions[0].name : '';
}

export function systemFieldPaths(entityDefinition: unknown): string[] {
  const identity = systemIdentity(entityDefinition);
  return [identity, systemVersion(entityDefinition, identity)].filter(name => name.length > 0);
}

interface MarkedField {
  name: string;
  type: string;
  derived: boolean;
}

function markedFields(entityDefinition: unknown): MarkedField[] {
  const data = recordData(entityDefinition);
  if (!data) return [];
  if (Array.isArray(data.fields)) {
    return data.fields.filter(isRecord).map(field => ({
      name: typeof field.name === 'string' ? field.name : '',
      type: typeof field.type === 'string' ? field.type : '',
      derived: field.derived === true,
    })).filter(field => field.name.length > 0 && !field.name.includes('.'));
  }
  const record = isRecord(data.record) ? data.record : data;
  const map = isRecord(record.fields) ? record.fields : null;
  if (!map) return [];
  return Object.entries(map).filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1])).map(([name, field]) => ({
    name,
    type: typeof field.type === 'string' ? field.type : '',
    derived: field.derived === true,
  })).filter(field => field.name.length > 0 && !field.name.includes('.'));
}

function recordData(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  return isRecord(value.data) ? value.data : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIdent(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
}

/** The disclosure modes a grant may declare. */
const DECLARED_MODES: readonly string[] = ['fullRecord', 'fieldsOnly', 'summaryOnly', 'aggregateOnly'];

/** True when the ontology marks the entity as an aggregate: a capability id that starts with `aggregate.`. */
export function entityDeclaresAggregate(entityDefinition: unknown): boolean {
  const data = recordData(entityDefinition);
  if (!data) return false;
  const capabilities = isRecord(data.capabilities) ? data.capabilities : null;
  if (!capabilities) return false;
  return Object.keys(capabilities).some(id => id.startsWith('aggregate.'));
}

function grantDiscloses(grant: DisclosureGrant, entity: string, path: string): boolean {
  if (grant.disclosure === 'fullRecord') return true;
  if (grant.disclosure !== 'fieldsOnly' && grant.disclosure !== 'summaryOnly') return false;
  return allowedOf(grant, entity).some(item => item === '' || item === path || path.startsWith(`${item}.`));
}

/** Allowed fields relative to the entity; `''` is the whole record. */
function allowedOf(grant: DisclosureGrant, entity: string): string[] {
  const prefix = `${entity}.`;
  const out: string[] = [];
  for (const item of grant.allowedFields) {
    if (item === entity) out.push('');
    else if (entity && item.startsWith(prefix)) out.push(item.slice(prefix.length));
  }
  return out;
}

export interface DenialGrant {
  grantId: string;
  entityRefs: readonly string[];
  allowedFields?: readonly string[];
  deniedFields?: readonly string[];
}

/**
 * `fieldsOnly` read as an explicit allow-list. No `deniedFields`: `allowedFields` as declared.
 * With denials, each `entityRefs` entry is walked on `record.fields` (tree order, no repeats).
 * A ref under a denial drops; an ancestor is replaced by its children; the bare entity never
 * stays (it becomes its first-level fields). A denial of the entity drops it. No `record.fields` throws.
 */
export function resolveAllowedFields(grant: DenialGrant, entities: Record<string, unknown>): string[] {
  const denied = grant.deniedFields ?? [];
  if (denied.length === 0) return [...(grant.allowedFields ?? [])];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entity of grant.entityRefs) {
    const fields = recordFieldMap(entities[entity]);
    if (!fields) throw new Error(`D1_GRANT_DENIED_UNRESOLVED: ${grant.grantId} ${entity} has no record.fields`);
    if (denied.some(item => item === entity)) continue;
    const seeds = grant.allowedFields == null
      ? [entity]
      : grant.allowedFields.filter(item => item === entity || item.startsWith(`${entity}.`));
    for (const seed of seeds) walkAllowed(entity, seed, fields, denied, out, seen);
  }
  return out;
}

function walkAllowed(
  entity: string,
  ref: string,
  fields: Record<string, unknown>,
  denied: readonly string[],
  out: string[],
  seen: Set<string>,
): void {
  if (denied.some(item => ref === item || ref.startsWith(`${item}.`))) return;
  if (ref === entity || denied.some(item => item.startsWith(`${ref}.`))) {
    for (const child of childRefs(entity, ref, fields)) walkAllowed(entity, child, fields, denied, out, seen);
    return;
  }
  if (seen.has(ref)) return;
  seen.add(ref);
  out.push(ref);
}

function childRefs(entity: string, ref: string, fields: Record<string, unknown>): string[] {
  const relative = ref === entity ? '' : ref.slice(entity.length + 1);
  let node = fields;
  if (relative.length > 0) {
    for (const part of relative.split('.')) {
      const child = node[part];
      if (!isRecord(child) || !isRecord(child.fields)) return [];
      node = child.fields;
    }
  }
  const prefix = relative.length === 0 ? entity : `${entity}.${relative}`;
  return Object.keys(node).map(name => `${prefix}.${name}`);
}

function recordFieldMap(entityDefinition: unknown): Record<string, unknown> | null {
  if (!isRecord(entityDefinition)) return null;
  const data = isRecord(entityDefinition.data) ? entityDefinition.data : entityDefinition;
  const record = isRecord(data.record) ? data.record : null;
  return record && isRecord(record.fields) ? record.fields : null;
}
