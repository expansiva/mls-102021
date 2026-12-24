/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.ts" enhancement="_blank"/>

/**
 * d1_473 s2a. Emits a runtime TableDefinition from an l1Table def. No model.
 * A column the def does not describe is not invented. Fields TableDefinition requires and the def
 * does not carry use the same fixed contract the persistence emitter already writes for every table.
 */

import type { L1TableDef, TableColumn } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { scalarForm } from '/_102021_/l2/helpers/l1Defs/scalarTypes.js';

/** Same fixed contract as `emitPersistence` for a module table. Not read from the L4. */
export const TABLE_CONTRACT_DEFAULTS = {
  purpose: 'transacao',
  backupHot: false,
  storageProfile: 'postgres',
  writeMode: 'sync',
  version: 1,
} as const;

export interface TableEmit {
  source: string;
  /** What the file does not carry because the def or TableDefinition has no place for it. */
  report: string[];
}

export function shouldWriteTable(presence: { defsExists: boolean; tsExists: boolean }): boolean {
  return presence.defsExists && !presence.tsExists;
}

export interface PlaceMode {
  /** Overwrite even when the text already matches. */
  force?: boolean;
  /** Rewrite only when the emitted text differs from the file. */
  refresh?: boolean;
  /** Name the file and do not write. */
  dry?: boolean;
}

/**
 * A file this agent emits by code. Without `refresh`, a file that exists stays (the same text is `kept`,
 * another text is `STALE, kept`). With `refresh`, a different text is written. `dry` never writes.
 */
export function placeByCode(current: string | null, next: string, name: string, mode: PlaceMode = {}): { write: boolean; line: string } {
  if (mode.dry) {
    if (mode.refresh ? current !== next : current === null) return { write: false, line: `${name}: would redo: the def moved` };
    if (current === next) return { write: false, line: `${name}: kept` };
    return { write: false, line: `${name}: STALE, kept: the def gives another text than the file (ask for it to be redone)` };
  }
  if (current === null || mode.force) return { write: true, line: `${name}: written` };
  if (current === next) return { write: false, line: `${name}: kept` };
  if (mode.refresh) return { write: true, line: `${name}: written` };
  return { write: false, line: `${name}: STALE, kept: the def gives another text than the file (ask for it to be redone)` };
}

/** Puts `source` on `tsPath` of `files` by `placeByCode`. Without `refresh` or `dry`, an existing file stays, as `materializeTableFile`. */
export function placeTableText(files: Map<string, string>, tsPath: string, source: string, mode: PlaceMode = {}): string {
  const current = files.has(tsPath) ? files.get(tsPath) ?? '' : null;
  const decision = placeByCode(current, source, tsPath, mode);
  if (decision.write) files.set(tsPath, source);
  return decision.line;
}

/** Puts `source` at the `.ts` next to `defsPath` only when the defs exist and the ts does not. */
export function materializeTableFile(files: Map<string, string>, defsPath: string, source: string): boolean {
  if (!defsPath.endsWith('.defs.ts')) return false;
  const tsPath = defsPath.replace(/\.defs\.ts$/u, '.ts');
  if (!shouldWriteTable({ defsExists: files.has(defsPath), tsExists: files.has(tsPath) })) return false;
  files.set(tsPath, source);
  return true;
}

export function emitTable(table: L1TableDef, project: number): TableEmit {
  const report: string[] = [];
  for (const item of table.data.missingFromL4 ?? []) report.push(`missing from L4: ${item}`);
  report.push(
    'purpose, backupHot, storageProfile, writeMode and version are the table contract, not fields of the def',
  );
  const columns = table.data.columns.map(column => emitColumn(column, report));
  const indexes = emitIndexes(table, report);
  const repositoryName = repositoryNameOf(table.data.entityId);
  const body = {
    moduleId: table.moduleName,
    repositoryName,
    tableName: table.data.tableName,
    purpose: TABLE_CONTRACT_DEFAULTS.purpose,
    description: table.data.tableName,
    backupHot: TABLE_CONTRACT_DEFAULTS.backupHot,
    storageProfile: TABLE_CONTRACT_DEFAULTS.storageProfile,
    writeMode: TABLE_CONTRACT_DEFAULTS.writeMode,
    columns,
    primaryKey: [...table.data.primaryKey],
    ...(indexes.length > 0 ? { indexes } : {}),
    version: TABLE_CONTRACT_DEFAULTS.version,
  };
  const folder = `${table.moduleName}/layer_1_external/persistence`;
  const source = [
    `/// <mls fileReference="_${project}_/l1/${folder}/${table.artifactId}.ts" enhancement="_blank"/>`,
    `import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';`,
    '',
    `export const tableDefinition = ${JSON.stringify(body, null, 2)} satisfies TableDefinition;`,
    '',
  ].join('\n');
  return { source, report };
}

function emitColumn(column: TableColumn, report: string[]): Record<string, unknown> {
  const mapped = columnPostgresType(column);
  if (mapped.note) report.push(mapped.note);
  const out: Record<string, unknown> = { name: column.name, postgresType: mapped.sql };
  if (!column.required) out.nullable = true;
  if (column.default !== undefined) out.defaultSql = defaultSql(column.default);
  if (column.enum && column.enum.length > 0) {
    report.push(`enum of ${column.name} is not a TableDefinition field: ${column.enum.join(', ')}`);
  }
  if (column.maxLength !== undefined) {
    report.push(`maxLength of ${column.name} is not a TableDefinition field: ${column.maxLength}`);
  }
  return out;
}

/** The column type the table file declares. The adapter test takes the sample of a column from here. */
export function columnPostgresType(column: TableColumn): { sql: string; note: string | null } {
  if (column.type === 'object') return { sql: 'JSONB', note: null };
  const form = scalarForm(column.type);
  if (form) return { sql: form.sql, note: null };
  return { sql: 'TEXT', note: `column ${column.name} type ${column.type} has no scalar form; emitted TEXT` };
}

function defaultSql(value: string | number | boolean | null): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return `'${value.replace(/'/gu, "''")}'`;
}

function sameAsPrimaryKey(columns: readonly string[], primaryKey: readonly string[]): boolean {
  return columns.length === primaryKey.length && columns.every((column, index) => column === primaryKey[index]);
}

function emitIndexes(table: L1TableDef, report: string[]): Array<Record<string, unknown>> {
  const indexes: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (const column of table.data.indexes) {
    if (sameAsPrimaryKey([column], table.data.primaryKey)) continue;
    const name = `${repositoryNameOf(table.data.entityId)}_${column}`;
    if (seen.has(name)) continue;
    seen.add(name);
    indexes.push({ name, columns: [column] });
  }
  for (const key of table.data.uniqueKeys) {
    if (sameAsPrimaryKey(key.columns, table.data.primaryKey)) continue;
    const name = `${repositoryNameOf(table.data.entityId)}_${key.columns.join('_')}_uk`;
    indexes.push({
      name,
      columns: [...key.columns],
      unique: true,
      ...(key.where ? { where: key.where } : {}),
    });
  }
  for (const key of table.data.foreignKeys) {
    report.push(`foreign key ${key.column} -> ${key.to} is not a TableDefinition field`);
  }
  if (table.data.state) {
    report.push(`state ${table.data.state.column} (${table.data.state.values.join(', ')}) is not a TableDefinition field`);
  }
  return indexes;
}

export function repositoryNameOf(entityId: string): string {
  return entityId.length === 0 ? entityId : entityId.charAt(0).toLowerCase() + entityId.slice(1);
}
