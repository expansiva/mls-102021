import { mkdirSync, mkdtempSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** `mls-102021/.scratch`. A temp dir here still walks up to `mls-base/node_modules`. */
const scratch = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..', '.scratch');

/** From a directory returned by `scratchDir` to `mls-base/tsconfig.base.json`. */
export const scratchTsconfigExtends = '../../../tsconfig.base.json';

export function scratchDir(prefix: string): string {
  mkdirSync(scratch, { recursive: true });
  return mkdtempSync(path.join(scratch, prefix));
}
