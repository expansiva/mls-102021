/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50MdmBinding.ts" enhancement="_blank"/>

import type { D1FileInfo } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.js';

/** Classification file the agent reads with `readText`. No disk path. Never imported. */
const PLATFORM_KEYS_FILE: D1FileInfo = {
  project: 102034,
  level: 1,
  folder: 'mdm/defs',
  shortName: 'platformDetailKeys',
  extension: '.ts',
};

const PLATFORM_KEYS_FILE_NAME = `${PLATFORM_KEYS_FILE.shortName}${PLATFORM_KEYS_FILE.extension}`;

const ENGINE_KEYS = new Set<string>([
  'mdmId', 'subtype', 'status', 'moduleTypes', 'tags', 'relationshipRefs',
  'mergedInto', 'createdAt', 'updatedAt', 'namespaces',
]);

const UNRECOGNIZED_PLATFORM_SET = `MDM_PLATFORM_DETAIL_KEYS set was not recognized in ${PLATFORM_KEYS_FILE_NAME}.`;

let platformKeys: ReadonlySet<string> | null = null;

/** Literals and `...Name` spreads. Anything else is an unrecognized form. */
function setElements(body: string): { literals: string[]; spreads: string[] } | null {
  const literals: string[] = [];
  const spreads: string[] = [];
  const token = /'([^'\\]*)'|"([^"\\]*)"|\.\.\.\s*([A-Za-z_][A-Za-z0-9_]*)|([,\s]+)/g;
  let end = 0;
  for (const match of body.matchAll(token)) {
    if (match.index !== end) return null;
    end = match.index + match[0].length;
    if (match[3]) spreads.push(match[3]);
    else if (match[1] != null || match[2] != null) literals.push((match[1] ?? match[2]) as string);
  }
  if (end !== body.length) return null;
  if (literals.length === 0 && spreads.length === 0) return null;
  return { literals, spreads };
}

/** `export const Name = [ '…', … ] as const` in the same classification file. */
function exportedConstArray(text: string, name: string): string[] | null {
  const block = new RegExp(
    `export\\s+const\\s+${name}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as\\s+const\\b`,
  ).exec(text);
  if (!block) return null;
  const elements = setElements(block[1]);
  if (!elements || elements.spreads.length > 0) return null;
  return elements.literals;
}

/**
 * Keys `entity.update` accepts as a caller patch: `MDM_PLATFORM_DETAIL_KEYS`
 * read from the classification file, minus `ENGINE_KEYS`.
 * The set may list string literals and spreads of `export const` arrays in the
 * same text. A missing export, an unrecognized form, or an empty read throws
 * with the file name. A spread whose name is not in the file throws with that name.
 * An empty set is never returned in place of a failed read.
 */
function platformKeysFromFacadeText(text: string): ReadonlySet<string> {
  const block = /(?:export\s+)?const\s+MDM_PLATFORM_DETAIL_KEYS\b[\s\S]*?new\s+Set(?:<[^>]*>)?\s*\(\s*\[([\s\S]*?)\]\s*\)/.exec(text);
  if (!block) throw new Error(UNRECOGNIZED_PLATFORM_SET);
  const elements = setElements(block[1]);
  if (!elements) throw new Error(UNRECOGNIZED_PLATFORM_SET);
  const quoted: string[] = [...elements.literals];
  for (const name of elements.spreads) {
    const resolved = exportedConstArray(text, name);
    if (!resolved) throw new Error(`${name} is not an exported const array in ${PLATFORM_KEYS_FILE_NAME}.`);
    quoted.push(...resolved);
  }
  if (quoted.length === 0) throw new Error(UNRECOGNIZED_PLATFORM_SET);
  const keys = new Set<string>();
  for (const key of quoted) {
    if (!ENGINE_KEYS.has(key)) keys.add(key);
  }
  return keys;
}

/** Test seam. `null` clears the cache so the binding fails closed. */
export function setFacadePlatformKeysForTest(text: string | null): void {
  platformKeys = text == null ? null : platformKeysFromFacadeText(text);
}
