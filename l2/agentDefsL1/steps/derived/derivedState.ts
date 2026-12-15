/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/derivedState.ts" enhancement="_blank"/>

import { derivedDefFolder } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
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

/** The derived def that exists for an entity answers exactly the fields the record lacks now. */
async function answers(project: number, moduleName: string, entityId: string, notCarried: readonly string[]): Promise<boolean> {
  const info = { project, level: 1, folder: derivedDefFolder(moduleName), shortName: `${entityId}Derived`, extension: '.defs.ts' };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!file || file.status === 'deleted') return false;
  const text = await textOf(file);
  try {
    const def = JSON.parse(text.slice(text.indexOf('= {') + 2, text.lastIndexOf(' as const'))) as { fields?: Array<{ field: string }> };
    const have = (def.fields ?? []).map(item => item.field).sort();
    const want = [...notCarried].sort();
    return have.length === want.length && have.every((name, index) => name === want[index]);
  } catch { return false; }
}

export interface MissingDerived {
  entityId: string;
  notCarried: string[];
}

/** The entities that have a derived field the record does not carry and no derived def that answers it: the phase 3 does not start for them. */
export async function missingDerived(project: number, moduleName: string, inventory: ModuleInventory): Promise<MissingDerived[]> {
  const missing: MissingDerived[] = [];
  for (const item of entitiesNeedingDerived(inventory.entities)) if (!(await answers(project, moduleName, item.entityId, item.notCarried))) missing.push({ entityId: item.entityId, notCarried: item.notCarried });
  return missing;
}

export function missingDerivedText(moduleName: string, missing: readonly MissingDerived[]): string {
  return `${moduleName} has derived fields that the record does not carry and nobody explains: ${missing.map(item => `${item.entityId} (${item.notCarried.join(', ')})`).join('; ')}. Run @@agentDefsL1 ${moduleName} /derived first.`;
}
