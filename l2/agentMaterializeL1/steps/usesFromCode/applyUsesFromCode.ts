/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usesFromCode/applyUsesFromCode.ts" enhancement="_blank"/>

// Turns a usesFromCode report into def sources. The caller commits them through commitD1Unit.
// A refusal writes nothing. A connection page writes nothing. A commit failure stops that page.

import { renderDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { parseDefinitionSource } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { UsesFromCodeFile, UsesFromCodeReport } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.js';

export interface UsesApplyPart {
  defPath: string;
  source: string;
}

export type UsesApplyResult =
  | { kind: 'idle'; notes?: string[] }
  | { kind: 'refused'; messages: string[] }
  | { kind: 'written'; pages: string[]; notes?: string[] }
  | { kind: 'failed'; pageId: string; message: string; writtenPages: string[] };

/**
 * The receipt `commitD1Unit` would use: adopted, then the progress hash, the snapshot, then a writer
 * receipt from another step. A progress hash that does not match the disk is not a receipt of this file.
 * An adopted, snapshot, or other writer hash that does not match is a real refusal.
 */
export function resolveDefReceipt(
  sources: { adopted?: string; progress?: string; snapshot?: string; writer?: string },
  agrees: (hash: string) => boolean,
): { hash: string } | { absent: true } | { mismatch: true } {
  const adopted = sources.adopted || '';
  const progress = sources.progress || '';
  const snapshot = sources.snapshot || '';
  const writer = sources.writer && sources.writer !== progress ? sources.writer : '';
  const usable = [adopted, progress, snapshot, writer].filter(hash => hash && agrees(hash));
  if (usable.length) return { hash: usable[0] };
  if ([adopted, snapshot, writer].some(Boolean)) return { mismatch: true };
  return { absent: true };
}

/** Receipts the unit already had, plus the hashes of the defs this commit rewrote. */
export function mergeReceipts(
  prior: ReadonlyMap<string, string>,
  written: ReadonlyArray<{ defPath: string; hash: string }>,
): Map<string, string> {
  const next = new Map(prior);
  for (const part of written) {
    const logical = part.defPath.replace(/^_\d+_\/l1\//, 'l1/').replace(/^_\d+_\//, '');
    next.set(logical, part.hash);
  }
  return next;
}

export function authorityRepair(route: string, usecase: string, entity: string): string {
  return `route ${route} cannot use ${usecase}: the actor has no grant on ${entity}`;
}

/** Pages that would be rewritten. Refusals and connection pages are not among them. */
export function pagesToWrite(report: UsesFromCodeReport): string[] {
  if (report.refusals.length || report.unresolved) return [];
  const skipped = new Set(report.skipped.map(item => item.pageId));
  const pages: string[] = [];
  for (const addition of report.additions) {
    if (skipped.has(addition.pageId) || pages.includes(addition.pageId)) continue;
    pages.push(addition.pageId);
  }
  return pages;
}

export function sourcesForPage(
  project: number,
  report: UsesFromCodeReport,
  pageId: string,
  request: UsesFromCodeFile,
  controller: UsesFromCodeFile,
): { parts: UsesApplyPart[] } | { message: string } {
  const requestDef = definitionOf(request.text);
  if (typeof requestDef === 'string') return { message: requestDef };
  const controllerDef = definitionOf(controller.text);
  if (typeof controllerDef === 'string') return { message: controllerDef };
  const data = record(requestDef.data);
  const requests = Array.isArray(data.requests) ? data.requests : [];
  const dependencies = Array.isArray(requestDef.dependencies) ? requestDef.dependencies.map(String) : [];
  for (const addition of report.additions.filter(item => item.pageId === pageId)) {
    const row = requests.find(item => record(item).route === addition.route);
    if (!row) return { message: `request ${pageId} has no route ${addition.route}` };
    const listed = record(row).uses;
    const uses = Array.isArray(listed) ? listed.map(String) : [];
    for (const id of addition.uses) if (!uses.includes(id)) uses.push(id);
    record(row).uses = uses;
    for (const path of addition.dependencies) if (!dependencies.includes(path)) dependencies.push(path);
  }
  dependencies.sort();
  requestDef.dependencies = dependencies;
  const handlers = Array.isArray(record(controllerDef.data).handlers) ? record(controllerDef.data).handlers as unknown[] : [];
  for (const grant of report.handlerGrants.filter(item => item.pageId === pageId)) {
    const handler = handlers.find(item => record(item).route === grant.route);
    if (!handler) return { message: `controller ${pageId} has no handler ${grant.route}` };
    const listedGrants = record(handler).grantIds;
    const grantIds = Array.isArray(listedGrants) ? listedGrants.map(String) : [];
    for (const id of grant.grantIds) if (!grantIds.includes(id)) grantIds.push(id);
    record(handler).grantIds = grantIds;
  }
  const requestPath = qualify(project, request.path);
  const controllerPath = qualify(project, controller.path);
  const requestSource = renderDefinition(requestDef as never, requestPath);
  if ('issues' in requestSource) return { message: requestSource.issues[0] || `request ${pageId} did not render` };
  const controllerSource = renderDefinition(controllerDef as never, controllerPath);
  if ('issues' in controllerSource) return { message: controllerSource.issues[0] || `controller ${pageId} did not render` };
  return {
    parts: [
      { defPath: requestPath, source: requestSource.source },
      { defPath: controllerPath, source: controllerSource.source },
    ],
  };
}

export async function applyUsesFromCode(input: {
  project: number;
  report: UsesFromCodeReport;
  requestDefs: readonly UsesFromCodeFile[];
  controllerDefs: readonly UsesFromCodeFile[];
  commit: (pageId: string, parts: readonly UsesApplyPart[]) => Promise<{ issues: string[]; note?: string }>;
}): Promise<UsesApplyResult> {
  const { report } = input;
  if (report.unresolved || (report.additions.length === 0 && report.refusals.length === 0)) return { kind: 'idle' };
  if (report.refusals.length) {
    return {
      kind: 'refused',
      messages: report.refusals.map(item => authorityRepair(item.route, item.usecase, item.entity)),
    };
  }
  const skipped = new Set(report.skipped.map(item => item.pageId));
  const writtenPages: string[] = [];
  const notes: string[] = [];
  for (const pageId of pagesToWrite(report)) {
    if (skipped.has(pageId)) continue;
    const request = input.requestDefs.find(file => pageOf(file.path) === pageId);
    const controller = input.controllerDefs.find(file => pageOf(file.path) === pageId);
    if (!request) return { kind: 'failed', pageId, message: `request def for ${pageId} is missing`, writtenPages };
    if (!controller) return { kind: 'failed', pageId, message: `controller def for ${pageId} is missing`, writtenPages };
    const built = sourcesForPage(input.project, report, pageId, request, controller);
    if ('message' in built) return { kind: 'failed', pageId, message: built.message, writtenPages };
    try {
      const committed = await input.commit(pageId, built.parts);
      if (committed.note) {
        notes.push(committed.note);
        continue;
      }
      if (committed.issues.length) return { kind: 'failed', pageId, message: committed.issues[0], writtenPages };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { kind: 'failed', pageId, message, writtenPages };
    }
    writtenPages.push(pageId);
  }
  if (writtenPages.length) return { kind: 'written', pages: writtenPages, ...(notes.length ? { notes } : {}) };
  return notes.length ? { kind: 'idle', notes } : { kind: 'idle' };
}

function qualify(project: number, path: string): string {
  if (/^_\d+_\//u.test(path)) return path;
  return `_${project}_/${path.replace(/^\/+/u, '')}`;
}

function pageOf(path: string): string {
  return path.split('/').pop()?.replace(/\.defs\.ts$/, '') || '';
}

function definitionOf(text: string): Record<string, unknown> | string {
  const parsed = parseDefinitionSource(text);
  if (!('definition' in parsed) || !isRecord(parsed.definition)) return parsed && 'issues' in parsed ? parsed.issues[0] || 'def did not parse' : 'def did not parse';
  return parsed.definition;
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
