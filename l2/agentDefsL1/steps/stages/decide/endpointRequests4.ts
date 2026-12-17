/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.ts" enhancement="_blank"/>

import type { L1Gap, L1NeedComputed, L1NeedDest, L1NeedSlice } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

/** One request read from an endpoint def the previous stage wrote. Absent fields stay empty. */
export interface EndpointRequest4 {
  key: string;
  routeId: string;
  kind: 'qry' | 'cmd' | '';
  entity: string;
  slice: L1NeedSlice | '';
  wants: string[];
  params: EndpointRequestParam[];
  rules: string[];
  candidateRules: string[];
  computed: L1NeedComputed[];
  /** Stage 3 may still write these on the endpoint. Stage 4 does not read them: a rule is read once, on its internal. */
  interpretations: [];
  gaps: L1Gap[];
  mustCall: string[];
  purpose: string;
}

export interface EndpointRequestParam {
  name: string;
  type: string;
  dest: L1NeedDest | '';
  path: string;
  fields: string[];
  how: string;
}

export interface EndpointSourceFile {
  path: string;
  text: string;
}

/** Stage 4 has no reader for the prose endpoint def (`needs` as text). */
export const PROSE_ENDPOINT_STAGE4 = 'endpoint defs are in the prose format (needs as text); stage 4 for this format is not built yet';

/**
 * True when a controller route carries `needs` as text and has neither `calls`
 * nor object needs. A name in the file is not part of the check.
 */
export function endpointDefsAreProse(files: readonly EndpointSourceFile[]): boolean {
  for (const file of files) {
    if (!file.path.includes('layer_1_external/http_controllers/') || !file.path.endsWith('.defs.ts')) continue;
    const body = parseDefinition(file.text);
    if (body.artifactType !== 'l1Endpoint' || !Array.isArray(body.routes)) continue;
    for (const item of body.routes) {
      const route = record(item);
      if (!Array.isArray(route.needs) || route.needs.length === 0) continue;
      const textNeeds = route.needs.every(need => typeof need === 'string');
      const objectNeeds = route.needs.some(need => need !== null && typeof need === 'object');
      const hasCalls = Object.prototype.hasOwnProperty.call(route, 'calls');
      if (textNeeds && !objectNeeds && !hasCalls) return true;
    }
  }
  return false;
}

/** Reads `layer_1_external/http_controllers/*.defs.ts` (`l1Endpoint`). One row per need. */
export function readEndpointRequests(files: readonly EndpointSourceFile[]): EndpointRequest4[] {
  const out: EndpointRequest4[] = [];
  const controllers = files
    .filter(file => file.path.includes('layer_1_external/http_controllers/') && file.path.endsWith('.defs.ts'))
    .slice()
    .sort((a, b) => a.path.localeCompare(b.path, 'en'));
  for (const file of controllers) {
    const body = parseDefinition(file.text);
    if (body.artifactType !== 'l1Endpoint' || !Array.isArray(body.routes)) continue;
    for (const item of body.routes) {
      const route = record(item);
      const routeId = text(route.route);
      const kind = route.kind === 'qry' || route.kind === 'cmd' ? route.kind : '';
      const gaps = readGaps(route.gaps);
      const needs = Array.isArray(route.needs) ? route.needs : [];
      for (const needItem of needs) {
        if (typeof needItem === 'string') continue;
        out.push(readNeed(record(needItem), routeId, kind, gaps));
      }
    }
  }
  return out;
}

function readNeed(need: Record<string, unknown>, routeId: string, kind: 'qry' | 'cmd' | '', gaps: L1Gap[]): EndpointRequest4 {
  const filters = filterIndex(need.filters);
  const slice = need.slice === 'list' || need.slice === 'record' || need.slice === 'loose' || need.slice === 'write' ? need.slice : '';
  return {
    key: text(need.needId),
    routeId,
    kind,
    entity: text(need.entity),
    slice,
    wants: strings(need.wants),
    params: (Array.isArray(need.params) ? need.params : []).map(item => readParam(record(item), filters)),
    rules: strings(need.rules),
    candidateRules: strings(need.candidateRules),
    computed: readComputed(need.computed),
    interpretations: [],
    gaps,
    mustCall: strings(need.mustCall),
    purpose: text(need.purpose),
  };
}

function readParam(param: Record<string, unknown>, filters: ReadonlyMap<string, { fields: string[]; how: string }>): EndpointRequestParam {
  const name = text(param.name);
  const fromFilter = filters.get(name);
  const dest = param.dest === 'paging' || param.dest === 'identity' || param.dest === 'writeField' || param.dest === 'filter' ? param.dest : '';
  return {
    name,
    type: text(param.type),
    dest,
    path: text(param.path),
    fields: Array.isArray(param.fields) ? strings(param.fields) : fromFilter?.fields ?? [],
    how: typeof param.how === 'string' ? param.how : fromFilter?.how ?? '',
  };
}

function filterIndex(value: unknown): Map<string, { fields: string[]; how: string }> {
  const index = new Map<string, { fields: string[]; how: string }>();
  if (!Array.isArray(value)) return index;
  for (const item of value) {
    const row = record(item);
    const param = text(row.param);
    if (!param) continue;
    index.set(param, { fields: strings(row.fields), how: text(row.how) });
  }
  return index;
}

function readComputed(value: unknown): L1NeedComputed[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => {
    const row = record(item);
    return { leaf: text(row.leaf), rules: strings(row.rules), from: strings(row.from), how: text(row.how) };
  });
}

function readGaps(value: unknown): L1Gap[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => {
    const row = record(item);
    return { what: text(row.what), basedOn: strings(row.basedOn), cause: text(row.cause) };
  });
}

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return {};
  try {
    return record(JSON.parse(text.slice(start, end + 1)) as unknown);
  } catch {
    return {};
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
