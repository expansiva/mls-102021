/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.ts" enhancement="_blank"/>

import { parseD2ContractV2 } from '/_102020_/l2/helpers/contractV2/render.js';
import type { ModuleInventory, InventoryGrant, InventoryRoute } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { StagePortFunction, StagePortsEvent } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

/** Read by stage 3 (the file name) and stage 4. */
export type StageUsecaseArtifact = 'l1Usecase' | 'l1RuleUsecase' | 'l1ScopeUsecase';

export interface StageUsecaseSourceFile {
  path: string;
  text: string;
}

/** Rules of the served routes. Read by stage 3 (the gate and the prompt). */
export interface StageUsecaseRules {
  /** Rule ids that stay in this unit (one route in the module). */
  applies: string[];
  /** Names of the `l1RuleUsecase` units this unit calls (two or more routes). */
  calls: string[];
}

/** One outbound event whose `on` is a served route's `writes`. Read by stage 3 (the written def) and stage 5. */
export interface StageUsecaseEvent {
  name: string;
  on: string;
  entity: string;
}

interface StageUsecaseUnitBase {
  /** Operation, rule id or grant id. Read by stage 3 (the file name) and stage 4. */
  name: string;
  /** Read by stage 3 (the gate) and the check that separates the three kinds. */
  artifactType: StageUsecaseArtifact;
  rules: StageUsecaseRules;
  /** Custom grant ids of the served routes (`access.scope` is `custom`). Read by stage 3 (the gate). */
  scopes: string[];
  events: StageUsecaseEvent[];
  /**
   * Errors, ports, entity defs, called usecases, and the L4 rules and access files.
   * Stage 3 adds the reads it finds. Read by stage 3 and the materializer.
   */
  dependencies: string[];
  /** Text the model receives. Read by stage 3 (the prompt). */
  package: string;
}

/** One operation. The same operation on two pages is one unit. */
export interface StageRouteUsecaseUnit extends StageUsecaseUnitBase {
  artifactType: 'l1Usecase';
  /** Route ids of this operation, in inventory order. Read by stage 4. */
  serves: string[];
}

/** One rule that is on two or more routes. Internal: no `serves`. */
export interface StageRuleUsecaseUnit extends StageUsecaseUnitBase {
  artifactType: 'l1RuleUsecase';
}

/** One grant with `scopeMode: 'custom'`. Internal: no `serves`. The only unit that reads the actor. */
export interface StageScopeUsecaseUnit extends StageUsecaseUnitBase {
  artifactType: 'l1ScopeUsecase';
  /** Grant id. Read by stage 3 (the written def). */
  grant: string;
  /** `entityRefs[0]` of the grant. Read by stage 3 (the written def). */
  entity: string;
  /**
   * Actor refs of this custom grant on the routes that reach this scope.
   * An actor listed here receives the filter. Stage 6 (assembly) and the materializer read this.
   */
  appliesTo: string[];
  /**
   * Actor refs of grants on those routes whose `scopeMode` is not `custom`.
   * An actor listed here receives `visible = records`. Stage 6 (assembly) and the materializer read this.
   */
  passThroughFor: string[];
}

export type StageUsecaseUnit = StageRouteUsecaseUnit | StageRuleUsecaseUnit | StageScopeUsecaseUnit;

export interface StageUsecaseBuild {
  /** Scope, then rule (alphabetical), then route (first time the operation appears). Read by stage 3. */
  units: StageUsecaseUnit[];
  /** Divergences. They do not stop the build. Read by stage 3 (the report). */
  notes: string[];
}

export interface EntityFieldMark {
  path: string;
  type: string;
  required: boolean;
  derived: boolean;
  /** Stage 1 `indexed`. `id` and `version` never count as a scope filter field. */
  indexed: boolean;
  /** Stage 1 foreign-key targets. The package and the gate use one hop, both ways. */
  to?: string[];
  writtenBy?: string;
}

export interface ParsedEntity {
  path: string;
  entityId: string;
  fields: EntityFieldMark[];
}

export interface ParsedPort {
  path: string;
  port: string;
  functions: StagePortFunction[];
}

export interface ParsedError {
  code: string;
  category: string;
  defaultTextEn: string;
}

export interface StageFacts {
  errorsPath: string;
  errors: ParsedError[];
  portsPath: string;
  /** Keys of `data.sessionActor` on `Ports.defs.ts`. The stage 2 contract is the fallback. */
  sessionActor: string[];
  ports: ParsedPort[];
  events: StagePortsEvent[];
  entities: ParsedEntity[];
}

/** Fields stage 2 writes on `sessionActor` when a fixture omits the object. */
const SESSION_ACTOR_FIELDS = ['mdmId', 'organization', 'roles'] as const;

/** Facts of a catalog, for the gate. The gate does not read them back from the package text. */
export interface CatalogFacts {
  moduleName: string;
  errorsPath: string;
  errorCodes: readonly string[];
  portsPath: string;
  sessionActor: readonly string[];
  ports: ReadonlyArray<{ path: string; port: string; functions: StagePortFunction[] }>;
  entities: ReadonlyArray<{ path: string; entityId: string; fields: ReadonlyArray<{ path: string; derived: boolean; to?: readonly string[] }> }>;
}

const USECASE_FOLDER = folderFor('usecase').folder;

/** Names, serves, rules, scopes, events and the model package. No model call. */
export function buildStageUsecases(
  inventory: ModuleInventory,
  stageFiles: readonly StageUsecaseSourceFile[],
): StageUsecaseBuild {
  const facts = readFacts(stageFiles);
  const customGrants = inventory.grants
    .filter(grant => grant.scopeMode === 'custom')
    .slice()
    .sort((a, b) => a.grantId.localeCompare(b.grantId, 'en'));
  const customIds = new Set(customGrants.map(grant => grant.grantId));
  const ruleRoutes = routesByRule(inventory.routes);
  const shared = [...ruleRoutes.entries()]
    .filter(([, routes]) => routes.size >= 2)
    .map(([ruleId]) => ruleId)
    .sort((a, b) => a.localeCompare(b, 'en'));
  const sharedSet = new Set(shared);
  const ruleText = new Map(inventory.rules.map(rule => [rule.ruleId, rule.text]));
  const baseDeps = baseDependencies(inventory.moduleName, facts);

  const notes: string[] = [];
  for (const route of inventory.routes) {
    if (route.route.access.scope === 'custom' && route.route.rules.length === 0) {
      notes.push(`route ${route.routeId} has scope custom and rules []`);
    }
  }
  for (const rule of inventory.rules.slice().sort((a, b) => a.ruleId.localeCompare(b.ruleId, 'en'))) {
    if (!ruleRoutes.has(rule.ruleId)) notes.push(`rule ${rule.ruleId} has no route`);
  }
  notes.push(...derivedNotes(inventory.routes, facts.entities, ruleText));

  const units: StageUsecaseUnit[] = [];
  for (const grant of customGrants) {
    units.push(scopeUnit(grant, baseDeps, facts));
  }
  for (const ruleId of shared) {
    units.push(ruleUnit(ruleId, ruleText.get(ruleId) ?? '', baseDeps, facts));
  }
  for (const group of operationGroups(inventory.routes)) {
    units.push(routeUnit(group, sharedSet, customIds, inventory, ruleText, baseDeps, facts));
  }
  return { units, notes };
}

function scopeUnit(grant: InventoryGrant, baseDeps: string[], facts: StageFacts): StageScopeUsecaseUnit {
  const entity = grant.entityRefs[0] ?? '';
  return {
    name: grant.grantId,
    artifactType: 'l1ScopeUsecase',
    grant: grant.grantId,
    entity,
    appliesTo: [],
    passThroughFor: [],
    rules: { applies: [], calls: [] },
    scopes: [],
    events: [],
    dependencies: baseDeps,
    package: renderPackage({
      facts,
      grant,
      errors: facts.errors,
    }),
  };
}

export function ruleUnit(ruleId: string, sentence: string, baseDeps: string[], facts: StageFacts): StageRuleUsecaseUnit {
  return {
    name: ruleId,
    artifactType: 'l1RuleUsecase',
    rules: { applies: [], calls: [] },
    scopes: [],
    events: [],
    dependencies: baseDeps,
    package: renderPackage({
      facts,
      ownRule: { ruleId, sentence },
      errors: facts.errors,
    }),
  };
}

function routeUnit(
  group: { name: string; routes: InventoryRoute[] },
  shared: ReadonlySet<string>,
  customIds: ReadonlySet<string>,
  inventory: ModuleInventory,
  ruleText: ReadonlyMap<string, string>,
  baseDeps: string[],
  facts: StageFacts,
): StageRouteUsecaseUnit {
  const applies = new Set<string>();
  const calls = new Set<string>();
  const scopes = new Set<string>();
  for (const route of group.routes) {
    for (const ruleId of route.route.rules) {
      if (shared.has(ruleId)) calls.add(ruleId);
      else applies.add(ruleId);
    }
    if (route.route.access.scope !== 'custom') continue;
    for (const grantId of route.route.access.grants) {
      if (customIds.has(grantId)) scopes.add(grantId);
    }
  }
  const rules = {
    applies: [...applies].sort((a, b) => a.localeCompare(b, 'en')),
    calls: [...calls].sort((a, b) => a.localeCompare(b, 'en')),
  };
  const scopeIds = [...scopes].sort((a, b) => a.localeCompare(b, 'en'));
  const grants = new Map(inventory.grants.map(grant => [grant.grantId, grant]));
  const called = [
    ...rules.calls.map(name => ({
      name,
      artifactType: 'l1RuleUsecase' as const,
      sentence: ruleText.get(name) ?? '',
    })),
    ...scopeIds.map(name => ({
      name,
      artifactType: 'l1ScopeUsecase' as const,
      sentence: grantSentence(grants.get(name)),
    })),
  ];
  const ons = new Set(group.routes.map(route => route.route.writes).filter((writes): writes is string => !!writes));
  const events = facts.events.filter(event => ons.has(event.on)).map(event => ({
    name: event.name,
    on: event.on,
    entity: event.entity,
  }));
  const dependencies = [...baseDeps];
  for (const item of called) dependencies.push(`${USECASE_FOLDER}/${item.name}.defs.ts`);
  dependencies.sort((a, b) => a.localeCompare(b, 'en'));
  return {
    name: group.name,
    artifactType: 'l1Usecase',
    serves: group.routes.map(route => route.routeId),
    rules,
    scopes: scopeIds,
    events,
    dependencies,
    package: renderPackage({
      facts,
      routes: group.routes,
      applies: rules.applies.map(ruleId => ({ ruleId, sentence: ruleText.get(ruleId) ?? '' })),
      called,
      errors: facts.errors,
    }),
  };
}

function grantSentence(grant: InventoryGrant | undefined): string {
  if (!grant) return '';
  return grant.description || grant.scopeDescription;
}

function operationGroups(routes: readonly InventoryRoute[]): Array<{ name: string; routes: InventoryRoute[] }> {
  const groups = new Map<string, InventoryRoute[]>();
  const order: string[] = [];
  for (const route of routes) {
    const name = operationName(route.routeId);
    const found = groups.get(name);
    if (found) found.push(route);
    else {
      groups.set(name, [route]);
      order.push(name);
    }
  }
  return order.map(name => ({ name, routes: groups.get(name) ?? [] }));
}

function operationName(routeId: string): string {
  const name = routeId.slice(routeId.lastIndexOf('.') + 1);
  if (!/^[A-Za-z][A-Za-z0-9_]*$/u.test(name)) throw new Error(`buildStageUsecases: ${routeId} has no operation name`);
  return name;
}

function routesByRule(routes: readonly InventoryRoute[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const route of routes) {
    for (const ruleId of route.route.rules) {
      const set = map.get(ruleId) ?? new Set<string>();
      set.add(route.routeId);
      map.set(ruleId, set);
    }
  }
  return map;
}

function derivedNotes(
  routes: readonly InventoryRoute[],
  entities: readonly ParsedEntity[],
  ruleText: ReadonlyMap<string, string>,
): string[] {
  const derived = entities.flatMap(entity => entity.fields.filter(field => field.derived).map(field => ({
    entityId: entity.entityId,
    path: field.path,
  })));
  const notes: string[] = [];
  for (const route of routes) {
    for (const field of derived) {
      if (!outputMentions(route.route.output, field.path)) continue;
      const calculated = route.route.rules.some(ruleId => textMentions(ruleText.get(ruleId) ?? '', field.path));
      if (calculated) continue;
      notes.push(`derived ${field.entityId}.${field.path} is in the output of ${route.routeId} and no rule of that route calculates it`);
    }
  }
  return notes;
}

function outputMentions(output: string, fieldPath: string): boolean {
  return textMentions(output, fieldPath);
}

function textMentions(text: string, fieldPath: string): boolean {
  const leaf = fieldPath.slice(fieldPath.lastIndexOf('.') + 1);
  const names = fieldPath === leaf ? [fieldPath] : [fieldPath, leaf];
  return names.some(name => new RegExp(`\\b${escapeRegExp(name)}\\b`, 'u').test(text));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

export function baseDependencies(moduleName: string, facts: StageFacts): string[] {
  const paths = [
    facts.errorsPath,
    facts.portsPath,
    ...facts.ports.map(port => port.path),
    ...facts.entities.map(entity => entity.path),
    `l4/${moduleName}/rules.defs.ts`,
    `l4/${moduleName}/access.defs.ts`,
  ];
  return [...new Set(paths)].sort((a, b) => a.localeCompare(b, 'en'));
}

interface PackageInput {
  facts: StageFacts;
  routes?: readonly InventoryRoute[];
  applies?: ReadonlyArray<{ ruleId: string; sentence: string }>;
  ownRule?: { ruleId: string; sentence: string };
  grant?: InventoryGrant;
  called?: ReadonlyArray<{ name: string; artifactType: StageUsecaseArtifact; sentence: string }>;
  errors: readonly ParsedError[];
}

function renderPackage(input: PackageInput): string {
  const lines: string[] = [];
  for (const route of input.routes ?? []) {
    lines.push(`route ${route.routeId}`);
    lines.push(`kind: ${route.route.kind}`);
    lines.push(`writes: ${route.route.writes ?? ''}`);
    lines.push('input:');
    lines.push(route.route.input);
    lines.push('output:');
    lines.push(route.route.output);
    lines.push(`rules: ${JSON.stringify(route.route.rules)}`);
    lines.push(`access: ${JSON.stringify(route.route.access)}`);
    const jsdoc = route.route.jsdoc;
    if (jsdoc?.purpose) lines.push(`jsdoc.purpose: ${jsdoc.purpose}`);
    if (jsdoc?.input) lines.push(`jsdoc.input: ${jsdoc.input}`);
    if (jsdoc?.processing) lines.push(`jsdoc.processing: ${jsdoc.processing}`);
    if (jsdoc?.output) lines.push(`jsdoc.output: ${jsdoc.output}`);
    lines.push('');
  }
  for (const rule of input.applies ?? []) {
    lines.push(`rule ${rule.ruleId}`);
    lines.push(rule.sentence);
    lines.push('');
  }
  if (input.ownRule) {
    lines.push(`rule ${input.ownRule.ruleId}`);
    lines.push(input.ownRule.sentence);
    lines.push('');
  }
  if (input.grant) {
    lines.push(`grant ${input.grant.grantId}`);
    lines.push(`title: ${input.grant.title}`);
    lines.push(`description: ${input.grant.description}`);
    lines.push(`entityRefs: ${JSON.stringify(input.grant.entityRefs)}`);
    lines.push(`scopeDescription: ${input.grant.scopeDescription}`);
    lines.push('');
  }
  for (const call of input.called ?? []) {
    lines.push(`call ${call.name} ${call.artifactType}`);
    lines.push(call.sentence);
    lines.push('');
  }
  for (const port of input.facts.ports) {
    for (const fn of port.functions) {
      lines.push(`port ${port.port}.${fn.name}`);
      lines.push(`params: ${JSON.stringify(fn.params)}`);
      lines.push(`returns: ${fn.returns}`);
      if (fn.writeFields) lines.push(`writeFields: ${JSON.stringify(fn.writeFields)}`);
      if (fn.nullable) lines.push(`nullable: ${JSON.stringify(fn.nullable)}`);
      lines.push(`sentence: ${fn.sentence}`);
      lines.push('');
    }
  }
  for (const entity of input.facts.entities) {
    for (const field of entity.fields) {
      const mark = field.derived ? 'derived' : `writtenBy=${field.writtenBy ?? ''}`;
      lines.push(`field ${entity.entityId}.${field.path} ${field.type} required=${field.required} ${mark}`);
    }
    if (entity.fields.length > 0) lines.push('');
  }
  for (const error of input.errors) {
    lines.push(`error ${error.code} ${error.category} ${error.defaultTextEn}`);
  }
  return lines.join('\n');
}

function readFacts(files: readonly StageUsecaseSourceFile[]): StageFacts {
  const entities: ParsedEntity[] = [];
  const ports: ParsedPort[] = [];
  let errorsPath = '';
  let errors: ParsedError[] = [];
  let portsPath = '';
  let events: StagePortsEvent[] = [];
  for (const file of files) {
    const path = stripProject(file.path);
    const value = tryParse(file.text);
    if (!value) continue;
    const artifactType = typeof value.artifactType === 'string' ? value.artifactType : '';
    if (artifactType === 'l1DomainEntity') entities.push(readEntity(path, value));
    else if (artifactType === 'l1DomainErrors') {
      errorsPath = path;
      errors = readErrors(value);
    } else if (artifactType === 'l1Port') ports.push(readPort(path, value));
    else if (artifactType === 'l1Ports') {
      portsPath = path;
      events = readEvents(value);
    }
  }
  if (!errorsPath) throw new Error('buildStageUsecases: errors.defs.ts is missing');
  if (!portsPath) throw new Error('buildStageUsecases: Ports.defs.ts is missing');
  entities.sort((a, b) => a.entityId.localeCompare(b.entityId, 'en'));
  ports.sort((a, b) => a.port.localeCompare(b.port, 'en'));
  const portsFile = files.find(file => stripProject(file.path) === portsPath);
  const sessionActor = portsFile ? readSessionActor(tryParse(portsFile.text)) : [...SESSION_ACTOR_FIELDS];
  return { errorsPath, errors, portsPath, sessionActor, ports, events, entities };
}

function readSessionActor(value: Record<string, unknown> | null): string[] {
  if (!value) return [...SESSION_ACTOR_FIELDS];
  const data = value.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [...SESSION_ACTOR_FIELDS];
  const actor = (data as Record<string, unknown>).sessionActor;
  if (!actor || typeof actor !== 'object' || Array.isArray(actor)) return [...SESSION_ACTOR_FIELDS];
  const keys = Object.keys(actor);
  return keys.length ? keys : [...SESSION_ACTOR_FIELDS];
}

function readEntity(path: string, value: Record<string, unknown>): ParsedEntity {
  const entityId = typeof value.artifactId === 'string' ? value.artifactId : '';
  const data = asRecord(value.data, `${path} data`);
  const fields = Array.isArray(data.fields) ? data.fields : [];
  return {
    path,
    entityId,
    fields: fields.map(item => readField(item)).filter((field): field is EntityFieldMark => !!field),
  };
}

function readField(value: unknown): EntityFieldMark | null {
  const field = asRecord(value, 'entity field');
  if (typeof field.path !== 'string' || typeof field.type !== 'string') return null;
  const derived = field.derived === true;
  const writtenBy = typeof field.writtenBy === 'string' ? field.writtenBy : undefined;
  const to = toNames(field.to);
  return { path: field.path, type: field.type, required: field.required === true, derived, indexed: field.indexed === true, ...(to ? { to } : {}), writtenBy };
}

function toNames(value: unknown): string[] | undefined {
  if (typeof value === 'string' && value.length > 0) return [value];
  if (!Array.isArray(value)) return undefined;
  const names = value.filter((item): item is string => typeof item === 'string' && item.length > 0);
  return names.length ? names : undefined;
}

/** Entity of the unit, plus entities one foreign key away, either direction. */
export function linkedEntityIds(
  entities: ReadonlyArray<{ entityId: string; fields: ReadonlyArray<{ to?: readonly string[] }> }>,
  entityId: string,
): string[] {
  if (!entityId) return [];
  const ids = new Set<string>([entityId]);
  for (const field of entities.find(entity => entity.entityId === entityId)?.fields ?? []) {
    for (const name of field.to ?? []) ids.add(name);
  }
  for (const entity of entities) {
    if (entity.fields.some(field => (field.to ?? []).includes(entityId))) ids.add(entity.entityId);
  }
  return [...ids].sort((a, b) => a.localeCompare(b, 'en'));
}

/** Port names of `linkedEntityIds`. A port is `<Entity>Port`. */
export function portsForEntity(
  entities: ReadonlyArray<{ entityId: string; fields: ReadonlyArray<{ to?: readonly string[] }> }>,
  portNames: readonly string[],
  entityId: string,
): string[] {
  const ids = new Set(linkedEntityIds(entities, entityId));
  return portNames.filter(port => {
    const match = /([A-Za-z0-9_]+)Port$/u.exec(port);
    return !!match && ids.has(match[1] ?? '');
  });
}

function readErrors(value: Record<string, unknown>): ParsedError[] {
  const data = asRecord(value.data, 'errors data');
  const errors = Array.isArray(data.errors) ? data.errors : [];
  const out: ParsedError[] = [];
  for (const item of errors) {
    const error = asRecord(item, 'error');
    if (typeof error.code !== 'string' || typeof error.category !== 'string') continue;
    out.push({
      code: error.code,
      category: error.category,
      defaultTextEn: typeof error.defaultTextEn === 'string' ? error.defaultTextEn : '',
    });
  }
  return out;
}

function readPort(path: string, value: Record<string, unknown>): ParsedPort {
  const port = typeof value.artifactId === 'string' ? value.artifactId : '';
  const data = asRecord(value.data, `${path} data`);
  const functions = Array.isArray(data.functions) ? data.functions : [];
  return { path, port, functions: functions.map(item => readFunction(item)).filter((fn): fn is StagePortFunction => !!fn) };
}

function readFunction(value: unknown): StagePortFunction | null {
  const fn = asRecord(value, 'port function');
  if (typeof fn.name !== 'string' || typeof fn.returns !== 'string' || typeof fn.sentence !== 'string') return null;
  const params = Array.isArray(fn.params) ? fn.params as StagePortFunction['params'] : [];
  const out: StagePortFunction = { name: fn.name, capability: typeof fn.capability === 'string' ? fn.capability : '', params, returns: fn.returns, sentence: fn.sentence };
  if (Array.isArray(fn.writeFields)) out.writeFields = fn.writeFields.filter((item): item is string => typeof item === 'string');
  if (Array.isArray(fn.nullable)) out.nullable = fn.nullable.filter((item): item is string => typeof item === 'string');
  return out;
}

function readEvents(value: Record<string, unknown>): StagePortsEvent[] {
  const data = asRecord(value.data, 'ports data');
  const events = Array.isArray(data.events) ? data.events : [];
  const out: StagePortsEvent[] = [];
  for (const item of events) {
    const event = asRecord(item, 'event');
    if (typeof event.name !== 'string' || typeof event.on !== 'string' || typeof event.entity !== 'string') continue;
    out.push({ name: event.name, on: event.on, entity: event.entity });
  }
  return out;
}

function tryParse(text: string): Record<string, unknown> | null {
  if (!/\bexport const [A-Za-z0-9_]+\s*=\s*\{/u.test(text)) return null;
  try {
    const value = parseDefObject(text, 'stage file');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`buildStageUsecases: skipped a stage file: ${message}`);
    return null;
  }
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`buildStageUsecases: ${where} is not an object`);
  return value as Record<string, unknown>;
}

function stripProject(path: string): string {
  return path.replace(/^\/+/, '').replace(/^_\d+_\//, '');
}

/** One business step from a journey def. Read by `buildUsecaseCatalog`. */
export interface CatalogJourneyPhrase {
  journeyId: string;
  title: string;
  description: string;
}

/** One journey usecase. The name is the most frequent `stepId`; a tie takes the alphabetical one. */
export interface CatalogJourneyUsecase {
  name: string;
  kind: string;
  entity: string;
  /** Empty when the step has no `effect` (`locate`, `inspect`). */
  effect: string;
  phrases: CatalogJourneyPhrase[];
}

/** One port function that implements a capability. `writes` when that function has `writeFields`. */
export interface CatalogCapacity {
  name: string;
  entity: string;
  capability: string;
  sentence: string;
  writes: boolean;
}

/** One grant with `scopeMode: 'custom'`. The file lives in `usecases/scopes/`. */
export interface CatalogScope {
  grantId: string;
  entity: string;
  sentence: string;
  path: string;
  /** Grant title. Read by stage 3 (the BFF map package). */
  title: string;
  /** Grant description. Read by stage 3 (the BFF map package). */
  description: string;
  /** Grant `entityRefs`. Read by stage 3 (the BFF map package). */
  entityRefs: string[];
  /** Grant `dataScope.description`. Read by stage 3 (the BFF map package). */
  scopeDescription: string;
}

/** One ontology rule and the entity that lists it. */
export interface CatalogRule {
  ruleId: string;
  sentence: string;
  entity: string;
}

/** One contract route, plus the usecase the code already assigned to a `cmd`. */
export interface CatalogRoute {
  routeId: string;
  kind: string;
  writes: string;
  rules: string[];
  access: { actors: string[]; grants: string[]; scope: string };
  jsdoc?: { purpose?: string; input?: string; processing?: string; output?: string };
  /** Route input type, context for the package. */
  input: string;
  /** Route output type, context for the package. */
  output: string;
  /** Set when `kind` is `cmd` and `writes` matches an `act` of the same entity and effect. */
  preUsecase?: string;
}

/** What the BFF map may choose. Built with no model call. */
export interface UsecaseCatalog {
  journeys: CatalogJourneyUsecase[];
  capacities: CatalogCapacity[];
  scopes: CatalogScope[];
  rules: CatalogRule[];
  routes: CatalogRoute[];
  /** `cmd` routes the code already paired with a journey `act`. */
  preMap: Array<{ routeId: string; usecase: string }>;
}

/** The accepted map from the BFF call (s2). */
export interface BffMap {
  routes: Array<{ routeId: string; usecases: string[] }>;
  rules: Array<{ ruleId: string; usecases: string[] }>;
  scopes: Array<{ grantId: string; calledBy: string[] }>;
}

/** A unit the map or the decision kept. `serves` is the request keys (the decision). Routes stay context for the package. */
export interface MappedUsecaseUnit extends StageUsecaseUnitBase {
  routes: string[];
  /** Request keys this business unit serves. Absent on a unit built from the BFF map. */
  serves?: string[];
  /** `routeId` of each served request. `renderDef` writes `serves[].endpoint` from this. */
  serveRoutes?: Readonly<Record<string, string>>;
  grant?: string;
  entity?: string;
  /**
   * Actor refs of this custom grant on the routes that reach this scope.
   * An actor listed here receives the filter. Stage 6 (assembly) and the materializer read this.
   */
  appliesTo?: string[];
  /**
   * Actor refs of grants on those routes whose `scopeMode` is not `custom`.
   * An actor listed here receives `visible = records`. Stage 6 (assembly) and the materializer read this.
   */
  passThroughFor?: string[];
}

export interface MappedUsecaseBuild {
  /** Scopes, then rules (alphabetical), then business. */
  units: MappedUsecaseUnit[];
  /** One line per custom grant. Stage 3 appends these to `stage3.json` when the map is accepted. */
  notes: string[];
}

/** Port functions that can take a filter criterion. A scope note names only these. */
const SCOPE_FILTER_FUNCTIONS = ['locate_byColumn', 'listByForeignKey', 'locate_byText'] as const;

const SCOPE_FOLDER = `${USECASE_FOLDER}/scopes`;

export interface CatalogGrant {
  grantId: string;
  actorRef: string;
  scopeMode: string;
}

const catalogFacts = new WeakMap<UsecaseCatalog, { facts: StageFacts; moduleName: string; grants: CatalogGrant[] }>();

/** Names the map may use. No model call. */
export function buildUsecaseCatalog(
  inventory: ModuleInventory,
  journeys: readonly StageUsecaseSourceFile[],
  stage1: readonly StageUsecaseSourceFile[],
  stage2: readonly StageUsecaseSourceFile[],
): UsecaseCatalog {
  const facts = readFacts([...stage1, ...stage2]);
  const journeyUsecases = journeyUsecasesFrom(journeys);
  const byAct = new Map(journeyUsecases.filter(item => item.kind === 'act' && item.effect).map(item => [`${item.entity}\0${item.effect}`, item.name]));
  const routes = inventory.routes.map(route => catalogRoute(route, byAct));
  const catalog: UsecaseCatalog = {
    journeys: journeyUsecases,
    capacities: capacitiesFrom(inventory, facts),
    scopes: inventory.grants
      .filter(grant => grant.scopeMode === 'custom')
      .slice()
      .sort((a, b) => a.grantId.localeCompare(b.grantId, 'en'))
      .map(grant => ({
        grantId: grant.grantId,
        entity: grant.entityRefs[0] ?? '',
        sentence: grantSentence(grant),
        path: `${SCOPE_FOLDER}/${grant.grantId}.defs.ts`,
        title: grant.title,
        description: grant.description,
        entityRefs: grant.entityRefs,
        scopeDescription: grant.scopeDescription,
      })),
    // A rule with an empty sentence is an ontology id (rule-*), not a key of rules.defs.ts.
    rules: inventory.rules
      .filter(rule => rule.text !== '')
      .slice()
      .sort((a, b) => a.ruleId.localeCompare(b.ruleId, 'en'))
      .map(rule => ({
        ruleId: rule.ruleId,
        sentence: rule.text,
        entity: ruleOwner(rule.ruleId, inventory),
      })),
    routes,
    preMap: routes.filter(route => route.preUsecase).map(route => ({ routeId: route.routeId, usecase: route.preUsecase ?? '' })),
  };
  catalogFacts.set(catalog, {
    facts,
    moduleName: inventory.moduleName,
    grants: inventory.grants.map(grant => ({ grantId: grant.grantId, actorRef: grant.actorRef, scopeMode: grant.scopeMode })),
  });
  return catalog;
}

/** Units the accepted map uses. A name no route uses is left out. */
export function applyBffMap(catalog: UsecaseCatalog, map: BffMap): MappedUsecaseBuild {
  const stored = catalogFacts.get(catalog);
  if (!stored) throw new Error('applyBffMap: catalog was not built by buildUsecaseCatalog');
  const { facts, moduleName, grants } = stored;
  const grantById = new Map(grants.map(grant => [grant.grantId, grant]));
  const known = new Set([
    ...catalog.journeys.map(item => item.name),
    ...catalog.capacities.map(item => item.name),
  ]);
  const routeById = new Map(catalog.routes.map(route => [route.routeId, route]));
  const usedBy = new Map<string, string[]>();
  for (const row of map.routes) {
    for (const name of row.usecases) {
      if (!known.has(name)) continue;
      const list = usedBy.get(name) ?? [];
      if (!list.includes(row.routeId)) list.push(row.routeId);
      usedBy.set(name, list);
    }
  }
  const businessNames = [...usedBy.keys()];
  const businessSet = new Set(businessNames);

  const scopeCallers = new Map<string, string[]>();
  for (const row of map.scopes) {
    const grantId = bareScopeId(row.grantId);
    const callers = row.calledBy.filter(name => businessSet.has(name));
    if (callers.length > 0 && catalog.scopes.some(scope => scope.grantId === grantId)) scopeCallers.set(grantId, callers);
  }
  const scopeIds = [...scopeCallers.keys()].sort((a, b) => a.localeCompare(b, 'en'));

  const ruleCallers = new Map<string, string[]>();
  for (const row of map.rules) {
    const callers = [...new Set(row.usecases.map(name => mapName(name, businessSet, scopeCallers)).filter((name): name is string => name !== ''))];
    if (callers.length > 0 && catalog.rules.some(rule => rule.ruleId === row.ruleId)) ruleCallers.set(row.ruleId, callers);
  }
  const sharedRules = [...ruleCallers.entries()]
    .filter(([, callers]) => callers.length >= 2)
    .map(([ruleId]) => ruleId)
    .sort((a, b) => a.localeCompare(b, 'en'));

  const appliesOf = new Map<string, string[]>();
  const callsOf = new Map<string, string[]>();
  for (const [ruleId, callers] of ruleCallers) {
    const target = callers.length >= 2 ? callsOf : appliesOf;
    for (const name of callers) {
      const list = target.get(name) ?? [];
      list.push(ruleId);
      target.set(name, list);
    }
  }
  const sortIds = (ids: readonly string[] | undefined) => (ids ?? []).slice().sort((a, b) => a.localeCompare(b, 'en'));

  const baseDeps = baseDependencies(moduleName, facts);
  const scopeById = new Map(catalog.scopes.map(scope => [scope.grantId, scope]));
  const ruleById = new Map(catalog.rules.map(rule => [rule.ruleId, rule]));
  const journeyByName = new Map(catalog.journeys.map(item => [item.name, item]));
  const capacityByName = new Map(catalog.capacities.map(item => [item.name, item]));

  const routesOf = (names: readonly string[]): string[] => {
    const ids: string[] = [];
    for (const name of names) {
      for (const routeId of usedBy.get(name) ?? []) {
        if (!ids.includes(routeId)) ids.push(routeId);
      }
    }
    return ids;
  };

  const units: MappedUsecaseUnit[] = [];
  for (const grantId of scopeIds) {
    const scope = scopeById.get(grantId);
    const key = scopeUnitKey(grantId);
    const routeIds = routesOf(scopeCallers.get(grantId) ?? []);
    const applies = sortIds(appliesOf.get(key));
    const calls = sortIds(callsOf.get(key));
    const entity = scope?.entity ?? '';
    const audience = scopeAudience(grantId, routeIds, routeById, grantById);
    units.push({
      name: key,
      artifactType: 'l1ScopeUsecase',
      grant: grantId,
      entity,
      appliesTo: audience.appliesTo,
      passThroughFor: audience.passThroughFor,
      rules: { applies, calls },
      scopes: [],
      events: [],
      routes: routeIds,
      dependencies: dependencyList(baseDeps, calls, []),
      package: renderMappedPackage({
        facts,
        entity,
        header: [
          `scope ${key}`,
          `grant: ${grantId}`,
          `title: ${scope?.title ?? ''}`,
          `description: ${scope?.description ?? ''}`,
          `entityRefs: ${(scope?.entityRefs ?? []).join(', ')}`,
          `scopeDescription: ${scope?.scopeDescription ?? ''}`,
          `entity: ${entity}`,
          `appliesTo: ${audience.appliesTo.join(', ')}`,
          `passThroughFor: ${audience.passThroughFor.join(', ')}`,
          'An actor in appliesTo receives the filter. An actor in passThroughFor receives visible = records.',
        ],
        routeIds,
        routeById,
        applies: applies.map(ruleId => ({ ruleId, sentence: ruleById.get(ruleId)?.sentence ?? '' })),
        called: calledLines(calls, [], ruleById, scopeById),
      }),
    });
  }
  for (const ruleId of sharedRules) {
    const callers = ruleCallers.get(ruleId) ?? [];
    const routeIds = routesOf(callers.filter(name => businessSet.has(name)));
    const entity = ruleById.get(ruleId)?.entity ?? '';
    units.push({
      name: ruleId,
      artifactType: 'l1RuleUsecase',
      entity,
      rules: { applies: [ruleId], calls: [] },
      scopes: [],
      events: [],
      routes: routeIds,
      dependencies: baseDeps,
      package: renderMappedPackage({
        facts,
        entity,
        header: [`rule ${ruleId}`, `entity: ${entity}`, ruleById.get(ruleId)?.sentence ?? ''],
        routeIds,
        routeById,
        applies: [{ ruleId, sentence: ruleById.get(ruleId)?.sentence ?? '' }],
        called: [],
        moduleRuleUsecases: [],
      }),
    });
  }
  const moduleRuleUsecases = sharedRules.map(ruleId => ({
    name: ruleId,
    sentence: ruleById.get(ruleId)?.sentence ?? '',
  }));
  for (const name of businessNames) {
    const routeIds = usedBy.get(name) ?? [];
    const scopes = sortIds(scopeIds.filter(grantId => (scopeCallers.get(grantId) ?? []).includes(name)).map(grantId => scopeUnitKey(grantId)));
    const applies = sortIds(appliesOf.get(name));
    const calls = sortIds(callsOf.get(name));
    const journey = journeyByName.get(name);
    const capacity = capacityByName.get(name);
    const entity = journey?.entity ?? capacity?.entity ?? '';
    const header = journey
      ? [
        `usecase ${name}`,
        `kind: ${journey.kind}`,
        `entity: ${journey.entity}`,
        `effect: ${journey.effect}`,
        ...journey.phrases.flatMap(phrase => [`journey ${phrase.journeyId}`, `title: ${phrase.title}`, `description: ${phrase.description}`]),
      ]
      : [
        `usecase ${name}`,
        `capability: ${capacity?.capability ?? ''}`,
        `entity: ${capacity?.entity ?? ''}`,
        `sentence: ${capacity?.sentence ?? ''}`,
        `writes: ${capacity?.writes ? 'true' : 'false'}`,
      ];
    units.push({
      name,
      artifactType: 'l1Usecase',
      entity,
      rules: { applies, calls },
      scopes,
      events: eventsForWriter(journey, capacity, facts),
      routes: routeIds,
      dependencies: dependencyList(baseDeps, calls, scopes),
      package: renderMappedPackage({
        facts,
        entity,
        header,
        routeIds,
        routeById,
        applies: applies.map(ruleId => ({ ruleId, sentence: ruleById.get(ruleId)?.sentence ?? '' })),
        called: calledLines(calls, scopes, ruleById, scopeById),
        moduleRuleUsecases,
      }),
    });
  }
  return { units, notes: scopeFilterNotes(catalog, facts) };
}

/** One note per custom grant. No field selector: indexed fields and filter functions, or in-memory. */
function scopeFilterNotes(catalog: UsecaseCatalog, facts: StageFacts): string[] {
  return catalog.scopes.map(scope => {
    const entity = scope.entity;
    const parsed = facts.entities.find(item => item.entityId === entity);
    const indexedFields = (parsed?.fields ?? [])
      .filter(field => field.indexed && field.path !== 'id' && field.path !== 'version')
      .map(field => field.path);
    const port = facts.ports.find(item => item.port === `${entity}Port`);
    const filterFunctions = (port?.functions ?? [])
      .map(fn => fn.name)
      .filter((name): name is typeof SCOPE_FILTER_FUNCTIONS[number] => (SCOPE_FILTER_FUNCTIONS as readonly string[]).includes(name));
    if (indexedFields.length === 0 || filterFunctions.length === 0) {
      return `scope:${scope.grantId}: no indexed field of ${entity} with a filter function on the port; the filter runs in memory over what the caller reads`;
    }
    return `scope:${scope.grantId}: ${entity} has indexed fields [${indexedFields.join(', ')}] and filter functions [${filterFunctions.join(', ')}]; the criterion may go to the read`;
  });
}

/** Unit key of a scope. The file name and the def `name` stay the grant id. */
export function scopeUnitKey(grantId: string): string {
  return `scope:${bareScopeId(grantId)}`;
}

/** A `scope:` token is the scope unit. A bare name is a business use case when one exists, otherwise a scope. */
function mapName(token: string, business: ReadonlySet<string>, scopes: ReadonlyMap<string, string[]>): string {
  if (token.startsWith('scope:')) {
    const grantId = token.slice('scope:'.length);
    return scopes.has(grantId) ? scopeUnitKey(grantId) : '';
  }
  if (business.has(token)) return token;
  if (scopes.has(token)) return scopeUnitKey(token);
  return '';
}

/** `scope:<grantId>` is the map token. The file name stays the grant id. */
export function bareScopeId(token: string): string {
  return token.startsWith('scope:') ? token.slice('scope:'.length) : token;
}

/** Text of the BFF map package. Rules are keys of `rules.defs.ts` (a sentence). Scopes use `scope:<grantId>`. */
export function bffMapCatalogText(catalog: UsecaseCatalog): string {
  const lines = ['# Catalog', '## Business use cases'];
  for (const item of catalog.journeys) {
    lines.push(`- ${item.name} kind ${item.kind} entity ${item.entity}${item.effect ? ` effect ${item.effect}` : ''}`);
  }
  for (const item of catalog.capacities) {
    lines.push(`- ${item.name} capability ${item.entity}.${item.capability} writes ${item.writes}`);
  }
  lines.push('## Scopes');
  for (const item of catalog.scopes) {
    const refs = item.entityRefs.length ? item.entityRefs.join(', ') : '-';
    lines.push(`- scope:${item.grantId} title ${item.title} description ${item.description} entityRefs ${refs} scopeDescription ${item.scopeDescription}`);
  }
  lines.push('## Rules');
  for (const item of catalog.rules) {
    lines.push(`- ${item.ruleId} entity ${item.entity || '-'} sentence ${item.sentence}`);
  }
  lines.push('## Routes');
  for (const item of catalog.routes) {
    const grants = item.access.grants.join(', ') || '-';
    const ruleIds = item.rules.filter(ruleId => catalog.rules.some(rule => rule.ruleId === ruleId));
    lines.push(`- ${item.routeId} kind ${item.kind} writes ${item.writes || '-'} rules ${ruleIds.join(', ') || '-'} scope ${item.access.scope} grants ${grants} pre ${item.preUsecase ?? '-'}`);
  }
  return lines.join('\n');
}

export function ruleOwner(ruleId: string, inventory: ModuleInventory): string {
  const listed = inventory.rules.find(rule => rule.ruleId === ruleId)?.entities ?? [];
  if (listed.length > 0) return [...listed].sort((a, b) => a.localeCompare(b, 'en'))[0] ?? '';
  const owners = inventory.entities.filter(entity => entity.ruleIds.includes(ruleId)).map(entity => entity.entityId);
  return owners.sort((a, b) => a.localeCompare(b, 'en'))[0] ?? '';
}

function catalogRoute(route: InventoryRoute, byAct: ReadonlyMap<string, string>): CatalogRoute {
  const writes = route.route.writes ?? '';
  const out: CatalogRoute = {
    routeId: route.routeId,
    kind: route.route.kind,
    writes,
    rules: route.route.rules,
    access: route.route.access,
    input: route.route.input,
    output: route.route.output,
    jsdoc: route.route.jsdoc
      ? {
        purpose: route.route.jsdoc.purpose,
        input: route.route.jsdoc.input,
        processing: route.route.jsdoc.processing,
        output: route.route.jsdoc.output,
      }
      : undefined,
  };
  if (route.route.kind !== 'cmd' || !writes) return out;
  const dot = writes.indexOf('.');
  if (dot <= 0) return out;
  const usecase = byAct.get(`${writes.slice(0, dot)}\0${writes.slice(dot + 1)}`);
  if (usecase) out.preUsecase = usecase;
  return out;
}

function journeyUsecasesFrom(files: readonly StageUsecaseSourceFile[]): CatalogJourneyUsecase[] {
  interface StepHit { journeyId: string; stepId: string; title: string; description: string }
  const groups = new Map<string, { kind: string; entity: string; effect: string; hits: StepHit[] }>();
  for (const file of files) {
    const value = tryParse(file.text);
    if (!value) continue;
    const journeyId = typeof value.journeyId === 'string' ? value.journeyId : '';
    const business = value.business;
    if (!business || typeof business !== 'object' || Array.isArray(business)) continue;
    const steps = (business as { steps?: unknown }).steps;
    if (!Array.isArray(steps)) continue;
    for (const step of steps) {
      if (!step || typeof step !== 'object' || Array.isArray(step)) continue;
      const row = step as Record<string, unknown>;
      if (typeof row.stepId !== 'string' || typeof row.kind !== 'string' || typeof row.entity !== 'string') continue;
      const effect = typeof row.effect === 'string' ? row.effect : '';
      const key = `${row.kind}\0${row.entity}\0${effect}`;
      const found = groups.get(key) ?? { kind: row.kind, entity: row.entity, effect, hits: [] };
      found.hits.push({
        journeyId,
        stepId: row.stepId,
        title: typeof row.title === 'string' ? row.title : '',
        description: typeof row.description === 'string' ? row.description : '',
      });
      groups.set(key, found);
    }
  }
  const out: CatalogJourneyUsecase[] = [];
  for (const group of groups.values()) {
    const counts = new Map<string, number>();
    for (const hit of group.hits) counts.set(hit.stepId, (counts.get(hit.stepId) ?? 0) + 1);
    let best = 0;
    for (const count of counts.values()) if (count > best) best = count;
    const name = [...counts.entries()]
      .filter(([, count]) => count === best)
      .map(([stepId]) => stepId)
      .sort((a, b) => a.localeCompare(b, 'en'))[0] ?? '';
    out.push({
      name,
      kind: group.kind,
      entity: group.entity,
      effect: group.effect,
      phrases: group.hits.map(hit => ({ journeyId: hit.journeyId, title: hit.title, description: hit.description })),
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.kind.localeCompare(b.kind, 'en') || a.entity.localeCompare(b.entity, 'en'));
  return out;
}

function capacitiesFrom(inventory: ModuleInventory, facts: StageFacts): CatalogCapacity[] {
  const byEntity = new Map(inventory.entities.map(entity => [entity.entityId, entity]));
  const out: CatalogCapacity[] = [];
  const seen = new Set<string>();
  for (const port of facts.ports) {
    const entityId = portEntity(port);
    const entity = byEntity.get(entityId);
    if (!entity) continue;
    for (const fn of port.functions) {
      if (!fn.capability) continue;
      if (!entity.capabilities.some(item => item.name === fn.capability)) continue;
      const key = `${entityId}\0${fn.capability}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: capacityName(entityId, fn.capability),
        entity: entityId,
        capability: fn.capability,
        sentence: fn.sentence,
        writes: Array.isArray(fn.writeFields),
      });
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return out;
}

function portEntity(port: ParsedPort): string {
  const match = /([A-Za-z0-9_]+)Port$/u.exec(port.port);
  return match?.[1] ?? '';
}

function capacityName(entityId: string, capability: string): string {
  const entity = entityId.slice(0, 1).toLowerCase() + entityId.slice(1);
  const suffix = capability.split('.').filter(part => part.length > 0).map(part => part.slice(0, 1).toUpperCase() + part.slice(1)).join('');
  return `${entity}${suffix}`;
}

/** Actor refs for one scope, from the grants of the routes that reach it. */
export function scopeAudience(
  grantId: string,
  routeIds: readonly string[],
  routeById: ReadonlyMap<string, CatalogRoute>,
  grants: ReadonlyMap<string, CatalogGrant>,
): { appliesTo: string[]; passThroughFor: string[] } {
  const appliesTo = new Set<string>();
  const passThroughFor = new Set<string>();
  for (const routeId of routeIds) {
    const route = routeById.get(routeId);
    if (!route) continue;
    for (const id of route.access.grants) {
      const grant = grants.get(id);
      if (!grant?.actorRef) continue;
      if (grant.scopeMode === 'custom') {
        if (id === grantId) appliesTo.add(grant.actorRef);
      } else {
        passThroughFor.add(grant.actorRef);
      }
    }
  }
  const sort = (ids: ReadonlySet<string>) => [...ids].sort((a, b) => a.localeCompare(b, 'en'));
  return { appliesTo: sort(appliesTo), passThroughFor: sort(passThroughFor) };
}

/** Events whose `on` is a served write route's `writes` (`Entity.effect`). A read publishes none. */
export function eventsForRouteWrites(writes: readonly string[], facts: StageFacts): StageUsecaseEvent[] {
  const ons = new Set(writes.filter(item => item.length > 0));
  return facts.events
    .filter(event => ons.has(event.on))
    .map(event => ({ name: event.name, on: event.on, entity: event.entity }));
}

/** `on` is `<entity>.<effect>`. Only the journey act or the write capability of that pair publishes it. */
function eventsForWriter(
  journey: CatalogJourneyUsecase | undefined,
  capacity: CatalogCapacity | undefined,
  facts: StageFacts,
): StageUsecaseEvent[] {
  return facts.events
    .filter(event => writesEvent(journey, capacity, event))
    .map(event => ({ name: event.name, on: event.on, entity: event.entity }));
}

function writesEvent(
  journey: CatalogJourneyUsecase | undefined,
  capacity: CatalogCapacity | undefined,
  event: StagePortsEvent,
): boolean {
  if (journey?.kind === 'act' && journey.effect && event.entity === journey.entity && event.on === `${journey.entity}.${journey.effect}`) {
    return true;
  }
  if (!capacity?.writes || event.entity !== capacity.entity) return false;
  const effect = writeEffect(capacity.capability);
  return effect !== '' && event.on === `${capacity.entity}.${effect}`;
}

function writeEffect(capability: string): string {
  if (capability === 'create' || capability === 'register.createOrAttach') return 'create';
  if (capability === 'update' || capability === 'edit.platformFields') return 'update';
  return '';
}

export function dependencyList(baseDeps: readonly string[], calls: readonly string[], scopes: readonly string[]): string[] {
  const paths = [...baseDeps];
  for (const name of calls) paths.push(usecaseRel(name));
  for (const grantId of scopes) paths.push(usecaseRel(grantId));
  return [...new Set(paths)].sort((a, b) => a.localeCompare(b, 'en'));
}

/** File of a called use case. A scope key keeps the grant id in `scopes/`. */
export function usecaseRel(name: string): string {
  if (name.startsWith('scope:')) return `${SCOPE_FOLDER}/${bareScopeId(name)}.defs.ts`;
  return `${USECASE_FOLDER}/${name}.defs.ts`;
}

function calledLines(
  calls: readonly string[],
  scopes: readonly string[],
  ruleById: ReadonlyMap<string, CatalogRule>,
  scopeById: ReadonlyMap<string, CatalogScope>,
): PackageCall[] {
  return [
    ...calls.map(name => ({ name, artifactType: 'l1RuleUsecase' as const, sentence: ruleById.get(name)?.sentence ?? '' })),
    ...scopes.map(name => ({ name: scopeUnitKey(name), artifactType: 'l1ScopeUsecase' as const, sentence: scopeById.get(bareScopeId(name))?.sentence ?? '' })),
  ];
}

/** One request the business use case serves. Paging stays on the endpoint. */
export interface PackageRequest {
  key: string;
  entity: string;
  slice: string;
  purpose: string;
  params: ReadonlyArray<{ name: string; dest: string; path: string; fields: readonly string[]; how: string }>;
  wants: readonly string[];
  rules: ReadonlyArray<{ ruleId: string; sentence: string }>;
  computed: ReadonlyArray<{ leaf: string; rules: readonly string[]; from: readonly string[]; how: string }>;
  interpretations: ReadonlyArray<{ reading: string; basedOn: readonly string[] }>;
  gaps: ReadonlyArray<{ what: string; basedOn: readonly string[] }>;
  mustCall: readonly string[];
}

interface PackageCall {
  name: string;
  artifactType: StageUsecaseArtifact;
  sentence: string;
  input?: string;
  output?: string;
}

/** Package text. With `requests`, one section per served request replaces the route sections. */
export function renderMappedPackage(input: {
  facts: StageFacts;
  entity: string;
  header: string[];
  routeIds: readonly string[];
  routeById: ReadonlyMap<string, CatalogRoute>;
  applies: ReadonlyArray<{ ruleId: string; sentence: string }>;
  called: ReadonlyArray<PackageCall>;
  moduleRuleUsecases?: ReadonlyArray<{ name: string; sentence: string }>;
  requests?: readonly PackageRequest[];
}): string {
  const lines = [...input.header, `sessionActor: ${input.facts.sessionActor.join(', ')}`, ''];
  if (input.requests) {
    for (const request of input.requests) {
      lines.push(`request ${request.key}`);
      lines.push(`entity: ${request.entity}`);
      lines.push(`slice: ${request.slice}`);
      lines.push(`purpose: ${request.purpose}`);
      for (const param of request.params) {
        if (param.dest === 'paging') continue;
        const path = param.path ? ` path=${param.path}` : '';
        const filter = param.dest === 'filter' ? ` fields=${JSON.stringify(param.fields)} how=${param.how}` : '';
        lines.push(`param ${param.name} dest=${param.dest}${path}${filter}`);
      }
      lines.push(`wants: ${JSON.stringify(request.wants)}`);
      for (const rule of request.rules) {
        lines.push(`rule ${rule.ruleId}`);
        lines.push(rule.sentence);
      }
      for (const computed of request.computed) {
        lines.push(`computed ${computed.leaf} rules=${JSON.stringify(computed.rules)} from=${JSON.stringify(computed.from)}`);
        lines.push(computed.how);
      }
      for (const reading of request.interpretations) {
        lines.push(`interpretation ${reading.reading}`);
        lines.push(`basedOn: ${JSON.stringify(reading.basedOn)}`);
      }
      for (const gap of request.gaps) {
        lines.push(`gap ${gap.what}`);
        lines.push(`basedOn: ${JSON.stringify(gap.basedOn)}`);
      }
      lines.push(`mustCall: ${JSON.stringify(request.mustCall)}`);
      lines.push('');
    }
  }
  for (const routeId of input.requests ? [] : input.routeIds) {
    const route = input.routeById.get(routeId);
    if (!route) continue;
    lines.push(`route ${route.routeId}`);
    lines.push(`kind: ${route.kind}`);
    lines.push(`writes: ${route.writes}`);
    lines.push('input:');
    lines.push(route.input);
    lines.push('output:');
    lines.push(route.output);
    lines.push(`rules: ${JSON.stringify(route.rules)}`);
    lines.push(`access: ${JSON.stringify(route.access)}`);
    if (route.jsdoc?.purpose) lines.push(`jsdoc.purpose: ${route.jsdoc.purpose}`);
    if (route.jsdoc?.input) lines.push(`jsdoc.input: ${route.jsdoc.input}`);
    if (route.jsdoc?.processing) lines.push(`jsdoc.processing: ${route.jsdoc.processing}`);
    if (route.jsdoc?.output) lines.push(`jsdoc.output: ${route.jsdoc.output}`);
    lines.push('');
  }
  for (const rule of input.applies) {
    lines.push(`rule ${rule.ruleId}`);
    lines.push(rule.sentence);
    lines.push('');
  }
  for (const call of input.called) {
    lines.push(`call ${call.name} ${call.artifactType}`);
    lines.push(call.sentence);
    if (call.input) lines.push(`input: ${call.input}`);
    if (call.output) lines.push(`output: ${call.output}`);
    lines.push('');
  }
  for (const rule of input.moduleRuleUsecases ?? []) {
    lines.push(`l1RuleUsecase ${rule.name}`);
    lines.push(`sentence: ${rule.sentence}`);
    lines.push('');
  }
  const allowed = new Set(portsForEntity(input.facts.entities, input.facts.ports.map(port => port.port), input.entity));
  for (const port of input.facts.ports) {
    if (input.entity && !allowed.has(port.port)) continue;
    for (const fn of port.functions) {
      lines.push(`port ${port.port}.${fn.name}`);
      lines.push(`params: ${JSON.stringify(fn.params)}`);
      lines.push(`returns: ${fn.returns}`);
      if (fn.writeFields) lines.push(`writeFields: ${JSON.stringify(fn.writeFields)}`);
      if (fn.nullable) lines.push(`nullable: ${JSON.stringify(fn.nullable)}`);
      lines.push(`sentence: ${fn.sentence}`);
      lines.push('');
    }
  }
  const linked = input.entity ? new Set(linkedEntityIds(input.facts.entities, input.entity)) : null;
  const entities = linked ? input.facts.entities.filter(entity => linked.has(entity.entityId)) : input.facts.entities;
  for (const entity of entities) {
    for (const field of entity.fields) {
      const mark = field.derived ? 'derived' : `writtenBy=${field.writtenBy ?? ''}`;
      lines.push(`field ${entity.entityId}.${field.path} ${field.type} required=${field.required} ${mark}`);
    }
    if (entity.fields.length > 0) lines.push('');
  }
  for (const error of input.facts.errors) {
    lines.push(`error ${error.code} ${error.category} ${error.defaultTextEn}`);
  }
  return lines.join('\n').replace(/\n+$/u, '');
}

/** The fixed contract of an `l1ScopeUsecase`. The model does not choose these fields. */
export function scopeContract(entity: string): {
  input: Array<{ name: 'records'; type: string; required: true }>;
  output: Array<{ name: 'visible'; type: string; required: true }>;
} {
  const type = `${entity}Row[]`;
  return {
    input: [{ name: 'records', type, required: true }],
    output: [{ name: 'visible', type, required: true }],
  };
}

/** Facts stored when `buildUsecaseCatalog` built this catalog. */
export function catalogBuildOf(catalog: UsecaseCatalog): { facts: StageFacts; moduleName: string; grants: CatalogGrant[] } {
  const stored = catalogFacts.get(catalog);
  if (!stored) throw new Error('catalogBuildOf: catalog was not built by buildUsecaseCatalog');
  return stored;
}

/** Structured stage facts for one catalog. Empty when the catalog was not built here. */
export function catalogFactsOf(catalog: UsecaseCatalog): CatalogFacts | undefined {
  const stored = catalogFacts.get(catalog);
  if (!stored) return undefined;
  const { facts, moduleName } = stored;
  return {
    moduleName,
    errorsPath: facts.errorsPath,
    errorCodes: facts.errors.map(error => error.code),
    portsPath: facts.portsPath,
    sessionActor: facts.sessionActor,
    ports: facts.ports,
    entities: facts.entities,
  };
}

/** Dependencies the written def uses. Ports come from `reads` and `writes`, not from the whole module. */
export function dependenciesForAnswer(
  catalog: UsecaseCatalog,
  unit: MappedUsecaseUnit,
  answer: {
    reads: ReadonlyArray<{ port: string }>;
    writes: ReadonlyArray<{ port: string }>;
    calls: ReadonlyArray<{ usecase: string }>;
    checks: ReadonlyArray<{ code: string }>;
    transaction: boolean;
  },
): string[] {
  const stored = catalogFacts.get(catalog);
  if (!stored) throw new Error('dependenciesForAnswer: catalog was not built by buildUsecaseCatalog');
  const { facts, moduleName } = stored;
  const paths: string[] = [];
  const used = new Set([...answer.reads.map(read => read.port), ...answer.writes.map(write => write.port)]);
  for (const port of facts.ports) if (used.has(port.port)) paths.push(port.path);
  const entity = facts.entities.find(item => item.entityId === unit.entity);
  if (entity) paths.push(entity.path);
  for (const call of answer.calls) paths.push(usecaseRel(call.usecase));
  if (answer.transaction) paths.push(facts.portsPath);
  const fixed = new Set(facts.errors.map(error => error.code));
  if (answer.checks.some(check => fixed.has(check.code))) paths.push(facts.errorsPath);
  if (unit.rules.applies.length > 0) paths.push(`l4/${moduleName}/rules.defs.ts`);
  if (unit.artifactType === 'l1ScopeUsecase') paths.push(`l4/${moduleName}/access.defs.ts`);
  return [...new Set(paths)].sort((a, b) => a.localeCompare(b, 'en'));
}

/** Routes the code assigned, and the route ids it could not decide. */
export interface BuiltBffRoutes {
  routes: Array<{ routeId: string; usecases: string[] }>;
  leftover: string[];
}

/** One custom grant and the actor rules that are its data scope. */
export interface ActorRuleLink {
  grantId: string;
  rules: string[];
}

/** Tool the actor-rule call uses. Read by stage 3. */
export const WRITE_ACTOR_RULES = 'writeActorRules';

const actorNameList = { type: 'array', items: { type: 'string' } } as const;

/** Strict tool parameters. Every property is required. An empty list is `[]`. */
export const WRITE_ACTOR_RULES_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['grants'],
  properties: {
    grants: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['grantId', 'rules'],
        properties: {
          grantId: { type: 'string' },
          rules: actorNameList,
        },
      },
    },
  },
} as const;

export interface StageField {
  path: string;
  derived: boolean;
}

export interface StageEntityFields {
  id: string;
  fields: StageField[];
}

export interface TypeField {
  name: string;
  readonly: boolean;
  type: TypeNode;
}

export interface TypeNode {
  kind: 'name' | 'array' | 'object' | 'other';
  name: string;
  fields: TypeField[];
}

export interface ProjectionShape {
  leaves: ReadonlyArray<{ name: string; readonly: boolean; type: string }>;
}

export interface OutputSlot {
  kind: 'list' | 'record' | 'loose';
  entity: string;
  leaves: ReadonlyArray<{ name: string; readonly: boolean }>;
  /** Shared with the route input, and present on the list item. */
  foreignKey: boolean;
}

/** Route → use cases, from the contract types and the catalog. No model call. A route that does not decide is `leftover`. */
export function buildBffMap(
  catalog: UsecaseCatalog,
  contracts: readonly StageUsecaseSourceFile[],
  stage1: readonly StageUsecaseSourceFile[],
): BuiltBffRoutes {
  const entities = stageEntities(stage1);
  const projectionsByFile = projectionIndex(contracts);
  const parsedRoutes = contractRoutes(contracts);
  const routes: BuiltBffRoutes['routes'] = [];
  const leftover: string[] = [];
  for (const route of catalog.routes) {
    const parsed = parsedRoutes.get(route.routeId);
    const projections = parsed ? projectionsByFile.get(parsed.file) ?? new Map() : new Map();
    const usecases = parsed ? usecasesForRoute(catalog, entities, projections, route, parsed) : null;
    if (!usecases) leftover.push(route.routeId);
    else routes.push({ routeId: route.routeId, usecases });
  }
  return { routes, leftover };
}

/** The rules of `rules.defs.ts` and the custom grants. Read by stage 3 (the actor-rule prompt). */
export function actorRulesText(catalog: UsecaseCatalog): string {
  const lines = ['# Actor rules', '## Rules'];
  for (const rule of catalog.rules) {
    lines.push(`- ${rule.ruleId} entity ${rule.entity || '-'} sentence ${rule.sentence}`);
  }
  lines.push('## Custom grants');
  for (const scope of catalog.scopes) {
    const refs = scope.entityRefs.join(', ') || '-';
    lines.push(`- ${scope.grantId} title ${scope.title} description ${scope.description} entityRefs ${refs} scopeDescription ${scope.scopeDescription}`);
  }
  return lines.join('\n');
}

/** Refuses an actor-rule answer the catalog cannot accept. */
export function checkActorRules(catalog: UsecaseCatalog, answer: readonly ActorRuleLink[]): string[] {
  const errors: string[] = [];
  const scopes = new Map(catalog.scopes.map(scope => [scope.grantId, scope]));
  const rules = new Map(catalog.rules.map(rule => [rule.ruleId, rule]));
  const seen = new Map<string, string>();
  for (const row of answer) {
    const scope = scopes.get(row.grantId);
    if (!scope) {
      errors.push(`grant ${row.grantId} is not custom`);
      continue;
    }
    for (const ruleId of row.rules) {
      const prior = seen.get(ruleId);
      if (prior) errors.push(`rule ${ruleId} is on more than one grant`);
      seen.set(ruleId, row.grantId);
      const rule = rules.get(ruleId);
      if (!rule) {
        errors.push(`rule ${ruleId} is not in the catalog`);
        continue;
      }
      if (!rule.entity || !scope.entityRefs.includes(rule.entity)) {
        errors.push(`rule ${ruleId} entity ${rule.entity || '-'} is not in entityRefs of ${row.grantId}`);
      }
      for (const route of catalog.routes) {
        if (!route.rules.includes(ruleId)) continue;
        if (!route.access.grants.includes(row.grantId)) {
          errors.push(`route ${route.routeId} lists ${ruleId} and does not have grant ${row.grantId}`);
        }
      }
    }
  }
  return errors;
}

/**
 * The BFF map stage 3 stores. Actor rules go to the scope. Every other rule is linked by structure.
 * Routes in `built.leftover` are not included.
 */
export function assembleCodeMap(catalog: UsecaseCatalog, built: BuiltBffRoutes, actor: readonly ActorRuleLink[]): BffMap {
  const decided = new Map(built.routes.map(row => [row.routeId, row.usecases]));
  const actorOf = new Map<string, string>();
  for (const row of actor) {
    for (const ruleId of row.rules) if (!actorOf.has(ruleId)) actorOf.set(ruleId, row.grantId);
  }
  const rules: BffMap['rules'] = [];
  for (const rule of catalog.rules) {
    const grantId = actorOf.get(rule.ruleId);
    if (grantId) {
      rules.push({ ruleId: rule.ruleId, usecases: [`scope:${grantId}`] });
      continue;
    }
    const holders = catalog.routes.filter(route => route.rules.includes(rule.ruleId) && decided.has(route.routeId));
    if (!holders.length) continue;
    if (holders.length === 1) {
      const names = (decided.get(holders[0]?.routeId ?? '') ?? []).filter(name => usecaseEntity(catalog, name) === rule.entity);
      const chosen = names.find(name => usecaseWrites(catalog, name)) ?? names[0];
      if (chosen) rules.push({ ruleId: rule.ruleId, usecases: [chosen] });
      continue;
    }
    const callers: string[] = [];
    for (const route of holders) {
      const names = (decided.get(route.routeId) ?? []).filter(name => usecaseEntity(catalog, name) === rule.entity);
      if (names.length) {
        const chosen = names.find(name => usecaseWrites(catalog, name)) ?? names[0];
        if (chosen) callers.push(chosen);
        continue;
      }
      const write = (decided.get(route.routeId) ?? []).find(name => usecaseWrites(catalog, name));
      if (write) callers.push(write);
    }
    const unique = [...new Set(callers)];
    if (unique.length) rules.push({ ruleId: rule.ruleId, usecases: unique });
  }
  const scopes: BffMap['scopes'] = [];
  for (const scope of catalog.scopes) {
    const calledBy: string[] = [];
    for (const route of catalog.routes) {
      if (route.access.scope !== 'custom' || !route.access.grants.includes(scope.grantId)) continue;
      for (const name of decided.get(route.routeId) ?? []) {
        if (!scope.entityRefs.includes(usecaseEntity(catalog, name))) continue;
        if (!calledBy.includes(name)) calledBy.push(name);
      }
    }
    if (calledBy.length) scopes.push({ grantId: scope.grantId, calledBy });
  }
  return { routes: built.routes.map(row => ({ routeId: row.routeId, usecases: [...row.usecases] })), rules, scopes };
}

/** The code map: one write on a `cmd`, no write on a `qry`, every catalog rule reached, a custom route calls a scope. */
export function checkCodeBffMap(catalog: UsecaseCatalog, map: BffMap): string[] {
  const errors: string[] = [];
  const routeById = new Map(catalog.routes.map(route => [route.routeId, route]));
  const scopeByGrant = new Map(map.scopes.map(row => [bareScopeId(row.grantId), row.calledBy]));
  for (const row of map.routes) {
    const route = routeById.get(row.routeId);
    if (!route) continue;
    const writes = row.usecases.filter(name => usecaseWrites(catalog, name));
    if (route.kind === 'cmd' && writes.length !== 1) errors.push(`route ${row.routeId} has ${writes.length} write use cases`);
    if (route.kind !== 'cmd' && writes.length > 0) errors.push(`route ${row.routeId} calls a write use case`);
    const reached = new Set<string>();
    for (const rule of map.rules) {
      const direct = rule.usecases.some(name => row.usecases.includes(name));
      const viaScope = rule.usecases.some(name => {
        if (!name.startsWith('scope:')) return false;
        const calledBy = scopeByGrant.get(name.slice('scope:'.length)) ?? [];
        return calledBy.some(caller => row.usecases.includes(caller));
      });
      if (direct || viaScope) reached.add(rule.ruleId);
    }
    for (const ruleId of route.rules) {
      if (!catalog.rules.some(rule => rule.ruleId === ruleId)) continue;
      if (!reached.has(ruleId)) errors.push(`route ${row.routeId} does not reach rule ${ruleId}`);
    }
    if (route.access.scope === 'custom') {
      const callsScope = map.scopes.some(scope => {
        const grantId = bareScopeId(scope.grantId);
        if (!route.access.grants.includes(grantId)) return false;
        const refs = catalog.scopes.find(item => item.grantId === grantId)?.entityRefs ?? [];
        const called = scope.calledBy.filter(name => row.usecases.includes(name));
        return called.some(name => refs.includes(usecaseEntity(catalog, name)));
      });
      if (!callsScope) errors.push(`route ${row.routeId} has custom scope and calls no scope`);
    }
  }
  return errors;
}

function usecasesForRoute(
  catalog: UsecaseCatalog,
  entities: readonly StageEntityFields[],
  projections: ReadonlyMap<string, ProjectionShape>,
  route: CatalogRoute,
  parsed: { input: string; output: string },
): string[] | null {
  const input = parseTypeExpr(parsed.input);
  const output = parseTypeExpr(parsed.output);
  const inputNames = input.kind === 'object' ? input.fields.map(field => field.name) : [];
  const names: string[] = [];
  const add = (name: string | null): boolean => {
    if (!name) return false;
    if (!names.includes(name)) names.push(name);
    return true;
  };
  let writeEntity = '';
  if (route.kind === 'cmd') {
    const dot = route.writes.indexOf('.');
    if (dot <= 0) return null;
    writeEntity = route.writes.slice(0, dot);
    const effect = route.writes.slice(dot + 1);
    if (!add(writeUsecase(catalog, writeEntity, effect))) return null;
  }
  const slots = outputSlots(output, inputNames, entities, projections, writeEntity);
  if (!slots) return route.kind === 'cmd' && names.length ? names : null;
  if (route.kind === 'cmd') {
    if (slots.some(slot => slot.kind !== 'list' && slot.entity === writeEntity && slotNeedsInspect(slot, entities))) {
      if (!add(journeyOrCapability(catalog, writeEntity, 'inspect', 'read.byId'))) return null;
    }
  }
  for (const slot of slots) {
    if (slot.kind === 'list') {
      const listed = listUsecase(catalog, slot);
      if (listed === 'many' || !add(listed)) return null;
      continue;
    }
    if (slot.entity === writeEntity) continue;
    if (!inputHasId(inputNames, slot.entity)) continue;
    if (!add(journeyOrCapability(catalog, slot.entity, 'inspect', 'read.byId'))) return null;
  }
  return names.length ? names : null;
}

function listUsecase(catalog: UsecaseCatalog, slot: OutputSlot): string | null | 'many' {
  if (slot.foreignKey) {
    const listed = catalog.capacities.find(item => item.entity === slot.entity && item.capability === 'listByForeignKey');
    if (listed) return listed.name;
  }
  const journey = catalog.journeys.find(item => item.kind === 'locate' && item.entity === slot.entity);
  if (journey) return journey.name;
  const located = catalog.capacities.filter(item => item.entity === slot.entity && item.capability.startsWith('locate.'));
  if (located.length > 1) return 'many';
  return located[0]?.name ?? null;
}

function writeUsecase(catalog: UsecaseCatalog, entity: string, effect: string): string | null {
  const act = catalog.journeys.find(item => item.kind === 'act' && item.entity === entity && item.effect === effect);
  if (act) return act.name;
  const mdm = effect === 'create' ? 'register.createOrAttach' : effect === 'update' ? 'edit.platformFields' : '';
  const tdm = effect === 'create' || effect === 'update' ? effect : '';
  const caps = catalog.capacities.filter(item => item.entity === entity);
  const master = caps.find(item => item.capability === mdm);
  const simple = caps.find(item => item.capability === tdm);
  if (master && simple) return null;
  return master?.name ?? simple?.name ?? null;
}

function journeyOrCapability(catalog: UsecaseCatalog, entity: string, kind: 'inspect' | 'locate', capability: string): string | null {
  const journey = catalog.journeys.find(item => item.kind === kind && item.entity === entity);
  if (journey) return journey.name;
  return catalog.capacities.find(item => item.entity === entity && item.capability === capability)?.name ?? null;
}

function usecaseEntity(catalog: UsecaseCatalog, name: string): string {
  return catalog.journeys.find(item => item.name === name)?.entity ?? catalog.capacities.find(item => item.name === name)?.entity ?? '';
}

function usecaseWrites(catalog: UsecaseCatalog, name: string): boolean {
  const journey = catalog.journeys.find(item => item.name === name);
  if (journey) return journey.kind === 'act' && journey.effect !== '';
  return catalog.capacities.find(item => item.name === name)?.writes === true;
}

function inputHasId(inputNames: readonly string[], entity: string): boolean {
  const camel = entity ? entity.slice(0, 1).toLowerCase() + entity.slice(1) : '';
  return inputNames.includes('id') || (!!camel && inputNames.includes(`${camel}Id`));
}

function slotNeedsInspect(slot: OutputSlot, entities: readonly StageEntityFields[]): boolean {
  if (slot.leaves.some(leaf => leaf.readonly)) return true;
  const entity = entities.find(item => item.id === slot.entity);
  if (!entity) return false;
  return slot.leaves.some(leaf => {
    const field = entity.fields.find(item => item.path === leaf.name || item.path.endsWith(`.${leaf.name}`));
    return !field || field.derived;
  });
}

export function outputSlots(
  output: TypeNode,
  inputNames: readonly string[],
  entities: readonly StageEntityFields[],
  projections: ReadonlyMap<string, ProjectionShape>,
  acceptWriteEntity = '',
): OutputSlot[] | null {
  const loose: Array<{ name: string; readonly: boolean }> = [];
  const slots: OutputSlot[] = [];
  const keys = output.kind === 'object' ? output.fields : [];
  const pushNode = (node: TypeNode, readonly: boolean): boolean => {
    if (node.kind === 'array') {
      const shape = node.name ? projections.get(node.name) : undefined;
      const leaves = shape ? expandLeaves(node.name, projections, readonly) : flattenFields(node.fields, readonly);
      const slot = listSlot(node.name, leaves, inputNames, entities);
      if (!slot) return false;
      slots.push(slot);
      return true;
    }
    if (node.kind === 'object') {
      const items = node.fields.find(field => field.name === 'items' && field.type.kind === 'array');
      if (items && items.type.kind === 'array') return pushNode(items.type, false);
      if (node.fields.every(field => field.type.kind !== 'array' && field.type.kind !== 'name')) {
        loose.push(...flattenFields(node.fields, readonly));
        return true;
      }
      for (const field of node.fields) {
        if (field.type.kind === 'other') {
          loose.push({ name: field.name, readonly: field.readonly || readonly });
          continue;
        }
        if (field.type.kind === 'object') {
          loose.push(...flattenFields(field.type.fields, field.readonly || readonly));
          continue;
        }
        if (!pushNode(field.type, field.readonly || readonly)) return false;
      }
      return true;
    }
    if (node.kind === 'name') {
      const leaves = expandLeaves(node.name, projections, readonly);
      const decided = decideEntity(node.name, leaves.map(leaf => leaf.name), entities);
      const named = namedEntity(node.name, entities);
      const entity = 'entity' in decided
        ? decided.entity
        : (acceptWriteEntity && named === acceptWriteEntity ? acceptWriteEntity : '');
      if (!entity) return false;
      slots.push({ kind: 'record', entity, leaves, foreignKey: false });
      return true;
    }
    return false;
  };
  if (output.kind === 'object') {
    for (const field of keys) {
      if (field.type.kind === 'other') {
        loose.push({ name: field.name, readonly: field.readonly });
        continue;
      }
      if (!pushNode(field.type, field.readonly)) return null;
    }
  } else if (!pushNode(output, false)) return null;
  if (loose.length) {
    const idEntity = entityFromInputId(inputNames, entities);
    const decided = decideEntity('', loose.map(leaf => leaf.name), entities);
    const entity = 'entity' in decided ? decided.entity : idEntity;
    if (!entity || (idEntity && 'entity' in decided && decided.entity !== idEntity)) return null;
    if (!idEntity && !('entity' in decided)) return null;
    slots.unshift({ kind: 'loose', entity, leaves: loose, foreignKey: false });
  }
  return slots;
}

function flattenFields(fields: readonly TypeField[], readonly: boolean): Array<{ name: string; readonly: boolean }> {
  const out: Array<{ name: string; readonly: boolean }> = [];
  for (const field of fields) {
    const marked = field.readonly || readonly;
    if (field.type.kind === 'object') out.push(...flattenFields(field.type.fields, marked));
    else if (field.type.kind !== 'array') out.push({ name: field.name, readonly: marked });
  }
  return out;
}

function expandLeaves(
  typeName: string,
  projections: ReadonlyMap<string, ProjectionShape>,
  readonly: boolean,
  seen: Set<string> = new Set(),
): Array<{ name: string; readonly: boolean }> {
  if (!typeName || seen.has(typeName)) return [];
  const shape = projections.get(typeName);
  if (!shape) return [];
  seen.add(typeName);
  const out: Array<{ name: string; readonly: boolean }> = [];
  for (const leaf of shape.leaves) {
    const marked = leaf.readonly || readonly;
    if (projections.has(leaf.type)) out.push(...expandLeaves(leaf.type, projections, marked, seen));
    else out.push({ name: leaf.name, readonly: marked });
  }
  return out;
}

export function listSlot(
  typeName: string,
  leaves: ReadonlyArray<{ name: string; readonly: boolean }>,
  inputNames: readonly string[],
  entities: readonly StageEntityFields[],
): OutputSlot | null {
  const decided = decideEntity(typeName, leaves.map(leaf => leaf.name), entities);
  if (!('entity' in decided)) return null;
  const foreignKey = inputNames.some(name => name.endsWith('Id') && name !== 'id' && leaves.some(leaf => leaf.name === name));
  return { kind: 'list', entity: decided.entity, leaves, foreignKey };
}

function entityFromInputId(inputNames: readonly string[], entities: readonly StageEntityFields[]): string {
  const hits: string[] = [];
  for (const name of inputNames) {
    if (!name.endsWith('Id') || name === 'id') continue;
    const stem = name.slice(0, -2);
    for (const entity of entities) {
      const camel = entity.id.slice(0, 1).toLowerCase() + entity.id.slice(1);
      if (camel === stem) hits.push(entity.id);
    }
  }
  return hits.length === 1 ? hits[0] ?? '' : '';
}

function namedEntity(typeName: string, entities: readonly StageEntityFields[]): string {
  const named = typeName ? entities.filter(entity => typeName.includes(entity.id)).map(entity => entity.id) : [];
  return named.length === 1 ? named[0] ?? '' : '';
}

export function decideEntity(typeName: string, leaves: readonly string[], entities: readonly StageEntityFields[]): { entity: string } | { fail: 'conflict' | 'none' } {
  const byName = namedEntity(typeName, entities);
  const owners = new Set<string>();
  for (const leaf of leaves) {
    const hits = entities.filter(entity => entity.fields.some(field => field.path === leaf || field.path.endsWith(`.${leaf}`)));
    if (hits.length !== 1) continue;
    owners.add(hits[0]?.id ?? '');
  }
  if (owners.size > 1) return { fail: 'conflict' };
  const byLeaves = owners.size === 1 ? [...owners][0] ?? '' : '';
  if (byName && byLeaves && byName !== byLeaves) return { fail: 'conflict' };
  if (byName || byLeaves) return { entity: byName || byLeaves };
  return { fail: 'none' };
}

function stageEntities(files: readonly StageUsecaseSourceFile[]): StageEntityFields[] {
  const out: StageEntityFields[] = [];
  for (const file of files) {
    const value = tryParse(file.text);
    if (!value || value.artifactType !== 'l1DomainEntity') continue;
    const entityId = typeof value.artifactId === 'string' ? value.artifactId : '';
    if (!entityId) continue;
    const data = value.data;
    const fields = data && typeof data === 'object' && !Array.isArray(data) && Array.isArray((data as { fields?: unknown }).fields)
      ? (data as { fields: unknown[] }).fields
      : [];
    const parsed: StageField[] = [];
    for (const item of fields) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const field = item as { path?: unknown; derived?: unknown };
      if (typeof field.path !== 'string') continue;
      parsed.push({ path: field.path, derived: field.derived === true });
    }
    out.push({ id: entityId, fields: parsed });
  }
  return out;
}

function projectionIndex(files: readonly StageUsecaseSourceFile[]): Map<string, Map<string, ProjectionShape>> {
  const byFile = new Map<string, Map<string, ProjectionShape>>();
  for (const file of files) {
    const index = new Map<string, ProjectionShape>();
    byFile.set(file.path, index);
    let parsed;
    try {
      parsed = parseD2ContractV2(file.text);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`buildBffMap: skipped a contract file: ${message}`);
      continue;
    }
    for (const projection of parsed.projections) {
      index.set(projection.name, {
        leaves: (projection.fields ?? []).map(field => ({
          name: field.name.split('.').at(-1) ?? field.name,
          readonly: field.readonly,
          type: field.type,
        })),
      });
    }
  }
  return byFile;
}

function contractRoutes(files: readonly StageUsecaseSourceFile[]): Map<string, { input: string; output: string; file: string }> {
  const out = new Map<string, { input: string; output: string; file: string }>();
  for (const file of files) {
    let parsed;
    try {
      parsed = parseD2ContractV2(file.text);
    } catch {
      continue;
    }
    for (const route of parsed.routes) {
      if (!out.has(route.route)) out.set(route.route, { input: route.input, output: route.output, file: file.path });
    }
  }
  return out;
}

export function parseTypeExpr(source: string): TypeNode {
  const cursor = { s: source, i: 0 };
  return readTypeNode(cursor);
}

function readTypeNode(cursor: { s: string; i: number }): TypeNode {
  skipType(cursor);
  if (cursor.s[cursor.i] === '{') return withArray(cursor, { kind: 'object', name: '', fields: readTypeFields(cursor) });
  if (cursor.s[cursor.i] === "'" || cursor.s[cursor.i] === '"') {
    readStringLiteral(cursor);
    readUnionTail(cursor);
    return withArray(cursor, { kind: 'other', name: '', fields: [] });
  }
  const ident = readTypeIdent(cursor);
  if (!ident) return withArray(cursor, { kind: 'other', name: '', fields: [] });
  skipType(cursor);
  if (cursor.s[cursor.i] === '|') {
    readUnionTail(cursor);
    return { kind: 'other', name: ident, fields: [] };
  }
  const node: TypeNode = ident[0] && ident[0] === ident[0].toLowerCase()
    ? { kind: 'other', name: ident, fields: [] }
    : { kind: 'name', name: ident, fields: [] };
  return withArray(cursor, node);
}

/** A quoted literal. The closing quote is consumed when it is present. */
function readStringLiteral(cursor: { s: string; i: number }): void {
  const quote = cursor.s[cursor.i];
  if (quote !== "'" && quote !== '"') return;
  cursor.i += 1;
  while (cursor.i < cursor.s.length && cursor.s[cursor.i] !== quote) {
    if (cursor.s[cursor.i] === '\\') cursor.i += 1;
    cursor.i += 1;
  }
  if (cursor.s[cursor.i] === quote) cursor.i += 1;
}

/** The rest of a union (`| 'b' | number`), after the first member was read. */
function readUnionTail(cursor: { s: string; i: number }): void {
  while (cursor.i < cursor.s.length) {
    const before = cursor.i;
    skipType(cursor);
    if (cursor.s[cursor.i] !== '|') return;
    cursor.i += 1;
    skipType(cursor);
    if (cursor.s[cursor.i] === "'" || cursor.s[cursor.i] === '"') {
      readStringLiteral(cursor);
      continue;
    }
    if (!readTypeIdent(cursor)) {
      if (cursor.i === before) cursor.i += 1;
      return;
    }
  }
}

function withArray(cursor: { s: string; i: number }, node: TypeNode): TypeNode {
  skipType(cursor);
  if (!cursor.s.startsWith('[]', cursor.i)) return node;
  cursor.i += 2;
  return { kind: 'array', name: node.kind === 'name' ? node.name : '', fields: node.kind === 'object' ? node.fields : [] };
}

export function readTypeFields(cursor: { s: string; i: number }): TypeField[] {
  cursor.i += 1;
  const fields: TypeField[] = [];
  while (cursor.i < cursor.s.length) {
    const before = cursor.i;
    skipType(cursor);
    if (cursor.s[cursor.i] === '}') {
      cursor.i += 1;
      break;
    }
    let readonly = false;
    if (cursor.s.startsWith('readonly ', cursor.i)) {
      readonly = true;
      cursor.i += 'readonly '.length;
    }
    const name = readTypeIdent(cursor);
    skipType(cursor);
    if (cursor.s[cursor.i] === '?') cursor.i += 1;
    skipType(cursor);
    if (cursor.s[cursor.i] === ':') cursor.i += 1;
    const type = readTypeNode(cursor);
    skipType(cursor);
    if (cursor.s[cursor.i] === ';') cursor.i += 1;
    if (name) fields.push({ name, readonly, type });
    // A character the reader does not know (a union bar, a quote, `<`, `,`) would loop forever: step over it.
    if (cursor.i === before) cursor.i += 1;
  }
  return fields;
}

function readTypeIdent(cursor: { s: string; i: number }): string {
  skipType(cursor);
  const start = cursor.i;
  while (cursor.i < cursor.s.length && /[A-Za-z0-9_]/u.test(cursor.s[cursor.i] ?? '')) cursor.i += 1;
  return cursor.s.slice(start, cursor.i);
}

function skipType(cursor: { s: string; i: number }): void {
  while (cursor.s[cursor.i] === ' ' || cursor.s[cursor.i] === '\n' || cursor.s[cursor.i] === '\r' || cursor.s[cursor.i] === '\t') cursor.i += 1;
}
