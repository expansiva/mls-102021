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
