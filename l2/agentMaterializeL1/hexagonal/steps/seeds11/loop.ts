/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.ts" enhancement="_blank"/>

// d1_495 s5 and s5b. One code call per table of the hexagonal path. The code joins the accepted rows into persistence/seeds.ts. The old seedRows25 is not this step.

import { m12AgentInteraction } from '/_102021_/l2/agentMaterializeL1/helpers/m12Alias.js';
import { stepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { askUnit, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';
import { readImproveNotes, replaceImproveNotes, type ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';
import { mdmSources, planMdmSeed } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.js';
import { actorMdmSeedRows, l4ActorsOf } from '/_102021_/l2/agentMaterializeL1/helpers/mdmSeedRows.js';

const PROMPT_FOLDER = 'seeds11';

export const MAX_PARALLEL = 10;
export const MAX_WAVES = 8;
/** Three answers per table. The third call uses the reasoning marker. */
export const SEED_ATTEMPTS = 3;
export const SEED_REASONING_AFTER = 2;
export const DEFAULT_MAX_COST = 0.15;
export const PROGRESS_TITLE = '{{completed}}/{{total}} tables, failed {{failed}}';
export const ANSWER_TOOL = 'writeSeed';
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['rows'],
  properties: { rows: { type: 'array', items: { type: 'object' }, description: 'Initial rows of the table, one object per row.' } },
} as const;

export function promptFor(alias: 'code' | 'reasoning'): string {
  const prompt = stepPrompt(PROMPT_FOLDER);
  if (alias === 'code') return prompt;
  return prompt.replace('<!-- modelType: code -->', '<!-- modelType: reasoning -->');
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export interface SeedColumn {
  name: string;
  type: string;
  required: boolean;
}

export interface SeedForeignKey {
  column: string;
  to: string;
}

export interface SeedTable {
  tableId: string;
  tableName: string;
  entityId: string;
  columns: SeedColumn[];
  foreignKeys: SeedForeignKey[];
}

export interface SeedWorkRow {
  tableId: string;
  pending: boolean;
  /** Why the table is not asked: kept, waiting for a table it points at, or blocked by a required column that no seed of this module can fill. */
  reason: string;
}

const seedsRef = (moduleName: string): string => `${moduleName}/layer_1_external/persistence/seeds.ts`;
const unitRef = (moduleName: string, tableId: string): string => `${moduleName}/pipeline/agentMaterializeL1/seeds/${tableId}.json`;
const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/seeds/_run.json`;

function columnsOf(def: Record<string, unknown>): SeedColumn[] {
  const data = record(def.data);
  const columns = Array.isArray(data.columns) ? data.columns : [];
  return columns.map(column => {
    const row = record(column);
    return { name: text(row.name), type: text(row.type), required: row.required === true };
  }).filter(column => column.name.length > 0);
}

function foreignKeysOf(def: Record<string, unknown>): SeedForeignKey[] {
  const data = record(def.data);
  const keys = Array.isArray(data.foreignKeys) ? data.foreignKeys : [];
  return keys.map(key => {
    const row = record(key);
    return { column: text(row.column), to: text(row.to) };
  }).filter(key => key.column.length > 0 && key.to.length > 0);
}

async function tablesOf(io: EndpointsIo, moduleName: string): Promise<SeedTable[]> {
  const refs = (await io.list(`${moduleName}/layer_1_external/persistence`)).filter(ref => ref.endsWith('Table.defs.ts')).sort();
  const tables: SeedTable[] = [];
  for (const ref of refs) {
    const def = record(parseDefsText((await io.read(ref)) ?? ''));
    const data = record(def.data);
    const tableId = ref.split('/').pop()?.replace(/\.defs\.ts$/u, '') ?? '';
    tables.push({
      tableId,
      tableName: text(data.tableName) || tableId,
      entityId: text(data.entityId),
      columns: columnsOf(def),
      foreignKeys: foreignKeysOf(def),
    });
  }
  return tables;
}

function pointsAt(table: SeedTable, key: SeedForeignKey): boolean {
  return table.entityId === key.to || table.tableName === key.to || table.tableId === key.to || table.tableId === `${key.to}Table`;
}

export interface SeedUnit {
  calls: number;
  attempts: number;
  status: 'pending' | 'repair' | 'accepted' | 'failed';
  problems: string[];
  rows: Record<string, unknown>[];
  reportNote: string;
}

function emptyUnit(): SeedUnit {
  return { calls: 0, attempts: 0, status: 'pending', problems: [], rows: [], reportNote: '' };
}

async function readUnit(io: EndpointsIo, moduleName: string, tableId: string): Promise<SeedUnit> {
  const raw = await io.read(unitRef(moduleName, tableId));
  if (!raw) return emptyUnit();
  try {
    const parsed = record(JSON.parse(raw));
    const status = parsed.status;
    return {
      calls: typeof parsed.calls === 'number' ? parsed.calls : 0,
      attempts: typeof parsed.attempts === 'number' ? parsed.attempts : 0,
      status: status === 'repair' || status === 'accepted' || status === 'failed' ? status : 'pending',
      problems: Array.isArray(parsed.problems) ? parsed.problems.filter((line): line is string => typeof line === 'string') : [],
      rows: Array.isArray(parsed.rows) ? parsed.rows.filter(row => row && typeof row === 'object' && !Array.isArray(row)) as Record<string, unknown>[] : [],
      reportNote: text(parsed.reportNote),
    };
  } catch {
    return emptyUnit();
  }
}

async function writeUnit(io: EndpointsIo, moduleName: string, tableId: string, unit: SeedUnit): Promise<void> {
  await io.write(unitRef(moduleName, tableId), `${JSON.stringify(unit, null, 2)}\n`);
}

/** A required column that points at an entity with no table in this module and no MDM seed (Person, or an entity the seed does not cover). */
function blockedBy(table: SeedTable, tables: readonly SeedTable[], covered: ReadonlySet<string>): string {
  for (const key of table.foreignKeys) {
    const column = table.columns.find(item => item.name === key.column);
    if (!column?.required) continue;
    if (tables.some(item => pointsAt(item, key))) continue;
    if (covered.has(key.to)) continue;
    return `the required column ${key.column} points at ${key.to}, which is not a table of the module (a record of the MDM): a table seed cannot create it`;
  }
  return '';
}

function fkReady(table: SeedTable, tables: readonly SeedTable[], existing: string, covered: ReadonlySet<string>): boolean {
  return table.foreignKeys.every(key => {
    const target = tables.find(item => pointsAt(item, key));
    if (!target) return covered.has(key.to);
    return existing.includes(`"seedFor":${JSON.stringify(target.tableName)}`);
  });
}

/** Tables still missing from `seeds.ts`. A file that already holds the table is not asked again. A table whose foreign keys have no accepted rows is not asked yet. */
export async function tablesReady(io: EndpointsIo, moduleName: string): Promise<Set<string>> {
  return new Set((await tablesOf(io, moduleName)).map(table => table.tableId));
}

export async function seedWork(io: EndpointsIo, moduleName: string): Promise<SeedWorkRow[]> {
  const existing = (await io.read(seedsRef(moduleName))) ?? '';
  const tables = await tablesOf(io, moduleName);
  const covered = new Set((await planMdmSeed(io, moduleName)).targets);
  const rows: SeedWorkRow[] = [];
  for (const table of tables) {
    const unit = await readUnit(io, moduleName, table.tableId);
    const present = existing.includes(`"seedFor":${JSON.stringify(table.tableName)}`);
    const blocked = blockedBy(table, tables, covered);
    const pending = !present && !blocked && unit.status !== 'failed' && unit.status !== 'accepted' && fkReady(table, tables, existing, covered);
    const reason = present || unit.status === 'accepted' ? 'kept' : blocked ? `notGenerated: ${table.tableId}: ${blocked}` : unit.status === 'failed' ? 'failed: not asked again' : pending ? 'pending' : 'waits for the tables it points at';
    rows.push({ tableId: table.tableId, pending, reason });
  }
  return rows;
}

function enumValues(l4: string, column: string): string[] {
  let parsed: Record<string, unknown> = {};
  try { parsed = record(parseDefsText(l4)); } catch { parsed = {}; }
  const data = record(parsed.data);
  const fields = record(data.fields ?? parsed.fields ?? record(record(parsed.record).fields));
  const field = record(fields[column]);
  const values = Array.isArray(field.enum) ? field.enum : Array.isArray(field.values) ? field.values : [];
  return values.filter((value): value is string => typeof value === 'string');
}

function acceptedRows(existing: string, tableName: string): Record<string, unknown>[] {
  return datasetsOf(existing).find(dataset => dataset.tableName === tableName)?.rows ?? [];
}

/** The table, the L4 of the entity, the module rules, the domain type and the accepted rows of the tables it points at. */
export async function seedPackageText(io: EndpointsIo, moduleName: string, tableId: string): Promise<string> {
  const tables = await tablesOf(io, moduleName);
  const table = tables.find(item => item.tableId === tableId);
  if (!table) throw new Error(`seed table ${tableId} is not a table of ${moduleName}`);
  const defRef = `${moduleName}/layer_1_external/persistence/${tableId}.defs.ts`;
  const def = record(parseDefsText((await io.read(defRef)) ?? ''));
  const source = text(record(def.data).source);
  const suffix = source.includes('/l4/') ? source.slice(source.indexOf('/l4/') + 1) : source;
  const l4 = source ? (await io.read(source)) ?? (suffix ? await io.read(suffix) : null) : null;
  const rules = await io.read(`l4/${moduleName}/rules.defs.ts`);
  const domain = table.entityId ? await io.read(`${moduleName}/layer_3_domain/entities/${table.entityId}.ts`) : null;
  const existing = (await io.read(seedsRef(moduleName))) ?? '';
  const planned = await planMdmSeed(io, moduleName);
  const pointed = table.foreignKeys.map(key => {
    const target = tables.find(item => pointsAt(item, key));
    const rows = target ? acceptedRows(existing, target.tableName) : [...(planned.rowsByTarget.get(key.to) ?? [])];
    return `${key.column} -> ${key.to}: ${JSON.stringify(rows)}`;
  });
  return [
    `table: ${table.tableName}`,
    `columns: ${JSON.stringify(table.columns)}`,
    '',
    'L4:',
    l4 ?? '(none)',
    '',
    'rules:',
    rules ?? '(none)',
    '',
    'domain:',
    domain ?? '(none)',
    '',
    'accepted rows of referenced tables:',
    pointed.length ? pointed.join('\n') : '(none)',
  ].join('\n');
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/u;

function typeOk(type: string, value: unknown): boolean {
  if (type === 'text' || type === 'string' || type === 'uuid' || type === 'enum') return typeof value === 'string';
  if (type === 'number' || type === 'integer' || type === 'int' || type === 'decimal') return typeof value === 'number' && Number.isFinite(value);
  if (type === 'boolean' || type === 'bool') return typeof value === 'boolean';
  if (type === 'date' || type === 'datetime' || type === 'timestamp') return typeof value === 'string' && ISO_DATE.test(value);
  return true;
}

export interface SeedCheck {
  enums: Readonly<Record<string, readonly string[]>>;
  /** Column name to the ids already accepted on the table that column points at. */
  foreignIds: Readonly<Record<string, ReadonlySet<string>>>;
}

/** A row that omits a required column, leaves it empty, breaks a type or an enum, names an unknown column, repeats an id, or points a foreign key at a missing id is refused. */
export function checkSeedRows(table: SeedTable, rows: readonly Record<string, unknown>[], check: SeedCheck = { enums: {}, foreignIds: {} }): string[] {
  const problems: string[] = [];
  const known = new Set(table.columns.map(column => column.name));
  const ids = new Set<string>();
  rows.forEach((row, index) => {
    for (const name of Object.keys(row)) {
      if (!known.has(name)) problems.push(`row ${index} has the unknown column ${name}`);
    }
    for (const column of table.columns) {
      const value = row[column.name];
      const empty = value === undefined || value === null || value === '';
      if (column.required && empty) {
        problems.push(`row ${index} is missing the required column ${column.name}`);
        continue;
      }
      if (empty) continue;
      if (!typeOk(column.type, value)) problems.push(`row ${index} column ${column.name} has the wrong type`);
      const allowed = check.enums[column.name];
      if (allowed && allowed.length > 0 && (typeof value !== 'string' || !allowed.includes(value))) {
        problems.push(`row ${index} column ${column.name} is not a value of the L4 enum`);
      }
      const foreign = check.foreignIds[column.name];
      if (foreign && (typeof value !== 'string' || !foreign.has(value))) {
        problems.push(`row ${index} column ${column.name} does not point at an accepted id`);
      }
    }
    const id = row.id;
    if (typeof id === 'string') {
      if (ids.has(id)) problems.push(`row ${index} repeats the id ${id}`);
      ids.add(id);
    }
  });
  return problems;
}

function parseRows(answer: string): { rows: Record<string, unknown>[] } | { problems: string[] } {
  let parsed: unknown;
  try { parsed = JSON.parse(answer); } catch { return { problems: ['the seed answer is not JSON'] }; }
  const rows = record(parsed).rows;
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) return { problems: ['the seed answer has no rows'] };
  return { rows: rows as Record<string, unknown>[] };
}

/** Names `matchesTableLookup` accepts for a table this module declares: `tableName`, `tableId`, `entityId`. */
function ownedTableNames(tables: readonly SeedTable[]): Set<string> {
  const names = new Set<string>();
  for (const table of tables) {
    for (const name of [table.tableName, table.tableId, table.entityId]) {
      if (name) names.add(name);
    }
  }
  return names;
}

export function renderSeeds(project: number, moduleName: string, datasets: ReadonlyArray<{ tableName: string; rows: Record<string, unknown>[] }>, owned: ReadonlySet<string>): string {
  const lines = [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_1_external/persistence/seeds.ts" enhancement="_blank"/>`,
    '',
    `import type { TableSeedRows } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';`,
    '',
  ];
  datasets.forEach((dataset, index) => {
    const purpose = owned.has(dataset.tableName) ? 'initial' : 'test';
    lines.push(`export const seedRows${index} = ${JSON.stringify({ seedFor: dataset.tableName, purpose, rows: dataset.rows })} satisfies TableSeedRows;`);
  });
  lines.push(
    '',
    'export function applicableSeeds(mode: string): TableSeedRows[] {',
    "  if (mode !== 'development' && mode !== 'presentation') return [];",
    `  return [${datasets.map((_, index) => `seedRows${index}`).join(', ')}];`,
    '}',
    '',
  );
  return lines.join('\n');
}

export function datasetsOf(source: string): Array<{ tableName: string; rows: Record<string, unknown>[] }> {
  const datasets: Array<{ tableName: string; rows: Record<string, unknown>[] }> = [];
  const marker = 'export const seedRows';
  let from = 0;
  while (from < source.length) {
    const at = source.indexOf(marker, from);
    if (at < 0) break;
    const start = source.indexOf('{', at);
    const end = source.indexOf(' satisfies TableSeedRows', start);
    if (start < 0 || end < 0) break;
    const parsed = record(JSON.parse(source.slice(start, end)));
    const rows = Array.isArray(parsed.rows) ? parsed.rows as Record<string, unknown>[] : [];
    datasets.push({ tableName: text(parsed.seedFor), rows });
    from = end;
  }
  return datasets;
}

async function checkOf(io: EndpointsIo, moduleName: string, table: SeedTable): Promise<SeedCheck> {
  const defRef = `${moduleName}/layer_1_external/persistence/${table.tableId}.defs.ts`;
  const def = record(parseDefsText((await io.read(defRef)) ?? ''));
  const source = text(record(def.data).source);
  const suffix = source.includes('/l4/') ? source.slice(source.indexOf('/l4/') + 1) : source;
  const l4 = source ? (await io.read(source)) ?? (suffix ? await io.read(suffix) : null) ?? '' : '';
  const enums: Record<string, string[]> = {};
  for (const column of table.columns) {
    const values = enumValues(l4, column.name);
    if (values.length) enums[column.name] = values;
  }
  const existing = (await io.read(seedsRef(moduleName))) ?? '';
  const tables = await tablesOf(io, moduleName);
  const planned = await planMdmSeed(io, moduleName);
  const foreignIds: Record<string, ReadonlySet<string>> = {};
  for (const key of table.foreignKeys) {
    const target = tables.find(item => pointsAt(item, key));
    const ids = new Set<string>();
    if (target) {
      for (const row of acceptedRows(existing, target.tableName)) {
        if (typeof row.id === 'string') ids.add(row.id);
      }
    } else {
      for (const row of planned.rowsByTarget.get(key.to) ?? []) {
        if (typeof row.mdmId === 'string') ids.add(row.mdmId);
      }
    }
    foreignIds[key.column] = ids;
  }
  return { enums, foreignIds };
}

export interface SeedAccept {
  problems: string[];
  written: boolean;
}

/**
 * Accepts one table. A required column that the answer skips is a refusal and the file stays as it was.
 * A table already present in `seeds.ts` is left as it is.
 * The third refusal leaves the table without seed and records `notGenerated`.
 */
export async function acceptSeed(io: EndpointsIo, project: number, moduleName: string, tableId: string, answer: string, trace: readonly string[] = []): Promise<SeedAccept> {
  await addCost(io, moduleName, paidCost(trace));
  const tables = await tablesOf(io, moduleName);
  const table = tables.find(item => item.tableId === tableId);
  if (!table) return { problems: [`seed table ${tableId} is not a table of ${moduleName}`], written: false };
  const ref = seedsRef(moduleName);
  const current = (await io.read(ref)) ?? '';
  if (current.includes(`"seedFor":${JSON.stringify(table.tableName)}`)) return { problems: [], written: false };
  const unit = await readUnit(io, moduleName, tableId);
  const base: SeedUnit = { ...unit, attempts: unit.attempts + 1 };
  const refuse = async (problems: string[]): Promise<SeedAccept> => {
    const failed = base.attempts >= SEED_ATTEMPTS;
    const reportNote = failed ? `notGenerated: ${tableId}: ${problems.join(' ')}` : '';
    await writeUnit(io, moduleName, tableId, { ...base, status: failed ? 'failed' : 'repair', problems, rows: [], reportNote });
    return { problems: failed ? [reportNote] : problems, written: false };
  };
  const parsed = parseRows(answer);
  if ('problems' in parsed) return refuse(parsed.problems);
  const problems = checkSeedRows(table, parsed.rows, await checkOf(io, moduleName, table));
  if (problems.length > 0) return refuse(problems);
  const datasets = current ? datasetsOf(current) : [];
  datasets.push({ tableName: table.tableName, rows: parsed.rows });
  await io.write(ref, renderSeeds(project, moduleName, datasets, ownedTableNames(tables)));
  await writeUnit(io, moduleName, tableId, { ...base, status: 'accepted', problems: [], rows: parsed.rows, reportNote: '' });
  return { problems: [], written: true };
}

/** One Person per l4 actor, in the same two MDM tables. No actor, no row. */
async function actorDatasets(io: EndpointsIo, moduleName: string): Promise<Array<{ tableName: string; rows: Record<string, unknown>[] }>> {
  const accessSource = await io.read(`l4/${moduleName}/access.defs.ts`);
  if (l4ActorsOf(accessSource).length === 0) return [];
  const sources = await mdmSources();
  const built = await actorMdmSeedRows({
    moduleName,
    accessSource,
    roleSource: personEntity => io.read(`l4/${moduleName}/ontology/${personEntity}.defs.ts`),
    tableSource: sources.table,
    ontologySource: sources.ontology,
  });
  return built.filter(item => item.rows.length > 0).map(item => ({ tableName: item.seedFor, rows: item.rows }));
}

function withActorRows(
  datasets: Array<{ tableName: string; rows: Record<string, unknown>[] }>,
  actors: Array<{ tableName: string; rows: Record<string, unknown>[] }>,
): Array<{ tableName: string; rows: Record<string, unknown>[] }> {
  if (actors.length === 0) return datasets;
  const merged = datasets.map(dataset => ({ tableName: dataset.tableName, rows: [...dataset.rows] }));
  for (const actor of actors) {
    const found = merged.find(dataset => dataset.tableName === actor.tableName);
    if (found) found.rows.push(...actor.rows);
    else merged.push({ tableName: actor.tableName, rows: [...actor.rows] });
  }
  return merged;
}

/** Writes the MDM index and document rows once, including one Person per l4 actor. A file that already holds both sets is left as it is. Returns the gap report. */
export async function writeMdmSeed(io: EndpointsIo, project: number, moduleName: string): Promise<string> {
  const planned = await planMdmSeed(io, moduleName);
  const improve = await recordL4SeedGaps(project, moduleName, planned.gaps);
  const report = improve ? `${planned.report}${planned.report ? '\n' : ''}${improve}` : planned.report;
  const incoming = withActorRows(planned.datasets, await actorDatasets(io, moduleName));
  if (!incoming.length) return report;
  const ref = seedsRef(moduleName);
  const current = (await io.read(ref)) ?? '';
  const present = new Set(datasetsOf(current).map(dataset => dataset.tableName));
  const missing = incoming.filter(dataset => !present.has(dataset.tableName));
  if (!missing.length) return report;
  const datasets = current ? datasetsOf(current) : [];
  datasets.push(...missing);
  await io.write(ref, renderSeeds(project, moduleName, datasets, ownedTableNames(await tablesOf(io, moduleName))));
  return report;
}

const NOTES_PRODUCER = 'agentMaterializeL1';
const NOTES_LAYER = 1;
const SEED_WHERE = 'seed:';

type SeedGap = { table: string; column: string; mdmId: string; origin: 'l4' | 'platform' };

/** The L1 notebook note of a required column the first records have no value for. */
function seedColumnDraft(column: string, tables: readonly string[]): ImproveNoteDraft {
  return {
    subject: `first records: ${column}`,
    l4Names: [],
    l4Says: 'The column is required and has no default, and the first records have no value for it.',
    decided: `The first records without ${column} were not created: ${tables.join(', ')}.`,
    ifWrong: 'The module starts without these records.',
    l4ShouldSay: `A value for ${column} in the first records, or that it is not required.`,
    importance: 'should',
  };
}

/**
 * One note of the L1 notebook per column of the L4 left without a value, and the note of a column that no longer is missing leaves.
 * A note that would say the same is not written again. A failure is the returned text; the caller goes on.
 */
async function recordL4SeedGaps(project: number, moduleName: string, gaps: readonly SeedGap[]): Promise<string> {
  const tables = new Map<string, Set<string>>();
  for (const gap of gaps) {
    if (gap.origin !== 'l4') continue;
    tables.set(gap.column, (tables.get(gap.column) ?? new Set<string>()).add(gap.table));
  }
  const open = new Map([...tables].map(([column, names]) => [`${SEED_WHERE}${column}`, seedColumnDraft(column, [...names].sort())]));
  try {
    const stored = (await readImproveNotes(project, moduleName, NOTES_LAYER))?.notes ?? [];
    const mine = new Map(stored
      .filter(note => note.producer === NOTES_PRODUCER && note.where.startsWith(SEED_WHERE))
      .map(note => [note.where, note.decided]));
    const units = [
      ...[...mine.keys()].filter(where => !open.has(where)).map(where => ({ where, notes: [] })),
      ...[...open].filter(([where, draft]) => mine.get(where) !== draft.decided).map(([where, draft]) => ({ where, origin: 'code' as const, notes: [draft] })),
    ];
    if (units.length === 0) return '';
    const result = await replaceImproveNotes(project, moduleName, NOTES_LAYER, { producer: NOTES_PRODUCER, units });
    return result.refused.map(item => `notebook refused a note of ${item.where}: ${item.note.subject} (${item.reason})`).join('\n');
  } catch (error) {
    return `the notebook was not updated for the first records of ${moduleName}: ${error instanceof Error ? error.message : String(error)}`;
  }
}

export async function promptAlias(io: EndpointsIo, moduleName: string, tableId: string): Promise<'code' | 'reasoning'> {
  const unit = await readUnit(io, moduleName, tableId);
  return unit.attempts >= SEED_REASONING_AFTER ? 'reasoning' : 'code';
}

export function waveUnit(tableId: string, unit: SeedUnit): WaveUnit {
  return { name: tableId, status: unit.status, calls: unit.calls, attempts: unit.attempts };
}

interface RunFile {
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  cost: number;
  maxCost: number;
  stoppedBy: string;
}

async function readJson<T>(io: EndpointsIo, ref: string): Promise<T | null> {
  const raw = await io.read(ref);
  if (!raw) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export async function openRun(io: EndpointsIo, moduleName: string, taskId: string, limit: number, maxCost: number): Promise<void> {
  await io.write(runRef(moduleName), `${JSON.stringify({ taskId, active: true, limit, calls: 0, cost: 0, maxCost, stoppedBy: '' } satisfies RunFile, null, 2)}\n`);
}

export async function readRun(io: EndpointsIo, moduleName: string): Promise<RunFile | null> {
  return readJson<RunFile>(io, runRef(moduleName));
}

/** `calls > attempts` is in flight only while this task's `_run.json` is active. Any other run counts as `calls === attempts` (d1_508 s2). */
export function callsForDecision(calls: number, attempts: number, run: RunFile | null, taskId: string): number {
  if (calls <= attempts) return calls;
  if (run?.active === true && run.taskId !== '' && run.taskId === taskId) return calls;
  return attempts;
}

/** Writes that decision onto the record, so the next run does not see a call that already ended. */
export async function releaseLostCall(io: EndpointsIo, moduleName: string, tableId: string, taskId: string): Promise<void> {
  if (!(await tablesReady(io, moduleName)).has(tableId)) return;
  const unit = await readUnit(io, moduleName, tableId);
  const seen = callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId);
  if (seen === unit.calls) return;
  await writeUnit(io, moduleName, tableId, { ...unit, calls: seen });
}

export async function roundRoom(io: EndpointsIo, moduleName: string): Promise<number> {
  const run = await readJson<RunFile>(io, runRef(moduleName));
  return run ? run.limit - run.calls : Number.MAX_SAFE_INTEGER;
}

export type CallGate = 'call' | 'limit' | 'cost' | 'idle';

export async function gateCall(io: EndpointsIo, moduleName: string, taskId: string): Promise<CallGate> {
  const read = await readJson<RunFile>(io, runRef(moduleName));
  if (!read || !read.active) return read?.stoppedBy === 'cost' ? 'cost' : read?.stoppedBy === 'callLimit' ? 'limit' : 'idle';
  if (read.taskId && taskId && read.taskId !== taskId) return 'idle';
  const run = read.taskId || !taskId ? read : { ...read, taskId };
  if (run.cost >= run.maxCost) { await io.write(runRef(moduleName), `${JSON.stringify({ ...run, active: false, stoppedBy: 'cost' })}\n`); return 'cost'; }
  if (run.calls >= run.limit) { await io.write(runRef(moduleName), `${JSON.stringify({ ...run, active: false, stoppedBy: 'callLimit' })}\n`); return 'limit'; }
  await io.write(runRef(moduleName), `${JSON.stringify({ ...run, calls: run.calls + 1 })}\n`);
  return 'call';
}

const TRACE_LINE = /provider:\s*\S+\s+model:\s*\S+[\s\S]*?cost:\$(\d+(?:\.\d+)?)/u;

function paidCost(trace: readonly string[]): number {
  let cost = 0;
  for (const line of trace) {
    const match = TRACE_LINE.exec(line);
    if (match && !/ERROR\(/u.test(line)) cost = Number(match[1]);
  }
  return cost;
}

/** Adds one paid answer to `_run.json`. At `maxCost` the round stops and the next call does not leave. */
async function addCost(io: EndpointsIo, moduleName: string, cost: number): Promise<void> {
  if (!Number.isFinite(cost) || cost <= 0) return;
  const run = await readJson<RunFile>(io, runRef(moduleName));
  if (!run) return;
  const next = { ...run, cost: run.cost + cost };
  if (next.cost >= next.maxCost) {
    next.active = false;
    next.stoppedBy = 'cost';
  }
  await io.write(runRef(moduleName), `${JSON.stringify(next, null, 2)}\n`);
}

export async function unitCounts(io: EndpointsIo, moduleName: string, tableId: string): Promise<WaveUnit | null> {
  const tables = await tablesOf(io, moduleName);
  if (!tables.some(table => table.tableId === tableId)) return null;
  return waveUnit(tableId, await readUnit(io, moduleName, tableId));
}

export async function askSeed(io: EndpointsIo, moduleName: string, tableId: string): Promise<'ask' | 'waiting' | 'exhausted'> {
  const unit = await readUnit(io, moduleName, tableId);
  const verdict = askUnit(waveUnit(tableId, unit), SEED_ATTEMPTS);
  return verdict.ask ? 'ask' : verdict.why;
}

export async function countSeedCall(io: EndpointsIo, moduleName: string, tableId: string): Promise<void> {
  const unit = await readUnit(io, moduleName, tableId);
  await writeUnit(io, moduleName, tableId, { ...unit, calls: unit.calls + 1 });
}

export async function resetSeedRound(io: EndpointsIo, moduleName: string, tableId: string, reopen: boolean, taskId = ''): Promise<void> {
  if (!reopen) return;
  const unit = await readUnit(io, moduleName, tableId);
  if (callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId) > unit.attempts) return;
  await writeUnit(io, moduleName, tableId, emptyUnit());
}

export const REPAIR_HEAD = 'Repair. The previous answer was refused:';

export async function humanFor(io: EndpointsIo, moduleName: string, tableId: string): Promise<string> {
  const textOf = await seedPackageText(io, moduleName, tableId);
  const unit = await readUnit(io, moduleName, tableId);
  if (unit.status !== 'repair' || !unit.problems.length) return textOf;
  return `${textOf}\n\n# ${REPAIR_HEAD}\n${unit.problems.join('\n')}`;
}

export async function repairList(io: EndpointsIo, moduleName: string): Promise<{ repair: string[]; ready: string[]; report: string }> {
  const tables = await tablesOf(io, moduleName);
  const work = await seedWork(io, moduleName);
  const lines: string[] = [];
  const repair: string[] = [];
  const ready: string[] = [];
  for (const table of tables) {
    const unit = await readUnit(io, moduleName, table.tableId);
    const note = unit.reportNote ? `\n    ${unit.reportNote}` : '';
    lines.push(`${table.tableId}: ${unit.status} (calls ${unit.calls}, answers ${unit.attempts})${unit.problems.length && unit.status !== 'accepted' ? `\n    ${unit.problems.join('\n    ')}` : ''}${note}`);
    if (unit.status === 'repair' && unit.attempts < SEED_ATTEMPTS) repair.push(table.tableId);
    if (work.some(row => row.tableId === table.tableId && row.pending) && unit.attempts === 0 && unit.calls === 0) ready.push(table.tableId);
  }
  return { repair, ready, report: lines.join('\n') };
}

export function fanoutStep(agentName: string, planId: string, prompt: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0,
    interaction: m12AgentInteraction([`queued ${total} tables with maxParallel=${MAX_PARALLEL}`]),
    stepTitle: PROGRESS_TITLE, status: 'in_progress', nextSteps: [], agentName, prompt, rags: [], onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: PROGRESS_TITLE },
    planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

export function joinStep(agentName: string, planId: string, dependsOn: string, prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0, interaction: null, stepTitle: 'Join the seed rows', status: 'waiting_dependency', nextSteps: [], agentName, prompt, rags: [],
    planning: { planId, dependsOn: dependsOn ? [dependsOn] : [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}
