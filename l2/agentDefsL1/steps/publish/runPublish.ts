/// <mls fileReference="_102021_/l2/agentDefsL1/steps/publish/runPublish.ts" enhancement="_blank"/>

import type { ImproveContribution } from '/_102035_/l2/solution/improve/types.js';
import { improveFileOf, writeRoundImprove } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import type { InventoryGrant } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { RoutePackage } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { checkRouteAnswer } from '/_102021_/l2/agentDefsL1/steps/routeGate.js';
import type { BlindPoint } from '/_102021_/l2/agentDefsL1/steps/blind/runBlind.js';
import { readCallLog, type ModelCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';

const MARK = '"generatedBy": "agentDefsL1"';
const SCHEMA = '2026-12-14-d1v2';

export interface PublishRoute {
  answer: Record<string, unknown>;
  pack?: RoutePackage;
  accessGrants?: readonly InventoryGrant[];
  cost?: number;
}

export interface PortNeed {
  entity: string;
  declared: string[];
  existing: string[];
  missing: string[];
}

export interface PublishReport {
  generatedBy: 'agentDefsL1';
  moduleName: string;
  /** How many calls in `calls` were answered by a reserve model. */
  fallbacks: number;
  /** One line per model call of the round, from `calls.json`. `/publish` does not clear that file. */
  calls: ModelCall[];
  /** `endpointWritten` is false for a `failed` route: the gate refused it at the publish, so its endpoint is not written. */
  routes: Array<{ route: string; status: 'ok' | 'unavailable' | 'failed'; cost: number; errors: string[]; endpointWritten: boolean }>;
  usecases: string[];
  /** Convention 47: how many use cases the module ended with. */
  usecaseCount: number;
  /** Convention 47: each use case that serves one route only, with its `newBecause` (empty when it has none). */
  singleRoute: Array<{ usecase: string; route: string; newBecause: string }>;
  droppedUsecases: string[];
  improve: Array<{ cause: string; routes: string[]; classification: string; priority?: string }>;
  contractIssues: unknown[];
  blindPoints: BlindPoint[];
  costByRoute: Record<string, number>;
  ports: PortNeed[];
  /** Convention 44: a cause that reached the publish with more than one reading. */
  readingConflicts?: Array<{ cause: string; readings: string[] }>;
  /** `/publish` only: `l4Gap.*` causes kept out of Improve until the name is computed by code. */
  heldGapReports?: Array<{ cause: string; routes: string[]; missing: string }>;
  /** Defs of an earlier generation that this one does not write, removed because they carry `generatedBy: agentDefsL1`. */
  removedStale?: string[];
  improveError?: string;
  /** Files this publish wrote outside `l1/<module>`. Absent when Improve was not written. */
  outside?: string[];
}

interface CauseHit {
  cause: string;
  route: string;
  reading: string;
  missing: string;
}

interface StorFile {
  project?: number;
  level?: number;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

/** Drops a use case nobody calls. A later route that enlarges a use case sends earlier callers back through the gate. */
export function applyCatalog(project: number, routes: readonly PublishRoute[]): {
  routes: PublishRoute[];
  usecases: Map<string, Record<string, unknown>>;
  dropped: string[];
  errors: Map<string, string[]>;
} {
  const latest = new Map<string, Record<string, unknown>>();
  const errors = new Map<string, string[]>();
  const staged = routes.map(item => ({ ...item, answer: clone(item.answer) }));
  staged.forEach((item, index) => {
    for (const usecase of usecasesOf(item.answer)) {
      const id = String(usecase.usecaseId ?? '');
      if (!id) continue;
      const previous = latest.get(id);
      if (previous && JSON.stringify(previous) !== JSON.stringify(usecase) && enlarged(previous, usecase)) {
        for (let earlier = 0; earlier < index; earlier += 1) {
          const prior = staged[earlier];
          if (!calls(prior.answer).includes(id) || !prior.pack) continue;
          replaceUsecase(prior.answer, id, usecase);
          const found = checkRouteAnswer(prior.pack, clone(prior.answer), project, prior.accessGrants ?? []);
          if (found.length) errors.set(routeIdOf(prior.answer), found);
        }
      }
      latest.set(id, usecase);
    }
  });
  // A route the gate refused writes no endpoint, so the use cases only it calls are not written either.
  const called = new Set(staged.filter(item => !errors.has(routeIdOf(item.answer))).flatMap(item => calls(item.answer)));
  const dropped: string[] = [];
  for (const id of [...latest.keys()]) {
    if (called.has(id)) continue;
    latest.delete(id);
    dropped.push(id);
  }
  dropped.sort();
  return { routes: staged, usecases: latest, dropped, errors };
}

/** One Improve contribution per cause. The prefix already on the def is the mark; this does not recompute it. */
export function improveContributions(
  moduleName: string,
  routes: readonly PublishRoute[],
  l4Names: ReadonlySet<string>,
  seenAt: string,
): ImproveContribution[] {
  const hits = new Map<string, CauseHit[]>();
  for (const route of routes) {
    const routeId = routeIdOf(route.answer);
    walk(route.answer, routeId, (hit) => {
      const list = hits.get(hit.cause) ?? [];
      list.push(hit);
      hits.set(hit.cause, list);
    });
  }
  const contributions: ImproveContribution[] = [];
  for (const [cause, list] of hits) {
    const evidenceRefs = [...new Set(list.map(item => item.route))].sort();
    const source = {
      producer: 'agentDefsL1',
      layer: 'L1',
      code: cause,
      authorId: 'agentDefsL1',
      evidenceRefs,
    };
    if (cause.startsWith('ambiguity.')) {
      const reading = uniqueText(list.map(item => item.reading));
      contributions.push({
        moduleName,
        seenAt,
        baseRevision: '',
        requirement: cause,
        target: cause,
        cause,
        title: cause,
        motivation: reading,
        proposedChange: reading ? `Which reading should hold? ${reading}` : 'Which reading should hold?',
        verificationStatus: 'notMeasured',
        classification: 'unclassified',
        source,
      });
      continue;
    }
    if (!cause.startsWith('l4Gap.')) continue;
    const name = cause.slice('l4Gap.'.length);
    if (!name || l4Names.has(name)) continue;
    const missing = uniqueText(list.map(item => item.missing));
    contributions.push({
      moduleName,
      seenAt,
      baseRevision: '',
      requirement: cause,
      target: cause,
      cause,
      title: cause,
      motivation: missing || `The L4 has no ${name}.`,
      priority: 'should',
      proposedChange: `Add the missing L4 data named ${name}.`,
      verificationStatus: 'verified',
      classification: 'moduleGap',
      source,
    });
  }
  return contributions.sort((left, right) => (left.cause ?? '').localeCompare(right.cause ?? ''));
}

export function l4NamesFrom(texts: readonly string[]): Set<string> {
  const names = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(/"([A-Za-z][A-Za-z0-9]*)"\s*:/gu)) names.add(match[1] ?? '');
    for (const match of text.matchAll(/"(?:ruleId|entityId|capability|relationshipId|fieldId|grantId)"\s*:\s*"([^"]+)"/gu)) {
      const value = match[1] ?? '';
      names.add(value);
      const leaf = value.split('.').pop();
      if (leaf) names.add(leaf);
    }
  }
  names.delete('');
  return names;
}

export function requiredPorts(usecases: readonly Record<string, unknown>[], portTexts: ReadonlyMap<string, string>): PortNeed[] {
  const declared = new Map<string, Set<string>>();
  for (const usecase of usecases) {
    for (const read of asRecords(usecase.reads)) {
      const entity = String(read.entity ?? '');
      const capability = String(read.capability ?? '');
      if (!entity || !capability) continue;
      add(declared, entity, read.aggregate ? `aggregate:${capability}` : `read:${capability}`);
    }
    for (const write of asRecords(usecase.writes)) {
      const entity = String(write.entity ?? '');
      const operation = String(write.operation ?? 'write');
      if (!entity) continue;
      add(declared, entity, `write:${operation}`);
    }
  }
  return [...declared.entries()].sort((left, right) => left[0].localeCompare(right[0])).map(([entity, needs]) => {
    const existing = capabilitiesFor(entity, portTexts);
    const list = [...needs].sort();
    return { entity, declared: list, existing, missing: list.filter(item => !existing.includes(item.split(':')[1] ?? item)) };
  });
}

export async function publishModule(
  project: number,
  moduleName: string,
  routes: readonly PublishRoute[],
  blindPoints: readonly BlindPoint[] = [],
  options: { holdGapReports?: boolean } = {},
): Promise<PublishReport> {
  const catalog = applyCatalog(project, routes);
  const endpointFiles = new Map<string, Record<string, unknown>>();
  const routeRows: PublishReport['routes'] = [];
  const costByRoute: Record<string, number> = {};
  const contractIssues: unknown[] = [];
  for (const route of catalog.routes) {
    const answer = route.answer;
    const routeId = routeIdOf(answer);
    const page = routeId.split('.')[1] ?? '';
    const cost = Number(route.cost ?? 0);
    const gateErrors = catalog.errors.get(routeId) ?? [];
    const endpoint = asRecord(answer.endpoint);
    const status = gateErrors.length ? 'failed' : endpoint?.unavailable ? 'unavailable' : 'ok';
    routeRows.push({ route: routeId, status, cost: Number.isFinite(cost) ? cost : 0, errors: gateErrors, endpointWritten: status !== 'failed' && !!page && !!endpoint });
    costByRoute[routeId] = Number.isFinite(cost) ? cost : 0;
    if (Array.isArray(answer.contractIssues)) contractIssues.push(...answer.contractIssues);
    if (endpoint && Array.isArray(endpoint.gaps)) contractIssues.push(...endpoint.gaps);
    if (status === 'failed' || !page || !endpoint) continue;
    const file = endpointFiles.get(page) ?? {
      artifactType: 'l1Endpoint',
      schemaVersion: SCHEMA,
      generatedBy: 'agentDefsL1',
      page,
      contract: `_${project}_/l2/${moduleName}/web/contracts/${page}.defs.ts`,
      routes: [],
    };
    (file.routes as unknown[]).push(endpoint);
    endpointFiles.set(page, file);
  }
  const defs: Array<{ folder: string; shortName: string; body: Record<string, unknown> }> = [];
  for (const [page, body] of endpointFiles) {
    defs.push({ folder: `${moduleName}/layer_2_application/endpoints`, shortName: page, body });
  }
  for (const [id, body] of [...catalog.usecases.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
    defs.push({ folder: `${moduleName}/layer_2_application/usecases`, shortName: id, body });
  }
  for (const def of defs) await writeDef(project, def.folder, def.shortName, def.body);
  const removedStale = await removeStaleDefs(project, moduleName, defs);
  const names = l4NamesFrom(await levelTexts(project, 4, moduleName));
  const ports = requiredPorts([...catalog.usecases.values()], await portTexts(project, moduleName));
  const seenAt = new Date().toISOString();
  const contributions = improveContributions(moduleName, catalog.routes.filter(item => !catalog.errors.has(routeIdOf(item.answer))), names, seenAt);
  const holdGaps = options.holdGapReports === true;
  const heldGapReports = holdGaps ? contributions.filter(item => (item.cause ?? '').startsWith('l4Gap.')).map(item => ({
    cause: item.cause ?? '',
    routes: item.source?.evidenceRefs ?? [],
    missing: item.motivation,
  })) : [];
  const toImprove = holdGaps ? contributions.filter(item => !(item.cause ?? '').startsWith('l4Gap.')) : contributions;
  const readingConflicts = ambiguityConflicts(catalog.routes);
  let improveError = '';
  let outside: string[] | undefined;
  if (toImprove.length) {
    try {
      await writeRoundImprove(project, moduleName, toImprove);
      outside = [improveFileOf(moduleName)];
    } catch (error) {
      improveError = error instanceof Error ? error.message : String(error);
    }
  }
  const calls = await readCallLog(project, moduleName);
  const report: PublishReport = {
    generatedBy: 'agentDefsL1',
    moduleName,
    fallbacks: calls.filter(item => item.fallback).length,
    calls,
    routes: routeRows,
    usecases: [...catalog.usecases.keys()].sort(),
    usecaseCount: catalog.usecases.size,
    singleRoute: singleRouteUsecases(catalog.routes, catalog.usecases),
    droppedUsecases: catalog.dropped,
    improve: toImprove.map(item => ({
      cause: item.cause ?? '',
      routes: item.source?.evidenceRefs ?? [],
      classification: item.classification ?? '',
      ...(item.priority ? { priority: item.priority } : {}),
    })),
    contractIssues,
    blindPoints: blindPoints.map(item => ({ ...item })),
    costByRoute,
    ports,
    ...(readingConflicts.length ? { readingConflicts } : {}),
    ...(removedStale.length ? { removedStale } : {}),
    ...(holdGaps ? { heldGapReports } : {}),
    ...(improveError ? { improveError } : {}),
    ...(outside ? { outside } : {}),
  };
  await writeText(
    { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'report', extension: '.json' },
    `${JSON.stringify(report, null, 2)}\n`,
  );
  return report;
}

/** Convention 47: the use cases that only one route calls, and why each one exists. */
function singleRouteUsecases(routes: readonly PublishRoute[], usecases: ReadonlyMap<string, Record<string, unknown>>): Array<{ usecase: string; route: string; newBecause: string }> {
  const callers = new Map<string, string[]>();
  for (const route of routes) {
    for (const nome of calls(route.answer)) callers.set(nome, [...(callers.get(nome) ?? []), routeIdOf(route.answer)]);
  }
  return [...usecases.keys()].sort().flatMap(id => {
    const list = [...new Set(callers.get(id) ?? [])];
    if (list.length !== 1) return [];
    const body = usecases.get(id);
    return [{ usecase: id, route: list[0], newBecause: typeof body?.newBecause === 'string' ? body.newBecause : '' }];
  });
}

/** Convention 44: an `ambiguity.*` cause with more than one reading across the accepted routes. */
function ambiguityConflicts(routes: readonly PublishRoute[]): Array<{ cause: string; readings: string[] }> {
  const readings = new Map<string, Set<string>>();
  for (const route of routes) {
    walk(route.answer, routeIdOf(route.answer), (hit) => {
      if (!hit.cause.startsWith('ambiguity.')) return;
      const set = readings.get(hit.cause) ?? new Set<string>();
      set.add(hit.reading.trim());
      readings.set(hit.cause, set);
    });
  }
  return [...readings].filter(([, set]) => set.size > 1).map(([cause, set]) => ({ cause, readings: [...set].sort() }));
}

/**
 * The endpoint and use case defs this agent wrote in an earlier generation and does not write now are removed. A file without
 * `generatedBy: agentDefsL1` is never touched.
 */
export async function removeStaleDefs(project: number, moduleName: string, written: ReadonlyArray<{ folder: string; shortName: string }>): Promise<string[]> {
  const folders = [`${moduleName}/layer_2_application/endpoints`, `${moduleName}/layer_2_application/usecases`];
  const keep = new Set(written.map(def => `${def.folder}/${def.shortName}`));
  const removed: string[] = [];
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  for (const file of Object.values(mls.stor.files) as StorFile[]) {
    if (!file || file.project !== project || file.level !== 1 || file.extension !== '.defs.ts' || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    if (!folders.includes(folder) || keep.has(`${folder}/${file.shortName}`)) continue;
    if (!(await readText(file as Parameters<typeof readText>[0])).includes(MARK)) continue;
    await deleteFile(file as unknown as mls.stor.IFileInfo);
    removed.push(`${folder}/${file.shortName}`);
  }
  return removed.sort();
}

function enlarged(previous: Record<string, unknown>, next: Record<string, unknown>): boolean {
  return span(next) > span(previous);
}

function span(usecase: Record<string, unknown>): number {
  return asRecords(usecase.reads).length + asRecords(usecase.writes).length + Object.keys(asRecord(usecase.output) ?? {}).length;
}

function calls(answer: Record<string, unknown>): string[] {
  const endpoint = asRecord(answer.endpoint);
  return asRecords(endpoint?.calls).map(call => String(asRecord(call.usecase)?.nome ?? '')).filter(Boolean);
}

function usecasesOf(answer: Record<string, unknown>): Record<string, unknown>[] {
  return asRecords(answer.usecases);
}

function replaceUsecase(answer: Record<string, unknown>, id: string, usecase: Record<string, unknown>): void {
  answer.usecases = usecasesOf(answer).map(item => String(item.usecaseId ?? '') === id ? clone(usecase) : item);
}

function routeIdOf(answer: Record<string, unknown>): string {
  return String(answer.route ?? asRecord(answer.endpoint)?.route ?? '');
}

function walk(node: unknown, route: string, push: (hit: CauseHit) => void): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach(item => walk(item, route, push));
    return;
  }
  const record = node as Record<string, unknown>;
  if (typeof record.improve === 'string' && (record.improve.startsWith('l4Gap.') || record.improve.startsWith('ambiguity.'))) {
    const interpretation = asRecord(record.interpretation);
    push({
      cause: record.improve,
      route,
      reading: String(interpretation?.reading ?? record.reading ?? ''),
      missing: String(record.missing ?? ''),
    });
  }
  for (const value of Object.values(record)) walk(value, route, push);
}

function uniqueText(values: string[]): string {
  return [...new Set(values.map(item => item.trim()).filter(Boolean))].join(' ');
}

function add(map: Map<string, Set<string>>, key: string, value: string): void {
  const set = map.get(key) ?? new Set<string>();
  set.add(value);
  map.set(key, set);
}

function capabilitiesFor(entity: string, portTexts: ReadonlyMap<string, string>): string[] {
  const found = new Set<string>();
  for (const [label, text] of portTexts) {
    if (!label.includes(entity) && !text.includes(entity)) continue;
    for (const match of text.matchAll(/"capability"\s*:\s*"([^"]+)"/gu)) found.add(match[1] ?? '');
  }
  found.delete('');
  return [...found].sort();
}

async function portTexts(project: number, moduleName: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || file.status === 'deleted' || file.project !== project || file.level !== 1) continue;
    if (!String(file.folder ?? '').startsWith(moduleName)) continue;
    const text = await readText(file);
    if (!text || text.includes(MARK)) continue;
    if (!text.includes('repositoryPort') && !String(file.shortName ?? '').toLowerCase().includes('port')) continue;
    out.set(`${file.folder}/${file.shortName}`, text);
  }
  return out;
}

export async function levelTexts(project: number, level: number, moduleName: string): Promise<string[]> {
  const texts: string[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || file.status === 'deleted' || file.project !== project || file.level !== level) continue;
    if (!String(file.folder ?? '').startsWith(moduleName)) continue;
    const text = await readText(file);
    if (text) texts.push(text);
  }
  return texts;
}

async function writeDef(project: number, folder: string, shortName: string, body: Record<string, unknown>): Promise<void> {
  const info = { project, level: 1, folder, shortName, extension: '.defs.ts' };
  const reference = `_${project}_/l1/${folder}/${shortName}.defs.ts`;
  const text = `/// <mls fileReference="${reference}" enhancement="_blank"/>\n\nexport const definition = ${JSON.stringify(body, null, 2)} as const;\nexport default definition;\n`;
  await writeText(info, text);
}

async function writeText(info: { project: number; level: number; folder: string; shortName: string; extension: string }, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  const existing = mls.stor.files[key];
  if (existing && existing.status !== 'deleted') {
    const current = await readText(existing);
    if (current && !current.includes(MARK)) {
      throw new Error(`agentDefsL1 refuses to overwrite ${info.folder}/${info.shortName}${info.extension}`);
    }
  }
  let stored = existing && existing.status !== 'deleted' ? existing : undefined;
  if (!stored) {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created;
  }
  await mls.stor.localStor.setContent(stored, { contentType: 'string', content: text });
}

async function readText(file: { getValueInfo?: () => Promise<{ content?: unknown }>; getContent?: () => Promise<unknown> }): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function asRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(asRecord).filter((item): item is Record<string, unknown> => !!item) : [];
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
