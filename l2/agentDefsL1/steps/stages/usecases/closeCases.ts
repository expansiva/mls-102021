/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/closeCases.ts" enhancement="_blank"/>

import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { renderProse, withHeader } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.js';
import { sha256Hex, type StageRecord, type StageWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import type { L1EndpointProse } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

export interface CloseCandidate {
  route: string;
  usecases: string[];
}

interface EndpointRoute {
  route: string;
  usecases?: unknown;
  needs?: unknown;
  [key: string]: unknown;
}

interface EndpointFile {
  routes: EndpointRoute[];
  [key: string]: unknown;
}

/** Rewrites each controller so `routes[].usecases` is the candidate list. Every other field stays. */
export function closeCases(
  controllers: readonly StageUsecaseSourceFile[],
  candidates: ReadonlyArray<CloseCandidate>,
  usecaseFiles: readonly string[],
): { files: StageWrittenFile[]; errors: string[] } {
  const errors: string[] = [];
  const byRoute = new Map<string, string[]>();
  for (const candidate of candidates) {
    if (byRoute.has(candidate.route)) errors.push(`route ${candidate.route} is listed more than once in candidates`);
    byRoute.set(candidate.route, [...candidate.usecases]);
  }
  const known = new Set(usecaseFiles.map(usecaseName).filter(name => name.length > 0));
  const seen = new Set<string>();
  const files: StageWrittenFile[] = [];

  for (const controller of controllers) {
    const located = locateController(controller.path);
    if (!located) {
      errors.push(`controller path ${controller.path} is not l1/<module>/...`);
      continue;
    }
    const parsed = parseEndpoint(controller.text);
    if (!parsed) {
      errors.push(`controller ${controller.path} has no definition object`);
      continue;
    }
    const project = projectOf(controller.text);
    if (project === undefined) {
      errors.push(`controller ${controller.path} has no project id`);
      continue;
    }
    let skip = false;
    let same = true;
    const routes: EndpointRoute[] = [];
    for (const route of parsed.routes) {
      seen.add(route.route);
      const names = byRoute.get(route.route);
      if (!names) {
        errors.push(`route ${route.route} has no candidates entry`);
        skip = true;
        continue;
      }
      for (const name of names) {
        if (!known.has(name)) {
          errors.push(`usecase ${name} has no file`);
          skip = true;
        }
      }
      const next: EndpointRoute = { ...route, usecases: names };
      if (!sameRouteRest(route, next)) {
        errors.push(`route ${route.route} changed a field other than usecases`);
        skip = true;
      }
      if (!sameList(route.usecases, names)) same = false;
      routes.push(next);
    }
    if (skip) continue;
    const relative = located.relative;
    if (same) {
      files.push({ path: relative, content: controller.text });
      continue;
    }
    const body = renderProse({ ...parsed, routes: routes as unknown as L1EndpointProse[] });
    files.push({ path: relative, content: withHeader(project, located.moduleName, relative, body) });
  }

  for (const route of byRoute.keys()) {
    if (!seen.has(route)) errors.push(`candidate route ${route} is not on any controller`);
  }
  return { files, errors };
}

/** Updates `sha256` for the given files. Other record fields stay. A path outside the record throws. */
export async function refreshHashes(record: StageRecord, files: readonly StageWrittenFile[]): Promise<StageRecord> {
  const known = new Set(record.files.map(file => file.path));
  const digests = new Map<string, string>();
  for (const file of files) {
    if (!known.has(file.path)) throw new Error(`refreshHashes: ${file.path} is not in the stage record`);
    digests.set(file.path, await sha256Hex(file.content));
  }
  return {
    ...record,
    files: record.files.map(file => {
      const sha256 = digests.get(file.path);
      return sha256 === undefined ? file : { path: file.path, sha256 };
    }),
  };
}

function locateController(filePath: string): { moduleName: string; relative: string } | undefined {
  const match = /^l1\/([A-Za-z][A-Za-z0-9]*)\/(.+)$/u.exec(filePath);
  if (!match?.[1] || !match[2]) return undefined;
  return { moduleName: match[1], relative: match[2] };
}

function projectOf(text: string): number | undefined {
  const match = /fileReference="_(\d+)_/u.exec(text);
  if (!match?.[1]) return undefined;
  return Number(match[1]);
}

function parseEndpoint(text: string): EndpointFile | undefined {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`closeCases: controller JSON is not readable: ${message}`);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const routes = (value as { routes?: unknown }).routes;
  if (!Array.isArray(routes)) return undefined;
  return value as EndpointFile;
}

/** True when the two routes match once `usecases` is ignored, and `needs` is a list of strings. */
function sameRouteRest(before: EndpointRoute, after: EndpointRoute): boolean {
  if (!isStringList(before.needs)) return false;
  return JSON.stringify(withoutUsecases(before)) === JSON.stringify(withoutUsecases(after));
}

function withoutUsecases(route: EndpointRoute): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...route };
  delete copy.usecases;
  return copy;
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function sameList(value: unknown, names: readonly string[]): boolean {
  return Array.isArray(value) && value.length === names.length && value.every((item, index) => item === names[index]);
}

function usecaseName(file: string): string {
  const match = /(?:^|\/)usecases\/([^/]+)\.defs\.ts$/u.exec(file);
  return match?.[1] ?? '';
}
