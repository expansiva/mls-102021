/// <mls fileReference="_102021_/l2/helpers/l1Defs/l1DefsTypes.ts" enhancement="_blank"/>

/** One route's answer. `endpoint` is one route object from an endpoint def. `usecases` are whole use-case defs. */
export interface RouteAnswer {
  route: string;
  endpoint: EndpointRoute;
  usecases: UsecaseDef[];
  contractIssues: ContractIssue[];
}

export interface ContractIssue {
  kind?: string;
  what?: string;
  why?: string;
  goesTo?: string;
  effect?: string;
}

export interface EndpointRoute {
  route: string;
  kind: 'qry' | 'cmd';
  calls: EndpointCall[];
  output?: Record<string, string>;
  unavailable?: UnavailableRoute;
  rulesCovered?: Record<string, string>;
  gaps?: ContractIssue[];
  plannedCallsWhenL4Answers?: string;
}

export interface EndpointCall {
  as: string;
  usecase: { nome: string; arquivo: string };
  args?: Record<string, Origin | Record<string, Origin>>;
  want?: string[];
}

/** A fixed value, or a path (`input.*`, `session.*`, `<as>.*`). */
export type Origin = string | LiteralOrigin;

export interface LiteralOrigin {
  literal: unknown;
  why: string;
}

export interface UnavailableRoute {
  code: string;
  status: number;
  missing: string;
  improve: string;
  convention?: string;
}

export interface UsecaseDef {
  artifactType: 'l1Usecase';
  schemaVersion: '2026-12-14-d1v2';
  generatedBy: 'agentDefsL1';
  usecaseId: string;
  purpose?: string;
  kind?: string;
  input: Record<string, UsecaseField>;
  output: Record<string, UsecaseField>;
  reads: UsecaseRead[];
  checks: UsecaseCheck[];
  writes: UsecaseWrite[];
  events: UsecaseEvent[];
  authority: UsecaseAuthority[];
  paging?: UsecasePaging;
  computes?: UsecaseCompute[];
  actor?: Record<string, string>;
  transaction?: string;
}

export interface UsecaseField {
  type?: string;
  required?: boolean;
  optional?: boolean;
  from?: string;
  description?: string;
}

export interface UsecaseRead {
  as: string;
  entity: string;
  store: string;
  capability: string;
  where?: Record<string, string>;
  order?: number;
  /** Record at hand on `items[]` (convention 41). Valid only when this list read declares it. */
  itemAs?: string;
}

export interface UsecasePaging {
  order: number;
  sort?: string;
  sortSource?: string;
  as: string;
}

export interface UsecaseCheck {
  ruleId?: string;
  variant?: string;
  kind?: string;
  when?: string;
  condition?: string;
  order?: number;
  unavailableWhen?: string;
  improve?: string;
  interpretation?: Interpretation;
  onFail?: { code?: string; status?: number; ruleId?: string | null };
}

export interface Interpretation {
  reading?: string;
  basedOn: string[];
  /** Written by the gate, not by the model. See `interpretationCause`. */
  improve?: string;
}

/** Convention 39. The same cause on several items is one report (convention 40). */
export function interpretationCause(ruleId: string | undefined, basedOn: readonly string[]): string {
  if (ruleId) return `ambiguity.${ruleId}`;
  const first = basedOn[0] ?? '';
  const hash = first.lastIndexOf('#');
  const id = hash >= 0 ? first.slice(hash + 1) : first;
  return `ambiguity.${id}`;
}

export interface UsecaseWrite {
  as?: string;
  entity: string;
  store: string;
  operation: string;
  fields?: Record<string, string>;
  order?: number;
}

export interface UsecaseEvent {
  eventId: string;
  on?: string;
  payload?: string;
}

export interface UsecaseAuthority {
  actor: string;
  grant: string;
  entity?: string;
  access?: string;
  disclosure?: string;
  for?: string;
}

export interface UsecaseCompute {
  field?: string;
  ruleId?: string;
  formula?: string;
  interpretation?: Interpretation;
}

/** Fase 3 defs (d1_474). The materializer still reads the types above; these are the new shapes. */
export const L1_DEFS_SCHEMA_VERSION = '2026-12-15-d1v3';

export type L1EndpointStatus = 'needs' | 'ready' | 'unavailable';

export interface L1EndpointFile {
  artifactType: 'l1Endpoint';
  schemaVersion: typeof L1_DEFS_SCHEMA_VERSION;
  generatedBy: 'agentDefsL1';
  page: string;
  contract: string;
  routes: L1EndpointDef[];
}

/**
 * One route in a stage-3 endpoint file: prose `needs`, no use cases yet.
 * The fields of {@link L1EndpointDef} are the earlier shape and do not belong here.
 */
export interface L1EndpointProse {
  route: string;
  /** `route` with every `.` replaced by `_`. */
  function: string;
  contract: string;
  needs: string[];
  usecases: string[];
}

export interface L1EndpointDef {
  route: string;
  kind: 'qry' | 'cmd';
  status: L1EndpointStatus;
  actors: string[];
  needs: L1Need[];
  calls: L1Call[];
  output?: Record<string, string>;
  authority: L1Authority[];
  gaps: L1Gap[];
  unavailable?: L1Unavailable;
}

/** A reading the L4 does not state. The model writes `reading` and `basedOn`. The code stamps `cause` with `interpretationCause`. */
export interface L1Interpretation {
  reading: string;
  basedOn: string[];
  cause: string;
}

export type L1NeedSlice = 'list' | 'record' | 'loose' | 'write';

export interface L1Need {
  needId: string;
  /** Slice entity. The code fills it; the model does not. */
  entity?: string;
  /** `list`, `record` or `loose` for an output group; `write` for the route's write. */
  slice?: L1NeedSlice;
  /** Custom grant ids the slice must call. The code fills them from the actor scope. */
  mustCall?: string[];
  /** Closed list the model may pick `rules` from. The code fills it. */
  candidateRules?: string[];
  /** Refusal category to HTTP status. The code copies the fixed map. */
  refusals?: Record<string, number>;
  purpose: string;
  params: L1NeedParam[];
  wants: string[];
  writes: boolean;
  rules: string[];
  /** Required. Empty when the need adds no reading of its own. */
  interpretations: L1Interpretation[];
  /**
   * A value of the output the L4 has no field for, worked out from L4 data (d1_476 s7). Optional in the def and written only when not empty.
   * `how` is the calculation in words, written by the model; the code never reads, judges or changes it.
   */
  computed?: L1NeedComputed[];
  /** Required: `null` when the output is not paged. `page` and `pageSize` come from `input.*`; `leaves` are output leaves of the paging envelope (the use case's `paging` owns them, the L4 does not). */
  paging: L1NeedPaging | null;
}

export interface L1NeedComputed {
  /** The output leaf, as in `wants`. */
  leaf: string;
  /** The rules of the L4 that say how it is worked out. May be empty when a reading of the need says it. */
  rules: string[];
  /** Every datum the calculation uses: an L4 field or a name a port returns. */
  from: string[];
  /** The calculation in words. */
  how: string;
}

export interface L1NeedPaging {
  page: string;
  pageSize: string;
  leaves: string[];
}

export type L1NeedDest = 'paging' | 'identity' | 'writeField' | 'filter';

export interface L1NeedParam {
  name: string;
  type: string;
  /** `input.<path>`, `session.<x>`, or `<needId>.<field>`. */
  from: string;
  /** Where the leaf goes. The code fills it for every input leaf. */
  dest?: L1NeedDest;
  /** Set when `dest` is `writeField`: the port `writeFields` path the name matched. */
  path?: string;
}

export interface L1Call {
  as: string;
  needId: string;
  usecase: { name: string; file: string } | null;
  args: Record<string, string>;
  want: string[];
}

export interface L1Authority {
  actor: string;
  grant: string;
  entity: string;
  access: string;
  disclosure: string;
  for: string;
}

/** The model writes `what` and `basedOn`. The code stamps `cause` (the Improve report needs it). */
export interface L1Gap {
  what: string;
  basedOn: string[];
  cause: string;
}

/**
 * The error a route answers while the module cannot (convention 37), in the shape of the platform error: `code`, `message`, `details`, status.
 * `MODULE_DEFINITION_MISSING` says the module definition (the L4) lacks something; `ROUTE_UNAVAILABLE` says the generation of the route did not finish.
 */
export interface L1Unavailable {
  code: 'MODULE_DEFINITION_MISSING' | 'ROUTE_UNAVAILABLE';
  status: 501;
  message: string;
  /** `words` (d1_477 s1a): what is missing in the words of the L4 (the text of the rule, the description of the field) or, for a name the L4 does not have, the text of the gap. Optional: a def written before it has none. */
  details: { missing: Array<{ cause: string; what: string; words?: string }>; generator?: string };
  improve: string;
  convention?: string;
}

export interface L1UsecaseDef {
  artifactType: 'l1Usecase';
  schemaVersion: typeof L1_DEFS_SCHEMA_VERSION;
  generatedBy: 'agentDefsL1';
  usecaseId: string;
  purpose: string;
  input: Record<string, L1Field>;
  output: Record<string, L1Field>;
  /** Passed in as an argument. Not read from the session. */
  actor: Record<string, string>;
  reads: L1Read[];
  checks: L1Check[];
  computes: L1Compute[];
  writes: L1Write[];
  events: L1Event[];
  paging?: L1Paging;
  /** Required when `writes` is not empty. A read-only use case has none. */
  transaction?: string;
  authority: L1Authority[];
  serves: L1Serves[];
}

export interface L1Field {
  type: string;
  required?: boolean;
}

export interface L1Read {
  as: string;
  entity: string;
  store: string;
  capability: string;
  /** The port the read goes through and the function of that port. */
  port: string;
  function: string;
}

export interface L1Check {
  /** 403 and 422 cite a rule of `rules.defs`. */
  rule?: string;
  /** 404 cites the `grantId` of `access.defs` whose entity the record belongs to. */
  grant?: string;
  when: string;
  /** 404 or 403: a record (not visible, not allowed). 422: a rule of the L4 on the value of the input. 409: the version of the record read is not the version received (cites no rule and no grant). */
  error: 404 | 403 | 422 | 409;
}

export interface L1Compute {
  field?: string;
  rule?: string;
  formula?: string;
}

export interface L1Write {
  entity: string;
  store: string;
  operation: string;
  /** The entity fields this write stores (paths). A field the L4 marks `derived` is refused by attribute. */
  fields: string[];
  /** The port the write goes through and the function of that port. */
  port: string;
  function: string;
}

export interface L1Event {
  eventId: string;
}

export interface L1Paging {
  order: number;
  as: string;
}

/** Maps each need param name to a use-case input name. */
export interface L1Serves {
  endpoint: string;
  needId: string;
  args: Record<string, string>;
  /** Only when the use case returns two collections: the endpoint collection (`rows[]`) -> the collection of the use case. */
  output?: Record<string, string>;
}

/** One def file the refusal scan looks at. `def` is the parsed artifact. */
export interface L1NamedDef {
  file: string;
  def: unknown;
}
