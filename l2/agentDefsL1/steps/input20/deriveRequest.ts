/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/deriveRequest.ts" enhancement="_blank"/>

import type { D2ContractV2Definition, D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';
import { ontologyFieldPaths } from '/_102021_/l2/agentDefsL1/steps/controllers60/requestService.js';
import { markedFields } from '/_102021_/l2/helpers/fieldMark/markedFields.js';
import { hasWindowRead } from '/_102021_/l2/helpers/l1Defs/windowRead.js';
import {
  D1_GAP_NONE,
  type D1RequestComputedBy,
  type D1RequestGapAnswer,
  type D1RequestGapKind,
  type D1RequestMappedField,
  type D1RequestOutput,
  type D1RequestParam,
  type D1RequestRelatedField,
  type D1RequestUnresolved,
} from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';

/**
 * d1_60: a contract route is read from its types, the ontology and the L4 relationships. `meta` is not read.
 * Names follow the ontology keys (d2_75), so an interface is an entity when its fields are fields of that entity.
 * What the code cannot derive is returned as `unresolved` with its path and reason; nothing is guessed.
 * d1_62: each gap also carries its closed candidates, computed by code from the types, the ontology and the route,
 * with `none` last. `applyResolutions` takes answers to those gaps and derives the route again through the same code:
 * there is no second selection. An answer outside the candidates, or `none`, leaves the gap open.
 * d1_62 r2b: a query input that does not page filters a root output. Its candidates are `<output>:<path>`, the
 * ontology paths of the output entity whose last segment is the input name; with none, the text leaves of the entity.
 * A command input is the payload, not a filter.
 * Every contract input is a param. Optional (`?`) is `optional: true`; a required param omits the flag.
 * A required command input stays the payload (no param). An optional one still enters `params`.
 */

/** A list page: `items: X[]` and at least one of these keys. */
const LIST_ITEMS = 'items';
const LIST_KEYS: readonly string[] = ['total', 'page', 'pageSize', 'hasMore'];
/** Paging keys rendered flat next to the list in the contracts with meta: `page<List>`, `pageSize<List>`, `hasMore<List>`. `pageSize` first: `page` is its prefix. */
const FLAT_PAGING = ['pageSize', 'page', 'hasMore'] as const;
type FlatKey = typeof FLAT_PAGING[number];

export interface D1DerivedRequest {
  outputs: D1RequestOutput[];
  params: D1RequestParam[];
  unresolved: D1RequestUnresolved[];
  /** Readonly values tied to a route rule by an answer (d1_62). */
  computedBy: D1RequestComputedBy[];
}

/** What `applyResolutions` derives from: the route, its contract and the module ontology. */
export interface D1DeriveSource {
  route: D2ContractV2Route;
  definition: D2ContractV2Definition;
  entities: Readonly<Record<string, unknown>>;
}

interface Member {
  name: string;
  readonly: boolean;
  optional: boolean;
  type: string;
}

interface EntityLink {
  /** Key of the relationship on the entity (`relationships` object). */
  name: string;
  to: string;
  relationshipId: string;
  cardinality: string;
  /** The field that holds the link (`Tarefa.responsavelId`), when the relationship says it. */
  via: string;
}

interface Context {
  projections: Map<string, string>;
  fields: Map<string, Set<string>>;
  /** Ontology paths whose type is text: the candidates of a filter that names no field (d1_62 r2b). */
  texts: Map<string, string[]>;
  links: Map<string, EntityLink[]>;
  /** d1_438: the `record` fields of each entity that name one target (`to: [X]`), by path. */
  refs: Map<string, Map<string, string>>;
  /** `kind` of each ontology entry (`role` has no fields to read when the plan does not carry them). */
  kinds: Map<string, string>;
  /** Entity ids whose ontology declares a window-read summary (a `ddm`: `read.window` or `aggregate.byWindow`). */
  ddm: Set<string>;
  rules: readonly string[];
  answers: ReadonlyMap<string, readonly D1RequestGapAnswer[]>;
  outputs: D1RequestOutput[];
  unresolved: D1RequestUnresolved[];
  computedBy: D1RequestComputedBy[];
  /** List id per list output: the flat suffix, or the output key. */
  listIds: Map<D1RequestOutput, string>;
  /** Output keys that are list pages by their type, derived or not: the candidates of a page input. */
  pageKeys: Set<string>;
  /** Under an output that is still a gap: only the gaps are kept, so they all show in one pass. */
  shadow: boolean;
  /** d1_384: the ontology paths marked `onRequest` of the entities the module keeps, by entity. */
  onRequest: Map<string, string[]>;
}

export function deriveRequest(
  route: D2ContractV2Route,
  definition: D2ContractV2Definition,
  entities: Readonly<Record<string, unknown>>,
): D1DerivedRequest {
  return applyResolutions({ route, definition, entities }, []);
}

/** The route derived again with the answers as input. The one selection the input20 uses (d1_62). */
export function applyResolutions(source: D1DeriveSource, answers: readonly D1RequestGapAnswer[]): D1DerivedRequest {
  const { route, definition, entities } = source;
  const ctx: Context = {
    projections: new Map(definition.projections.map(item => [item.name, item.body])),
    fields: new Map(Object.entries(entities).map(([entityId, entity]) => [entityId, new Set(ontologyFieldPaths(entity))])),
    texts: new Map(Object.entries(entities).map(([entityId, entity]) => [entityId, textFieldPaths(entity)])),
    links: new Map(Object.entries(entities).map(([entityId, entity]) => [entityId, entityLinks(entity)])),
    refs: new Map(Object.entries(entities).map(([entityId, entity]) => [entityId, recordTargetsOf(entity)])),
    kinds: new Map(Object.entries(entities).map(([entityId, entity]) => [entityId, isRecord(entity) && typeof entity.kind === 'string' ? entity.kind : ''])),
    ddm: ddmIds(entities),
    rules: route.rules || [],
    answers: answersByPath(answers),
    outputs: [],
    unresolved: [],
    computedBy: [],
    listIds: new Map(),
    pageKeys: new Set(),
    shadow: false,
    onRequest: onRequestPaths(entities),
  };
  const root = members(route.output);
  const flat = flatPaging(root);
  const flatNames = new Set([...flat.values()].flatMap(group => Object.values(group)));
  const scalars = root.filter(member => !flatNames.has(member.name) && rootScalar(ctx, member));
  const planned = planRootScalars(ctx, scalars);
  if (planned.entity) ask(ctx, 'output', 'entity', planned.entity.reason, planned.entity.candidates);
  for (const member of root) {
    if (flatNames.has(member.name)) continue;
    const decision = planned.byName.get(member.name);
    if (decision) applyRootScalar(ctx, decision);
    else visit(ctx, member.name, member.type, null);
  }
  bindFlatLists(ctx, flat, root.filter(member => !flatNames.has(member.name) && interfaceRef(ctx, member.type)?.many).map(member => member.name));
  const inputs = members(route.input);
  const params = pageParams(ctx, inputs);
  if (route.kind !== 'cmd') params.push(...filterParams(ctx, inputs, root.filter(member => !flatNames.has(member.name)).map(member => member.name)));
  for (const member of inputs) {
    const found = params.find(item => item.name === member.name);
    if (found) {
      if (member.optional) found.optional = true;
      continue;
    }
    // A required command payload, and an input already left unresolved, stay as they are.
    // An optional input with no gap still enters.
    if (member.optional && !ctx.unresolved.some(item => item.path === `input.${member.name}`)) {
      params.push({ name: member.name, target: '', optional: true });
    }
  }
  return { outputs: ctx.outputs, params, unresolved: ctx.unresolved, computedBy: ctx.computedBy };
}

/**
 * d1_466: root members that are values today (not an interface, not an inline object, not a flat paging key,
 * and not the one `onRequest` field). The route source question keeps these routes after the value gap closes.
 */
export function rootValueScalarKeys(source: D1DeriveSource): string[] {
  const projections = new Map(source.definition.projections.map(item => [item.name, item.body]));
  const marked = onRequestPaths(source.entities);
  const root = members(source.route.output);
  const flatNames = new Set([...flatPaging(root).values()].flatMap(group => Object.values(group)));
  const keys: string[] = [];
  for (const member of root) {
    if (flatNames.has(member.name)) continue;
    if (namedInterface(projections, member.type)) continue;
    if (member.type.trim().startsWith('{')) continue;
    if (onRequestOwner(marked, member.name)) continue;
    keys.push(member.name);
  }
  return keys;
}

function answersByPath(answers: readonly D1RequestGapAnswer[]): Map<string, D1RequestGapAnswer[]> {
  const out = new Map<string, D1RequestGapAnswer[]>();
  for (const item of answers) {
    const list = out.get(item.path) ?? [];
    list.push(item);
    out.set(item.path, list);
  }
  return out;
}

/** The choice that belongs to this gap: same kind, or a choice that carries no kind. Another kind does not apply (d1_466). */
function choiceFor(ctx: Context, path: string, kind: D1RequestGapKind): string | undefined {
  const rows = ctx.answers.get(path) ?? [];
  const same = rows.find(item => item.kind === kind);
  if (same) return same.choice;
  return rows.find(item => item.kind === undefined)?.choice;
}

interface RootScalarDecision {
  name: string;
  type: string;
  action: 'onRequest' | 'mapped' | 'computed' | 'value' | 'fieldPath';
  entity?: string;
  path?: string;
  candidates?: string[];
}

function rootScalar(ctx: Context, member: Member): boolean {
  if (namedInterface(ctx.projections, member.type)) return false;
  if (member.type.trim().startsWith('{')) return false;
  return true;
}

/**
 * d1_466: the root scalars are one object. Leaves find their ontology path (one path is that path; several ask
 * `fieldPath`). One entity that owns those paths is the owner. A readonly field of that entity is mapped; a
 * readonly that is not is calculated. A value that is not a field of any entity stays a `value` gap.
 */
function planRootScalars(ctx: Context, scalars: readonly Member[]): { byName: Map<string, RootScalarDecision>; entity: { reason: string; candidates: string[] } | null } {
  const byName = new Map<string, RootScalarDecision>();
  const pending: Member[] = [];
  for (const member of scalars) {
    const owner = onRequestOwner(ctx.onRequest, member.name);
    if (owner) {
      byName.set(member.name, { name: member.name, type: member.type, action: 'onRequest', entity: owner.entity, path: owner.path });
      continue;
    }
    pending.push(member);
  }
  // A direct name (`total`, `name`) stays a value until a flattened path pins one record. A flattened path
  // with one candidate is that path; several candidates ask `fieldPath`.
  const anchors: Array<{ name: string; path: string }> = [];
  const directs: Member[] = [];
  for (const member of pending) {
    if (member.readonly) continue;
    const name = member.name;
    if (ownedByAny(ctx, name)) {
      directs.push(member);
      continue;
    }
    const candidates = pathsEndingIn(ctx, name);
    if (candidates.length === 0) {
      byName.set(name, { name, type: member.type, action: 'value' });
      continue;
    }
    if (candidates.length === 1) {
      anchors.push({ name, path: candidates[0] });
      continue;
    }
    const choice = choiceFor(ctx, `output.${name}`, 'fieldPath');
    if (choice !== undefined && choice !== D1_GAP_NONE && candidates.includes(choice)) anchors.push({ name, path: choice });
    else if (choice === D1_GAP_NONE) byName.set(name, { name, type: member.type, action: 'computed' });
    else byName.set(name, { name, type: member.type, action: 'fieldPath', candidates });
  }
  let chosen: string | null = null;
  let entity: { reason: string; candidates: string[] } | null = null;
  if (anchors.length) {
    const match = matchEntity(ctx, anchors.map(item => item.path));
    if (match.found.length === 1) chosen = match.found[0].entity;
    else if (match.found.length > 1) {
      const candidates = match.found.map(item => item.entity);
      const pick = choiceFor(ctx, 'output', 'entity');
      if (pick !== undefined && pick !== D1_GAP_NONE && candidates.includes(pick)) chosen = pick;
      else entity = { reason: `Output: ${match.reason}`, candidates };
    }
  }
  for (const item of anchors) {
    const member = pending.find(row => row.name === item.name);
    const owns = chosen !== null && (ctx.fields.get(chosen)?.has(item.path) ?? false);
    if (owns && chosen) byName.set(item.name, { name: item.name, type: member?.type ?? '', action: 'mapped', entity: chosen, path: item.path });
    else byName.set(item.name, { name: item.name, type: member?.type ?? '', action: 'value' });
  }
  if (chosen) {
    const fields = ctx.fields.get(chosen) || new Set<string>();
    for (const member of directs) {
      if (fields.has(member.name)) byName.set(member.name, { name: member.name, type: member.type, action: 'mapped', entity: chosen, path: member.name });
      else byName.set(member.name, { name: member.name, type: member.type, action: 'value' });
    }
  } else {
    for (const member of directs) byName.set(member.name, { name: member.name, type: member.type, action: 'value' });
  }
  for (const member of pending) {
    if (!member.readonly || byName.has(member.name)) continue;
    const name = member.name;
    const own = chosen === null ? null : ctx.fields.get(chosen) || new Set<string>();
    if (own?.has(name)) {
      byName.set(name, { name, type: member.type, action: 'mapped', entity: chosen ?? undefined, path: name });
      continue;
    }
    const candidates = own
      ? [...own].filter(path => path !== name && path.split('.').pop() === name)
      : pathsEndingIn(ctx, name);
    if (candidates.length === 1) {
      const path = candidates[0];
      const entityId = chosen ?? soleOwner(ctx, path);
      if (entityId) {
        byName.set(name, { name, type: member.type, action: 'mapped', entity: entityId, path });
        continue;
      }
    }
    if (candidates.length > 1) {
      const choice = choiceFor(ctx, `output.${name}`, 'fieldPath');
      if (choice !== undefined && choice !== D1_GAP_NONE && candidates.includes(choice)) {
        const entityId = chosen ?? soleOwner(ctx, choice);
        if (entityId) {
          byName.set(name, { name, type: member.type, action: 'mapped', entity: entityId, path: choice });
          continue;
        }
      }
      if (choice !== D1_GAP_NONE) {
        byName.set(name, { name, type: member.type, action: 'fieldPath', candidates });
        continue;
      }
    }
    byName.set(name, { name, type: member.type, action: 'computed' });
  }
  return { byName, entity };
}

function soleOwner(ctx: Context, path: string): string | null {
  const owners = [...ctx.fields.entries()].filter(([, fields]) => fields.has(path)).map(([entityId]) => entityId);
  return owners.length === 1 ? owners[0] : null;
}

function applyRootScalar(ctx: Context, decision: RootScalarDecision): void {
  if (decision.action === 'onRequest' || decision.action === 'mapped') {
    ctx.outputs.push({
      key: decision.name,
      entity: decision.entity || '',
      many: false,
      mapped: [{ field: decision.name, path: decision.path || decision.name }],
    });
    return;
  }
  if (decision.action === 'fieldPath') {
    ask(ctx, `output.${decision.name}`, 'fieldPath', `Output ${decision.name} is not a field of any entity.`, decision.candidates || []);
    return;
  }
  if (decision.action === 'computed') {
    const rule = ask(ctx, `output.${decision.name}`, 'computedRule', `Output ${decision.name} is a value the route calculates; no entity field owns it.`, ctx.rules);
    if (rule) ctx.computedBy.push({ path: decision.name, rule });
    return;
  }
  const trimmed = decision.type.trim();
  ask(ctx, `output.${decision.name}`, 'value', `Output ${decision.name} is a value (${trimmed}), not an interface; no entity owns it.`, []);
}

function visit(ctx: Context, key: string, type: string, parent: D1RequestOutput | null): void {
  const ref = interfaceRef(ctx, type);
  if (ref) {
    classify(ctx, key, ctx.projections.get(ref.name) || '', ref.many, parent, ref.name);
    return;
  }
  const trimmed = type.trim();
  if (trimmed.startsWith('{')) {
    classify(ctx, key, trimmed, false, parent, key);
    return;
  }
  // d1_384: a value the route shows on request is the field the L4 marks `onRequest` of the entity the module keeps: its read is that entity's.
  const owner = parent === null ? onRequestOwner(ctx.onRequest, key) : null;
  if (owner) {
    ctx.outputs.push({ key, entity: owner.entity, many: false, mapped: [{ field: key, path: owner.path }] });
    return;
  }
  ask(ctx, `output.${key}`, 'value', `Output ${key} is a value (${trimmed}), not an interface; no entity owns it.`, []);
}

/** d1_384: the `onRequest` fields of the entities the module keeps (an external entity or a role is not kept here). */
function onRequestPaths(entities: Readonly<Record<string, unknown>>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [entityId, entity] of Object.entries(entities)) {
    if (entity === null || typeof entity !== 'object') continue;
    const row = entity as { kind?: unknown; record?: { fields?: unknown } };
    if (row.kind === 'external' || row.kind === 'role') continue;
    const paths = markedFields(row.record?.fields).filter(field => field.mark === 'onRequest').map(field => field.path);
    if (paths.length) out.set(entityId, paths);
  }
  return out;
}

/** d1_384: the one `onRequest` field whose last segment is the output key; none or several leave the output a gap. */
function onRequestOwner(onRequest: ReadonlyMap<string, string[]>, key: string): { entity: string; path: string } | null {
  const found: Array<{ entity: string; path: string }> = [];
  for (const [entity, paths] of onRequest) for (const path of paths) if (path === key || path.endsWith(`.${key}`)) found.push({ entity, path });
  return found.length === 1 ? found[0] : null;
}

function classify(ctx: Context, key: string, body: string, many: boolean, parent: D1RequestOutput | null, typeName: string): void {
  const list = members(body);
  if (pageShape(ctx, key, list, parent, typeName)) return;
  const leaves: string[] = [];
  const computed: string[] = [];
  const nested: Array<{ path: string; type: string }> = [];
  collect(ctx, list, '', leaves, computed, nested);
  // d1_405: an inline object whose name is one relationship of the one entity that owns the other fields is that
  // relationship, and only when the other side already has every field (no question). Anything else stays as it was.
  const followed = followInlineRelations(ctx, list, leaves, computed);
  if (followed) {
    for (const member of followed.members) nested.push({ path: member.name, type: member.type });
    if (!leaves.length) {
      const output: D1RequestOutput = { key, entity: followed.entity, many };
      ctx.outputs.push(output);
      attachRelationship(ctx, key, output, parent);
      const readonly = readonlyFields(ctx, key, typeName, computed, followed.entity);
      if (readonly.calculated.length) output.computed = readonly.calculated;
      if (readonly.mapped.length) output.mapped = readonly.mapped;
      for (const item of nested) visit(ctx, `${key}.${item.path}`, item.type, output);
      return;
    }
  }
  if (!leaves.length) {
    if (!parent && nested.length) {
      // A group of outputs, not an entity: each member is read on its own. A readonly value of the group has no owner.
      // A ddm (window-read summary) is the owner of its own readonly window: one list output, no computedRule (d1_176).
      const ddm = computed.length ? sameDdm(ctx, computed) : null;
      if (ddm) ctx.outputs.push({ key, entity: ddm, many: true });
      for (const path of computed) {
        if (ddm) continue;
        const rule = ask(ctx, `output.${key}.${path}`, 'computedRule', `Interface ${typeName} groups outputs; it is not a list page (items plus paging keys), so no entity owns its readonly ${path}.`, ctx.rules);
        if (rule) ctx.computedBy.push({ path: `${key}.${path}`, rule });
      }
      for (const item of nested) visit(ctx, `${key}.${item.path}`, item.type, null);
      return;
    }
    // d1_405: a flat interface that is all readonly is the same window when one ddm owns every readonly field.
    if (!parent && computed.length) {
      const ddm = sameDdm(ctx, computed);
      if (ddm) {
        ctx.outputs.push({ key, entity: ddm, many: true });
        return;
      }
    }
    const rule = ask(ctx, `output.${key}`, 'computedRule', `Interface ${typeName} has no field that is not readonly, so no entity owns it.`, ctx.rules);
    if (rule) ctx.computedBy.push({ path: key, rule });
    return;
  }
  // d1_313: an interface nested in the interface of an entity output, under its `details` object (`details.lastCheck: BotLastCheck`), is that field of the
  // same entity when every member is an ontology path under it: its members are fields of the parent by prefix, and it is no other entity and needs no relationship.
  const embeddedPaths = parent && !many ? embeddedPathsOf(ctx, parent, key, [...leaves, ...computed], nested.length === 0) : null;
  if (parent && embeddedPaths) {
    const output: D1RequestOutput = { key, entity: parent.entity, many: false, parent: parent.key, mapped: embeddedPaths };
    ctx.outputs.push(output);
    for (const item of nested) visit(ctx, `${key}.${item.path}`, item.type, output);
    return;
  }
  // d1_263: the output key of a list is a collection-object field of one entity and the leaves of the item are fields of it (`changes: { items: Entry[] }`
  // with `changes.changedAt…` in the entity): the items are that field, by prefix, without asking.
  const collection = many ? collectionOwner(ctx, key, leaves) : null;
  if (collection) {
    const output: D1RequestOutput = { key, entity: collection, many };
    ctx.outputs.push(output);
    if (parent && !ctx.shadow) {
      const ids = relationshipIds(ctx, parent.entity, collection);
      output.parent = parent.key;
      const relationship = ids.length === 1
        ? ids[0]
        : ask(ctx, `output.${key}`, 'relationship', `${collection} inside ${parent.entity} needs one L4 relationship between them; found ${ids.length}.`, ids);
      if (relationship) output.relationship = relationship;
    }
    const readonly = readonlyFields(ctx, key, typeName, computed, collection);
    const mappedByPrefix: D1RequestMappedField[] = [...leaves.map(leaf => ({ field: leaf, path: `${key}.${leaf}` })), ...readonly.mapped];
    if (readonly.calculated.length) output.computed = readonly.calculated;
    output.mapped = mappedByPrefix;
    for (const item of nested) visit(ctx, `${key}.${item.path}`, item.type, output);
    return;
  }
  // A field that is in no entity may be a flattened ontology path: the candidates are the paths with the same last segment.
  // A field answered `none` is a server value, like a readonly one, and stays out of the match (d1_91 s2a). No answer still opens the interface.
  const mapped: D1RequestMappedField[] = [];
  const server: string[] = [];
  let open = false;
  const paths = leaves.flatMap(leaf => {
    if (ownedByAny(ctx, leaf)) return [leaf];
    const gapPath = `output.${key}.${leaf}`;
    const choice = ask(ctx, gapPath, 'fieldPath', `Interface ${typeName}: field ${leaf} is not a field of any entity.`, pathsEndingIn(ctx, leaf));
    if (choice) {
      mapped.push({ field: leaf, path: choice });
      return [choice];
    }
    if (choiceFor(ctx, gapPath, 'fieldPath') === D1_GAP_NONE) {
      server.push(leaf);
      return [];
    }
    open = true;
    return [leaf];
  });
  if (open || !paths.length) {
    readonlyFields(ctx, key, typeName, computed, null);
    shadowNested(ctx, key, nested);
    return;
  }
  // d1_438: the only leaf of a nested object is a `record` field of the parent entity (`responsavelId`, `to: ["Participante"]`) held by one relationship of it (`via`): the object is the entity it points at,
  // through that relationship. The owner of the field is not the entity of the object, and no other relationship between the two entities is chosen for it.
  const viaFk = parent && !many && !ctx.shadow ? followForeignKey(ctx, parent, paths) : null;
  if (viaFk) {
    const output: D1RequestOutput = { key, entity: viaFk.entity, many, parent: parent!.key, relationship: viaFk.relationship };
    ctx.outputs.push(output);
    const readonly = readonlyFields(ctx, key, typeName, computed, viaFk.entity);
    const mappedFk: D1RequestMappedField[] = [{ field: paths[0], path: 'id' }, ...mapped, ...readonly.mapped];
    const calculated = [...readonly.calculated, ...server];
    if (calculated.length) output.computed = calculated;
    output.mapped = mappedFk;
    for (const item of nested) visit(ctx, `${key}.${item.path}`, item.type, output);
    return;
  }
  const match = matchEntity(ctx, paths);
  let chosen = match.found.length === 1 ? match.found[0] : null;
  if (!chosen) {
    const entity = ask(ctx, `output.${key}`, 'entity', `Interface ${typeName}: ${match.reason}`, match.found.map(item => item.entity));
    chosen = match.found.find(item => item.entity === entity) || null;
  }
  if (!chosen) {
    readonlyFields(ctx, key, typeName, computed, null);
    shadowNested(ctx, key, nested);
    return;
  }
  const output: D1RequestOutput = { key, entity: chosen.entity, many };
  ctx.outputs.push(output);
  attachRelationship(ctx, key, output, parent);
  const readonly = readonlyFields(ctx, key, typeName, computed, chosen.entity);
  mapped.push(...readonly.mapped);
  const calculated = [...readonly.calculated, ...server];
  if (calculated.length) output.computed = calculated;
  if (chosen.related.length) output.related = chosen.related;
  if (mapped.length) output.mapped = mapped;
  for (const item of nested) visit(ctx, `${key}.${item.path}`, item.type, output);
}

/**
 * d1_63: `readonly` says only that the page does not write the value. A readonly value that is a field of the entity is
 * that field. One whose last segment names other ontology paths asks which (the `fieldPath` gap of a flattened field),
 * so it is asked in the same pass as the other gaps: with the entity still open (`entity` null) the candidates are the
 * paths of any entity, as for a flattened field; once the entity is known, only its own paths are accepted. What is
 * neither, and a gap left open or `none`, stays calculated (closed at disclosure). No choice is made by name.
 */
function readonlyFields(
  ctx: Context,
  key: string,
  typeName: string,
  computed: readonly string[],
  entity: string | null,
): { mapped: D1RequestMappedField[]; calculated: string[] } {
  const mapped: D1RequestMappedField[] = [];
  const calculated: string[] = [];
  const own = entity === null ? null : ctx.fields.get(entity) || new Set<string>();
  for (const path of computed) {
    if (own ? own.has(path) : ownedByAny(ctx, path)) continue;
    const candidates = own
      ? [...own].filter(item => item !== path && item.split('.').pop() === path.split('.').pop())
      : pathsEndingIn(ctx, path.split('.').pop() || path);
    const choice = candidates.length
      ? ask(ctx, `output.${key}.${path}`, 'fieldPath', `Interface ${typeName}: readonly ${path} is not a field of ${entity ?? 'the output entity'}; it may stand for one of its paths.`, candidates)
      : null;
    if (choice) mapped.push({ field: path, path: choice });
    else calculated.push(path);
  }
  return { mapped, calculated };
}

/**
 * The members nested in an output that is still a gap are read for their own gaps, without outputs: the answers of
 * one pass then reach them. Their relationship to the parent is asked once the parent is known.
 */
function shadowNested(ctx: Context, key: string, nested: ReadonlyArray<{ path: string; type: string }>): void {
  if (!nested.length) return;
  const shadow: Context = { ...ctx, outputs: [], computedBy: [], listIds: new Map(), shadow: true };
  const ghost: D1RequestOutput = { key, entity: '', many: false };
  for (const item of nested) visit(shadow, `${key}.${item.path}`, item.type, ghost);
}

/**
 * A list page: one interface array and paging values. `items` plus keys that are all paging keys is a list as it is.
 * When the array has another name, or a value is a readonly key outside the paging keys, each such value asks for
 * its paging key. The items are classified either way, so their own gaps show in the same pass. False when the
 * interface is not of that shape.
 */
function pageShape(ctx: Context, key: string, list: readonly Member[], parent: D1RequestOutput | null, typeName: string): boolean {
  const arrays = list.filter(member => interfaceRef(ctx, member.type)?.many);
  const values = list.filter(member => !interfaceRef(ctx, member.type) && !member.type.trim().startsWith('{'));
  if (arrays.length !== 1 || !values.length || arrays.length + values.length !== list.length) return false;
  const items = arrays[0];
  const named = items.name === LIST_ITEMS;
  if (!values.every(member => member.readonly || LIST_KEYS.includes(member.name))) return false;
  const roles = new Map<string, string>();
  let open = false;
  for (const member of values) {
    if (named && LIST_KEYS.includes(member.name)) {
      roles.set(member.name, member.name);
      continue;
    }
    const role = ask(ctx, `output.${key}.${member.name}`, 'pagingRole', `Interface ${typeName} pages ${items.name}; ${member.name} is not one of the paging keys ${LIST_KEYS.join(', ')} next to items, so the types do not say what it is.`, LIST_KEYS);
    if (!role || [...roles.values()].includes(role)) open = true;
    else roles.set(member.name, role);
  }
  ctx.pageKeys.add(key);
  const itemRef = interfaceRef(ctx, items.type);
  const before = ctx.outputs.length;
  if (itemRef) classify(ctx, key, ctx.projections.get(itemRef.name) || '', true, parent, itemRef.name);
  const output = ctx.outputs[before];
  if (!open && output && output.key === key) {
    for (const [name, role] of [...roles].sort((left, right) => pagingOrder(left[1], right[1]))) setPaging(output, role, name);
    ctx.listIds.set(output, key);
  } else if (!open && output && output.key.startsWith(`${key}.`) && !output.parent) {
    // The items are a record of entity members (`{ agent?: AgentCard; draft?: DraftCard }`): no output is the list itself.
    // The first member output carries the list id, so the paging inputs find the list; the paging names stay out of it.
    ctx.listIds.set(output, key);
  }
  return true;
}
function collect(
  ctx: Context,
  list: readonly Member[],
  prefix: string,
  leaves: string[],
  computed: string[],
  nested: Array<{ path: string; type: string }>,
): void {
  for (const member of list) {
    const path = prefix ? `${prefix}.${member.name}` : member.name;
    if (member.name === 'details') {
      collectDetails(ctx, member.type, path, leaves, computed, nested);
      continue;
    }
    if (interfaceRef(ctx, member.type)) {
      nested.push({ path, type: member.type });
      continue;
    }
    if (member.readonly) {
      computed.push(path);
      continue;
    }
    const type = member.type.trim();
    if (type.startsWith('{')) {
      const inner = members(type);
      if (canonicalList(ctx, inner)) nested.push({ path, type });
      else collect(ctx, inner, path, leaves, computed, nested);
    } else leaves.push(path);
  }
}

/**
 * `details` (inline or a named interface) is a path of the same entity (`details.*`), not a relation.
 * A named details type that itself wraps `details: { … }` is unwrapped once, so `DetalhesItemCardapio`
 * and `ItemComandaDetailsParaFechamento` map to the ontology `details.*` fields.
 */
function collectDetails(
  ctx: Context,
  type: string,
  path: string,
  leaves: string[],
  computed: string[],
  nested: Array<{ path: string; type: string }>,
): void {
  const body = typeBody(ctx, type);
  const inner = members(body);
  const wrapped = inner.find(member => member.name === 'details' && isObjectType(ctx, member.type));
  if (wrapped) {
    for (const member of inner) {
      if (member.name === 'details') collect(ctx, members(typeBody(ctx, member.type)), path, leaves, computed, nested);
      else collect(ctx, [member], path, leaves, computed, nested);
    }
    return;
  }
  collect(ctx, inner, path, leaves, computed, nested);
}

function typeBody(ctx: Context, type: string): string {
  const ref = interfaceRef(ctx, type);
  if (ref) return ctx.projections.get(ref.name) || '';
  return type.trim();
}

function isObjectType(ctx: Context, type: string): boolean {
  if (type.trim().startsWith('{')) return true;
  const ref = interfaceRef(ctx, type);
  return Boolean(ref && !ref.many);
}

/** List page at any depth: `items: T[]` together with `page`, `pageSize` and `hasMore`. */
function canonicalList(ctx: Context, list: readonly Member[]): boolean {
  const names = new Set(list.map(member => member.name));
  const items = list.find(member => member.name === LIST_ITEMS);
  return Boolean(items && interfaceRef(ctx, items.type)?.many && names.has('page') && names.has('pageSize') && names.has('hasMore'));
}

/** The one entity whose field `key` holds all the leaves as `key.<leaf>` (a collection-object field), or null. */
function collectionOwner(ctx: Context, key: string, leaves: readonly string[]): string | null {
  if (!leaves.length || key.includes('.')) return null;
  const owners = [...ctx.fields.entries()].filter(([, fields]) => fields.has(key) && leaves.every(leaf => fields.has(`${key}.${leaf}`))).map(([entityId]) => entityId);
  return owners.length === 1 ? owners[0] : null;
}

interface EntityMatch {
  /** One entry is the match. More than one is the ambiguity, and they are the candidates. */
  found: Array<{ entity: string; related: D1RequestRelatedField[] }>;
  /** Why it is not one, when it is not. */
  reason: string;
}

/**
 * The entities whose fields are all the leaves. When none, the entities that own some leaves and whose other
 * leaves each belong to exactly one entity linked to it by an N:1 relationship.
 */
function matchEntity(ctx: Context, leaves: readonly string[]): EntityMatch {
  const entityIds = [...ctx.fields.keys()].sort();
  const own = entityIds.filter(entityId => leaves.every(leaf => ctx.fields.get(entityId)?.has(leaf)));
  if (own.length) {
    return { found: own.map(entity => ({ entity, related: [] })), reason: `fields ${leaves.join(', ')} are fields of ${own.join(', ')}; the types do not say which.` };
  }
  const found: Array<{ entity: string; related: D1RequestRelatedField[] }> = [];
  for (const entityId of entityIds) {
    const fields = ctx.fields.get(entityId) || new Set<string>();
    const missing = leaves.filter(leaf => !fields.has(leaf));
    if (missing.length === leaves.length) continue;
    const related: D1RequestRelatedField[] = [];
    for (const leaf of missing) {
      const owners = (ctx.links.get(entityId) || []).filter(link => link.cardinality === 'N:1' && ctx.fields.get(link.to)?.has(leaf));
      if (owners.length !== 1) break;
      related.push({ field: leaf, entity: owners[0].to, relationship: owners[0].relationshipId });
    }
    if (related.length === missing.length) found.push({ entity: entityId, related });
  }
  if (found.length) {
    return { found, reason: `fields ${leaves.join(', ')} fit ${found.map(item => item.entity).join(', ')} through N:1 relationships; the types do not say which.` };
  }
  return { found, reason: `fields ${leaves.join(', ')} are not all fields of one entity or of one entity linked to it by an N:1 relationship.` };
}

/** `{ field, path }` of every member of a nested interface when each is an ontology path of the parent's entity under the nested key (d1_313, d1_354: any object field of the entity); null otherwise. */
function embeddedPathsOf(ctx: Context, parent: D1RequestOutput, key: string, members: readonly string[], leafOnly: boolean): D1RequestMappedField[] | null {
  if (!members.length || !key.startsWith(`${parent.key}.`)) return null;
  // Under an output whose own relationship is still a gap, only the gaps are kept (as `shadow` does): nothing below it is settled yet.
  if (parent.parent && !parent.relationship) return null;
  // A list item is not settled here: the fields of an item of a list stay as they were (the agents fixtures keep their outputs, d1_313).
  if (parent.many) return null;
  const relative = key.slice(parent.key.length + 1);
  // `details` is the one nested object every entity record has (`collect` reads it the same way). d1_354: an object field of the entity of its own (`lastDeliveryError`) is the same
  // when the nested interface has no interface of its own below it (`understanding.actions` is a list with its own relationship to settle, which this does not do).
  if (!leafOnly && relative !== 'details' && !relative.startsWith('details.')) return null;
  if (leafOnly && relative !== 'details' && relative.startsWith('details.') === false && relative.includes('.')) return null;
  const owned = ctx.fields.get(parent.entity);
  if (!owned || !members.every(member => owned.has(`${relative}.${member}`))) return null;
  return members.map(member => ({ field: member, path: `${relative}.${member}` }));
}

function ownedByAny(ctx: Context, path: string): boolean {
  return [...ctx.fields.values()].some(fields => fields.has(path));
}

function ddmIds(entities: Readonly<Record<string, unknown>>): Set<string> {
  const ids = new Set<string>();
  for (const [entityId, entity] of Object.entries(entities)) {
    if (hasWindowRead(entity)) ids.add(entityId);
  }
  return ids;
}

/** The one `ddm` that owns every path, or null when the paths are not all of a single `ddm`. */
function sameDdm(ctx: Context, paths: readonly string[]): string | null {
  const owners = [...ctx.ddm].filter(entityId => {
    const fields = ctx.fields.get(entityId);
    return Boolean(fields && paths.every(path => fields.has(path)));
  });
  return owners.length === 1 ? owners[0] : null;
}

/** Ontology paths, of any entity of the module, whose last segment is the field name. */
function pathsEndingIn(ctx: Context, field: string): string[] {
  const out = new Set<string>();
  for (const fields of ctx.fields.values()) {
    for (const path of fields) if (path.split('.').pop() === field && path !== field) out.add(path);
  }
  return [...out];
}

/**
 * The answer to the gap at `path` when it is one of the candidates and not `none`. Otherwise the gap is recorded,
 * with the candidates sorted and `none` last, and the result is null.
 */
function ask(ctx: Context, path: string, kind: D1RequestGapKind, reason: string, candidates: readonly string[]): string | null {
  const choice = choiceFor(ctx, path, kind);
  if (choice !== undefined && choice !== D1_GAP_NONE && candidates.includes(choice)) return choice;
  gap(ctx, path, kind, reason, candidates);
  return null;
}

function gap(ctx: Context, path: string, kind: D1RequestGapKind, reason: string, candidates: readonly string[]): void {
  const closed = [...new Set(candidates)].filter(item => item !== D1_GAP_NONE).sort();
  ctx.unresolved.push({ path, reason, kind, candidates: [...closed, D1_GAP_NONE] });
}

/**
 * d1_405: inline objects that are relationships of the one entity that owns the other fields.
 * Follows only when that entity is already one (the other fields say so, and this output is not still an `entity`
 * gap), the name is one relationship of it, and the other side has every field of the object. Then those paths leave
 * `leaves` and `computed`, and `visit` reads the other side. Every other case returns null and changes nothing:
 * no owner yet (an inline that is the whole interface, as `behavior.agent` is under an open `entity` gap), more
 * than one owner or relationship, a field the other side does not have, or a role without that field in the plan.
 */
function followInlineRelations(
  ctx: Context,
  list: readonly Member[],
  leaves: string[],
  computed: string[],
): { entity: string; members: Member[] } | null {
  if (ctx.shadow) return null;
  const inlines = list.filter(member => {
    const type = member.type.trim();
    if (member.name === 'details' || !type.startsWith('{') || canonicalList(ctx, members(type))) return false;
    return [...ctx.links.values()].some(links => links.some(link => link.name === member.name));
  });
  if (!inlines.length) return null;
  const under = (path: string): boolean => inlines.some(member => path === member.name || path.startsWith(`${member.name}.`));
  const ownLeaves = leaves.filter(path => !under(path));
  const ownComputed = computed.filter(path => !under(path) && ownedByAny(ctx, path));
  const basis = ownLeaves.length ? ownLeaves : ownComputed;
  // An empty basis is true of every entity (`every` on no path). That is not one determined owner.
  if (!basis.length) return null;
  const owners = [...ctx.fields.keys()].filter(entityId => {
    const fields = ctx.fields.get(entityId);
    return Boolean(fields && basis.every(path => fields.has(path)));
  });
  if (owners.length !== 1) return null;
  const entityId = owners[0];
  const taken: Member[] = [];
  for (const member of inlines) {
    const links = (ctx.links.get(entityId) || []).filter(link => link.name === member.name);
    if (!links.length) continue;
    if (links.length !== 1) return null;
    const link = links[0];
    const innerLeaves: string[] = [];
    const innerComputed: string[] = [];
    const innerNested: Array<{ path: string; type: string }> = [];
    collect(ctx, members(member.type), '', innerLeaves, innerComputed, innerNested);
    if (innerNested.length) return null;
    const targetFields = ctx.fields.get(link.to);
    const missing = [...innerLeaves, ...innerComputed].filter(leaf => !targetFields?.has(leaf));
    if (missing.length) return null;
    taken.push(member);
  }
  if (!taken.length) return null;
  const drop = (paths: string[]): void => {
    const keep = paths.filter(path => !taken.some(member => path === member.name || path.startsWith(`${member.name}.`)));
    paths.length = 0;
    paths.push(...keep);
  };
  drop(leaves);
  drop(computed);
  return { entity: entityId, members: taken };
}

/** d1_438: the entity a single leaf of a nested object points at, and the one relationship of the parent that holds that field. Null when the leaf is not such a field or no one relationship holds it. */
function followForeignKey(ctx: Context, parent: D1RequestOutput, paths: readonly string[]): { entity: string; relationship: string } | null {
  if (paths.length !== 1) return null;
  const target = ctx.refs.get(parent.entity)?.get(paths[0]);
  if (!target) return null;
  const holders = (ctx.links.get(parent.entity) || []).filter(link => link.to === target && link.via === `${parent.entity}.${paths[0]}`);
  return holders.length === 1 ? { entity: target, relationship: holders[0].relationshipId } : null;
}

/** The relationship between a nested output and its parent: the inline name when it is one relationship, otherwise the only link between the two entities. */
function attachRelationship(ctx: Context, key: string, output: D1RequestOutput, parent: D1RequestOutput | null): void {
  if (!parent || ctx.shadow) return;
  const objectName = key.split('.').pop() || key;
  const named = (ctx.links.get(parent.entity) || []).filter(link => link.name === objectName && link.to === output.entity);
  // d1_438: the name of the object is a relationship of the parent whose other end is not this entity, and there is a link between the two entities: that link is not this output's, and it is not chosen in its place.
  // With no link between them the gap is the one it always was.
  const between = named.length ? 0 : relationshipIds(ctx, parent.entity, output.entity).length;
  const other = between > 0 ? (ctx.links.get(parent.entity) || []).find(link => link.name === objectName) : undefined;
  if (other) {
    output.parent = parent.key;
    ctx.unresolved.push({
      path: `output.${key}`,
      reason: `${objectName} names the relationship ${other.relationshipId} of ${parent.entity}, which leads to ${other.to}, and this output is ${output.entity}; no other relationship between ${parent.entity} and ${output.entity} is chosen for it.`,
      kind: 'relationship',
      candidates: [D1_GAP_NONE],
      code: 'OUTPUT_RELATION_UNRESOLVED',
    });
    return;
  }
  const ids = named.length ? named.map(link => link.relationshipId) : relationshipIds(ctx, parent.entity, output.entity);
  output.parent = parent.key;
  const relationship = ids.length === 1
    ? ids[0]
    : ask(ctx, `output.${key}`, 'relationship', `${output.entity} inside ${parent.entity} needs one L4 relationship between them; found ${ids.length}.`, ids);
  if (relationship) output.relationship = relationship;
}

function relationshipIds(ctx: Context, left: string, right: string): string[] {
  const ids = new Set<string>();
  for (const link of ctx.links.get(left) || []) if (link.to === right) ids.add(link.relationshipId);
  for (const link of ctx.links.get(right) || []) if (link.to === left) ids.add(link.relationshipId);
  return [...ids].sort();
}

function flatPaging(root: readonly Member[]): Map<string, Partial<Record<FlatKey, string>>> {
  const groups = new Map<string, Partial<Record<FlatKey, string>>>();
  for (const member of root) {
    const prefix = FLAT_PAGING.find(item => member.name.startsWith(item) && /^[A-Z]/u.test(member.name.slice(item.length)));
    if (!prefix) continue;
    const suffix = member.name.slice(prefix.length);
    const group = groups.get(suffix) || {};
    group[prefix] = member.name;
    groups.set(suffix, group);
  }
  return groups;
}

/**
 * A flat list pages the one interface array of the route root. With more than one, the root arrays are the
 * candidates (by type, so the gap is complete before any other answer).
 */
function bindFlatLists(ctx: Context, flat: Map<string, Partial<Record<FlatKey, string>>>, arrayKeys: readonly string[]): void {
  for (const [suffix, group] of flat) {
    const names = Object.values(group).join(', ');
    const path = `output.${names}`;
    const reason = `Paging keys ${names} page one of ${arrayKeys.length} list outputs; the types do not say which.`;
    const key = arrayKeys.length === 1 ? arrayKeys[0] : ask(ctx, path, 'flatPaging', reason, arrayKeys);
    const output = key ? ctx.outputs.find(item => item.key === key && !item.parent && !ctx.listIds.has(item)) : undefined;
    if (!output) {
      // The one array, or the chosen one, is not derived: the paging keys stay a gap.
      if (key) gap(ctx, path, 'flatPaging', `${reason} Output ${key} is not derived.`, arrayKeys);
      continue;
    }
    for (const flatKey of FLAT_PAGING.slice().sort(pagingOrder)) {
      const name = group[flatKey];
      if (name) setPaging(output, flatKey, name);
    }
    ctx.listIds.set(output, suffix.charAt(0).toLowerCase() + suffix.slice(1));
    ctx.pageKeys.add(output.key);
  }
  for (const key of arrayKeys) if (flat.size) ctx.pageKeys.add(key);
}

/**
 * `page`/`pageSize` page the one list of the route; `<list>Page`/`<list>PageSize` page the list whose key ends in `<list>`.
 * Otherwise the candidates are the outputs that are list pages by type. Other inputs stay inputs.
 */
function pageParams(ctx: Context, input: readonly Member[]): D1RequestParam[] {
  const params: D1RequestParam[] = [];
  const lists = [...ctx.listIds.keys()];
  for (const member of input) {
    const stem = pageStem(member.name);
    if (stem === null) continue;
    const path = `input.${member.name}`;
    const found = stem === '' ? lists : lists.filter(output => output.key.split('.').pop() === stem);
    let target = found.length === 1 ? found[0] : undefined;
    if (!target) {
      const key = ask(ctx, path, 'pageParam', stem === ''
        ? `Page input ${member.name} pages one of ${found.length} lists; the types do not say which.`
        : `Page input ${member.name} names list ${stem}, and no list output has that key.`, [...ctx.pageKeys]);
      target = key ? lists.find(output => output.key === key || ctx.listIds.get(output) === key) : undefined;
      // The chosen list is not derived as a list: the input stays a gap.
      if (key && !target) gap(ctx, path, 'pageParam', `Page input ${member.name}: list ${key} is not derived.`, [...ctx.pageKeys]);
    }
    if (!target) continue;
    params.push({ name: member.name, target: target.key, pages: ctx.listIds.get(target) || target.key });
  }
  return params;
}

/**
 * A query input that does not page filters one root output on one field of its entity. The candidates are
 * `<output>:<path>` for the ontology paths whose last segment is the input name (the name itself included); when
 * no output entity has one, the text leaves of those entities. An output whose entity is still a gap offers the
 * paths of each of its candidate entities, so the answers of one pass reach the filter. One candidate on a derived
 * output is the filter; otherwise it is a gap. With no field, the input stays a filter without `field`.
 */
function filterParams(ctx: Context, input: readonly Member[], rootKeys: readonly string[]): D1RequestParam[] {
  const targets = rootKeys.map(key => {
    const derived = ctx.outputs.find(output => output.key === key && !output.parent);
    if (derived) return { key, entities: [derived.entity], known: true };
    const open = ctx.unresolved.find(item => item.path === `output.${key}` && item.kind === 'entity');
    return { key, entities: (open?.candidates || []).filter(item => item !== D1_GAP_NONE), known: false };
  }).filter(target => target.entities.length);
  const params: D1RequestParam[] = [];
  for (const member of input) {
    if (pageStem(member.name) !== null) continue;
    const same = new Set<string>();
    const texts = new Set<string>();
    for (const target of targets) {
      for (const entity of target.entities) {
        for (const path of ctx.fields.get(entity) || []) if (path.split('.').pop() === member.name) same.add(`${target.key}:${path}`);
        for (const path of ctx.texts.get(entity) || []) texts.add(`${target.key}:${path}`);
      }
    }
    const candidates = [...(same.size ? same : texts)];
    const only = candidates.length === 1 && targets.find(target => target.known && candidates[0].startsWith(`${target.key}:`));
    const choice = only
      ? candidates[0]
      : ask(ctx, `input.${member.name}`, 'filterField', same.size
        ? `Input ${member.name} names a field of more than one output entity; the types do not say which it filters.`
        : `Input ${member.name} is not the last segment of any field of the output entities; it filters one of their text fields.`, candidates);
    const split = choice ? choice.indexOf(':') : -1;
    if (choice && split > 0) {
      params.push({ name: member.name, target: choice.slice(0, split), field: choice.slice(split + 1) });
      continue;
    }
    params.push({ name: member.name, target: targets.length === 1 ? targets[0].key : '' });
  }
  return params;
}

function pageStem(name: string): string | null {
  if (name === 'page' || name === 'pageSize') return '';
  if (name.endsWith('PageSize')) return name.slice(0, -'PageSize'.length);
  if (name.endsWith('Page')) return name.slice(0, -'Page'.length);
  return null;
}

function setPaging(output: D1RequestOutput, key: string, name: string): void {
  if (key === 'page') output.page = name;
  else if (key === 'pageSize') output.pageSize = name;
  else if (key === 'hasMore') output.hasMore = name;
  else if (key === 'total') output.total = name;
}

function pagingOrder(left: string, right: string): number {
  return LIST_KEYS.indexOf(left) - LIST_KEYS.indexOf(right);
}

function interfaceRef(ctx: Context, type: string): { name: string; many: boolean } | null {
  return namedInterface(ctx.projections, type);
}

function namedInterface(projections: ReadonlyMap<string, string>, type: string): { name: string; many: boolean } | null {
  const found = /^([A-Z][A-Za-z0-9]*)(\[\])?$/u.exec(type.trim());
  if (!found || !projections.has(found[1])) return null;
  return { name: found[1], many: Boolean(found[2]) };
}

/** Ontology paths whose field type is text (`string`). */
function textFieldPaths(entity: unknown): string[] {
  const record = isRecord(entity) && isRecord(entity.record) ? entity.record : entity;
  const out: string[] = [];
  const walk = (fields: unknown, prefix: string): void => {
    if (!isRecord(fields)) return;
    for (const [name, value] of Object.entries(fields)) {
      if (!isRecord(value)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      if (value.type === 'string') out.push(path);
      if (value.type === 'object') walk(value.fields, path);
    }
  };
  walk(isRecord(record) ? record.fields : null, '');
  return out;
}

function entityLinks(entity: unknown): EntityLink[] {
  const relationships = isRecord(entity) && isRecord(entity.relationships) ? entity.relationships : {};
  const out: EntityLink[] = [];
  for (const [name, value] of Object.entries(relationships)) {
    if (!isRecord(value) || typeof value.to !== 'string' || typeof value.relationshipId !== 'string') continue;
    out.push({ name, to: value.to, relationshipId: value.relationshipId, cardinality: typeof value.cardinality === 'string' ? value.cardinality : '', via: typeof value.via === 'string' ? value.via : '' });
  }
  return out;
}

/** d1_438: the `record` fields of an entity that name exactly one target (`to: [X]`), by path (nested in `object` fields too). */
function recordTargetsOf(entity: unknown): Map<string, string> {
  const out = new Map<string, string>();
  const fields = isRecord(entity) && isRecord(entity.record) && isRecord(entity.record.fields) ? entity.record.fields : {};
  const walk = (body: Record<string, unknown>, prefix: string): void => {
    for (const [name, value] of Object.entries(body)) {
      if (!isRecord(value)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      if (value.type === 'record' && Array.isArray(value.to) && value.to.length === 1 && typeof value.to[0] === 'string') out.set(path, value.to[0]);
      if (value.type === 'object' && isRecord(value.fields)) walk(value.fields, path);
    }
  };
  walk(fields, '');
  return out;
}

/** The names of the members of a route input (`{ id: string }`), in order. */
export function inputNamesOf(input: string): string[] {
  return members(input).map(member => member.name);
}

/** Top-level members of a route input, with the `?` mark. */
export function inputRootFields(input: string): Array<{ name: string; optional: boolean }> {
  return members(input).map(member => ({ name: member.name, optional: member.optional }));
}

/** Scalar members of a route input, including those under an inline object. An object and an array are not scalars. */
export function inputScalarsOf(input: string): Array<{ path: string; type: string }> {
  const out: Array<{ path: string; type: string }> = [];
  const walk = (source: string, prefix: string): void => {
    for (const member of members(source)) {
      const path = prefix ? `${prefix}.${member.name}` : member.name;
      const type = member.type.trim();
      if (type.startsWith('{')) {
        walk(type, path);
        continue;
      }
      if (type.endsWith('[]') || type.startsWith('Array<')) continue;
      out.push({ path, type });
    }
  };
  walk(input, '');
  return out;
}

/** Members of an interface body or of an inline object type, in order. */
function members(source: string): Member[] {
  let text = source.trim();
  if (text.startsWith('{') && text.endsWith('}')) text = text.slice(1, -1);
  const out: Member[] = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /[\s;]/u.test(text[i])) i += 1;
    if (i >= text.length) break;
    let readonly = false;
    if (text.startsWith('readonly ', i)) {
      readonly = true;
      i += 'readonly '.length;
    }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/u.exec(text.slice(i))?.[0];
    if (!name) break;
    i += name.length;
    let optional = false;
    if (text[i] === '?') {
      optional = true;
      i += 1;
    }
    while (text[i] === ' ') i += 1;
    if (text[i] !== ':') break;
    i += 1;
    const start = i;
    let depth = 0;
    let quote = '';
    while (i < text.length) {
      const ch = text[i];
      if (quote) {
        if (ch === quote) quote = '';
      } else if (ch === '\'' || ch === '"') quote = ch;
      else if (ch === '{' || ch === '(' || ch === '[' || ch === '<') depth += 1;
      else if (ch === '}' || ch === ')' || ch === ']' || ch === '>') depth -= 1;
      else if (depth === 0 && (ch === ';' || ch === '\n')) break;
      i += 1;
    }
    out.push({ name, readonly, optional, type: text.slice(start, i).trim() });
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
