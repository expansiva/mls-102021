/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50Io.ts" enhancement="_blank"/>

import { isRecord } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Artifact.js';
import type { D1FileInfo } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.js';
import { readText, writeJson } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Stor.js';
import { D1_USECASE_VERSION, type D1UsecaseRequest } from '/_102021_/l2/helpers/l1Defs/d1Legacy/usecases50Contracts.js';
import type { D1AttemptTrace } from '/_102021_/l2/helpers/l1Defs/d1Legacy/usecases50Dispatch.js';

interface D1UsecaseWork {
  schemaVersion: typeof D1_USECASE_VERSION;
  repairs: number;
  request: D1UsecaseRequest;
}

export async function readD1UsecaseWork(project: number, moduleName: string): Promise<D1UsecaseWork | null> {
  const text = await readText(workFile(project, moduleName));
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!isWork(parsed) || parsed.request.project !== project || parsed.request.moduleName !== moduleName) return null;
    return parsed;
  } catch {
    return null;
  }
}

function workFile(project: number, moduleName: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1/drafts`,
    shortName: 'usecases50-work',
    extension: '.json',
  };
}

function attemptFile(project: number, moduleName: string, usecaseId: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1/traces`,
    shortName: `usecases50-${usecaseId}`,
    extension: '.json',
  };
}

export async function writeAttempt(project: number, moduleName: string, attempt: D1AttemptTrace): Promise<void> {
  await writeJson(attemptFile(project, moduleName, attempt.usecaseId), attempt);
}

function isWork(value: unknown): value is D1UsecaseWork {
  return isRecord(value) && isRecord(value.request) && typeof value.request.project === 'number' && Array.isArray(value.request.usecases);
}
