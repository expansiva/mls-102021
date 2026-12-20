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

/**
 * Called before a def is written. A def whose content differs from the one on disk deletes the `.ts` beside it (same stem, extension exactly `.ts`),
 * so the materializer makes that unit again. A def with the same content, a new def and a def of another kind delete nothing.
 * Returns the path of the `.ts` it deleted, relative to the module.
 */
export async function dropTsOfMovedDef(project: number, moduleName: string, rel: string, next: string): Promise<string | undefined> {
  if (!tsFollowsDef(rel)) return undefined;
  const slash = rel.lastIndexOf('/');
  const folder = slash < 0 ? moduleName : `${moduleName}/${rel.slice(0, slash)}`;
  const shortName = rel.slice(slash + 1, -'.defs.ts'.length);
  const def = mls.stor.files[mls.stor.getKeyToFile({ project, level: 1, folder, shortName, extension: '.defs.ts' } as mls.stor.IFileInfo)] as StorFile | undefined;
  if (!def || def.status === 'deleted' || await readText(def) === next) return undefined;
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
