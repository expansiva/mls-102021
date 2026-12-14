/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.ts" enhancement="_blank"/>

// After the request service is on disk, the code may call a usecase the def did not name.
// The report says what the def would gain. applyUsesFromCode rewrites it through the D1.

import { grantsForRoute, uncoveredEntities, writtenEntities } from '/_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Gate.js';
import { accessGrantsOf } from '/_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Io.js';
import { parseD1Source } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Source.js';
import { parseDefinitionSource } from '/_102021_/l2/helpers/l1Defs/definition.js';

export interface UsesFromCodeFile {
  path: string;
  text: string;
}

export interface UsesFromCodeReport {
  additions: Array<{
    pageId: string;
    route: string;
    uses: string[];
    dependencies: string[];
    /** Grant ids each added usecase contributes beyond the def `uses`. Empty when it contributes none. */
    newGrants: Record<string, string[]>;
  }>;
  /**
   * d1_428: by route, the usecases the code calls that the PLAN does not name (the `uses` of the input, in the order of the code), whether or not the def already has them.
   * `additions` says what the def must gain now and is empty once the def has it; this is what the next `/run` must give the request again.
   * Absent when no route has one.
   */
  accumulated?: Array<{ pageId: string; route: string; uses: string[] }>;
  handlerGrants: Array<{ pageId: string; route: string; grantIds: string[] }>;
  refusals: Array<{ code: 'AUTHORITY_REQUIRED_BY_CODE'; route: string; usecase: string; entity: string }>;
  /** A page with no L2 contract. Its routes are not granted or refused; `uses` additions are still listed. */
  skipped: Array<{ pageId: string; reason: 'connection page, no l2 contract' }>;
  /** Set when the L4 grants cannot be calculated. The step still completes; an empty refusal list is not a pass. */
  unresolved?: string;
}

interface UsecaseFact {
  usecaseId: string;
  entity: string;
  operation: string;
  defPath: string;
}

interface RouteFact {
  route: string;
  uses: string[];
  returned: string[];
}

const USECASE_IMPORT = /import\s+(type\s+)?\{([^}]+)\}\s+from\s+['"]\/_\d+_\/l1\/([^/'"]+)\/layer_2_application\/usecases\/([A-Za-z0-9_]+)\.js['"]/g;

export function emptyUsesReport(): UsesFromCodeReport {
  return { additions: [], handlerGrants: [], refusals: [], skipped: [] };
}

/** Value imports of a usecase module that the file actually calls. `import type` and an unused binding are left out. */
export function calledUsecaseImports(source: string, moduleName: string): Array<{ local: string; usecaseId: string }> {
  const found: Array<{ local: string; usecaseId: string }> = [];
  const withoutImports = source.replace(USECASE_IMPORT, ' ');
  USECASE_IMPORT.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = USECASE_IMPORT.exec(source)) !== null) {
    if (match[1] || match[3] !== moduleName) continue;
    for (const local of localNames(match[2])) {
      if (!callsName(withoutImports, local)) continue;
      if (!found.some(item => item.local === local && item.usecaseId === match![4])) found.push({ local, usecaseId: match![4] });
    }
  }
  return found;
}

/**
 * Which routes call each usecase. A call that sits outside every route function (a helper, or a file
 * with one function and no route map) is charged to every route: that asks for a grant, never less.
 */
export function usecasesByRoute(source: string, moduleName: string, routes: readonly string[]): Map<string, string[]> {
  const bodies = routeBodies(source);
  const assigned = new Map<string, string[]>(routes.map(route => [route, []]));
  for (const item of calledUsecaseImports(source, moduleName)) {
    const hits = routes.filter(route => {
      const body = bodies.get(route);
      return body !== undefined && callsName(body, item.local);
    });
    for (const route of (hits.length ? hits : routes)) {
      const list = assigned.get(route);
      if (list && !list.includes(item.usecaseId)) list.push(item.usecaseId);
    }
  }
  return assigned;
}

export function usesFromCodeReport(input: {
  moduleName: string;
  project: number;
  requestDefs: readonly UsesFromCodeFile[];
  requestSources: readonly UsesFromCodeFile[];
  usecaseDefs: readonly UsesFromCodeFile[];
  contracts: readonly UsesFromCodeFile[];
  accessText: string;
  ontology?: Record<string, unknown>;
  /** d1_428: route → the `uses` of the plan (input20 `selection.requests`). Without a route here, the `uses` of its def stand for the plan. */
  plan?: ReadonlyMap<string, readonly string[]>;
}): UsesFromCodeReport {
  const usecases = usecaseFacts(input.usecaseDefs, input.project, input.moduleName);
  const usecaseRows = [...usecases.values()];
  let grants;
  try {
    grants = accessGrantsOf(parseD1Source(input.accessText, 'defs'), input.ontology ?? {}).grants;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ...emptyUsesReport(), unresolved: message };
  }
  const report = emptyUsesReport();
  for (const file of input.requestDefs) {
    const parsed = parseDefinitionSource(file.text);
    if (!('definition' in parsed) || !isRecord(parsed.definition)) continue;
    const definition = parsed.definition;
    if (definition.artifactType !== 'requestService') continue;
    const data = isRecord(definition.data) ? definition.data : {};
    const pageId = typeof data.pageId === 'string' ? data.pageId : file.path.split('/').pop()?.replace(/\.defs\.ts$/, '') || '';
    const declaredDeps = Array.isArray(definition.dependencies) ? definition.dependencies.map(String) : [];
    const routes = routeFacts(data);
    const source = input.requestSources.find(item => samePage(item.path, file.path));
    const called = usecasesByRoute(source?.text || '', input.moduleName, routes.map(route => route.route));
    const contract = input.contracts.find(item => item.path.endsWith(`/${pageId}.defs.ts`));
    // A page with no L2 contract is a connection page. The controller step grants it a technical actor; this report does not refuse it.
    if (!contract && !report.skipped.some(item => item.pageId === pageId)) {
      report.skipped.push({ pageId, reason: 'connection page, no l2 contract' });
    }
    for (const route of routes) {
      const planned = input.plan?.get(route.route) ?? route.uses;
      const beyondPlan = (called.get(route.route) || []).filter(id => !planned.includes(id));
      if (beyondPlan.length) (report.accumulated ??= []).push({ pageId, route: route.route, uses: beyondPlan });
      const extra = (called.get(route.route) || []).filter(id => !route.uses.includes(id));
      const union = [...route.uses, ...extra];
      const dependencies = extra
        .map(id => usecases.get(id)?.defPath || '')
        .filter(path => path && !declaredDeps.includes(path));
      const entitiesOf = (ids: readonly string[]) => {
        const entities: string[] = [];
        for (const id of ids) {
          const entity = usecases.get(id)?.entity;
          if (entity && !entities.includes(entity)) entities.push(entity);
        }
        return entities;
      };
      const newGrants: Record<string, string[]> = {};
      if (contract) {
        const actors = actorsOfRoute(contract.text, route.route);
        const returned = new Set(route.returned);
        const rule = (ids: readonly string[]) => ({ actors, entities: entitiesOf(ids), returned, written: writtenEntities(ids, usecaseRows), grants });
        const before = new Set(grantsForRoute(rule(route.uses)).map(grant => grant.grantId));
        const after = grantsForRoute(rule(union));
        const grantIds = after.map(grant => grant.grantId).filter(id => !before.has(id));
        if (grantIds.length) report.handlerGrants.push({ pageId, route: route.route, grantIds });
        for (const id of extra) {
          const added = grantsForRoute(rule([...route.uses, id]))
            .map(grant => grant.grantId)
            .filter(grantId => !before.has(grantId));
          newGrants[id] = added;
        }
        const gap = new Set(uncoveredEntities(rule(union)));
        for (const id of union) {
          const entity = usecases.get(id)?.entity;
          if (!entity || !gap.has(entity)) continue;
          report.refusals.push({ code: 'AUTHORITY_REQUIRED_BY_CODE', route: route.route, usecase: id, entity });
        }
      } else {
        for (const id of extra) newGrants[id] = [];
      }
      if (extra.length || dependencies.length) {
        report.additions.push({ pageId, route: route.route, uses: extra, dependencies, newGrants });
      }
    }
  }
  return report;
}

function localNames(clause: string): string[] {
  const names: string[] = [];
  for (const part of clause.split(',')) {
    const piece = part.trim();
    if (!piece) continue;
    const alias = /\bas\s+([A-Za-z_][A-Za-z0-9_]*)\s*$/u.exec(piece);
    const local = alias ? alias[1] : piece.split(/\s+/u)[0];
    if (local && !names.includes(local)) names.push(local);
  }
  return names;
}

function callsName(source: string, name: string): boolean {
  return new RegExp(`\\b${name}\\s*\\(`, 'u').test(source);
}

/** Index of the `{` that opens the value of `export const requests`, after a level-0 `=`. */
function requestsValueOpen(source: string, marker: number): number {
  let angle = 0;
  let brace = 0;
  let paren = 0;
  let quote = '';
  for (let i = marker; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '\'' || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '<') angle += 1;
    else if (ch === '>') { if (angle > 0) angle -= 1; }
    else if (ch === '{') brace += 1;
    else if (ch === '}') { if (brace > 0) brace -= 1; }
    else if (ch === '(') paren += 1;
    else if (ch === ')') { if (paren > 0) paren -= 1; }
    else if (ch === '=' && angle === 0 && brace === 0 && paren === 0) {
      const prev = source[i - 1];
      const next = source[i + 1];
      if (next === '=' || next === '>') continue;
      if (prev === '=' || prev === '!' || prev === '<' || prev === '>') continue;
      return source.indexOf('{', i + 1);
    }
  }
  return -1;
}

function routeBodies(source: string): Map<string, string> {
  const bodies = new Map<string, string>();
  const marker = source.search(/export\s+const\s+requests\b/u);
  if (marker < 0) return bodies;
  const open = requestsValueOpen(source, marker);
  if (open < 0) return bodies;
  let depth = 0;
  let key = '';
  let keyAt = -1;
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{' || ch === '(' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ')' || ch === ']') depth -= 1;
    if (depth === 1 && (ch === '\'' || ch === '"')) {
      const end = source.indexOf(ch, i + 1);
      if (end < 0) break;
      const colon = source.slice(end + 1).match(/^\s*:/u);
      if (colon) {
        if (key && keyAt >= 0) bodies.set(key, source.slice(keyAt, i));
        key = source.slice(i + 1, end);
        keyAt = end + 1 + colon[0].length;
      }
      i = end;
    }
    if (depth === 0) {
      if (key && keyAt >= 0) bodies.set(key, source.slice(keyAt, i));
      break;
    }
  }
  return bodies;
}

function usecaseFacts(files: readonly UsesFromCodeFile[], project: number, moduleName: string): Map<string, UsecaseFact> {
  const out = new Map<string, UsecaseFact>();
  for (const file of files) {
    const parsed = parseDefinitionSource(file.text);
    if (!('definition' in parsed) || !isRecord(parsed.definition)) continue;
    const data = isRecord(parsed.definition.data) ? parsed.definition.data : {};
    const usecaseId = typeof data.usecaseId === 'string' ? data.usecaseId : '';
    const entity = typeof data.entityId === 'string' ? data.entityId : '';
    if (!usecaseId || !entity) continue;
    const stem = file.path.split('/').pop()?.replace(/\.defs\.ts$/, '') || usecaseId;
    const operation = typeof data.operation === 'string' ? data.operation : '';
    out.set(usecaseId, { usecaseId, entity, operation, defPath: `_${project}_/l1/${moduleName}/layer_2_application/usecases/${stem}.defs.ts` });
  }
  return out;
}

function routeFacts(data: Record<string, unknown>): RouteFact[] {
  if (!Array.isArray(data.requests)) return [];
  const routes: RouteFact[] = [];
  for (const row of data.requests) {
    if (!isRecord(row) || typeof row.route !== 'string') continue;
    const uses = Array.isArray(row.uses) ? row.uses.map(String) : [];
    const returned: string[] = [];
    if (Array.isArray(row.output)) {
      for (const node of row.output) {
        if (isRecord(node) && typeof node.entity === 'string' && !returned.includes(node.entity)) returned.push(node.entity);
      }
    }
    routes.push({ route: row.route, uses, returned });
  }
  return routes;
}

function actorsOfRoute(source: string, route: string): string[] {
  const at = source.indexOf(`'${route}'`) >= 0 ? source.indexOf(`'${route}'`) : source.indexOf(`"${route}"`);
  if (at < 0) return [];
  const window = source.slice(at, at + 1500);
  const match = /actors\s*:\s*\[([^\]]*)\]/u.exec(window);
  if (!match) return [];
  return [...match[1].matchAll(/['"]([A-Za-z_][A-Za-z0-9_]*)['"]/gu)].map(item => item[1]);
}

function samePage(sourcePath: string, defPath: string): boolean {
  return sourcePath.replace(/\.ts$/, '') === defPath.replace(/\.defs\.ts$/, '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
