/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/arrivalValue.ts" enhancement="_blank"/>

// d1_425: the fixed value of a row of the map of an arrival. A row of `maps` with no `from` (nothing the publisher writes) on a field of the consumer that is an enum or text gets one question for resolve25:
// the value the prose says (`restaurante`, `entry`). The code closes what it can and checks what the model answers before it is written: an enum value is one of the values of the field; a text value appears,
// as written, in the description of the field. A failed check is `none`, never a guess. A field that is a record, a date, a number or a reference has no question: it waits for the producer, as before.

import { D1_ARRIVAL_VALUE_ROUTE_PREFIX, D1_GAP_NONE, type D1ArrivalValue, type D1ArrivalValueGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { leavesOf, type Leaf } from '/_102021_/l2/agentDefsL1/steps/input20/derivedAsk.js';

/** The answer key of the one gap of an arrival value unit. */
export const ARRIVAL_VALUE_PATH = 'value';

const TEXT_TYPES = new Set(['string', 'text']);

/** The unit of one empty row: `arrivalValue:<publisher>.<event>:<Entity>.<path>`. */
export function arrivalValueRoute(consumes: string, field: string): string {
  return `${D1_ARRIVAL_VALUE_ROUTE_PREFIX}${consumes}:${field}`;
}

export interface ArrivalValueLine {
  from: string;
  eventId: string;
  description?: string;
  /** What the line does to each entity of the module. The field of a row belongs to the first of them that has it. */
  entries: ReadonlyArray<{ entityId: string }>;
  maps?: ReadonlyArray<{ field: string; from: string }>;
}

function ownerOf(line: ArrivalValueLine, field: string, entities: Readonly<Record<string, unknown>>): { entityId: string; leaf: Leaf } | null {
  const at = field.indexOf('.');
  if (at <= 0) return null;
  const named = field.slice(0, at);
  const path = field.slice(at + 1);
  for (const entry of line.entries) {
    if (entry.entityId !== named) continue;
    const leaf = leavesOf(entities[named]).find(item => item.path === path);
    if (leaf) return { entityId: named, leaf };
  }
  return null;
}

/** One gap per empty row of an arrival map whose field is an enum or text. Sorted by `consumes` and `field`. A held arrival asks too, so the value is there when the other fields close. */
export function arrivalValueGaps(input: { lines: readonly ArrivalValueLine[]; entities: Readonly<Record<string, unknown>> }): D1ArrivalValueGap[] {
  const gaps: D1ArrivalValueGap[] = [];
  for (const line of input.lines) {
    for (const map of line.maps ?? []) {
      if (map.from.trim() !== '') continue;
      const owner = ownerOf(line, map.field, input.entities);
      if (!owner) continue;
      const { leaf } = owner;
      const enumField = leaf.type === 'enum' && leaf.values.length > 0;
      if (!enumField && !TEXT_TYPES.has(leaf.type)) continue;
      const consumes = `${line.from}.${line.eventId}`;
      const about = [leaf.title, leaf.description].filter(Boolean).join(': ');
      const values = enumField ? leaf.values.map(value => `- ${value}${leaf.valueTitles[value] ? ` (${leaf.valueTitles[value]})` : ''}`) : [];
      gaps.push({
        consumes,
        field: map.field,
        entityId: owner.entityId,
        kind: enumField ? 'enum' : 'text',
        candidates: enumField ? [...leaf.values] : [],
        verbatim: leaf.description,
        reason: [
          `The event ${consumes} reaches this module with no record of the publisher that says the value of ${map.field}: its value is fixed by what the event is.`,
          line.description ? `What the event is, in the L4: ${line.description}` : 'The event has no description in the L4.',
          `The field ${map.field}${about ? ` (${about})` : ''} is ${enumField ? 'one of these values' : 'text'}.`,
          ...(values.length ? ['Values:', ...values] : []),
          enumField
            ? 'Which value is it, by what the description of the event says? none when it does not say.'
            : 'Write the value exactly as the description of the field spells it (same letters, capitals and accents), the one the description of the event says. none when it does not say.',
        ].join('\n'),
      });
    }
  }
  return gaps.sort((left, right) => `${left.consumes}\u0000${left.field}`.localeCompare(`${right.consumes}\u0000${right.field}`));
}

/**
 * The value that passes the check, or '' (and the row stays open). An enum value is one of the values of the field. A text value appears, as written, in the description of the field:
 * the same letters, capitals and accents, and not as a piece of a longer word. `Restaurante` and `restaurante.` fail where the description says `restaurante,`.
 */
export function arrivalValueConforms(gap: Pick<D1ArrivalValueGap, 'kind' | 'candidates' | 'verbatim'>, value: string): string {
  if (value === D1_GAP_NONE || value === '' || value !== value.trim()) return '';
  if (gap.kind === 'enum') return gap.candidates.includes(value) ? value : '';
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(gap.verbatim) ? value : '';
}

/** The values of the answers of resolve25 that pass the check. The rows with no accepted answer are absent. */
export function arrivalValuesOf(
  gaps: readonly D1ArrivalValueGap[],
  answers: ReadonlyMap<string, ReadonlyArray<{ path: string; choice: string }>>,
): D1ArrivalValue[] {
  const out: D1ArrivalValue[] = [];
  for (const gap of gaps) {
    const given = (answers.get(arrivalValueRoute(gap.consumes, gap.field)) ?? []).find(item => item.path === ARRIVAL_VALUE_PATH)?.choice ?? '';
    const value = arrivalValueConforms(gap, given);
    if (value) out.push({ consumes: gap.consumes, field: gap.field, value });
  }
  return out;
}
