/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/adapterMaterialize.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildFase2, type AdapterFunction } from '/_102021_/l2/agentDefsL1/steps/fase2/buildFase2.js';
import { buildPort, type L1PortDef } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';
import {
  acceptedFunctionPath,
  checkAdapterMethod,
  extractRuntimeSignatures,
  inputHash,
  isPending,
  allowedCalls,
  joinAdapter,
  methodHead,
  RUNTIME_SIGNATURE_FILES,
  type AcceptedFunction,
} from '/_102021_/l2/agentMaterializeL1/emitters/adapterMaterialize.js';
import { emitPort } from '/_102021_/l2/agentMaterializeL1/emitters/portEmitter.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/emitters/strictCompile.js';
import { emitTable, materializeTableFile } from '/_102021_/l2/agentMaterializeL1/emitters/tableEmitter.js';

const INPUT = fileURLToPath(new URL('../../agentDefsL1/fixtures/manutencaoFrota/input/l4/manutencaoFrota/', import.meta.url));
const MLS = fileURLToPath(new URL('../../../../', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const TABLES = ['Abastecimento', 'OrdemManutencao', 'PlanoManutencao'];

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
  return buildFase2(MODULE, entity, integration, {
    project: PROJECT,
    sourceFile: `l4/${MODULE}/ontology/${name}.defs.ts`,
    entities: all,
  }, PROJECT);
}

function ports(): L1PortDef[] {
  const integration = parseDefs(readFileSync(path.join(INPUT, 'integration.defs.ts'), 'utf8'));
  const all = entities();
  return readdirSync(path.join(INPUT, 'ontology'))
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .sort()
    .map(name => buildPort(MODULE, parseDefs(readFileSync(path.join(INPUT, 'ontology', name), 'utf8')), integration, {
      project: PROJECT,
      sourceFile: `l4/${MODULE}/ontology/${name}`,
      entities: all,
    }));
}

function handBody(fn: AdapterFunction, record: string): string {
  const head = methodHead(fn, record);
  if (fn.capability === 'read.byId') return `${head} {\n  return this.repo.findOne({ where: { id } });\n}`;
  if (fn.capability === 'count') return `${head} {\n  return this.repo.count({ where });\n}`;
  if (fn.capability === 'locate.byColumn') {
    return `${head} {\n  const items = await this.repo.findMany({ where, limit, offset });\n  return { items, pageSize: limit ?? 20 };\n}`;
  }
  if (fn.capability === 'listByForeignKey') {
    return `${head} {\n  return this.repo.findMany({ where: { [field]: value } as Partial<${record}> });\n}`;
  }
  if (fn.capability === 'create') return `${head} {\n  return { ...record, id: '1', version: 1 };\n}`;
  if (fn.capability === 'read.mdmRecord') {
    return `${head} {\n  await this.ctx.mdm.entity.get({ mdmId: veiculoId });\n  return null;\n}`;
  }
  return `${head} {\n  throw new Error('unused');\n}`;
}

const readFn: AdapterFunction = {
  capability: 'read.byId',
  function: 'read_byId',
  params: [{ name: 'id', type: 'string' }],
  returns: 'Row | null',
  catalog: 'read',
};

test('the three fleet tables compile and a second write does nothing', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-table-'));
  const files = new Map<string, string>();
  try {
    for (const name of TABLES) {
      const built = builtOf(name);
      assert.ok(built.table);
      const emitted = emitTable(built.table, PROJECT);
      const defs = `l1/${MODULE}/layer_1_external/persistence/${name}Table.defs.ts`;
      files.set(defs, 'def');
      assert.equal(materializeTableFile(files, defs, emitted.source), true);
      assert.equal(materializeTableFile(files, defs, 'again'), false);
      assert.equal(files.get(defs.replace(/\.defs\.ts$/u, '.ts')), emitted.source);
      writeFileSync(path.join(dir, `${name}Table.ts`), emitted.source);
      if (name === 'Abastecimento') {
        assert.match(emitted.source, /"tableName": "manutencaofrota_abastecimento"/u);
        assert.match(emitted.source, /satisfies TableDefinition/u);
        assert.ok(emitted.report.some(line => line.includes('veiculoId')));
      }
    }
    const diagnostics = typecheckStrict(dir);
    assert.equal(diagnostics, '', diagnostics);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runtime extracts name their files and the methods an adapter may call', () => {
  for (const family of ['tdm', 'mdm'] as const) {
    for (const rel of RUNTIME_SIGNATURE_FILES[family]) assert.equal(existsSync(path.join(MLS, rel)), true, rel);
    const extract = extractRuntimeSignatures(family);
    assert.deepEqual([...extract.files], [...RUNTIME_SIGNATURE_FILES[family]]);
    assert.ok(extract.text.length > 0);
    if (family === 'tdm') {
      for (const name of ['repo.findOne', 'repo.findMany', 'repo.count', 'repo.insert', 'repo.update', 'repo.delete']) {
        assert.ok(extract.allowed.includes(name), name);
      }
    } else {
      for (const name of ['ctx.mdm.entity.get', 'ctx.mdm.entity.update', 'ctx.mdm.entity.attachRole', 'ctx.mdm.identity.listUsers', 'ctx.mdm.collection.getMany', 'ctx.mdm.collection.hydrateMany']) {
        assert.ok(extract.allowed.includes(name), name);
      }
      assert.equal(extract.allowed.includes('ctx.mdm.tag.findByTag'), false);
    }
  }
});

test('the method check accepts a matching body and refuses import, a foreign call, a write and a different signature', () => {
  const allowed = extractRuntimeSignatures('tdm').allowed;
  const good = 'async read_byId(id: string): Promise<Row | null> {\n  return this.repo.findOne({ where: { id } });\n}';
  assert.deepEqual(checkAdapterMethod(good, readFn, allowed), []);
  assert.ok(checkAdapterMethod(`import type { X } from './x.js';\n${good}`, readFn, allowed).some(item => /one async method|import/u.test(item)));
  const foreign = checkAdapterMethod(
    'async read_byId(id: string): Promise<Row | null> {\n  return this.repo.dropTable({ id });\n}',
    readFn,
    allowed,
  );
  assert.ok(foreign.some(item => item.includes('repo.dropTable')), foreign.join('\n'));
  const writing = {
    ...readFn,
    capability: 'update',
    function: 'update',
    params: [{ name: 'where', type: 'Where' }, { name: 'patch', type: 'Partial<Row>' }],
    returns: 'Row',
    writes: ['data'],
  };
  const badWrite = checkAdapterMethod(
    'async update(where: Where, patch: Partial<Row>): Promise<Row> {\n  await this.repo.update({ where, patch: { secret: 1 } });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.ok(badWrite.some(item => item.includes('secret')), badWrite.join('\n'));
  const kept = checkAdapterMethod(
    'async update(where: Where, patch: Partial<Row>): Promise<Row> {\n  await this.repo.update({ where, patch: { data: 1 } });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.deepEqual(kept, []);
  const other = checkAdapterMethod(
    'async read_byId(id: number): Promise<Row | null> {\n  return null;\n}',
    readFn,
    allowed,
  );
  assert.ok(other.some(item => item.includes('signature')), other.join('\n'));
});

test('the join is stable, keeps port order, and refuses a missing function', () => {
  const built = builtOf('Abastecimento');
  const extract = extractRuntimeSignatures('tdm');
  const allowed = allowedCalls('tdm');
  const bodies = new Map(built.adapter.data.functions.map(fn => [fn.function, handBody(fn, 'AbastecimentoRecord')]));
  const first = joinAdapter(built.adapter, bodies, PROJECT);
  const second = joinAdapter(built.adapter, bodies, PROJECT);
  assert.ok('source' in first);
  assert.equal('source' in second ? second.source : '', first.source);
  const order = built.adapter.data.functions.map(fn => fn.function);
  const positions = order.map(name => first.source.indexOf(`async ${name}(`));
  assert.deepEqual(positions, [...positions].sort((left, right) => left - right));
  assert.ok(positions.every(index => index > 0));
  const dropped = new Map(bodies);
  dropped.delete(order[0]);
  const refused = joinAdapter(built.adapter, dropped, PROJECT);
  assert.deepEqual('missing' in refused ? refused.missing : [], [order[0]]);
  for (const fn of built.adapter.data.functions) {
    assert.deepEqual(checkAdapterMethod(bodies.get(fn.function) ?? '', fn, allowed, 'AbastecimentoRecord'), [], fn.function);
  }
  const hash = inputHash(built.adapter.data.functions[0], extract.text, 'prompt');
  assert.equal(inputHash(built.adapter.data.functions[0], extract.text, 'prompt'), hash);
  assert.equal(isPending(null, hash), true);
  const saved: AcceptedFunction = { body: 'x', inputHash: hash, attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 0 };
  assert.equal(isPending(saved, hash), false);
  assert.equal(isPending(saved, `${hash}x`), true);
  assert.equal(acceptedFunctionPath(MODULE, 'Abastecimento', 'read_byId'), `l1/${MODULE}/pipeline/agentMaterializeL1/adapters/Abastecimento/read_byId.json`);
});

test('the joined adapter and the ports it uses compile', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-adapter-'));
  try {
    const portsDir = path.join(dir, 'layer_2_application/ports');
    const tablesDir = path.join(dir, 'layer_1_external/persistence');
    const adaptersDir = path.join(dir, 'layer_1_external/adapters');
    mkdirSync(portsDir, { recursive: true });
    mkdirSync(tablesDir, { recursive: true });
    mkdirSync(adaptersDir, { recursive: true });
    for (const port of ports()) writeFileSync(path.join(portsDir, `${port.artifactId}.ts`), emitPort(port, PROJECT));
    for (const name of TABLES) {
      const table = builtOf(name).table;
      assert.ok(table);
      writeFileSync(path.join(tablesDir, `${name}Table.ts`), emitTable(table, PROJECT).source);
    }
    const adapter = builtOf('Abastecimento').adapter;
    const bodies = new Map(adapter.data.functions.map(fn => [fn.function, handBody(fn, `${adapter.data.entityId}Record`)]));
    const joined = joinAdapter(adapter, bodies, PROJECT);
    assert.ok('source' in joined);
    writeFileSync(path.join(adaptersDir, `${adapter.artifactId}.ts`), joined.source);
    const diagnostics = typecheckStrict(dir);
    assert.equal(diagnostics, '', diagnostics);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

