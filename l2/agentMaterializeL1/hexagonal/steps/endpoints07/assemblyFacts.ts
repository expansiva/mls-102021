/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.ts" enhancement="_blank"/>

import { assemblyDefRef, checkAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import type { AssemblyInput } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';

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
  const adapterRefs = (await reader.list(`${moduleName}/layer_1_external/adapters`)).filter(ref => ref.endsWith('Adapter.defs.ts'));
  const errors = checkAssemblyDef(def, moduleName, {
    adapterDefs: adapterRefs,
    grantIds: grantRows.map(item => text(item.grantId)).filter(Boolean),
    eventIds: outbound.map(item => text(item.event)).filter(Boolean),
    derivedDefs: (await reader.list(`${moduleName}/layer_2_application/derived`)).filter(ref => ref.endsWith('Derived.defs.ts')),
  });
  if (!accessRef || (await reader.read(accessRef)) === null) errors.push(`access ${accessRef || '(none)'} does not exist`);
  if (!integrationRef || (await reader.read(integrationRef)) === null) errors.push(`integration ${integrationRef || '(none)'} does not exist`);
  if (errors.length) return { input: null, errors };
  const entities: Array<{ entityId: string; family: 'tdm' | 'ddm' | 'mdm' }> = [];
  for (const ref of row.adapters as string[]) {
    const adapter = record(record(parseDefsText((await reader.read(ref)) ?? '')).data);
    const entityId = text(adapter.entityId);
    const family = text(adapter.family);
    if (!entityId || (family !== 'tdm' && family !== 'ddm' && family !== 'mdm')) { errors.push(`adapter def ${ref} does not say its entity and its family`); continue; }
    entities.push({ entityId, family });
  }
  const grants = (row.grants as string[]).map(grantId => {
    const found = grantRows.find(item => text(item.grantId) === grantId);
    return { grantId, actorRef: text(found?.actorRef), scopeMode: text(record(found?.dataScope).mode) };
  });
  for (const grant of grants) if (!grant.actorRef) errors.push(`grant ${grant.grantId} has no actor in ${accessRef}`);
  const events = (row.events as string[]).map(eventId => {
    const found = outbound.find(item => text(item.event) === eventId);
    return { eventId, entityId: text(found?.on).split('.')[0] ?? '' };
  });
  for (const event of events) {
    if (!event.entityId) errors.push(`event ${event.eventId} has no \`on\` in ${integrationRef}`);
    else if (!entities.some(entity => entity.entityId === event.entityId)) errors.push(`event ${event.eventId} is bound to ${event.entityId}, which has no adapter def`);
  }
  if (errors.length) return { input: null, errors };
  return { input: { moduleName, project, entities, grants, events }, errors: [] };
}
