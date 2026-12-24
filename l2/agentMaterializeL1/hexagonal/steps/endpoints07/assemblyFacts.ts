/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.ts" enhancement="_blank"/>

import { STAGE_USECASE_SCHEMA_V3 } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';
import { STAGE_PORT_SCHEMA } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { adapterRelFolder } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import { assemblyDefRef, checkAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import { REFUSALS } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import type { AssemblyDerived, AssemblyError, AssemblyInput, AssemblyPortFn } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { derivedDependencyStop } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { portCallsOf } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.js';
import type { DerivedFieldRef } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.js';
import type { L1DerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';

/** What the step reads from the module: a file by its ref (`<module>/layer_1_external/assembly.defs.ts` or `l4/<module>/access.defs.ts`) and the defs of a folder. */
export interface ModuleReader {
  read(ref: string): Promise<string | null>;
  /** The refs of the `.defs.ts` of a folder of the l1, or the l4 (`l4/<module>`), by short name. */
  list(folder: string): Promise<string[]>;
}

/** A `.defs.ts` is `export const definition = { ... } as const;`. */
export function parseDefsText(text: string): unknown {
  const start = text.indexOf('= {');
  const end = text.lastIndexOf(' as const');
  if (start < 0 || end < 0) return null;
  try { return JSON.parse(text.slice(start + 2, end)); } catch { return null; }
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Adapter defs of the module, in the folder where each `.defs.ts` is stored. */
export async function adapterDefRefs(reader: Pick<ModuleReader, 'list'>, moduleName: string): Promise<string[]> {
  return [...new Set([
    ...(await reader.list(`${moduleName}/layer_1_external/adapters`)),
    ...(await reader.list(`${moduleName}/layer_1_external/persistence`)),
  ])].filter(ref => ref.endsWith('Adapter.defs.ts')).sort();
}

/**
 * d1_477 s2ccb r1. The computed derived fields of the module, read from its `l1Derived` defs.
 * A platform field and a gap stay out: the adapter already brings the first, and the second is not a value. A module with no such def gives an empty list.
 * d1_477 s2ccb r2. A def that cannot be read (unreadable, no entity, or the wrong artifact) stops with the file name. Skipping it would emit the endpoint and accept the use case without the field.
 */
export async function derivedFieldRefs(reader: ModuleReader, moduleName: string): Promise<DerivedFieldRef[]> {
  const refs: DerivedFieldRef[] = [];
  for (const ref of (await reader.list(`${moduleName}/layer_2_application/derived`)).filter(item => item.endsWith('Derived.defs.ts'))) {
    const def = parseDefsText((await reader.read(ref)) ?? '') as L1DerivedDef | null;
    if (!def || def.artifactType !== 'l1Derived' || !def.entityId) throw new Error(`derived def ${ref} could not be read`);
    for (const field of def.fields ?? []) {
      if (field.answer === 'computed' && field.field) refs.push({ entityId: def.entityId, field: field.field });
    }
  }
  return refs;
}

/**
 * d1_477 s2cca r1. The returns the assembly wraps are a closed list: the record, the record or null, the list, and a page whose list is `items`.
 * A return with no `Row` is left as it is. Any other return that holds the record stops the emission: the code does not guess which part is the record.
 * Null means stop.
 */
export function classifyPortReturn(returns: string): { shape: AssemblyPortFn['shape']; nullable: boolean } | null {
  const flat = returns.replace(/\s+/gu, ' ').trim();
  if (!/\bRow\b/u.test(flat)) return { shape: 'none', nullable: false };
  if (flat === 'Row') return { shape: 'one', nullable: false };
  if (flat === 'Row | null' || flat === 'null | Row') return { shape: 'one', nullable: true };
  if (flat === 'Row[]') return { shape: 'list', nullable: false };
  if (isItemsPage(flat)) return { shape: 'page', nullable: false };
  return null;
}

/** An object type whose list of records is the member `items`, and that holds no other `Row`. */
function isItemsPage(flat: string): boolean {
  if (!flat.startsWith('{') || !flat.endsWith('}')) return false;
  const body = flat.slice(1, -1);
  const without = body.replace(/\bitems\s*:\s*Row\[\]/u, '');
  return without !== body && !/\bRow\b/u.test(without);
}

/**
 * d1_520. The errors the module declares: the `errors` of its use case defs and of `layer_3_domain/errors.defs.ts`, one entry per code, by code. The category of a code is what gives the status of the refusal.
 * The same code with two categories stops with the code and the two defs; a code with no category of the status table too, because its refusal would have no status.
 */
export async function declaredErrors(reader: ModuleReader, moduleName: string): Promise<{ errors: AssemblyError[]; problems: string[] }> {
  const found = new Map<string, AssemblyError & { ref: string }>();
  const problems: string[] = [];
  const take = (ref: string, items: unknown): void => {
    for (const raw of Array.isArray(items) ? items : []) {
      const item = record(raw);
      const code = text(item.code);
      const category = text(item.category);
      if (!code) { problems.push(`${ref}: an error with no code`); continue; }
      if (!Object.prototype.hasOwnProperty.call(REFUSALS, category)) { problems.push(`${ref}: error ${code} has category ${category || '(none)'}, which is not one of ${Object.keys(REFUSALS).join(', ')}`); continue; }
      const before = found.get(code);
      if (before && before.category !== category) { problems.push(`error ${code} has category ${before.category} in ${before.ref} and ${category} in ${ref}`); continue; }
      if (!before) found.set(code, { code, category, i18nKey: text(item.i18nKey) || `${moduleName}.errors.${code}`, ref });
    }
  };
  const domainRef = `${moduleName}/layer_3_domain/errors.defs.ts`;
  const domain = record(record(parseDefsText((await reader.read(domainRef)) ?? '')).data);
  take(domainRef, domain.errors);
  for (const ref of (await reader.list(`${moduleName}/layer_2_application/usecases`)).filter(item => item.endsWith('.defs.ts')).sort()) {
    const def = record(parseDefsText((await reader.read(ref)) ?? ''));
    if (def.artifactType === 'l1Usecase') take(ref, def.errors);
  }
  return { errors: [...found.values()].map(({ code, category, i18nKey }) => ({ code, category, i18nKey })).sort((left, right) => left.code.localeCompare(right.code, 'en')), problems };
}

/** d1_547 s4. A module with a use case in the v3 form has the file of the sentences of its refusals, and its assembly reads it. */
export async function hasV3Usecase(reader: ModuleReader, moduleName: string): Promise<boolean> {
  for (const ref of (await reader.list(`${moduleName}/layer_2_application/usecases`)).filter(item => item.endsWith('.defs.ts'))) {
    if (record(parseDefsText((await reader.read(ref)) ?? '')).schemaVersion === STAGE_USECASE_SCHEMA_V3) return true;
  }
  return false;
}

export interface AssemblyLoad {
  input: AssemblyInput | null;
  errors: string[];
}

/**
 * d1_477 s1c. The materialization reads ONLY the assembly def and follows what it points: the adapter defs (family, entity), the grants of `access.defs.ts` (actor, scope), the
 * events of `integration.defs.ts` (the event and the entity of its `on`). A reference that does not exist, or an item of the module that the def does not point, stops with its name.
 */
export async function loadAssemblyInput(reader: ModuleReader, project: number, moduleName: string): Promise<AssemblyLoad> {
  const raw = await reader.read(assemblyDefRef(moduleName));
  if (raw === null) return { input: null, errors: [`${assemblyDefRef(moduleName)} is absent: the defs agent writes it in step 4 of the phase 3`] };
  const def = parseDefsText(raw);
  if (def === null) return { input: null, errors: [`${assemblyDefRef(moduleName)} could not be read`] };
  const row = record(def);
  const accessRef = text(row.access);
  const integrationRef = text(row.integration);
  const access = record(parseDefsText((await reader.read(accessRef)) ?? ''));
  const integration = record(parseDefsText((await reader.read(integrationRef)) ?? ''));
  const grantRows = Array.isArray(access.grants) ? access.grants.map(record) : [];
  const outbound = (Array.isArray(integration.outbound) ? integration.outbound.map(record) : []).filter(item => item.kind === 'event');
  const adapterRefs = await adapterDefRefs(reader, moduleName);
  const errors = checkAssemblyDef(def, moduleName, {
    adapterDefs: adapterRefs,
    grantIds: grantRows.map(item => text(item.grantId)).filter(Boolean),
    eventIds: outbound.map(item => text(item.event)).filter(Boolean),
    derivedDefs: (await reader.list(`${moduleName}/layer_2_application/derived`)).filter(ref => ref.endsWith('Derived.defs.ts')),
  });
  if (!accessRef || (await reader.read(accessRef)) === null) errors.push(`access ${accessRef || '(none)'} does not exist`);
  if (!integrationRef || (await reader.read(integrationRef)) === null) errors.push(`integration ${integrationRef || '(none)'} does not exist`);
  if (errors.length) return { input: null, errors };
  const entities: Array<{ entityId: string; family: 'tdm' | 'ddm' | 'mdm'; folder: string }> = [];
  for (const ref of row.adapters as string[]) {
    const adapter = record(record(parseDefsText((await reader.read(ref)) ?? '')).data);
    const entityId = text(adapter.entityId);
    const family = text(adapter.family);
    if (!entityId || (family !== 'tdm' && family !== 'ddm' && family !== 'mdm')) { errors.push(`adapter def ${ref} does not say its entity and its family`); continue; }
    const portRef = `${moduleName}/layer_2_application/ports/${entityId}Port.defs.ts`;
    const portDef = record(parseDefsText((await reader.read(portRef)) ?? ''));
    const domainType = portDef.schemaVersion === STAGE_PORT_SCHEMA;
    const stored = ref.replace(/\/[^/]+\.defs\.ts$/u, '');
    entities.push({ entityId, family, folder: adapterRelFolder(moduleName, stored), ...(domainType ? { domainType: true as const } : {}) });
  }
  const grants = (row.grants as string[]).map(grantId => {
    const found = grantRows.find(item => text(item.grantId) === grantId);
    return { grantId, actorRef: text(found?.actorRef), scopeMode: text(record(found?.dataScope).mode) };
  });
  for (const grant of grants) if (!grant.actorRef) errors.push(`grant ${grant.grantId} has no actor in ${accessRef}`);
  const events = (row.events as string[]).map(eventId => {
    const found = outbound.find(item => text(item.event) === eventId);
    const to = text(found?.to);
    return { eventId, entityId: text(found?.on).split('.')[0] ?? '', ...(to && to !== 'any' ? { to } : {}) };
  });
  for (const event of events) {
    if (!event.entityId) errors.push(`event ${event.eventId} has no \`on\` in ${integrationRef}`);
    else if (!entities.some(entity => entity.entityId === event.entityId)) errors.push(`event ${event.eventId} is bound to ${event.entityId}, which has no adapter def`);
  }
  const derived: AssemblyDerived[] = [];
  for (const ref of (Array.isArray(row.derived) ? row.derived : []) as string[]) {
    const def = parseDefsText((await reader.read(ref)) ?? '') as L1DerivedDef | null;
    if (!def || def.artifactType !== 'l1Derived' || !def.entityId) { errors.push(`derived def ${ref} could not be read`); continue; }
    if (!entities.some(entity => entity.entityId === def.entityId)) errors.push(`derived ${def.entityId} has no adapter def`);
    const computed = (def.fields ?? []).filter(field => field.answer === 'computed').map(field => field.field);
    let portEntities: string[] = [];
    if (computed.length) {
      try { portEntities = [...new Set(portCallsOf(def).map(call => call.entityId))].sort(); }
      catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
    }
    const portRef = `${moduleName}/layer_2_application/ports/${def.entityId}Port.defs.ts`;
    const port = record(record(parseDefsText((await reader.read(portRef)) ?? '')).data);
    const functions = Array.isArray(port.functions) ? port.functions.map(record) : null;
    if (!functions) { errors.push(`port def ${portRef} does not list its functions`); continue; }
    const mapped: AssemblyPortFn[] = [];
    for (const fn of functions) {
      const returns = text(fn.returns);
      const name = text(fn.function);
      const classified = classifyPortReturn(returns);
      if (classified === null) {
        errors.push(`port ${def.entityId} function ${name || '(unnamed)'} returns ${returns || 'unknown'}: a return that holds the record is Row, Row | null, Row[] or { items: Row[] }`);
        continue;
      }
      const params = Array.isArray(fn.params) ? fn.params.map(record).map(param => ({ name: text(param.name), type: text(param.type) || 'unknown', ...(param.optional === true ? { optional: true } : {}) })) : [];
      mapped.push({ name, params, returns: returns || 'unknown', shape: classified.shape, nullable: classified.nullable });
    }
    if (mapped.some(fn => !fn.name)) errors.push(`port def ${portRef} has a function without a name`);
    derived.push({ entityId: def.entityId, fields: computed, functions: mapped, portEntities });
  }
  const dependency = derivedDependencyStop(derived);
  if (dependency) errors.push(dependency);
  const declared = await declaredErrors(reader, moduleName);
  errors.push(...declared.problems);
  if (errors.length) return { input: null, errors };
  const title = text(record(parseDefsText((await reader.read(`l4/${moduleName}/module.defs.ts`)) ?? '')).title);
  const refusalTexts = await hasV3Usecase(reader, moduleName);
  return { input: { moduleName, project, ...(title ? { title } : {}), ...(refusalTexts ? { refusalTexts: true as const } : {}), entities, grants, events, errors: declared.errors, ...(derived.some(item => item.fields.length > 0) ? { derived } : {}) }, errors: [] };
}
