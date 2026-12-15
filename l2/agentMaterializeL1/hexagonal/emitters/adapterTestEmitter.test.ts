/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/adapterTestEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildFase2 } from '/_102021_/l2/agentDefsL1/steps/fase2/buildFase2.js';
import { buildPort } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';
import { joinAdapter, methodHead, type AdapterFunction } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { emitAdapterTest, materializeAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.js';
import { emitPort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { emitTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';

const INPUT = fileURLToPath(new URL('../../../agentDefsL1/fixtures/manutencaoFrota/input/l4/manutencaoFrota/', import.meta.url));
const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const TABLES = ['Abastecimento', 'OrdemManutencao', 'PlanoManutencao'] as const;

function parseDefs(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function entities(): Record<string, unknown>[] {
  return readdirSync(path.join(INPUT, 'ontology'))
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .map(name => parseDefs(readFileSync(path.join(INPUT, 'ontology', name), 'utf8')));
}

function builtOf(name: string) {
  const integration = parseDefs(readFileSync(path.join(INPUT, 'integration.defs.ts'), 'utf8'));
  const all = entities();
  const entity = parseDefs(readFileSync(path.join(INPUT, 'ontology', `${name}.defs.ts`), 'utf8'));
  const built = buildFase2(MODULE, entity, integration, {
    project: PROJECT,
    sourceFile: `l4/${MODULE}/ontology/${name}.defs.ts`,
    entities: all,
  }, PROJECT);
  const port = buildPort(MODULE, entity, integration, {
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
    return `${head} {\n  const existing = await this.repo.findOne({ where });\n  if (!existing) throw new AppError('NOT_FOUND', 'missing', 404);\n  await this.repo.update({ where, patch: this.tablePatch(existing, patch) });\n  return { ...patch, id: where.id ?? '' } as ${record};\n}`;
  }
  if (fn.capability === 'delete') return `${head} {\n  await this.repo.delete({ where });\n}`;
  if (fn.capability === 'read.mdmRecord') {
    return `${head} {\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: [veiculoId] });\n  const found = rows[0] ?? null;\n  if (!found || !(found.index.tags ?? []).includes('${MODULE}.Veiculo')) return null;\n  return this.fromMdmVeiculo(found);\n}`;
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
      paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'] },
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

test('fleet tdm adapter tests compile, skip without the database, and a second write does nothing', () => {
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
      // d1_473 s5a (planner): no silent catch around the schema drop, and a failed open() drops the schema before the pool closes.
      assert.equal(/catch\s*\{\s*\/\*/u.test(source), false, name);
      assert.match(source, /DROP SCHEMA ' \+ schema \+ ' failed:/u);
      assert.match(source, /dropFailure\) throw dropFailure/u);
      assert.ok(source.indexOf("DROP SCHEMA IF EXISTS") < source.indexOf('await pool.end();\n    pool = null;\n    throw new Error('), 'the schema is dropped before the pool closes in open()');
      assert.match(source, /L1F2_TEST_PG_URL/);
      assert.match(source, /search_path fell on public/);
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
      const veiculo = builtOf('Veiculo').port;
      if (built.adapter.data.functions.some(fn => fn.capability === 'read.mdmRecord')) {
        ports.set('Veiculo', emitPort(veiculo, PROJECT));
        writeFileSync(path.join(moduleRoot, 'layer_2_application/ports', 'VeiculoPort.ts'), emitPort(veiculo, PROJECT));
      }
      const joined = joinAdapter(built.adapter, bodies, PROJECT, ports);
      assert.ok(!('missing' in joined), name);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters', `${name}Adapter.ts`), joined.source);
    }
    const errors = typecheck(root);
    assert.equal(errors, '', errors);
    assert.equal(titles.get('OrdemManutencao')?.some(title => title.includes('L4_NO_SEARCH_FIELDS')), true);
    assert.equal(titles.get('Abastecimento')?.some(title => title.includes('read_mdmRecord')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});


test('the path inside the emitted text is the one of the module, not the one of the generator: the generated test sits in layer_1_external/adapters and its tables in layer_1_external/persistence', () => {
  const { built, port } = builtOf('PlanoManutencao');
  assert.ok(built.table);
  const source = emitAdapterTest({ adapter: built.adapter, table: built.table, fields: port.data.record.fields, project: PROJECT });
  assert.match(source, /path\.dirname\(fileURLToPath\(import\.meta\.url\)\), '\.\.', 'persistence'\)/u);
  assert.equal(source.includes("'..', '..', 'persistence'"), false, 'one level up from adapters/ is layer_1_external/, never two');
});
