/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/ports/runPorts.ts" enhancement="_blank"/>

import { buildStagePorts, type StagePortSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import type { StageRunRequest, StageRunResult } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';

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

interface FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

/** Stage 2 runner. Writes the ports from the L4 ontology and the stage 1 entity defs. No model. */
export async function runPortsStage2(request: StageRunRequest): Promise<StageRunResult> {
  const l4 = await readModuleFiles(request.project, request.moduleName, 4, isStage2L4);
  const entities = await readModuleFiles(request.project, request.moduleName, 1, isEntityDef);
  const built = buildStagePorts(request.project, request.moduleName, l4, entities);
  await writeReport(request.project, request.moduleName, built.gaps);
  return { files: built.files };
}

function isStage2L4(rel: string): boolean {
  const ontology = rel.startsWith('ontology/') && rel.endsWith('.defs.ts') && !rel.endsWith('index.defs.ts');
  return ontology || rel === 'integration.defs.ts';
}

function isEntityDef(rel: string): boolean {
  return rel.startsWith('layer_3_domain/entities/') && rel.endsWith('.defs.ts');
}

async function readModuleFiles(
  project: number,
  moduleName: string,
  level: number,
  keep: (rel: string) => boolean,
): Promise<StagePortSourceFile[]> {
  const found: StagePortSourceFile[] = [];
  for (const file of levelFiles(project, level, moduleName)) {
    const rel = relative(moduleName, file);
    if (!keep(rel)) continue;
    const root = level === 4 ? 'l4' : 'l1';
    found.push({ path: `${root}/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return found;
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

function relative(moduleName: string, file: StorFile): string {
  const folder = String(file.folder ?? '');
  const rest = folder === moduleName ? '' : folder.slice(moduleName.length + 1);
  const name = `${file.shortName ?? ''}${file.extension ?? ''}`;
  return rest ? `${rest}/${name}` : name;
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

/** Report only. Not a stage file. Read by the planner after `/stage 2`. */
async function writeReport(project: number, moduleName: string, gaps: readonly unknown[]): Promise<void> {
  const info: FileInfo = {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1`,
    shortName: 'stage2',
    extension: '.json',
  };
  const text = `${JSON.stringify({ generatedBy: 'agentDefsL1', module: moduleName, gaps }, null, 2)}\n`;
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created as StorFile;
  }
  await mls.stor.localStor.setContent(stored as unknown as mls.stor.IFileInfo, { contentType: 'string', content: text });
}
