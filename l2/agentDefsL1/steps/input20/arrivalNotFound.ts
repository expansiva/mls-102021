/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.ts" enhancement="_blank"/>

// d1_446: an arrival that creates or updates a role of the MDM and whose map carries the person id (`roleKeyFrom`) does not ask what to do. The id is a reference: the usecase reads the person and marks the role.
// An entry with no such row is not a question either: deriveConsume holds it as ARRIVAL_ROLE_WITHOUT_KEY. A stored answer is not read back into the route.

import { D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX, D1_GAP_NONE, type D1ArrivalNotFoundChoice, type D1ArrivalNotFoundGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';

/** The answer key of the one gap of an arrival-not-found unit. */
export const ARRIVAL_NOT_FOUND_PATH = 'notFound';

export const ARRIVAL_NOT_FOUND_CHOICES: readonly D1ArrivalNotFoundChoice[] = ['refuse', 'skip', 'create'];

/** The unit of one entry: `arrivalNotFound:<publisher>.<event>:<Entity>`. */
export function arrivalNotFoundRoute(consumes: string, entityId: string): string {
  return `${D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX}${consumes}:${entityId}`;
}

export interface ArrivalNotFoundLine {
  from: string;
  eventId: string;
  description?: string;
  /** What the line does to each entity of the module. */
  entries: ReadonlyArray<{ entityId: string; effects: readonly string[] }>;
  maps?: ReadonlyArray<{ field: string; from: string }>;
}

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** An entity of the L4 that is a role of the MDM: a mark on a person, with no record of its own. */
export function isRoleEntity(entity: unknown): boolean {
  return isRecord(entity) && entity.kind === 'role';
}

/** The id field of the role: the id of the person. */
export function roleIdField(entity: unknown): string {
  const storage = isRecord(entity) && isRecord(entity.storage) ? entity.storage : {};
  return typeof storage.idField === 'string' && storage.idField ? storage.idField : 'id';
}

/**
 * The row of the map that carries the id of the person: a field of another entity of the line that is a fk (N:1, held by that entity) to the role, with a row of the map that says where it comes from.
 * `''` when there is none (the arrival has ARRIVAL_ROLE_WITHOUT_KEY).
 */
export function roleKeyFrom(line: ArrivalNotFoundLine, roleId: string, entities: Readonly<Record<string, unknown>>): string {
  for (const entry of line.entries) {
    if (entry.entityId === roleId) continue;
    const entity = entities[entry.entityId];
    const relationships = isRecord(entity) && isRecord(entity.relationships) ? Object.values(entity.relationships) : [];
    for (const relationship of relationships) {
      if (!isRecord(relationship) || relationship.to !== roleId || relationship.mode !== 'fk' || relationship.direction === 'to') continue;
      const via = textOf(relationship.via);
      if (via && (line.maps ?? []).some(row => row.field === via && row.from.trim() !== '')) return via;
    }
  }
  return '';
}

/** d1_446: no arrival asks this question. The person id on the map is a reference; a missing row is ARRIVAL_ROLE_WITHOUT_KEY. */
export function arrivalNotFoundGaps(input: { lines: readonly ArrivalNotFoundLine[]; entities: Readonly<Record<string, unknown>> }): D1ArrivalNotFoundGap[] {
  void input;
  return [];
}

/** The choice that is a candidate, or '' (the entry stays a gap). `create` is not a choice when the map misses a required field of the creation. */
export function arrivalNotFoundChoiceOf(gap: Pick<D1ArrivalNotFoundGap, 'candidates'>, value: string): D1ArrivalNotFoundChoice | '' {
  return (gap.candidates as readonly string[]).includes(value) ? (value as D1ArrivalNotFoundChoice) : '';
}

/** What a gap answered by the model comes to: the choice, or the gap code with the text that says what is missing. */
export type ArrivalNotFoundOutcome =
  | { choice: D1ArrivalNotFoundChoice }
  | { code: 'ARRIVAL_NOT_FOUND_CREATE_WITHOUT_DATA' | 'ARRIVAL_NOT_FOUND_UNSTATED'; message: string };

export function arrivalNotFoundOutcome(gap: D1ArrivalNotFoundGap | undefined, answered: string, where: { consumes: string; entityId: string }): ArrivalNotFoundOutcome {
  const choice = gap ? arrivalNotFoundChoiceOf(gap, answered) : '';
  if (!gap || choice === '') {
    return {
      code: 'ARRIVAL_NOT_FOUND_UNSTATED',
      message: `Event ${where.consumes} finds ${where.entityId} by the id of the map, and the L4 does not say what to do when the person is not there (refuse, skip or create). Say it in the description of the event or in the capabilities of ${where.entityId}.`,
    };
  }
  if (choice === 'create' && gap.missing.length > 0) {
    return {
      code: 'ARRIVAL_NOT_FOUND_CREATE_WITHOUT_DATA',
      message: `Event ${where.consumes}: the L4 says ${where.entityId} is created when the person is not there, and the map does not bring ${gap.missing.join(', ')}, which the creation requires. The map must bring them, or the L4 must say another way.`,
    };
  }
  return { choice };
}

/** The accepted choice of each gap, by `<consumes>\u0000<Entity>`: the answers of resolve25 that are a candidate. The entries with no accepted answer are absent. */
export function arrivalNotFoundAnswers(
  gaps: readonly D1ArrivalNotFoundGap[],
  answers: ReadonlyMap<string, ReadonlyArray<{ path: string; choice: string }>>,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const gap of gaps) {
    const given = (answers.get(arrivalNotFoundRoute(gap.consumes, gap.entityId)) ?? []).find(item => item.path === ARRIVAL_NOT_FOUND_PATH)?.choice ?? '';
    if (given !== '' && given !== D1_GAP_NONE) out.set(`${gap.consumes}\u0000${gap.entityId}`, given);
  }
  return out;
}

export function arrivalNotFoundKey(consumes: string, entityId: string): string {
  return `${consumes}\u0000${entityId}`;
}
