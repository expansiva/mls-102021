/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/checkedByRequest.ts" enhancement="_blank"/>

// d1_423 s1: the reference a route already checks goes marked to the write usecase. A `create` or `update` of an entity E that points (fk N:1, from E) to an
// `external` entity T by a field F carries `checkedByRequest: [{ field: F, entity: T, usecase: <list of T> }]` when every path that reaches it checks F:
// only routes call it, and each of those routes reads the list of T and receives F. No text of a rule or of a title is read: the fact is the reference.

export interface D1CheckedByRequest {
  field: string;
  entity: string;
  usecase: string;
}

export interface CheckedUsecase {
  usecaseId: string;
  entity: string;
  operation: string;
  routes: readonly string[];
  /** Processes whose task applies the usecase (d1_416). */
  processes?: readonly string[];
  call?: string;
  calls?: readonly string[];
}

export interface CheckedRequest {
  route: string;
  uses: readonly string[];
  /** Set on an arrival (an `inbound` event or a `serve` line), never on a route a person calls. */
  consumes?: string;
  serves?: string;
}

export interface CheckedByRequestInput {
  usecase: CheckedUsecase;
  usecases: readonly CheckedUsecase[];
  requests: readonly CheckedRequest[];
  /** The ontology body of an entity, or null. `kind === 'external'` is the criterion the defs already uses for an entity kept outside. */
  bodyOf: (entityId: string) => unknown;
  /** The top-level input fields the contract of the route declares, or null when the contract is not read. */
  routeInput: (route: string) => readonly string[] | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function callsOf(usecase: CheckedUsecase): string[] {
  return usecase.calls && usecase.calls.length > 0 ? [...usecase.calls] : usecase.call ? [usecase.call] : [];
}

/** The fk N:1 references that leave `entityId` for an entity kept outside: `[field, target]`, sorted by field. */
function externalReferences(entityId: string, body: unknown, bodyOf: (entityId: string) => unknown): Array<[string, string]> {
  if (!isRecord(body) || !isRecord(body.relationships)) return [];
  const out: Array<[string, string]> = [];
  for (const relationship of Object.values(body.relationships)) {
    if (!isRecord(relationship) || relationship.mode !== 'fk' || relationship.cardinality !== 'N:1' || relationship.direction === 'to') continue;
    if (typeof relationship.via !== 'string' || typeof relationship.to !== 'string') continue;
    const [owner, field] = relationship.via.split('.');
    if (owner !== entityId || !field) continue;
    const target = bodyOf(relationship.to);
    if (!isRecord(target) || target.kind !== 'external') continue;
    if (!out.some(([name, to]) => name === field && to === relationship.to)) out.push([field, relationship.to]);
  }
  return out.sort(([left], [right]) => left.localeCompare(right));
}

export function checkedByRequestOf(input: CheckedByRequestInput): D1CheckedByRequest[] {
  const { usecase } = input;
  if (usecase.operation !== 'create' && usecase.operation !== 'update') return [];
  if (usecase.routes.length === 0 || (usecase.processes?.length ?? 0) > 0) return [];
  const body = input.bodyOf(usecase.entity);
  if (isRecord(body) && body.kind === 'external') return [];
  const using = input.requests.filter(request => request.uses.includes(usecase.usecaseId));
  // Only routes call it: an arrival (inbound or serve) reaches the usecase with no route that checked the reference.
  if (using.length === 0 || using.some(request => request.consumes || request.serves)) return [];
  if (usecase.routes.some(route => !using.some(request => request.route === route))) return [];
  const out: D1CheckedByRequest[] = [];
  for (const [field, target] of externalReferences(usecase.entity, body, input.bodyOf)) {
    const lists = input.usecases.filter(item => item.entity === target && item.operation === 'list');
    // d1_423 condition 3: a usecase that calls what reads the target checks it itself.
    const targetCalls = new Set(input.usecases.filter(item => item.entity === target).flatMap(callsOf));
    if (callsOf(usecase).some(call => targetCalls.has(call))) continue;
    const common = lists
      .filter(list => using.every(request => request.uses.includes(list.usecaseId)))
      .map(list => list.usecaseId)
      .sort((left, right) => left.localeCompare(right))[0];
    if (!common) continue;
    if (!using.every(request => input.routeInput(request.route)?.includes(field))) continue;
    out.push({ field, entity: target, usecase: common });
  }
  return out;
}
