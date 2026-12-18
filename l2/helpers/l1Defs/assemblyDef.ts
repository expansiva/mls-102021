/// <mls fileReference="_102021_/l2/helpers/l1Defs/assemblyDef.ts" enhancement="_blank"/>

import { L1_DEFS_SCHEMA_VERSION } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

/**
 * d1_477 s1c. The def of the assembly of a module (`layer_1_external/assembly.defs.ts`): one def, one `.ts`. It POINTS, it does not repeat: the adapter defs of the
 * module (the family, the table and the entity are read from them), the ids of the grants (the actor and the scope are read from `access.defs.ts`), the ids of the
 * events (the event and its entity are read from `integration.defs.ts`). The defs agent writes it by code in step 4 of the phase 3; the materializer reads only it.
 */
export interface L1AssemblyDef {
  artifactType: 'l1Assembly';
  schemaVersion: typeof L1_DEFS_SCHEMA_VERSION;
  generatedBy: 'agentDefsL1';
  moduleName: string;
  /** Refs of the adapter defs of the module, `<module>/layer_1_external/adapters/<Entity>Adapter.defs.ts`. */
  adapters: string[];
  /** Ref of the access of the L4 and the ids of the grants it holds. */
  access: string;
  grants: string[];
  /** Ref of the integration of the L4 and the ids of the events it publishes. */
  integration: string;
  events: string[];
  /** Refs of the derived defs of the module (`<module>/layer_2_application/derived/<Entity>Derived.defs.ts`): the account of each derived field the record does not carry. */
  derived: string[];
}

/** What the module has today, read from where each thing lives. */
export interface AssemblyFacts {
  adapterDefs: readonly string[];
  grantIds: readonly string[];
  eventIds: readonly string[];
  derivedDefs: readonly string[];
}

const sorted = (items: readonly string[]): string[] => [...new Set(items)].sort((left, right) => left.localeCompare(right, 'en'));

export function assemblyDefRef(moduleName: string): string {
  return `${moduleName}/layer_1_external/assembly.defs.ts`;
}

export function buildAssemblyDef(moduleName: string, facts: AssemblyFacts): L1AssemblyDef {
  return {
    artifactType: 'l1Assembly',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    moduleName,
    adapters: sorted(facts.adapterDefs),
    access: `l4/${moduleName}/access.defs.ts`,
    grants: sorted(facts.grantIds),
    integration: `l4/${moduleName}/integration.defs.ts`,
    events: sorted(facts.eventIds),
    derived: sorted(facts.derivedDefs),
  };
}

export function renderAssemblyDef(project: number, def: L1AssemblyDef): string {
  return [
    `/// <mls fileReference="_${project}_/l1/${def.moduleName}/layer_1_external/assembly.defs.ts" enhancement="_blank"/>`,
    '',
    `export const definition = ${JSON.stringify(def, null, 2)} as const;`,
    '',
    'export default definition;',
    '',
  ].join('\n');
}

const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string' && item.length > 0);

/**
 * The conference, in both directions, in step 4 and in the materialization: a reference that does not exist, and an item of the module that the def does not point,
 * stop with the name. A def that is not of this shape stops too.
 */
export function checkAssemblyDef(def: unknown, moduleName: string, facts: AssemblyFacts): string[] {
  if (!def || typeof def !== 'object' || Array.isArray(def)) return ['the assembly def is not an object'];
  const row = def as Record<string, unknown>;
  const errors: string[] = [];
  if (row.artifactType !== 'l1Assembly') errors.push('artifactType must be l1Assembly');
  if (row.moduleName !== moduleName) errors.push(`moduleName must be ${moduleName}`);
  if (typeof row.access !== 'string' || !row.access) errors.push('access must name the access of the L4');
  if (typeof row.integration !== 'string' || !row.integration) errors.push('integration must name the integration of the L4');
  if (!isStrings(row.adapters)) errors.push('adapters must be a list of adapter defs');
  if (!isStrings(row.grants)) errors.push('grants must be a list of ids');
  if (!isStrings(row.events)) errors.push('events must be a list of ids');
  if (!isStrings(row.derived)) errors.push('derived must be a list of derived defs');
  if (errors.length) return errors;
  const both = (kind: string, pointed: readonly string[], existing: readonly string[]): void => {
    for (const item of pointed) if (!existing.includes(item)) errors.push(`${kind} ${item} is pointed by the assembly and the module has none`);
    for (const item of existing) if (!pointed.includes(item)) errors.push(`${kind} ${item} is in the module and the assembly does not point it`);
  };
  both('adapter def', row.adapters as string[], facts.adapterDefs);
  both('grant', row.grants as string[], facts.grantIds);
  both('event', row.events as string[], facts.eventIds);
  both('derived def', row.derived as string[], facts.derivedDefs);
  return errors;
}
