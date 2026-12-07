/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.ts" enhancement="_blank"/>

// d1_429: an arrival that creates or updates an entity that is a ROLE of the MDM (`kind: role`) finds the person by the id its fk row of the map carries (`Titulo.pagadorId` <- `MonthlyFee.studentId`):
// the role is a mark on a person, and the id of the role is the id of the person. What the module does when that person is not there is not a rule of the generator: it is what the prose of the L4 says,
// asked once per entry (resolve25, one unit, closed choices). The code checks what the model answers before it is written: `create` is a choice only when the map brings the required fields of the
// creation (the generator does not invent data the event does not carry); `none` is a gap with the prose that is missing. A gap holds the arrival, as the other arrivals that wait for the L4.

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

/** The leaves the creation of the entity must fill: required, not derived by the platform, not a group. A group is walked into. */
export function requiredCreationFields(entity: unknown): string[] {
  const fields = isRecord(entity) && isRecord(entity.record) && isRecord(entity.record.fields) ? entity.record.fields : {};
  const out: string[] = [];
  const walk = (body: Rec, prefix: string): void => {
    for (const [name, value] of Object.entries(body)) {
      if (!isRecord(value)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      if (path === 'id' || path === 'version') continue;
      const nested = isRecord(value.fields) ? value.fields : null;
      if (nested) { walk(nested, path); continue; }
      if (value.required === true && value.derived !== true && value.type !== 'object') out.push(path);
    }
  };
  walk(fields, '');
  return out;
}

/** The capabilities of the role, as the L4 writes them: `id: text`. */
function capabilitiesOf(entity: unknown): string[] {
  const capabilities = isRecord(entity) && isRecord(entity.capabilities) ? entity.capabilities : {};
  return Object.entries(capabilities).filter(([, text]) => typeof text === 'string' && text.trim() !== '').map(([id, text]) => `- ${id}: ${String(text).trim()}`);
}

/** One gap per entry of an arrival that creates and/or updates a role of the MDM, found by the id of the map. Sorted by `consumes` and entity. An entry with no fk row in the map asks nothing: it is held for ARRIVAL_ROLE_WITHOUT_KEY. */
export function arrivalNotFoundGaps(input: { lines: readonly ArrivalNotFoundLine[]; entities: Readonly<Record<string, unknown>> }): D1ArrivalNotFoundGap[] {
  const gaps: D1ArrivalNotFoundGap[] = [];
  for (const line of input.lines) {
    for (const entry of line.entries) {
      const entity = input.entities[entry.entityId];
      if (!isRoleEntity(entity) || !(entry.effects.includes('create') || entry.effects.includes('update'))) continue;
      const keyFrom = roleKeyFrom(line, entry.entityId, input.entities);
      if (!keyFrom) continue;
      const mapped = new Set((line.maps ?? []).filter(row => row.from.trim() !== '').map(row => row.field));
      const required = requiredCreationFields(entity);
      const missing = required.filter(path => !mapped.has(`${entry.entityId}.${path}`));
      const consumes = `${line.from}.${line.eventId}`;
      const description = isRecord(entity) ? textOf(entity.description) : '';
      const capabilities = capabilitiesOf(entity);
      const rows = (line.maps ?? []).map(row => `- ${row.field} <- ${row.from.trim() || '(fixed by the event)'}`);
      gaps.push({
        consumes,
        entityId: entry.entityId,
        keyFrom,
        candidates: [...ARRIVAL_NOT_FOUND_CHOICES],
        missing,
        reason: [
          `The event ${consumes} reaches this module and ${entry.effects.join(' and ')} ${entry.entityId}. ${entry.entityId} is a role of the person registry (MDM): the id the event carries in ${keyFrom} is the id of a person, and the role is a mark on that person.`,
          line.description ? `What the event is, in the L4: ${line.description}` : 'The event has no description in the L4.',
          description ? `What ${entry.entityId} is, in the L4: ${description}` : `${entry.entityId} has no description in the L4.`,
          ...(capabilities.length ? [`What the L4 says ${entry.entityId} can do:`, ...capabilities] : []),
          'The map of the event:',
          ...rows,
          `When the person with that id is not found, what does the module do, by what the L4 above says? refuse (the arrival is refused with a reason and nothing is written), skip (the arrival ends with nothing written and no refusal), create (the person is created with what the map brings), or none when the text does not say.`,
        ].join('\n'),
      });
    }
  }
  return gaps.sort((left, right) => `${left.consumes}\u0000${left.entityId}`.localeCompare(`${right.consumes}\u0000${right.entityId}`));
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
