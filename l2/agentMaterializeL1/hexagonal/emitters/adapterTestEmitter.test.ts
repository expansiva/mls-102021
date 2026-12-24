/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/adapterTestEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildFase2, type L1AdapterDef, type L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { PortField } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { buildPort } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { joinAdapter, methodHead, type AdapterFunction } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { emitAdapterTest, materializeAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.js';
import { fieldsFromDomainText } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import { emitPort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { emitTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';

const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));
const PROJECT = 102047;
const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/s4lTdmBodies.json', import.meta.url), 'utf8')) as {
  moduleName: string;
  entities: Record<string, unknown>[];
};
const MODULE = FIXTURE.moduleName;
const ENTITIES = new Map(FIXTURE.entities.map(entity => [String(entity.entityId), entity]));
const TABLES = [...ENTITIES.keys()];

function builtOf(name: string) {
  const all = [...ENTITIES.values()];
  const entity = ENTITIES.get(name);
  if (!entity) throw new Error(`missing ${name}`);
  const built = buildFase2(MODULE, entity, null, {
    project: PROJECT,
    sourceFile: `l4/${MODULE}/ontology/${name}.defs.ts`,
    entities: all,
  }, PROJECT);
  const port = buildPort(MODULE, entity, null, {
    project: PROJECT,
    sourceFile: `l4/${MODULE}/ontology/${name}`,
    entities: all,
  });
  return { built, port };
}

function handBody(fn: AdapterFunction, record: string): string {
  const head = methodHead(fn, record);
  if (fn.capability === 'read.byId') return `${head} {\n  return this.repo.findOne({ where: { id } });\n}`;
  if (fn.capability === 'count') return `${head} {\n  return this.repo.count({ where });\n}`;
  if (fn.capability === 'locate.byColumn') {
    return `${head} {\n  const items = await this.repo.findMany({ where, orderBy, limit, offset });\n  return { items, pageSize: limit ?? 20 };\n}`;
  }
  if (fn.capability === 'listByForeignKey') {
    return `${head} {\n  return this.repo.findMany({ where: { [field]: value } as Partial<${record}> });\n}`;
  }
  if (fn.capability === 'create') return `${head} {\n  const stored = { ...record, id: '00000000-0000-4000-8000-000000000040', version: 1 } as ${record};\n  await this.repo.insert({ record: stored });\n  return stored;\n}`;
  if (fn.capability === 'update') {
    return `${head} {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError('NOT_FOUND', 'missing', 404);\n  await this.repo.update({ where: { id, version: expectedVersion }, patch: this.tablePatch(existing, patch) });\n  return { ...existing, ...patch, id } as ${record};\n}`;
  }
  if (fn.capability === 'delete') {
    return `${head} {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError('NOT_FOUND', 'missing', 404);\n  await this.repo.delete({ where: { id } });\n}`;
  }
  if (fn.missingFromL4?.length || fn.missingFromCatalog?.length) {
    return `${head} {\n  throw new AppError('L4_NO_SEARCH_FIELDS', 'the L4 names no search fields', 400);\n}`;
  }
  return `${head} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`;
}

function typecheck(dir: string): string {
  const config = {
    compilerOptions: {
      strict: true,
      noEmit: true,
      target: 'ES2022',
      module: 'esnext',
      moduleResolution: 'bundler',
      skipLibCheck: true,
      esModuleInterop: true,
      baseUrl: MLS,
      paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'], [`/_${PROJECT}_/*`]: [`${dir}/*`] },
      typeRoots: [path.join(MLS, 'node_modules/@types')],
      types: ['node'],
    },
    include: ['**/*.ts'],
  };
  writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(config));
  const tsc = path.join(MLS, 'node_modules/typescript/bin/tsc');
  try {
    execFileSync(process.execPath, [tsc, '-p', path.join(dir, 'tsconfig.json'), '--pretty', 'false'], { stdio: 'pipe' });
    return '';
  } catch (error) {
    const failed = error as { stdout?: Buffer; stderr?: Buffer };
    return `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
  }
}

test('ledger tdm adapter tests compile, skip without the database, and a second write does nothing', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'l1-adapter-test-'));
  const files = new Map<string, string>();
  try {
    const titles = new Map<string, string[]>();
    for (const name of TABLES) {
      const { built, port } = builtOf(name);
      assert.ok(built.table);
      assert.equal(built.adapter.data.family, 'tdm');
      const source = emitAdapterTest({
        adapter: built.adapter,
        table: built.table,
        fields: port.data.record.fields,
        project: PROJECT,
      });
      const adapterPath = `l1/${MODULE}/layer_1_external/adapters/${name}Adapter.ts`;
      files.set(adapterPath, 'adapter');
      assert.equal(materializeAdapterTest(files, adapterPath, source), true);
      assert.equal(materializeAdapterTest(files, adapterPath, 'again'), false);
      assert.equal(source.includes('read_mdmRecord'), false, name);
      assert.match(source, /collab_app_test/);
      assert.match(source, /l1f2_/);
      assert.match(source, /DROP SCHEMA/);
      assert.match(source, /CASCADE/);
      assert.match(source, /l1f2_%/);
      assert.match(source, /RUN_INTEGRATION_TESTS/);
      assert.equal(source.includes("from '."), false, name);
      assert.equal(/catch\s*\{\s*\/\*/u.test(source), false, name);
      assert.match(source, /DROP SCHEMA ' \+ schema \+ ' failed:/u);
      assert.match(source, /dropFailure\) throw dropFailure/u);
      assert.ok(source.indexOf("DROP SCHEMA IF EXISTS") < source.indexOf('await pool.end();\n    pool = null;\n    throw new Error('), 'the schema is dropped before the pool closes in open()');
      assert.match(source, /L1F2_TEST_PG_URL/);
      assert.match(source, /search_path fell on public/);
      if (source.includes('changes only the patch')) {
        assert.match(source, /a second write with the same version is 409/u);
        assert.match(source, /statusCode === 409/u);
        assert.match(source, /a missing id is 404/u);
        const blocks = source.split(/\ntest\(/u).slice(1);
        const seededIds = (block: string): string[] => [...block.matchAll(/"id":"(00000000-0000-4000-8000-[0-9a-f]+)"/gu)].map(match => match[1] ?? '');
        const all = blocks.flatMap(seededIds);
        assert.equal(new Set(all).size, all.length, `${name} repeats a seeded id: ${all.join(',')}`);
        const conflict = blocks.find(block => block.includes('same version is 409'));
        assert.ok(conflict, name);
        const conflictIds = seededIds(conflict ?? '');
        assert.equal(conflictIds.length, 1, name);
        const others = blocks.filter(block => block !== conflict).flatMap(seededIds);
        assert.equal(others.includes(conflictIds[0] ?? ''), false, name);
      }
      const names = [...source.matchAll(/^test\((.+),/gmu)].map(match => match[1] ?? '');
      titles.set(name, names);
      const moduleRoot = path.join(root, 'l1', MODULE);
      mkdirSync(path.join(moduleRoot, 'layer_1_external/adapters'), { recursive: true });
      mkdirSync(path.join(moduleRoot, 'layer_2_application/ports'), { recursive: true });
      mkdirSync(path.join(moduleRoot, 'layer_1_external/persistence'), { recursive: true });
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters', `${name}Adapter.test.ts`), source);
      writeFileSync(path.join(moduleRoot, 'layer_2_application/ports', `${name}Port.ts`), emitPort(port, PROJECT));
      writeFileSync(path.join(moduleRoot, 'layer_1_external/persistence', `${name}Table.ts`), emitTable(built.table, PROJECT).source);
      const bodies = new Map(built.adapter.data.functions.map(fn => [fn.function, handBody(fn, `${name}Record`)]));
      const ports = new Map<string, string>([[name, emitPort(port, PROJECT)]]);
      const joined = joinAdapter(built.adapter, bodies, PROJECT, ports);
      assert.ok(!('missing' in joined), name);
      assert.equal(joined.source.includes("from '."), false, name);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters', `${name}Adapter.ts`), joined.source);
    }
    const errors = typecheck(root);
    assert.equal(errors, '', errors);
    assert.equal(titles.get('Ticket')?.some(title => title.includes('L4_NO_SEARCH_FIELDS')), true);
    assert.equal(titles.get('Shelf')?.some(title => title.includes('read_mdmRecord')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the path inside the emitted text is the one of the module, not the one of the generator: the generated test sits in layer_1_external/adapters and its tables in layer_1_external/persistence', () => {
  const { built, port } = builtOf('Shelf');
  assert.ok(built.table);
  const source = emitAdapterTest({ adapter: built.adapter, table: built.table, fields: port.data.record.fields, project: PROJECT });
  assert.match(source, /path\.dirname\(fileURLToPath\(import\.meta\.url\)\), '\.\.', 'persistence'\)/u);
  assert.equal(source.includes("'..', '..', 'persistence'"), false, 'one level up from adapters/ is layer_1_external/, never two');
});

test('a written value comes from the port type: the changed literal is the next one, a list of objects has one item, and an unknown field is skipped', () => {
  const fields: PortField[] = [
    { name: 'id', type: 'string', required: true },
    { name: 'version', type: 'integer', required: true },
    { name: 'kind', type: '"Phone" | "Email" | "WhatsApp"', required: true },
    { name: 'addresses', type: '{ type: "Home" | "Work"; line1: string }[]', required: true },
  ];
  const update = emitAdapterTest({
    adapter: probeAdapter('update', '{ kind: "Phone" | "Email" | "WhatsApp" }', ['kind']),
    table: probeTable(),
    fields,
    project: PROJECT,
  });
  assert.match(update, /"kind":"Email"/u);
  assert.match(update, /"addresses":\[\{"type":"Home","line1":"addresses\.line1-90"\}\]/u);
  const skipped = emitAdapterTest({
    adapter: probeAdapter('create', 'Record', []),
    table: probeTable(),
    fields: [...fields, { name: 'note', type: 'unknown', required: true }],
    project: PROJECT,
  });
  assert.match(skipped, /skip: "not measured: note \(unknown\)"/u);
  assert.equal(skipped.includes('does not know how to fill'), false);
});

test('a version leaf keeps the port type when a note before the export contains an equals sign', () => {
  const entityText = 'export const definition = {"data":{"fields":[{"path":"id"},{"path":"version"}]}} as const;\n';
  const ontologyText = '// decided = keep\nexport const entity = {"record":{"fields":{"id":{"type":"uuid","required":true},"version":{"type":"integer","required":true}}}} as const;\n';
  const fields = fieldsFromDomainText(entityText, ontologyText);
  assert.equal(fields.find(field => field.name === 'version')?.type, 'number');
  const source = emitAdapterTest({
    adapter: probeAdapter('read.byId', 'string', []),
    table: probeTable(),
    fields,
    project: PROJECT,
  });
  assert.match(source, /"version":50\.5/u);
  assert.equal(source.includes('"version":"v'), false);
});

test('the sample of a column comes from its type, every test starts with an empty table, and a filter leaves a row out', () => {
  const fields: PortField[] = [
    { name: 'id', type: 'string', required: true },
    { name: 'total', type: 'number', required: true },
    { name: 'openedAt', type: 'string', required: true },
    { name: 'code', type: 'number', required: true },
    { name: 'kind', type: '"Open" | "Closed"', required: true },
    { name: 'details.weight', type: 'number', required: true },
  ];
  const table = probeTable();
  table.data.columns = [
    { name: 'id', type: 'uuid', required: true },
    { name: 'total', type: 'integer', required: true },
    { name: 'openedAt', type: 'timestamp', required: true },
    { name: 'code', type: 'integer', required: true },
    { name: 'kind', type: 'enum', required: true },
    { name: 'details', type: 'object', required: true },
  ];
  table.data.uniqueKeys = [{ columns: ['code'] }];
  const adapter = probeAdapter('count', 'Record', []);
  adapter.data.functions = [{
    capability: 'count', function: 'count', params: [{ name: 'where', type: '{ code?: number; kind?: "Open" | "Closed" }' }], returns: 'number', catalog: '',
  }, {
    capability: 'locate.byColumn', function: 'locate', params: [{ name: 'where', type: '{ code?: number }' }], returns: '{ items: Row[] }', catalog: '',
  }];
  const source = emitAdapterTest({ adapter, table, fields, project: PROJECT });
  assert.match(source, /"total":80,"openedAt":"2026-12-14T02:01:20\.000Z","code":80/u);
  assert.match(source, /"openedAt":"2026-12-14T02:01:21\.000Z"/u);
  assert.match(source, /"weight":80\.5/u);
  assert.match(source, /test\.beforeEach\(/u);
  assert.match(source, /DELETE FROM ' \+ quoteIdent\(schema\)/u);
  // `code` is unique: the count filters by `kind`, and the third row carries the second member of the list.
  assert.match(source, /count\(\{ kind: seeded\[0\]!\.kind \}\)/u);
  assert.deepEqual([...source.matchAll(/"code":8[012],"kind":"(Open|Closed)"/gu)].map(match => match[1]), ['Open', 'Open', 'Closed']);
  // Only the unique column is left to filter the list: each row has its value, and the middle one is asked for.
  assert.match(source, /locate\(\{ code: seeded\[1\]!\.code \}, \{ field: "id", direction: 'desc' \}, 1, 0\)/u);
});

test('an amount column takes a decimal text', () => {
  const table = probeTable();
  table.data.columns = [{ name: 'id', type: 'uuid', required: true }, { name: 'amount', type: 'money', required: true }];
  const source = emitAdapterTest({
    adapter: probeAdapter('read.byId', 'string', []), table,
    fields: [{ name: 'id', type: 'string', required: true }, { name: 'amount', type: 'string', required: true }],
    project: PROJECT,
  });
  // `money` is NUMERIC: an amount of the entity is a decimal text, one per seed.
  assert.match(source, /"amount":"1050\.50"/u);
});

test('two text fields and two dates of one row differ, and a text fits the maxLength and the pattern of the L4', () => {
  const fields: PortField[] = [
    { name: 'id', type: 'string', required: true },
    { name: 'details.note', type: 'string', required: true },
    { name: 'details.author', type: 'string', required: true },
    { name: 'details.aVeryLongFieldNameNumberOne', type: 'string', required: true, maxLength: 12 },
    { name: 'details.aVeryLongFieldNameNumberTwo', type: 'string', required: true, maxLength: 12 },
    { name: 'details.country', type: 'string', required: true, maxLength: 2, pattern: '^[A-Z]{2}$' },
    { name: 'details.free', type: 'string', required: true },
    { name: 'startedOn', type: 'string', required: true },
    { name: 'endedOn', type: 'string', required: true },
  ];
  const table = probeTable();
  table.data.columns = [
    { name: 'id', type: 'uuid', required: true },
    { name: 'startedOn', type: 'date', required: true },
    { name: 'endedOn', type: 'date', required: true },
    { name: 'details', type: 'object', required: true },
  ];
  const emit = (list: PortField[]) => emitAdapterTest({ adapter: probeAdapter('read.byId', 'string', []), table, fields: list, project: PROJECT });
  const row = JSON.parse(/const input = (\{.*\}) as /u.exec(emit(fields))?.[1] ?? '{}') as { details: Record<string, string>; startedOn: string; endedOn: string };
  assert.notEqual(row.details.note, row.details.author);
  assert.notEqual(row.details.aVeryLongFieldNameNumberOne, row.details.aVeryLongFieldNameNumberTwo);
  assert.equal(row.details.aVeryLongFieldNameNumberOne?.length, 12);
  assert.match(row.details.country ?? '', /^[A-Z]{2}$/u);
  assert.match(row.startedOn, /^\d{4}-\d{2}-\d{2}$/u);
  assert.notEqual(row.startedOn, row.endedOn);
  const unknown = emit([...fields, { name: 'details.code', type: 'string', required: true, pattern: '^(a|b)$' }]);
  assert.match(unknown, /skip: "not measured: details\.code/u);
});

function probeTable(): L1TableDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Table',
    artifactId: 'ProbeTable',
    moduleName: 'probe',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Probe',
      source: 'l4/probe/ontology/Probe.defs.ts',
      tableName: 'probe',
      columns: [{ name: 'id', type: 'string', required: true }],
      primaryKey: ['id'],
      foreignKeys: [],
      indexes: [],
      uniqueKeys: [],
    },
  };
}

function probeAdapter(capability: string, patchType: string, writes: string[]): L1AdapterDef {
  const params = capability === 'update'
    ? [
      { name: 'id', type: 'string' },
      { name: 'expectedVersion', type: 'number' },
      { name: 'patch', type: patchType },
    ]
    : [{ name: 'record', type: '{ id: string; kind: "Phone" | "Email"; addresses: { type: "Home" | "Work"; line1: string }[] }' }];
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'ProbeAdapter',
    moduleName: 'probe',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Probe',
      family: 'tdm',
      source: 'l4/probe/ontology/Probe.defs.ts',
      binding: { kind: 'table', artifactId: 'ProbeTable' },
      functions: [{
        capability,
        function: capability,
        params,
        returns: 'Probe',
        writes,
        catalog: '',
      }],
    },
  };
}
