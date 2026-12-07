/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/derivedRead.ts" enhancement="_blank"/>

import { derivedReadSourcesOf, isGroupField, isWindowField, measurePaths, topFields, type D1DerivedReadAnswers } from '/_102021_/l2/agentDefsL1/steps/input20/derivedAsk.js';
import { entityDescription, hasByWindow } from '/_102021_/l2/agentDefsL1/steps/input20/derivedSources.js';

/** What a `ddm` read computes. The materializer owns how. */
export interface D1DerivedRead {
  mode: 'onRead';
  sources: string[];
  windowField: string;
  groupBy: string[];
  measures: string[];
  /** d1_424 s2: how each measure is computed. Absent when the answers of resolve25 did not ask (a def written before). */
  measuresOf?: D1DerivedMeasureOf[];
  /** The field that gives the window and the calendar unit of one window. Absent when neither was answered. */
  'window'?: { source?: string; field?: string; grain?: string };
  /** Where each group comes from. */
  groups?: Array<{ field: string; source: string; sourceField: string }>;
  /** What the prose did not say: `DDM_MEASURE_UNSTATED:<path>`, `DDM_WINDOW_UNSTATED`, `DDM_GRAIN_UNSTATED`, `DDM_GROUP_UNSTATED:<field>`. The def is written with them. */
  gaps?: string[];
}

export interface D1DerivedMeasureOf {
  measure: string;
  op: 'count' | 'sum';
  source: string;
  field?: string;
  where?: { source: string; field: string; value: string };
}

/**
 * The read shape of a `ddm`, or `null` when the ontology has no window-read summary (`read.window` or `aggregate.byWindow`).
 * `sources` are the entities resolve25 chose for it (d1_396 s2). `problems` names each gap. `derivedRead` still carries whatever was readable.
 */
export function derivedReadOf(
  body: unknown,
  sources: readonly string[],
  answered?: { answers: D1DerivedReadAnswers; derivedFieldSources: readonly string[] },
): { derivedRead: D1DerivedRead; problems: string[] } | null {
  if (!hasByWindow(body)) return null;
  const fields = topFields(body);
  const windows = fields.filter(field => isWindowField(field)).map(field => field.name);
  const groupBy = fields
    .filter(field => isGroupField(field) && !windows.includes(field.name))
    .map(field => field.name);
  const measures = measurePaths(fields);
  const problems: string[] = [];
  let windowField = '';
  if (windows.length !== 1) {
    problems.push(
      `DDM_WINDOW_UNREADABLE: record.fields needs exactly one top-level timestamp field that is derived and indexed; found ${windows.length}.`,
    );
  } else {
    windowField = windows[0];
  }
  if (sources.length === 0) {
    const description = entityDescription(body);
    problems.push(
      `DDM_SOURCE_NONE: no entity of this module was chosen as the source of this read${description ? `. Its description in L4: ${description}` : ''}`,
    );
  }
  const read: D1DerivedRead = { mode: 'onRead', sources: [...sources], windowField, groupBy, measures };
  if (answered) Object.assign(read, answeredRead(read, answered.answers, answered.derivedFieldSources));
  return { derivedRead: read, problems };
}

const GAP_PREFIX: Record<string, string> = { measure: 'DDM_MEASURE_UNSTATED', 'window': 'DDM_WINDOW_UNSTATED', grain: 'DDM_GRAIN_UNSTATED', group: 'DDM_GROUP_UNSTATED' };

/** d1_424 s2: what the answers of resolve25 add to the read. The sources are the ones asked, the ones the answers name, and the ones that compute the derived fields they use. */
function answeredRead(read: D1DerivedRead, answers: D1DerivedReadAnswers, derivedFieldSources: readonly string[]): Partial<D1DerivedRead> {
  const when = answers['window'];
  const span = when || answers.grain ? { ...(when ? { source: when.source, field: when.field } : {}), ...(answers.grain ? { grain: answers.grain } : {}) } : undefined;
  return {
    sources: [...new Set([...read.sources, ...derivedReadSourcesOf(answers), ...derivedFieldSources])].sort(),
    measuresOf: answers.measures.map(item => ({ ...item })),
    ...(span ? { 'window': span } : {}),
    groups: answers.groups.map(item => ({ ...item })),
    gaps: answers.unstated.map(item => {
      const at = item.indexOf(':');
      const kind = at > 0 ? item.slice(0, at) : item;
      return `${GAP_PREFIX[kind] ?? 'DDM_UNSTATED'}${at > 0 ? item.slice(at) : ''}`;
    }),
  };
}
