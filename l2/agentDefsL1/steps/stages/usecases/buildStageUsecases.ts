/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.ts" enhancement="_blank"/>

import type { ModuleInventory, InventoryGrant, InventoryRoute } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { StagePortFunction, StagePortsEvent } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import {
  linkedEntityIds,
  portsForEntity,
  ruleOwner,
  type CatalogGrant,
  type CatalogRoute,
  type StageUsecaseSourceFile,
} from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';

export {
  decideEntity,
  linkedEntityIds,
  listSlot,
  outputSlots,
  parseTypeExpr,
  portsForEntity,
  readTypeFields,
  ruleOwner,
  scopeAudience,
  scopeContract,
} from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
export type {
  CatalogGrant,
  CatalogRoute,
  OutputSlot,
  ProjectionShape,
  StageEntityFields,
  StageField,
  StageUsecaseSourceFile,
  TypeField,
  TypeNode,
} from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';

/** Read by stage 3 (the file name) and stage 4. */
export type StageUsecaseArtifact = 'l1Usecase' | 'l1RuleUsecase' | 'l1ScopeUsecase';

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

function grantSentence(grant: InventoryGrant | undefined): string {
  if (!grant) return '';
  return grant.description || grant.scopeDescription;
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

/** A unit the decision kept. `serves` is the request keys. Routes stay context for the package. */
export interface MappedUsecaseUnit extends StageUsecaseUnitBase {
  routes: string[];
  /** Request keys this business unit serves. */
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

/** Scopes, rules and routes. Built with no model call. */
export interface UsecaseCatalog {
  scopes: CatalogScope[];
  rules: CatalogRule[];
  routes: CatalogRoute[];
}

const SCOPE_FOLDER = `${USECASE_FOLDER}/scopes`;

const catalogFacts = new WeakMap<UsecaseCatalog, { facts: StageFacts; moduleName: string; grants: CatalogGrant[] }>();

/** Scopes, rules and routes. No model call. */
export function buildUsecaseCatalog(
  inventory: ModuleInventory,
  stage1: readonly StageUsecaseSourceFile[],
  stage2: readonly StageUsecaseSourceFile[],
): UsecaseCatalog {
  const facts = readFacts([...stage1, ...stage2]);
  const routes = inventory.routes.map(route => catalogRoute(route));
  const catalog: UsecaseCatalog = {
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
  };
  catalogFacts.set(catalog, {
    facts,
    moduleName: inventory.moduleName,
    grants: inventory.grants.map(grant => ({ grantId: grant.grantId, actorRef: grant.actorRef, scopeMode: grant.scopeMode })),
  });
  return catalog;
}

/** Unit key of a scope. The file name and the def `name` stay the grant id. */
export function scopeUnitKey(grantId: string): string {
  return `scope:${bareScopeId(grantId)}`;
}

/** `scope:<grantId>` is the map token. The file name stays the grant id. */
export function bareScopeId(token: string): string {
  return token.startsWith('scope:') ? token.slice('scope:'.length) : token;
}

function catalogRoute(route: InventoryRoute): CatalogRoute {
  return {
    routeId: route.routeId,
    kind: route.route.kind,
    writes: route.route.writes ?? '',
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
}

/** Events whose `on` is a served write route's `writes` (`Entity.effect`). A read publishes none. */
export function eventsForRouteWrites(writes: readonly string[], facts: StageFacts): StageUsecaseEvent[] {
  const ons = new Set(writes.filter(item => item.length > 0));
  return facts.events
    .filter(event => ons.has(event.on))
    .map(event => ({ name: event.name, on: event.on, entity: event.entity }));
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
  for (const routeId of input.routeIds) {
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

