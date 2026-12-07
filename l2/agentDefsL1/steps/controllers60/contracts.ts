/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/contracts.ts" enhancement="_blank"/>

import type { RequestDoc, RequestOutputNode } from '/_102021_/l2/helpers/l1Defs/requestTree.js';
import type { D1Definition } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import type { D1PipelineItem } from '/_102021_/l2/agentDefsL1/helpers/d1Refs.js';
import type { D1ActiveStatus, D1RequestComputedBy, D1RequestOutput, D1RequestUnresolved, D1SecretSource } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';

export const D1_CONTROLLER_VERSION = '2026-10-01-d1-controllers-adapter' as const;

/** Same trail as domain30 and usecases50. This step does not copy the values either. */
export const ENUMERATION_SOURCE = 'domain30.enumerations' as const;

export const ENUMERATION_REASON = 'Controller projection has no values slot. Enum values stay on the domain draft.' as const;

export const HANDLER_STEPS = ['transport', 'session', 'authorize', 'call', 'project', 'bff'] as const;

export interface D1ControllerProblem {
  severity: 'error' | 'review';
  code: string;
  path: string;
  message: string;
}

export interface D1ControllerNormalization {
  code: string;
  path: string;
  detail: string;
}

export interface D1ControllerEnumeration {
  entityId: string;
  path: string;
  values: string[];
  consumed: false;
  source: typeof ENUMERATION_SOURCE;
  reason: typeof ENUMERATION_REASON;
}

/** The port of an entity a step lists in `affects` (d1_291): the request def of a page whose command serves that step depends on it. */
export interface D1AffectedPort {
  entityId: string;
  portId: string;
  defPath: string;
}

export interface D1ControllerPage {
  pageId: string;
  actors: string[];
  defPath: string;
}

export interface D1ControllerRoute {
  route: string;
  page: string;
  kind: string;
  usecaseRef: string;
  status: string;
}

export interface D1ControllerUsecase {
  usecaseId: string;
  entity: string;
  operation: string;
  /** Copied from `selection.usecases[].status`. */
  status: D1ActiveStatus;
  functionName: string;
  defPath: string;
}

export interface D1ControllerGrant {
  grantId: string;
  actorRef: string;
  entityRefs: string[];
  disclosure: 'fieldsOnly' | 'fullRecord' | 'aggregateOnly';
  allowedFields: string[];
  anchorEntity: string;
  scopeMode: string;
}

export interface D1ControllerRelationship {
  relationshipId: string;
  from: string;
  to: string;
  /** Copied from the relationship. Empty when the relationship declares none. */
  field: string;
  required: boolean;
}

/**
 * The entity named before the dot of the `field` owns the column. A relationship the L4 declares from the other side is read from the column:
 * `from` is the owner and `to` is the entity the column points at. With no entity before the dot, or one that is neither side, it stays as declared.
 */
export function relationshipByColumn(rel: D1ControllerRelationship): D1ControllerRelationship {
  const dot = rel.field.indexOf('.');
  const owner = dot > 0 ? rel.field.slice(0, dot) : '';
  if (!owner || owner === rel.from || owner !== rel.to) return rel;
  return { ...rel, from: rel.to, to: rel.from };
}

export interface D1ContractSource {
  pageId: string;
  path: string;
  source: string;
}

export interface D1ExistingHandler {
  route: string;
  kind: 'query' | 'command';
  usecaseId: string;
  /** Request route this handler calls. Absent on a v1 usecase handler. */
  serviceFunction?: string;
  grantIds: string[];
}

/** A controller file already on disk. Parsed, never evaluated. */
export interface D1ExistingController {
  pageId: string;
  routes: string[];
  handlers: D1ExistingHandler[];
  unreadable: boolean;
}

export interface D1EnumerationRef {
  entityId: string;
  path: string;
  values: string[];
}

/** One selected contract request. `uses` names usecase ids already in the pool. */
export interface D1ServiceRequestSource {
  route: string;
  pageId: string;
  kind: 'qry' | 'cmd';
  uses: string[];
  /** The derived outputs (d1_62): the classification says which projected fields are entity fields. */
  outputs: Array<Pick<D1RequestOutput, 'key' | 'entity' | 'many' | 'parent' | 'relationship' | 'computed' | 'related' | 'mapped' | 'page' | 'pageSize' | 'hasMore' | 'total'>>;
  params: Array<{ name: string; target: string; field?: string; pages?: string; optional?: boolean }>;
  /** Readonly values a resolution tied to a route rule (d1_62). */
  computedBy?: D1RequestComputedBy[];
  /** What the derivation left open (d1_60). The `output.` ones become `unresolved` nodes of the tree (d1_61). */
  unresolved?: Array<Pick<D1RequestUnresolved, 'path' | 'reason'>>;
  /** d1_351: the secret input of an external usecase of the route, read from the entity that owns it. */
  secretFrom?: D1SecretSource[];
  /** `<connectionId>.<operationId>` when the request comes from a serve line. */
  serves?: string;
  /** `<publisherModule>.<eventId>` when the request comes from an inbound event line (d1_217). */
  consumes?: string;
  /** d1_415: `{ field, from }` of an arrival whose inbound `maps` are all `ok`. Absent when the line has no `maps`. */
  inboundMaps?: Array<{ field: string; from: string } | { field: string; value: string }>;
}

export interface D1ServiceParam {
  name: string;
  target: string;
  field?: string;
  pages?: string;
  /** Present when the contract input is optional. A required param omits it. */
  optional?: boolean;
}

export interface D1ServiceRow {
  route: string;
  kind: 'qry' | 'cmd';
  uses: string[];
  transaction: 'single' | 'none';
  /** The classified output tree (d1_61). It replaces the flat `outputs` of earlier defs. */
  output: RequestOutputNode[];
  params: D1ServiceParam[];
  /** The contract route rules. */
  rules: string[];
  /** The route JSDoc the contract parser read. Absent when the route has none. */
  doc?: RequestDoc;
  /** d1_351: where the secret input of an external usecase in `uses` comes from. */
  secretFrom?: D1SecretSource[];
  /** `<connectionId>.<operationId>` on a serve route. The runtime reads this mark. */
  serves?: string;
  /** `<publisherModule>.<eventId>` on a route that receives a module event. The runtime reads this mark. */
  consumes?: string;
  /** d1_415: where each required field of this arrival comes from. Only with `consumes`. */
  inboundMaps?: Array<{ field: string; from: string } | { field: string; value: string }>;
}

export interface D1RequestServiceItem {
  pageId: string;
  defPath: string;
  requests: D1ServiceRow[];
  definition: D1Definition | null;
}

export interface D1ControllerRequest {
  project: number;
  moduleName: string;
  pages: D1ControllerPage[];
  usecases: D1ControllerUsecase[];
  grants: D1ControllerGrant[];
  relationships: D1ControllerRelationship[];
  contracts: D1ContractSource[];
  existing: D1ExistingController[];
  enumerations: D1EnumerationRef[];
  accessRead: boolean;
  actorsRead: boolean;
  /** Routes selected for removal. Absent means none. */
  removedRoutes?: readonly D1RemovedRoute[];
  /**
   * `pageId` → what the plan does with that controller def (d1_262). A controller the D1 owns (`recompose`, `update`: the inventory or the writer receipt
   * vouches for the bytes on disk) was written from a contract, so a route of it that the current contract of the page no longer has left the contract.
   */
  plannedActions?: Readonly<Record<string, string>>;
  /** Contract v2 requests. Absent on a v1 plan. */
  serviceRequests?: readonly D1ServiceRequestSource[];
  /** Ontology entities keyed by entity id. Absent when the plan has no v2 request. */
  ontology?: Readonly<Record<string, unknown>>;
  /** `pageId` → the ports its commands write for (d1_291). Absent or empty: none. */
  affectedPorts?: Readonly<Record<string, readonly D1AffectedPort[]>>;
}

export interface D1ScopeRelationship {
  relationshipId: string;
  from: string;
  to: string;
  field: string;
}

/** Scope plan support70 will emit. The anchor is the one the access artifact declared. */
export interface D1ScopeGrantPlan {
  grantId: string;
  actorRef: string;
  entityRefs: string[];
  disclosure: 'fieldsOnly' | 'fullRecord' | 'aggregateOnly';
  allowedFields: string[];
  anchorEntity: string;
  relationships: D1ScopeRelationship[];
  pending: string;
  emittedBy: 'support70';
}

export interface D1HandlerProjection {
  shape: 'array' | 'object' | 'unresolved';
  fields: string[];
  envelope: 'passthrough';
}

export interface D1HandlerBinding {
  route: string;
  pageId: string;
  kind: 'query' | 'command';
  /** Empty when the handler calls the request service instead of a usecase. */
  usecaseId: string;
  functionName: string;
  /** Request route of this page's service. Empty on a v1 binding. */
  serviceFunction: string;
  contractPath: string;
  /** `<Page>Contracts`. Empty on a v1 binding. Not an Input or Output symbol. */
  contractInterface: string;
  inputSymbol: string;
  outputSymbol: string;
  status: string;
  preserved: boolean;
  grantIds: string[];
  projection: D1HandlerProjection;
  session: 'verified';
  steps: typeof HANDLER_STEPS;
  scopePlan: D1ScopeGrantPlan[];
}

export interface D1ControllerItem {
  pageId: string;
  defPath: string;
  handlers: D1HandlerBinding[];
  staleRoutes: string[];
  definition: D1Definition | null;
}

export interface D1ControllerEmit {
  definition: D1Definition;
  pipeline: D1PipelineItem[];
}

/** A selected route to drop. Other routes of the same controller stay. */
export interface D1RemovedRoute {
  route: string;
  pageId: string;
  defPath: string;
  contentHash: string;
}

/** Own controller def removed only when the page has no live route left. */
export interface D1ControllerRemoval {
  defPath: string;
  contentHash: string;
  outputTs: string[];
}

export interface D1ControllerBuild {
  schemaVersion: typeof D1_CONTROLLER_VERSION;
  project: number;
  moduleName: string;
  llmCalls: 0;
  ok: boolean;
  measuredRoutes: number;
  measuredPages: number;
  enumerations: D1ControllerEnumeration[];
  controllers: D1ControllerItem[];
  services: D1RequestServiceItem[];
  problems: D1ControllerProblem[];
  normalizations: D1ControllerNormalization[];
  emit: D1ControllerEmit[];
  /** Controller defs with no live route. The `.ts` path is reported, not deleted. */
  removals: D1ControllerRemoval[];
}
