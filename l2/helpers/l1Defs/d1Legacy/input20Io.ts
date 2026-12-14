/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/input20Io.ts" enhancement="_blank"/>

import { derivationFile, inputFile, type D1FileInfo } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.js';
import { readText } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Stor.js';
import { type D1InputSnapshot, D1_INPUT_VERSION, isSafeToken } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';

export async function readD1Input(project: number, moduleName: string): Promise<D1InputSnapshot | null> {
  const raw = await readText(inputFile(project, moduleName));
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const snapshot = parsed as D1InputSnapshot;
  if (snapshot.schemaVersion !== D1_INPUT_VERSION) return null;
  if (snapshot.project !== project || snapshot.moduleName !== moduleName) return null;
  return snapshot;
}

export function fileInfoFromDisplay(project: number, display: string): D1FileInfo | null {
  if (!display || display.includes('..')) return null;
  const match = /^l(\d+)\/(.+)\/([^/]+)$/.exec(display);
  if (!match) return null;
  const fileName = match[3];
  const extension = fileName.endsWith('.defs.ts') ? '.defs.ts' : fileName.includes('.') ? fileName.slice(fileName.indexOf('.')) : '';
  if (!extension) return null;
  const shortName = fileName.slice(0, fileName.length - extension.length);
  if (!isSafeToken(shortName)) return null;
  return {
    project,
    level: Number(match[1]),
    folder: match[2],
    shortName,
    extension,
  };
}

/** The input20 receipt: the snapshot without answers, and the key of its sources (d1_62). */
export type D1InputDerivation = D1InputSnapshot & { sourceKey: string };

export async function readD1Derivation(project: number, moduleName: string): Promise<D1InputDerivation | null> {
  const raw = await readText(derivationFile(project, moduleName));
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const derivation = parsed as D1InputDerivation;
  if (derivation.schemaVersion !== D1_INPUT_VERSION || typeof derivation.sourceKey !== 'string') return null;
  if (derivation.project !== project || derivation.moduleName !== moduleName) return null;
  return derivation;
}

export async function sha256Text(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return `sha256:${[...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
}
