/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/d1Stor.ts" enhancement="_blank"/>

import { type D1FileInfo, assertShortName, displayPath } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.js';
import { createStorFile } from '/_102027_/l2/libStor.js';

type ReadableFile = {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
};

export async function readText(file: D1FileInfo): Promise<string | null> {
  assertShortName(file.shortName);
  const stored = mls.stor.files[mls.stor.getKeyToFile(file)] as ReadableFile | undefined;
  if (!stored || stored.status === 'deleted') return null;
  if (stored.getValueInfo) {
    try {
      const local = await stored.getValueInfo();
      if (typeof local?.content === 'string') return local.content;
    } catch { /* index content is the fallback */ }
  }
  if (!stored.getContent) return null;
  const content = await stored.getContent();
  if (typeof content === 'string') return content;
  if (file.extension === '.json' && content && typeof content === 'object') {
    return `${JSON.stringify(content, null, 2)}\n`;
  }
  return null;
}

export async function writeText(file: D1FileInfo, content: string): Promise<void> {
  assertShortName(file.shortName);
  const key = mls.stor.getKeyToFile(file);
  const stored = mls.stor.files[key];
  if (!stored || stored.status === 'deleted') {
    if (stored && stored.status === 'deleted') {
      stored.status = 'changed';
      await mls.stor.localStor.setContent(stored, { contentType: 'string', content });
      return;
    }
    await createStorFile({ ...file, source: content, status: 'new' }, false, false, false);
    return;
  }
  await mls.stor.localStor.setContent(stored, { contentType: 'string', content });
}

/** Writes JSON and returns the exact bytes stored. */
export async function writeJson(file: D1FileInfo, value: unknown): Promise<string> {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  await writeText(file, text);
  return text;
}

/**
 * Removes one own product def. A directory is not a file, a `.ts` output is
 * not a def, and this is not `/rebuild all`.
 */
export async function removeDefFile(file: D1FileInfo): Promise<void> {
  const moduleName = file.folder.split('/')[0] || '';
  const pipeline = `${moduleName}/pipeline`;
  const ownProduct = !!moduleName
    && file.extension === '.defs.ts'
    && !!file.shortName
    && !file.shortName.includes('.')
    && !file.shortName.includes('/')
    && (file.folder === moduleName || file.folder.startsWith(`${moduleName}/`))
    && file.folder !== pipeline
    && !file.folder.startsWith(`${pipeline}/`);
  if (!ownProduct) throw new Error(`agentDefsL1 refuses to remove ${displayPath(file)}`);
  await deleteOne(file);
}

/**
 * Same browser path the Studio uses to remove a file (libStor): a new file leaves the
 * stor; any other file keeps its trash content and is marked deleted.
 */
async function deleteOne(file: D1FileInfo): Promise<void> {
  const key = mls.stor.getKeyToFile(file);
  const stored = mls.stor.files[key];
  if (!stored || stored.status === 'deleted') return;
  if (stored.status === 'new') {
    await mls.stor.localStor.setContent(stored, { contentType: 'string', content: null });
    delete mls.stor.files[key];
    return;
  }
  const content = await stored.getContent() as string;
  await mls.stor.localStor.setContent(stored, {
    content,
    contentType: 'string',
    originalShortName: stored.shortName,
    originalProject: stored.project,
  });
  stored.status = 'deleted';
}
