/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.ts" enhancement="_blank"/>

/**
 * d1_473 s5a. Writes one integration test per tdm adapter function. No model.
 * The text comes from the adapter def, the port record and the table def.
 * `read.mdmRecord` is left out. A function that only reports a known L4 gap
 * asserts that error. Anything else this emitter cannot prove on the table
 * is `test.skip` with the reason.
 */

import type { AdapterFunction, L1AdapterDef, L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import type { PortField } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { textSample, uuidSample, type TextLimits } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/sampleText.js';
import { columnPostgresType } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import { adapterRelFolder, quotedRelPath, rowTypeName } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';

export interface AdapterTestEmitInput {
  adapter: L1AdapterDef;
  table: L1TableDef;
  /** Port record fields, dotted (`details.litros`), or the entity def paths on a stage port. */
  fields: readonly PortField[];
  project: number;
  /** Stage port: the row type is the domain entity, not `<Entity>Record` on the port. */
  domainType?: boolean;
  /** Folder of the adapter `.defs.ts`. The test and the adapter `.ts` are written there. */
  folder?: string;
}

export function shouldWriteAdapterTest(presence: { adapterTsExists: boolean; testTsExists: boolean }): boolean {
  return presence.adapterTsExists && !presence.testTsExists;
}

/** Puts `source` next to the adapter `.ts` only when that file exists and the test does not. */
export function materializeAdapterTest(files: Map<string, string>, adapterTsPath: string, source: string): boolean {
  if (!adapterTsPath.endsWith('.ts') || adapterTsPath.endsWith('.test.ts') || adapterTsPath.endsWith('.defs.ts')) return false;
  const testPath = adapterTsPath.replace(/\.ts$/u, '.test.ts');
  if (!shouldWriteAdapterTest({ adapterTsExists: files.has(adapterTsPath), testTsExists: files.has(testPath) })) return false;
  files.set(testPath, source);
  return true;
}

export function emitAdapterTest(input: AdapterTestEmitInput): string {
  const entity = input.adapter.data.entityId;
  const moduleName = input.adapter.moduleName;
  const record = rowTypeName(entity, input.domainType === true);
  const leaves = leafFields(input.fields);
  const columns = input.table.data.columns.map(column => column.name);
  const functions = input.adapter.data.functions.filter(fn => fn.capability !== 'read.mdmRecord');
  const optional = optionalNames(functions);
  const values: ColumnValues = {
    shape: richestObject(functions),
    // A date of the L4 is a TEXT column: it takes a date all the same.
    columns: new Map(input.table.data.columns.map((column, position) => [column.name, { sql: column.type === 'date' ? 'DATE' : columnPostgresType(column).sql, position }])),
    // A def read from disk is not type-checked: one that states no key has no unique column.
    keys: [input.table.data.primaryKey ?? [], ...(input.table.data.uniqueKeys ?? []).map(key => key.columns)],
  };
  const body = functions.map(fn => renderTest(fn, entity, record, leaves, optional, values)).join('\n\n');
  const folder = adapterRelFolder(moduleName, input.folder);
  const tableWalk = quotedRelPath(folder, 'layer_1_external/persistence');
  return [
    `/// <mls fileReference="_${input.project}_/l1/${moduleName}/${folder}/${entity}Adapter.test.ts" enhancement="_blank"/>`,
    `import assert from 'node:assert/strict';`,
    `import { randomBytes } from 'node:crypto';`,
    `import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';`,
    `import { tmpdir } from 'node:os';`,
    `import path from 'node:path';`,
    `import test from 'node:test';`,
    `import { fileURLToPath } from 'node:url';`,
    `import { Pool } from 'pg';`,
    `import type { AppEnv } from '/_102034_/l1/server/layer_1_external/config/env.js';`,
    `import { resetProjectsConfigCache } from '/_102034_/l1/server/layer_1_external/config/projectConfig.js';`,
    `import { createPostgresModuleDataRuntime, type ITableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';`,
    `import { buildCreateIndexSql, buildCreateTableSql } from '/_102034_/l1/server/layer_1_external/persistence/schemaBootstrap.js';`,
    `import { loadResolvedTableDefinitions, resetResolvedTableDefinitionsCache } from '/_102034_/l1/server/layer_1_external/persistence/registry.js';`,
    `import { AppError, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';`,
    `import { ${entity}Adapter } from '/_${input.project}_/l1/${moduleName}/${folder}/${entity}Adapter.js';`,
    input.domainType
      ? `import type { ${entity} } from '/_${input.project}_/l1/${moduleName}/layer_3_domain/entities/${entity}.js';`
      : `import type { ${record} } from '/_${input.project}_/l1/${moduleName}/layer_2_application/ports/${entity}Port.js';`,
    `import { tableDefinition } from '/_${input.project}_/l1/${moduleName}/layer_1_external/persistence/${input.table.artifactId}.js';`,
    '',
    `const MODULE_ID = ${JSON.stringify(moduleName)};`,
    `const PROJECT_ID = ${JSON.stringify(String(input.project))};`,
    `const REPOSITORY = ${JSON.stringify(repositoryName(entity))};`,
    `const optedIn = process.env.RUN_INTEGRATION_TESTS === 'true' && (process.env.L1F2_TEST_PG_URL ?? '') !== '';`,
    `const skipReason = 'needs RUN_INTEGRATION_TESTS=true and L1F2_TEST_PG_URL';`,
    `const COLUMNS = [${columns.map(name => JSON.stringify(name)).join(', ')}] as const;`,
    '',
    `let pool: Pool | null = null;`,
    `let schema = '';`,
    `let projectsDir = '';`,
    `let previousCwd = '';`,
    `let repo: ITableRepository<${record}>;`,
    `let sqlTable = '';`,
    `let adapter: ${entity}Adapter;`,
    '',
    HELPERS.replaceAll('AdapterPlaceholder', `${entity}Adapter`).replace('/*TABLE_WALK*/', tableWalk),
    '',
    body,
    '',
  ].join('\n');
}

const HELPERS = `function localTestUrl(): string {
  const raw = process.env.L1F2_TEST_PG_URL ?? '';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('L1F2_TEST_PG_URL must be a local collab_app_test URL');
  }
  const database = decodeURIComponent(url.pathname.replace(/^\\//u, ''));
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname) || database !== 'collab_app_test') {
    throw new Error('L1F2_TEST_PG_URL must be a local collab_app_test URL');
  }
  return raw;
}

function quoteIdent(name: string): string {
  return '"' + name.replace(/"/gu, '') + '"';
}

function appEnv(): AppEnv {
  return {
    appEnv: 'development',
    runtimeMode: 'postgres',
    writeBehindEnabled: false,
    tickEnabled: false,
    testsEnabled: true,
    port: 0,
    pgHost: '127.0.0.1',
    pgPort: 5432,
    pgDatabase: 'collab_app_test',
    pgUser: 'test',
    pgPassword: '',
    logLevel: 'silent',
    actorScope: [],
    organizationCountryCode: 'US',
    studioEnabled: false,
    s3BucketPattern: '',
    s3BucketTmpPattern: '',
    attachmentMaxBytes: 1,
    attachmentAllowedMime: [],
    identityCacheTtlSeconds: 300,
    dynamoTableMdm: 'mdm',
    dynamoTableMdmRelationship: 'mdmRelationship',
    dynamoTableMdmProspectRelationship: 'mdmProspectRelationship',
    dynamoTableMdmAuditLog: 'mdmAuditLog',
    dynamoTableMdmTag: 'mdmTag',
    dynamoTableMdmComment: 'mdmComment',
    dynamoTableMdmAttachment: 'mdmAttachment',
    dynamoTableMdmNumberSequence: 'mdmNumberSequence',
    awsRegion: 'us-east-1',
  } as AppEnv;
}

function stamp(): string {
  return new Date().toISOString().replace(/\\D/gu, '').slice(0, 14);
}

function schemaAge(name: string): number | null {
  const match = /^l1f2_.+_(\\d{14})_[a-z0-9]+$/u.exec(name);
  if (!match?.[1]) return null;
  const digits = match[1];
  const iso = digits.slice(0, 4) + '-' + digits.slice(4, 6) + '-' + digits.slice(6, 8) + 'T' + digits.slice(8, 10) + ':' + digits.slice(10, 12) + ':' + digits.slice(12, 14) + 'Z';
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

function readPath(value: unknown, pathName: string): unknown {
  let current = value;
  for (const part of pathName.split('.')) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

async function dropOldSchemas(client: Pool): Promise<void> {
  const found = await client.query<{ nspname: string }>("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'l1f2_%'");
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const row of found.rows) {
    const born = schemaAge(row.nspname);
    if (born !== null && born < cutoff) await client.query('DROP SCHEMA ' + quoteIdent(row.nspname) + ' CASCADE');
  }
}

async function insertSql(record: Record<string, unknown>): Promise<void> {
  const values = COLUMNS.map(name => record[name]);
  const marks = COLUMNS.map((_, index) => '$' + String(index + 1)).join(', ');
  await pool!.query('INSERT INTO ' + sqlTable + ' (' + COLUMNS.map(quoteIdent).join(', ') + ') VALUES (' + marks + ')', values);
}

async function selectWhere(column: string, value: unknown): Promise<Record<string, unknown>[]> {
  const found = await pool!.query<Record<string, unknown>>('SELECT * FROM ' + sqlTable + ' WHERE ' + quoteIdent(column) + ' = $1', [value]);
  return found.rows;
}

async function open(): Promise<void> {
  const url = new URL(localTestUrl());
  schema = 'l1f2_' + MODULE_ID.toLowerCase() + '_' + stamp() + '_' + randomBytes(3).toString('hex');
  url.searchParams.set('options', '-c search_path=' + schema);
  pool = new Pool({ connectionString: url.toString(), max: 2 });
  const client = await pool.connect();
  try {
    await dropOldSchemas(pool);
    await client.query('CREATE SCHEMA ' + quoteIdent(schema));
    await client.query('SET search_path TO ' + quoteIdent(schema));
    const shown = await client.query<{ search_path: string }>('SHOW search_path');
    const current = (shown.rows[0]?.search_path ?? '').split(',')[0]?.trim().replace(/"/gu, '') ?? '';
    if (current === 'public' || current !== schema) throw new Error('search_path fell on public');
    projectsDir = mkdtempSync(path.join(tmpdir(), 'l1f2-projects-'));
    const persistence = path.join(projectsDir, 'mls-' + PROJECT_ID, 'l1', MODULE_ID, 'layer_1_external', 'persistence');
    mkdirSync(persistence, { recursive: true });
    const sourceDir = path.join(path.dirname(fileURLToPath(import.meta.url)), /*TABLE_WALK*/);
    for (const name of readdirSync(sourceDir)) {
      if (!name.endsWith('Table.ts') || name.endsWith('.defs.ts') || name.includes('.test.')) continue;
      writeFileSync(path.join(persistence, name), readFileSync(path.join(sourceDir, name), 'utf8'));
    }
    writeFileSync(path.join(projectsDir, 'config.json'), JSON.stringify({
      defaultProjectId: PROJECT_ID,
      projects: {
        [PROJECT_ID]: {
          root: './client',
          type: 'client',
          persistenceModules: [{ moduleId: MODULE_ID, tableDefsDir: '_' + PROJECT_ID + '_/l1/' + MODULE_ID + '/layer_1_external/persistence' }],
        },
        '102029': { root: './fe', type: 'master frontend' },
        '102034': { root: './be', type: 'master backend' },
      },
    }));
    previousCwd = process.cwd();
    process.chdir(projectsDir);
    resetProjectsConfigCache();
    resetResolvedTableDefinitionsCache();
    const env = appEnv();
    const resolved = (await loadResolvedTableDefinitions(env)).find(item => item.repositoryName === REPOSITORY && item.moduleId === MODULE_ID);
    if (!resolved) throw new Error('resolved table was not registered for ' + REPOSITORY);
    if (resolved.repositoryName !== tableDefinition.repositoryName) throw new Error('registered repository does not match the table file');
    await client.query(buildCreateTableSql(resolved));
    for (const sql of buildCreateIndexSql(resolved)) await client.query(sql);
    sqlTable = quoteIdent(resolved.tableName);
    repo = await createPostgresModuleDataRuntime(env, pool).getTable(REPOSITORY);
  } catch (error) {
    // The schema may exist already: drop it before the pool closes, and say so when even that fails (never a silent leftover).
    let leftover = '';
    try {
      await client.query('DROP SCHEMA IF EXISTS ' + quoteIdent(schema) + ' CASCADE');
    } catch (dropError) {
      leftover = ' (and DROP SCHEMA ' + schema + ' failed: ' + (dropError instanceof Error ? dropError.message : String(dropError)) + ')';
    }
    await pool.end();
    pool = null;
    throw new Error((error instanceof Error ? error.message : String(error)) + leftover, { cause: error });
  } finally {
    client.release();
  }
}

test.before(async () => {
  if (!optedIn) return;
  await open();
  adapter = new AdapterPlaceholder(repo, { moduleId: MODULE_ID } as RequestContext);
});

/** Each test starts with an empty table, in the schema of this file only. */
test.beforeEach(async () => {
  if (pool && schema) await pool.query('DELETE FROM ' + quoteIdent(schema) + '.' + sqlTable);
});

test.after(async () => {
  if (previousCwd) process.chdir(previousCwd);
  resetProjectsConfigCache();
  resetResolvedTableDefinitionsCache();
  if (projectsDir) rmSync(projectsDir, { recursive: true, force: true });
  let dropFailure: Error | null = null;
  if (pool && schema) {
    try {
      await pool.query('DROP SCHEMA IF EXISTS ' + quoteIdent(schema) + ' CASCADE');
    } catch (error) {
      dropFailure = new Error('DROP SCHEMA ' + schema + ' failed: ' + (error instanceof Error ? error.message : String(error)), { cause: error });
      console.error(dropFailure.message);
    }
  }
  if (pool) await pool.end();
  pool = null;
  if (dropFailure) throw dropFailure;
});`;

function repositoryName(entityId: string): string {
  return entityId.length === 0 ? entityId : entityId.charAt(0).toLowerCase() + entityId.slice(1);
}

function leafFields(fields: readonly PortField[]): PortField[] {
  return fields.filter(field => !fields.some(other => other.name.startsWith(`${field.name}.`)));
}

function renderTest(fn: AdapterFunction, entity: string, record: string, leaves: readonly PortField[], optional: ReadonlySet<string>, values: ColumnValues): string {
  const title = `${entity}.${fn.function}`;
  const gap = [...(fn.missingFromL4 ?? []), ...(fn.missingFromCatalog ?? [])];
  if (gap.length > 0) {
    const code = fn.capability === 'locate.byText' && gap.some(item => item.toLowerCase().includes('search'))
      ? 'L4_NO_SEARCH_FIELDS'
      : null;
    if (!code) return `test(${JSON.stringify(title)}, { skip: ${JSON.stringify(`not measured: ${gap.join(', ')}`)} }, () => undefined);`;
    const args = fn.params.map(param => param.name === 'text' ? JSON.stringify('fuel') : 'undefined').join(', ');
    return `test(${JSON.stringify(`${title} reports ${code}`)}, { skip: !optedIn && skipReason }, async () => {
  await assert.rejects(() => adapter.${fn.function}(${args}), (error: unknown) => error instanceof AppError && error.code === ${JSON.stringify(code)});
});`;
  }
  try {
    if (fn.capability === 'create') return createTest(title, fn, record, leaves, values);
    if (fn.capability === 'read.byId') return readTest(title, fn, record, leaves, values);
    if (fn.capability === 'locate.byColumn') return locateTest(title, fn, record, leaves, values);
    if (fn.capability === 'listByForeignKey') return listTest(title, fn, record, leaves, optional, values);
    if (fn.capability === 'count') return countTest(title, fn, record, leaves, optional, values);
    if (fn.capability === 'update') return updateTest(title, fn, record, leaves, values);
    if (fn.capability === 'delete') return deleteTest(title, fn, record, leaves, values);
    return `test(${JSON.stringify(title)}, { skip: ${JSON.stringify(`not measured: ${fn.capability} is outside the table proof`)} }, () => undefined);`;
  } catch (error) {
    if (error instanceof UnmeasuredField) {
      return `test(${JSON.stringify(title)}, { skip: ${JSON.stringify(`not measured: ${error.fieldName} (${error.fieldType})`)} }, () => undefined);`;
    }
    throw error;
  }
}

function createTest(title: string, fn: AdapterFunction, record: string, leaves: readonly PortField[], values: ColumnValues): string {
  const param = fn.params.find(item => item.name === 'record');
  const built = unwrapToParam(rowOf(leaves, 40, values), param?.type ?? values.shape);
  const row: Record<string, unknown> = isBag(built) ? built : {};
  const omitId = param?.type.includes('Omit') === true;
  if (omitId) {
    delete row.id;
    delete row.version;
  }
  const paramType = (param?.type ?? 'Row').replace(/\bRow\b/gu, record);
  const anchor = anchorColumn(leaves);
  const checks = (fn.writes ?? []).filter(path => path !== 'id' && path !== 'version')
    .map(path => `  assert.deepEqual(readPath(found, ${JSON.stringify(path)}), readPath(input, ${JSON.stringify(path)}));`)
    .join('\n');
  return `test(${JSON.stringify(`${title} inserts the row`)}, { skip: !optedIn && skipReason }, async () => {
  const input = ${JSON.stringify(row)} as ${paramType};
  await adapter.${fn.function}(input);
  const rows = await selectWhere(${JSON.stringify(anchor)}, readPath(input, ${JSON.stringify(anchor)}));
  assert.equal(rows.length, 1);
  const found = rows[0] ?? {};
  assert.equal(typeof found.id, 'string');
  assert.ok(found.id);
  assert.ok(found.version !== undefined && found.version !== null);
${checks}
});`;
}

function readTest(title: string, fn: AdapterFunction, record: string, leaves: readonly PortField[], values: ColumnValues): string {
  const row = rowOf(leaves, 50, values);
  return `test(${JSON.stringify(`${title} returns the seeded row`)}, { skip: !optedIn && skipReason }, async () => {
  const input = ${cast(record, row)};
  await insertSql(input as unknown as Record<string, unknown>);
  const found = await adapter.${fn.function}(input.id);
  assert.equal(found?.id, input.id);
  const missing = await adapter.${fn.function}('00000000-0000-4000-8000-000000009999');
  assert.equal(missing, null);
});`;
}

function locateTest(title: string, fn: AdapterFunction, record: string, leaves: readonly PortField[], values: ColumnValues): string {
  const orderField = firstLiteral(fn, 'orderBy') ?? 'id';
  const filterField = whereColumn(fn, orderField, leaves, values);
  const leaf = leafNamed(leaves, filterField);
  // A column a unique index holds cannot repeat: each row has its own value and the filter picks the middle one.
  const alone = standsAlone(filterField, leaves, values);
  const shared = sample(leaf, 60, false, values);
  const seededRow = (seed: number): Record<string, unknown> => {
    const row = rowOf(leaves, seed, values);
    setPath(row, orderField, sample(leafNamed(leaves, orderField), seed, false, values));
    return row;
  };
  const rows = [0, 1, 2].map(index => {
    const row = seededRow(60 + index);
    setPath(row, filterField, alone ? sample(leaf, 60 + index, false, values) : shared);
    return row;
  });
  // A row outside the filter that sorts first: an adapter that ignores the filter returns another row.
  let outside = '';
  if (!alone) {
    const row = seededRow(63);
    setPath(row, filterField, otherThan(leaf, shared, 69, values));
    outside = `\n  await insertSql(${JSON.stringify(row)} as unknown as Record<string, unknown>);`;
  }
  return `test(${JSON.stringify(`${title} filters, orders and pages`)}, { skip: !optedIn && skipReason }, async () => {
  const seeded = ${JSON.stringify(rows)} as ${record}[];
  for (const row of seeded) await insertSql(row as unknown as Record<string, unknown>);${outside}
  const page = await adapter.${fn.function}({ ${filterField}: seeded[${alone ? 1 : 0}]!.${filterField} }, { field: ${JSON.stringify(orderField)}, direction: 'desc' }, 1, ${alone ? 0 : 1});
  assert.equal(page.pageSize, 1);
  assert.equal(page.items.length, 1);
  const ordered = [...seeded].sort((left, right) => String(right.${orderField}).localeCompare(String(left.${orderField})));
  assert.equal(page.items[0]?.id, ordered[1]?.id);
});`;
}

function listTest(title: string, fn: AdapterFunction, record: string, leaves: readonly PortField[], optional: ReadonlySet<string>, values: ColumnValues): string {
  const field = firstLiteral(fn, 'field') ?? 'id';
  const leaf = leafNamed(leaves, field);
  const alone = standsAlone(field, leaves, values);
  const wanted = sample(leaf, 70, false, values);
  const other = otherThan(leaf, wanted, 79, values);
  const rows = [0, 1, 2].map(index => {
    const row = rowOf(leaves, 70 + index, values);
    setPath(row, field, alone ? sample(leaf, 70 + index, false, values) : index === 2 ? other : wanted);
    return row;
  });
  const expected = alone ? '[seeded[0]!.id]' : '[seeded[0]!.id, seeded[1]!.id]';
  return `test(${JSON.stringify(`${title} returns one foreign key`)}, { skip: !optedIn && skipReason }, async () => {
  const seeded = ${JSON.stringify(rows)} as ${record}[];
  for (const row of seeded) await insertSql(row as unknown as Record<string, unknown>);
  const found = await adapter.${fn.function}(${JSON.stringify(field)}, ${readSample(field, wanted, optional)});
  assert.deepEqual(found.map(row => row.id).sort(), ${expected}.sort());
});`;
}

function countTest(title: string, fn: AdapterFunction, record: string, leaves: readonly PortField[], optional: ReadonlySet<string>, values: ColumnValues): string {
  const field = whereColumn(fn, 'id', leaves, values);
  const leaf = leafNamed(leaves, field);
  const alone = standsAlone(field, leaves, values);
  const wanted = sample(leaf, 80, false, values);
  const other = otherThan(leaf, wanted, 89, values);
  const rows = [0, 1, 2].map(index => {
    const row = rowOf(leaves, 80 + index, values);
    setPath(row, field, alone ? sample(leaf, 80 + index, false, values) : index === 2 ? other : wanted);
    return row;
  });
  const read = readSample(field, wanted, optional);
  return `test(${JSON.stringify(`${title} matches count(*)`)}, { skip: !optedIn && skipReason }, async () => {
  const seeded = ${JSON.stringify(rows)} as ${record}[];
  for (const row of seeded) await insertSql(row as unknown as Record<string, unknown>);
  const counted = await adapter.${fn.function}({ ${field}: ${read} });
  const sql = await pool!.query<{ count: string }>('SELECT count(*)::text AS count FROM ' + sqlTable + ' WHERE ' + quoteIdent(${JSON.stringify(field)}) + ' = $1', [${read}]);
  assert.equal(counted, Number(sql.rows[0]?.count ?? 0));
});`;
}

function updateTest(title: string, fn: AdapterFunction, record: string, leaves: readonly PortField[], values: ColumnValues): string {
  const row = rowOf(leaves, 90, values);
  const conflict = rowOf(leaves, 100, values);
  const target = (fn.writes ?? []).find(path => path !== 'id' && path !== 'version')
    ?? leaves.find(leaf => leaf.name !== 'id' && leaf.name !== 'version')?.name
    ?? 'id';
  const changed = sample(leafNamed(leaves, target), 91, true, values);
  const patch = patchValue(row, target, changed);
  const unchanged = leaves
    .filter(leaf => leaf.name !== target && leaf.name !== 'id' && leaf.name !== 'version')
    .map(leaf => `  assert.deepEqual(readPath(found, ${JSON.stringify(leaf.name)}), readPath(input, ${JSON.stringify(leaf.name)}));`)
    .join('\n');
  const patchText = `${JSON.stringify(patch)} as Partial<${record}>`;
  return `test(${JSON.stringify(`${title} changes only the patch`)}, { skip: !optedIn && skipReason }, async () => {
  const input = ${cast(record, row)};
  await insertSql(input as unknown as Record<string, unknown>);
  await adapter.${fn.function}(input.id, input.version, ${patchText});
  const rows = await selectWhere('id', input.id);
  assert.equal(rows.length, 1);
  const found = rows[0] ?? {};
  assert.equal(found.id, input.id);
  assert.equal(Number(found.version), Number(input.version) + 1);
  assert.deepEqual(readPath(found, ${JSON.stringify(target)}), ${JSON.stringify(changed)});
${unchanged}
});

test(${JSON.stringify(`${title} a second write with the same version is 409`)}, { skip: !optedIn && skipReason }, async () => {
  const input = ${cast(record, conflict)};
  await insertSql(input as unknown as Record<string, unknown>);
  await adapter.${fn.function}(input.id, input.version, ${patchText});
  await assert.rejects(() => adapter.${fn.function}(input.id, input.version, ${patchText}), (error: unknown) => error instanceof AppError && error.statusCode === 409);
});

test(${JSON.stringify(`${title} a missing id is 404`)}, { skip: !optedIn && skipReason }, async () => {
  await assert.rejects(() => adapter.${fn.function}('00000000-0000-4000-8000-000000000099', 1, ${patchText}), (error: unknown) => error instanceof AppError && error.statusCode === 404);
});`;
}

function patchValue(row: Record<string, unknown>, pathName: string, value: unknown): Record<string, unknown> {
  if (!pathName.includes('.')) return { [pathName]: value };
  const head = pathName.split('.')[0] ?? pathName;
  const copy = JSON.parse(JSON.stringify(row[head] ?? {})) as Record<string, unknown>;
  setPath(copy, pathName.slice(head.length + 1), value);
  return { [head]: copy };
}

function deleteTest(title: string, fn: AdapterFunction, record: string, leaves: readonly PortField[], values: ColumnValues): string {
  const row = rowOf(leaves, 95, values);
  return `test(${JSON.stringify(`${title} removes the row`)}, { skip: !optedIn && skipReason }, async () => {
  const input = ${cast(record, row)};
  await insertSql(input as unknown as Record<string, unknown>);
  await adapter.${fn.function}(input.id);
  assert.equal((await selectWhere('id', input.id)).length, 0);
});`;
}

function firstLiteral(fn: AdapterFunction, param: string): string | null {
  const found = fn.params.find(item => item.name === param);
  const match = found ? /"([^"]+)"/u.exec(found.type) : null;
  return match?.[1] ?? null;
}

/** A filter column, one that may repeat when there is one. */
function whereColumn(fn: AdapterFunction, avoid: string, leaves: readonly PortField[], values: ColumnValues): string {
  const param = fn.params.find(item => item.name === 'where');
  const names = param ? [...param.type.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\?/gu)].map(item => item[1] ?? '') : [];
  const others = names.filter(name => name !== avoid);
  return others.find(name => !standsAlone(name, leaves, values)) ?? others[0] ?? names[0] ?? 'id';
}

/** True when two rows cannot share the value of `column`: every other column of one of its unique keys has one sample for all rows. */
function standsAlone(column: string, leaves: readonly PortField[], values: ColumnValues): boolean {
  return values.keys.some(key => key.includes(column) && key.every(other => other === column
    || sample(leafNamed(leaves, other), 0, false, values) === sample(leafNamed(leaves, other), 1, false, values)));
}

/** A value that differs from `wanted`: the second member of a closed list, the other boolean, or the sample of another seed. */
function otherThan(field: PortField, wanted: unknown, seed: number, values: ColumnValues): unknown {
  const other = sample(field, seed, true, values);
  if (other !== wanted) return other;
  if (typeof wanted === 'boolean') return !wanted;
  throw new UnmeasuredField(field.name, field.type);
}

function anchorColumn(leaves: readonly PortField[]): string {
  return leaves.find(item => !item.name.includes('.') && item.name !== 'id' && item.name !== 'version')?.name ?? 'id';
}

function leafNamed(leaves: readonly PortField[], name: string): PortField {
  return leaves.find(leaf => leaf.name === name) ?? { name, type: 'string', required: true };
}

function rowOf(leaves: readonly PortField[], seed: number, values: ColumnValues): Record<string, unknown> {
  const value: Record<string, unknown> = {};
  for (const leaf of leaves) setPath(value, leaf.name, sample(leaf, seed, false, values));
  return value;
}

function cast(record: string, value: unknown): string {
  return `${JSON.stringify(value)} as ${record}`;
}

function setPath(target: Record<string, unknown>, pathName: string, value: unknown): void {
  const parts = pathName.split('.');
  let current = target;
  for (const part of parts.slice(0, -1)) {
    const next = current[part];
    if (!next || typeof next !== 'object') {
      const created: Record<string, unknown> = {};
      current[part] = created;
      current = created;
    } else current = next as Record<string, unknown>;
  }
  current[parts[parts.length - 1] ?? pathName] = value;
}

class UnmeasuredField extends Error {
  readonly fieldName: string;
  readonly fieldType: string;
  constructor(fieldName: string, fieldType: string) {
    super(`not measured: ${fieldName} (${fieldType})`);
    this.fieldName = fieldName;
    this.fieldType = fieldType;
  }
}

interface ColumnInfo {
  sql: string;
  position: number;
}

/** What the table says about each column, and the richest object a function takes. */
interface ColumnValues {
  shape: string;
  columns: ReadonlyMap<string, ColumnInfo>;
  /** Primary key and unique keys, by column. */
  keys: readonly (readonly string[])[];
}

/** Names written `name?:` on a function parameter. Reading one off the row is `T | undefined`. */
function optionalNames(functions: readonly AdapterFunction[]): Set<string> {
  const names = new Set<string>();
  for (const fn of functions) {
    for (const param of fn.params) {
      if (param.name === 'where' || param.name === 'patch' || param.name === 'orderBy') continue;
      for (const match of param.type.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\?:/gu)) names.add(match[1] ?? '');
    }
  }
  return names;
}

/** A required column is read off the row. An optional one uses the sample, so the argument is not `T | undefined`. */
function readSample(field: string, value: unknown, optional: ReadonlySet<string>): string {
  const leaf = field.split('.').pop() ?? field;
  if (!optional.has(leaf) && !field.includes('.')) return `seeded[0]!.${field}`;
  return `seeded[0]!.${field} ?? ${JSON.stringify(value)}`;
}

function sample(field: PortField, seed: number, alternate: boolean, values: ColumnValues): unknown {
  const { shape } = values;
  const min = field.min ?? 0;
  const column = values.columns.get(field.name);
  if (column !== undefined) {
    const own = columnSample(field, column, seed);
    if (own !== undefined) return own;
  }
  const typed = sampleType(field.name, field.type, seed, alternate, min, field);
  const at = shape ? typeAt(shape, field.name) : null;
  return at ? alignToShape(typed, at, seed, alternate, min) : typed;
}

/**
 * The column refuses a value the TypeScript type allows (`number` on INTEGER, a text on TIMESTAMPTZ), so the sample of a
 * column comes from its `postgresType`. `undefined`: the field type decides. A column type with no rule is not guessed.
 * A timestamp carries milliseconds: the platform reads it back through `toISOString()`.
 */
function columnSample(field: PortField, column: ColumnInfo, seed: number): unknown {
  // Each column is shifted by its position, so two dates or two amounts of one row differ.
  const { sql, position } = column;
  switch (sql) {
    case 'TEXT':
    case 'BOOLEAN':
    case 'JSONB':
      return undefined;
    case 'SMALLINT':
    case 'INTEGER':
    case 'BIGINT':
      return Math.max(field.min ?? 0, seed);
    case 'NUMERIC':
      // An amount is an exact decimal text in the entity; a `number` field keeps its own sample.
      return /^(number|integer)\b/u.test(field.type) ? undefined : `${Math.max(field.min ?? 0, seed) + position * 1000}.50`;
    case 'TIMESTAMP':
    case 'TIMESTAMPTZ':
      return new Date(Date.UTC(2026, 11, 14) + position * 3_600_000 + seed * 1000).toISOString();
    case 'DATE':
      return new Date(Date.UTC(2026, 11, 14 + position * 200 + seed)).toISOString().slice(0, 10);
    default:
      throw new UnmeasuredField(field.name, sql);
  }
}

function sampleType(name: string, typeName: string, seed: number, alternate: boolean, min: number, limits: TextLimits = {}): unknown {
  const members = splitUnion(typeName).filter(member => member !== 'null' && member !== 'undefined');
  if (members.length === 0) throw new UnmeasuredField(name, typeName);
  if (members.length > 1) {
    if (members.every(member => /^"(?:[^"\\]|\\.)*"$/u.test(member))) {
      const chosen = alternate && members.length > 1 ? members[1] ?? members[0] ?? '""' : members[0] ?? '""';
      return literalText(chosen);
    }
    const scalar = members.find(member => /^(string|text|uuid|record|date|datetime|timestamp|integer|number|money|boolean)\b/u.test(member));
    if (!scalar) throw new UnmeasuredField(name, typeName);
    return sampleType(name, scalar, seed, alternate, min, limits);
  }
  const type = members[0] ?? typeName;
  if (type.endsWith('[]')) return [sampleType(name, type.slice(0, -2).trim(), seed, alternate, min)];
  if (type.startsWith('{')) return fillObject(name, type, seed, alternate, min);
  if (type === 'Record<string, unknown>') return {};
  switch (type) {
    case 'string':
    case 'text':
      return limitedText(name, typeName, seed, limits);
    case 'uuid':
    case 'record':
      return uuidSample(name, seed);
    case 'date':
      return `2026-12-${String(14 + (seed % 14)).padStart(2, '0')}`;
    case 'datetime':
    case 'timestamp':
      return `2026-12-14T00:00:${String(seed % 60).padStart(2, '0')}Z`;
    case 'integer':
      return Math.max(min, seed);
    case 'number':
      return Math.max(min, seed) + 0.5;
    case 'money':
      return Math.max(min, 12.5).toFixed(2);
    case 'boolean':
      return true;
    default:
      if (type.startsWith('string')) return limitedText(name, typeName, seed, limits);
      if (type.startsWith('boolean')) return true;
      if (type.startsWith('integer')) return Math.max(min, seed);
      if (type.startsWith('number')) return Math.max(min, seed) + 0.5;
      throw new UnmeasuredField(name, typeName);
  }
}

function fillObject(name: string, type: string, seed: number, alternate: boolean, min: number): Record<string, unknown> {
  const value: Record<string, unknown> = {};
  for (const prop of objectProps(type)) {
    if (prop.optional) continue;
    value[prop.name] = sampleType(`${name}.${prop.name}`, prop.type, seed, alternate, min);
  }
  return value;
}

function limitedText(name: string, typeName: string, seed: number, limits: TextLimits): string {
  const text = textSample(name, seed, limits);
  if (text === undefined) throw new UnmeasuredField(name, `${typeName} ${limits.pattern ?? ''}`.trim());
  return text;
}

function objectProps(type: string): Array<{ name: string; optional: boolean; type: string }> {
  const open = type.indexOf('{');
  if (open < 0) return [];
  let depth = 0;
  let end = -1;
  for (let index = open; index < type.length; index += 1) {
    const char = type[index];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  if (end < 0) return [];
  const body = type.slice(open + 1, end);
  const chunks: string[] = [];
  let current = '';
  depth = 0;
  for (const char of body) {
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    if (char === ';' && depth === 0) {
      chunks.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) chunks.push(current);
  const props: Array<{ name: string; optional: boolean; type: string }> = [];
  for (const chunk of chunks) {
    const text = chunk.replace(/\/\*\*[\s\S]*?\*\//gu, '').trim();
    const match = /^([A-Za-z_][A-Za-z0-9_]*)(\??)\s*:\s*([\s\S]+)$/u.exec(text);
    if (!match) continue;
    props.push({ name: match[1] ?? 'field', optional: match[2] === '?', type: (match[3] ?? '').trim() });
  }
  return props;
}

function richestObject(functions: readonly AdapterFunction[]): string {
  let best = '';
  for (const fn of functions) {
    for (const param of fn.params) {
      if (param.name === 'where' || param.name === 'patch' || param.name === 'orderBy') continue;
      if (param.type.includes('{') && param.type.length > best.length) best = param.type;
    }
  }
  return best;
}

function typeAt(type: string, pathName: string): string | null {
  let current = type;
  for (const part of pathName.split('.')) {
    const found = objectProps(current).find(prop => prop.name === part);
    if (!found) return null;
    current = found.type;
  }
  return current;
}

function isBag(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** The field type wins. A string sample is replaced when the parameter type is a literal, a number or a boolean. */
function alignToShape(value: unknown, shape: string, seed: number, alternate: boolean, min: number): unknown {
  if (Array.isArray(value)) {
    const element = shape.trim().endsWith('[]') ? shape.trim().slice(0, -2).trim() : shape;
    return value.map(item => alignToShape(item, element, seed, alternate, min));
  }
  if (isBag(value) && shape.includes('{')) {
    const copy: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      const prop = objectProps(shape).find(item => item.name === key);
      copy[key] = prop ? alignToShape(value[key], prop.type, seed, alternate, min) : value[key];
    }
    return copy;
  }
  if (typeof value !== 'string') return value;
  const members = splitUnion(shape).filter(member => member !== 'null' && member !== 'undefined');
  if (members.length > 0 && members.every(member => /^"(?:[^"\\]|\\.)*"$/u.test(member))) {
    const texts = members.map(literalText);
    if (texts.includes(value)) return value;
    return alternate && texts.length > 1 ? texts[1] ?? texts[0] : texts[0];
  }
  if (/^(number|integer)\b/u.test(shape)) return sampleType('value', shape.startsWith('integer') ? 'integer' : 'number', seed, alternate, min);
  if (/^boolean\b/u.test(shape)) return true;
  return value;
}

/** The create parameter sometimes names one object where the field type is a list of that object. */
function unwrapToParam(value: unknown, shape: string): unknown {
  if (Array.isArray(value) && shape.trim().length > 0 && !shape.trim().endsWith('[]')) return value[0];
  if (isBag(value) && shape.includes('{')) {
    const copy: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      const prop = objectProps(shape).find(item => item.name === key);
      copy[key] = prop ? unwrapToParam(value[key], prop.type) : value[key];
    }
    return copy;
  }
  return value;
}

function literalText(token: string): string {
  const match = /^"((?:[^"\\]|\\.)*)"$/u.exec(token);
  return (match?.[1] ?? '').replace(/\\"/gu, '"').replace(/\\\\/gu, '\\');
}

function splitUnion(type: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  for (const char of type) {
    if (char === '{' || char === '(' || char === '<') depth += 1;
    else if (char === '}' || char === ')' || char === '>') depth -= 1;
    if (char === '|' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}
