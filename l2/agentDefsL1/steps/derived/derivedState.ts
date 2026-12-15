/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/derivedState.ts" enhancement="_blank"/>

import { derivedDefFolder, type L1DerivedField } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { derivedSlice, sliceChanged } from '/_102021_/l2/agentDefsL1/steps/derived/derivedSlice.js';
import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { entitiesNeedingDerived } from '/_102021_/l2/agentDefsL1/steps/derived/derivedFacts.js';

interface StorFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

async function textOf(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  const content = file.getContent ? await file.getContent() : '';
  return typeof content === 'string' ? content : '';
}

/** Why a derived def does not hold today: none, the fields it answers are not the ones the record lacks, or what it rests on changed in the L4. Empty when it holds. */
async function whyNotKept(project: number, moduleName: string, inventory: ModuleInventory, entityId: string, notCarried: readonly string[]): Promise<string> {
  const ref = `${moduleName}/layer_2_application/derived/${entityId}Derived.defs.ts`;
  const info = { project, level: 1, folder: derivedDefFolder(moduleName), shortName: `${entityId}Derived`, extension: '.defs.ts' };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!file || file.status === 'deleted') return 'no derived def';
  const text = await textOf(file);
  let def: { fields?: L1DerivedField[]; slice?: Record<string, string> };
  try {
    def = JSON.parse(text.slice(text.indexOf('= {') + 2, text.lastIndexOf(' as const'))) as typeof def;
  } catch (error) {
    // A derived def that does not read is not "missing": the round stops with the name of the file.
    throw new Error(`${ref} could not be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  const have = (def.fields ?? []).map(item => item.field).sort();
  const want = [...notCarried].sort();
  if (have.length !== want.length || !have.every((name, index) => name === want[index])) return `the fields it answers (${have.join(', ') || 'none'}) are not the ones the record lacks (${want.join(', ')})`;
  const changed = sliceChanged(def.slice, derivedSlice(inventory, entityId, def.fields ?? []));
  return changed.length ? `the L4 changed under it: ${changed.join(', ')}` : '';
}

export interface MissingDerived {
  entityId: string;
  notCarried: string[];
  /** Why it is asked: no def, other fields, or what changed in the L4. */
  reason: string;
}

/** The entities that have a derived field the record does not carry and no derived def that answers it: the phase 3 does not start for them. */
export async function missingDerived(project: number, moduleName: string, inventory: ModuleInventory): Promise<MissingDerived[]> {
  const missing: MissingDerived[] = [];
  for (const item of entitiesNeedingDerived(inventory.entities, inventory.moduleName)) {
    const reason = await whyNotKept(project, moduleName, inventory, item.entityId, item.notCarried);
    if (reason) missing.push({ entityId: item.entityId, notCarried: item.notCarried, reason });
  }
  return missing;
}

export function missingDerivedText(moduleName: string, missing: readonly MissingDerived[]): string {
  return `${moduleName} has derived fields that the record does not carry and nobody explains: ${missing.map(item => `${item.entityId} (${item.notCarried.join(', ')}${item.reason === 'no derived def' ? '' : `; ${item.reason}`})`).join('; ')}. Run @@agentDefsL1 ${moduleName} /derived first.`;
}
