/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/closeStage4.ts" enhancement="_blank"/>

import type { EndpointRequest4, EndpointSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';

/** A written use case the close reads. `serves[].args` maps a request parameter to an input name. */
export interface CloseUnit {
  name: string;
  /** Def path relative to the module. */
  file: string;
  writes: readonly unknown[];
  transaction: boolean;
  serves: ReadonlyArray<{ key: string; args: Readonly<Record<string, string>> }>;
}

export interface CloseWrittenFile {
  path: string;
  content: string;
}

/** Rewritten page defs and the form errors. Errors do not stop the write. */
export interface CloseStage4Result {
  files: CloseWrittenFile[];
  errors: string[];
}

/**
 * Fills `calls` on each endpoint route from the use case that serves each request,
 * and checks that a `cmd` route calls exactly one writing use case with a transaction.
 * No model call.
 */
export function closeStage4(
  endpointFiles: readonly EndpointSourceFile[],
  requests: readonly EndpointRequest4[],
  units: readonly CloseUnit[],
): CloseStage4Result {
  const errors: string[] = [];
  const byRoute = new Map<string, EndpointRequest4[]>();
  for (const request of requests) {
    const list = byRoute.get(request.routeId) ?? [];
    list.push(request);
    byRoute.set(request.routeId, list);
  }
  for (const [routeId, rows] of byRoute) {
    if (rows[0]?.kind !== 'cmd') continue;
    const keys = new Set(rows.map(row => row.key));
    const writers = units.filter(unit => unit.writes.length > 0 && unit.serves.some(row => keys.has(row.key)));
    if (writers.length !== 1) {
      errors.push(`route ${routeId}: a cmd calls ${writers.length} writing use cases`);
      continue;
    }
    const writer = writers[0];
    if (writer && !writer.transaction) errors.push(`route ${routeId}: ${writer.name} writes without a transaction`);
  }

  const servedBy = new Map<string, CloseUnit[]>();
  for (const unit of units) {
    for (const row of unit.serves) {
      const list = servedBy.get(row.key) ?? [];
      list.push(unit);
      servedBy.set(row.key, list);
    }
  }
  for (const request of requests) {
    const owners = servedBy.get(request.key) ?? [];
    if (owners.length === 0) errors.push(`request ${request.key}: has no use case`);
    else if (owners.length > 1) errors.push(`request ${request.key}: has more than one use case`);
  }

  const files: CloseWrittenFile[] = [];
  const controllers = endpointFiles
    .filter(file => file.path.includes('layer_1_external/http_controllers/') && file.path.endsWith('.defs.ts'))
    .slice()
    .sort((a, b) => a.path.localeCompare(b.path, 'en'));
  for (const file of controllers) {
    const split = splitDefinition(file.text);
    if (!split || split.body.artifactType !== 'l1Endpoint' || !Array.isArray(split.body.routes)) continue;
    const page = pageOf(file.path, split.body.page);
    for (const item of split.body.routes) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const route = item as Record<string, unknown>;
      const routeId = typeof route.route === 'string' ? route.route : '';
      const rows = requests.filter(request => request.routeId === routeId);
      route.calls = rows.flatMap(request => callOf(request, page, servedBy.get(request.key)?.[0]));
    }
    files.push({ path: file.path, content: `${split.header}${JSON.stringify(split.body, null, 2)} as const;\n` });
  }
  return { files, errors };
}

function callOf(request: EndpointRequest4, page: string, unit: CloseUnit | undefined): Array<Record<string, unknown>> {
  if (!unit) return [];
  const served = unit.serves.find(row => row.key === request.key);
  const prefix = page ? `${page}.` : '';
  const as = prefix && request.key.startsWith(prefix) ? request.key.slice(prefix.length) : request.key;
  return [{
    as,
    needId: request.key,
    usecase: { name: unit.name, file: unit.file },
    args: served ? { ...served.args } : {},
    want: [...request.wants],
  }];
}

function pageOf(filePath: string, page: unknown): string {
  if (typeof page === 'string' && page) return page;
  const name = filePath.slice(filePath.lastIndexOf('/') + 1);
  return name.endsWith('.defs.ts') ? name.slice(0, -'.defs.ts'.length) : name;
}

function splitDefinition(text: string): { header: string; body: Record<string, unknown> } | null {
  const opening = /\bexport const [A-Za-z0-9_]+\s*=\s*\{/u.exec(text);
  const end = text.lastIndexOf('} as const');
  if (!opening || end < opening.index) return null;
  try {
    const value: unknown = JSON.parse(text.slice(opening.index + opening[0].length - 1, end + 1));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return { header: text.slice(0, opening.index + opening[0].length - 1), body: value as Record<string, unknown> };
  } catch {
    return null;
  }
}
