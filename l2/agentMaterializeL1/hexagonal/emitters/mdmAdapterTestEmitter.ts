/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmAdapterTestEmitter.ts" enhancement="_blank"/>

/**
 * d1_473 s5b. One integration test per mdm adapter function, plus one file per tdm
 * `read.mdmRecord`. No model. Proof is a SQL row in schema `l1f2_`. A capability this
 * emitter cannot prove is `test.skip` and is listed in `pending`.
 */

import type { AdapterFunction, L1AdapterDef, MdmFieldMapEntry } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { ASSIGN_ROLE_FUNCTION, LIST_CONTACTS_FUNCTION, type PortField } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { textSample } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/sampleText.js';
import { declaresAtTop } from '/_102021_/l2/helpers/l1Defs/derivedFill.js';
import { adapterRelFolder } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';

export interface MdmAdapterTestEmitInput {
  adapter: L1AdapterDef;
  fields: readonly PortField[];
  project: number;
  /** Folder of the adapter `.defs.ts`. The test is written there. */
  folder?: string;
}

export interface MdmAdapterTestEmit {
  source: string;
  pending: string[];
  testCount: number;
}

export function shouldWriteAdapterTest(presence: { adapterTsExists: boolean; testTsExists: boolean }): boolean {
  return presence.adapterTsExists && !presence.testTsExists;
}

export function materializeMdmAdapterTest(files: Map<string, string>, adapterTsPath: string, source: string): boolean {
  if (!adapterTsPath.endsWith('.ts') || adapterTsPath.endsWith('.test.ts') || adapterTsPath.endsWith('.defs.ts')) return false;
  const testPath = adapterTsPath.replace(/\.ts$/u, '.test.ts');
  if (!shouldWriteAdapterTest({ adapterTsExists: files.has(adapterTsPath), testTsExists: files.has(testPath) })) return false;
  files.set(testPath, source);
  return true;
}

export function materializeMdmRecordAdapterTest(files: Map<string, string>, adapterTsPath: string, source: string): boolean {
  if (!adapterTsPath.endsWith('.ts') || adapterTsPath.endsWith('.test.ts') || adapterTsPath.endsWith('.defs.ts')) return false;
  const testPath = adapterTsPath.replace(/Adapter\.ts$/u, 'AdapterMdmRecord.test.ts');
  if (!shouldWriteAdapterTest({ adapterTsExists: files.has(adapterTsPath), testTsExists: files.has(testPath) })) return false;
  files.set(testPath, source);
  return true;
}

export function emitMdmAdapterTest(input: MdmAdapterTestEmitInput): MdmAdapterTestEmit {
  const entity = input.adapter.data.entityId;
  const moduleName = input.adapter.moduleName;
  const roleTag = input.adapter.data.roleTag ?? `${moduleName}.${entity}`;
  const subtype = input.adapter.data.subtype ?? 'Person';
  const pending: string[] = [];
  const functions = input.adapter.data.functions.filter(fn => fn.capability !== 'read.mdmRecord');
  const tests = functions.map(fn => renderMdmTest(fn, {
    entity, moduleName, roleTag, subtype, fields: input.fields, fieldMap: input.adapter.data.fieldMap ?? [], pending, functions,
  }));
  const body = tests.filter(Boolean).join('\n\n');
  const source = fileHeader({
    project: input.project,
    moduleName,
    entity,
    shortName: `${entity}Adapter.test.ts`,
    construct: `new ${entity}Adapter(ctx)`,
    extraImports: [`import { ${entity}Adapter } from './${entity}Adapter.js';`],
    roleDetails: roleDetailsFor(input.adapter.data.fieldMap ?? []),
    roleBlock: roleBlockFor(input.adapter.data.fieldMap ?? [], input.fields, moduleName),
    folder: input.folder,
  }) + '\n' + helpersFor(roleBlockFor(input.adapter.data.fieldMap ?? [], input.fields, moduleName)) + '\n\n' + body + '\n';
  return { source, pending, testCount: countTests(source) };
}

export function emitMdmRecordAdapterTest(input: MdmAdapterTestEmitInput): MdmAdapterTestEmit {
  const entity = input.adapter.data.entityId;
  const moduleName = input.adapter.moduleName;
  const fn = input.adapter.data.functions.find(item => item.capability === 'read.mdmRecord');
  const pending: string[] = [];
  const target = input.adapter.data.mdmTargets?.[0];
  const body = fn && target
    ? renderMdmRecordTest(fn, {
      entity,
      roleTag: target.roleTag,
      subtype: target.subtype,
      pending,
    })
    : `test(${JSON.stringify(`${entity}.read_mdmRecord`)}, { skip: ${JSON.stringify('not measured: read.mdmRecord has no mdmTargets')} }, () => undefined);`;
  if (!fn || !target) pending.push(`${entity}.read_mdmRecord: no mdmTargets`);
  const source = fileHeader({
    project: input.project,
    moduleName,
    entity,
    shortName: `${entity}AdapterMdmRecord.test.ts`,
    construct: `new ${entity}Adapter(null as never, ctx)`,
    extraImports: [`import { ${entity}Adapter } from './${entity}Adapter.js';`],
    roleDetails: roleDetailsFor(target?.fieldMap ?? []),
    roleBlock: roleBlockFor(target?.fieldMap ?? [], input.fields, moduleName),
    folder: input.folder,
  }) + '\n' + helpersFor(roleBlockFor(target?.fieldMap ?? [], input.fields, moduleName)) + '\n\n' + body + '\n';
  return { source, pending, testCount: countTests(source) };
}

interface FileHeaderInput {
  project: number;
  moduleName: string;
  entity: string;
  shortName: string;
  construct: string;
  extraImports: string[];
  /** Flat runtime keys the entity needs to be readable by the adapter translator (required fieldMap entries). */
  roleDetails: string;
  /** The module block the role is seeded with; empty when the L4 requires no field of it. */
  roleBlock: string;
  folder?: string;
}

function fileHeader(input: FileHeaderInput): string {
  return [
    `/// <mls fileReference="_${input.project}_/l1/${input.moduleName}/${adapterRelFolder(input.moduleName, input.folder)}/${input.shortName}" enhancement="_blank"/>`,
    `import assert from 'node:assert/strict';`,
    `import { randomBytes } from 'node:crypto';`,
    `import test from 'node:test';`,
    `import { Pool } from 'pg';`,
    `import type { AppEnv } from '/_102034_/l1/server/layer_1_external/config/env.js';`,
    `import { buildCreateIndexSql, buildCreateTableSql } from '/_102034_/l1/server/layer_1_external/persistence/schemaBootstrap.js';`,
    `import type { ResolvedTableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';`,
    `import { tableDefinitions } from '/_102034_/l1/mdm/persistence.js';`,
    `import { getMdmTableNames } from '/_102034_/l1/mdm/tableNames.js';`,
    `import { createPostgresDataRuntime } from '/_102034_/l1/mdm/layer_1_external/data/postgres/MdmDataRuntimePostgres.js';`,
    `import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';`,
    `import { createRequestContext } from '/_102034_/l1/server/layer_2_controllers/execBff.js';`,
    ...input.extraImports,
    '',
    `const MODULE_ID = ${JSON.stringify(input.moduleName)};`,
    `const PROJECT_ID = ${JSON.stringify(String(input.project))};`,
    `const optedIn = process.env.RUN_INTEGRATION_TESTS === 'true' && (process.env.L1F2_TEST_PG_URL ?? '') !== '';`,
    `const skipReason = 'needs RUN_INTEGRATION_TESTS=true and L1F2_TEST_PG_URL';`,
    `const NOW = '2026-12-15T12:00:00.000Z';`,
    `const TABLES = getMdmTableNames('development');`,
    `const ACTOR = 'l1f2@example.com';`,
    `const ROLE_DETAILS: Record<string, string | number | boolean> = ${input.roleDetails};`,
    ...(input.roleBlock ? [`const ROLE_BLOCK: Record<string, string | number | boolean> = ${input.roleBlock};`] : []),
    '',
    `let pool: Pool | null = null;`,
    `let schema = '';`,
    `let ctx: ReturnType<typeof createRequestContext>;`,
    `let adapter: InstanceType<typeof ${input.entity}Adapter>;`,
    '',
    `const CONSTRUCT = () => ${input.construct};`,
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
    projectId: PROJECT_ID,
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

function resolvedFor(): ResolvedTableDefinition[] {
  return tableDefinitions.map(definition => ({
    ...definition,
    tableName: definition.tableNameByEnv?.development ?? definition.tableName,
    projectId: PROJECT_ID,
    repositoryName: definition.repositoryName ?? definition.tableName,
    logicalTableName: definition.tableName,
    dynamoResolvedTableName: null,
  }));
}

async function dropOldSchemas(client: Pool): Promise<void> {
  const found = await client.query<{ nspname: string }>("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'l1f2_%'");
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const row of found.rows) {
    const born = schemaAge(row.nspname);
    if (born !== null && born < cutoff) await client.query('DROP SCHEMA ' + quoteIdent(row.nspname) + ' CASCADE');
  }
}

async function open(): Promise<void> {
  const url = new URL(localTestUrl());
  schema = 'l1f2_' + MODULE_ID.toLowerCase() + '_' + stamp() + '_' + randomBytes(3).toString('hex');
  url.searchParams.set('options', '-c search_path=' + schema);
  pool = new Pool({ connectionString: url.toString(), max: 4 });
  const client = await pool.connect();
  try {
    await dropOldSchemas(pool);
    await client.query('CREATE SCHEMA ' + quoteIdent(schema));
    await client.query('SET search_path TO ' + quoteIdent(schema));
    const shown = await client.query<{ search_path: string }>('SHOW search_path');
    const current = (shown.rows[0]?.search_path ?? '').split(',')[0]?.trim().replace(/"/gu, '') ?? '';
    if (current === 'public' || current !== schema) throw new Error('search_path fell on public');
    const resolved = resolvedFor();
    if (resolved.length !== 16) throw new Error('expected 16 mdm tables, got ' + String(resolved.length));
    for (const definition of resolved) {
      await client.query(buildCreateTableSql(definition));
      for (const sql of buildCreateIndexSql(definition)) await client.query(sql);
    }
    ctx = createRequestContext(createPostgresDataRuntime(appEnv(), pool), {
      moduleId: MODULE_ID,
      sessionContext: { project: { projectId: PROJECT_ID } },
    });
    ctx.clock = { nowIso: () => NOW };
    ctx.requestMeta = { userId: ACTOR, source: 'message' };
    adapter = CONSTRUCT();
  } catch (error) {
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
});

test.after(async () => {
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
});

async function sqlIndex(mdmId: string): Promise<Record<string, unknown> | undefined> {
  const found = await pool!.query<Record<string, unknown>>('SELECT * FROM ' + quoteIdent(TABLES.documentsEntitiesIndex) + ' WHERE ' + quoteIdent('mdmId') + ' = $1', [mdmId]);
  return found.rows[0];
}

async function sqlDocument(mdmId: string): Promise<Record<string, unknown> | undefined> {
  const found = await pool!.query<Record<string, unknown>>('SELECT * FROM ' + quoteIdent(TABLES.documents) + ' WHERE ' + quoteIdent('mdmId') + ' = $1', [mdmId]);
  return found.rows[0];
}

async function sqlRoleTags(mdmId: string, roleTag: string): Promise<number> {
  const found = await pool!.query('SELECT 1 FROM ' + quoteIdent(TABLES.documentsEntitiesIndex) + ' WHERE ' + quoteIdent('mdmId') + ' = $1 AND $2 = ANY(' + quoteIdent('tags') + ')', [mdmId, roleTag]);
  return found.rows.length;
}

/** The login index is unique on (namespace, tag, module): every seed gets its own e-mail, made from the label and the id, and returns it. */
async function seedLogin(mdmId: string, label: string): Promise<string> {
  const email = label + '-' + mdmId + '@example.com';
  await ctx.data.mdmTag.insert({
    record: {
      id: mdmId + ':' + email,
      entityType: 'MdmEntity',
      entityId: mdmId,
      tag: email,
      namespace: 'login',
      module: 'organization',
      createdBy: 'test',
      createdByType: 'system',
      createdAt: NOW,
    },
  });
  return email;
}

function isPlatformError(error: unknown): boolean {
  return error instanceof AppError && error.code.startsWith('PLATFORM_') && error.statusCode === 501;
}

async function seedBare(subtype: string, name: string): Promise<string> {
  const created = await ctx.mdm.entity.create({ details: { subtype, name, countryCode: 'BR' } });
  return created.mdmId;
}

async function seedWithRole(subtype: string, roleTag: string, name: string, _login: boolean): Promise<string> {
  const created = await ctx.mdm.entity.create({ details: { subtype, name, countryCode: 'BR', ...ROLE_DETAILS } as never });
  await ctx.mdm.entity.attachRole(created.mdmId, roleTag);
  return created.mdmId;
}

function readMapped(details: Record<string, unknown> | undefined, pathName: string): unknown {
  if (!details) return undefined;
  let current: unknown = details;
  for (const part of pathName.split('.')) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}`;

/** A role with no block, or with part of it, is a record the translator refuses: the seed gives the whole required block. */
function helpersFor(roleBlock: string): string {
  return roleBlock ? HELPERS.replace('attachRole(created.mdmId, roleTag);', 'attachRole(created.mdmId, roleTag, ROLE_BLOCK);') : HELPERS;
}

/**
 * The required fields of the module block, as the L4 marks them. Each value is one the edit test does not write
 * (`false`, the last member of the list, another number), so a write that does not happen is still seen.
 */
export function roleBlockFor(fieldMap: readonly MdmFieldMapEntry[], fields: readonly PortField[], moduleName: string): string {
  const parts: string[] = [];
  for (const entry of fieldMap) {
    const [head, leaf, ...deeper] = entry.to.split('.');
    if (head !== moduleName || leaf === undefined || deeper.length > 0 || !entry.required || entry.readOnly || entry.type === 'list' || entry.type === 'object') continue;
    const field = fields.find(item => item.name === `details.${entry.to}` || item.name === entry.to);
    const members = field?.enum ?? literalMembers(field?.type ?? '');
    const value = members.length > 0 ? members[members.length - 1]
      : entry.type === 'boolean' ? false
        : entry.type === 'number' ? 7
          : textSample(entry.to, 3, field);
    if (value !== undefined) parts.push(`${JSON.stringify(leaf)}: ${JSON.stringify(value)}`);
  }
  return parts.length > 0 ? `{ ${parts.join(', ')} }` : '';
}

interface RenderCtx {
  entity: string;
  moduleName: string;
  roleTag: string;
  subtype: string;
  fields: readonly PortField[];
  fieldMap: readonly MdmFieldMapEntry[];
  pending: string[];
  functions: readonly AdapterFunction[];
}

function renderMdmTest(fn: AdapterFunction, ctx: RenderCtx): string {
  const title = `${ctx.entity}.${fn.function}`;
  // By name: `assign_role` has the capability of `edit_moduleNamespace` and another proof.
  if (fn.function === ASSIGN_ROLE_FUNCTION) return assignRoleTest(title, fn, ctx);
  // By name: `list_contacts` has the capability of `link_contact`.
  if (fn.function === LIST_CONTACTS_FUNCTION) return listContactsTest(title, fn, ctx);
  const contacts = contactFunctions(ctx.functions);
  // One test proves the pair: `unlink` has no test of its own when it is there.
  if (contacts && fn === contacts.link) return contactLinkTest(title, contacts, ctx);
  if (contacts && fn === contacts.unlink) return '';
  if (isPlatformOnly(fn)) return platformTest(title, fn);
  if (fn.capability.startsWith('register.')) return registerTest(title, fn, ctx);
  if (fn.capability === 'read.byId') return readByIdTest(title, fn, ctx);
  if (fn.capability === 'locate.byName') return locateByNameTest(title, fn, ctx);
  if (fn.capability === 'locate.byTag') return locateByTagTest(title, fn, ctx);
  if (fn.capability === 'locate.users') return locateUsersTest(title, fn, ctx);
  if (fn.capability === 'edit.platformFields') return editPlatformTest(title, fn, ctx);
  if (fn.capability === 'edit.moduleNamespace') return editNamespaceTest(title, fn, ctx);
  if (fn.capability === 'inactivate') return inactivateTest(title, fn, ctx);
  ctx.pending.push(`${title}: ${fn.capability}`);
  return `test(${JSON.stringify(title)}, { skip: ${JSON.stringify(`not measured: ${fn.capability} is outside the mdm proof`)} }, () => undefined);`;
}

function isPlatformOnly(fn: AdapterFunction): boolean {
  const gaps = [...(fn.missingFromL4 ?? []), ...(fn.missingFromCatalog ?? [])];
  // `locate.byTag` is a proxy of `listByType` in a role adapter (d1_474 s6e): only a gap the def names keeps it platform-only.
  if (fn.capability.startsWith('locate.') && gaps.some(item => /tag|findByTag/iu.test(item))) return true;
  return gaps.length > 0 && !['register.createOrAttach', 'read.byId', 'locate.byName', 'locate.users', 'edit.platformFields', 'edit.moduleNamespace', 'inactivate', 'read.mdmRecord'].includes(fn.capability);
}

function hasRemoveRole(fn: AdapterFunction): boolean {
  return fn.params.some(param => param.name === 'assign' && param.type.includes('boolean'));
}

function platformTest(title: string, fn: AdapterFunction): string {
  const args = fn.params.map(param => dummyArg(param.name, param.type)).join(', ');
  return `test(${JSON.stringify(`${title} reports PLATFORM_ 501`)}, { skip: !optedIn && skipReason }, async () => {
  await assert.rejects(() => adapter.${fn.function}(${args}), (error: unknown) => isPlatformError(error));
});`;
}

function registerTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  const args = registerArgs(fn, ctx, 1);
  return `test(${JSON.stringify(`${title} creates the index row and the role tag`)}, { skip: !optedIn && skipReason }, async () => {
  const created = await adapter.${fn.function}(${args});
  const id = created.id;
  const index = await sqlIndex(id);
  assert.ok(index);
  assert.equal(index.subtype, ${JSON.stringify(ctx.subtype)});
  assert.equal(await sqlRoleTags(id, ${JSON.stringify(ctx.roleTag)}), 1);
  assert.equal(Number((await sqlDocument(id))?.version), 2);
});`;
}

function readByIdTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  const login = hasLoginEmail(ctx.fields);
  return `test(${JSON.stringify(`${title} returns the role row and null otherwise`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'with-role', ${login ? 'true' : 'false'});
  const withoutRole = await seedBare(${JSON.stringify(ctx.subtype)}, 'no-role');
  ${login ? `const email = await seedLogin(withRole, 'driver');` : ''}
  const found = await adapter.${fn.function}(withRole);
  assert.equal(found?.id, withRole);
  ${login ? `assert.equal(readMapped(found as unknown as Record<string, unknown>, ${JSON.stringify(loginPath(ctx.fields))}), email);` : ''}
  assert.equal(await adapter.${fn.function}(withoutRole), null);
  assert.equal(await adapter.${fn.function}('00000000-0000-4000-8000-000000009999'), null);
});`;
}

function locateByNameTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  return `test(${JSON.stringify(`${title} lists the row that carries the role`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'listed-name', false);
  await seedBare(${JSON.stringify(ctx.subtype)}, 'listed-name');
  const found = await adapter.${fn.function}('listed-name');
  assert.equal(found.some((row: { id: string }) => row.id === withRole), true);
  assert.equal(found.length, 1);
});`;
}

/** The row that carries the role is listed by the adapter's own role tag. The call takes no argument. */
function locateByTagTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  return `test(${JSON.stringify(`${title} lists the row that carries the role`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'listed-tag', false);
  const bare = await seedBare(${JSON.stringify(ctx.subtype)}, 'listed-tag-bare');
  const found = await adapter.${fn.function}();
  assert.equal(found.some((row: { id: string }) => row.id === withRole), true);
  assert.equal(found.some((row: { id: string }) => row.id === bare), false);
});`;
}

function locateUsersTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  const login = hasLoginEmail(ctx.fields);
  // d1_561 s2: read the e-mail where this function's return declares it.
  const emailPath = declaresAtTop(fn.returns, 'loginEmail') ? 'loginEmail' : loginPath(ctx.fields);
  return `test(${JSON.stringify(`${title} lists the row that carries the role`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'user-one', false);
  await seedBare(${JSON.stringify(ctx.subtype)}, 'user-two');
  // The platform lists as users only who has a login.
  ${login ? 'const email = ' : ''}await seedLogin(withRole, 'driver');
  const page = await adapter.${fn.function}(${statusAllArgs(fn)});
  const ids = page.items.map((row: { id: string }) => row.id);
  assert.equal(ids.includes(withRole), true);
  ${login ? `const hit = page.items.find((row: { id: string }) => row.id === withRole);
  assert.equal(readMapped(hit as unknown as Record<string, unknown>, ${JSON.stringify(emailPath)}), email);` : ''}
});`;
}

function editPlatformTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  const write = (fn.writes ?? []).find(path => !path.startsWith('roleTag:')) ?? 'identification.name';
  const mapped = ctx.fieldMap.find(entry => entry.from === write)?.to ?? write.split('.').pop() ?? 'name';
  const written = writtenValue(write, fn, ctx);
  if (written === undefined) {
    ctx.pending.push(`${title}: no value fits the limits of ${write}`);
    return `test(${JSON.stringify(title)}, { skip: ${JSON.stringify(`not measured: no value fits the limits of ${write}`)} }, () => undefined);`;
  }
  const patch = patchFromWrite(write, written);
  return `test(${JSON.stringify(`${title} writes the document and refuses a row without the role`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'edit-me', false);
  const before = Number((await sqlDocument(withRole))?.version ?? 0);
  await adapter.${fn.function}(withRole, ${JSON.stringify(patch)});
  const document = await sqlDocument(withRole);
  assert.equal(Number(document?.version), before + 1);
  const details = document?.details as Record<string, unknown>;
  assert.deepEqual(readMapped(details, ${JSON.stringify(mapped)}), ${JSON.stringify(written)});
  const withoutRole = await seedBare(${JSON.stringify(ctx.subtype)}, 'edit-bare');
  await assert.rejects(() => adapter.${fn.function}(withoutRole, ${JSON.stringify(patch)}), (error: unknown) => error instanceof AppError && error.code === 'NOT_FOUND' && error.statusCode === 404);
});`;
}

function editNamespaceTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  if (hasRemoveRole(fn)) {
    return `test(${JSON.stringify(`${title} assigns the role and reports PLATFORM_ on assign=false`)}, { skip: !optedIn && skipReason }, async () => {
  const id = await seedBare(${JSON.stringify(ctx.subtype)}, 'assign-me');
  await adapter.${fn.function}(id, true);
  assert.equal(await sqlRoleTags(id, ${JSON.stringify(ctx.roleTag)}), 1);
  await assert.rejects(() => adapter.${fn.function}(id, false), (error: unknown) => isPlatformError(error));
});`;
  }
  const candidates = (fn.writes ?? []).filter(path => path.includes('.') && !path.startsWith('roleTag:') && !path.startsWith('details['));
  const write = candidates.find(path => !pathCrossesList(path, ctx.fieldMap));
  if (candidates.length > 0 && write === undefined) {
    ctx.pending.push(`${title}: the namespace write is a list of objects`);
    return `test(${JSON.stringify(title)}, { skip: ${JSON.stringify('not measured: the namespace write is a list of objects')} }, () => undefined);`;
  }
  const chosen = write ?? 'details.module.field';
  const mapped = ctx.fieldMap.find(entry => entry.from === chosen.replace(/^details\./u, '') || entry.from === chosen)?.to
    ?? chosen.split('.').slice(-2).join('.');
  const patchType = fn.params.find(param => param.name === 'patch')?.type ?? '';
  const leaf = chosen.split('.').pop() ?? chosen;
  const literal = firstLiteralUnion(fieldKind(patchType, leaf) ?? '');
  const portType = ctx.fields.find(field => field.name === chosen || field.name.endsWith(`.${leaf}`))?.type ?? '';
  const value = literal
    ?? (portType === 'boolean' || portType.startsWith('boolean') ? true
      : portType === 'number' || portType === 'integer' || portType.startsWith('number') ? 2020
        : portType.includes('{') || portType.endsWith('[]') ? fillObject(portType, leaf, ctx, 1)
          : '00000000-0000-4000-8000-000000000077');
  const inner = patchFromWrite(chosen.startsWith('details.') ? chosen.slice('details.'.length) : chosen, value);
  const patch = { details: inner };
  const emptyPatch = emptyNamespacePatch(ctx.moduleName, fn);
  return `test(${JSON.stringify(`${title} writes the namespace, bumps an empty patch, and refuses a row without the role`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'ns-me', false);
  const before = Number((await sqlDocument(withRole))?.version ?? 0);
  await adapter.${fn.function}(withRole, ${JSON.stringify(patch)});
  const afterValue = await sqlDocument(withRole);
  assert.equal(Number(afterValue?.version), before + 1);
  assert.deepEqual(readMapped(afterValue?.details as Record<string, unknown>, ${JSON.stringify(mapped)}), ${JSON.stringify(value)});
  await adapter.${fn.function}(withRole, ${emptyPatch});
  assert.equal(Number((await sqlDocument(withRole))?.version), before + 2);
  const withoutRole = await seedBare(${JSON.stringify(ctx.subtype)}, 'ns-bare');
  await assert.rejects(() => adapter.${fn.function}(withoutRole, ${JSON.stringify(patch)}), (error: unknown) => error instanceof AppError && error.code === 'NOT_FOUND' && error.statusCode === 404);
});`;
}

/** A person with no role gets it with the module block; the second time is 409. */
function assignRoleTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  const param = fn.params[1];
  const fields = JSON.stringify(fillObject(param?.type ?? '{}', param?.name ?? 'fields', ctx, 1));
  return `test(${JSON.stringify(`${title} gives the role once and writes the namespace`)}, { skip: !optedIn && skipReason }, async () => {
  const created = await ctx.mdm.entity.create({ details: { subtype: ${JSON.stringify(ctx.subtype)}, name: 'assign-me', countryCode: 'BR', ...ROLE_DETAILS } as never });
  await adapter.${fn.function}(created.mdmId, ${fields});
  assert.equal(await sqlRoleTags(created.mdmId, ${JSON.stringify(ctx.roleTag)}), 1);
  assert.deepEqual(readMapped((await sqlDocument(created.mdmId))?.details as Record<string, unknown>, ${JSON.stringify(ctx.moduleName)}), ${fields});
  await assert.rejects(() => adapter.${fn.function}(created.mdmId, ${fields}), (error: unknown) => error instanceof AppError && error.statusCode === 409);
});`;
}

function listContactsTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  return `test(${JSON.stringify(`${title} returns the active contacts of the owner with their type`)}, { skip: !optedIn && skipReason }, async () => {
  const owner = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'with-contact', false);
  const other = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'no-contact', false);
  const value = 'list-' + owner + '@example.com';
  const channel = await ctx.mdm.entity.create({ details: { subtype: 'ContactChannel', name: value, contactType: 'Email', value } });
  const linked = await ctx.mdm.entity.link({ fromId: owner, toId: channel.mdmId, type: 'HasContact' });
  assert.deepEqual(await adapter.${fn.function}([owner, other]), [{ ownerId: owner, mdmId: channel.mdmId, contactType: 'Email', value }]);
  await ctx.mdm.entity.unlink({ relationshipId: linked.relationship.id });
  assert.deepEqual(await adapter.${fn.function}([owner, other]), []);
  assert.deepEqual(await adapter.${fn.function}([]), []);
});`;
}

interface ContactFunctions {
  link: AdapterFunction;
  list: AdapterFunction;
  unlink: AdapterFunction;
}

/** The three contact functions the code writes; the proof needs all of them. */
function contactFunctions(functions: readonly AdapterFunction[]): ContactFunctions | null {
  const list = functions.find(fn => fn.function === LIST_CONTACTS_FUNCTION);
  const link = functions.find(fn => fn.capability === 'link.contact' && fn.function !== LIST_CONTACTS_FUNCTION);
  const unlink = functions.find(fn => fn.capability === 'unlink');
  return link && list && unlink ? { link, list, unlink } : null;
}

/** A phone registered twice is one contact, one relation and one line of the summary; ended, it is none. */
function contactLinkTest(title: string, fns: ContactFunctions, ctx: RenderCtx): string {
  return `test(${JSON.stringify(`${title} and ${fns.unlink.function} register a phone once and end it`)}, { skip: !optedIn && skipReason }, async () => {
  const owner = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'phone-owner', false);
  const value = '+5511999990001';
  const relations = async () => ((await ctx.mdm.collection.relatedOfMany({ mdmIds: [owner], type: 'HasContact' }))[owner] ?? []).length;
  const summary = async () => (((await sqlDocument(owner))?.details as { contacts?: Array<{ title?: string }> } | undefined)?.contacts ?? []).map(item => item.title);
  await adapter.${fns.link.function}(owner, value);
  const listed = await adapter.${fns.list.function}([owner]);
  assert.deepEqual(listed.map(item => [item.ownerId, item.contactType, item.value]), [[owner, 'Phone', value]]);
  await adapter.${fns.link.function}(owner, value);
  assert.deepEqual(await adapter.${fns.list.function}([owner]), listed);
  assert.equal(await relations(), 1);
  assert.deepEqual(await summary(), [value]);
  await adapter.${fns.unlink.function}(owner, listed[0]!.mdmId);
  assert.deepEqual(await adapter.${fns.list.function}([owner]), []);
  assert.equal(await relations(), 0);
  assert.deepEqual(await summary(), []);
});`;
}

function inactivateTest(title: string, fn: AdapterFunction, ctx: RenderCtx): string {
  return `test(${JSON.stringify(`${title} sets status on the index and refuses a row without the role`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(ctx.subtype)}, ${JSON.stringify(ctx.roleTag)}, 'stop-me', false);
  const before = Number((await sqlDocument(withRole))?.version ?? 0);
  await adapter.${fn.function}(withRole);
  const index = await sqlIndex(withRole);
  assert.equal(index?.status, 'Inactive');
  assert.equal(Number((await sqlDocument(withRole))?.version), before + 1);
  const withoutRole = await seedBare(${JSON.stringify(ctx.subtype)}, 'stop-bare');
  await assert.rejects(() => adapter.${fn.function}(withoutRole), (error: unknown) => error instanceof AppError && error.code === 'NOT_FOUND' && error.statusCode === 404);
});`;
}

function renderMdmRecordTest(fn: AdapterFunction, input: { entity: string; roleTag: string; subtype: string; pending: string[] }): string {
  const title = `${input.entity}.${fn.function}`;
  const selector = fn.params[0];
  const literal = selector ? firstLiteralUnion(selector.type) : null;
  const call = fn.params.length <= 1
    ? `adapter.${fn.function}(ID)`
    : `adapter.${fn.function}(${JSON.stringify(literal ?? selector?.name ?? 'field')}, ID)`;
  return `test(${JSON.stringify(`${title} returns the role row and null otherwise`)}, { skip: !optedIn && skipReason }, async () => {
  const withRole = await seedWithRole(${JSON.stringify(input.subtype)}, ${JSON.stringify(input.roleTag)}, 'mdm-row', false);
  const withoutRole = await seedBare(${JSON.stringify(input.subtype)}, 'mdm-bare');
  const found = await ${call.replace('ID', 'withRole')};
  assert.equal(found?.id, withRole);
  assert.equal(await ${call.replace('ID', 'withoutRole')}, null);
  assert.equal(await ${call.replace('ID', "'00000000-0000-4000-8000-000000009999'")}, null);
});`;
}

function emptyNamespacePatch(moduleName: string, fn: AdapterFunction): string {
  const patch = fn.params.find(param => param.name === 'patch');
  if (patch?.type.includes(moduleName)) return `{ details: { ${JSON.stringify(moduleName)}: {} } }`;
  return '{ details: {} }';
}

/** The required `fieldMap` keys the runtime stores flat (`plate`, `year`), with a sample value of the declared type. `name`, `countryCode` and nested module paths are set elsewhere. */
export function roleDetailsFor(fieldMap: readonly MdmFieldMapEntry[]): string {
  const entries = fieldMap
    .filter(entry => entry.required && !entry.readOnly && entry.type !== 'list' && entry.type !== 'object' && !entry.to.includes('.') && entry.to !== 'name' && entry.to !== 'countryCode')
    .map(entry => `${JSON.stringify(entry.to)}: ${entry.type === 'number' ? '2020' : entry.type === 'boolean' ? 'true' : JSON.stringify(`sample-${entry.to}`)}`);
  return `{ ${entries.join(', ')} }`;
}

function countTests(source: string): number {
  return [...source.matchAll(/^test\(/gmu)].length;
}

/** A new person is Inactive, and the directory shows only Active by default: pass `status: 'all'` at the position of the `status` parameter. */
function statusAllArgs(fn: AdapterFunction): string {
  const index = fn.params.findIndex(param => param.name === 'status');
  if (index < 0) return '';
  return [...Array.from({ length: index }, () => 'undefined'), "'all'"].join(', ');
}

/** The dotted path of the derived login field in the record (`details.<namespace>.loginEmail`). */
function loginPath(fields: readonly PortField[]): string {
  const found = fields.find(field => (field.name.split('.').pop() ?? field.name) === 'loginEmail' && field.derived === true);
  return found?.name ?? 'loginEmail';
}

function hasLoginEmail(fields: readonly PortField[]): boolean {
  return fields.some(field => (field.name.split('.').pop() ?? field.name) === 'loginEmail' && field.derived === true);
}

function dummyArg(name: string, type: string): string {
  if (name === 'tag' || type.includes('string')) return JSON.stringify('x');
  if (name === 'namespace') return JSON.stringify('ns');
  if (type.includes('number')) return '1';
  if (type.includes('boolean')) return 'true';
  return '{}';
}

function registerArgs(fn: AdapterFunction, ctx: RenderCtx, seed: number): string {
  return fn.params.map(param => JSON.stringify(fillObject(param.type, param.name, ctx, seed))).join(', ');
}

/** First member of a literal or a union of literals (`"A"`, `"A" | "B"`, `"A" | null`). `null` and `undefined` members are ignored. Anything else is not a literal. */
function firstLiteralUnion(kind: string): string | null {
  const members = kind.trim().replace(/;$/, '').split(/\s*\|\s*/u).map(member => member.trim()).filter(member => member.length > 0);
  const literals = members.filter(member => /^"(?:[^"\\]|\\.)*"$/u.test(member));
  const other = members.some(member => member !== 'null' && member !== 'undefined' && !/^"(?:[^"\\]|\\.)*"$/u.test(member));
  if (other || literals.length === 0) return null;
  const match = literals[0]?.match(/^"((?:[^"\\]|\\.)*)"/u);
  return match?.[1] ?? null;
}

function fieldKind(type: string, field: string): string | null {
  const match = type.match(new RegExp(`\\b${field}(\\?)?:\\s*([^;{}]+)`, 'u'));
  return match?.[2]?.trim() ?? null;
}

/** A `list` entry is on the path when its `from` is the path, or a prefix of it, after `details.` is removed. */
function pathCrossesList(pathName: string, fieldMap: readonly MdmFieldMapEntry[]): boolean {
  const bare = pathName.replace(/^details\./u, '');
  return fieldMap.some(entry => entry.type === 'list' && (bare === entry.from || bare.startsWith(`${entry.from}.`)));
}

function fillObject(type: string, name: string, ctx: RenderCtx, seed: number, alternate = false): unknown {
  const trimmed = type.trim();
  if (trimmed.endsWith('[]')) return [fillObject(trimmed.slice(0, -2).trim(), name, ctx, seed, alternate)];
  const props = objectProps(trimmed);
  if (props.length === 0) {
    const literal = firstLiteralUnion(type);
    if (literal !== null) return literal;
    if (/string/u.test(type)) return name === 'countryCode' ? 'BR' : `${name}${seed}`;
    if (/number/u.test(type)) return seed;
    return {};
  }
  const value: Record<string, unknown> = {};
  for (const prop of props) {
    if (prop.optional) continue;
    const kind = prop.type;
    const literals = literalMembers(kind);
    const scalar = kind.match(/^(string|number|boolean)/u)?.[1];
    if (literals.length > 0) value[prop.name] = alternate && literals.length > 1 ? literals[1] : literals[0];
    else if (kind.includes('{') || kind.endsWith('[]')) value[prop.name] = fillObject(kind, prop.name, ctx, seed, alternate);
    else if (prop.name === 'countryCode') value[prop.name] = 'BR';
    else if (scalar === 'number') value[prop.name] = 2018 + (seed % 8);
    else if (scalar === 'boolean') value[prop.name] = true;
    else if (scalar === 'string') value[prop.name] = `${prop.name}-${seed}`;
  }
  if (name === 'identification' && value.countryCode === undefined && /countryCode/u.test(type)) value.countryCode = 'BR';
  void ctx;
  return value;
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

function patchFromWrite(pathName: string, value: unknown): Record<string, unknown> {
  const parts = pathName.replace(/^details\./u, '').split('.');
  const root: Record<string, unknown> = {};
  let current = root;
  for (const part of parts.slice(0, -1)) {
    const next: Record<string, unknown> = {};
    current[part] = next;
    current = next;
  }
  current[parts[parts.length - 1] ?? pathName] = value;
  return root;
}

function writtenValue(pathName: string, fn: AdapterFunction, ctx: RenderCtx): unknown {
  const patchType = fn.params.find(param => param.name === 'patch')?.type ?? '';
  const richer = typeAt(patchType, pathName.replace(/^details\./u, ''));
  const leafName = pathName.split('.').pop() ?? pathName;
  if (richer && (richer.includes('{') || richer.endsWith('[]'))) return fillObject(richer, leafName, ctx, 1, true);
  const mapped = ctx.fieldMap.find(entry => entry.from === pathName.replace(/^details\./u, ''))?.to ?? leafName;
  // What the seed stores under this key.
  const stored: unknown[] = ['edit-me', 'BR', `sample-${mapped}`];
  return sampleFor(pathName, ctx.fields, ctx, stored);
}

function typeAt(type: string, pathName: string): string | null {
  let current = type;
  for (const part of pathName.split('.')) {
    if (!part) continue;
    const found = objectProps(current).find(prop => prop.name === part);
    if (!found) return null;
    current = found.type;
  }
  return current;
}

/** A new value for one field: inside its L4 limits and not the seeded one. `undefined` when the limits give none. */
function sampleFor(pathName: string, fields: readonly PortField[], ctx: RenderCtx, stored: readonly unknown[]): unknown {
  const leafName = pathName.split('.').pop() ?? pathName;
  const leaf = fields.find(field => field.name === pathName) ?? fields.find(field => field.name.endsWith(`.${leafName}`));
  const text = (limits: PortField | undefined): string | undefined => [1, 2, 3].map(seed => textSample(leafName, seed, limits))
    .find(value => value !== undefined && !stored.includes(value));
  if (!leaf) return text(undefined);
  // The seed stores 2020 in a required number.
  if (leaf.type === 'number' || leaf.type === 'integer') return 2021;
  const literals = literalMembers(leaf.type);
  if (literals.length > 1) return literals[1];
  if (literals.length === 1) return literals[0];
  // The seed stores `true` in a required boolean.
  if (leaf.type === 'boolean' || leaf.type.startsWith('boolean')) return false;
  if (leaf.type.includes('{') || leaf.type.endsWith('[]')) return fillObject(leaf.type, leaf.name.split('.').pop() ?? leaf.name, ctx, 1);
  return text(leaf);
}

function literalMembers(kind: string): string[] {
  const members = kind.trim().replace(/;$/u, '').split(/\s*\|\s*/u).map(member => member.trim()).filter(member => member.length > 0);
  const literals = members.filter(member => /^"(?:[^"\\]|\\.)*"$/u.test(member));
  const other = members.some(member => member !== 'null' && member !== 'undefined' && !/^"(?:[^"\\]|\\.)*"$/u.test(member));
  if (other || literals.length === 0) return [];
  return literals.map(token => token.slice(1, -1));
}


