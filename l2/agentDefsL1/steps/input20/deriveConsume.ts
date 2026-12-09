/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/deriveConsume.ts" enhancement="_blank"/>

// d1_217: the route that receives a module event. The L4 says it in `integration.defs.ts`, on an `inbound` line of `kind: 'event'`
// (`from`, `writes`, `effect`). The line becomes one request of a pseudo-page named by the publisher module, with the mark
// `consumes: '<publisher>.<eventId>'` the platform delivers to, and it uses the usecase that does the effect on `writes`
// (the `consumer` of `inboundOperation`, support70). It is the same mould as the serve route: no contract, no output tree.

import { takeUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/deriveServe.js';
import {
  arrivalPendingText,
  isSafeToken,
  type D1ArrivalNotFoundGap,
  type D1ArrivalValue,
  type D1InboundMap,
  type D1InboundValue,
  type D1InputProblem,
  type D1PendingArrival,
  type D1PendingArrivalNeed,
  type D1SelectedRequest,
  type D1SelectedUsecase,
} from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { L1_OPERATIONS } from '/_102021_/l2/helpers/l1Defs/operations.js';
import { INBOUND_OPERATION_OF_EFFECT } from '/_102021_/l2/agentDefsL1/steps/input20/arrivalPairs.js';
import { isUpsert, upsertKeyOf, type ArrivalUpsert } from '/_102021_/l2/helpers/l1Defs/arrivalUpsert.js';
import { isRoleEntity, roleIdField, roleKeyFrom } from '/_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.js';
import { ns5ArrivalEffects, type Ns5ArrivalEntityEffects } from '/_102035_/l2/solution/arrivalEffects.js';
import { checkIntegrationFit, type IntegrationFitModule, type IntegrationFitNeed } from '/_102035_/l2/solution/integrationFit.js';
import type { Ns5IntegrationArtifact, Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';
import { mdmPlatformCatalog } from '/_102034_/l4/ontology/platform.defs.js';

/** Event ids the platform catalog declares. Read from `platform.defs.ts`, not from a list written here. */
function platformEventIds(): ReadonlySet<string> {
  return new Set(mdmPlatformCatalog.events.map(event => event.eventId));
}

/** One `inbound` line with `kind: 'event'`. `from: organization` is a route only for an event id the platform catalog declares (d1_443). */
export interface D1ConsumeLine {
  from: string;
  eventId: string;
  /** What the line does to each entity, from the one reader of the NS5 (d1_232). */
  entries: readonly Ns5ArrivalEntityEffects[];
  transitionRef: string;
  /** The `description` of the line (d1_425: what the event is, for the question of a fixed value). */
  description?: string;
  /** Present only when the L4 line has `maps`. Absent (`undefined`) keeps today's route, with no fit check. */
  maps?: readonly D1InboundMap[];
}
const CREATED = new Set<string>(L1_OPERATIONS.filter(operation => operation !== 'custom' && operation !== 'transition'));

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The event lines of the L4 `inbound`, in the L4 order. A line without a publisher module or with an unsafe id is left out. */
export function consumeLinesOf(integration: Readonly<Record<string, unknown>>): D1ConsumeLine[] {
  const lines: D1ConsumeLine[] = [];
  for (const row of Array.isArray(integration.inbound) ? integration.inbound : []) {
    if (!isRecord(row) || row.kind !== 'event') continue;
    const from = text(row.from);
    const eventId = text(row.event) || text(row.id);
    // d1_443: an organization event is the platform's. Any other id stays out (the reason is recorded in deriveConsumeRequests).
    if (!from || !isSafeToken(from) || !isSafeToken(eventId)) continue;
    if (from === 'organization' && !platformEventIds().has(eventId)) continue;
    const line: D1ConsumeLine = {
      from,
      eventId,
      entries: ns5ArrivalEffects(row, 'inbound').filter(entry => entry.entityId),
      transitionRef: text(row.transitionRef),
      ...(text(row.description) ? { description: text(row.description) } : {}),
    };
    if (Object.prototype.hasOwnProperty.call(row, 'maps')) line.maps = mapRows(row.maps);
    lines.push(line);
  }
  return lines;
}

export interface DeriveConsumeInput {
  moduleName: string;
  lines: readonly D1ConsumeLine[];
  usecases: D1SelectedUsecase[];
  problems: D1InputProblem[];
  entities: Readonly<Record<string, unknown>>;
  plannedIds: ReadonlyMap<string, string>;
  removedIds: ReadonlySet<string>;
  /** Page ids already taken (contract pages and connection pages): a publisher module with the same name would share their file. */
  takenPages: ReadonlySet<string>;
  /** The module integration, when the caller has it. Without it, the fit is read from the lines. */
  integration?: Readonly<Record<string, unknown>>;
  /** Publisher L4 keyed by module name. `null`: the publisher has no readable L4. Missing key is the same as `null`. */
  arrivalSiblings?: Readonly<Record<string, { integration: unknown; entities: readonly unknown[] } | null>>;
  /** d1_425: the fixed values that passed the check. A row with a value is no open need, and its `{ field, value }` goes to the map. */
  arrivalValues?: readonly D1ArrivalValue[];
  /** d1_429: what the prose says to do when the person of an arrival that finds a role of the MDM by the id of the map is not there. `answers` are keyed by `arrivalNotFoundKey`. */
  arrivalNotFound?: { gaps: readonly D1ArrivalNotFoundGap[]; answers: ReadonlyMap<string, string> };
  /** Arrivals whose route was not born (d1_415). */
  pendingArrivals?: D1PendingArrival[];
  /**
   * The request as it would be born, kept out of the returned list when the arrival is pending.
   * The caller still runs process and route assignment on it, so the usecases stay as they are today.
   */
  held?: D1SelectedRequest[];
}

/** An `from: organization` event that the catalog does not declare. The line never became a request. */
function noteUndeclaredOrganizationEvents(input: DeriveConsumeInput): void {
  const integration = input.integration;
  if (!integration || !Array.isArray(integration.inbound)) return;
  const catalog = platformEventIds();
  const path = `l4/${input.moduleName}/integration.defs.ts`;
  for (const row of integration.inbound) {
    if (!isRecord(row) || row.kind !== 'event' || text(row.from) !== 'organization') continue;
    const eventId = text(row.event) || text(row.id);
    if (!eventId || catalog.has(eventId)) continue;
    const consumes = `organization.${eventId}`;
    const route = `${input.moduleName}.organization.${eventId}`;
    input.problems.push({ severity: 'review', code: 'ORG_EVENT_NOT_IN_CATALOG', path, message: `Event ${consumes} is not declared in the platform catalog (mls-102034/l4/ontology/platform.defs.ts). No route.`, ownerRef: route } as D1InputProblem);
  }
}

function mapRows(value: unknown): D1InboundMap[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({ field: text(row.field), from: text(row.from) }));
}

function asOntology(entities: Readonly<Record<string, unknown>>): Ns5OntologyAnyEntity[] {
  return Object.values(entities).filter(isRecord) as unknown as Ns5OntologyAnyEntity[];
}

function siblingModule(value: { integration: unknown; entities: readonly unknown[] } | null): IntegrationFitModule | null {
  if (!value || !isRecord(value.integration)) return null;
  return {
    integration: value.integration as unknown as Ns5IntegrationArtifact,
    entities: value.entities.filter(isRecord) as unknown as Ns5OntologyAnyEntity[],
  };
}

/** Needs of each `<publisher>.<event>` line that has `maps`. Empty when no line has `maps`. */
function arrivalNeeds(input: DeriveConsumeInput): Map<string, IntegrationFitNeed[]> {
  const mapped = input.lines.filter(line => line.maps !== undefined);
  if (!mapped.length) return new Map();
  const siblings: Record<string, IntegrationFitModule | null> = {};
  for (const line of mapped) {
    const given = input.arrivalSiblings?.[line.from];
    siblings[line.from] = siblingModule(given === undefined ? null : given);
  }
  const integration = (input.integration ?? {
    inbound: input.lines.map(line => ({
      id: line.eventId,
      kind: 'event' as const,
      from: line.from,
      event: line.eventId,
      entityEffects: line.entries,
      ...(line.transitionRef ? { transitionRef: line.transitionRef } : {}),
      ...(line.maps !== undefined ? { maps: line.maps } : {}),
    })),
  }) as unknown as Ns5IntegrationArtifact;
  const report = checkIntegrationFit({
    moduleName: input.moduleName,
    module: { integration, entities: asOntology(input.entities) },
    siblings,
    previous: [],
  });
  return new Map(report.asConsumer.map(row => [row.key, row.needs]));
}

function pendingNeeds(needs: readonly IntegrationFitNeed[] | undefined, maps: readonly D1InboundMap[], valued: ReadonlySet<string> = new Set()): D1PendingArrivalNeed[] {
  const rows = (needs ?? maps.map(row => ({ field: row.field, from: row.from, status: 'noSource' as const })))
    .filter(need => need.status !== 'ok' && !valued.has(need.field));
  return rows.map(need => ({
    field: need.field,
    from: need.from,
    status: need.status === 'notMapped' || need.status === 'noSystem' ? need.status : 'noSource',
  }));
}

function usecaseRefusal(
  entity: string,
  operation: string,
  usecaseId: string,
  entities: Readonly<Record<string, unknown>>,
  plannedIds: ReadonlyMap<string, string>,
  removedIds: ReadonlySet<string>,
): string {
  if (!CREATED.has(operation)) return `Operation ${operation} is not created from the contract. It comes from the plan.`;
  if (!Object.prototype.hasOwnProperty.call(entities, entity)) return `Entity ${entity} is not in the module ontology.`;
  if (!isSafeToken(usecaseId)) return `Usecase id '${usecaseId}' is not an id.`;
  const prior = plannedIds.get(usecaseId);
  if (prior !== undefined) return `Usecase ${usecaseId} is already in the plan as ${prior}.`;
  if (removedIds.has(usecaseId)) return `Usecase ${usecaseId} is in removed.`;
  return '';
}

/** Fields the module owns on a role (`owner: 'module'`). `0` when that namespace is absent or empty. */
function moduleOwnedFieldCount(entity: unknown): number {
  let count = 0;
  const walk = (node: unknown): void => {
    if (!isRecord(node)) return;
    if (node.owner === 'module' && isRecord(node.fields)) {
      count += Object.keys(node.fields).length;
      return;
    }
    for (const value of Object.values(node)) walk(value);
  };
  walk(isRecord(entity) ? entity.record : undefined);
  return count;
}

/** One request per event line. The page is the publisher module; the route is `<module>.<publisher>.<eventId>`. */
export function deriveConsumeRequests(input: DeriveConsumeInput): D1SelectedRequest[] {
  const requests: D1SelectedRequest[] = [];
  const seen = new Set<string>();
  noteUndeclaredOrganizationEvents(input);
  const needsOf = arrivalNeeds(input);
  const lines = [...input.lines].sort((left, right) => `${left.from}.${left.eventId}`.localeCompare(`${right.from}.${right.eventId}`));
  for (const line of lines) {
    const consumes = `${line.from}.${line.eventId}`;
    const route = `${input.moduleName}.${line.from}.${line.eventId}`;
    const path = `l4/${input.moduleName}/integration.defs.ts`;
    if (seen.has(consumes)) {
      input.problems.push({ severity: 'review', code: 'CONSUMES_DUPLICATE', path, message: `Event ${consumes} is received by more than one inbound line: the platform delivers it to one route of the module.`, ownerRef: route } as D1InputProblem);
      continue;
    }
    seen.add(consumes);
    if (input.takenPages.has(line.from)) {
      input.problems.push({ severity: 'review', code: 'CONSUMES_PAGE_COLLISION', path, message: `The publisher module ${line.from} uses the same id as a page or a connection of this module: their request service would share one file.`, ownerRef: route } as D1InputProblem);
      continue;
    }
    const uses: string[] = [];
    const upserts: ArrivalUpsert[] = [];
    let roleHeld = false;
    const { entries } = line;
    if (line.from === 'organization' && !platformEventIds().has(line.eventId)) {
      input.problems.push({ severity: 'review', code: 'ORG_EVENT_NOT_IN_CATALOG', path, message: `Event ${consumes} is not declared in the platform catalog (mls-102034/l4/ontology/platform.defs.ts). No route.`, ownerRef: route } as D1InputProblem);
      continue;
    }
    // d1_443 s1b: update/inactivate of a role whose module namespace has no field only confirms the receipt.
    // A role that does have a module field is a named gap: the generator does not invent the write.
    if (line.from === 'organization' && entries.length > 0 && entries.every(entry => isRoleEntity(input.entities[entry.entityId]) && entry.effects.length > 0 && entry.effects.every(effect => effect === 'update'))) {
      const withFields = entries.filter(entry => moduleOwnedFieldCount(input.entities[entry.entityId]) > 0);
      if (withFields.length > 0) {
        input.problems.push({ severity: 'review', code: 'ARRIVAL_ORG_MODULE_FIELDS', path, message: `Event ${consumes} updates ${withFields.map(entry => entry.entityId).join(', ')}, and that role has a field in the module namespace. No write was invented.`, ownerRef: route } as D1InputProblem);
        continue;
      }
      const names = entries.map(entry => entry.entityId).join(', ');
      input.problems.push({ severity: 'review', code: 'ARRIVAL_ORG_NOTHING_TO_WRITE', path, message: `Event ${consumes} updates ${names}, and the module namespace has no field. The state is read from the MDM, so the route only confirms the receipt: no usecase and no attachRole.`, ownerRef: route } as D1InputProblem);
      requests.push({ route, pageId: line.from, kind: 'cmd', writes: '', outputs: [], params: [], uses: [], consumes });
      continue;
    }
    // d1_225: a line that writes nothing is a route that only confirms the receipt: no usecase, so no effect to name (and none is asked for).
    // d1_232: an effect that is not create, update or a transition with a transitionRef names no usecase: the line is refused, whole.
    const unusable = entries.flatMap(entry => entry.effects.length === 0
      ? ['none']
      : entry.effects.filter(effect => !INBOUND_OPERATION_OF_EFFECT[effect] && !(effect === 'transition' && line.transitionRef !== '')));
    if (unusable.length > 0) {
      input.problems.push({ severity: 'review', code: 'CONSUMES_EFFECT_UNKNOWN', path, message: `Event ${consumes} has an effect (${[...new Set(unusable)].join(', ')}) that is not create, update or a transition with a transitionRef: no usecase can be named.`, ownerRef: route } as D1InputProblem);
      continue;
    }
    for (const entry of entries) {
      for (const effect of entry.effects) {
        const transition = effect === 'transition';
        const operation = transition ? 'transition' : INBOUND_OPERATION_OF_EFFECT[effect] ?? '';
        takeUsecase({
          problems: input.problems,
          path,
          routeName: route,
          entity: entry.entityId,
          operation,
          transitionKey: transition ? line.transitionRef : '',
          usecases: input.usecases,
          uses,
          colliding: new Set(),
          refusalOf: usecaseId => usecaseRefusal(entry.entityId, operation, usecaseId, input.entities, input.plannedIds, input.removedIds),
        });
      }
      if (line.from === 'organization' && entry.effects.includes('create') && isRoleEntity(input.entities[entry.entityId])) {
        // d1_443: the id is `mdmId` on the thin payload. The same get → attachRole path as d1_446. The subtype filter is on that plan.
        upserts.push({ entityId: entry.entityId, key: [roleIdField(input.entities[entry.entityId])], keyKind: 'mdmId', keyFrom: 'mdmId' });
      } else if (isUpsert(entry) && isRoleEntity(input.entities[entry.entityId])) {
        // d1_429: a role of the MDM is found by the id the fk row of the map carries, not by a key of its own. A gap (no fk row, or what to do when the person is not there is unsaid) holds the arrival.
        const keyFrom = roleKeyFrom(line, entry.entityId, input.entities);
        if (!keyFrom) {
          input.problems.push({ severity: 'review', code: 'ARRIVAL_ROLE_WITHOUT_KEY', path, message: `Route ${route} creates or updates ${entry.entityId}, a role of the MDM, and no row of the map carries the id of the person: a field of another entity of the event that is a fk to ${entry.entityId}. The map of the L4 must bring it.`, ownerRef: route } as D1InputProblem);
          roleHeld = true;
        } else {
          // d1_446: the id is a reference. A stored `create` answer is not read. No role field on the map means the write is only attachRole.
          upserts.push({ entityId: entry.entityId, key: [roleIdField(input.entities[entry.entityId])], keyKind: 'mdmId', keyFrom });
          const roleField = (line.maps ?? []).some(row => row.from.trim() !== '' && row.field.startsWith(`${entry.entityId}.`));
          if (!roleField) {
            input.problems.push({ severity: 'review', code: 'ARRIVAL_ROLE_ATTACH_ONLY', path, message: `Route ${route} marks ${entry.entityId} on the person named by ${keyFrom}. The map brings no field of the role, so nothing is written beyond attachRole.`, ownerRef: route } as D1InputProblem);
          }
        }
      } else if (isUpsert(entry)) {
        const key = upsertKeyOf(input.entities[entry.entityId]);
        if (key) upserts.push({ entityId: entry.entityId, ...key });
        else input.problems.push({ severity: 'review', code: 'ARRIVAL_UPSERT_WITHOUT_KEY', path, message: `Route ${route} creates or updates ${entry.entityId}, which has no uniqueKeys and no id field to find the record by. The L4 must give the entity a key.`, ownerRef: route } as D1InputProblem);
      }
    }
    const single = entries.length === 1 && entries[0].effects.length === 1 ? `${entries[0].entityId}.${entries[0].effects[0]}` : '';
    const request: D1SelectedRequest = {
      route,
      pageId: line.from,
      kind: 'cmd',
      writes: single,
      outputs: [],
      params: [],
      uses,
      consumes,
      ...(upserts.length ? { upserts } : {}),
    };
    if (roleHeld) {
      // d1_429: the arrival waits for the L4 (no fk row for the role, or the person not found is unsaid): the request is held, as the other arrivals that wait.
      input.held?.push(request);
      continue;
    }
    if (line.maps !== undefined) {
      // d1_425: a row with a fixed value that passed the check is no open need.
      const values = new Map((input.arrivalValues ?? []).filter(item => item.consumes === consumes).map(item => [item.field, item.value]));
      const open = pendingNeeds(needsOf.get(consumes), line.maps, new Set(values.keys()));
      if (open.length > 0) {
        input.problems.push({
          severity: 'review',
          code: 'ARRIVAL_PENDING_INTEGRATION',
          path,
          message: arrivalPendingText({ consumes, needs: open, usecases: uses }),
          ownerRef: route,
        } as D1InputProblem);
        input.pendingArrivals?.push({ route, consumes, needs: open, usecases: [...uses] });
        input.held?.push(request);
        continue;
      }
      const okFields = new Set((needsOf.get(consumes) ?? []).filter(need => need.status === 'ok').map(need => need.field));
      request.inboundMaps = line.maps.flatMap((row): Array<D1InboundMap | D1InboundValue> => {
        if (okFields.has(row.field)) return [row];
        const value = values.get(row.field);
        return value !== undefined ? [{ field: row.field, value }] : [];
      });
    }
    requests.push(request);
  }
  return requests;
}
