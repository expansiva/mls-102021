/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.ts" enhancement="_blank"/>

// d1_495 s5. One code call per table of the hexagonal path. The code joins the accepted rows into persistence/seeds.ts. The old seedRows25 is not this step.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';

const PROMPT = readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8');

export function promptFor(alias: 'code' | 'reasoning'): string {
  if (alias === 'code') return PROMPT;
  return PROMPT.replace('<!-- modelType: code -->', '<!-- modelType: reasoning -->');
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export interface SeedColumn {
  name: string;
  required: boolean;
}

export interface SeedTable {
  tableId: string;
  tableName: string;
  columns: SeedColumn[];
}

export interface SeedWorkRow {
  tableId: string;
  pending: boolean;
}

const seedsRef = (moduleName: string): string => `${moduleName}/layer_1_external/persistence/seeds.ts`;

function columnsOf(def: Record<string, unknown>): SeedColumn[] {
  const data = record(def.data);
  const columns = Array.isArray(data.columns) ? data.columns : [];
  return columns.map(column => {
    const row = record(column);
    return { name: text(row.name), required: row.required === true };
  }).filter(column => column.name.length > 0);
}

async function tablesOf(io: EndpointsIo, moduleName: string): Promise<SeedTable[]> {
  const refs = (await io.list(`${moduleName}/layer_1_external/persistence`)).filter(ref => ref.endsWith('Table.defs.ts')).sort();
  const tables: SeedTable[] = [];
  for (const ref of refs) {
    const def = record(parseDefsText((await io.read(ref)) ?? ''));
    const data = record(def.data);
    const tableId = ref.split('/').pop()?.replace(/\.defs\.ts$/u, '') ?? '';
    tables.push({ tableId, tableName: text(data.tableName) || tableId, columns: columnsOf(def) });
  }
  return tables;
}

/** Tables still missing from `seeds.ts`. A file that already holds the table is not asked again. */
export async function seedWork(io: EndpointsIo, moduleName: string): Promise<SeedWorkRow[]> {
  const existing = (await io.read(seedsRef(moduleName))) ?? '';
  const tables = await tablesOf(io, moduleName);
  return tables.map(table => ({ tableId: table.tableId, pending: !existing.includes(`"seedFor":${JSON.stringify(table.tableName)}`) }));
}

/** The table, the L4 text the table points at, and the module rules, when that file is there. */
export async function seedPackageText(io: EndpointsIo, moduleName: string, tableId: string): Promise<string> {
  const table = (await tablesOf(io, moduleName)).find(item => item.tableId === tableId);
  if (!table) throw new Error(`seed table ${tableId} is not a table of ${moduleName}`);
  const defRef = `${moduleName}/layer_1_external/persistence/${tableId}.defs.ts`;
  const def = record(parseDefsText((await io.read(defRef)) ?? ''));
  const source = text(record(def.data).source);
  const suffix = source.includes('/l4/') ? source.slice(source.indexOf('/l4/') + 1) : source;
  const l4 = source ? (await io.read(source)) ?? (suffix ? await io.read(suffix) : null) : null;
  const rules = await io.read(`${moduleName}/layer_3_domain/rules.defs.ts`);
  return [
    `table: ${table.tableName}`,
    `columns: ${JSON.stringify(table.columns)}`,
    '',
    'L4:',
    l4 ?? '(none)',
    '',
    'rules:',
    rules ?? '(none)',
  ].join('\n');
}

/** A row that omits a required column, or leaves it empty, is refused. The rows are not written. */
export function checkSeedRows(table: SeedTable, rows: readonly Record<string, unknown>[]): string[] {
  const problems: string[] = [];
  rows.forEach((row, index) => {
    for (const column of table.columns) {
      if (!column.required) continue;
      const value = row[column.name];
      if (value === undefined || value === null || value === '') problems.push(`row ${index} is missing the required column ${column.name}`);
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

function renderSeeds(project: number, moduleName: string, datasets: ReadonlyArray<{ tableName: string; rows: Record<string, unknown>[] }>): string {
  const lines = [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_1_external/persistence/seeds.ts" enhancement="_blank"/>`,
    '',
    `import type { TableSeedRows } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';`,
    '',
  ];
  datasets.forEach((dataset, index) => {
    lines.push(`export const seedRows${index} = ${JSON.stringify({ seedFor: dataset.tableName, purpose: 'initial', rows: dataset.rows })} satisfies TableSeedRows;`);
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

function datasetsOf(source: string): Array<{ tableName: string; rows: Record<string, unknown>[] }> {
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

export interface SeedAccept {
  problems: string[];
  written: boolean;
}

/**
 * Accepts one table. A required column that the answer skips is a refusal and the file stays as it was.
 * A table already present in `seeds.ts` is left as it is.
 */
export async function acceptSeed(io: EndpointsIo, project: number, moduleName: string, tableId: string, answer: string): Promise<SeedAccept> {
  const table = (await tablesOf(io, moduleName)).find(item => item.tableId === tableId);
  if (!table) return { problems: [`seed table ${tableId} is not a table of ${moduleName}`], written: false };
  const ref = seedsRef(moduleName);
  const current = (await io.read(ref)) ?? '';
  if (current.includes(`"seedFor":${JSON.stringify(table.tableName)}`)) return { problems: [], written: false };
  const parsed = parseRows(answer);
  if ('problems' in parsed) return { problems: parsed.problems, written: false };
  const problems = checkSeedRows(table, parsed.rows);
  if (problems.length > 0) return { problems, written: false };
  const datasets = current ? datasetsOf(current) : [];
  datasets.push({ tableName: table.tableName, rows: parsed.rows });
  await io.write(ref, renderSeeds(project, moduleName, datasets));
  return { problems: [], written: true };
}
