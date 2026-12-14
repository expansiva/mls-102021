/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50DerivedRead.ts" enhancement="_blank"/>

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

interface D1DerivedMeasureOf {
  measure: string;
  op: 'count' | 'sum';
  source: string;
  field?: string;
  where?: { source: string; field: string; value: string };
}
