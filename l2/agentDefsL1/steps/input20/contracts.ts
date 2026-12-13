/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/contracts.ts" enhancement="_blank"/>

import type { D1DerivedReadAnswers } from '/_102021_/l2/agentDefsL1/steps/input20/derivedAsk.js';
import type { D1ContractAst } from '/_102021_/l2/agentDefsL1/steps/usecases50/contractsAst.js';
import { L1_OPERATIONS } from '/_102021_/l2/helpers/l1Defs/operations.js';
import { catalogFilePath, externalConnectionId } from '/_102020_/l2/helpers/connections/catalogPath.js';
import { NS5_INTEGRATION_SCHEMA_VERSIONS } from '/_102035_/l2/solution/types.js';
import type { ConnectionScope } from '/_102021_/l2/helpers/connections/catalogResolve.js';

export const D1_INPUT_VERSION = '2026-10-01-d1-input-v2' as const;

/** P1 operation vocabulary. Same list as `L1_OPERATIONS`. */
export const D1_P1_OPERATIONS = L1_OPERATIONS;

export const D1_SOURCE_SCHEMAS = {
  module: '2026-09-10-ns5-module-v2',
  journey: '2026-09-10-ns5-journey-v1',
  ontology: '2026-09-17-ns5-ontology-v3.1',
  rules: '2026-09-16-ns5-rules-v2',
  workflows: '2026-09-17-ns5-workflows-v3',
  access: '2026-09-12-ns5-access-v3',
  // d1_233: the versions of the integration are the NS5 list (v2 recorded modules, v3 `connections`, v4 `externalSystems`, v5 `entityEffects`), read, not copied.
  integration: NS5_INTEGRATION_SCHEMA_VERSIONS,
  menu: '2026-09-20-p2-menu-v2.2',
  needs: '2026-09-21-p2-needs-v1',
  backend: '2026-09-21-p1-backend-v1.2',
  effort: '2026-09-21-p2-effort-v1.2',
  planner: '2026-09-20-p1-pipeline-v1',
} as const;

/** `backend.json.testSupport[]` (p1_12). Same enums as agentPlannerL1 plan20; D1 checks, never fills. */
export const D1_TEST_SUPPORT_STATUSES = ['toCreate', 'toUpdate', 'toRemove', 'done'] as const;
export const D1_TEST_SUPPORT_OWNERS = ['L1', 'runtime'] as const;

export const D1_PLANNER_FLOW = 'agentPlannerL1' as const;
export const D1_EFFORT_BACKEND_REF = 'pool/l2/web/backend.json' as const;

export const D1_ACTIVE_STATUSES = ['toCreate', 'toUpdate', 'done'] as const;
export type D1ActiveStatus = typeof D1_ACTIVE_STATUSES[number];
export type D1PlanStatus = D1ActiveStatus | 'toRemove';
export type D1FileAction = 'create' | 'update' | 'preserve' | 'recompose' | 'remove' | 'conflict';
export type D1ProblemSeverity = 'error' | 'review';

export interface D1InputProblem {
  severity: D1ProblemSeverity;
  code: string;
  path: string;
  message: string;
  ownerRef?: string;
}

export interface D1SourceDigest {
  path: string;
  sha256: string;
  bytes: number;
  schemaVersion: string;
  state: 'present' | 'missing' | 'invalid';
}

export interface D1PresentDef {
  path: string;
  sha256: string;
}

export interface D1InputArtifacts {
  sources: D1SourceDigest[];
  module: unknown;
  journeyIndex: unknown;
  journeys: Record<string, unknown>;
  ontologyIndex: unknown;
  entities: Record<string, unknown>;
  rules: unknown;
  workflows: unknown;
  access: unknown;
  integration: unknown;
  menu: unknown;
  needs: unknown;
  backend: unknown;
  effort: unknown;
  planner: unknown;
  /** Page id → contract AST. Null means the file was looked up and is absent. */
  contracts: Record<string, D1ContractAst | null>;
  /** Page id → contract source. Present when the file was read. */
  contractTexts?: Record<string, string>;
  /** Connection id → catalog source (`catalogFilePath(<id>)`). Snapshot input, not a def field. */
  catalogTexts?: Record<string, string>;
  /** Connection id → the generated declaration of a system this module or a sibling declares (d1_269). Snapshot input, not a def field. */
  declarationTexts?: Record<string, string>;
  /**
   * The systems the L4 of this module and of its siblings declare (d1_208). Snapshot input, not a def field. Absent: no declared
   * system (a module with only platform connections reads as before).
   */
  connectionScope?: ConnectionScope;
  /**
   * d1_415: L4 of each publisher named by an inbound line that has `maps`. `null` means that publisher has no readable L4.
   * Absent when no inbound line has `maps`, so a module without `maps` seals the same sources as before.
   * The files themselves are in `sources` (read by `loadOne`).
   */
  arrivalSiblings?: Record<string, { integration: unknown; entities: readonly unknown[] } | null>;
  presentDefs: D1PresentDef[];
  /**
   * d1_428: the usecases the code called beyond the plan, by route (the report of `usesFromCode`, of this module or of its `_old`). Not copied into the snapshot.
   * Absent: no record, the `uses` stand as the plan gives them.
   */
  usesAccumulated?: Record<string, string[]>;
  /**
   * Done write rows from the progress file of the step that wrote the def.
   * Not copied into the snapshot. Absent means this caller did not load them.
   */
  writerReceipts?: ReadonlyArray<{ defPath: string; desiredHash: string }>;
  /**
   * d1_228: the kinds of def a `/rederive` redoes. A def of one of them that the D1 wrote itself (its writer receipt matches the bytes) is planned
   * `recompose`, so its step may overwrite it. Absent: planned as always. Not copied into the snapshot.
   */
  rederiveTypes?: readonly string[];
}

export interface D1PlannerRun {
  flowId: string;
  thread: string;
  round: number;
  schemaVersion: string;
}

export interface D1RequestOutput {
  /** Dotted path of the output, from the route output root (`comanda.itens`). */
  key: string;
  entity: string;
  many: boolean;
  page?: string;
  pageSize?: string;
  hasMore?: string;
  /** Key of the page total, when the list carries one (d1_60). */
  total?: string;
  /** Key of the output this one is nested in, when it is a relation (d1_60). */
  parent?: string;
  /** L4 relationshipId that links this output to `parent` (d1_60). */
  relationship?: string;
  /** `readonly` field paths that are no field of `entity`, direct or mapped: calculated (d1_60, d1_63). */
  computed?: string[];
  /** Field paths that belong to an entity linked to `entity` by one N:1 relationship (d1_60). */
  related?: D1RequestRelatedField[];
  /** Contract fields that name an ontology path by a resolution, not by their own path (d1_62). */
  mapped?: D1RequestMappedField[];
}

export interface D1RequestMappedField {
  /** Field path as the contract writes it. */
  field: string;
  /** Ontology path of the entity it stands for. */
  path: string;
}

/** A readonly value tied to one of the route rules by a resolution (d1_62). */
export interface D1RequestComputedBy {
  path: string;
  rule: string;
}

export interface D1RequestRelatedField {
  field: string;
  entity: string;
  relationship: string;
}

/** What a gap asks (d1_62). Each kind has its own closed candidates, computed by code. */
export type D1RequestGapKind = 'entity' | 'relationship' | 'flatPaging' | 'pageParam' | 'pagingRole' | 'fieldPath' | 'computedRule' | 'value' | 'filterField' | 'callInput' | 'derivedSource' | 'derivedMeasure' | 'derivedWhere' | 'derivedWindow' | 'derivedGrain' | 'derivedGroup' | 'arrivalValue' | 'arrivalNotFound' | 'recordTarget' | 'fieldOrigin' | 'mdmArgument' | 'processOpener';

/** The answer that leaves a gap open. Always the last candidate. */
export const D1_GAP_NONE = 'none';

/** A part of the route the code could not derive from the types, the ontology and L4 (d1_60). Not an error. */
export interface D1RequestUnresolved {
  /** `output.<path>` or `input.<name>`. Also the key of its answer. */
  path: string;
  reason: string;
  kind: D1RequestGapKind;
  /** Closed choices computed by code, sorted, with `none` last (d1_62). */
  candidates: string[];
  /** d1_438: the review code when it is not the general `OUTPUT_UNRESOLVED`: the name of the object names a relationship, and the entity of the object is not its other end. */
  code?: 'OUTPUT_RELATION_UNRESOLVED';
}

/** One answer to one gap (d1_62). A choice outside the gap candidates, or `none`, leaves the gap open. */
export interface D1RequestGapAnswer {
  path: string;
  choice: string;
  /**
   * d1_466: the gap kind this choice answered. A receipt row always has it.
   * Absent on a choice passed in by a caller that only has path and choice; that choice still applies.
   * A choice whose kind is another gap does not apply to this path.
   */
  kind?: D1RequestGapKind;
}

/** `field` filters `target`. `pages` names the list organism instead of a field. `optional` is the contract `?`. */
export interface D1RequestParam {
  name: string;
  target: string;
  field?: string;
  pages?: string;
  /** Present when the contract input is optional. A required param omits it. */
  optional?: boolean;
}

/** d1_351 / d1_377: the input of the call of an external usecase that is a marked field (`secret`, `onRequest` or `never`) of an entity the module keeps. The request reads the record by the id of the route, on the server, and passes the field. Absent `mark` means `secret`, so defs written before d1_377 stay the same. */
export interface D1SecretSource {
  /** The external usecase the request calls. */
  usecase: string;
  /** The field of its call input that carries the marked value. */
  field: string;
  /** The entity the module keeps and the path of its marked field in the record (`details.accessKey`). */
  entity: string;
  path: string;
  /** The field of the route input that holds the id of the record. */
  idFrom: string;
  /** The usecase of the entity that reads the record. */
  read: string;
  /** Present only when the field is not `secret`. */
  mark?: 'onRequest' | 'never';
}

/** One `ok` row of an inbound `maps` (d1_415). `field` is this module; `from` is the publisher record. */
export interface D1InboundMap {
  field: string;
  from: string;
}

/** d1_425: a row of an inbound `maps` that has no source in the publisher and gets a fixed value, read from the prose and checked by code. `value` is text; in an enum it is the value, not the title. */
export interface D1InboundValue {
  field: string;
  value: string;
}

/** d1_425: the question of one empty row of the map of an arrival (an enum or text field of the consumer). `candidates` are the enum values, never `none`; a text field has none and is answered in free text, checked against `verbatim`. */
export interface D1ArrivalValueGap {
  /** `<publisher>.<event>`. */
  consumes: string;
  /** The path of the field of the consumer, as in the `maps` of the L4. */
  field: string;
  entityId: string;
  kind: 'enum' | 'text';
  candidates: string[];
  /** What the model reads, built by code from the L4. */
  reason: string;
  /** The text a free answer must appear in, as written: the description of the field. */
  verbatim: string;
}

/** d1_429: what the module does when the person an arrival points at is not there: refuse the arrival with a reason, end it with no write, or create the person from the map. */
export type D1ArrivalNotFoundChoice = 'refuse' | 'skip' | 'create';

/**
 * d1_429: the question of one entry of an arrival that creates or updates an entity that is a role of the MDM, found by the id its fk row of the map carries.
 * `candidates` are the choices, never `none`. `missing` are the required fields of the creation the map does not bring: with any, `create` is a gap, not a choice.
 */
export interface D1ArrivalNotFoundGap {
  /** `<publisher>.<event>`. */
  consumes: string;
  entityId: string;
  /** The field of the map that carries the id of the person (`Titulo.pagadorId`). */
  keyFrom: string;
  candidates: D1ArrivalNotFoundChoice[];
  /** The required fields of the creation (not derived) that no row of the map fills. */
  missing: string[];
  /** What the model reads, built by code from the L4. */
  reason: string;
}

/** d1_436: the question of a `record` field that names no target (no `to`, no `fields`): which entity does it point at. `candidates` are the targets of the other `record` fields of the same entity, never `none`. */
export interface D1RecordTargetGap {
  entityId: string;
  /** The path of the field in the entity, as the ontology writes it. */
  path: string;
  candidates: string[];
  /** What the model reads, built by code from the L4. */
  reason: string;
}

/** d1_425: a fixed value that passed the check. `consumes` and `field` are the key; the report names them so. */
export interface D1ArrivalValue {
  consumes: string;
  field: string;
  value: string;
}

/** A required field of an arrival that is not `ok` (d1_415). */
export interface D1PendingArrivalNeed {
  field: string;
  from: string;
  status: 'noSource' | 'notMapped' | 'noSystem';
}

/** An inbound event whose route was not born: a need is not `ok`. The usecases of the effect still are. */
export interface D1PendingArrival {
  route: string;
  consumes: string;
  needs: D1PendingArrivalNeed[];
  usecases: string[];
}

/** The one sentence the defs report, the input problem and the materialize report use for a pending arrival (d1_415 s3). */
export function arrivalPendingText(arrival: { consumes: string; needs: ReadonlyArray<{ field: string; status: string }>; usecases: readonly string[] }): string {
  const needs = arrival.needs.map(need => `${need.field}: ${need.status}`).join(', ');
  return `Arrival ${arrival.consumes} not generated: integration pending (${needs}); usecases ${arrival.usecases.join(', ')} are ready with no caller until the pending item is resolved.`;
}

export interface D1SelectedRequest {
  route: string;
  pageId: string;
  kind: 'qry' | 'cmd';
  writes: string;
  outputs: D1RequestOutput[];
  params: D1RequestParam[];
  uses: string[];
  /** d1_428: the ids at the end of `uses` that came from the code of an earlier round (the `usesFromCode` record), not from the plan. Absent when none did. */
  fromCode?: string[];
  /** `<connectionId>.<operationId>` when the request comes from a serve line. Absent on a contract request. */
  serves?: string;
  /** `<publisherModule>.<eventId>` when the request comes from an `inbound` event line (d1_217). The platform delivers the event to it. */
  consumes?: string;
  /**
   * d1_415: where each required field of an arrival comes from, when the inbound line has `maps` and every need is `ok`.
   * Order is the order of `maps` in the L4. Absent when the line has no `maps`.
   */
  inboundMaps?: Array<D1InboundMap | D1InboundValue>;
  /** The entities this arrival creates or updates by key (d1_232). Present only when there is one. */
  upserts?: Array<{ entityId: string; key: string[]; keyKind: 'unique' | 'id' | 'mdmId'; keyFrom?: string; notFound?: D1ArrivalNotFoundChoice }>;
  /** d1_351: where the secret input of an external usecase the route calls comes from. Present only when there is one. */
  secretFrom?: D1SecretSource[];
  /** Readonly values tied to a route rule by a resolve25 answer (d1_62). Present only when there is one. */
  computedBy?: D1RequestComputedBy[];
  /** Present only when something was left unresolved (d1_60). */
  unresolved?: D1RequestUnresolved[];
}

/** d1_426: a plugin of the L4 that the platform does not implement, as one usecase is led to it: the plugin and the steps (`<journey>.<step>`) that lead there. */
export interface D1PluginUnavailable {
  pluginId: string;
  steps: string[];
}

/** d1_426: a plugin the platform does not implement, for the report. `usedBy` is the one of the L4. */
export interface D1PluginGap {
  pluginId: string;
  code: 'PLUGIN_UNAVAILABLE';
  usedBy: string[];
}

export interface D1SelectedUsecase {
  usecaseId: string;
  entity: string;
  operation: string;
  /** L4 `transitionId`. Present only when `operation` is `transition`. */
  transitionRef?: string;
  status: D1ActiveStatus;
  existing: string;
  identity: string;
  routes: string[];
  /** Process ids whose task applies this usecase (d1_416). Absent when no process task does. */
  processes?: string[];
  /** `<connectionId>.<operationId>`: the one call of an external usecase (d1_195). Absent on every other usecase. */
  call?: string;
  /** d1_426: the plugins the platform lacks that the steps lead this usecase to. Absent when none. */
  pluginsUnavailable?: D1PluginUnavailable[];
  /**
   * d1_352: the calls of ONE usecase of a step that cites several (`<connectionId>.<operationId>`, in the order of the lines of `integration.connections`): the `activate`
   * transition that checks the bot and registers the delivery, the `update` of the step that changes the key. Set only when there are two or more; with one, `call`.
   */
  calls?: string[];
  /**
   * L4 `transitionId`s with `by: []` of the entity (d1_259 s1c): the moves that belong to a process and to no person. A `serve` that updates an
   * entity with a lifecycle gives its `update` usecase these; the arrival writes the state only through one of them. Absent on every other usecase.
   */
  arrivalTransitions?: string[];
  /**
   * d1_272: the field of the message the arrival reads that names the state, when its values are exactly the states the `arrivalTransitions` lead to
   * (`CmAgentDraftReadyInput.status: 'ready' | 'refused'`). The usecase chooses the transition by it. Absent when no field of the message has those values.
   */
  stateFrom?: string;
  /** The sources chosen for the required fields of its call that no field names (d1_269). Absent when none was asked or answered. */
  callInputs?: D1CallInput[];
}

/** Where the value of a required field of an outside call comes from (d1_269). `entity`: the field of the record the id `idFrom` of the input points to; the id absent, the value is empty. */
export type D1CallInputSource =
  | { kind: 'input'; field: string }
  | { kind: 'entity'; entity: string; field: string; idFrom: string };

/** The source the model chose for one required field of the call of a usecase. */
export interface D1CallInput {
  /** `<connectionId>.<operationId>`. */
  call: string;
  field: string;
  from: D1CallInputSource;
}

/** One required field of a call with no source by name, and the sources the code offers for it (the model chooses, resolve25). */
export interface D1CallInputGap {
  usecaseId: string;
  /** `<connectionId>.<operationId>`. */
  call: string;
  field: string;
  /** `input:<name>` or `entity:<Entity>.<field>@<name>`. Never `none`. */
  candidates: string[];
  /** What the code knows to say about the field and each candidate, for the model. */
  reason: string;
}

/** The route a `derivedRead` unit of resolve25 is named by, per entity: `derivedRead:<entityId>`. The unit of a usecase call is `usecase:<usecaseId>`. */
export const D1_DERIVED_ROUTE_PREFIX = 'derivedRead:';

/** The route a request-source unit of resolve25 is named by, per entity: `requestSources:<entityId>`. */
export const D1_REQUEST_SOURCES_ROUTE_PREFIX = 'requestSources:';

/** The route a request-value unit of resolve25 is named by, per qry: `requestValue:<route>`. */
export const D1_REQUEST_VALUE_ROUTE_PREFIX = 'requestValue:';

/** The route a field-origin unit of resolve25 is named by, per field: `fieldOrigin:<Entity>.<field>`. */
export const D1_FIELD_ORIGIN_ROUTE_PREFIX = 'fieldOrigin:';
/** d1_425: one fixed value of an arrival, `arrivalValue:<publisher>.<event>:<field>`. It has no contract route. */
export const D1_ARRIVAL_VALUE_ROUTE_PREFIX = 'arrivalValue:';

/** d1_429: what the module does when the person of an arrival is not found, `arrivalNotFound:<publisher>.<event>:<Entity>`. It has no contract route. */
export const D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX = 'arrivalNotFound:';

/** d1_436: the target of a `record` that names none, `recordTarget:<Entity>.<path>`. It has no contract route. */
export const D1_RECORD_TARGET_ROUTE_PREFIX = 'recordTarget:';

/** The route an MDM-argument unit of resolve25 is named by, per route field: `mdmArgument:<route>.<field>`. */
export const D1_MDM_ARGUMENT_ROUTE_PREFIX = 'mdmArgument:';

/** d1_418 s1: the route a process-opener unit of resolve25 is named by, per process: `processOpener:<processId>`. */
export const D1_PROCESS_OPENER_ROUTE_PREFIX = 'processOpener:';

/**
 * d1_413 s2: where a `filledBy: system` field of an entity a write usecase stores gets its value.
 * The code closes the candidates (`input`, `session` only for a person role, `fromRelated:<relationship>.<field>`, `resolve:<capability>`). No `none`.
 */
/**
 * d1_414 s2a: one input field of a route whose `uses` include a `create` of an entity a `resolve:*` field origin names.
 * The code closes the candidates from the role that field points at. `none` is always last.
 */
export interface D1MdmArgumentGap {
  /** Contract route, `inscricaoEvento.eventos_publico.registerToEvent`. */
  route: string;
  /** Scalar input path. Nested members use dots (`event.id`). */
  field: string;
  /** Closed choices. `none` is last. */
  candidates: string[];
  /** What the model reads: the field path, its type, and the route input text. */
  description: string;
}

export interface D1FieldOriginGap {
  entityId: string;
  /** Field path. Nested scalars use dots (`details.unitPrice`). */
  field: string;
  /** Closed choices, `input` first. Never includes `none`. */
  candidates: string[];
  /** Field description, the entity relationships and the MDM capabilities of the reference target. What the model reads. */
  description: string;
}

/**
 * d1_396 s2: a `ddm` the module reads (a read usecase of an entity with a window-read summary, `read.window` or `aggregate.byWindow`) is computed from other entities of the module. Which ones is an open
 * part of resolve25: the code closes the candidates (the other entities with a port or a table in the plan, and those with a selected `list`), the model chooses one or more or none, reading `description`.
 */
export interface D1DerivedSourcesGap {
  entityId: string;
  /** Other entities of the module with a port or a table in the plan, or with a selected `list` usecase. Sorted. Never `none`. */
  candidates: string[];
  /** The `description` of the entity in L4. Empty when it has none. */
  description: string;
  /** d1_424 s1: how the read is computed, one question per measure (and its filter), for the window and per group. Absent when the panel has nothing to ask. */
  asks?: D1DerivedAsk[];
}

/** d1_424 s1: one closed question about a `ddm` read. `path` is the answer key (`measure.<path>`, `measure.<path>.where`, `window.field`, `window.grain`, `group.<field>`); `candidates` never has `none`. */
export interface D1DerivedAsk {
  path: string;
  kind: 'derivedMeasure' | 'derivedWhere' | 'derivedWindow' | 'derivedGrain' | 'derivedGroup';
  reason: string;
  candidates: string[];
}

/** One other entity with a selected `list`, offered as a source of a calculated field (d1_399 s1). */
export interface D1RequestSourcesCandidate {
  entityId: string;
  title: string;
  /** The L4 relationship with the asked entity, or empty when there is none. */
  relationship: string;
}

/**
 * d1_399 s1: which other lists a request may need to compute a derived field. One gap per `moduleDatabase` entity
 * with a derived field (not `id`/`version`/`filledBy: system`, not a `ddm`, not a role), and one per qry whose
 * output is a value. The model chooses; `none` and a missing answer leave `uses` as they are.
 */
export interface D1RequestSourcesGap {
  /** Present on the entity question. */
  entityId?: string;
  /** Present on the route question (`requestValue:<route>`). */
  route?: string;
  candidates: D1RequestSourcesCandidate[];
  /** Descriptions of the derived fields, or the route `processing` text. */
  description: string;
}

export interface D1SelectedPort {
  portId: string;
  entity: string;
  status: D1ActiveStatus;
}

export interface D1SelectedTable {
  tableId: string;
  entity: string;
  status: D1ActiveStatus;
}

export interface D1PlannedFile {
  id: string;
  artifactType: string;
  defPath: string;
  action: D1FileAction;
  identity: string;
  ownerRefs: string[];
  dependsOn: string[];
  /** Present only when this receipt inventoried the bytes at defPath. */
  contentHash?: string;
}

export interface D1RemovedItem {
  kind: string;
  id: string;
  defPath: string | null;
  inventoried: boolean;
  contentHash?: string;
  /** d1_250: a def the D1 wrote that no plan carries and the L4 did not list: it is inventoried and KEPT (nothing deletes it). A route the plan does not know may use it. */
  unplanned?: boolean;
}

export interface D1InputSnapshot {
  schemaVersion: typeof D1_INPUT_VERSION;
  project: number;
  moduleName: string;
  device: 'web';
  plannerRun: D1PlannerRun | null;
  sources: D1SourceDigest[];
  selection: {
    pages: Array<{ pageId: string; routes: string[] }>;
    requests: D1SelectedRequest[];
    usecases: D1SelectedUsecase[];
    ports: D1SelectedPort[];
    tables: D1SelectedTable[];
    entities: string[];
    outbound: string[];
    /** The required fields of a call that no field of the usecase names (d1_269). Present only when there is one. */
    callInputGaps?: D1CallInputGap[];
    /** The entities a `ddm` read may be computed from (d1_396 s2). Present only when there is one. */
    derivedSourcesGaps?: D1DerivedSourcesGap[];
    /** The sources chosen for each of those, by entity: empty until resolve25 answers, or when it answers `none`. Present with `derivedSourcesGaps`. */
    derivedSources?: Record<string, string[]>;
    /** d1_424 s1: what resolve25 answered for each panel, by entity: the operation and source of each measure, the window and the groups. Present with the asks. */
    derivedReads?: Record<string, D1DerivedReadAnswers>;
    /** The entities and value-output routes whose calculated fields may come from another list (d1_399 s1). Present only when there is one. */
    requestSourcesGaps?: D1RequestSourcesGap[];
    /** The sources chosen for each of those, by entityId or route: empty until resolve25 answers, or when it answers `none`. Present with `requestSourcesGaps`. */
    requestSources?: Record<string, string[]>;
    /** Where each `filledBy: system` field of a written entity comes from (d1_413 s2). Present only when there is one. */
    fieldOriginGaps?: D1FieldOriginGap[];
    /** `<Entity>.<field>` → the accepted choice. A field still unanswered is absent. Present with `fieldOriginGaps`. */
    fieldOrigins?: Record<string, string>;
    /**
     * d1_414 s2a: which input of a route that writes an entity through `resolve:*` feeds the MDM call.
     * Present only when there is one. Absent, the snapshot matches a run that never asked.
     */
    mdmArgumentGaps?: D1MdmArgumentGap[];
    /** `<route>.<field>` → the accepted choice. A field still unanswered is absent. Present with `mdmArgumentGaps`. */
    mdmArguments?: Record<string, string>;
    /** d1_415: arrivals whose route was not born. Absent when there is none, so a snapshot without one stays the same. */
    pendingArrivals?: D1PendingArrival[];
    /** d1_425: the empty rows of an arrival map that ask for a fixed value. Absent when there is none. */
    /** d1_426: the plugins of the L4 the platform does not implement. Present only when there is one; the report lists them as `pluginGaps`. */
    pluginGaps?: D1PluginGap[];
    arrivalValueGaps?: D1ArrivalValueGap[];
    /** d1_429: the arrivals that find a role of the MDM by the id of the map and ask what to do when it is not there. Absent when there is none. */
    arrivalNotFoundGaps?: D1ArrivalNotFoundGap[];
    /** d1_436: the `record` fields that name no target and ask for one. Absent when there is none. */
    recordTargetGaps?: D1RecordTargetGap[];
    /** d1_436: the accepted answers, `<Entity>.<path>` → an entity of the module or `none`. Present with the gaps. */
    recordTargets?: Record<string, string>;
    /** d1_425: the values that passed the check, held arrivals included. Present with the gaps; the report lists them as `arrivalValues`. */
    arrivalValues?: D1ArrivalValue[];
  };
  files: D1PlannedFile[];
  removed: D1RemovedItem[];
  problems: D1InputProblem[];
  consumersReleased: boolean;
  snapshotHash: string;
}

export function inputPaths(moduleName: string): {
  module: string;
  journeyIndex: string;
  ontologyIndex: string;
  rules: string;
  workflows: string;
  access: string;
  integration: string;
  menu: string;
  needs: string;
  backend: string;
  effort: string;
  planner: string;
} {
  const root = `l4/${moduleName}`;
  return {
    module: `${root}/module.defs.ts`,
    journeyIndex: `${root}/journeys/index.defs.ts`,
    ontologyIndex: `${root}/ontology/index.defs.ts`,
    rules: `${root}/rules.defs.ts`,
    workflows: `${root}/workflows.defs.ts`,
    access: `${root}/access.defs.ts`,
    integration: `${root}/integration.defs.ts`,
    menu: `${root}/pool/l2/web/menu.json`,
    needs: `${root}/pool/l1/web/needs.json`,
    backend: `${root}/pool/l2/web/backend.json`,
    effort: `${root}/pool/l2/web/effort.json`,
    planner: `${root}/pool/l1/pipeline.json`,
  };
}

export function journeyPath(moduleName: string, journeyId: string): string {
  return `l4/${moduleName}/journeys/${journeyId}.defs.ts`;
}

export function entityPath(moduleName: string, entityId: string): string {
  return `l4/${moduleName}/ontology/${entityId}.defs.ts`;
}

export function contractPath(moduleName: string, pageId: string): string {
  return `l2/${moduleName}/web/contracts/${pageId}.defs.ts`;
}

/**
 * Catalog file an entity def cites. An `external` entity names its connection by `connectionId` and nothing else
 * (no `source`, no fallback): the file is the one `refs` gives for that id (the resolver of `entityCatalog.ts`: the platform file, or the
 * declaration a sibling generated), or the one `catalogFilePath` gives when nobody resolved it. Any other entity cites it by `source`.
 * Empty when there is none.
 */
export function entityCatalogSource(body: unknown, refs?: Readonly<Record<string, string>>): string {
  const record = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  if (record.kind === 'external') {
    const connectionId = externalConnectionId(record);
    return (connectionId && refs?.[connectionId]) || catalogFilePath(connectionId);
  }
  return typeof record.source === 'string' ? record.source.trim() : '';
}

export function isSafeToken(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]*$/.test(value);
}

export function lowerFirst(value: string): string {
  return value ? `${value.charAt(0).toLowerCase()}${value.slice(1)}` : value;
}
