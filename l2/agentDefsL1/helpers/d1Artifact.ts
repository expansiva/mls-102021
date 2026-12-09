/// <mls fileReference="_102021_/l2/agentDefsL1/helpers/d1Artifact.ts" enhancement="_blank"/>

import {
  dataAllowList,
  arrivalTransitionsIssues,
  callsIssues,
  derivedReadIssues,
  fieldOriginUseIssues,
  definitionIssues as envelopeIssues,
  M1_ARTIFACT_TYPES,
  M1_DEFINITION_SCHEMA,
  type M1ArtifactType,
  type M1Status,
} from '/_102021_/l2/helpers/l1Defs/definition.js';
import { readFixturePlan, type M1FixturePlan } from '/_102021_/l2/helpers/l1Defs/fixture.js';
import { MODULE_EVENT_PUBLISH } from '/_102021_/l2/helpers/l1Defs/moduleEvent.js';
import { readOutputTree, readRequestDoc } from '/_102021_/l2/helpers/l1Defs/requestTree.js';

export const D1_DEFINITION_SCHEMA = M1_DEFINITION_SCHEMA;
export type { M1Status, M1Status as D1DefinitionStatus };

/**
 * Measured on RequestContext.data.pgQueue. RequestContext itself has no publishEvent or emitEvent.
 * Postgres publish inserts into the MDM outbox. It is not a module bus.
 * The constant is evidence of the real API. It is not an approved integrationOutbound binding.
 */
export const D1_MEASURED_PUBLISH = {
  symbol: 'IQueueRuntime.publish',
  path: 'mls-102034/l1/server/layer_1_external/data/runtime.ts',
  owner: 'RequestContext.data.pgQueue',
  payload: '{ topic: string; payload: unknown }',
  delivery: 'Postgres insert into mdm_outbox. Memory keeps an array. No module consumer is registered.',
  transaction: 'Postgres publish uses the transaction executor. Memory runInTransaction does not roll back.',
} as const;

/** The platform module-event publisher (E2). The def names it when the L4 leaves an outbound event unbound. */
export const D1_MODULE_EVENT_PUBLISH = { symbol: MODULE_EVENT_PUBLISH.symbol, path: MODULE_EVENT_PUBLISH.path } as const;

/** Names that are not methods of RequestContext. Writing them would invent an API. */
export function fictionalMechanism(value: string): boolean {
  return value.split(/[^A-Za-z0-9_]+/).some(token => token === 'publishEvent' || token === 'emitEvent');
}
export const D1_CATALOG_SCHEMA = '2026-09-21-d1-catalog-v1' as const;

/** Closed set. Same list as the v2 contract. Auxiliary names are not dispatched by agentChangeBackend. */
export const D1_ARTIFACT_TYPES = M1_ARTIFACT_TYPES;

export type D1ArtifactType = M1ArtifactType;

/** Types readL1Inventory already filters on. */
export const D1_INVENTORY_TYPES = ['usecase', 'repositoryPort', 'table', 'httpController'] as const;

/** Design forecast parts. Not a count of files this agent writes. */
export const D1_CORE_TYPES = [
  'domainEntity',
  'repositoryPort',
  'table',
  'repositoryAdapter',
  'usecase',
  'httpController',
  'requestService',
] as const;

export const D1_AUXILIARY_TYPES = [
  'valueObject',
  'accessScope',
  'authorityMap',
  'repositoryRegistration',
  'persistenceSeeds',
  'integrationOutbound',
] as const;

export const D1_FORECAST_CORE = {
  count: 26,
  parts: {
    domainEntity: 5,
    repositoryPort: 1,
    table: 1,
    repositoryAdapter: 1,
    usecase: 13,
    httpController: 5,
  },
  note: 'Design forecast: 5 models, 1 port, 1 table, 1 adapter, 13 usecases and 5 controllers. It is not a count of files this agent generated.',
} as const;

export const D1_STORAGE_TARGETS = ['moduleDatabase', 'mdm', 'external', 'derived'] as const;
export type D1StorageTarget = typeof D1_STORAGE_TARGETS[number];

const TOKEN = /^[A-Za-z][A-Za-z0-9_]*$/;
const CONSTRAINT = /^[A-Za-z][A-Za-z0-9:+._-]*$/;

export interface D1Field {
  name: string;
  type: string;
  derived?: boolean;
  ref?: string;
  /** Named type of the MDM ontology (`mdm.types`) when `type` is `object`. */
  of?: string;
}

export interface D1LifecycleState {
  state: string;
  reachedBy: 'actor' | 'command' | 'time';
}

export interface D1Transition {
  transitionId: string;
  from: string[];
  to: string;
  by: string[];
  ruleRefs: string[];
}

export interface D1DomainEntityData {
  entityId: string;
  storageTarget: D1StorageTarget;
  fields: D1Field[];
  lifecycle: { states: D1LifecycleState[]; transitions: D1Transition[] };
  invariants: string[];
  imports: string[];
}

export interface D1ValueObjectData {
  valueObjectId: string;
  fields: D1Field[];
  referencedBy: string[];
}

export interface D1PortMethod {
  name: string;
  params: string[];
  returns: string;
}

export interface D1RepositoryPortData {
  entityId: string;
  interfaceName: string;
  methods: D1PortMethod[];
}

export interface D1TableData {
  tableId: string;
  entityId: string;
  physicalName: string;
  primaryKey: string[];
  uniqueKeys: string[][];
  indexes: Array<{ name: string; columns: string[]; unique: boolean }>;
  /** d1_294: written time series. The emitter turns this into a hypertable on `occurredAt`. */
  timeSeries?: boolean;
  /** Days the runtime keeps a written time series. Absent when the L4 did not set it. */
  retentionDays?: number;
  /** Field the L4 names as the series time. Absent when the series keeps the generated time column. */
  timeField?: string;
}

export interface D1RepositoryAdapterData {
  entityId: string;
  portId: string;
  tableId: string;
  columns: Array<{ field: string; column: string }>;
}

export interface D1ProjectionField {
  name: string;
  type?: string;
  fieldRef?: string;
}

export interface D1UsecaseData {
  usecaseId: string;
  entityId: string;
  operation: string;
  rulesApplied: string[];
  effects: Array<{ eventId: string; path: string; symbol: string }>;
  transitionRef?: string;
  /** d1_259 s1c: the process transitions an arrival applies (an `update` a `serve` calls on an entity with a lifecycle). */
  arrivalTransitions?: Array<{ transitionId: string; from: string[]; to: string; ruleRefs: string[] }>;
  /** d1_272: the field of the message that names the state the arrival moves the record to. */
  stateFrom?: string;
  /** d1_269: where the required fields of its outside call that no field names come from. */
  calls?: Array<{ call: string; input: Array<{ field: string; from: { kind: 'input'; field: string } | { kind: 'entity'; entity: string; field: string; idFrom: string } }> }>;
  mdm?: {
    namespace: string;
    role: string;
    atomic: boolean;
    calls: Array<Record<string, unknown>>;
  };
}

export interface D1HttpHandlerV1 {
  route: string;
  kind: 'query' | 'command';
  usecaseId: string;
  grantIds: string[];
}

/** Adapter. Types are `<contractInterface>['<route>']['input'|'output']`. */
export interface D1HttpHandlerAdapter {
  route: string;
  kind: 'query' | 'command';
  grantIds: string[];
  serviceFunction: string;
  contractPath: string;
  contractInterface: string;
}

export interface D1HttpControllerData {
  pageId: string;
  handlers: Array<D1HttpHandlerV1 | D1HttpHandlerAdapter>;
}

export interface D1AccessJoin {
  relationshipId: string;
  from: string;
  to: string;
  field: string;
}

/** Path of one entity of the grant. The anchor keeps empty steps. A missing field is this entity's pending only. */
export interface D1EntityScopePath {
  entityId: string;
  steps: D1AccessJoin[];
  pending: string;
}

export interface D1Grant {
  grantId: string;
  actorRef: string;
  anchorEntity?: string;
  entityRefs: string[];
  disclosure: 'fieldsOnly' | 'fullRecord' | 'aggregateOnly';
  allowedFields?: string[];
  /** Declared mode. own and organization stay distinct. Never a permissive fallback. */
  scopeMode: string;
  /** Subject comes from the verified session, never from a form field. */
  session: 'verified';
  path: D1EntityScopePath[];
  pending: string;
}

export interface D1AccessScopeData {
  scopeId: string;
  grants: D1Grant[];
}

/** A serialized def plus the files it declares. Reconstruction does not read drafts. */
export interface D1PolicyUnit {
  defPath: string;
  artifactType: string;
  data: unknown;
  dependencies: readonly string[];
}

export interface D1ReconstructedPolicy {
  route: string;
  grantId: string;
  actorRef: string;
  entityRefs: string[];
  disclosure: string;
  allowedFields: string[];
  anchorEntity: string;
  scopeMode: string;
  session: 'verified';
  path: D1EntityScopePath[];
  pending: string;
  scopePath: string;
}

export interface D1AccessPolicyIssue {
  code: 'POLICY_UNBOUND';
  path: string;
  ownerRef: string;
  message: string;
}

export interface D1AuthorityMapData {
  mapId: string;
  entries: Array<{ grantId: string; actorRef: string }>;
}

export interface D1RegistrationData {
  registrationId: string;
  adapters: Array<{ portId: string; adapterArtifactId: string }>;
}

export interface D1SeedRefData {
  field: string;
  relationshipId: string;
  entityId: string;
}

export interface D1SeedDependencyData {
  entityId: string;
  kind: 'mdm' | 'module';
  seeded: false;
}

export interface D1SeedDatasetData {
  datasetId: string;
  tableId: string;
  owners: string[];
}

/** A plan for the later materializer. `phase` is `plan`. This artifact has no rows. */
export interface D1SeedsData {
  seedId: string;
  phase?: 'plan';
  scenarios: Array<{
    scenarioId: string;
    tableId: string;
    source?: string;
    constraints: string[];
    refs?: D1SeedRefData[];
    states?: string[];
    requires?: string[];
  }>;
  dependencies?: D1SeedDependencyData[];
  datasets?: D1SeedDatasetData[];
  /** Temporary certification data (m1_28), apart from the product seeds. No rows. */
  fixture?: M1FixturePlan;
}

export interface D1IntegrationData {
  integrationId: string;
  events: Array<{ eventId: string; on: string; entityId: string; mechanism: string }>;
}

export interface D1WorkflowProcessData {
  processId: string;
  trigger: { kind: 'manual' | 'event' | 'scheduled'; actorRef?: string; event?: string; schedule?: string };
  occurrence?: { entityId: string };
  functions: string[];
  /** d1_275: the arrivals (`<connectionId>.<operationId>` a module serves) that a function of the process receives. */
  receives?: Array<{ function: string; arrival: string }>;
  operations: Array<{ operation: string; steps: string[] }>;
}

export interface D1Definition<T = Record<string, unknown>> {
  schemaVersion: typeof D1_DEFINITION_SCHEMA;
  artifactType: D1ArtifactType;
  artifactId: string;
  moduleName: string;
  status: M1Status;
  dependencies: string[];
  data: T;
}

/** A new def is pending. The caller passes blocked when a concrete external gap is already known. */
export function pendingDefinition<T extends Record<string, unknown>>(
  artifactType: D1ArtifactType,
  artifactId: string,
  moduleName: string,
  data: T,
  dependencies: readonly string[] = [],
  status: M1Status = 'pending',
): D1Definition<T> {
  return {
    schemaVersion: D1_DEFINITION_SCHEMA,
    artifactType,
    artifactId,
    moduleName,
    status,
    dependencies: [...dependencies],
    data,
  };
}

export function isArtifactType(value: string): value is D1ArtifactType {
  return (D1_ARTIFACT_TYPES as readonly string[]).includes(value);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function unknownKeys(value: Record<string, unknown>, allowed: readonly string[], path: string, issues: string[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) issues.push(`Unknown field ${path}.${key}.`);
  }
}

function stringList(value: unknown, path: string, issues: string[]): string[] {
  if (!Array.isArray(value)) {
    issues.push(`Missing field ${path}.`);
    return [];
  }
  const out: string[] = [];
  value.forEach((item, index) => {
    if (typeof item !== 'string' || !item.trim()) issues.push(`Missing field ${path}.${index}.`);
    else out.push(item);
  });
  return out;
}

function needString(value: Record<string, unknown>, key: string, path: string, issues: string[]): string {
  const found = value[key];
  if (typeof found !== 'string' || !found.trim()) {
    issues.push(`Missing field ${path}.${key}.`);
    return '';
  }
  return found;
}

function needBoolean(value: Record<string, unknown>, key: string, path: string, issues: string[]): void {
  if (typeof value[key] !== 'boolean') issues.push(`Missing field ${path}.${key}.`);
}

const SERVES_MARK = /^[a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9]*$/;

/** A present `serves` mark must be `<connectionId>.<operationId>`. Absent is allowed. */
function servesMark(value: unknown, path: string, issues: string[]): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'string' || !SERVES_MARK.test(value)) {
    issues.push(`Invalid field ${path}.serves.`);
    return false;
  }
  return true;
}

function oneOf(value: string, allowed: readonly string[], path: string, issues: string[]): void {
  if (value && !allowed.includes(value)) issues.push(`${path} is invalid.`);
}

/** Copies the shared $defs onto one artifact payload so a tool wrapper can hoist them. */
export function typeDataSchema(definitionSchema: Record<string, unknown>, typeName: string): Record<string, unknown> {
  const defs = isRecord(definitionSchema.$defs) ? definitionSchema.$defs : null;
  const body = defs && isRecord(defs[typeName]) ? defs[typeName] : null;
  if (!body || !defs) throw new Error(`Unknown artifact schema ${typeName}.`);
  return { ...body, $defs: defs };
}

export function definitionIssues(value: unknown): string[] {
  const envelope = envelopeIssues(value);
  if (!isRecord(value) || !isRecord(value.data)) return envelope;
  const artifactType = typeof value.artifactType === 'string' ? value.artifactType : '';
  if (!isArtifactType(artifactType)) return envelope;
  const artifactId = typeof value.artifactId === 'string' ? value.artifactId : '';
  const deep = dataIssues(artifactType, value.data, artifactId);
  if (artifactType === 'domainEntity') deep.push(...definitionImportIssues(value));
  const seen = new Set(envelope);
  return [...envelope, ...deep.filter(item => !seen.has(item))];
}

function dataIssues(artifactType: D1ArtifactType, data: Record<string, unknown>, artifactId: string): string[] {
  switch (artifactType) {
    case 'domainEntity': return domainEntityIssues(data);
    case 'valueObject': return valueObjectIssues(data);
    case 'repositoryPort': return repositoryPortIssues(data);
    case 'table': return [...tableIssues(data), ...tableIdentityIssues(data, artifactId)];
    case 'repositoryAdapter': return adapterBindingIssues(data);
    case 'usecase': return usecaseIssues(data);
    case 'httpController': return httpControllerIssues(data);
    case 'requestService': return requestServiceIssues(data);
    case 'accessScope': return accessScopeIssues(data);
    case 'authorityMap': return authorityMapIssues(data);
    case 'repositoryRegistration': return registrationIssues(data);
    case 'persistenceSeeds': return seedScenarioIssues(data);
    case 'integrationOutbound': return integrationShapeIssues(data);
    case 'workflowProcess': return workflowProcessIssues(data);
    case 'externalConnection': return externalConnectionIssues(data);
    default: return [`definition.artifactType is unknown.`];
  }
}

function fieldIssues(value: unknown, path: string, issues: string[]): void {
  if (!isRecord(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  unknownKeys(value, ['name', 'type', 'derived', 'ref', 'of'], path, issues);
  needString(value, 'name', path, issues);
  const type = needString(value, 'type', path, issues);
  if (value.derived !== undefined && typeof value.derived !== 'boolean') issues.push(`Missing field ${path}.derived.`);
  if (type === 'record') {
    if (typeof value.ref !== 'string' || !value.ref.trim()) issues.push(`Missing field ${path}.ref.`);
  } else if (value.ref !== undefined) {
    issues.push(`${path}.ref is only valid when type is record.`);
  }
}

export function recordFieldIssues(data: unknown): string[] {
  const issues: string[] = [];
  if (!isRecord(data) || !Array.isArray(data.fields)) return issues;
  data.fields.forEach((field, index) => {
    if (!isRecord(field)) return;
    if (field.type === 'record' && (typeof field.ref !== 'string' || !field.ref.trim())) {
      issues.push(`Missing field data.fields.${index}.ref.`);
    }
    if (field.type !== 'record' && field.ref !== undefined) {
      issues.push(`data.fields.${index}.ref is only valid when type is record.`);
    }
  });
  return issues;
}

export function storageTargetIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.storageTarget.'];
  const issues: string[] = [];
  const target = typeof data.storageTarget === 'string' ? data.storageTarget : '';
  oneOf(target, D1_STORAGE_TARGETS, 'data.storageTarget', issues);
  if (!target) issues.push('Missing field data.storageTarget.');
  return issues;
}

export function lifecycleIssues(data: unknown): string[] {
  const issues: string[] = [];
  if (!isRecord(data) || !isRecord(data.lifecycle)) return ['Missing field data.lifecycle.'];
  const lifecycle = data.lifecycle;
  unknownKeys(lifecycle, ['states', 'transitions'], 'data.lifecycle', issues);
  const reachedByTime = new Set<string>();
  if (!Array.isArray(lifecycle.states)) issues.push('Missing field data.lifecycle.states.');
  else lifecycle.states.forEach((state, index) => {
    const path = `data.lifecycle.states.${index}`;
    if (!isRecord(state)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(state, ['state', 'reachedBy'], path, issues);
    const name = needString(state, 'state', path, issues);
    const reachedBy = needString(state, 'reachedBy', path, issues);
    oneOf(reachedBy, ['actor', 'command', 'time'], `${path}.reachedBy`, issues);
    if (reachedBy === 'time' && name) reachedByTime.add(name);
  });
  if (!Array.isArray(lifecycle.transitions)) issues.push('Missing field data.lifecycle.transitions.');
  else lifecycle.transitions.forEach((transition, index) => {
    const path = `data.lifecycle.transitions.${index}`;
    if (!isRecord(transition)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(transition, ['transitionId', 'from', 'to', 'by', 'ruleRefs'], path, issues);
    needString(transition, 'transitionId', path, issues);
    stringList(transition.from, `${path}.from`, issues);
    const to = needString(transition, 'to', path, issues);
    stringList(transition.by, `${path}.by`, issues);
    stringList(transition.ruleRefs, `${path}.ruleRefs`, issues);
    if (to && reachedByTime.has(to)) issues.push(`${path}.to is reached by time and is not a persisted write.`);
  });
  return issues;
}

export function domainImportIssues(moduleName: string, imports: readonly string[], source = ''): string[] {
  const issues: string[] = [];
  const prefix = `l1/${moduleName}/layer_3_domain/`;
  for (const spec of imports) {
    if (domainSpecIsExternal(prefix, spec)) issues.push(`Domain import is outside the domain: ${spec}.`);
  }
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('import ')) continue;
    const match = /from\s+['"]([^'"]+)['"]/.exec(trimmed);
    const spec = match?.[1] || trimmed;
    if (domainSpecIsExternal(prefix, spec)) issues.push(`Domain source imports ${spec}.`);
  }
  return issues;
}

function domainSpecIsExternal(prefix: string, spec: string): boolean {
  if (spec.includes('..')) return true;
  if (spec.startsWith(prefix) || spec.startsWith('./')) return false;
  return true;
}

export function domainEntityIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('domainEntity'), 'data', issues);
  needString(data, 'entityId', 'data', issues);
  issues.push(...storageTargetIssues(data));
  if (!Array.isArray(data.fields)) issues.push('Missing field data.fields.');
  else data.fields.forEach((field, index) => fieldIssues(field, `data.fields.${index}`, issues));
  issues.push(...lifecycleIssues(data));
  stringList(data.invariants, 'data.invariants', issues);
  stringList(data.imports, 'data.imports', issues);
  return issues;
}

export function valueObjectIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('valueObject'), 'data', issues);
  needString(data, 'valueObjectId', 'data', issues);
  if (!Array.isArray(data.fields)) issues.push('Missing field data.fields.');
  else data.fields.forEach((field, index) => fieldIssues(field, `data.fields.${index}`, issues));
  const refs = stringList(data.referencedBy, 'data.referencedBy', issues);
  if (Array.isArray(data.referencedBy) && refs.length === 0) {
    issues.push('data.referencedBy is empty. A value object that nothing references is not emitted.');
  }
  return issues;
}

export function repositoryPortIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('repositoryPort'), 'data', issues);
  needString(data, 'entityId', 'data', issues);
  needString(data, 'interfaceName', 'data', issues);
  if (!Array.isArray(data.methods) || data.methods.length === 0) issues.push('Missing field data.methods.');
  else data.methods.forEach((method, index) => {
    const path = `data.methods.${index}`;
    if (!isRecord(method)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(method, ['name', 'params', 'returns'], path, issues);
    needString(method, 'name', path, issues);
    stringList(method.params, `${path}.params`, issues);
    needString(method, 'returns', path, issues);
  });
  return issues;
}

export function tableIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('table'), 'data', issues);
  needString(data, 'tableId', 'data', issues);
  needString(data, 'entityId', 'data', issues);
  needString(data, 'physicalName', 'data', issues);
  const primaryKey = stringList(data.primaryKey, 'data.primaryKey', issues);
  if (Array.isArray(data.primaryKey) && primaryKey.length === 0) issues.push('Missing field data.primaryKey.');
  if (!Array.isArray(data.uniqueKeys)) issues.push('Missing field data.uniqueKeys.');
  else data.uniqueKeys.forEach((key, index) => {
    const columns = stringList(key, `data.uniqueKeys.${index}`, issues);
    if (Array.isArray(key) && columns.length === 0) issues.push(`Missing field data.uniqueKeys.${index}.`);
  });
  if (!Array.isArray(data.indexes)) issues.push('Missing field data.indexes.');
  else data.indexes.forEach((index, indexNo) => {
    const path = `data.indexes.${indexNo}`;
    if (!isRecord(index)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(index, ['name', 'columns', 'unique'], path, issues);
    needString(index, 'name', path, issues);
    stringList(index.columns, `${path}.columns`, issues);
    needBoolean(index, 'unique', path, issues);
  });
  return issues;
}

/**
 * artifactId is the logical table id. The inventory reads the entity from data.entityId.
 */
export function tableIdentityIssues(data: unknown, artifactId: string): string[] {
  if (!isRecord(data)) return [];
  const tableId = typeof data.tableId === 'string' ? data.tableId : '';
  if (tableId && artifactId && tableId !== artifactId) {
    return ['artifactId must equal data.tableId.'];
  }
  return [];
}

export function adapterBindingIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('repositoryAdapter'), 'data', issues);
  needString(data, 'entityId', 'data', issues);
  needString(data, 'portId', 'data', issues);
  needString(data, 'tableId', 'data', issues);
  if (!Array.isArray(data.columns)) issues.push('Missing field data.columns.');
  else data.columns.forEach((column, index) => {
    const path = `data.columns.${index}`;
    if (!isRecord(column)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(column, ['field', 'column'], path, issues);
    needString(column, 'field', path, issues);
    needString(column, 'column', path, issues);
  });
  return issues;
}

function payloadOf(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  return isRecord(value.data) ? value.data : value;
}

export function adapterLinkIssues(adapter: unknown, port: unknown, table: unknown): string[] {
  const issues: string[] = [];
  const adapterData = payloadOf(adapter);
  const portData = payloadOf(port);
  const tableData = payloadOf(table);
  if (!adapterData || !portData || !tableData || !isRecord(port)) return ['Adapter link is missing an artifact.'];
  const portId = typeof port.artifactId === 'string' ? port.artifactId : portData.interfaceName;
  if (adapterData.portId !== portId) issues.push('Adapter portId does not equal the port artifactId.');
  if (adapterData.tableId !== tableData.tableId) issues.push('Adapter tableId does not equal the table logical id.');
  if (adapterData.entityId !== portData.entityId) issues.push('Adapter entityId does not equal the port entityId.');
  if (adapterData.entityId !== tableData.entityId) issues.push('Adapter entityId does not equal the table entityId.');
  return issues;
}

function projectionFields(value: unknown, path: string, issues: string[]): void {
  if (!Array.isArray(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  value.forEach((field, index) => {
    const fieldPath = `${path}.${index}`;
    if (!isRecord(field)) {
      issues.push(`Missing field ${fieldPath}.`);
      return;
    }
    unknownKeys(field, ['name', 'type', 'fieldRef'], fieldPath, issues);
    needString(field, 'name', fieldPath, issues);
    if (field.type !== undefined && (typeof field.type !== 'string' || !field.type.trim())) issues.push(`Missing field ${fieldPath}.type.`);
    if (field.fieldRef !== undefined && (typeof field.fieldRef !== 'string' || !field.fieldRef.trim())) {
      issues.push(`Missing field ${fieldPath}.fieldRef.`);
    }
  });
}

export function projectionIssues(data: unknown): string[] {
  const issues: string[] = [];
  if (!isRecord(data) || !Array.isArray(data.functions)) return issues;
  data.functions.forEach((fn, index) => {
    if (!isRecord(fn)) return;
    projectionFields(fn.input, `data.functions.${index}.input`, issues);
    projectionFields(fn.output, `data.functions.${index}.output`, issues);
  });
  return issues;
}

/**
 * The removed v1 shape of a usecase: `routeProjections` and `functions[].contractRefs`.
 * A v2 usecase carries neither; the page request names it in `uses`. Present, even empty, is refused.
 */
export function usecaseV1Issues(data: unknown): string[] {
  if (!isRecord(data)) return [];
  const issues: string[] = [];
  const removed = (path: string) => `${path} is the removed v1 shape (DEF_V1_UNSUPPORTED); regenerate the usecase as v2.`;
  if (data.routeProjections !== undefined) issues.push(removed('data.routeProjections'));
  if (Array.isArray(data.functions)) {
    data.functions.forEach((fn, index) => {
      if (isRecord(fn) && fn.contractRefs !== undefined) issues.push(removed(`data.functions.${index}.contractRefs`));
    });
  }
  return issues;
}

export function usecaseIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('usecase'), 'data', issues);
  needString(data, 'usecaseId', 'data', issues);
  needString(data, 'entityId', 'data', issues);
  const operation = needString(data, 'operation', 'data', issues);
  stringList(data.rulesApplied, 'data.rulesApplied', issues);
  if (!Array.isArray(data.effects)) issues.push('Missing field data.effects.');
  else data.effects.forEach((effect, index) => {
    const path = `data.effects.${index}`;
    if (!isRecord(effect)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(effect, ['eventId', 'path', 'symbol'], path, issues);
    needString(effect, 'eventId', path, issues);
    needString(effect, 'path', path, issues);
    needString(effect, 'symbol', path, issues);
  });
  if (operation === 'transition') {
    if (typeof data.transitionRef !== 'string' || !data.transitionRef.trim()) issues.push('Missing field data.transitionRef.');
  } else if (data.transitionRef !== undefined) {
    issues.push('data.transitionRef is only valid on a transition.');
  }
  if (data.mdm !== undefined) mdmBindingIssues(data.mdm, issues);
  if (data.derivedRead !== undefined) derivedReadIssues(data.derivedRead, issues);
  arrivalTransitionsIssues(data, issues);
  callsIssues(data, issues);
  fieldOriginUseIssues(data, issues);
  issues.push(...projectionIssues(data));
  issues.push(...usecaseV1Issues(data));
  return issues;
}

/** The unique-key line. It is not a business rule, so `ruleId` stays empty. */
export function isStorageConstraintRow(row: {
  ruleId: string;
  origin: string;
  consumer: string;
  enforcement: string;
  gap: string;
}): boolean {
  return row.ruleId === ''
    && row.enforcement === 'local'
    && row.gap === ''
    && row.consumer.startsWith('operation:')
    && (row.origin.endsWith('#uniqueKeys') || row.origin.endsWith('#capabilities.uniqueKey'));
}

function clauseList(value: unknown, path: string, issues: string[]): void {
  if (!Array.isArray(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  value.forEach((clause, index) => {
    const clausePath = `${path}.${index}`;
    if (!isRecord(clause)) {
      issues.push(`Missing field ${clausePath}.`);
      return;
    }
    unknownKeys(clause, ['kind', 'path', 'call', 'present', 'count', 'equals'], clausePath, issues);
    const kind = needString(clause, 'kind', clausePath, issues);
    oneOf(kind, ['contract', 'prior'], `${clausePath}.kind`, issues);
    needString(clause, 'path', clausePath, issues);
    if (clause.call !== undefined) needString(clause, 'call', clausePath, issues);
    needBoolean(clause, 'present', clausePath, issues);
    if (clause.count !== undefined) oneOf(needString(clause, 'count', clausePath, issues), ['many'], `${clausePath}.count`, issues);
    if (clause.equals !== undefined) needString(clause, 'equals', clausePath, issues);
  });
}

function refusalList(value: unknown, path: string, issues: string[]): void {
  if (!Array.isArray(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  value.forEach((item, index) => {
    const itemPath = `${path}.${index}`;
    if (!isRecord(item)) {
      issues.push(`Missing field ${itemPath}.`);
      return;
    }
    unknownKeys(item, ['code', 'status', 'message', 'when'], itemPath, issues);
    oneOf(needString(item, 'code', itemPath, issues), ['CONTACT_OWNED_BY_MANY_PERSONS'], `${itemPath}.code`, issues);
    if (item.status !== 409) issues.push(`${itemPath}.status must be 409.`);
    needString(item, 'message', itemPath, issues);
    clauseList(item.when, `${itemPath}.when`, issues);
  });
}

function originIssues(value: unknown, path: string, issues: string[]): void {
  if (!isRecord(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  unknownKeys(value, ['kind', 'path', 'calls', 'sources', 'evidence'], path, issues);
  const kind = needString(value, 'kind', path, issues);
  oneOf(kind, ['contract', 'context', 'literal', 'prior'], `${path}.kind`, issues);
  if (value.path !== undefined) needString(value, 'path', path, issues);
  if (value.calls !== undefined) stringList(value.calls, `${path}.calls`, issues);
  if (value.sources !== undefined) {
    if (!Array.isArray(value.sources)) issues.push(`Missing field ${path}.sources.`);
    else value.sources.forEach((source, index) => {
      const sourcePath = `${path}.sources.${index}`;
      if (!isRecord(source)) {
        issues.push(`Missing field ${sourcePath}.`);
        return;
      }
      unknownKeys(source, ['call', 'path'], sourcePath, issues);
      needString(source, 'call', sourcePath, issues);
      needString(source, 'path', sourcePath, issues);
    });
  }
  if (value.evidence !== undefined) needString(value, 'evidence', path, issues);
}

function mdmBindingIssues(value: unknown, issues: string[]): void {
  if (!isRecord(value)) {
    issues.push('Missing field data.mdm.');
    return;
  }
  unknownKeys(value, ['namespace', 'role', 'atomic', 'calls'], 'data.mdm', issues);
  needString(value, 'namespace', 'data.mdm', issues);
  needString(value, 'role', 'data.mdm', issues);
  needBoolean(value, 'atomic', 'data.mdm', issues);
  if (!Array.isArray(value.calls)) {
    issues.push('Missing field data.mdm.calls.');
    return;
  }
  value.calls.forEach((call, index) => {
    const path = `data.mdm.calls.${index}`;
    if (!isRecord(call)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(call, ['id', 'method', 'target', 'shape', 'capabilities', 'alternative', 'when', 'arguments', 'result', 'refusals'], path, issues);
    needString(call, 'id', path, issues);
    needString(call, 'method', path, issues);
    needString(call, 'target', path, issues);
    needString(call, 'shape', path, issues);
    stringList(call.capabilities, `${path}.capabilities`, issues);
    needBoolean(call, 'alternative', path, issues);
    stringList(call.result, `${path}.result`, issues);
    clauseList(call.when, `${path}.when`, issues);
    if (call.refusals !== undefined) refusalList(call.refusals, `${path}.refusals`, issues);
    if (!Array.isArray(call.arguments)) {
      issues.push(`Missing field ${path}.arguments.`);
      return;
    }
    call.arguments.forEach((arg, argIndex) => {
      const argPath = `${path}.arguments.${argIndex}`;
      if (!isRecord(arg)) {
        issues.push(`Missing field ${argPath}.`);
        return;
      }
      unknownKeys(arg, ['name', 'role', 'capability', 'path', 'value', 'origin'], argPath, issues);
      needString(arg, 'name', argPath, issues);
      const role = needString(arg, 'role', argPath, issues);
      oneOf(role, ['selector', 'parameter', 'patch'], `${argPath}.role`, issues);
      if (arg.capability !== undefined) needString(arg, 'capability', argPath, issues);
      if (arg.path !== undefined) needString(arg, 'path', argPath, issues);
      if (arg.value !== undefined) needString(arg, 'value', argPath, issues);
      originIssues(arg.origin, `${argPath}.origin`, issues);
    });
  });
}

const TRIGGER_KINDS = ['manual', 'event', 'scheduled'] as const;
const QUALIFIED = /^[A-Za-z][A-Za-z0-9_]*\.[A-Za-z][A-Za-z0-9_]*$/;
const PROCESS_STEP = /^(?:journey:[A-Za-z][A-Za-z0-9_]*\/[A-Za-z][A-Za-z0-9_]*|task:[A-Za-z][A-Za-z0-9_]*)$/;

function tokenAt(value: string, path: string, issues: string[]): void {
  if (value && !TOKEN.test(value)) issues.push(`${path} must be a token.`);
}

/** One field for the trigger kind, and neither of the other two. */
function triggerIssues(value: unknown, issues: string[]): void {
  const path = 'data.trigger';
  if (!isRecord(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  const kind = needString(value, 'kind', path, issues);
  oneOf(kind, TRIGGER_KINDS, `${path}.kind`, issues);
  const field = kind === 'manual' ? 'actorRef' : kind === 'event' ? 'event' : kind === 'scheduled' ? 'schedule' : '';
  const allowed = field ? ['kind', field] : ['kind'];
  unknownKeys(value, allowed, path, issues);
  if (!field) return;
  const found = needString(value, field, path, issues);
  if (field === 'actorRef') tokenAt(found, `${path}.actorRef`, issues);
  if (field === 'event' && found && !QUALIFIED.test(found)) issues.push(`${path}.event is invalid.`);
}

export function externalConnectionIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('externalConnection'), 'data', issues);
  tokenAt(needString(data, 'systemId', 'data', issues), 'data.systemId', issues);
  needString(data, 'title', 'data', issues);
  needString(data, 'description', 'data', issues);
  if (!Array.isArray(data.settings)) issues.push('Missing field data.settings.');
  else {
    const seen = new Set<string>();
    data.settings.forEach((row, index) => {
      const path = `data.settings.${index}`;
      if (!isRecord(row)) { issues.push(`Missing field ${path}.`); return; }
      unknownKeys(row, ['id', 'title', 'description', 'secret', 'generated'], path, issues);
      const id = needString(row, 'id', path, issues);
      tokenAt(id, `${path}.id`, issues);
      if (id && seen.has(id)) issues.push(`Duplicate ${path}.id ${id}.`);
      seen.add(id);
      needString(row, 'title', path, issues);
      needString(row, 'description', path, issues);
      needBoolean(row, 'secret', path, issues);
      // d1_355: optional, and only `true` (the declaration of the platform refuses `generated: false`).
      if (row.generated !== undefined && row.generated !== true) issues.push(`${path}.generated must be true when present.`);
    });
  }
  if (!Array.isArray(data.operations) || data.operations.length === 0) issues.push('Missing field data.operations.');
  else {
    const seen = new Set<string>();
    data.operations.forEach((row, index) => {
      const path = `data.operations.${index}`;
      if (!isRecord(row)) { issues.push(`Missing field ${path}.`); return; }
      unknownKeys(row, ['operationId', 'direction', 'description'], path, issues);
      const id = needString(row, 'operationId', path, issues);
      tokenAt(id, `${path}.operationId`, issues);
      if (id && seen.has(id)) issues.push(`Duplicate ${path}.operationId ${id}.`);
      seen.add(id);
      if (row.direction !== 'call' && row.direction !== 'serve') issues.push(`${path}.direction must be call or serve.`);
      needString(row, 'description', path, issues);
    });
  }
  return issues;
}

export function workflowProcessIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('workflowProcess'), 'data', issues);
  tokenAt(needString(data, 'processId', 'data', issues), 'data.processId', issues);
  triggerIssues(data.trigger, issues);
  if (data.occurrence !== undefined) {
    if (!isRecord(data.occurrence)) issues.push('Missing field data.occurrence.');
    else {
      unknownKeys(data.occurrence, ['entityId'], 'data.occurrence', issues);
      tokenAt(needString(data.occurrence, 'entityId', 'data.occurrence', issues), 'data.occurrence.entityId', issues);
    }
  }
  const functions = stringList(data.functions, 'data.functions', issues);
  const seenFunctions = new Set<string>();
  functions.forEach((name, index) => {
    if (!TOKEN.test(name)) issues.push(`data.functions.${index} must be a token.`);
    if (seenFunctions.has(name)) issues.push(`Duplicate data.functions ${name}.`);
    seenFunctions.add(name);
  });
  if (data.receives !== undefined) {
    if (!Array.isArray(data.receives) || data.receives.length === 0) issues.push('data.receives must be a non-empty list.');
    else {
      const seenArrivals = new Set<string>();
      data.receives.forEach((row, index) => {
        const path = `data.receives.${index}`;
        if (!isRecord(row)) {
          issues.push(`Missing field ${path}.`);
          return;
        }
        unknownKeys(row, ['function', 'arrival'], path, issues);
        const name = needString(row, 'function', path, issues);
        if (name && !functions.includes(name)) issues.push(`${path}.function ${name} is not in data.functions.`);
        const arrival = needString(row, 'arrival', path, issues);
        if (arrival && !SERVES_MARK.test(arrival)) issues.push(`${path}.arrival must be <connectionId>.<operationId>.`);
        if (arrival && seenArrivals.has(arrival)) issues.push(`Duplicate ${path}.arrival ${arrival}.`);
        if (arrival) seenArrivals.add(arrival);
      });
    }
  }
  // d1_418 s2: the function that opens the process when its trigger event fires: `<Entity>.<transition>` and a function of this process.
  if (data.opens !== undefined) {
    if (!isRecord(data.opens)) issues.push('Missing field data.opens.');
    else {
      unknownKeys(data.opens, ['event', 'function', 'input', 'generated'], 'data.opens', issues);
      if (data.opens.generated !== undefined && data.opens.generated !== true) issues.push('data.opens.generated must be true when present.');
      const event = needString(data.opens, 'event', 'data.opens', issues);
      if (event && !/^[A-Za-z][A-Za-z0-9]*\.[A-Za-z][A-Za-z0-9]*$/u.test(event)) issues.push('data.opens.event must be <Entity>.<transition>.');
      const fn = needString(data.opens, 'function', 'data.opens', issues);
      // d1_431: a generated opener is named by code and is not a function of the L4 (`data.functions` stays what the L4 says).
      if (fn && data.opens.generated !== true && !functions.includes(fn)) issues.push(`data.opens.function ${fn} is not in data.functions.`);
      if (fn && data.opens.generated === true && functions.includes(fn)) issues.push(`data.opens.function ${fn} is generated and must not be in data.functions.`);
      if (data.opens.input !== undefined) {
        if (!isRecord(data.opens.input)) issues.push('Missing field data.opens.input.');
        else {
          unknownKeys(data.opens.input, ['id', 'from'], 'data.opens.input', issues);
          for (const key of ['id', 'from']) {
            const value = needString(data.opens.input, key, 'data.opens.input', issues);
            if (value && !/^[A-Za-z][A-Za-z0-9]*\.[A-Za-z][A-Za-z0-9]*$/u.test(value)) issues.push(`data.opens.input.${key} must be <Entity>.<field>.`);
          }
        }
      }
    }
  }
  if (!Array.isArray(data.operations)) issues.push('Missing field data.operations.');
  else {
    const seenOperations = new Set<string>();
    data.operations.forEach((row, index) => {
      const path = `data.operations.${index}`;
      if (!isRecord(row)) {
        issues.push(`Missing field ${path}.`);
        return;
      }
      unknownKeys(row, ['operation', 'steps'], path, issues);
      const operation = needString(row, 'operation', path, issues);
      if (operation && !QUALIFIED.test(operation)) issues.push(`${path}.operation is invalid.`);
      if (operation && seenOperations.has(operation)) issues.push(`Duplicate ${path}.operation ${operation}.`);
      if (operation) seenOperations.add(operation);
      const steps = stringList(row.steps, `${path}.steps`, issues);
      if (Array.isArray(row.steps) && steps.length === 0) issues.push(`Missing field ${path}.steps.`);
      steps.forEach((step, stepIndex) => {
        if (!PROCESS_STEP.test(step)) issues.push(`${path}.steps.${stepIndex} is invalid.`);
      });
    });
  }
  return issues;
}

export function requestServiceIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('requestService'), 'data', issues);
  needString(data, 'pageId', 'data', issues);
  if (!Array.isArray(data.requests) || data.requests.length === 0) {
    issues.push('Missing field data.requests.');
    return issues;
  }
  data.requests.forEach((row, index) => requestRowIssues(row, `data.requests.${index}`, issues));
  return issues;
}

/** A present `consumes` mark must be `<publisherModule>.<eventId>` (d1_217). Absent is allowed. */
function consumesMark(value: unknown, path: string, issues: string[]): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'string' || !SERVES_MARK.test(value)) {
    issues.push(`Invalid field ${path}.consumes.`);
    return false;
  }
  return true;
}

function requestRowIssues(row: unknown, path: string, issues: string[]): void {
  if (!isRecord(row)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  unknownKeys(row, ['route', 'kind', 'uses', 'transaction', 'output', 'params', 'rules', 'doc', 'secretFrom', 'serves', 'consumes', 'inboundMaps'], path, issues);
  needString(row, 'route', path, issues);
  const kind = needString(row, 'kind', path, issues);
  oneOf(kind, ['qry', 'cmd'], `${path}.kind`, issues);
  stringList(row.uses, `${path}.uses`, issues);
  const transaction = needString(row, 'transaction', path, issues);
  oneOf(transaction, ['single', 'none'], `${path}.transaction`, issues);
  const serves = servesMark(row.serves, path, issues) || consumesMark(row.consumes, path, issues);
  if (row.serves !== undefined && row.consumes !== undefined) issues.push(`Invalid field ${path}: a route serves a connection or consumes an event, not both.`);
  // d1_61: the classified output tree. It replaces the flat `outputs`, which this schema no longer accepts.
  // A row that serves a catalog operation may carry an empty tree; the type comes from the catalog.
  if (!Array.isArray(row.output) || (row.output.length === 0 && !serves)) issues.push(`Missing field ${path}.output.`);
  else if (row.output.length > 0 && readOutputTree(row.output) === null) issues.push(`Invalid field ${path}.output: each node is a classified contract path (entity, list, related, computed or unresolved).`);
  stringList(row.rules, `${path}.rules`, issues);
  if (row.secretFrom !== undefined) secretFromIssues(row.secretFrom, `${path}.secretFrom`, issues);
  if (row.inboundMaps !== undefined) inboundMapsIssues(row.inboundMaps, row.consumes, `${path}.inboundMaps`, issues);
  if (readRequestDoc(row.doc) === null) issues.push(`Invalid field ${path}.doc: raw text and the recognized sections.`);
  if (!Array.isArray(row.params)) issues.push(`Missing field ${path}.params.`);
  else row.params.forEach((param, index) => paramIssues(param, `${path}.params.${index}`, issues, serves));
}

/** d1_415: only a route that consumes an event. Each item is `{ field, from }`, both non-empty (d1_425: or `{ field, value }`, a fixed value). */
function inboundMapsIssues(value: unknown, consumes: unknown, path: string, issues: string[]): void {
  if (consumes === undefined) issues.push(`Invalid field ${path}: only a route that consumes an event.`);
  if (!Array.isArray(value) || value.length === 0) {
    issues.push(`Invalid field ${path}: a non-empty list of { field, from } or { field, value }.`);
    return;
  }
  value.forEach((item, index) => {
    const at = `${path}.${index}`;
    if (!isRecord(item)) {
      issues.push(`Missing field ${at}.`);
      return;
    }
    // d1_425: a row is a copy (`from`) or a fixed value (`value`), never both.
    const fixed = item.value !== undefined;
    unknownKeys(item, fixed ? ['field', 'value'] : ['field', 'from'], at, issues);
    needString(item, 'field', at, issues);
    needString(item, fixed ? 'value' : 'from', at, issues);
  });
}

/** d1_351: each source names the external usecase and its field, the entity and path of the secret, the route input that holds the id and the usecase that reads the record. */
function secretFromIssues(value: unknown, path: string, issues: string[]): void {
  if (!Array.isArray(value) || value.length === 0) {
    issues.push(`Invalid field ${path}: a non-empty list of sources.`);
    return;
  }
  value.forEach((item, index) => {
    const at = `${path}.${index}`;
    if (!isRecord(item)) {
      issues.push(`Missing field ${at}.`);
      return;
    }
    unknownKeys(item, ['usecase', 'field', 'entity', 'path', 'idFrom', 'read', 'mark'], at, issues);
    for (const key of ['usecase', 'field', 'entity', 'path', 'idFrom', 'read']) needString(item, key, at, issues);
    // d1_377: absent means `secret`. The key exists only for the other two marks.
    if (item.mark !== undefined) oneOf(needString(item, 'mark', at, issues), ['onRequest', 'never'], `${at}.mark`, issues);
  });
}

function paramIssues(param: unknown, path: string, issues: string[], serves = false): void {
  if (!isRecord(param)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  unknownKeys(param, ['name', 'target', 'field', 'pages', 'optional'], path, issues);
  needString(param, 'name', path, issues);
  // An optional contract input with no field to filter (d1_103 s2) has no target: '' is its value.
  // A param of a row that serves a catalog operation is an input member of that operation: no output key to filter or page,
  // so it has no target either (d1_194 s2). Only a `serves` row relaxes it; any other request keeps the target.
  const unbound = serves || (param.optional === true && param.field === undefined && param.pages === undefined);
  if (!unbound) needString(param, 'target', path, issues);
  else if (typeof param.target !== 'string') issues.push(`Missing field ${path}.target.`);
  if (param.field !== undefined) needString(param, 'field', path, issues);
  if (param.pages !== undefined) needString(param, 'pages', path, issues);
  if (param.optional !== undefined) needBoolean(param, 'optional', path, issues);
}

export function httpControllerIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('httpController'), 'data', issues);
  needString(data, 'pageId', 'data', issues);
  if (!Array.isArray(data.handlers) || data.handlers.length === 0) issues.push('Missing field data.handlers.');
  else data.handlers.forEach((handler, index) => {
    const path = `data.handlers.${index}`;
    if (!isRecord(handler)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    const adapter = typeof handler.serviceFunction === 'string';
    unknownKeys(
      handler,
      adapter
        ? ['route', 'kind', 'grantIds', 'serviceFunction', 'contractPath', 'contractInterface']
        : ['route', 'kind', 'usecaseId', 'grantIds'],
      path,
      issues,
    );
    needString(handler, 'route', path, issues);
    const kind = needString(handler, 'kind', path, issues);
    oneOf(kind, ['query', 'command'], `${path}.kind`, issues);
    if (adapter) {
      needString(handler, 'serviceFunction', path, issues);
      const contractPath = typeof handler.contractPath === 'string' ? handler.contractPath.trim() : '';
      const contractInterface = typeof handler.contractInterface === 'string' ? handler.contractInterface.trim() : '';
      if (contractPath || contractInterface) {
        if (!contractPath) issues.push(`Missing field ${path}.contractPath.`);
        if (!contractInterface) issues.push(`Missing field ${path}.contractInterface.`);
      }
      if (contractInterface && (contractInterface.endsWith('Input') || contractInterface.endsWith('Output'))) {
        issues.push(`${path}.contractInterface is a derived symbol.`);
      }
    } else {
      needString(handler, 'usecaseId', path, issues);
    }
    const grants = stringList(handler.grantIds, `${path}.grantIds`, issues);
    if (Array.isArray(handler.grantIds) && grants.length === 0) issues.push(`Missing field ${path}.grantIds.`);
  });
  return issues;
}

export function accessAnchorIssues(data: unknown): string[] {
  const issues: string[] = [];
  if (!isRecord(data) || !Array.isArray(data.grants)) return issues;
  data.grants.forEach((grant, index) => {
    if (!isRecord(grant)) return;
    const anchor = typeof grant.anchorEntity === 'string' ? grant.anchorEntity : '';
    const refs = Array.isArray(grant.entityRefs) ? grant.entityRefs.filter((item): item is string => typeof item === 'string') : [];
    if (anchor && !refs.includes(anchor)) {
      issues.push(`Grant ${typeof grant.grantId === 'string' ? grant.grantId : index} anchors on ${anchor}, which is not in entityRefs.`);
    }
  });
  return issues;
}

const SCOPE_MODES = ['organization', 'assigned', 'own', 'related', 'public', 'custom'] as const;
const VERIFIED_SESSION = 'verified';
const FORM_IDENTITY = new Set(['actorId', 'userId', 'sessionId', 'scope']);

function clientFilter(field: string): boolean {
  if (FORM_IDENTITY.has(field)) return true;
  const tail = field.split('.').pop() || '';
  return FORM_IDENTITY.has(tail);
}

export function accessScopeIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('accessScope'), 'data', issues);
  needString(data, 'scopeId', 'data', issues);
  if (!Array.isArray(data.grants) || data.grants.length === 0) issues.push('Missing field data.grants.');
  else data.grants.forEach((grant, index) => {
    const path = `data.grants.${index}`;
    if (!isRecord(grant)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(grant, ['grantId', 'actorRef', 'anchorEntity', 'entityRefs', 'disclosure', 'allowedFields', 'scopeMode', 'session', 'path', 'pending'], path, issues);
    needString(grant, 'grantId', path, issues);
    needString(grant, 'actorRef', path, issues);
    if (grant.anchorEntity !== undefined) needString(grant, 'anchorEntity', path, issues);
    const refs = stringList(grant.entityRefs, `${path}.entityRefs`, issues);
    const technicalCaller = typeof grant.actorRef === 'string' && (grant.actorRef.startsWith('connection:') || grant.actorRef.startsWith('module:'));
    if (Array.isArray(grant.entityRefs) && refs.length === 0 && !technicalCaller) issues.push(`Missing field ${path}.entityRefs.`);
    const disclosure = needString(grant, 'disclosure', path, issues);
    oneOf(disclosure, ['fieldsOnly', 'fullRecord', 'aggregateOnly'], `${path}.disclosure`, issues);
    if (disclosure === 'fieldsOnly') {
      const allowed = stringList(grant.allowedFields, `${path}.allowedFields`, issues);
      if (!Array.isArray(grant.allowedFields) || allowed.length === 0) issues.push(`Missing field ${path}.allowedFields.`);
    } else if (grant.allowedFields !== undefined) {
      const mode = disclosure === 'aggregateOnly' ? 'aggregateOnly' : 'fullRecord';
      issues.push(`${path}.allowedFields is not valid for ${mode}.`);
    }
    const mode = needString(grant, 'scopeMode', path, issues);
    oneOf(mode, SCOPE_MODES, `${path}.scopeMode`, issues);
    const session = needString(grant, 'session', path, issues);
    oneOf(session, [VERIFIED_SESSION], `${path}.session`, issues);
    if (typeof grant.pending !== 'string') issues.push(`Missing field ${path}.pending.`);
    else if (clientFilter(grant.pending)) issues.push(`${path}.pending is a form field. The session stays verified.`);
    if (!Array.isArray(grant.path)) issues.push(`Missing field ${path}.path.`);
    else {
      const seen = new Set<string>();
      grant.path.forEach((entry, entryIndex) => {
        const entryPath = `${path}.path.${entryIndex}`;
        if (!isRecord(entry)) {
          issues.push(`Missing field ${entryPath}.`);
          return;
        }
        unknownKeys(entry, ['entityId', 'steps', 'pending'], entryPath, issues);
        const entityId = needString(entry, 'entityId', entryPath, issues);
        if (entityId && seen.has(entityId)) issues.push(`${entryPath}.entityId is duplicated.`);
        if (entityId) seen.add(entityId);
        if (entityId && !refs.includes(entityId)) issues.push(`${entryPath}.entityId is not in entityRefs.`);
        const entryPending = typeof entry.pending === 'string' ? entry.pending : '';
        if (typeof entry.pending !== 'string') issues.push(`Missing field ${entryPath}.pending.`);
        else if (clientFilter(entryPending)) issues.push(`${entryPath}.pending is a form field. The session stays verified.`);
        if (!Array.isArray(entry.steps)) issues.push(`Missing field ${entryPath}.steps.`);
        else entry.steps.forEach((step, stepIndex) => {
          const stepPath = `${entryPath}.steps.${stepIndex}`;
          if (!isRecord(step)) {
            issues.push(`Missing field ${stepPath}.`);
            return;
          }
          unknownKeys(step, ['relationshipId', 'from', 'to', 'field'], stepPath, issues);
          needString(step, 'relationshipId', stepPath, issues);
          needString(step, 'from', stepPath, issues);
          needString(step, 'to', stepPath, issues);
          const field = needString(step, 'field', stepPath, issues);
          if (field && clientFilter(field)) issues.push(`${stepPath}.field is a form field. The session stays verified.`);
        });
        const stepCount = Array.isArray(entry.steps) ? entry.steps.length : 0;
        const anchor = typeof grant.anchorEntity === 'string' ? grant.anchorEntity : '';
        if (anchor && entityId === anchor && (stepCount > 0 || entryPending)) {
          issues.push(`${entryPath} is the anchor. Its path stays empty.`);
        }
        if (anchor && entityId && entityId !== anchor && stepCount === 0 && !entryPending) {
          issues.push(`${entryPath} has no relationship field and no pending.`);
        }
        if (anchor && entityId && entityId !== anchor && stepCount > 0 && entryPending) {
          issues.push(`${entryPath} keeps a path and a pending.`);
        }
      });
      for (const ref of refs) {
        if (!seen.has(ref)) issues.push(`${path}.path has no entry for ${ref}.`);
      }
    }
  });
  return issues;
}

function normalizePolicyPath(path: string): string {
  return path.replace(/^\/?_\d+_\/+/, '').replace(/^\/+/, '');
}

function reachableUnits(dependencies: readonly string[], byPath: ReadonlyMap<string, D1PolicyUnit>): D1PolicyUnit[] {
  const seen = new Set<string>();
  const out: D1PolicyUnit[] = [];
  const queue = dependencies.map(normalizePolicyPath);
  while (queue.length) {
    const path = queue.shift();
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const unit = byPath.get(path);
    if (!unit) continue;
    out.push(unit);
    for (const next of unit.dependencies) queue.push(normalizePolicyPath(next));
  }
  return out;
}

function readJoins(value: unknown): D1AccessJoin[] | null {
  if (!Array.isArray(value)) return null;
  const steps: D1AccessJoin[] = [];
  for (const step of value) {
    if (!isRecord(step)) return null;
    const relationshipId = typeof step.relationshipId === 'string' ? step.relationshipId : '';
    const from = typeof step.from === 'string' ? step.from : '';
    const to = typeof step.to === 'string' ? step.to : '';
    const field = typeof step.field === 'string' ? step.field : '';
    if (!relationshipId || !from || !to || !field) return null;
    steps.push({ relationshipId, from, to, field });
  }
  return steps;
}

function readEntityPaths(value: unknown): D1EntityScopePath[] | null {
  if (!Array.isArray(value)) return null;
  const entries: D1EntityScopePath[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.entityId !== 'string' || !entry.entityId) return null;
    if (typeof entry.pending !== 'string' || clientFilter(entry.pending)) return null;
    const steps = readJoins(entry.steps);
    if (!steps) return null;
    if (steps.some(step => clientFilter(step.field))) return null;
    entries.push({ entityId: entry.entityId, steps, pending: entry.pending });
  }
  return entries;
}

function readSerializedGrant(
  grant: Record<string, unknown>,
  scopePath: string,
): { policy: Omit<D1ReconstructedPolicy, 'route'> } | { issue: string } {
  const grantId = typeof grant.grantId === 'string' ? grant.grantId : '';
  const mode = typeof grant.scopeMode === 'string' ? grant.scopeMode : '';
  if (!mode || !(SCOPE_MODES as readonly string[]).includes(mode)) {
    return { issue: `Grant ${grantId} has no scope mode. own and organization would be indistinguishable.` };
  }
  if (grant.session !== VERIFIED_SESSION) {
    return { issue: `Grant ${grantId} does not keep a verified session. A form field is not the filter.` };
  }
  if (typeof grant.pending !== 'string' || clientFilter(grant.pending)) {
    return { issue: `Grant ${grantId} does not keep its pending. The anchor was not rewritten.` };
  }
  const path = readEntityPaths(grant.path);
  if (!path) return { issue: `Grant ${grantId} does not keep its relationship path.` };
  const entityRefs = Array.isArray(grant.entityRefs) ? grant.entityRefs.filter((item): item is string => typeof item === 'string' && !!item) : [];
  const disclosure = grant.disclosure === 'fieldsOnly' || grant.disclosure === 'fullRecord' || grant.disclosure === 'aggregateOnly' ? grant.disclosure : '';
  // A connection's technical caller has no entity of its own (A2, d1_189): its grant names none.
  const technicalCaller = typeof grant.actorRef === 'string' && (grant.actorRef.startsWith('connection:') || grant.actorRef.startsWith('module:'));
  if (!grantId || typeof grant.actorRef !== 'string' || !grant.actorRef || (!entityRefs.length && !technicalCaller) || !disclosure) {
    return { issue: `Grant ${grantId || '(missing)'} is not a complete policy.` };
  }
  const allowedFields = disclosure === 'fieldsOnly' && Array.isArray(grant.allowedFields)
    ? grant.allowedFields.filter((item): item is string => typeof item === 'string')
    : [];
  return {
    policy: {
      grantId,
      actorRef: grant.actorRef,
      entityRefs,
      disclosure,
      allowedFields,
      anchorEntity: typeof grant.anchorEntity === 'string' ? grant.anchorEntity : '',
      scopeMode: mode,
      session: 'verified',
      path,
      pending: grant.pending,
      scopePath,
    },
  };
}

/**
 * Rebuilds each handler grant from serialized defs and declared file dependencies.
 * A scope reached through an intermediate def counts. Drafts are not an input.
 */
export function reconstructAccessPolicy(units: readonly D1PolicyUnit[]): {
  policies: D1ReconstructedPolicy[];
  issues: D1AccessPolicyIssue[];
} {
  const issues: D1AccessPolicyIssue[] = [];
  const policies: D1ReconstructedPolicy[] = [];
  const byPath = new Map<string, D1PolicyUnit>();
  for (const unit of units) byPath.set(normalizePolicyPath(unit.defPath), unit);
  for (const controller of units) {
    if (controller.artifactType !== 'httpController') continue;
    const scopes = reachableUnits(controller.dependencies, byPath).filter(unit => unit.artifactType === 'accessScope');
    const data = isRecord(controller.data) ? controller.data : {};
    const pageId = typeof data.pageId === 'string' && data.pageId ? data.pageId : controller.defPath;
    const handlers = Array.isArray(data.handlers) ? data.handlers : [];
    handlers.forEach((handler, index) => {
      if (!isRecord(handler)) return;
      const route = typeof handler.route === 'string' && handler.route ? handler.route : `${pageId}#${index}`;
      const grantIds = Array.isArray(handler.grantIds)
        ? handler.grantIds.filter((id): id is string => typeof id === 'string' && !!id)
        : [];
      for (const grantId of grantIds) {
        const found: Array<{ grant: Record<string, unknown>; scopePath: string }> = [];
        for (const scope of scopes) {
          const scopeData = isRecord(scope.data) ? scope.data : {};
          const grants = Array.isArray(scopeData.grants) ? scopeData.grants : [];
          for (const grant of grants) {
            if (!isRecord(grant) || grant.grantId !== grantId) continue;
            found.push({ grant, scopePath: normalizePolicyPath(scope.defPath) });
          }
        }
        if (found.length !== 1) {
          issues.push({
            code: 'POLICY_UNBOUND',
            path: route,
            ownerRef: grantId,
            message: found.length > 1
              ? `Grant ${grantId} on ${route} matches more than one reachable access scope.`
              : scopes.length
                ? `Grant ${grantId} on ${route} is not on a reachable access scope.`
                : `Grant ${grantId} on ${route} has no declared dependency on an access scope.`,
          });
          continue;
        }
        const read = readSerializedGrant(found[0].grant, found[0].scopePath);
        if ('issue' in read) {
          issues.push({ code: 'POLICY_UNBOUND', path: route, ownerRef: grantId, message: read.issue });
          continue;
        }
        policies.push({ route, ...read.policy });
      }
    });
  }
  return { policies, issues };
}

export function authorityMapIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('authorityMap'), 'data', issues);
  needString(data, 'mapId', 'data', issues);
  if (!Array.isArray(data.entries) || data.entries.length === 0) issues.push('Missing field data.entries.');
  else data.entries.forEach((entry, index) => {
    const path = `data.entries.${index}`;
    if (!isRecord(entry)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(entry, ['grantId', 'actorRef'], path, issues);
    needString(entry, 'grantId', path, issues);
    needString(entry, 'actorRef', path, issues);
  });
  return issues;
}

export function authorityGrantIssues(map: unknown, scope: unknown): string[] {
  const issues: string[] = [];
  if (!isRecord(map) || !Array.isArray(map.entries) || !isRecord(scope) || !Array.isArray(scope.grants)) {
    return ['Authority map requires the scope artifact.'];
  }
  const grants = new Set(scope.grants.filter(isRecord).map(grant => grant.grantId).filter((id): id is string => typeof id === 'string'));
  for (const entry of map.entries) {
    if (!isRecord(entry) || typeof entry.grantId !== 'string') continue;
    if (!grants.has(entry.grantId)) issues.push(`Authority entry ${entry.grantId} is not a grant on the scope.`);
  }
  return issues;
}

export function registrationIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('repositoryRegistration'), 'data', issues);
  needString(data, 'registrationId', 'data', issues);
  if (!Array.isArray(data.adapters)) issues.push('Missing field data.adapters.');
  else data.adapters.forEach((adapter, index) => {
    const path = `data.adapters.${index}`;
    if (!isRecord(adapter)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(adapter, ['portId', 'adapterArtifactId'], path, issues);
    needString(adapter, 'portId', path, issues);
    needString(adapter, 'adapterArtifactId', path, issues);
  });
  return issues;
}

const SEED_SOURCE = /^[A-Za-z][A-Za-z0-9:_-]*$/;
const SEED_FIELD = /^[A-Za-z][A-Za-z0-9._]*$/;

function seedText(value: string): boolean {
  return /password|credential|secret|quantity/i.test(value);
}

export function seedScenarioIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('persistenceSeeds'), 'data', issues);
  needString(data, 'seedId', 'data', issues);
  if (data.phase !== undefined && data.phase !== 'plan') {
    issues.push('data.phase must be plan. This artifact does not carry rows.');
  }
  if (!Array.isArray(data.scenarios)) issues.push('Missing field data.scenarios.');
  else data.scenarios.forEach((scenario, index) => seedScenarioItem(scenario, index, issues));
  if (data.dependencies !== undefined) seedDependencies(data.dependencies, issues);
  if (data.datasets !== undefined) seedDatasets(data.datasets, issues);
  if (data.fixture !== undefined) {
    const fixture = readFixturePlan(data.fixture);
    if ('issues' in fixture) issues.push(...fixture.issues.map(issue => `data.fixture: ${issue}.`));
  }
  return issues;
}

function seedScenarioItem(scenario: unknown, index: number, issues: string[]): void {
  const path = `data.scenarios.${index}`;
  if (!isRecord(scenario)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  unknownKeys(scenario, ['scenarioId', 'tableId', 'source', 'constraints', 'refs', 'states', 'requires', 'entityId', 'stateField'], path, issues);
  needString(scenario, 'scenarioId', path, issues);
  needString(scenario, 'tableId', path, issues);
  if (scenario.source !== undefined && (typeof scenario.source !== 'string' || !SEED_SOURCE.test(scenario.source))) {
    issues.push(`${path}.source must name a journey or a model.`);
  }
  const constraints = stringList(scenario.constraints, `${path}.constraints`, issues);
  for (const constraint of constraints) {
    if (!CONSTRAINT.test(constraint) || seedText(constraint)) {
      issues.push(`${path}.constraints must name a constraint, not a person, credential or quantity.`);
    }
  }
  if (scenario.refs !== undefined) seedRefs(scenario.refs, `${path}.refs`, issues);
  if (scenario.states !== undefined) seedTokens(scenario.states, `${path}.states`, issues);
  if (scenario.requires !== undefined) {
    const requires = stringList(scenario.requires, `${path}.requires`, issues);
    for (const field of requires) {
      if (!SEED_FIELD.test(field) || seedText(field)) issues.push(`${path}.requires must name a field.`);
    }
  }
  if (scenario.entityId !== undefined && (typeof scenario.entityId !== 'string' || !SEED_SOURCE.test(scenario.entityId))) {
    issues.push(`${path}.entityId must name the entity this scenario cites.`);
  }
  if (scenario.stateField !== undefined && (typeof scenario.stateField !== 'string' || !SEED_FIELD.test(scenario.stateField) || seedText(scenario.stateField))) {
    issues.push(`${path}.stateField must name the field this scenario cites.`);
  }
}

function seedRefs(value: unknown, path: string, issues: string[]): void {
  if (!Array.isArray(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  value.forEach((ref, index) => {
    const refPath = `${path}.${index}`;
    if (!isRecord(ref)) {
      issues.push(`Missing field ${refPath}.`);
      return;
    }
    unknownKeys(ref, ['field', 'relationshipId', 'entityId'], refPath, issues);
    const field = needString(ref, 'field', refPath, issues);
    const relationshipId = needString(ref, 'relationshipId', refPath, issues);
    const entityId = needString(ref, 'entityId', refPath, issues);
    if (field && !SEED_FIELD.test(field)) issues.push(`${refPath}.field must name a column.`);
    if (relationshipId && !TOKEN.test(relationshipId)) issues.push(`${refPath}.relationshipId must be a token.`);
    if (entityId && !TOKEN.test(entityId)) issues.push(`${refPath}.entityId must be an entity id, not a role tag.`);
  });
}

function seedTokens(value: unknown, path: string, issues: string[]): void {
  const tokens = stringList(value, path, issues);
  for (const token of tokens) {
    if (!TOKEN.test(token)) issues.push(`${path} must name a state.`);
  }
}

function seedDependencies(value: unknown, issues: string[]): void {
  if (!Array.isArray(value)) {
    issues.push('Missing field data.dependencies.');
    return;
  }
  value.forEach((item, index) => {
    const path = `data.dependencies.${index}`;
    if (!isRecord(item)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(item, ['entityId', 'kind', 'seeded'], path, issues);
    const entityId = needString(item, 'entityId', path, issues);
    if (entityId && !TOKEN.test(entityId)) issues.push(`${path}.entityId must be an entity id, not a role tag.`);
    if (item.kind !== 'mdm' && item.kind !== 'module') issues.push(`${path}.kind is invalid.`);
    if (item.seeded !== false) issues.push(`${path}.seeded must be false. This artifact is a plan, not loaded rows.`);
  });
}

function seedDatasets(value: unknown, issues: string[]): void {
  if (!Array.isArray(value)) {
    issues.push('Missing field data.datasets.');
    return;
  }
  value.forEach((item, index) => {
    const path = `data.datasets.${index}`;
    if (!isRecord(item)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(item, ['datasetId', 'tableId', 'owners'], path, issues);
    needString(item, 'datasetId', path, issues);
    needString(item, 'tableId', path, issues);
    const owners = stringList(item.owners, `${path}.owners`, issues);
    for (const owner of owners) {
      if (!TOKEN.test(owner)) issues.push(`${path}.owners must name a scenario.`);
    }
  });
}

function integrationShapeIssues(data: unknown): string[] {
  if (!isRecord(data)) return ['Missing field data.'];
  const issues: string[] = [];
  unknownKeys(data, dataAllowList('integrationOutbound'), 'data', issues);
  needString(data, 'integrationId', 'data', issues);
  if (!Array.isArray(data.events)) issues.push('Missing field data.events.');
  else data.events.forEach((event, index) => {
    const path = `data.events.${index}`;
    if (!isRecord(event)) {
      issues.push(`Missing field ${path}.`);
      return;
    }
    unknownKeys(event, ['eventId', 'on', 'entityId', 'mechanism', 'consumer', 'mechanismRef'], path, issues);
    needString(event, 'eventId', path, issues);
    needString(event, 'on', path, issues);
    needString(event, 'entityId', path, issues);
    needString(event, 'consumer', path, issues);
    if (typeof event.mechanism !== 'string') issues.push(`Missing field ${path}.mechanism.`);
    if (event.mechanismRef !== undefined && (typeof event.mechanismRef !== 'string' || !event.mechanismRef.trim())) {
      issues.push(`Missing field ${path}.mechanismRef.`);
    }
  });
  issues.push(...integrationCoverageIssues(data));
  return issues;
}

/** Processes, inbound and plugins stay operations. A gap is a declared item the pool did not select. */
export function integrationCoverageIssues(data: unknown): string[] {
  if (!isRecord(data)) return [];
  const issues: string[] = [];
  coverRows(data.processes, 'data.processes', 'processId', issues);
  coverRows(data.inbound, 'data.inbound', 'inboundId', issues);
  coverRows(data.plugins, 'data.plugins', 'pluginId', issues);
  coverConnections(data.connections, issues);
  if (data.gaps !== undefined && !Array.isArray(data.gaps)) issues.push('Missing field data.gaps.');
  else if (Array.isArray(data.gaps)) {
    data.gaps.forEach((gap, index) => {
      const path = `data.gaps.${index}`;
      if (!isRecord(gap)) {
        issues.push(`Missing field ${path}.`);
        return;
      }
      unknownKeys(gap, ['itemId', 'kind', 'code'], path, issues);
      needString(gap, 'itemId', path, issues);
      if (gap.kind !== 'process' && gap.kind !== 'inbound' && gap.kind !== 'plugin') issues.push(`${path}.kind is invalid.`);
      if (gap.code !== 'POOL_ABSENT') issues.push(`${path}.code is invalid.`);
    });
  }
  return issues;
}

function connectionEffect(value: unknown): boolean {
  return value === 'list' || value === 'read' || value === 'create' || value === 'update' || value === 'remove';
}

function coverConnections(value: unknown, issues: string[]): void {
  const path = 'data.connections';
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  value.forEach((row, index) => {
    const rowPath = `${path}.${index}`;
    if (!isRecord(row)) {
      issues.push(`Missing field ${rowPath}.`);
      return;
    }
    unknownKeys(row, ['connectionId', 'operationId', 'consumer', 'entityRefs', 'effect'], rowPath, issues);
    needString(row, 'connectionId', rowPath, issues);
    needString(row, 'operationId', rowPath, issues);
    needString(row, 'consumer', rowPath, issues);
    if (row.entityRefs !== undefined) {
      if (!Array.isArray(row.entityRefs)) issues.push(`Missing field ${rowPath}.entityRefs.`);
      else row.entityRefs.forEach((entity, entityIndex) => {
        if (typeof entity !== 'string' || !entity.trim()) issues.push(`Missing field ${rowPath}.entityRefs.${entityIndex}.`);
      });
    }
    if (row.effect !== undefined && !connectionEffect(row.effect)) {
      issues.push(`${rowPath}.effect is invalid.`);
    }
  });
}

function coverRows(value: unknown, path: string, idKey: string, issues: string[]): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    issues.push(`Missing field ${path}.`);
    return;
  }
  value.forEach((row, index) => {
    const rowPath = `${path}.${index}`;
    if (!isRecord(row)) {
      issues.push(`Missing field ${rowPath}.`);
      return;
    }
    unknownKeys(row, [idKey, 'operations', 'mechanism', 'consumer'], rowPath, issues);
    needString(row, idKey, rowPath, issues);
    needString(row, 'consumer', rowPath, issues);
    if (typeof row.mechanism !== 'string') issues.push(`Missing field ${rowPath}.mechanism.`);
    if (!Array.isArray(row.operations)) issues.push(`Missing field ${rowPath}.operations.`);
    else row.operations.forEach((operation, operationIndex) => {
      if (typeof operation !== 'string' || !operation.trim()) issues.push(`Missing field ${rowPath}.operations.${operationIndex}.`);
    });
  });
}

/** Empty mechanism is reported and the event is left in place. The MDM queue is not a binding. */
export function integrationMechanismIssues(data: unknown): string[] {
  const issues = integrationShapeIssues(data);
  if (!isRecord(data) || !Array.isArray(data.events)) return issues;
  data.events.forEach((event, index) => {
    if (!isRecord(event) || typeof event.mechanism !== 'string') return;
    const eventId = typeof event.eventId === 'string' && event.eventId ? event.eventId : `data.events.${index}`;
    const mechanism = event.mechanism;
    const ref = typeof event.mechanismRef === 'string' ? event.mechanismRef : '';
    if (!mechanism.trim()) {
      issues.push(`INTEGRATION_UNBOUND: ${eventId} has no runtime mechanism.`);
      if (ref) issues.push(`INTEGRATION_UNBOUND: ${eventId} names a ref and no mechanism.`);
      return;
    }
    if (fictionalMechanism(mechanism)) {
      issues.push(`FICTIONAL_API: ${eventId} names ${mechanism}. RequestContext does not declare it.`);
      return;
    }
    if (mechanism === D1_MEASURED_PUBLISH.symbol) {
      issues.push(`MECHANISM_INCOMPATIBLE: ${eventId} names ${mechanism}. Postgres publish inserts into mdm_outbox. It is not a module bus.`);
      if (ref !== D1_MEASURED_PUBLISH.path) issues.push(`MECHANISM_REF: ${eventId} must cite ${D1_MEASURED_PUBLISH.path}.`);
      return;
    }
    if (mechanism === D1_MODULE_EVENT_PUBLISH.symbol) {
      if (ref !== D1_MODULE_EVENT_PUBLISH.path) issues.push(`MECHANISM_REF: ${eventId} must cite ${D1_MODULE_EVENT_PUBLISH.path}.`);
      return;
    }
    if (ref) issues.push(`MECHANISM_REF: ${eventId} cites a ref for an unmeasured mechanism.`);
  });
  return issues;
}

/** Domain imports are checked with the definition's module, not an empty string. */
export function definitionImportIssues(value: unknown, source = ''): string[] {
  if (!isRecord(value) || value.artifactType !== 'domainEntity' || !isRecord(value.data)) return [];
  const moduleName = typeof value.moduleName === 'string' ? value.moduleName : '';
  const imports = Array.isArray(value.data.imports) ? value.data.imports.filter((item): item is string => typeof item === 'string') : [];
  return domainImportIssues(moduleName, imports, source);
}
