/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/businessCases.ts" enhancement="_blank"/>

import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { USECASE_SCHEMA } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { interfacesLine } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.js';

export const WRITE_BUSINESS_CASES = 'writeBusinessCases';

const STRING_ARRAY = { type: 'array', items: { type: 'string' } } as const;

export const WRITE_BUSINESS_CASES_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['create', 'candidates'],
  properties: {
    create: {
      type: 'array',
      description: 'Only the new use cases. [] when every route uses a use case that already exists. Each one becomes a use case def that this stage then writes.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'description'],
        properties: {
          name: { type: 'string', description: 'Name of the use case in camelCase English. It says the operation, not a field.' },
          description: { type: 'string', description: 'One English sentence: the operation the actor does.' },
        },
      },
    },
    candidates: {
      type: 'array',
      description: 'Every route of the package, once, with the use cases it may call. The route materializer calls only these.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['route', 'usecases'],
        properties: {
          route: { type: 'string', description: 'The route as the package names it.' },
          usecases: { ...STRING_ARRAY, description: 'Names of the use cases this route may call, existing or new.' },
        },
      },
    },
  },
} as const;

export interface BusinessCaseCreate {
  name: string;
  description: string;
}

export interface BusinessCaseCandidate {
  route: string;
  usecases: string[];
}

export interface BusinessCasesAnswer {
  create: BusinessCaseCreate[];
  candidates: BusinessCaseCandidate[];
}

export interface BusinessCasesRoute {
  route: string;
  needs: string;
}

export interface BusinessCasesUsecase {
  name: string;
  description: string;
  input: string;
  output: string;
}

export interface BusinessCasesEntity {
  entityId: string;
  description: string;
}

export interface BusinessCasesActor {
  actorId: string;
  description: string;
}

export interface BusinessCasesPackage {
  routes: BusinessCasesRoute[];
  usecases: BusinessCasesUsecase[];
  entities: BusinessCasesEntity[];
  actors: BusinessCasesActor[];
  /** Field keys of every `record.fields`, at any depth. Used by the gate; not rendered. */
  fieldNames: string[];
}

export interface BusinessCasesL4File {
  path: string;
  text: string;
}

const NAME_FORM = /^[a-z][A-Za-z0-9]*$/u;

export function buildBusinessCasesPackage(
  controllers: readonly StageUsecaseSourceFile[],
  usecaseFiles: readonly StageUsecaseSourceFile[],
  l4Files: readonly BusinessCasesL4File[],
): BusinessCasesPackage {
  const routes: BusinessCasesRoute[] = [];
  for (const file of controllers) {
    if (!isControllerPath(file.path)) continue;
    const body = asRecord(parseDefObject(file.text, file.path), file.path);
    const listed = Array.isArray(body.routes) ? body.routes : [];
    for (const item of listed) {
      const row = asRecord(item, `${file.path} route`);
      const route = text(row.route);
      if (route === '') throw new Error(`business cases: ${file.path} has a route without an id`);
      routes.push({ route, needs: proseOf(row.needs, `${file.path} ${route}`) });
    }
  }
  routes.sort((a, b) => a.route.localeCompare(b.route, 'en'));

  const usecases: BusinessCasesUsecase[] = [];
  for (const file of usecaseFiles) {
    if (!isBusinessUsecasePath(file.path)) continue;
    const body = asRecord(parseDefObject(file.text, file.path), file.path);
    if (body.artifactType !== 'l1Usecase') continue;
    const name = text(body.usecaseId) || text(body.name);
    if (name === '') continue;
    const description = text(body.description) || text(body.purpose);
    usecases.push({
      name,
      description,
      input: fieldsLine(body.input),
      // Since v3 `output` only names the interface; the fields are in the interfaces above the definition.
      output: body.schemaVersion === USECASE_SCHEMA ? interfacesLine(file.text) : fieldsLine(body.output),
    });
  }
  usecases.sort((a, b) => a.name.localeCompare(b.name, 'en'));

  const entities: BusinessCasesEntity[] = [];
  const fieldNames = new Set<string>();
  const actors: BusinessCasesActor[] = [];
  const ontology = l4Files.filter(file => isOntologyEntityPath(file.path)).sort((a, b) => a.path.localeCompare(b.path, 'en'));
  for (const file of ontology) {
    const body = asRecord(parseDefObject(file.text, file.path), file.path);
    const entityId = text(body.entityId);
    if (entityId === '') throw new Error(`business cases: ${file.path} has no entityId`);
    entities.push({ entityId, description: text(body.description) });
    collectFieldNames(body.record, fieldNames);
  }
  entities.sort((a, b) => a.entityId.localeCompare(b.entityId, 'en'));

  const accessFiles = l4Files.filter(file => isAccessPath(file.path)).sort((a, b) => a.path.localeCompare(b.path, 'en'));
  for (const file of accessFiles) {
    const body = asRecord(parseDefObject(file.text, file.path), file.path);
    const listed = Array.isArray(body.actors) ? body.actors : [];
    for (const item of listed) {
      const row = asRecord(item, `${file.path} actor`);
      const actorId = text(row.actorId);
      if (actorId === '') continue;
      actors.push({ actorId, description: text(row.description) });
    }
  }

  return {
    routes,
    usecases,
    entities,
    actors,
    fieldNames: [...fieldNames].sort((a, b) => a.localeCompare(b, 'en')),
  };
}

/** Text sent to the model. Only routes, usecases, entities and actors. */
export function renderBusinessCasesPackage(pkg: BusinessCasesPackage): string {
  const lines: string[] = ['routes'];
  for (const route of pkg.routes) lines.push(`${route.route} | ${route.needs}`);
  lines.push('usecases');
  for (const item of pkg.usecases) lines.push(`${item.name} | ${item.description} | ${item.input} | ${item.output}`);
  lines.push('entities');
  for (const item of pkg.entities) lines.push(`${item.entityId} | ${item.description}`);
  lines.push('actors');
  for (const item of pkg.actors) lines.push(`${item.actorId} | ${item.description}`);
  return lines.join('\n');
}

/** The host puts the tool call in `interaction.payload[0]`. */
export function parseBusinessCases(payload: unknown): BusinessCasesAnswer {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = asRecord(call, 'business cases payload');
  const flexible = objectOrEmpty(root.result);
  let args: unknown = root.type === 'flexible' ? flexible.arguments : root.arguments ?? root;
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args) as unknown;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`writeBusinessCases arguments are not JSON: ${message}`);
    }
  }
  const row = asRecord(args, 'writeBusinessCases');
  if (root.type === 'flexible' && flexible.toolName !== WRITE_BUSINESS_CASES) {
    throw new Error(`expected tool ${WRITE_BUSINESS_CASES}`);
  }
  if (!Array.isArray(row.create) || !Array.isArray(row.candidates)) {
    throw new Error('writeBusinessCases requires create and candidates');
  }
  return {
    create: row.create.map((item, index) => readCreate(item, index)),
    candidates: row.candidates.map((item, index) => readCandidate(item, index)),
  };
}

/** Empty list means the answer is accepted. */
export function checkBusinessCases(pkg: BusinessCasesPackage, pages: readonly string[], answer: BusinessCasesAnswer): string[] {
  const errors: string[] = [];
  const existing = new Set(pkg.usecases.map(item => item.name.toLowerCase()));
  const seenCreate = new Set<string>();
  for (const item of answer.create) {
    const key = item.name.toLowerCase();
    if (!NAME_FORM.test(item.name)) errors.push(`create name: ${item.name} is not camelCase`);
    if (seenCreate.has(key)) errors.push(`create name: ${item.name} is duplicated`);
    seenCreate.add(key);
    if (existing.has(key)) errors.push(`create name: ${item.name} collides with an existing use case`);
    for (const page of pages) {
      const needle = fold(page);
      if (needle !== '' && fold(item.name).includes(needle)) {
        errors.push(`create name: ${item.name} contains the page id ${page}`);
      }
    }
    for (const route of pkg.routes) {
      const action = routeAction(route.route);
      if (action !== '' && item.name.toLowerCase().includes(action.toLowerCase())) {
        errors.push(`create name: ${item.name} contains the route action ${action}`);
      }
    }
    for (const field of pkg.fieldNames) {
      if (item.name.toLowerCase() === field.toLowerCase()) {
        errors.push(`create name: ${item.name} is the L4 field ${field}`);
      }
    }
    if (item.description.trim() === '') errors.push(`create description: ${item.name} is empty`);
  }

  const known = new Set(pkg.routes.map(item => item.route));
  const seenRoute = new Set<string>();
  const used = new Set<string>();
  for (const candidate of answer.candidates) {
    if (!known.has(candidate.route)) errors.push(`candidates: unknown route ${candidate.route}`);
    if (seenRoute.has(candidate.route)) errors.push(`candidates: route ${candidate.route} is repeated`);
    seenRoute.add(candidate.route);
    if (candidate.usecases.length === 0) errors.push(`candidates: route ${candidate.route} has no use case`);
    for (const name of candidate.usecases) {
      const created = answer.create.some(item => item.name === name);
      const kept = pkg.usecases.some(item => item.name === name);
      if (!created && !kept) errors.push(`candidates: ${name} is not an existing or new use case`);
      if (created) used.add(name);
    }
  }
  for (const route of pkg.routes) {
    if (!seenRoute.has(route.route)) errors.push(`candidates: route ${route.route} is missing`);
  }
  for (const item of answer.create) {
    if (!used.has(item.name)) errors.push(`create name: ${item.name} is unused`);
  }
  return errors;
}

function readCreate(value: unknown, index: number): BusinessCaseCreate {
  const row = asRecord(value, `create ${index}`);
  if (typeof row.name !== 'string' || typeof row.description !== 'string') {
    throw new Error(`create ${index} requires name and description strings`);
  }
  return { name: row.name, description: row.description };
}

function readCandidate(value: unknown, index: number): BusinessCaseCandidate {
  const row = asRecord(value, `candidates ${index}`);
  if (typeof row.route !== 'string') throw new Error(`candidates ${index} route must be a string`);
  if (!Array.isArray(row.usecases) || row.usecases.some(item => typeof item !== 'string')) {
    throw new Error(`candidates ${index} usecases must be an array of strings`);
  }
  return { route: row.route, usecases: row.usecases };
}

function isControllerPath(filePath: string): boolean {
  const normalized = filePath.split('\\').join('/');
  return normalized.includes('layer_1_external/http_controllers/') && normalized.endsWith('.defs.ts');
}

function isBusinessUsecasePath(filePath: string): boolean {
  const normalized = filePath.split('\\').join('/');
  if (!normalized.includes('layer_2_application/usecases/')) return false;
  if (normalized.includes('/usecases/scopes/')) return false;
  return normalized.endsWith('.defs.ts');
}

function isOntologyEntityPath(filePath: string): boolean {
  const normalized = filePath.split('\\').join('/');
  if (!/\/ontology\/[^/]+\.defs\.ts$/u.test(normalized)) return false;
  return !normalized.endsWith('/index.defs.ts');
}

function isAccessPath(filePath: string): boolean {
  return filePath.split('\\').join('/').endsWith('/access.defs.ts');
}

function proseOf(value: unknown, where: string): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.every(item => typeof item === 'string')) return value.join(' ');
  throw new Error(`business cases: ${where} needs must be prose`);
}

function fieldsLine(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map(item => {
      const row = asRecord(item, 'field');
      const name = text(row.name);
      const type = text(row.type);
      return type ? `${name}: ${type}` : name;
    }).filter(item => item !== '').join(', ');
  }
  const row = asRecord(value, 'fields');
  return Object.keys(row).map(name => {
    const field = objectOrEmpty(row[name]);
    const type = text(field.type);
    return type ? `${name}: ${type}` : name;
  }).join(', ');
}

function collectFieldNames(recordValue: unknown, into: Set<string>): void {
  walkFields(objectOrEmpty(recordValue).fields, into);
}

function walkFields(value: unknown, into: Set<string>): void {
  for (const [name, child] of Object.entries(objectOrEmpty(value))) {
    into.add(name);
    walkFields(objectOrEmpty(child).fields, into);
  }
}

function routeAction(route: string): string {
  const parts = route.split('.');
  return parts[parts.length - 1] ?? '';
}

function fold(value: string): string {
  return value.toLowerCase().replaceAll('_', '');
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** A missing node is an empty one: an L4 leaf has no `fields`, a direct payload has no `result`. */
function objectOrEmpty(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`business cases: ${where} is not an object`);
  return value as Record<string, unknown>;
}
