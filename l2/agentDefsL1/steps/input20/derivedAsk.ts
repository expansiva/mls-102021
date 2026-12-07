/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/derivedAsk.ts" enhancement="_blank"/>

// d1_424 s1: the questions that make the defs of a `ddm` read say how it is computed. The code closes every list from the ontologies; resolve25 asks the model, which chooses one
// candidate or `none` (a wrong choice is worse than `none`). Per measure of the panel: the operation and the source field (`count:<Source>` or `sum:<Source>.<field>`) and the filter
// (`<Source>.<field>=true` or `<Source>.<field>=<value>`); for the window of the panel, the date field of a source; per group of the panel, the field of a source. Nothing here names a module or an entity.

import { D1_GAP_NONE, type D1DerivedAsk } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export interface TopField {
  name: string;
  value: Rec;
}

/** The top-level fields of `record.fields`. */
export function topFields(body: unknown): TopField[] {
  if (!isRecord(body) || !isRecord(body.record) || !isRecord(body.record.fields)) return [];
  const out: TopField[] = [];
  for (const [name, value] of Object.entries(body.record.fields)) {
    if (isRecord(value)) out.push({ name, value });
  }
  return out;
}

/** A top-level timestamp that is derived and indexed: the window of the panel. */
export function isWindowField(field: TopField): boolean {
  return field.value.type === 'timestamp' && field.value.derived === true && field.value.indexed === true;
}

/** A top-level string that is derived and indexed (and is not the window): a group of the panel. */
export function isGroupField(field: TopField): boolean {
  return field.name !== 'id'
    && field.name !== 'version'
    && field.value.type === 'string'
    && field.value.derived === true
    && field.value.indexed === true;
}

/** The derived leaves of `details`, as dotted paths: the measures of the panel. */
export function measurePaths(fields: readonly TopField[]): string[] {
  return measureLeaves(fields).map(leaf => leaf.path);
}

export interface Leaf {
  path: string;
  type: string;
  title: string;
  description: string;
  values: string[];
  /** The title of each enum value, when the ontology gives one (`values` as `{ value, title }`). */
  valueTitles: Record<string, string>;
  derived: boolean;
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function leafOf(path: string, value: Rec): Leaf {
  const values = Array.isArray(value.values)
    ? value.values.flatMap(item => (typeof item === 'string' ? [item] : isRecord(item) && typeof item.value === 'string' ? [item.value] : []))
    : [];
  const valueTitles: Record<string, string> = {};
  if (Array.isArray(value.values)) for (const item of value.values) if (isRecord(item) && typeof item.value === 'string' && textOf(item.title)) valueTitles[item.value] = textOf(item.title);
  return { path, type: textOf(value.type), title: textOf(value.title), description: textOf(value.description), values, valueTitles, derived: value.derived === true };
}

function walk(fields: Rec, prefix: string, only: (value: Rec) => boolean, out: Leaf[]): void {
  for (const [name, value] of Object.entries(fields)) {
    if (!isRecord(value)) continue;
    const path = prefix ? `${prefix}.${name}` : name;
    if (isRecord(value.fields)) {
      walk(value.fields, path, only, out);
      continue;
    }
    if (only(value)) out.push(leafOf(path, value));
  }
}

/** Leaves of a body (top level and nested under objects), in the order of the ontology. */
export function leavesOf(body: unknown): Leaf[] {
  if (!isRecord(body) || !isRecord(body.record) || !isRecord(body.record.fields)) return [];
  const out: Leaf[] = [];
  walk(body.record.fields, '', () => true, out);
  return out;
}

function measureLeaves(fields: readonly TopField[]): Leaf[] {
  const details = fields.find(field => field.name === 'details');
  if (!details || !isRecord(details.value.fields)) return [];
  const out: Leaf[] = [];
  walk(details.value.fields, 'details', value => value.derived === true, out);
  return out;
}

const NUMERIC = new Set(['money', 'integer', 'decimal', 'number']);
const DATES = new Set(['date', 'timestamp']);
const GROUPS = new Set(['string', 'enum', 'record']);
const NOT_A_FIELD = new Set(['id', 'version']);
/** The calendar units of `date_trunc` a period panel can group by (d1_424, decision of the planner 07/12: the platform has no list). The prose of the panel says which one; no prose, `none`. */
export const GRAINS: readonly string[] = ['day', 'week', 'month', 'quarter', 'year'];

/** The questions of one panel: `[]` when the panel has nothing to ask, or no candidate to answer with. */
export function derivedReadAsks(input: { entityId: string; body: unknown; candidates: readonly string[]; entities: Readonly<Record<string, unknown>> }): D1DerivedAsk[] {
  const fields = topFields(input.body);
  const sources = input.candidates.map(id => ({ id, leaves: leavesOf(input.entities[id]).filter(leaf => !NOT_A_FIELD.has(leaf.path)) })).filter(item => input.entities[item.id] !== undefined);
  if (sources.length === 0) return [];
  const panelDescription = textOf(isRecord(input.body) ? input.body.description : '');
  const intro = `The read of ${input.entityId} is computed when it is read, from the lists of other entities of the module.${panelDescription ? ` Its description in L4: ${panelDescription}` : ''}`;
  const described = (pick: (leaf: Leaf) => boolean): string[] => sources.flatMap(source => source.leaves.filter(pick).map(leaf => {
    const text = [leaf.title, leaf.description].filter(Boolean).join(': ');
    return `- ${source.id}.${leaf.path}${text ? ` (${text})` : ''}`;
  }));
  const asks: D1DerivedAsk[] = [];

  const operations = sources.flatMap(source => [`count:${source.id}`, ...source.leaves.filter(leaf => NUMERIC.has(leaf.type)).map(leaf => `sum:${source.id}.${leaf.path}`)]);
  const filters = sources.flatMap(source => source.leaves.flatMap(leaf => {
    if (leaf.type === 'boolean') return [`${source.id}.${leaf.path}=true`];
    if (leaf.type === 'enum') return leaf.values.map(value => `${source.id}.${leaf.path}=${value}`);
    return [];
  }));
  const measures = measureLeaves(fields);
  if (operations.length > 0) {
    const numeric = described(leaf => NUMERIC.has(leaf.type));
    const filterable = described(leaf => leaf.type === 'boolean' || leaf.type === 'enum');
    for (const measure of measures) {
      const about = [measure.title, measure.description].filter(Boolean).join(': ');
      asks.push({
        path: measurePath(measure.path),
        kind: 'derivedMeasure',
        reason: [intro, `The measure ${measure.path}${about ? ` (${about})` : ''} is a count of the records of one list or the sum of one number of it. Which one is it?`, numeric.length ? `Numbers of the lists:\n${numeric.join('\n')}` : ''].filter(Boolean).join('\n'),
        candidates: operations,
      });
      if (filters.length > 0) {
        asks.push({
          path: measureWherePath(measure.path),
          kind: 'derivedWhere',
          reason: [intro, `The measure ${measure.path}${about ? ` (${about})` : ''} may count or add only the records that have one value. Which condition is it? none when it counts or adds every record.`, `Fields of the lists:\n${filterable.join('\n')}`].join('\n'),
          candidates: filters,
        });
      }
    }
  }

  const windowField = fields.find(isWindowField);
  const dates = sources.flatMap(source => source.leaves.filter(leaf => DATES.has(leaf.type)).map(leaf => `${source.id}.${leaf.path}`));
  if (windowField && dates.length > 0) {
    const about = [textOf(windowField.value.title), textOf(windowField.value.description)].filter(Boolean).join(': ');
    asks.push({
      path: WINDOW_FIELD_PATH,
      kind: 'derivedWindow',
      reason: [intro, `The window ${windowField.name}${about ? ` (${about})` : ''} is the date of a record of one list. Which date is it?`, `Dates of the lists:\n${described(leaf => DATES.has(leaf.type)).join('\n')}`].join('\n'),
      candidates: dates,
    });
  }

  if (windowField) {
    const about = [textOf(windowField.value.title), textOf(windowField.value.description)].filter(Boolean).join(': ');
    asks.push({
      path: WINDOW_GRAIN_PATH,
      kind: 'derivedGrain',
      reason: [intro, `Each row of ${input.entityId} summarises one window that starts at ${windowField.name}${about ? ` (${about})` : ''}. How long is one window? Choose the calendar unit only if the descriptions above say it; none when they do not.`].join('\n'),
      candidates: [...GRAINS],
    });
  }

  const groups = fields.filter(field => isGroupField(field) && !isWindowField(field));
  const keys = sources.flatMap(source => source.leaves.filter(leaf => GROUPS.has(leaf.type)).map(leaf => `${source.id}.${leaf.path}`));
  if (keys.length > 0) {
    for (const group of groups) {
      const about = [textOf(group.value.title), textOf(group.value.description)].filter(Boolean).join(': ');
      asks.push({
        path: groupPath(group.name),
        kind: 'derivedGroup',
        reason: [intro, `The group ${group.name}${about ? ` (${about})` : ''} is a field of the records of one list. Which field is it?`, `Fields of the lists:\n${described(leaf => GROUPS.has(leaf.type)).join('\n')}`].join('\n'),
        candidates: keys,
      });
    }
  }
  return asks;
}

export const WINDOW_FIELD_PATH = 'window.field';
export const WINDOW_GRAIN_PATH = 'window.grain';

export function measurePath(measure: string): string {
  return `measure.${measure}`;
}

export function measureWherePath(measure: string): string {
  return `measure.${measure}.where`;
}

export function groupPath(field: string): string {
  return `group.${field}`;
}

export interface D1DerivedMeasure {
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

function splitSourceField(value: string): { source: string; field: string } | null {
  const at = value.indexOf('.');
  return at > 0 && at < value.length - 1 ? { source: value.slice(0, at), field: value.slice(at + 1) } : null;
}

/** The answers to the questions of `asks`, as the defs states them. `choose` returns the choice of a path (`none` or absent when there is none). */
export function derivedReadAnswersOf(asks: readonly D1DerivedAsk[], choose: (path: string) => string): D1DerivedReadAnswers {
  const chosen = (path: string): string => {
    const ask = asks.find(item => item.path === path);
    const choice = choose(path);
    return ask && choice !== D1_GAP_NONE && ask.candidates.includes(choice) ? choice : '';
  };
  const out: D1DerivedReadAnswers = { measures: [], groups: [], unstated: [] };
  for (const ask of asks.filter(item => item.kind === 'derivedMeasure')) {
    const measure = ask.path.slice('measure.'.length);
    const choice = chosen(ask.path);
    const count = /^count:(.+)$/u.exec(choice);
    const sum = /^sum:(.+)$/u.exec(choice);
    const target = sum ? splitSourceField(sum[1]) : null;
    if (!count && !target) {
      out.unstated.push(`measure:${measure}`);
      continue;
    }
    const row: D1DerivedMeasure = count ? { measure, op: 'count', source: count[1] } : { measure, op: 'sum', source: target!.source, field: target!.field };
    const where = chosen(measureWherePath(measure));
    const at = where.lastIndexOf('=');
    const condition = at > 0 ? splitSourceField(where.slice(0, at)) : null;
    if (condition) row.where = { source: condition.source, field: condition.field, value: where.slice(at + 1) };
    out.measures.push(row);
  }
  if (asks.some(item => item.kind === 'derivedWindow')) {
    const target = splitSourceField(chosen(WINDOW_FIELD_PATH));
    if (target) out['window'] = target;
    else out.unstated.push('window');
  }
  if (asks.some(item => item.kind === 'derivedGrain')) {
    const grain = chosen(WINDOW_GRAIN_PATH);
    if (grain) out.grain = grain;
    else out.unstated.push('grain');
  }
  for (const ask of asks.filter(item => item.kind === 'derivedGroup')) {
    const field = ask.path.slice('group.'.length);
    const target = splitSourceField(chosen(ask.path));
    if (target) out.groups.push({ field, source: target.source, sourceField: target.field });
    else out.unstated.push(`group:${field}`);
  }
  return out;
}

/** The entities the answers name as the source of a measure, the window or a group. Sorted, once each. */
export function derivedReadSourcesOf(answers: D1DerivedReadAnswers): string[] {
  const named = [
    ...answers.measures.flatMap(item => [item.source, ...(item.where ? [item.where.source] : [])]),
    ...(answers['window'] ? [answers['window'].source] : []),
    ...answers.groups.map(item => item.source),
  ];
  return [...new Set(named)].sort();
}

/**
 * The entities that compute the derived fields of the sources a panel uses (d1_424 s2): a measure over `Titulo.details.saldo`, which `Titulo` does not store, needs the entities its calculated field is
 * computed from (the answers `requestSources:<Source>` resolve25 already has). Sorted, once each. A source with no such answer adds none.
 */
export function derivedFieldSourcesOf(
  answers: D1DerivedReadAnswers,
  bodyOf: (entityId: string) => unknown,
  requestSources: Readonly<Record<string, readonly string[]>> | undefined,
): string[] {
  const used = [
    ...answers.measures.flatMap(item => [...(item.field ? [{ source: item.source, field: item.field }] : []), ...(item.where ? [{ source: item.where.source, field: item.where.field }] : [])]),
    ...(answers['window'] ? [answers['window']] : []),
    ...answers.groups.map(item => ({ source: item.source, field: item.sourceField })),
  ];
  const named = new Set<string>();
  for (const { source, field } of used) {
    if (!leavesOf(bodyOf(source)).some(leaf => leaf.path === field && leaf.derived)) continue;
    for (const extra of requestSources?.[source] ?? []) named.add(extra);
  }
  return [...named].sort();
}
