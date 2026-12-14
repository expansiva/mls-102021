/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50Contracts.ts" enhancement="_blank"/>

import type { D1CallInput } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';
import type { D1CheckedByRequest } from '/_102021_/l2/helpers/l1Defs/d1Legacy/usecases50CheckedByRequest.js';
import type { D1ChildWriter } from '/_102021_/l2/helpers/l1Defs/d1Legacy/usecases50ChildWriters.js';
import type { D1DerivedRead } from '/_102021_/l2/helpers/l1Defs/d1Legacy/usecases50DerivedRead.js';

export const D1_USECASE_VERSION = '2026-10-01-d1-usecases-v2' as const;

interface D1UsecaseField {
  name: string;
  type: string;
  derived: boolean;
  /** Copied from the ontology. Never inferred from the field name. */
  writePrecondition?: boolean;
  /** True when the ontology field or an ancestor is not required. */
  optional?: boolean;
}

interface D1UsecaseTransition {
  transitionId: string;
  from: string[];
  to: string;
  by: string[];
  ruleRefs: string[];
  /** Field paths the ontology names. Empty when that transition declares none. */
  payload?: string[];
  description?: string;
}

interface D1UsecaseEntity {
  entityId: string;
  storageTarget: string;
  defPath: string;
  /** Empty when the ontology names none. The step does not invent one. */
  namespace: string;
  fields: D1UsecaseField[];
  transitions: D1UsecaseTransition[];
  rules: Array<{ ruleId: string; owner: 'module' | 'platform'; source?: string }>;
  /** Ontology unique keys. Empty when the entity draft did not carry them. */
  uniqueKeys?: string[][];
  enumerations: Array<{ path: string; values: string[] }>;
  /** Capability ids the ontology declares. Absent when this step was not given the body. */
  capabilities?: string[];
  /** Non-derived platform field paths. The MDM binding maps each one to a facade patch key. */
  platformFields?: string[];
  /** L4 relationships. Used to place a fromRelated read and a 1:N child. Absent on a hand-built fixture. */
  relationships?: Array<{ id: string; to: string; cardinality: string }>;
  /** Scalar ref path → target entity ids. */
  fieldRefs?: Record<string, string[]>;
  /** Set only when the ontology declares a window-read summary (`read.window` or `aggregate.byWindow`). */
  derivedRead?: D1DerivedRead;
  /** Gaps from that read. Empty when `derivedRead` is complete. */
  derivedReadProblems?: string[];
}

interface D1PortSignature {
  name: string;
  params: string[];
  returns: string;
}

interface D1UsecasePort {
  portId: string;
  entityId: string;
  defPath: string;
  methods: string[];
  signatures?: D1PortSignature[];
}

interface D1UsecaseSelection {
  usecaseId: string;
  entity: string;
  operation: string;
  /** L4 `transitionId`. Set when `operation` is `transition`. */
  transitionRef?: string;
  /** L4 `transitionId`s (`by: []`) a `serve` arrival applies through this `update` (d1_259 s1c). Absent otherwise. */
  arrivalTransitions?: string[];
  /** d1_272: the field of the message that names the state the arrival moves the record to (see the input20 contract). Absent otherwise. */
  stateFrom?: string;
  /** The sources chosen for the required fields of its call that no field names (d1_269). */
  callInputs?: D1CallInput[];
  /** d1_426: the plugins of the L4 the platform lacks that the steps lead this usecase to (`{ pluginId, steps }`). Absent when none. */
  pluginsUnavailable?: Array<{ pluginId: string; steps: string[] }>;
  /** d1_423: the references the route checks (see `checkedByRequest.ts`). Absent when none. */
  checkedByRequest?: D1CheckedByRequest[];
  /** d1_433: the entities the L4 step of the operation lists in `affects` (see `affectsOfOperation`). Absent when none. */
  affects?: string[];
  routes: string[];
  defPath: string;
  /** d1_446: the mapped person id of an arrival that only marks this role. Absent on any other usecase. */
  arrivalRoleKey?: string;
}

interface D1OutboundEvent {
  eventId: string;
  on: string;
  kind?: string;
  to?: string;
  description?: string;
}

interface D1ContractSource {
  pageId: string;
  path: string;
  source: string;
}

interface D1WorkerPort {
  kind: 'port';
  call: string;
  port: string;
}

interface D1WorkerRule {
  kind: 'rule';
  ruleId: string;
}

interface D1WorkerMdm {
  kind: 'mdm';
  namespace: string;
  /** Facade method the model named. Not trusted until the gate matches it to a capability. */
  call: string;
  entity: string;
  /** Capability this step claims to execute. */
  capability: string;
}

interface D1WorkerTransition {
  kind: 'transition';
  transitionId: string;
  payload: string[];
}

interface D1WorkerEffect {
  kind: 'effect';
  eventId: string;
}

interface D1WorkerTransaction {
  kind: 'transaction';
  boundary: string;
}

interface D1WorkerContext {
  kind: 'context';
  source: string;
}

type D1WorkerStep =
  | D1WorkerPort
  | D1WorkerRule
  | D1WorkerMdm
  | D1WorkerTransition
  | D1WorkerEffect
  | D1WorkerTransaction
  | D1WorkerContext;

/** One model reply, already parsed. Operational means the reply never arrived. */
interface D1UsecasePlanInput {
  usecaseId: string;
  steps: D1WorkerStep[];
  operational?: boolean;
  trace?: string;
}

/** A source the snapshot approved, or a file that was missing or had changed. */
interface D1SourceFinding {
  code: 'SOURCE_ABSENT' | 'SOURCE_CHANGED' | 'RULE_TEXT_ABSENT' | 'CONTRACT_UNPARSED';
  path: string;
  message: string;
}

interface D1SourceHash {
  path: string;
  sha256: string;
}

interface D1SourceText {
  path: string;
  text: string;
}

/**
 * One applicability row. `enforcement` is the status of this obligation.
 * `local` runs in the usecase. `delegated` would name a structured method; the catalog has none.
 * `pending` is a gap and is not a step. An empty `ruleId` is the storage unique-key row, not a rule.
 */
interface D1RulePlanRow {
  ruleId: string;
  origin: string;
  consumer: string;
  enforcement: 'local' | 'delegated' | 'pending';
  gap: string;
}

/** One rule the operation is subject to. The text is the source, not a summary. */
interface D1RuleText {
  ruleId: string;
  owner: 'module' | 'platform';
  source: string;
  text: string;
}

interface D1ContractPath {
  path: string;
  type: string;
  optional: boolean;
}

interface D1AccessGrant {
  grantId: string;
  actorRef: string;
  scope: string;
  anchorEntity: string;
  scopeDetail: string;
  disclosure: string;
  disclosureDetail: string;
  allowedFields: string[];
}

interface D1RouteContext {
  route: string;
  page: string;
  contractPath: string;
  inputSymbol: string;
  outputSymbol: string;
  inputFields: D1ContractPath[];
  outputFields: D1ContractPath[];
  /** Set when this route's contract does not bind the route. Not a second type. */
  unbound: string;
  access: D1AccessGrant[];
}

interface D1CapabilityText {
  name: string;
  text: string;
}

interface D1JourneyContext {
  journeyId: string;
  path: string;
  actorRef: string;
  goal: string;
  steps: Array<{ stepId: string; kind: string; transitionRef: string; description: string }>;
}

/**
 * Business context for one usecase. Contract symbols stay a reading of the L2
 * source. This is not a DTO the gate trusts instead of that source.
 */
interface D1UsecaseContext {
  usecaseId: string;
  lifecycle: boolean;
  transition: {
    transitionId: string;
    from: string[];
    to: string;
    by: string[];
    ruleRefs: string[];
    payload: string[];
    description: string;
  } | null;
  /** d1_259 s1c: the process transitions an arrival applies through this `update`. Empty on every other operation. */
  arrivalTransitions: Array<{ transitionId: string; from: string[]; to: string; ruleRefs: string[]; payload: string[]; description: string }>;
  capabilities: D1CapabilityText[];
  effectiveFields: string[];
  routes: D1RouteContext[];
  /** Rules this operation enforces. Pending obligations are not in this list. */
  rules: D1RuleText[];
  rulePlan: D1RulePlanRow[];
  /** Texts for pending rows. Not offered to the worker as steps. */
  pendingRules: D1RuleText[];
  portId: string;
  portMethods: D1PortSignature[];
  effects: D1OutboundEvent[];
  journeys: D1JourneyContext[];
  findings: D1SourceFinding[];
  sources: D1SourceHash[];
}

/** The human prompt that was handed to the worker, plus the hashes it was built from. */
export interface D1PromptEvidence {
  usecaseId: string;
  bytes: number;
  sha256: string;
  snapshotHash: string;
  sourceHashes: D1SourceHash[];
  text: string;
}

export interface D1UsecaseRequest {
  project: number;
  moduleName: string;
  usecases: D1UsecaseSelection[];
  ports: D1UsecasePort[];
  entities: D1UsecaseEntity[];
  /** Ids only. The gate uses this catalog to validate a returned id. */
  moduleRules: string[];
  outbound: D1OutboundEvent[];
  contracts: D1ContractSource[];
  contexts?: D1UsecaseContext[];
  /** d1_221: entities the L4 says are written by their parent (the NS5 rule). Their port is a dependency of the usecases that write the parent. */
  childWriters?: D1ChildWriter[];
  /** d1_413: `<Entity>.<field>` → accepted origin. Absent when the module asked nothing. */
  fieldOrigins?: Record<string, string>;
  /** d1_414 s2b: `<route>.<field>` → `contact:<tipo>` | `document:<tipo>` | `name` | `none`. Absent when no route asked. */
  mdmArguments?: Record<string, string>;
  sourceFindings?: D1SourceFinding[];
  sourceHashes?: D1SourceHash[];
  /** Raw dependency texts. The fidelity reader uses these, not the draft. */
  files?: D1SourceText[];
  plans: D1UsecasePlanInput[];
  llmCalls: number;
}
