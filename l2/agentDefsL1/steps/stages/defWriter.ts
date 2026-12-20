/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/defWriter.ts" enhancement="_blank"/>

import { DEF_FOLDERS, type DefKind } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

/**
 * Def kinds whose `.ts` the materializer decides by existence alone: it makes the file only when it is absent and never reads a hash.
 * A route page is not one of them: `routes10` redoes a route when its own def moves, so the page file stays.
 */
const TS_FOLLOWS_DEF: ReadonlySet<DefKind> = new Set<DefKind>(['entity', 'port', 'usecase', 'persistence', 'assembly']);

interface StorFile {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

/** True for `<folder>/<stem>.defs.ts` when `<folder>` is the folder of a kind in `TS_FOLLOWS_DEF` (the folder comes from `layout.ts`). */
export function tsFollowsDef(rel: string): boolean {
  if (!rel.endsWith('.defs.ts')) return false;
  const slash = rel.lastIndexOf('/');
  const folder = slash < 0 ? '' : rel.slice(0, slash);
  return DEF_FOLDERS.some(entry => entry.folder === folder && TS_FOLLOWS_DEF.has(entry.kind));
}

const REMOVED_FILE = { shortName: 'removed', extension: '.json' } as const;

function removedInfo(project: number, moduleName: string): mls.stor.IFileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, ...REMOVED_FILE } as mls.stor.IFileInfo;
}

async function sha256Of(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readRemoved(project: number, moduleName: string): Promise<Record<string, string>> {
  const file = mls.stor.files[mls.stor.getKeyToFile(removedInfo(project, moduleName))] as StorFile | undefined;
  if (!file || file.status === 'deleted') return {};
  try {
    const parsed = JSON.parse(await readText(file)) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, string> : {};
  } catch (error) {
    console.warn(`defWriter: ${moduleName}/pipeline/agentDefsL1/removed.json was not read, so the defs a reopen deleted lose their comparison: ${error instanceof Error ? error.message : String(error)}`);
    return {};
  }
}

async function writeRemoved(project: number, moduleName: string, removed: Record<string, string>): Promise<void> {
  const info = removedInfo(project, moduleName);
  const key = mls.stor.getKeyToFile(info);
  let file = mls.stor.files[key] as StorFile | undefined;
  if (Object.keys(removed).length === 0) {
    if (file && file.status !== 'deleted') {
      const { deleteFile } = await import('/_102027_/l2/libStor.js');
      await deleteFile(file as unknown as mls.stor.IFileInfo);
    }
    return;
  }
  if (!file || file.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' } as mls.stor.IFileInfo);
    if (!created) throw new Error(`defWriter: could not create ${moduleName}/pipeline/agentDefsL1/removed.json`);
    file = created as unknown as StorFile;
  }
  await mls.stor.localStor.setContent(file as unknown as mls.stor.IFileInfo, { contentType: 'string', content: `${JSON.stringify(removed, null, 2)}\n` });
}

function locateDef(project: number, moduleName: string, rel: string): { folder: string; shortName: string } {
  const slash = rel.lastIndexOf('/');
  return { folder: slash < 0 ? moduleName : `${moduleName}/${rel.slice(0, slash)}`, shortName: rel.slice(slash + 1, -'.defs.ts'.length) };
}

/**
 * Called by a stage that deletes a def it will write again (`/stage N reopen`, with or without `keep`), before the delete.
 * It keeps the hash of the def, so the writer can still tell later, in this command or the next, whether the def moved.
 * A def of another kind keeps nothing.
 */
export async function rememberRemovedDef(project: number, moduleName: string, rel: string): Promise<void> {
  if (!tsFollowsDef(rel)) return;
  const { folder, shortName } = locateDef(project, moduleName, rel);
  const def = mls.stor.files[mls.stor.getKeyToFile({ project, level: 1, folder, shortName, extension: '.defs.ts' } as mls.stor.IFileInfo)] as StorFile | undefined;
  if (!def || def.status === 'deleted') return;
  const removed = await readRemoved(project, moduleName);
  removed[rel] = await sha256Of(await readText(def));
  await writeRemoved(project, moduleName, removed);
}

/**
 * Called before a def is written. A def whose content differs from the one before deletes the `.ts` beside it (same stem, extension exactly `.ts`),
 * so the materializer makes that unit again. The one before is the def on disk, or, when a reopen deleted it, the hash `rememberRemovedDef` kept.
 * A def with the same content, a new def (no def on disk and none remembered) and a def of another kind delete nothing.
 * Returns the path of the `.ts` it deleted, relative to the module.
 */
export async function dropTsOfMovedDef(project: number, moduleName: string, rel: string, next: string): Promise<string | undefined> {
  if (!tsFollowsDef(rel)) return undefined;
  const { folder, shortName } = locateDef(project, moduleName, rel);
  const def = mls.stor.files[mls.stor.getKeyToFile({ project, level: 1, folder, shortName, extension: '.defs.ts' } as mls.stor.IFileInfo)] as StorFile | undefined;
  let moved: boolean;
  if (def && def.status !== 'deleted') {
    moved = await readText(def) !== next;
  } else {
    const removed = await readRemoved(project, moduleName);
    const was = removed[rel];
    if (was === undefined) return undefined;
    moved = was !== await sha256Of(next);
    delete removed[rel];
    await writeRemoved(project, moduleName, removed);
  }
  if (!moved) return undefined;
  const ts = mls.stor.files[mls.stor.getKeyToFile({ project, level: 1, folder, shortName, extension: '.ts' } as mls.stor.IFileInfo)] as StorFile | undefined;
  if (!ts || ts.status === 'deleted') return undefined;
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  await deleteFile(ts as unknown as mls.stor.IFileInfo);
  return `${rel.slice(0, -'.defs.ts'.length)}.ts`;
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
