/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/recordTarget.ts" enhancement="_blank"/>

// d1_436: a `record` field that names no target (no `to`, no `fields`) is a reference with nothing to point at. It gets one closed question for resolve25: which entity it points at, among the targets of the other
// `record` fields of the same entity, or `none`. The code builds the candidates and checks the answer; the model chooses by the prose of the field. `none` leaves the refusal of the domain step as it is.

import { D1_GAP_NONE, D1_RECORD_TARGET_ROUTE_PREFIX, type D1RecordTargetGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';

/** The answer key of the one gap of a record target unit. */
export const RECORD_TARGET_PATH = 'target';

/** The unit of one field: `recordTarget:<Entity>.<path>`. */
export function recordTargetRoute(entityId: string, path: string): string {
  return `${D1_RECORD_TARGET_ROUTE_PREFIX}${entityId}.${path}`;
}

/** The key of one field in the accepted answers: `<Entity>.<path>`. */
export function recordTargetKey(entityId: string, path: string): string {
  return `${entityId}.${path}`;
}

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

interface RecordField {
  path: string;
  to: string[] | null;
  hasFields: boolean;
  description: string;
}

/** Every `record` field of the entity, nested in `object` fields too. `to: null` when the field has no `to` at all. */
function recordFieldsOf(entity: unknown): RecordField[] {
  const out: RecordField[] = [];
  const fields = isRecord(entity) && isRecord(entity.record) && isRecord(entity.record.fields) ? entity.record.fields : {};
  const walk = (body: Rec, prefix: string): void => {
    for (const [key, raw] of Object.entries(body)) {
      if (!isRecord(raw)) continue;
      const path = prefix ? `${prefix}.${key}` : key;
      const type = textOf(raw.type);
      if (type === 'record') {
        const to = Array.isArray(raw.to) ? raw.to.filter((item): item is string => typeof item === 'string' && item.trim() !== '') : null;
        out.push({ path, to, hasFields: raw.fields !== undefined, description: [textOf(raw.title), textOf(raw.description)].filter(Boolean).join(': ') });
      }
      if (type === 'object' && isRecord(raw.fields)) walk(raw.fields, path);
    }
  };
  walk(fields, '');
  return out;
}

/** One gap per `record` field with no `to` and no `fields`, when the other `record` fields of its entity point at something to choose from. Sorted by entity and path. */
export function recordTargetGaps(entities: Readonly<Record<string, unknown>>): D1RecordTargetGap[] {
  const gaps: D1RecordTargetGap[] = [];
  for (const [entityId, entity] of Object.entries(entities)) {
    const records = recordFieldsOf(entity);
    const candidates = [...new Set(records.flatMap(field => field.to ?? []))].sort();
    if (!candidates.length) continue;
    const description = isRecord(entity) ? textOf(entity.description) : '';
    for (const field of records) {
      if (field.to !== null || field.hasFields) continue;
      gaps.push({
        entityId,
        path: field.path,
        candidates,
        reason: [
          `The field ${entityId}.${field.path} is a reference (type record) and the L4 names no entity it points at (no \`to\`).`,
          description ? `What ${entityId} is, in the L4: ${description}` : `${entityId} has no description in the L4.`,
          field.description ? `The field, in the L4: ${field.description}` : 'The field has no description in the L4.',
          'The other references of this entity point at:',
          ...candidates.map(id => `- ${id}`),
          'Which entity does this field point at, by what the L4 says of the field? none when the text does not say.',
        ].join('\n'),
      });
    }
  }
  return gaps.sort((left, right) => `${left.entityId}\u0000${left.path}`.localeCompare(`${right.entityId}\u0000${right.path}`));
}

/** The answers of resolve25 that are a candidate (or `none`), by `<Entity>.<path>`. A route with no accepted answer is absent. */
export function recordTargetsOf(
  gaps: readonly D1RecordTargetGap[],
  answers: ReadonlyMap<string, ReadonlyArray<{ path: string; choice: string }>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const gap of gaps) {
    const given = (answers.get(recordTargetRoute(gap.entityId, gap.path)) ?? []).find(item => item.path === RECORD_TARGET_PATH)?.choice ?? '';
    if (given === D1_GAP_NONE || gap.candidates.includes(given)) out[recordTargetKey(gap.entityId, gap.path)] = given;
  }
  return out;
}
