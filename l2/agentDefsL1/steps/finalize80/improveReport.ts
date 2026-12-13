/// <mls fileReference="_102021_/l2/agentDefsL1/steps/finalize80/improveReport.ts" enhancement="_blank"/>

// d1_464: one Improve contribution per calculated module field the L4 does not source, detected by code.
// The model selection is not read.

import type { ImproveContribution } from '/_102035_/l2/solution/improve/types.js';
import { hasWindowRead } from '/_102021_/l2/helpers/l1Defs/windowRead.js';

const CAUSE = 'DERIVED_SOURCE_UNDECLARED';

export interface ImproveReportProblem {
  code: string;
  message: string;
  ownerRef?: string;
}

export interface ImproveReportRequest {
  /** Display path of the request def. It is evidence, not a name the rule matches. */
  path: string;
  body: unknown;
}

export interface ImproveReportInput {
  moduleName: string;
  /** Problems of `input.json`. Findings of the round report are not an input. */
  problems: readonly ImproveReportProblem[];
  /** Present because the snapshot carries it. The rule does not read a model choice from it. */
  selection: unknown;
  /** Ontology bodies keyed by `entityId`, the same artifacts `readD1InputArtifacts` loads. */
  entities: Readonly<Record<string, unknown>>;
  requests: readonly ImproveReportRequest[];
  /** Display path of `input.json`. */
  inputPath: string;
  userLanguage: string;
  seenAt: string;
  baseRevision: string;
}

/** Why a derived field did not become a contribution. `2` platform, `3` a declared byWindow read, `4` unresolved leaf. */
export interface DerivedFieldSkip {
  requirement: string;
  leaf: string;
  rule: 2 | 3 | 4;
}

interface FieldRef {
  entityId: string;
  path: string;
  leaf: string;
  description: string;
  moduleOwned: boolean;
  windowRead: boolean;
}

interface RouteUse {
  route: string;
  rules: string[];
  /** List entities this route reads that it does not itself return. */
  origins: string[];
}

interface Copy {
  title: (description: string) => string;
  motivation: (uses: string) => string;
  proposed: (field: string, entity: string, origins: string) => string;
  proposedOpen: (field: string, entity: string) => string;
}

const COPY: Record<string, Copy> = {
  en: {
    title: description => `${description}: the specification does not say where the value comes from`,
    motivation: uses => `It is calculated by the L4 rule; no record of the module stores it; the specification must say which record counts and in which order; used by ${uses}.`,
    proposed: (field, entity, origins) => `Declare in the specification how ${field} of ${entity} is obtained: for example, keep the current value on ${entity} and update it when ${origins} is recorded.`,
    proposedOpen: (field, entity) => `Declare in the specification how ${field} of ${entity} is obtained`,
  },
  'pt-BR': {
    title: description => `${description}: a especificação não diz de onde vem o valor`,
    motivation: uses => `É calculado pela regra do L4; nenhum registro do módulo o guarda; falta dizer qual registro vale e em que ordem; usado por ${uses}.`,
    proposed: (field, entity, origins) => `Declarar na especificação como ${field} de ${entity} é obtido: por exemplo, guardar o valor vigente em ${entity} e atualizá-lo quando ${origins} for registrado.`,
    proposedOpen: (field, entity) => `Declarar na especificação como ${field} de ${entity} é obtido`,
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function copyOf(language: string): Copy {
  return COPY[language] ?? COPY.en;
}

function fieldsOf(body: unknown): Record<string, unknown> {
  if (!isRecord(body) || !isRecord(body.record)) return {};
  const fields = body.record.fields;
  return isRecord(fields) ? fields : {};
}

/** Derived fields of the ontology, with whether each one belongs to the module. */
export function derivedFields(moduleName: string, entities: Readonly<Record<string, unknown>>): FieldRef[] {
  const found: FieldRef[] = [];
  for (const [entityId, body] of Object.entries(entities)) {
    const role = isRecord(body) && body.kind === 'role';
    const windowRead = hasWindowRead(body);
    walk(fieldsOf(body), '', role ? 'outside' : 'module', role, (path, field) => {
      if (field.derived !== true) return;
      const leaf = path.slice(path.lastIndexOf('.') + 1);
      if (leaf === 'id') return;
      found.push({
        entityId,
        path,
        leaf,
        description: text(field.description).trim() || text(field.title).trim(),
        moduleOwned: field.place === 'module',
        windowRead,
      });
    });
  }
  return found.sort((left, right) => `${left.entityId}.${left.path}`.localeCompare(`${right.entityId}.${right.path}`));

  type Place = 'module' | 'outside';
  function walk(fields: Record<string, unknown>, prefix: string, place: Place, role: boolean, visit: (path: string, field: Record<string, unknown> & { place: Place }) => void): void {
    for (const [name, value] of Object.entries(fields)) {
      if (!isRecord(value)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      const next = placeOf(prefix, name, value, place, role);
      visit(path, { ...value, place: next });
      if (isRecord(value.fields)) walk(value.fields, path, next, role, visit);
    }
  }

  function placeOf(prefix: string, name: string, value: Record<string, unknown>, place: Place, role: boolean): Place {
    if (!role || prefix !== 'details') return place;
    if (value.owner === 'module' || name === moduleName) return 'module';
    return 'outside';
  }
}

function outputLeaf(message: string): { route: string; leaf: string } | null {
  const match = /^Route (\S+) output\.([A-Za-z0-9_.]+) is not derived:/.exec(message);
  if (!match) return null;
  const parts = match[2].split('.');
  const leaf = parts[parts.length - 1];
  return leaf ? { route: match[1], leaf } : null;
}

function unresolvedByLeaf(problems: readonly ImproveReportProblem[]): Map<string, string[]> {
  const routes = new Map<string, Set<string>>();
  for (const problem of problems) {
    if (problem.code !== 'OUTPUT_UNRESOLVED') continue;
    const hit = outputLeaf(problem.message);
    if (!hit) continue;
    const route = problem.ownerRef || hit.route;
    const bag = routes.get(hit.leaf) ?? new Set<string>();
    bag.add(route);
    routes.set(hit.leaf, bag);
  }
  return new Map([...routes].map(([leaf, bag]) => [leaf, [...bag].sort()]));
}

interface ParsedRequest {
  path: string;
  route: string;
  uses: string[];
  rules: string[];
  outputs: Array<{ kind: string; entity: string; rules: string[]; fieldLeaves: string[] }>;
}

function parsedRequests(requests: readonly ImproveReportRequest[]): ParsedRequest[] {
  const out: ParsedRequest[] = [];
  for (const file of requests) {
    const data = isRecord(file.body) && isRecord(file.body.data) ? file.body.data : file.body;
    const list = isRecord(data) && Array.isArray(data.requests) ? data.requests : [];
    for (const item of list) {
      if (!isRecord(item) || typeof item.route !== 'string') continue;
      const output = Array.isArray(item.output) ? item.output : [];
      out.push({
        path: file.path,
        route: item.route,
        uses: strings(item.uses),
        rules: strings(item.rules),
        outputs: output.filter(isRecord).map(row => ({
          kind: text(row.kind),
          entity: text(row.entity),
          rules: strings(row.rules),
          fieldLeaves: (Array.isArray(row.fields) ? row.fields : []).filter(isRecord).map(field => {
            const path = text(field.path) || text(field.field);
            return path.slice(path.lastIndexOf('.') + 1);
          }).filter(Boolean),
        })),
      });
    }
  }
  return out;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];
}

function listEntity(use: string): string | null {
  const match = /^list([A-Z][A-Za-z0-9]*)$/.exec(use);
  return match ? match[1] : null;
}

/**
 * Routes that show the field: the unresolved routes, plus routes whose computed output is the entity
 * and the routes that cite one of those computed rules while returning the entity.
 */
function usesOf(field: FieldRef, unresolvedRoutes: readonly string[], requests: readonly ParsedRequest[]): RouteUse[] {
  const computed = requests.filter(request => request.outputs.some(output => output.kind === 'computed' && output.entity === field.entityId));
  const computedRules = new Set(computed.flatMap(request => request.outputs.filter(output => output.kind === 'computed' && output.entity === field.entityId).flatMap(output => output.rules)));
  const wanted = new Set(unresolvedRoutes);
  for (const request of requests) {
    const returnsEntity = request.outputs.some(output => output.entity === field.entityId);
    const showsField = request.outputs.some(output => output.fieldLeaves.includes(field.leaf));
    const citesComputedRule = request.rules.some(rule => computedRules.has(rule)) || request.outputs.some(output => output.rules.some(rule => computedRules.has(rule)));
    if (returnsEntity && (showsField || citesComputedRule || request.outputs.some(output => output.kind === 'computed' && output.entity === field.entityId))) {
      wanted.add(request.route);
    }
  }
  const byRoute = new Map<string, RouteUse>();
  for (const request of requests) {
    if (!wanted.has(request.route)) continue;
    const current = byRoute.get(request.route) ?? { route: request.route, rules: [], origins: [] };
    const returned = new Set(request.outputs.map(output => output.entity).filter(Boolean));
    current.rules.push(
      ...request.outputs.filter(output => output.kind === 'computed' && output.entity === field.entityId).flatMap(output => output.rules),
      ...request.rules.filter(rule => computedRules.has(rule)),
    );
    current.origins.push(...request.uses.map(listEntity).filter((entity): entity is string => entity !== null && entity !== field.entityId && !returned.has(entity)));
    byRoute.set(request.route, current);
  }
  return [...byRoute.values()].sort((left, right) => left.route.localeCompare(right.route));
}

function joinUses(uses: readonly RouteUse[]): string {
  const routes = uses.map(item => item.route);
  const rules = [...new Set(uses.flatMap(item => item.rules))].sort();
  return [...routes, ...rules].join(', ');
}

/** The first condition that removes each derived field. A field that would be reported is absent. */
export function derivedFieldSkips(input: ImproveReportInput): DerivedFieldSkip[] {
  void input.selection;
  const fields = derivedFields(input.moduleName, input.entities);
  const asked = unresolvedByLeaf(input.problems);
  const skips: DerivedFieldSkip[] = [];
  for (const field of fields) {
    const requirement = `${field.entityId}.${field.path}`;
    if (!field.moduleOwned) {
      skips.push({ requirement, leaf: field.leaf, rule: 2 });
      continue;
    }
    if (field.windowRead) {
      skips.push({ requirement, leaf: field.leaf, rule: 3 });
      continue;
    }
    const matches = fields.filter(item => item.moduleOwned && item.leaf === field.leaf);
    if (matches.length !== 1 || !asked.has(field.leaf)) skips.push({ requirement, leaf: field.leaf, rule: 4 });
  }
  return skips;
}

/** Contributions for calculated module fields with no declared read. Same input, same identity. */
export function improveContributions(input: ImproveReportInput): ImproveContribution[] {
  void input.selection;
  const fields = derivedFields(input.moduleName, input.entities);
  const asked = unresolvedByLeaf(input.problems);
  const requests = parsedRequests(input.requests);
  const copy = copyOf(input.userLanguage);
  const evidenceRefs = [input.inputPath, ...input.requests.map(item => item.path)].filter(Boolean).sort();
  const contributions: ImproveContribution[] = [];
  for (const field of fields) {
    if (!field.moduleOwned || field.windowRead) continue;
    const matches = fields.filter(item => item.moduleOwned && item.leaf === field.leaf);
    const routes = asked.get(field.leaf);
    if (matches.length !== 1 || !routes) continue;
    const uses = usesOf(field, routes, requests);
    const origins = [...new Set(uses.flatMap(item => item.origins))].sort();
    const requirement = `${field.entityId}.${field.path}`;
    contributions.push({
      moduleName: input.moduleName,
      seenAt: input.seenAt,
      baseRevision: input.baseRevision,
      requirement,
      target: requirement,
      cause: CAUSE,
      title: copy.title(field.description),
      motivation: copy.motivation(joinUses(uses)),
      priority: 'must',
      proposedChange: origins.length > 0 ? copy.proposed(field.leaf, field.entityId, origins.join(', ')) : copy.proposedOpen(field.leaf, field.entityId),
      verificationStatus: 'verified',
      classification: 'moduleGap',
      source: {
        producer: 'agentDefsL1',
        layer: 'L1',
        authorId: 'agentDefsL1',
        code: CAUSE,
        evidenceRefs,
        impact: 'o backend só entregaria o valor inventando a regra de leitura',
      },
    });
  }
  return contributions.sort((left, right) => (left.requirement ?? '').localeCompare(right.requirement ?? ''));
}
