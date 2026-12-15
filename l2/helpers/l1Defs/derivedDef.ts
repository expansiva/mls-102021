/// <mls fileReference="_102021_/l2/helpers/l1Defs/derivedDef.ts" enhancement="_blank"/>

import { L1_DEFS_SCHEMA_VERSION } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

/**
 * d1_477 s1d. The def of the derived fields of ONE entity (`layer_2_application/derived/<Entity>Derived.defs.ts`): one def, one `.ts`. It exists only for an entity that has a
 * derived field the record does NOT carry. The account of each is written ONCE, here, by the model; the assembly fills the record the port returns, so every use case sees the same value.
 */
export type L1DerivedAnswer = 'computed' | 'platform' | 'gap';

export interface L1DerivedField {
  /** The path of the field in the record, as the port names it. */
  field: string;
  answer: L1DerivedAnswer;
  /** computed: the rules of the L4 that say it, the data the account uses (every one), the account in words, how it is read for a whole list, the port functions it calls. */
  rules?: string[];
  from?: string[];
  how?: string;
  list?: string;
  ports?: string[];
  /** platform: the function of the port that fills it from a call of the platform, and the phrase of the L4 it rests on. */
  portFunction?: string;
  basis?: string;
  /** gap: what is missing. */
  gap?: { what: string; basedOn: string[] };
}

export interface L1DerivedDef {
  artifactType: 'l1Derived';
  schemaVersion: typeof L1_DEFS_SCHEMA_VERSION;
  generatedBy: 'agentDefsL1';
  entityId: string;
  /** The L4 revision the answers were given on, and the hash of what they rest on directly (the rules they cite, the fields they read, the field itself): a change of either asks again. */
  l4Revision?: string;
  slice?: Record<string, string>;
  fields: L1DerivedField[];
}

export function derivedDefFolder(moduleName: string): string {
  return `${moduleName}/layer_2_application/derived`;
}

export function derivedDefRef(moduleName: string, entityId: string): string {
  return `${derivedDefFolder(moduleName)}/${entityId}Derived.defs.ts`;
}

export function buildDerivedDef(entityId: string, fields: readonly L1DerivedField[], basis: { l4Revision?: string; slice?: Record<string, string> } = {}): L1DerivedDef {
  const ordered = [...fields].sort((left, right) => left.field.localeCompare(right.field, 'en'));
  return { artifactType: 'l1Derived', schemaVersion: L1_DEFS_SCHEMA_VERSION, generatedBy: 'agentDefsL1', entityId, ...(basis.l4Revision ? { l4Revision: basis.l4Revision } : {}), ...(basis.slice ? { slice: basis.slice } : {}), fields: ordered };
}

export function renderDerivedDef(def: L1DerivedDef): string {
  return `export const definition = ${JSON.stringify(def, null, 2)} as const;\n`;
}

const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string' && item.length > 0);

/** The shape of the def: the same one for the model's answer after the code keeps what each answer needs. */
export function checkDerivedShape(def: unknown): string[] {
  if (!def || typeof def !== 'object' || Array.isArray(def)) return ['the derived def is not an object'];
  const row = def as Record<string, unknown>;
  const errors: string[] = [];
  if (row.artifactType !== 'l1Derived') errors.push('artifactType must be l1Derived');
  if (typeof row.entityId !== 'string' || !row.entityId) errors.push('entityId must be a text');
  if (!Array.isArray(row.fields)) return [...errors, 'fields must be a list'];
  row.fields.forEach((item, index) => {
    const at = `fields ${index}`;
    const field = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    if (typeof field.field !== 'string' || !field.field) errors.push(`${at} field must be a text`);
    if (field.answer === 'computed') {
      if (!isStrings(field.from) || field.from.length === 0) errors.push(`${at} computed needs from`);
      if (!isStrings(field.rules)) errors.push(`${at} computed needs rules (a list, empty when no rule says it)`);
      if (typeof field.how !== 'string' || !field.how.trim()) errors.push(`${at} computed needs how`);
      if (typeof field.list !== 'string' || !field.list.trim()) errors.push(`${at} computed needs list (how it is read for a whole list)`);
      if (!isStrings(field.ports) || field.ports.length === 0) errors.push(`${at} computed needs ports`);
    } else if (field.answer === 'platform') {
      if (typeof field.portFunction !== 'string' || !field.portFunction) errors.push(`${at} platform needs portFunction`);
      if (typeof field.basis !== 'string' || !field.basis.trim()) errors.push(`${at} platform needs basis`);
    } else if (field.answer === 'gap') {
      const gap = field.gap && typeof field.gap === 'object' ? field.gap as Record<string, unknown> : null;
      if (!gap || typeof gap.what !== 'string' || !gap.what.trim() || !isStrings(gap.basedOn) || gap.basedOn.length === 0) errors.push(`${at} gap needs what and basedOn`);
    } else errors.push(`${at} answer must be computed, platform or gap`);
  });
  return errors;
}
