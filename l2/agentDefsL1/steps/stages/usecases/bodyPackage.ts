/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.ts" enhancement="_blank"/>

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import type { ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';
import type { InventoryPlan } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { RouteContractView } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { stateField } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import type { BodyGateFacts, BodyGateLifecycle, BodyGateParam, BodyGatePort } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.js';

export interface BodySourceFile {
  path: string;
  text: string;
}

export interface BodyPackageUsecase {
  name: string;
  description: string;
}

/** Input, output and the cited interfaces of a route, as the L2 contract writes them. */
export type BodyRouteContract = Pick<RouteContractView, 'input' | 'output' | 'interfaces'>;

export interface BodyPackageRoute {
  route: string;
  /** Actors of the route in the L2 contract. Empty when the contract names none: nothing is shown or checked. */
  actors: readonly string[];
  needs: string;
  /** Absent for a route with no contract: it has no part in the `contracts` section. */
  contract?: BodyRouteContract;
}

/** A note of the layer notebook: its text and the unit that wrote it. */
export type BodyNotebookNote = ImproveNoteDraft & { where: string };

/** Everything the body prompt is allowed to see for one use case. */
export interface BodyPackageInput {
  moduleName: string;
  usecase: BodyPackageUsecase;
  routes: BodyPackageRoute[];
  others: BodyPackageUsecase[];
  l4Files: BodySourceFile[];
  modelFiles: BodySourceFile[];
  portFiles: BodySourceFile[];
  /** Notes of the layer notebook now on disk. Absent or empty: the section is empty. */
  notebook?: readonly BodyNotebookNote[];
  /** Text of the accepted def of this use case now on disk. Absent for a use case with none. Not a hash input. The gate takes the `rules` names it cites as known, save the retired ones. */
  current?: string;
  /** Ids of the L4 rules the `l4diff.json` takes out (`readRetiredRules`). Absent for none. */
  retiredRules?: string[];
  /** The approved operations and notes of the screens this use case serves (`planOfPages`). Absent for a module with no `backend.json`. */
  plan?: InventoryPlan;
}

interface PortParamRow {
  name: string;
  type: string;
  optional?: boolean;
  /** Value the port takes when the param is left out. */
  default?: string | number | boolean;
}

interface PortFunctionRow {
  name: string;
  params: PortParamRow[];
  returns: string;
  writeFields?: string[];
  nullable?: string[];
  /** What the function does, as the port def says it. */
  sentence?: string;
}

interface PortDefRow {
  artifactId: string;
  entity: string;
  functions: PortFunctionRow[];
}

/** The two keys of the platform catalogs this package quotes. A catalog may have neither. */
interface PlatformCatalog {
  rules?: Readonly<Record<string, string>>;
  types?: Readonly<Record<string, Readonly<Record<string, PlatformField>>>>;
}

interface PlatformField {
  type: string;
  required?: boolean;
  description?: string;
  of?: string;
  collection?: boolean;
  values?: readonly string[];
}

// `tdm` has neither key today, so the assertion is what lets the two be read alike.
const PLATFORM_CATALOGS: readonly PlatformCatalog[] = [mdm, tdm as PlatformCatalog];

/** Text the model reads. One word per section header, except `platform types`. */
export function renderBodyPackage(input: BodyPackageInput): string {
  const entities = ontologyFiles(input.l4Files);
  const models = modelRows(input.modelFiles);
  const ports = portRows(input.portFiles);
  const platformTypes = platformTypeLines(input.l4Files);
  const sections = [
    section('usecase', [`${input.usecase.name} | ${input.usecase.description}`]),
    section('request', requestLines(input.l4Files)),
    section('routes', input.routes.map(routeLine)),
    section('contracts', contractLines(input.routes)),
    section('entities', entities.map(file => file.text.trimEnd())),
    section('rules', [...fileTexts(input.l4Files, isRulesPath), ...platformRules(input.l4Files).lines]),
    ...(platformTypes.length ? [section('platform types', platformTypes)] : []),
    section('access', fileTexts(input.l4Files, isAccessPath)),
    section('journeys', fileTexts(input.l4Files, isJourneyPath)),
    section('integration', fileTexts(input.l4Files, isIntegrationPath)),
    ...(input.plan ? [
      section('operations', input.plan.operations.map(operation => JSON.stringify(operation))),
      section('decisions', input.plan.notes.map(note => notebookLine({ ...note, where: note.item ?? '' }))),
    ] : []),
    section('models', models.flatMap(model => model.lines)),
    section('ports', ports.flatMap(port => port.lines)),
    section('notebook', shownNotes(input).map(notebookLine)),
    section('others', input.others.map(item => `${item.name} | ${item.description}`)),
    ...(input.current ? [section('current', [input.current.trimEnd()])] : []),
  ];
  return `${sections.join('\n\n')}\n`;
}

/** Rule ids an entity of the package cites that neither the module nor a platform catalog defines. */
export function unknownRuleIds(input: BodyPackageInput): string[] {
  return platformRules(input.l4Files).unknown;
}

/** Facts the gate checks. Read from the same files the package shows. */
export function bodyGateFacts(input: BodyPackageInput): BodyGateFacts {
  const ports: BodyGatePort[] = [];
  for (const port of portRows(input.portFiles)) {
    for (const fn of port.functions) {
      const params: BodyGateParam[] = fn.params.map(param => {
        const row: BodyGateParam = { name: param.name, type: param.type };
        if (param.optional === true) row.optional = true;
        return row;
      });
      const item: BodyGatePort = { port: port.artifactId, entity: port.entity, function: fn.name, params };
      if (fn.writeFields) item.writeFields = fn.writeFields;
      ports.push(item);
    }
  }
  const models = modelRows(input.modelFiles);
  return {
    ports,
    ruleIds: ruleIds(input.l4Files),
    l4Fields: l4Fields(input.l4Files),
    derivedFields: derivedFields(input.l4Files),
    routeActors: input.routes.map(route => ({ route: route.route, actors: [...route.actors] })),
    actorIds: actorIds(input.l4Files),
    entityIds: ontologyFiles(input.l4Files).map(file => file.entityId).sort((a, b) => a.localeCompare(b, 'en')),
    noteSubjects: [...new Set([
      ...[...shownNotes(input), ...input.plan?.notes ?? []].map(note => note.subject),
      ...currentRuleNames(input).filter(name => !input.retiredRules?.includes(name)),
    ])].sort((a, b) => a.localeCompare(b, 'en')),
    optionalLeaves: optionalLeaves(input.l4Files, models),
    actorPersons: actorPersons(input.l4Files),
    recordLeaves: recordLeaves(input.l4Files),
    lifecycles: lifecycles(input.l4Files),
  };
}

function section(name: string, lines: string[]): string {
  return [name, ...lines].join('\n');
}

function routeLine(route: BodyPackageRoute): string {
  const actors = route.actors.length ? [`actors: ${route.actors.join(', ')}`] : [];
  return [route.route, ...actors, route.needs].join(' | ');
}

/** Per route, its input and output, then the interfaces they cite. One already written with the same text is not repeated. */
function contractLines(routes: readonly BodyPackageRoute[]): string[] {
  const lines: string[] = [];
  const written = new Set<string>();
  for (const route of routes) {
    if (!route.contract) continue;
    lines.push(route.route, `input: ${route.contract.input}`, `output: ${route.contract.output}`);
    for (const item of route.contract.interfaces) {
      const text = [`interface ${item.name}`, ...(item.jsdoc ? [item.jsdoc] : []), item.body].join('\n');
      if (written.has(text)) continue;
      written.add(text);
      lines.push(text);
    }
  }
  return lines;
}

function ontologyFiles(files: BodySourceFile[]): Array<{ entityId: string; text: string }> {
  const out: Array<{ entityId: string; text: string }> = [];
  for (const file of files) {
    if (!isOntologyEntityPath(file.path)) continue;
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    const entityId = requiredString(value, 'entityId', file.path);
    out.push({ entityId, text: file.text });
  }
  out.sort((a, b) => a.entityId.localeCompare(b.entityId, 'en'));
  return out;
}

function modelRows(files: BodySourceFile[]): Array<{ name: string; lines: string[]; derived: string[] }> {
  const rows: Array<{ name: string; lines: string[]; derived: string[] }> = [];
  for (const file of files) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    if (value.artifactType !== 'l1DomainEntity') continue;
    const name = requiredString(value, 'artifactId', file.path);
    const data = asRecord(value.data, `${file.path} data`);
    const storage = data.storage;
    if (storage !== 'mdm' && storage !== 'table') throw new Error(`bodyPackage: ${name} has no storage`);
    if (!Array.isArray(data.fields)) throw new Error(`bodyPackage: ${name} has no fields`);
    const lines = [`${name} storage=${storage}`];
    const derived: string[] = [];
    for (const field of data.fields) {
      const row = asRecord(field, `${name} field`);
      const leaf = requiredString(row, 'path', name);
      if (row.derived === true) {
        lines.push(`${leaf} derived`);
        derived.push(leaf);
      } else if (typeof row.writtenBy === 'string') {
        lines.push(`${leaf} writtenBy=${row.writtenBy}`);
      } else {
        throw new Error(`bodyPackage: ${name} field ${leaf} has no mark`);
      }
    }
    rows.push({ name, lines, derived });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return rows;
}

function portRows(files: BodySourceFile[]): Array<{ artifactId: string; entity: string; lines: string[]; functions: PortFunctionRow[] }> {
  const rows: Array<{ artifactId: string; entity: string; lines: string[]; functions: PortFunctionRow[] }> = [];
  for (const file of files) {
    const loaded = loadPort(file);
    if (!loaded) continue;
    const lines = [loaded.artifactId];
    for (const fn of loaded.functions) {
      const params = fn.params.map(paramText).join(', ');
      lines.push(`${fn.name}(${params}) -> ${fn.returns}`);
      if (fn.sentence) lines.push(`  ${fn.sentence}`);
      if (fn.writeFields) lines.push(`writeFields=[${fn.writeFields.join(', ')}]`);
      if (fn.nullable) lines.push(`nullable=[${fn.nullable.join(', ')}]`);
    }
    rows.push({ artifactId: loaded.artifactId, entity: loaded.entity, lines, functions: loaded.functions });
  }
  rows.sort((a, b) => a.artifactId.localeCompare(b.artifactId, 'en'));
  return rows;
}

function paramText(param: PortParamRow): string {
  const preset = param.default === undefined ? '' : ` = ${JSON.stringify(param.default)}`;
  return `${param.name}${param.optional === true ? '?' : ''}: ${param.type}${preset}`;
}

function loadPort(file: BodySourceFile): PortDefRow | undefined {
  const value = asRecord(parseDefObject(file.text, file.path), file.path);
  if (value.artifactType !== 'l1Port') return undefined;
  const data = asRecord(value.data, `${file.path} data`);
  if (!Array.isArray(data.functions)) return undefined;
  const functions: PortFunctionRow[] = data.functions.map(item => {
    const fn = asRecord(item, `${file.path} function`);
    if (!Array.isArray(fn.params)) throw new Error(`bodyPackage: ${file.path} function has no params`);
    const params = fn.params.map(param => {
      const row = asRecord(param, `${file.path} param`);
      const parsed: PortParamRow = {
        name: requiredString(row, 'name', file.path),
        type: requiredString(row, 'type', file.path),
      };
      if (row.optional === true) parsed.optional = true;
      if (typeof row.default === 'string' || typeof row.default === 'number' || typeof row.default === 'boolean') parsed.default = row.default;
      return parsed;
    });
    const out: PortFunctionRow = {
      name: requiredString(fn, 'name', file.path),
      params,
      returns: requiredString(fn, 'returns', file.path),
    };
    if (Array.isArray(fn.writeFields)) out.writeFields = fn.writeFields.map(field => asString(field, `${file.path} writeFields`));
    if (typeof fn.sentence === 'string') out.sentence = fn.sentence;
    if (Array.isArray(fn.nullable)) out.nullable = fn.nullable.map(field => asString(field, `${file.path} nullable`));
    return out;
  });
  return {
    artifactId: requiredString(value, 'artifactId', file.path),
    entity: requiredString(data, 'entity', file.path),
    functions,
  };
}

function requestLines(files: BodySourceFile[]): string[] {
  const lines: string[] = [];
  for (const file of files.filter(item => isModulePath(item.path))) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    // Modules written before the request was stored have none: the section stays empty.
    if (typeof value.sourcePrompt === 'string' && value.sourcePrompt !== '') lines.push(value.sourcePrompt);
  }
  return lines;
}

/**
 * The names the accepted def of this use case cites in `rules`. They were accepted once, and the decision
 * or note behind a name may be gone now: a New Release brings only the decisions of its own conversation.
 */
function currentRuleNames(input: BodyPackageInput): string[] {
  if (!input.current) return [];
  const where = `${input.usecase.name} current def`;
  const { rules } = asRecord(parseDefObject(input.current, where), where);
  if (rules === undefined) return [];
  if (!Array.isArray(rules)) throw new Error(`bodyPackage: ${where} rules is not a list`);
  return rules.map(rule => requiredString(asRecord(rule, `${where} rules`), 'rule', where));
}

/** The notes of the other units. The ones of this use case leave: a redo decides them again. */
function shownNotes(input: BodyPackageInput): BodyNotebookNote[] {
  return (input.notebook ?? []).filter(note => note.where !== input.usecase.name);
}

function notebookLine(note: BodyNotebookNote): string {
  return [note.subject, note.where, note.l4Says, note.decided, note.importance]
    .map(part => part.replace(/\s+/gu, ' ').trim())
    .join(' | ');
}

/** One line per rule an entity cites and the module does not define, with the catalog text, ordered by id. */
function platformRules(files: BodySourceFile[]): { lines: string[]; unknown: string[] } {
  const own = new Set<string>();
  for (const file of files.filter(item => isRulesPath(item.path))) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    for (const id of Object.keys(asRecord(value.rules, `${file.path} rules`))) own.add(id);
  }
  const lines: string[] = [];
  const unknown: string[] = [];
  for (const id of entityRuleIds(files)) {
    if (own.has(id)) continue;
    const text = PLATFORM_CATALOGS.find(catalog => catalog.rules && Object.hasOwn(catalog.rules, id))?.rules?.[id];
    if (text === undefined) unknown.push(id);
    else lines.push(`${id} | ${text}`);
  }
  return { lines, unknown };
}

/** Ids the L4 entities list in `rules`, ordered and not repeated. */
function entityRuleIds(files: BodySourceFile[]): string[] {
  const ids: string[] = [];
  for (const file of files.filter(item => isOntologyEntityPath(item.path))) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    if (value.rules === undefined) continue;
    if (!Array.isArray(value.rules)) throw new Error(`bodyPackage: ${file.path} rules is not a list`);
    ids.push(...value.rules.map(rule => asString(rule, `${file.path} rules`)));
  }
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b, 'en'));
}

/** The catalog objects the entities use (`of`), and the ones those objects use: each with its fields. */
function platformTypeLines(files: BodySourceFile[]): string[] {
  const pending: string[] = [];
  for (const file of files.filter(item => isOntologyEntityPath(item.path))) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    collectObjectNames(asRecord(value.record, `${file.path} record`).fields, pending);
  }
  const used = new Map<string, Readonly<Record<string, PlatformField>>>();
  for (let index = 0; index < pending.length; index += 1) {
    const name = pending[index];
    if (used.has(name)) continue;
    const fields = PLATFORM_CATALOGS.find(catalog => catalog.types && Object.hasOwn(catalog.types, name))?.types?.[name];
    if (!fields) continue;
    used.set(name, fields);
    for (const field of Object.values(fields)) if (field.of) pending.push(field.of);
  }
  return [...used.keys()]
    .sort((a, b) => a.localeCompare(b, 'en'))
    .flatMap(name => [name, ...Object.entries(used.get(name) ?? {}).map(([key, field]) => platformFieldLine(key, field))]);
}

function collectObjectNames(fields: unknown, names: string[]): void {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return;
  for (const value of Object.values(fields)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const field = value as Record<string, unknown>;
    if (typeof field.of === 'string') names.push(field.of);
    collectObjectNames(field.fields, names);
  }
}

function platformFieldLine(name: string, field: PlatformField): string {
  const scalar = field.values ? `${field.type}(${field.values.join(', ')})` : field.of ? `${field.type} of ${field.of}` : field.type;
  const type = field.collection === true ? `${scalar}[]` : scalar;
  const row = [name, type, field.required === true ? 'required' : 'optional'];
  if (field.description) row.push(field.description);
  return row.join(' | ');
}

/** Module rules plus the ones an L4 entity lists in `rules`, which may name a platform rule. */
function ruleIds(files: BodySourceFile[]): string[] {
  const ids: string[] = [];
  for (const file of files.filter(item => isRulesPath(item.path))) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    const rules = asRecord(value.rules, `${file.path} rules`);
    ids.push(...Object.keys(rules));
  }
  ids.push(...entityRuleIds(files));
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b, 'en'));
}

function actorIds(files: BodySourceFile[]): string[] {
  const ids: string[] = [];
  for (const file of files.filter(item => isAccessPath(item.path))) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    if (!Array.isArray(value.actors)) throw new Error(`bodyPackage: ${file.path} has no actors`);
    for (const item of value.actors) {
      ids.push(requiredString(asRecord(item, `${file.path} actor`), 'actorId', file.path));
    }
  }
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b, 'en'));
}

function fileTexts(files: BodySourceFile[], match: (path: string) => boolean): string[] {
  return files.filter(file => match(file.path)).map(file => file.text.trimEnd()).sort((a, b) => a.localeCompare(b, 'en'));
}

/** Last segment of a derived model path, or an L4 leaf that is not required. Groups are skipped. */
function optionalLeaves(
  files: BodySourceFile[],
  models: ReadonlyArray<{ name: string; derived: string[] }>,
): Record<string, string[]> {
  const byEntity = new Map<string, Set<string>>();
  for (const file of files) {
    if (!isOntologyEntityPath(file.path)) continue;
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    const entityId = requiredString(value, 'entityId', file.path);
    const record = asRecord(value.record, `${file.path} record`);
    const names = new Set<string>();
    collectOptionalLeaves(record.fields, names);
    byEntity.set(entityId, names);
  }
  for (const model of models) {
    const names = byEntity.get(model.name) ?? new Set<string>();
    for (const path of model.derived) {
      const leaf = path.split('.').at(-1);
      if (leaf) names.add(leaf);
    }
    byEntity.set(model.name, names);
  }
  const out: Record<string, string[]> = {};
  for (const [entity, names] of byEntity) {
    out[entity] = [...names].sort((a, b) => a.localeCompare(b, 'en'));
  }
  return out;
}

function actorPersons(files: BodySourceFile[]): Array<{ actorId: string; personEntity: string }> {
  const rows: Array<{ actorId: string; personEntity: string }> = [];
  for (const file of files.filter(item => isAccessPath(item.path))) {
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    if (!Array.isArray(value.actors)) continue;
    for (const item of value.actors) {
      const actor = asRecord(item, `${file.path} actor`);
      const person = actor.personEntity;
      if (typeof person !== 'string' || person === '') continue;
      rows.push({ actorId: requiredString(actor, 'actorId', file.path), personEntity: person });
    }
  }
  rows.sort((a, b) => a.actorId.localeCompare(b.actorId, 'en'));
  return rows;
}

/** `<Entity>.<path>` of every field of `record.fields`: a group and each field under it. */
function l4Fields(files: BodySourceFile[]): string[] {
  const paths: string[] = [];
  for (const file of files) {
    if (!isOntologyEntityPath(file.path)) continue;
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    const entityId = requiredString(value, 'entityId', file.path);
    const record = asRecord(value.record, `${file.path} record`);
    collectFieldPaths(record.fields, entityId, paths);
  }
  return paths.sort((a, b) => a.localeCompare(b, 'en'));
}

function collectFieldPaths(fields: unknown, prefix: string, paths: string[]): void {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return;
  for (const [key, value] of Object.entries(fields)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const field = value as Record<string, unknown>;
    const fieldPath = `${prefix}.${key}`;
    paths.push(fieldPath);
    collectFieldPaths(field.fields, fieldPath, paths);
  }
}

/** By entity, the derived fields of `record.fields` that the output has to account for. */
function derivedFields(files: BodySourceFile[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const file of files) {
    if (!isOntologyEntityPath(file.path)) continue;
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    const entityId = requiredString(value, 'entityId', file.path);
    const record = asRecord(value.record, `${file.path} record`);
    const paths: string[] = [];
    collectDerivedPaths(record.fields, entityId, true, paths);
    out[entityId] = paths.sort((a, b) => a.localeCompare(b, 'en'));
  }
  return out;
}

/** Root `id` and `version` and everything in a platform group stay out. */
function collectDerivedPaths(fields: unknown, prefix: string, root: boolean, paths: string[]): void {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return;
  for (const [key, value] of Object.entries(fields)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const field = value as Record<string, unknown>;
    if (field.owner === 'platform' || (root && (key === 'id' || key === 'version'))) continue;
    const fieldPath = `${prefix}.${key}`;
    if (field.derived === true) paths.push(fieldPath);
    collectDerivedPaths(field.fields, fieldPath, false, paths);
  }
}

function recordLeaves(files: BodySourceFile[]): Record<string, Array<{ name: string; to: string[] }>> {
  const out: Record<string, Array<{ name: string; to: string[] }>> = {};
  for (const file of files) {
    if (!isOntologyEntityPath(file.path)) continue;
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    const entityId = requiredString(value, 'entityId', file.path);
    const record = asRecord(value.record, `${file.path} record`);
    const leaves: Array<{ name: string; to: string[] }> = [];
    collectRecordLeaves(record.fields, leaves);
    leaves.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    out[entityId] = leaves;
  }
  return out;
}

function collectRecordLeaves(fields: unknown, leaves: Array<{ name: string; to: string[] }>): void {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return;
  for (const [key, value] of Object.entries(fields)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const field = value as Record<string, unknown>;
    if (field.fields && typeof field.fields === 'object') {
      collectRecordLeaves(field.fields, leaves);
      continue;
    }
    if (field.type !== 'record') continue;
    const to = linkTargets(field.to);
    if (to.length === 0) continue;
    leaves.push({ name: key, to });
  }
}

function linkTargets(value: unknown): string[] {
  if (typeof value === 'string') return value === '' ? [] : [value];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item !== '');
}

function collectOptionalLeaves(fields: unknown, names: Set<string>): void {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return;
  for (const [key, value] of Object.entries(fields)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const field = value as Record<string, unknown>;
    if (field.fields && typeof field.fields === 'object') {
      collectOptionalLeaves(field.fields, names);
      continue;
    }
    if (field.required !== true) names.add(key);
  }
}

/** Only entities that declare transitions. `stateField` is empty when the port builder finds no state enum. */
function lifecycles(files: BodySourceFile[]): Record<string, BodyGateLifecycle> {
  const out: Record<string, BodyGateLifecycle> = {};
  for (const file of files) {
    if (!isOntologyEntityPath(file.path)) continue;
    const value = asRecord(parseDefObject(file.text, file.path), file.path);
    if (!Array.isArray(value.transitions) || value.transitions.length === 0) continue;
    out[requiredString(value, 'entityId', file.path)] = {
      stateField: stateField(value)?.name ?? '',
      transitionIds: value.transitions.map(item =>
        requiredString(asRecord(item, `${file.path} transition`), 'transitionId', file.path)),
    };
  }
  return out;
}

function isOntologyEntityPath(filePath: string): boolean {
  return /\/ontology\/(?!index\.defs\.ts$)[^/]+\.defs\.ts$/u.test(filePath);
}

function isRulesPath(filePath: string): boolean {
  return filePath.endsWith('/rules.defs.ts');
}

function isAccessPath(filePath: string): boolean {
  return filePath.endsWith('/access.defs.ts');
}

function isModulePath(filePath: string): boolean {
  return filePath.endsWith('/module.defs.ts');
}

function isJourneyPath(filePath: string): boolean {
  return /\/journeys\/(?!index\.defs\.ts$)[^/]+\.defs\.ts$/u.test(filePath);
}

function isIntegrationPath(filePath: string): boolean {
  return filePath.endsWith('/integration.defs.ts');
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`bodyPackage: ${where} is not an object`);
  return value as Record<string, unknown>;
}

function requiredString(record: Record<string, unknown>, key: string, where: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value === '') throw new Error(`bodyPackage: ${where} ${key} is empty`);
  return value;
}

function asString(value: unknown, where: string): string {
  if (typeof value !== 'string') throw new Error(`bodyPackage: ${where} is not a string`);
  return value;
}
