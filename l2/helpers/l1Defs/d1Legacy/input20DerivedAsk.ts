/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/input20DerivedAsk.ts" enhancement="_blank"/>

interface D1DerivedMeasure {
  measure: string;
  op: 'count' | 'sum';
  source: string;
  field?: string;
  where?: { source: string; field: string; value: string };
}

/** What resolve25 answered for the panel, read back from the answers: the sources, the fields and the parts left `none`. */
export interface D1DerivedReadAnswers {
  measures: D1DerivedMeasure[];
  'window'?: { source: string; field: string };
  /** The calendar unit of one window (`GRAINS`), when the prose says it. */
  grain?: string;
  groups: Array<{ field: string; source: string; sourceField: string }>;
  /** The asked parts answered `none` or not answered: `measure:<path>`, `window`, `grain`, `group:<field>`. A filter answered `none` is not one: it means no filter. */
  unstated: string[];
}
