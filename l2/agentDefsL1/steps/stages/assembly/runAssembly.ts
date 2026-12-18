/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/assembly/runAssembly.ts" enhancement="_blank"/>

import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import type { StageRunRequest, StageRunResult, StageWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { buildAssemblyDef, checkAssemblyDef, renderAssemblyDef, type AssemblyFacts } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';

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

const ASSEMBLY_FILE = `${folderFor('assembly').folder}/assembly.defs.ts`;

/** Stage 6 runner. Points the stage 5 adapters, the L4 grants and the outbound events. No model, no derived, no transaction. */
export async function runAssemblyStage6(request: StageRunRequest): Promise<StageRunResult> {
  const { project, moduleName } = request;
  const facts = await readFacts(project, moduleName);
  const def = buildAssemblyDef(moduleName, facts);
  const errors = checkAssemblyDef(def, moduleName, facts);
  if (errors.length > 0) throw new Error(`assembly: ${errors.join('; ')}`);
  const content = renderAssemblyDef(project, def);
  const current = await readRel(project, moduleName, ASSEMBLY_FILE);
  if (current === content) return { files: [] };
  const file: StageWrittenFile = { path: ASSEMBLY_FILE, content };
  return { files: [file] };
}

async function readFacts(project: number, moduleName: string): Promise<AssemblyFacts> {
  const persistence = `${moduleName}/${folderFor('persistence').folder}`;
  const adapters: string[] = [];
  for (const file of levelFiles(project, 1, moduleName)) {
    if (String(file.folder ?? '') !== persistence || file.extension !== '.defs.ts') continue;
    const shortName = String(file.shortName ?? '');
    if (!shortName.endsWith('Adapter')) continue;
    adapters.push(`${moduleName}/${folderFor('persistence').folder}/${shortName}.defs.ts`);
  }
  if (adapters.length === 0) throw new Error('assembly: no persistence adapter');
  const access = await readAccess(project, moduleName);
  if (!access) throw new Error('assembly: access.defs.ts is absent');
  return {
    adapterDefs: adapters,
    grantIds: access,
    eventIds: await readOutboundEvents(project, moduleName),
    derivedDefs: [],
  };
}

async function readAccess(project: number, moduleName: string): Promise<string[] | null> {
  for (const file of levelFiles(project, 4, moduleName)) {
    if (String(file.folder ?? '') !== moduleName || file.shortName !== 'access' || file.extension !== '.defs.ts') continue;
    const path = `_${project}_/l4/${moduleName}/access.defs.ts`;
    const value = asRecord(parseDefObject(await readText(file), path), path);
    if (!Array.isArray(value.grants)) throw new Error('assembly: access.defs.ts has no grants');
    const ids: string[] = [];
    for (const item of value.grants) {
      const row = asRecord(item, 'access grant');
      if (typeof row.grantId !== 'string' || !row.grantId) throw new Error('assembly: a grant has no grantId');
      ids.push(row.grantId);
    }
    return ids;
  }
  return null;
}

async function readOutboundEvents(project: number, moduleName: string): Promise<string[]> {
  const folder = `${moduleName}/${folderFor('integration').folder}`;
  for (const file of levelFiles(project, 1, moduleName)) {
    if (String(file.folder ?? '') !== folder || file.shortName !== 'outbound' || file.extension !== '.defs.ts') continue;
    const path = `${folder}/outbound.defs.ts`;
    const value = asRecord(parseDefObject(await readText(file), path), path);
    const data = asRecord(value.data, 'outbound data');
    if (!Array.isArray(data.events)) throw new Error('assembly: outbound has no events');
    const ids: string[] = [];
    for (const item of data.events) {
      const row = asRecord(item, 'outbound event');
      if (typeof row.id !== 'string' || !row.id) throw new Error('assembly: an outbound event has no id');
      ids.push(row.id);
    }
    return ids;
  }
  return [];
}

function levelFiles(project: number, level: number, moduleName: string): StorFile[] {
  const found: StorFile[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || Number(file.level) !== level || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    if (folder !== moduleName && !folder.startsWith(`${moduleName}/`)) continue;
    found.push(file);
  }
  return found;
}

async function readRel(project: number, moduleName: string, rel: string): Promise<string | undefined> {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? moduleName : `${moduleName}/${rel.slice(0, slash)}`;
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  const info = { project, level: 1, folder: dir, shortName: base.slice(0, dot), extension: base.slice(dot) };
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!existing || existing.status === 'deleted') return undefined;
  return readText(existing);
}

async function readText(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`assembly: ${where} is not an object`);
  return value as Record<string, unknown>;
}
