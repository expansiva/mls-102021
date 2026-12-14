/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/d1Write.ts" enhancement="_blank"/>

import type { D1FileInfo } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.js';
import { fileInfoFromDisplay } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Io.js';
import { parseDefinitionSource } from '/_102021_/l2/helpers/l1Defs/definition.js';

const PIPELINE_MARKER = 'export const pipeline = ';

/**
 * The file identity of a def. Qualified `_project_/l1/...` and logical `l1/...`
 * both go through fileInfoFromDisplay, which is the same parser input20 uses.
 */
export function artifactFile(project: number, defPath: string): D1FileInfo | null {
  if (!Number.isInteger(project) || project < 1 || defPath.includes('..')) return null;
  const qualified = /^_(\d+)_\/(l\d+\/.+)$/.exec(defPath);
  let logical = '';
  if (qualified) {
    if (Number(qualified[1]) !== project) return null;
    logical = qualified[2];
  } else if (/^l\d+\//.test(defPath)) logical = defPath;
  else return null;
  return fileInfoFromDisplay(project, logical);
}

/**
 * Reads the v2 definition. A pipeline or agent export is refused: null, not a
 * silent drop of the second value.
 */
export function parseRendered(source: string): { definition: unknown } | null {
  if (source.includes(PIPELINE_MARKER)) return null;
  const parsed = parseDefinitionSource(source);
  if ('issues' in parsed) return null;
  return { definition: parsed.definition };
}
