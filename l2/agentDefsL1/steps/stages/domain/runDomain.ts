/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/runDomain.ts" enhancement="_blank"/>

import { buildDomain, type DomainSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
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

/** Stage 1 runner. Writes the domain from the L4 ontology. No model. */
export async function runDomainStage1(request: StageRunRequest): Promise<StageRunResult> {
  const sources = await readL4(request.project, request.moduleName);
  return { files: buildDomain(request.project, request.moduleName, sources) };
}

async function readL4(project: number, moduleName: string): Promise<DomainSourceFile[]> {
  const found: DomainSourceFile[] = [];
  for (const file of levelFiles(project, 4, moduleName)) {
    const rel = relative(moduleName, file);
    const ontology = rel.startsWith('ontology/') && rel.endsWith('.defs.ts') && !rel.endsWith('index.defs.ts');
    if (!ontology) continue;
    found.push({ path: `l4/${moduleName}/${rel}`, text: await readText(file) });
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
