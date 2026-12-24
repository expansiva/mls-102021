/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/adapterMaterialize.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { createRequestContext } from '/_102034_/l1/server/layer_2_controllers/execBff.js';
import { createMemoryTableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';
import { createMemoryDataRuntime } from '/_102034_/l1/mdm/layer_1_external/data/memory/MdmDataRuntimeMemory.js';
import { buildFase2, mdmFieldMap, type AdapterFunction, type L1AdapterDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { buildPort, type L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { buildDomain, parseDefObject, type DomainEntityData } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { buildStagePorts, type StagePortDefinition } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { runPersistenceStage5 } from '/_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.js';
import {
  acceptedFunctionPath,
  checkAdapterMethod,
  derivedEntityPaths,
  derivedLeafNames,
  methodCheckContext,
  extractRuntimeSignatures,
  defHash,
  defSlice,
  inputHash,
  reuseDecision,
  allowedCalls,
  joinAdapter,
  isCodeWritten,
  projectFromMdm,
  projectToMdm,
  methodHead,
  RUNTIME_SIGNATURE_FILES,
  writesAllowedByCapability,
  writableFunction,
  onlyThrowsUnavailable,
  type AcceptedFunction,
} from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { emitDomainEntity } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { emitPort, emitStagePort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { emitMdmAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmAdapterTestEmitter.js';
import { fieldsFromDomainText } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { emitTable, materializeTableFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';

const INPUT = fileURLToPath(new URL('../../../agentDefsL1/fixtures/manutencaoFrota/input/l4/manutencaoFrota/', import.meta.url));
const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));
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
    return `${head} {\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: [veiculoId] });\n  const found = rows[0] ?? null;\n  if (!found || !this.hasRoleVeiculo(found)) return null;\n  return this.fromMdmVeiculo(found);\n}`;
  }
  return `${head} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`;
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
      assert.equal(emitted.source.includes('"columns": [\n        "id"\n      ]'), false, name);
      assert.equal(built.table.data.indexes.includes('id'), false, name);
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
    assert.match(extract.text, /class AppError extends Error/u);
    assert.match(extract.text, /statusCode = 400/u);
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
    params: [{ name: 'id', type: 'string' }, { name: 'expectedVersion', type: 'number' }, { name: 'patch', type: 'Partial<Row>' }],
    returns: 'Row',
    writes: ['data'],
  };
  const badWrite = checkAdapterMethod(
    'async update(id: string, expectedVersion: number, patch: Partial<Row>): Promise<Row> {\n  await this.repo.update({ where: { id }, patch: { secret: 1 } });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.ok(badWrite.some(item => item.includes('secret')), badWrite.join('\n'));
  const kept = checkAdapterMethod(
    'async update(id: string, expectedVersion: number, patch: Partial<Row>): Promise<Row> {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError(\'NOT_FOUND\', \'missing\', 404);\n  await this.repo.update({ where: { id, version: expectedVersion }, patch: this.tablePatch(existing, patch) });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.deepEqual(kept, []);
  const staleId = checkAdapterMethod(
    'async update(id: string, expectedVersion: number, patch: Partial<Row>): Promise<Row> {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError(\'NOT_FOUND\', \'missing\', 404);\n  await this.repo.update({ where: { id }, patch: this.tablePatch(existing, patch) });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.ok(staleId.some(item => item.includes('version: expectedVersion')), staleId.join('\n'));
  const readVersion = checkAdapterMethod(
    'async update(id: string, expectedVersion: number, patch: Partial<Row>): Promise<Row> {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError(\'NOT_FOUND\', \'missing\', 404);\n  await this.repo.update({ where: { id, version: existing.version }, patch: this.tablePatch(existing, patch) });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.ok(readVersion.some(item => item.includes('row you read')), readVersion.join('\n'));
  const literalVersion = checkAdapterMethod(
    'async update(id: string, expectedVersion: number, patch: Partial<Row>): Promise<Row> {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError(\'NOT_FOUND\', \'missing\', 404);\n  await this.repo.update({ where: { id, version: 3 }, patch: this.tablePatch(existing, patch) });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.ok(literalVersion.some(item => item.includes('literal')), literalVersion.join('\n'));
  const barePatch = checkAdapterMethod(
    'async update(id: string, expectedVersion: number, patch: Partial<Row>): Promise<Row> {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError(\'NOT_FOUND\', \'missing\', 404);\n  await this.repo.update({ where: { id }, patch });\n  return patch as Row;\n}',
    writing,
    allowed,
  );
  assert.ok(barePatch.some(item => item.includes('this.tablePatch(existing, patch)')), barePatch.join('\n'));
  const other = checkAdapterMethod(
    'async read_byId(id: number): Promise<Row | null> {\n  return null;\n}',
    readFn,
    allowed,
  );
  assert.ok(other.some(item => item.includes('signature')), other.join('\n'));
});

test('d1_529 s1: a transition with expectedVersion passes the three checks of a table update', () => {
  const allowed = extractRuntimeSignatures('tdm').allowed;
  const move: AdapterFunction = {
    capability: 'transition',
    function: 'transition',
    params: [
      { name: 'id', type: 'string' },
      { name: 'expectedVersion', type: 'number' },
      { name: 'status', type: '"open" | "held"' },
      { name: 'patch', type: '{ details?: { reason?: string | null } }', optional: true },
    ],
    returns: 'Row',
    catalog: 'move',
    writes: ['status', 'details.reason'],
  };
  const read = 'const existing = await this.repo.findOne({ where: { id } });';
  const missing = 'if (!existing) throw new AppError(\'NOT_FOUND\', \'missing\', 404);';
  const write = 'await this.repo.update({ where: { id, version: expectedVersion }, patch: this.tablePatch(existing, { ...patch, status }) });';
  const body = (...lines: string[]) => `${methodHead(move)} {\n  ${lines.join('\n  ')}\n  return existing as Row;\n}`;
  assert.deepEqual(checkAdapterMethod(body(read, missing, write), move, allowed), []);
  const named = 'await this.repo.update({ where: { id, version: expectedVersion }, patch: this.tablePatch(existing, next) });';
  assert.deepEqual(checkAdapterMethod(body(read, missing, 'const next = { ...patch, status };', named), move, allowed), []);
  const noVersion = checkAdapterMethod(body(read, missing, write.replace('id, version: expectedVersion', 'id')), move, allowed);
  assert.deepEqual(noVersion.map(item => item.includes('version: expectedVersion')), [true], noVersion.join('\n'));
  const rowVersion = checkAdapterMethod(body(read, missing, write.replace('version: expectedVersion', 'version: existing.version')), move, allowed);
  assert.deepEqual(rowVersion.map(item => item.includes('row you read')), [true], rowVersion.join('\n'));
  const no404 = checkAdapterMethod(body(read, write), move, allowed);
  assert.deepEqual(no404.map(item => item.includes('NOT_FOUND')), [true], no404.join('\n'));
  const bare = checkAdapterMethod(
    body(read, missing, 'await this.repo.update({ where: { id, version: expectedVersion }, patch: { status, details: { reason: patch?.details?.reason } } });'),
    move,
    allowed,
  );
  assert.deepEqual(bare.map(item => item.includes('this.tablePatch(existing, patch)')), [true], bare.join('\n'));

  const older: AdapterFunction = {
    ...move,
    params: [{ name: 'id', type: 'string' }, { name: 'status', type: '"open" | "held"' }],
    writes: ['status'],
  };
  const plain = `${methodHead(older)} {\n  await this.repo.update({ where: { id }, patch: { status } });\n  return { status } as Row;\n}`;
  assert.deepEqual(checkAdapterMethod(plain, older, allowed), []);
});

test('d1_473 s4d2: new Error is refused and new AppError follows the extract', () => {
  const allowed = extractRuntimeSignatures('tdm').allowed;
  const refused = checkAdapterMethod(
    "async read_byId(id: string): Promise<Row | null> {\n  throw new Error('NOT_FOUND');\n}",
    readFn,
    allowed,
  );
  assert.ok(refused.some(item => item.includes('new Error(')), refused.join('\n'));
  assert.deepEqual(checkAdapterMethod(
    "async read_byId(id: string): Promise<Row | null> {\n  throw new AppError('NOT_FOUND', 'record was not found', 404);\n}",
    readFn,
    allowed,
  ), []);
  const built = builtOf('Abastecimento');
  const bodies = new Map(built.adapter.data.functions.map(fn => [fn.function, handBody(fn, 'AbastecimentoRecord')]));
  const plain = joinAdapter(built.adapter, bodies, PROJECT);
  assert.ok('source' in plain);
  assert.equal(plain.source.includes('AppError'), true);
  const named = built.adapter.data.functions[0];
  bodies.set(named.function, `${methodHead(named, 'AbastecimentoRecord')} {\n  throw new AppError('NOT_FOUND', 'record was not found', 404);\n}`);
  const joined = joinAdapter(built.adapter, bodies, PROJECT);
  assert.ok('source' in joined);
  assert.match(joined.source, /import \{ AppError, type RequestContext \} from '\/_102034_\/l1\/server\/layer_2_controllers\/contracts\.js';/u);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-apperror-'));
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
    writeFileSync(path.join(adaptersDir, `${built.adapter.artifactId}.ts`), joined.source);
    const diagnostics = typecheckStrict(dir);
    assert.equal(diagnostics, '', diagnostics);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('d1_473 s4c: adapter writes come from the record, and a write call is allowed by capability', () => {
  const abastecimento = builtOf('Abastecimento');
  const create = abastecimento.adapter.data.functions.find(fn => fn.capability === 'create');
  assert.ok(create);
  assert.deepEqual(create.writes, ['veiculoId', 'data', 'details.litros', 'details.valor', 'details.kmPainel']);
  assert.equal(create.writes?.includes('id'), false);
  assert.equal(create.writes?.includes('version'), false);
  const createHead = methodHead(create, 'AbastecimentoRecord');
  assert.deepEqual(checkAdapterMethod(
    `${createHead} {\n  return this.repo.insert({ record: { veiculoId: 'v', data: 'd', details: { litros: 1, valor: 1, kmPainel: 1 } } });\n}`,
    create,
    allowedCalls('tdm'),
    'AbastecimentoRecord',
  ), []);

  const ordem = builtOf('OrdemManutencao');
  const update = ordem.adapter.data.functions.find(fn => fn.capability === 'update');
  assert.ok(update);
  assert.deepEqual(update.writes, [
    'veiculoId', 'planoManutencaoId', 'motivo', 'dataEntrada', 'dataSaida',
    'details.oficina', 'details.descricao', 'details.custo',
  ]);
  const updateHead = methodHead(update, 'OrdemManutencaoRecord');
  const wrongCall = checkAdapterMethod(
    `${updateHead} {\n  await this.repo.delete({ where });\n  return patch as OrdemManutencaoRecord;\n}`,
    update,
    allowedCalls('tdm'),
    'OrdemManutencaoRecord',
  );
  assert.ok(wrongCall.some(item => item.includes('repo.delete')), wrongCall.join('\n'));

  const plano = builtOf('PlanoManutencao');
  const deleted = plano.adapter.data.functions.find(fn => fn.capability === 'delete');
  assert.ok(deleted);
  assert.equal(deleted.writes, undefined);
  const deleteHead = methodHead(deleted, 'PlanoManutencaoRecord');
  assert.ok(checkAdapterMethod(
    `${deleteHead} {\n  await this.repo.delete({ where: {} });\n}`,
    deleted,
    allowedCalls('tdm'),
    'PlanoManutencaoRecord',
  ).some(item => item.includes('{ where: { id } }')));
  assert.deepEqual(checkAdapterMethod(
    `${deleteHead} {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError('NOT_FOUND', 'missing', 404);\n  await this.repo.delete({ where: { id } });\n}`,
    deleted,
    allowedCalls('tdm'),
    'PlanoManutencaoRecord',
  ), []);
  assert.deepEqual(
    plano.adapter.data.functions.find(fn => fn.capability === 'create')?.writes,
    ['veiculoId', 'details.periodicidade.tipo', 'details.periodicidade.intervalo'],
  );

  const veiculo = builtOf('Veiculo');
  const registered = veiculo.adapter.data.functions.find(fn => fn.capability === 'register.createOrAttach');
  assert.ok(registered);
  assert.deepEqual(registered.writes, [
    'identification.name', 'identification.countryCode',
    'assetVehicle.plate', 'assetVehicle.model', 'assetVehicle.year',
    'roleTag:manutencaoFrota.Veiculo',
  ]);
  const inactivated = veiculo.adapter.data.functions.find(fn => fn.capability === 'inactivate');
  assert.ok(inactivated);
  assert.deepEqual(inactivated.writes, ['status']);
  const edit = veiculo.adapter.data.functions.find(fn => fn.capability === 'edit.platformFields');
  assert.ok(edit);
  const editHead = methodHead(edit, 'VeiculoRecord');
  const editRole = methodCheckContext(veiculo.adapter, edit);
  const withKeys = checkAdapterMethod(
    `${editHead} {\n  const found = (await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] }))[0];\n  this.assertRole(found);\n  return this.ctx.mdm.entity.update({ mdmId, expectedVersion: 1, patch: this.toMdmPatch(patch, found) });\n}`,
    edit,
    allowedCalls('mdm'),
    'VeiculoRecord',
    editRole,
  );
  assert.deepEqual(withKeys, [], withKeys.join('\n'));
  const outside = checkAdapterMethod(
    `${editHead} {\n  return this.ctx.mdm.entity.update({ mdmId, patch: { identification: { secret: 'x' } } });\n}`,
    edit,
    allowedCalls('mdm'),
    'VeiculoRecord',
    editRole,
  );
  assert.ok(outside.some(item => item.includes('secret')), outside.join('\n'));

  const read = abastecimento.adapter.data.functions.find(fn => fn.capability === 'read.byId');
  assert.ok(read);
  assert.equal(read.writes, undefined);
  const readHead = methodHead(read, 'AbastecimentoRecord');
  const readWrite = checkAdapterMethod(
    `${readHead} {\n  await this.repo.update({ where: { id }, patch: { data: 'd' } });\n  return null;\n}`,
    read,
    allowedCalls('tdm'),
    'AbastecimentoRecord',
  );
  assert.ok(readWrite.some(item => item.includes('repo.update')), readWrite.join('\n'));

  assert.deepEqual(writesAllowedByCapability('create'), ['repo.insert', 'repo.upsert']);
  assert.deepEqual(writesAllowedByCapability('update'), ['repo.update']);
  assert.deepEqual(writesAllowedByCapability('delete'), ['repo.delete']);
  assert.deepEqual(writesAllowedByCapability('transition'), ['repo.update']);
  assert.deepEqual(writesAllowedByCapability('register.createOrAttach'), ['ctx.mdm.entity.create', 'ctx.mdm.entity.attachRole']);
  assert.deepEqual(writesAllowedByCapability('inactivate'), ['ctx.mdm.entity.inactivate']);
  assert.deepEqual(writesAllowedByCapability('edit.platformFields'), ['ctx.mdm.entity.update', 'ctx.mdm.entity.attachRole']);
  assert.equal(writesAllowedByCapability('read.byId'), 'read');
});

test('d1_473 s4d3: mdm identity, role filter, and register without a lookup key', () => {
  const veiculo = builtOf('Veiculo');
  const motorista = builtOf('Motorista');
  assert.equal(veiculo.adapter.data.roleTag, 'manutencaoFrota.Veiculo');
  assert.equal(veiculo.adapter.data.subtype, 'AssetVehicle');
  assert.equal(motorista.adapter.data.roleTag, 'manutencaoFrota.Motorista');
  assert.equal(motorista.adapter.data.subtype, 'Person');
  assert.equal(builtOf('Abastecimento').adapter.data.roleTag, undefined);
  const registered = veiculo.adapter.data.functions.find(fn => fn.function === 'register_createOrAttach');
  const port = buildPort(MODULE, parseDefs(readFileSync(path.join(INPUT, 'ontology', 'Veiculo.defs.ts'), 'utf8')), null, {
    project: PROJECT,
    sourceFile: 'l4/manutencaoFrota/ontology/Veiculo.defs.ts',
  });
  const portRegister = port.data.functions.find(fn => fn.function === 'register_createOrAttach');
  assert.equal(portRegister?.missingFromL4, undefined);
  assert.deepEqual(registered?.missingFromL4, ['lookupKey']);
  const locate = veiculo.adapter.data.functions.find(fn => fn.function === 'locate_byName');
  assert.ok(locate);
  const role = methodCheckContext(veiculo.adapter, locate);
  const head = methodHead(locate, 'VeiculoRecord');
  const allowed = allowedCalls('mdm');
  const wrongType = checkAdapterMethod(
    `${head} {\n  return this.ctx.mdm.collection.listByType({ type: 'AssetVehicle', subtype: 'AssetVehicle' });\n}`,
    locate,
    allowed,
    'VeiculoRecord',
    role,
  );
  assert.ok(wrongType.some(item => item.includes("listByType type 'AssetVehicle'")), wrongType.join('\n'));
  const rightType = checkAdapterMethod(
    `${head} {\n  const page = await this.ctx.mdm.collection.listByType({ type: 'manutencaoFrota.Veiculo', subtype: 'AssetVehicle' });\n  return (page.items ?? []).map(item => this.fromMdm(item));\n}`,
    locate,
    allowed,
    'VeiculoRecord',
    role,
  );
  assert.deepEqual(rightType, [], rightType.join('\n'));
  const read = veiculo.adapter.data.functions.find(fn => fn.capability === 'read.byId');
  assert.ok(read);
  const readHead = methodHead(read, 'VeiculoRecord');
  const readRole = methodCheckContext(veiculo.adapter, read);
  const unfiltered = checkAdapterMethod(
    `${readHead} {\n  const found = await this.ctx.mdm.entity.get({ mdmId: id });\n  return found.details as unknown as VeiculoRecord['details'];\n}`,
    read,
    allowed,
    'VeiculoRecord',
    readRole,
  );
  assert.ok(unfiltered.some(item => item.includes('ctx.mdm.entity.get')), unfiltered.join('\n'));
  assert.ok(unfiltered.some(item => item.includes('as unknown as')), unfiltered.join('\n'));
  const filtered = checkAdapterMethod(
    `${readHead} {\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: [id] });\n  const found = rows[0] ?? null;\n  if (!found || !this.hasRole(found)) return null;\n  return this.fromMdm(found);\n}`,
    read,
    allowed,
    'VeiculoRecord',
    readRole,
  );
  assert.deepEqual(filtered, [], filtered.join('\n'));
  // d1_473 s4d3: a body that reads nothing and only throws an AppError (the runtime has no such capability) has nothing to filter.
  const onlyThrows = checkAdapterMethod(
    `${readHead} {\n  throw new AppError('PLATFORM_NO_TAG_LOOKUP', 'the facade does not expose a tag lookup', 501);\n}`,
    read,
    allowed,
    'VeiculoRecord',
    role,
  );
  assert.deepEqual(onlyThrows, [], onlyThrows.join('\n'));
});

test('d1_473 s4j: an update of an existing record checks the role tag; locate.users does not apply it', () => {
  const veiculo = builtOf('Veiculo');
  const motorista = builtOf('Motorista');
  const allowed = allowedCalls('mdm');
  const edit = veiculo.adapter.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.ok(edit);
  const editHead = methodHead(edit, 'VeiculoRecord');
  const editRole = methodCheckContext(veiculo.adapter, edit);
  const untagged = checkAdapterMethod(
    `${editHead} {\n  return this.ctx.mdm.entity.update({ mdmId, patch: this.toMdmPatch(patch) });\n}`,
    edit,
    allowed,
    'VeiculoRecord',
    editRole,
  );
  assert.ok(untagged.some(item => item.includes('must call this.assertRole')), untagged.join('\n'));
  const tagged = checkAdapterMethod(
    `${editHead} {\n  const found = (await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] }))[0];\n  this.assertRole(found);\n  return this.ctx.mdm.entity.update({ mdmId, patch: this.toMdmPatch(patch, found) });\n}`,
    edit,
    allowed,
    'VeiculoRecord',
    editRole,
  );
  assert.deepEqual(tagged, [], tagged.join('\n'));
  const attach = motorista.adapter.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.ok(attach);
  const attachHead = methodHead(attach, 'MotoristaRecord');
  const attachRole = methodCheckContext(motorista.adapter, attach);
  const added = checkAdapterMethod(
    `${attachHead} {\n  await this.ctx.mdm.entity.attachRole({ mdmId, roleTag: 'manutencaoFrota.Motorista' });\n  return this.fromMdm((await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] }))[0]);\n}`,
    attach,
    allowed,
    'MotoristaRecord',
    attachRole,
  );
  assert.ok(!added.some(item => item.includes('must check role tag')), added.join('\n'));
  const users = motorista.adapter.data.functions.find(fn => fn.function === 'locate_users');
  assert.ok(users);
  const usersHead = methodHead(users, 'MotoristaRecord');
  const usersRole = methodCheckContext(motorista.adapter, users);
  const filtered = checkAdapterMethod(
    `${usersHead} {\n  const page = await this.ctx.mdm.identity.listUsers({ name, status, roleTag, roleTagMode, pageSize, cursor });\n  const items = (page.items ?? []).filter(item => (item.index.tags ?? []).includes('manutencaoFrota.Motorista')).map(item => this.fromMdm(item));\n  return { items };\n}`,
    users,
    allowed,
    'MotoristaRecord',
    usersRole,
  );
  assert.ok(filtered.some(item => item.includes('do not filter by the entity role tag manutencaoFrota.Motorista')), filtered.join('\n'));
  const passed = checkAdapterMethod(
    `${usersHead} {\n  const page = await this.ctx.mdm.identity.listUsers({ ...(name !== undefined ? { name } : {}), ...(status !== undefined ? { status } : {}), ...(roleTag !== undefined ? { roleTag } : {}), ...(roleTagMode !== undefined ? { roleTagMode } : {}), ...(pageSize !== undefined ? { pageSize } : {}), ...(cursor !== undefined ? { cursor } : {}) });\n  return { items: (page.items ?? []).map(item => this.fromMdm(item)) };\n}`,
    users,
    allowed,
    'MotoristaRecord',
    usersRole,
  );
  assert.deepEqual(passed, [], passed.join('\n'));
});

test('d1_473 s4k: a write whose missing-tag branch returns the record is refused; a 404 throw passes; a read may return null', () => {
  const veiculo = builtOf('Veiculo');
  const allowed = allowedCalls('mdm');
  const edit = veiculo.adapter.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.ok(edit);
  const editHead = methodHead(edit, 'VeiculoRecord');
  const editRole = methodCheckContext(veiculo.adapter, edit);
  const returned = checkAdapterMethod(
    `${editHead} {\n  const current = (await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] }))[0];\n  if (!current || !(current.index.tags ?? []).includes('manutencaoFrota.Veiculo')) return this.fromMdm(current);\n  return this.ctx.mdm.entity.update({ mdmId, patch: this.toMdmPatch(patch) });\n}`,
    edit,
    allowed,
    'VeiculoRecord',
    editRole,
  );
  assert.ok(returned.some(item => item.includes('must call this.assertRole')), returned.join('\n'));
  const thrown = checkAdapterMethod(
    `${editHead} {\n  const current = (await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] }))[0];\n  this.assertRole(current);\n  return this.ctx.mdm.entity.update({ mdmId, patch: this.toMdmPatch(patch, current) });\n}`,
    edit,
    allowed,
    'VeiculoRecord',
    editRole,
  );
  assert.deepEqual(thrown, [], thrown.join('\n'));
  const read = veiculo.adapter.data.functions.find(fn => fn.function === 'read_byId');
  assert.ok(read);
  const readHead = methodHead(read, 'VeiculoRecord');
  const readNull = checkAdapterMethod(
    `${readHead} {\n  const current = (await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] }))[0] ?? null;\n  if (!current || !this.hasRole(current)) return null;\n  return this.fromMdm(current);\n}`,
    read,
    allowed,
    'VeiculoRecord',
    methodCheckContext(veiculo.adapter, read),
  );
  assert.deepEqual(readNull, [], readNull.join('\n'));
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
    assert.deepEqual(checkAdapterMethod(bodies.get(fn.function) ?? '', fn, allowed, 'AbastecimentoRecord', methodCheckContext(built.adapter, fn)), [], fn.function);
  }
  const hash = inputHash(built.adapter.data.functions[0], extract.text, 'prompt');
  assert.equal(inputHash(built.adapter.data.functions[0], extract.text, 'prompt'), hash);
  const fn = built.adapter.data.functions[0];
  const slice = defSlice(fn, built.adapter, built.table);
  const saved: AcceptedFunction = { body: 'x', inputHash: 'prompt-and-extract-from-an-older-run', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 0, defHash: defHash(slice), defSlice: slice };
  assert.deepEqual(reuseDecision(saved, slice, false), { pending: false, reason: 'kept', stamp: false });
  assert.equal(reuseDecision(null, slice, false).reason, 'new: no accepted body');
  const legacy: AcceptedFunction = { body: 'x', inputHash: hash, attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 0 };
  assert.deepEqual(reuseDecision(legacy, slice, false), { pending: false, reason: 'kept: no def record', stamp: true });
  assert.equal(reuseDecision(saved, slice, true).reason, 'redo: target');
  assert.equal(acceptedFunctionPath(MODULE, 'Abastecimento', 'read_byId'), `l1/${MODULE}/pipeline/agentMaterializeL1/adapters/Abastecimento/read_byId.json`);
});

test('d1_473 s4i: a prompt or extract change keeps the body; a def change names the key', () => {
  const built = builtOf('Abastecimento');
  const fn = built.adapter.data.functions[0];
  const slice = defSlice(fn, built.adapter, built.table);
  const saved: AcceptedFunction = {
    body: 'async x() { return null; }', inputHash: inputHash(fn, 'extract-v1', 'prompt-v1'),
    attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 0, defHash: defHash(slice), defSlice: slice,
  };
  assert.equal(reuseDecision(saved, defSlice(fn, built.adapter, built.table), false).reason, 'kept');
  const params = { ...fn, params: [...fn.params, { name: 'extra', type: 'string', optional: true }] };
  const changed = reuseDecision(saved, defSlice(params, built.adapter, built.table), false);
  assert.equal(changed.pending, true);
  assert.equal(changed.reason, 'redo: def changed (params)');
  const read = built.adapter.data.functions.find(item => item.function === 'read_mdmRecord');
  assert.ok(read);
  const readSlice = defSlice(read, built.adapter, built.table);
  const readSaved: AcceptedFunction = { ...saved, defHash: defHash(readSlice), defSlice: readSlice };
  const moved = {
    ...built.adapter,
    data: {
      ...built.adapter.data,
      mdmTargets: (built.adapter.data.mdmTargets ?? []).map(target => ({ ...target, roleTag: `${target.roleTag}.other` })),
    },
  };
  const role = reuseDecision(readSaved, defSlice(read, moved, built.table), false);
  assert.equal(role.reason, 'redo: def changed (mdmTargets)');
  const other = built.adapter.data.functions.find(item => item.function !== 'read_mdmRecord');
  assert.ok(other);
  const otherSlice = defSlice(other, built.adapter, built.table);
  const otherSaved: AcceptedFunction = { ...saved, defHash: defHash(otherSlice), defSlice: otherSlice };
  assert.equal(reuseDecision(otherSaved, defSlice(other, moved, built.table), false).reason, 'kept');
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

test('d1_473 s4f1: the field map and the emitted translators', () => {
  const mapped = mdmFieldMap(MODULE, {
    subtype: 'AssetVehicle',
    record: { fields: { details: { type: 'object', fields: {
      identification: { type: 'object', fields: { notInRuntime: { type: 'string', required: true } } },
    } } } },
  });
  assert.deepEqual(mapped.missingFromRuntime, ['identification.notInRuntime']);
  assert.deepEqual(mapped.fieldMap, []);

  const vehicle = builtOf('Veiculo');
  const details = {
    identification: { name: 'Van', countryCode: 'BR' },
    assetVehicle: { plate: 'ABC', model: 'Daily', year: 2020 },
  };
  assert.deepEqual(projectToMdm(details, vehicle.adapter.data.fieldMap ?? [], 'AssetVehicle'), {
    subtype: 'AssetVehicle', name: 'Van', countryCode: 'BR', plate: 'ABC', model: 'Daily', year: 2020,
  });
  const flat = { name: 'Van', countryCode: 'BR', plate: 'ABC', model: 'Daily', year: 2020, manutencaoFrota: { motoristaId: 'm1' } };
  assert.deepEqual(projectFromMdm(flat, vehicle.adapter.data.fieldMap ?? []), {
    identification: { name: 'Van', countryCode: 'BR' },
    assetVehicle: { plate: 'ABC', model: 'Daily', year: 2020 },
    manutencaoFrota: { motoristaId: 'm1' },
  });

  const bodies = new Map(vehicle.adapter.data.functions.map(fn => [
    fn.function,
    `${methodHead(fn, 'VeiculoRecord')} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`,
  ]));
  const first = joinAdapter(vehicle.adapter, bodies, PROJECT);
  const second = joinAdapter(vehicle.adapter, bodies, PROJECT);
  assert.ok('source' in first && 'source' in second);
  assert.equal(second.source, first.source);
  assert.match(first.source, /private fromMdm\(read: MdmEntityReadResult\): VeiculoRecord/u);
  assert.match(first.source, /private toMdmDetails\(input: VeiculoRecord\): MdmEntityCreateDetails/u);
  assert.match(first.source, /throw new AppError\('MDM_RECORD_SHAPE', `the mdm record has no \$\{key\}`, 500\)/u);
  assert.match(first.source, /subtype: 'AssetVehicle'/u);
  assert.match(first.source, /input\.details\?\.identification\?\.name/u);
  assert.match(first.source, /input\.details\?\.assetVehicle\?\.plate/u);
  const tdm = builtOf('Abastecimento');
  const tdmBodies = new Map(tdm.adapter.data.functions.map(fn => [fn.function, handBody(fn, 'AbastecimentoRecord')]));
  const tdmJoined = joinAdapter(tdm.adapter, tdmBodies, PROJECT);
  assert.ok('source' in tdmJoined);
  assert.match(tdmJoined.source, /private fromMdmVeiculo\(read: MdmEntityReadResult\): VeiculoRecord/u);

  const dir = mkdtempSync(path.join(tmpdir(), 'l1-map-'));
  try {
    const portsDir = path.join(dir, 'layer_2_application/ports');
    const adaptersDir = path.join(dir, 'layer_1_external/adapters');
    mkdirSync(portsDir, { recursive: true });
    mkdirSync(adaptersDir, { recursive: true });
    for (const port of ports()) writeFileSync(path.join(portsDir, `${port.artifactId}.ts`), emitPort(port, PROJECT));
    writeFileSync(path.join(adaptersDir, 'VeiculoAdapter.ts'), first.source);
    assert.equal(typecheckStrict(dir), '');
    const broken = first.source.replace('identification?.name', 'identification?.notAField');
    writeFileSync(path.join(adaptersDir, 'VeiculoAdapter.ts'), broken);
    assert.match(typecheckStrict(dir), /notAField/u);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('d1_473 s4f2: translators, flat details, and a read that may miss', () => {
  const vehicle = builtOf('Veiculo');
  const registered = vehicle.adapter.data.functions.find(fn => fn.function === 'register_createOrAttach');
  assert.ok(registered);
  const shape = methodCheckContext(vehicle.adapter, registered);
  assert.ok(shape);
  assert.ok(shape.groups?.includes('identification'));
  assert.ok(shape.groups?.includes('assetVehicle'));
  const head = methodHead(registered, 'VeiculoRecord');
  const allowed = allowedCalls('mdm');
  const grouped = checkAdapterMethod(
    `${head} {\n  return this.ctx.mdm.entity.create({ details: { identification: { name: 'Van' }, assetVehicle: { plate: 'ABC' } } });\n}`,
    registered,
    allowed,
    'VeiculoRecord',
    shape,
  );
  assert.ok(grouped.some(item => item.includes("group key 'identification'")), grouped.join('\n'));
  const cast = checkAdapterMethod(
    `${head} {\n  const details = input.details as any;\n  return this.ctx.mdm.entity.create({ details: this.toMdmDetails(input) });\n}`,
    registered,
    allowed,
    'VeiculoRecord',
    shape,
  );
  assert.ok(cast.some(item => item.includes('as any')), cast.join('\n'));
  const through = checkAdapterMethod(
    `${head} {\n  const created = await this.ctx.mdm.entity.create({ details: this.toMdmDetails(input) });\n  await this.ctx.mdm.entity.attachRole({ mdmId: created.mdmId, roleTag: 'manutencaoFrota.Veiculo' });\n  return this.fromMdm(created);\n}`,
    registered,
    allowed,
    'VeiculoRecord',
    shape,
  );
  assert.deepEqual(through, [], through.join('\n'));
  const bodies = new Map([[registered.function, `${head} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`]]);
  for (const fn of vehicle.adapter.data.functions) {
    if (!bodies.has(fn.function)) bodies.set(fn.function, `${methodHead(fn, 'VeiculoRecord')} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`);
  }
  const joined = joinAdapter(vehicle.adapter, bodies, PROJECT);
  assert.ok('source' in joined);
  assert.match(joined.source, /subtype: 'AssetVehicle'/u);
  assert.match(joined.source, /name: identification_name/u);
  assert.match(joined.source, /countryCode: identification_countryCode/u);
  assert.match(joined.source, /plate: assetVehicle_plate/u);
  assert.match(joined.source, /model: assetVehicle_model/u);
  assert.match(joined.source, /year: assetVehicle_year/u);

  const abastecimento = builtOf('Abastecimento');
  const readMdm = abastecimento.adapter.data.functions.find(fn => fn.capability === 'read.mdmRecord');
  assert.ok(readMdm);
  const tdmShape = methodCheckContext(abastecimento.adapter, readMdm);
  const byGet = checkAdapterMethod(
    `${methodHead(readMdm, 'AbastecimentoRecord')} {\n  const found = await this.ctx.mdm.entity.get({ mdmId: veiculoId });\n  return this.fromMdmVeiculo(found);\n}`,
    readMdm,
    allowedCalls('tdm'),
    'AbastecimentoRecord',
    tdmShape,
  );
  assert.ok(byGet.some(item => item.includes('ctx.mdm.entity.get')), byGet.join('\n'));
});

test('d1_473 s4g: Motorista fromMdm coerces null to undefined and compiles', () => {
  const motorista = builtOf('Motorista');
  const abastecimento = builtOf('Abastecimento');
  const portsOf = new Map(ports().map(port => [port.data.entityId, emitPort(port, PROJECT)]));
  const bodies = new Map(motorista.adapter.data.functions.map(fn => [
    fn.function,
    `${methodHead(fn, 'MotoristaRecord')} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`,
  ]));
  const joined = joinAdapter(motorista.adapter, bodies, PROJECT, portsOf);
  assert.ok('source' in joined);
  assert.match(joined.source, /\?\? undefined/u);
  const fromMdm = joined.source.slice(joined.source.indexOf('private fromMdm('), joined.source.indexOf('private toMdmDetails'));
  assert.match(fromMdm, /loginEmail: \(typeof extra_manutencaoFrota_loginEmail === 'string' \? extra_manutencaoFrota_loginEmail : null\) \?\? undefined/u);
  const tdmBodies = new Map(abastecimento.adapter.data.functions.map(fn => [fn.function, handBody(fn, 'AbastecimentoRecord')]));
  const tdmJoined = joinAdapter(abastecimento.adapter, tdmBodies, PROJECT, portsOf);
  assert.ok('source' in tdmJoined);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-s4g-'));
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
    assert.match(joined.source, /private hasRole\(read: MdmEntityReadResult\): boolean/u);
    assert.match(joined.source, /private assertRole\(read: MdmEntityReadResult\): void/u);
    assert.match(tdmJoined.source, /private hasRoleVeiculo\(read: MdmEntityReadResult\): boolean/u);
    assert.match(tdmJoined.source, /private assertRoleVeiculo\(read: MdmEntityReadResult\): void/u);
    writeFileSync(path.join(adaptersDir, 'MotoristaAdapter.ts'), joined.source);
    writeFileSync(path.join(adaptersDir, 'AbastecimentoAdapter.ts'), tdmJoined.source);
    assert.equal(typecheckStrict(dir), '', typecheckStrict(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('d1_473 s4l: a derived field filled from the platform is required on every record return; tags.includes and PLATFORM_ 400 are refused; the ledger tdm bodies stay', () => {
  assert.deepEqual(derivedLeafNames('"name": "details.manutencaoFrota.loginEmail",\n"derived": true\n"name": "id"'), ['loginEmail']);
  const motorista = builtOf('Motorista');
  const allowed = allowedCalls('mdm');
  const read = motorista.adapter.data.functions.find(fn => fn.function === 'read_byId');
  const users = motorista.adapter.data.functions.find(fn => fn.function === 'locate_users');
  assert.ok(read && users);
  const usersBody = [
    `${methodHead(users, 'MotoristaRecord')} {`,
    '  const page = await this.ctx.mdm.identity.listUsers({ name, status, roleTag, roleTagMode, pageSize, cursor });',
    '  const records = await this.ctx.mdm.collection.getMany({ mdmIds: page.items.map(item => item.mdmId) });',
    '  const items = await Promise.all(page.items.map(async item => {',
    '    const record = records.find(row => row.mdmId === item.mdmId);',
    '    if (!record) return null;',
    '    const loginEmail = (await this.ctx.mdm.identity.getLoginEmail(item.mdmId)) ?? undefined;',
    '    const translated = this.fromMdm(record);',
    '    return { ...translated, details: { ...translated.details, manutencaoFrota: { ...translated.details.manutencaoFrota, loginEmail } } };',
    '  }));',
    '  return { items: items.filter(item => item !== null), nextCursor: page.nextCursor ?? undefined };',
    '}',
  ].join('\n');
  const readBody = `${methodHead(read, 'MotoristaRecord')} {\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  const found = rows[0] ?? null;\n  if (!found || !this.hasRole(found)) return null;\n  return this.fromMdm(found);\n}`;
  const missingDerived = checkAdapterMethod(readBody, read, allowed, 'MotoristaRecord', methodCheckContext(motorista.adapter, read), {
    derivedFields: ['loginEmail'],
    siblings: [{ name: 'locate_users', body: usersBody, returns: users.returns }],
  });
  assert.ok(missingDerived.some(item => item.includes('derived field loginEmail is filled by locate_users')), missingDerived.join('\n'));
  const stageRead = { ...read, returns: 'Motorista | null' };
  const stageBody = `${methodHead(stageRead, 'Motorista')} {\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  const found = rows[0] ?? null;\n  if (!found || !this.hasRole(found)) return null;\n  return this.fromMdm(found);\n}`;
  const stageMissing = checkAdapterMethod(stageBody, stageRead, allowed, 'Motorista', methodCheckContext(motorista.adapter, read), {
    derivedFields: ['loginEmail'],
    siblings: [{ name: 'locate_users', body: usersBody, returns: 'Motorista[]' }],
  });
  assert.ok(stageMissing.some(item => item.includes('derived field loginEmail is filled by locate_users')), stageMissing.join('\n'));
  // s4l-b: a write that returns the record is not asked for the derived field.
  const edit = motorista.adapter.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.ok(edit);
  const editBody = `${methodHead(edit, 'MotoristaRecord')} {\n  const result = await this.ctx.mdm.entity.attachRole(mdmId, 'manutencaoFrota.Motorista');\n  return this.fromMdm(result);\n}`;
  const editProblems = checkAdapterMethod(editBody, edit, allowed, 'MotoristaRecord', methodCheckContext(motorista.adapter, edit), {
    derivedFields: ['loginEmail'],
    siblings: [{ name: 'locate_users', body: usersBody, returns: users.returns }],
  });
  assert.equal(editProblems.some(item => item.includes('derived field')), false, editProblems.join('\n'));
  const tagged = checkAdapterMethod(
    `${methodHead(read, 'MotoristaRecord')} {\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  const found = rows[0] ?? null;\n  if (!found || !(found.index.tags ?? []).includes('manutencaoFrota.Motorista')) return null;\n  return this.fromMdm(found);\n}`,
    read,
    allowed,
    'MotoristaRecord',
    methodCheckContext(motorista.adapter, read),
  );
  assert.ok(tagged.some(item => item.includes('do not write tags.includes(')), tagged.join('\n'));
  const platform = checkAdapterMethod(
    `${methodHead(read, 'MotoristaRecord')} {\n  throw new AppError('PLATFORM_NO_TAG_LOOKUP', 'the platform has no tag lookup', 400);\n}`,
    read,
    allowed,
    'MotoristaRecord',
    methodCheckContext(motorista.adapter, read),
  );
  assert.ok(platform.some(item => item.includes('throws 501, not 400')), platform.join('\n'));
  const keptFile = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/s4lTdmBodies.json', import.meta.url)), 'utf8')) as {
    moduleName: string;
    entities: Record<string, unknown>[];
    bodies: Array<{ entity: string; function: string; body: string }>;
  };
  const kept = keptFile.bodies;
  assert.equal(kept.length, 13);
  for (const entity of keptFile.entities) {
    const name = String(entity.entityId);
    const built = buildFase2(keptFile.moduleName, entity, null, {
      project: PROJECT,
      sourceFile: `l4/${keptFile.moduleName}/ontology/${name}.defs.ts`,
      entities: keptFile.entities,
    }, PROJECT);
    const mine = kept.filter(item => item.entity === name);
    const siblings = mine.map(item => {
      const fn = built.adapter.data.functions.find(entry => entry.function === item.function);
      assert.ok(fn, item.function);
      return { name: item.function, body: item.body, returns: fn.returns };
    });
    const port = buildPort(keptFile.moduleName, entity, null, {
      project: PROJECT,
      sourceFile: `l4/${keptFile.moduleName}/ontology/${name}`,
      entities: keptFile.entities,
    });
    const derivedFields = derivedLeafNames(JSON.stringify(port));
    for (const item of mine) {
      const fn = built.adapter.data.functions.find(entry => entry.function === item.function);
      assert.ok(fn);
      const problems = checkAdapterMethod(
        item.body,
        fn,
        allowedCalls('tdm'),
        `${name}Record`,
        methodCheckContext(built.adapter, fn),
        { derivedFields, siblings: siblings.filter(sibling => sibling.name !== item.function) },
      );
      assert.deepEqual(problems, [], `${name}.${item.function}: ${problems.join(' | ')}`);
    }
  }
});

test('d1_473 s4m: an optional parameter is not a present key of a ctx.mdm object; a conditional spread passes', () => {
  const motorista = builtOf('Motorista');
  const users = motorista.adapter.data.functions.find(fn => fn.function === 'locate_users');
  assert.ok(users);
  const optional = users.params.filter(param => param.optional).map(param => param.name);
  assert.deepEqual(optional, ['name', 'status', 'roleTag', 'roleTagMode', 'pageSize', 'cursor']);
  const head = methodHead(users, 'MotoristaRecord');
  const tail = [
    '  const records = await this.ctx.mdm.collection.getMany({ mdmIds: page.items.map(item => item.mdmId) });',
    '  const byId = new Map(records.map(record => [record.mdmId, record]));',
    '  const items = await Promise.all(page.items.map(async item => {',
    '    const record = byId.get(item.mdmId);',
    '    if (!record) return null;',
    '    const translated = this.fromMdm(record);',
    '    const loginEmail = (await this.ctx.mdm.identity.getLoginEmail(item.mdmId)) ?? undefined;',
    '    return { ...translated, details: { ...translated.details, manutencaoFrota: { ...translated.details.manutencaoFrota, loginEmail } } };',
    '  }));',
    '  return { items: items.filter(item => item !== null), nextCursor: page.nextCursor ?? undefined };',
    '}',
  ];
  const kept = [
    `${head} {`,
    '  const page = await this.ctx.mdm.identity.listUsers({ name, status, roleTag, roleTagMode, pageSize, cursor });',
    ...tail,
  ].join('\n');
  const context = methodCheckContext(motorista.adapter, users);
  const refused = checkAdapterMethod(kept, users, allowedCalls('mdm'), 'MotoristaRecord', context);
  for (const name of optional) {
    assert.ok(refused.some(item => item.includes(`optional parameter ${name}`) && item.includes('present key whose value is undefined')), refused.join('\n'));
  }
  const spread = optional.map(name => `...(${name} !== undefined ? { ${name} } : {})`).join(', ');
  const accepted = [
    `${head} {`,
    `  const page = await this.ctx.mdm.identity.listUsers({ ${spread} });`,
    ...tail,
  ].join('\n');
  assert.deepEqual(checkAdapterMethod(accepted, users, allowedCalls('mdm'), 'MotoristaRecord', context), []);
  const calculated = [
    `${head} {`,
    '  const page = await this.ctx.mdm.identity.listUsers({ name: name.trim(), status: status ?? \'all\', ... (roleTag !== undefined ? { roleTag } : {}), ...(roleTagMode !== undefined ? { roleTagMode } : {}), pageSize: Math.min(pageSize ?? 10, 100), ...(cursor !== undefined ? { cursor } : {}) });',
    ...tail,
  ].join('\n');
  const calculatedProblems = checkAdapterMethod(calculated, users, allowedCalls('mdm'), 'MotoristaRecord', context);
  assert.ok(!calculatedProblems.some(item => item.includes('optional parameter')), calculatedProblems.join('\n'));
});

test('d1_477 s1ib: a module block merges with the stored record; another module stays out; 409 still fires', async () => {
  const entity = 'CatalogItem';
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: `${entity}Adapter`,
    moduleName: 'estoque',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: entity,
      family: 'mdm',
      source: 'l4/estoque/ontology/CatalogItem.defs.ts',
      binding: { kind: 'mdm' },
      roleTag: 'estoque.CatalogItem',
      subtype: 'AssetGeneric',
      functions: [{
        capability: 'edit.platformFields',
        function: 'edit_fields',
        params: [],
        returns: `${entity}Record`,
        catalog: 'edit the catalog item',
      }],
      fieldMap: [
        { from: 'identification.name', to: 'name', required: true, type: 'string' },
        { from: 'identification.countryCode', to: 'countryCode', required: false, type: 'string' },
        { from: 'catalog.note', to: 'catalog.note', required: false, type: 'string' },
        { from: 'catalog.code', to: 'catalog.code', required: false, type: 'string' },
      ],
    },
  };
  const head = methodHead(adapter.data.functions[0], `${entity}Record`);
  const oneArg = checkAdapterMethod(
    `${head} {\n  const found = (await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] }))[0];\n  this.assertRole(found);\n  return this.ctx.mdm.entity.update({ mdmId, expectedVersion: 1, patch: this.toMdmPatch(patch) });\n}`,
    adapter.data.functions[0],
    allowedCalls('mdm'),
    `${entity}Record`,
    methodCheckContext(adapter, adapter.data.functions[0]),
  );
  assert.ok(oneArg.some(item => item.includes('this.toMdmPatch(patch, read)')), oneArg.join('\n'));
  const bodies = new Map([['edit_fields', `${head} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`]]);
  const joined = joinAdapter(adapter, bodies, 102099);
  assert.ok('source' in joined);
  assert.match(joined.source, /private toMdmPatch\(patch: \{[\s\S]*\}, read: MdmEntityReadResult\)/u);
  assert.match(joined.source, /patchedBlock\(read, 'catalog'/u);

  const dir = mkdtempSync(path.join(tmpdir(), 'l1-patch-'));
  const portFile = path.join(dir, 'layer_2_application/ports/CatalogItemPort.ts');
  const adapterFile = path.join(dir, 'layer_1_external/adapters/CatalogItemAdapter.ts');
  mkdirSync(path.dirname(portFile), { recursive: true });
  mkdirSync(path.dirname(adapterFile), { recursive: true });
  writeFileSync(portFile, [
    'export interface CatalogItemRecord {',
    '  id: string;',
    '  version: number;',
    '  details: {',
    '    identification: { name: string; countryCode?: string | null };',
    '    catalog: { note?: string | null; code?: string | null };',
    '  };',
    '}',
    'export interface CatalogItemPort {',
    '  edit_fields(): Promise<CatalogItemRecord>;',
    '}',
    '',
  ].join('\n'));
  writeFileSync(adapterFile, joined.source);
  assert.equal(typecheckStrict(dir), '');

  const loaded = await import(pathToFileURL(adapterFile).href) as {
    CatalogItemAdapter: new (ctx: unknown) => {
      toMdmPatch(patch: {
        identification?: { name?: string | null; countryCode?: string | null };
        catalog?: { note?: string | null; code?: string | null };
      }, read: { details: Record<string, unknown> }): Record<string, unknown>;
    };
  };
  const translator = new loaded.CatalogItemAdapter(undefined);
  const stored = {
    subtype: 'AssetGeneric',
    name: 'Bolt',
    countryCode: 'BR',
    catalog: { note: 'keep', code: 'C1', extra: 'stay' },
    otherModule: { keep: 'untouched' },
  };
  const read = { details: stored };
  const changed = translator.toMdmPatch({ catalog: { note: 'next' } }, read);
  assert.deepEqual(changed.catalog, { note: 'next', code: 'C1', extra: 'stay' });
  assert.equal('otherModule' in changed, false);
  assert.equal('name' in changed, false);
  const cleared = translator.toMdmPatch({ catalog: { note: null } }, read);
  assert.deepEqual(cleared.catalog, { code: 'C1', extra: 'stay' });
  const absent = translator.toMdmPatch({}, read);
  assert.equal('catalog' in absent, false);
  assert.deepEqual({ ...stored, ...absent }.otherModule, { keep: 'untouched' });
  const flatNull = translator.toMdmPatch({ identification: { countryCode: null } }, read);
  assert.equal(flatNull.countryCode, null);
  assert.equal('catalog' in flatNull, false);

  const data = createMemoryDataRuntime({ sandbox: true });
  await data.mdmDocument.put({ record: { mdmId: 'item-1', version: 1, details: stored as never } });
  await assert.rejects(
    data.mdmDocument.put({
      record: { mdmId: 'item-1', version: 2, details: { ...stored, ...changed } as never },
      expectedVersion: 9,
    }),
    (error: unknown) => error instanceof AppError && error.statusCode === 409,
  );
  rmSync(dir, { recursive: true, force: true });
});

test('d1_500 s3: a list and an object round-trip through the memory MDM; a readOnly field is not written', async () => {
  const entity = 'Company';
  const moduleName = 'ledger';
  const l4 = {
    entityId: entity,
    kind: 'role',
    subtype: 'Company',
    roleTag: 'ledger.Company',
    capabilities: {
      'register.createOrAttach': 'Registers the company.',
      'read.byId': 'Reads one company.',
      'edit.moduleNamespace': 'Changes the ledger namespace.',
    },
    record: {
      fields: {
        id: { type: 'uuid', required: true },
        version: { type: 'number', required: true },
        details: {
          type: 'object',
          required: true,
          fields: {
            identification: {
              type: 'object',
              fields: { name: { type: 'string', required: true } },
            },
            base: {
              type: 'object',
              fields: {
                contacts: { type: 'object', collection: true, required: true, filledBy: 'platform' },
                relationshipRefs: { type: 'object', required: true, filledBy: 'platform' },
              },
            },
            company: {
              type: 'object',
              fields: { legalName: { type: 'string', required: true } },
            },
            ledger: {
              type: 'object',
              fields: {
                rates: {
                  type: 'object',
                  collection: true,
                  fields: {
                    itemId: { type: 'record', required: true },
                    amount: { type: 'money', required: true },
                    currency: { type: 'string', required: true },
                  },
                },
                settings: { type: 'object', fields: { mode: { type: 'string' } } },
                note: { type: 'string' },
              },
            },
          },
        },
      },
    },
  };
  const project = 102099;
  const l4Path = `l4/${moduleName}/ontology/${entity}.defs.ts`;
  const l4Text = `export const company = ${JSON.stringify(l4)} as const;\nexport default company;\n`;
  const domainFiles = buildDomain(project, moduleName, [{ path: l4Path, text: l4Text }]);
  const entityDef = domainFiles.find(file => file.path.endsWith(`/${entity}.defs.ts`));
  assert.ok(entityDef);
  const entityDefinition = parseDefObject(entityDef.content, entityDef.path) as { artifactId: string; data: DomainEntityData };
  const modelSource = emitDomainEntity({
    project,
    moduleName,
    artifactId: entityDefinition.artifactId,
    data: entityDefinition.data,
    ontology: l4,
  });
  const stage = buildStagePorts(
    project,
    moduleName,
    [{ path: l4Path, text: l4Text }],
    domainFiles.map(file => ({ path: `l1/${moduleName}/${file.path}`, text: file.content })),
  );
  const portDefFile = stage.files.find(file => file.path.endsWith(`/${entity}Port.defs.ts`));
  assert.ok(portDefFile);
  const portDef = parseDefObject(portDefFile.content, portDefFile.path) as StagePortDefinition;
  const portSource = emitStagePort(portDef, project);
  const previousMls = (globalThis as { mls?: unknown }).mls;
  (globalThis as { mls: unknown }).mls = stageStudio(project, [
    { level: 4, folder: `${moduleName}/ontology`, shortName: entity, extension: '.defs.ts', content: l4Text },
    ...domainFiles.map(file => stageSeed(moduleName, 1, file.path, file.content)),
    ...stage.files.map(file => stageSeed(moduleName, 1, file.path, file.content)),
  ]);
  let adapterDef: L1AdapterDef;
  try {
    const persisted = await runPersistenceStage5({ project, moduleName, unitsDone: [] });
    const adapterWritten = persisted.files.find(file => file.path.endsWith(`/${entity}Adapter.defs.ts`));
    assert.ok(adapterWritten);
    adapterDef = parseDefObject(adapterWritten.content, adapterWritten.path) as L1AdapterDef;
  } finally {
    (globalThis as { mls?: unknown }).mls = previousMls;
  }
  const register = adapterDef.data.functions.find(fn => fn.function === 'register_createOrAttach');
  const read = adapterDef.data.functions.find(fn => fn.function === 'read_byId');
  const edit = adapterDef.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.ok(register && read && edit);
  const rates = [{ itemId: 'item-1', amount: '1', currency: 'USD' }];
  const bodies = new Map([
    ['register_createOrAttach', `${methodHead(register, `${entity}Record`)} {\n  const rates = JSON.parse('${JSON.stringify(rates)}') as NonNullable<NonNullable<${entity}Record['details']>['ledger']>['rates'];\n  const input = { id: 'new', version: 0, details: { identification, company, base: { contacts: [], relationshipRefs: {} }, ledger: { rates, settings: { mode: 'a' }, note: 'n' } } } as ${entity}Record;\n  const created = await this.ctx.mdm.entity.create({ details: this.toMdmDetails(input) });\n  const attached = await this.ctx.mdm.entity.attachRole(created.mdmId, 'ledger.Company');\n  return this.fromMdm(attached);\n}`],
    ['read_byId', `${methodHead(read, `${entity}Record`)} {\n  const [found] = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  if (!found || !this.hasRole(found)) return null;\n  return this.fromMdm(found);\n}`],
    ['edit_moduleNamespace', `${methodHead(edit, `${entity}Record`)} {\n  const found = await this.ctx.mdm.entity.get({ mdmId });\n  this.assertRole(found);\n  const result = await this.ctx.mdm.entity.update({ mdmId, expectedVersion: found.version, patch: this.toMdmPatch(patch.details, found) });\n  return this.fromMdm(result);\n}`],
  ]);
  const joined = joinAdapter(adapterDef, bodies, project, new Map([[entity, portSource]]), new Map([[entity, modelSource]]));
  assert.ok('source' in joined);
  assert.match(joined.source, /Array\.isArray\(/u);
  assert.match(joined.source, /!== null && typeof \w+ === 'object' && !Array\.isArray\(/u);
  assert.match(joined.source, /The value passed the list or object guard\. The cast is this boundary, not any\./u);
  assert.doesNotMatch(joined.source, /as unknown as|as any/u);
  const written = joined.source.slice(joined.source.indexOf('private toMdmDetails'), joined.source.indexOf('private toMdmPatch'));
  assert.equal(written.includes('contacts'), false);
  assert.equal(written.includes('relationshipRefs'), false);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-list-object-'));
  mkdirSync(path.join(dir, 'layer_3_domain/entities'), { recursive: true });
  mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
  mkdirSync(path.join(dir, 'layer_1_external/adapters'), { recursive: true });
  writeFileSync(path.join(dir, 'layer_3_domain/entities/Company.ts'), modelSource);
  const adapterFile = path.join(dir, 'layer_1_external/adapters/CompanyAdapter.ts');
  writeFileSync(path.join(dir, 'layer_2_application/ports/CompanyPort.ts'), portSource);
  writeFileSync(adapterFile, joined.source);
  assert.equal(typecheckStrict(dir), '');
  const loaded = await import(pathToFileURL(adapterFile).href) as {
    CompanyAdapter: new (ctx: unknown) => {
      register_createOrAttach(company: { legalName: string }, identification: { name: string }): Promise<{ id: string; details: { ledger: { rates: unknown; settings: unknown; note: unknown } } }>;
      read_byId(mdmId: string): Promise<{ id: string; version: number; details: { ledger: { rates: unknown; settings: unknown; note: unknown } } } | null>;
      edit_moduleNamespace(mdmId: string, patch: { details: { ledger?: { rates?: unknown } } }): Promise<{ version: number; details: { ledger: { rates: unknown; settings: unknown; note: unknown } } }>;
    };
  };
  const ctx = createRequestContext(createMemoryDataRuntime({ sandbox: true }), { sandbox: true, moduleId: moduleName });
  const sent: Array<Record<string, unknown>> = [];
  const entityApi = ctx.mdm.entity;
  const create = entityApi.create.bind(entityApi);
  const update = entityApi.update.bind(entityApi);
  const get = entityApi.get.bind(entityApi);
  entityApi.create = async (input) => {
    sent.push(input.details as Record<string, unknown>);
    return create(input);
  };
  entityApi.update = async (input) => {
    sent.push(input.patch as Record<string, unknown>);
    return update(input);
  };
  const adapter = new loaded.CompanyAdapter(ctx);
  const created = await adapter.register_createOrAttach({ legalName: 'North Ltd' }, { name: 'North' });
  const again = await adapter.read_byId(created.id);
  assert.ok(again);
  assert.deepEqual(again.details.ledger.rates, rates);
  assert.deepEqual(again.details.ledger.settings, { mode: 'a' });
  assert.equal(again.details.ledger.note, 'n');
  const added = [...(again.details.ledger.rates as unknown[]), { itemId: 'item-2', amount: '2', currency: 'USD' }];
  const edited = await adapter.edit_moduleNamespace(created.id, { details: { ledger: { rates: added } } });
  assert.deepEqual(edited.details.ledger.rates, added);
  assert.deepEqual(edited.details.ledger.settings, { mode: 'a' });
  assert.equal(edited.details.ledger.note, 'n');
  let stale: number | null = again.version;
  entityApi.get = async (input) => {
    const found = await get(input);
    if (stale === null) return found;
    const version = stale;
    stale = null;
    return { ...found, version };
  };
  await assert.rejects(
    adapter.edit_moduleNamespace(created.id, { details: { ledger: { rates: added } } }),
    (error: unknown) => error instanceof AppError && error.code === 'CONCURRENCY_CONFLICT',
  );
  for (const payload of sent) {
    assert.equal('contacts' in payload, false);
    assert.equal('relationshipRefs' in payload, false);
  }
  rmSync(dir, { recursive: true, force: true });
});

interface StageSeed {
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  content: string;
}

function stageSeed(moduleName: string, level: number, relative: string, content: string): StageSeed {
  const slash = relative.lastIndexOf('/');
  const base = slash < 0 ? relative : relative.slice(slash + 1);
  const dot = base.indexOf('.');
  return {
    level,
    folder: slash < 0 ? moduleName : `${moduleName}/${relative.slice(0, slash)}`,
    shortName: base.slice(0, dot),
    extension: base.slice(dot),
    content,
  };
}

/** The same stor shape `runPersistenceStage5` reads. Kept local so the suite does not share it. */
function stageStudio(project: number, seeds: readonly StageSeed[]): { stor: { files: Record<string, unknown> } } {
  const files: Record<string, {
    project: number;
    level: number;
    folder: string;
    shortName: string;
    extension: string;
    status: string;
    content: string;
    getValueInfo: () => Promise<{ content: string }>;
    getContent: () => Promise<string>;
  }> = {};
  const keyOf = (info: { project: number; level: number; folder: string; shortName: string; extension: string }): string =>
    `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  for (const seed of seeds) {
    const file = {
      project,
      level: seed.level,
      folder: seed.folder,
      shortName: seed.shortName,
      extension: seed.extension,
      status: 'changed',
      content: seed.content,
      getValueInfo: async () => ({ content: file.content }),
      getContent: async () => file.content,
    };
    files[keyOf(file)] = file;
  }
  return {
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async () => { throw new Error('stageStudio: this test only reads'); },
      localStor: { setContent: async () => true },
    },
  } as { stor: { files: Record<string, unknown> } };
}

test('d1_477 s7b: an optional patch leaf accepts null and a required leaf does not', () => {
  const entity = 'Bin';
  const patch = '{ bin?: { sku?: string; note?: string | null } }';
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: `${entity}Adapter`,
    moduleName: 'depot',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: entity,
      family: 'mdm',
      source: 'l4/depot/ontology/Bin.defs.ts',
      binding: { kind: 'mdm' },
      roleTag: 'depot.Bin',
      subtype: 'AssetGeneric',
      functions: [{
        capability: 'edit.platformFields',
        function: 'edit_bin',
        params: [{ name: 'patch', type: patch }],
        returns: `${entity}Record`,
        catalog: 'edit the bin',
      }],
      fieldMap: [
        { from: 'bin.sku', to: 'bin.sku', required: true, type: 'string' },
        { from: 'bin.note', to: 'bin.note', required: false, type: 'string' },
      ],
    },
  };
  const head = methodHead(adapter.data.functions[0], `${entity}Record`);
  const read = 'const found = (await this.ctx.mdm.collection.getMany({ mdmIds: [\'bin-1\'] }))[0];';
  const compile = (call: string): string => {
    const body = `${head} {\n  ${read}\n  this.toMdmPatch(${call}, found);\n  return {} as ${entity}Record;\n}`;
    const joined = joinAdapter(adapter, new Map([['edit_bin', body]]), 102099);
    if (!('source' in joined)) return 'missing';
    const dir = mkdtempSync(path.join(tmpdir(), 'l1-null-patch-'));
    mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
    mkdirSync(path.join(dir, 'layer_1_external/adapters'), { recursive: true });
    writeFileSync(path.join(dir, 'layer_2_application/ports/BinPort.ts'), [
      'export interface BinRecord { id: string; version: number; details: { bin: { sku: string; note?: string } } }',
      `export interface BinPort { edit_bin(patch: ${patch}): Promise<BinRecord>; }`,
      '',
    ].join('\n'));
    writeFileSync(path.join(dir, 'layer_1_external/adapters/BinAdapter.ts'), joined.source);
    const text = typecheckStrict(dir);
    rmSync(dir, { recursive: true, force: true });
    return text;
  };
  assert.equal(compile('{ bin: { note: null } }'), '');
  assert.match(compile('{ bin: { sku: null } }'), /error TS2322|error TS2345/u);

  const requiredOnly: L1AdapterDef = {
    ...adapter,
    artifactId: 'CrateAdapter',
    data: {
      ...adapter.data,
      entityId: 'Crate',
      roleTag: 'depot.Crate',
      source: 'l4/depot/ontology/Crate.defs.ts',
      functions: [],
      fieldMap: [{ from: 'bin.sku', to: 'bin.sku', required: true, type: 'string' }],
    },
  };
  const kept = joinAdapter(requiredOnly, new Map(), 102099);
  assert.ok('source' in kept);
  assert.match(kept.source, /private toMdmPatch\(patch: \{ bin\?: Partial<CrateRecord\['details'\]\['bin'\]> \}, read: MdmEntityReadResult\)/u);
});

interface ShelfRecord {
  id: string;
  version: number;
  status?: string | null;
  details: {
    note?: string | null;
    code?: string | null;
    cadence?: { kind?: string | null; interval?: number | null } | null;
    tags?: string[] | null;
  };
}

test('d1_477 s1ic: a table update merges details with the stored row and omits undefined', async () => {
  const entity = 'Shelf';
  const record = `${entity}Record`;
  const fn: AdapterFunction = {
    capability: 'update',
    function: 'update',
    params: [
      { name: 'id', type: 'string' },
      { name: 'expectedVersion', type: 'number' },
      { name: 'patch', type: '{ version?: number; status?: string | null; details?: { note?: string | null; code?: string | null; cadence?: { kind?: string | null; interval?: number | null } | null; tags?: string[] | null } }' },
    ],
    returns: record,
    catalog: 'update the shelf',
    writes: ['status', 'details'],
  };
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: `${entity}Adapter`,
    moduleName: 'ledger',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: entity,
      family: 'tdm',
      source: 'l4/ledger/ontology/Shelf.defs.ts',
      binding: { kind: 'table', artifactId: `${entity}Table` },
      functions: [fn],
    },
  };
  const head = methodHead(fn, record);
  const bare = checkAdapterMethod(
    `${head} {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError('NOT_FOUND', 'missing', 404);\n  await this.repo.update({ where: { id }, patch });\n  return existing;\n}`,
    fn,
    allowedCalls('tdm'),
    record,
  );
  assert.ok(bare.some(item => item.includes('this.tablePatch(existing, patch)')), bare.join('\n'));
  const body = [
    `${head} {`,
    '  const existing = await this.repo.findOne({ where: { id } });',
    '  if (!existing) throw new AppError(\'NOT_FOUND\', \'missing\', 404);',
    '  if (patch.version !== undefined && existing.version !== patch.version) throw new AppError(\'CONCURRENCY_CONFLICT\', \'the version is stale\', 409);',
    '  const next = this.tablePatch(existing, patch);',
    '  await this.repo.update({ where: { id, version: expectedVersion }, patch: next });',
    '  return { ...existing, ...next, version: existing.version };',
    '}',
  ].join('\n');
  assert.deepEqual(checkAdapterMethod(body, fn, allowedCalls('tdm'), record), []);
  const joined = joinAdapter(adapter, new Map([['update', body]]), 102099);
  assert.ok('source' in joined);
  assert.match(joined.source, /tablePatch\(existing: ShelfRecord, patch: \{ \[key: string\]: unknown \}\): Partial<ShelfRecord>/u);

  const dir = mkdtempSync(path.join(tmpdir(), 'l1-table-patch-'));
  const portFile = path.join(dir, 'layer_2_application/ports/ShelfPort.ts');
  const tableFile = path.join(dir, 'layer_1_external/persistence/ShelfTable.ts');
  const adapterFile = path.join(dir, 'layer_1_external/adapters/ShelfAdapter.ts');
  mkdirSync(path.dirname(portFile), { recursive: true });
  mkdirSync(path.dirname(tableFile), { recursive: true });
  mkdirSync(path.dirname(adapterFile), { recursive: true });
  writeFileSync(portFile, [
    'export interface ShelfRecord {',
    '  id: string;',
    '  version: number;',
    '  status?: string | null;',
    '  details: { note?: string | null; code?: string | null; cadence?: { kind?: string | null; interval?: number | null } | null; tags?: string[] | null };',
    '}',
    'export interface ShelfPort {',
    '  update(id: string, expectedVersion: number, patch: { version?: number; status?: string | null; details?: { note?: string | null; code?: string | null; cadence?: { kind?: string | null; interval?: number | null } | null; tags?: string[] | null } }): Promise<ShelfRecord>;',
    '}',
    '',
  ].join('\n'));
  writeFileSync(tableFile, 'export const tableDefinition = { tableName: \'shelf\' };\n');
  writeFileSync(adapterFile, joined.source);
  assert.equal(typecheckStrict(dir), '');
  writeFileSync(adapterFile, joined.source.replaceAll(`'/_102099_/l1/ledger/layer_1_external/persistence/ShelfTable.js'`, `'${pathToFileURL(tableFile).href}'`).replaceAll(`'/_102099_/l1/ledger/layer_2_application/ports/ShelfPort.js'`, `'${pathToFileURL(portFile).href}'`));

  const loaded = await import(pathToFileURL(adapterFile).href) as {
    ShelfAdapter: new (repo: {
      findOne(input: { where: { id?: string } }): Promise<ShelfRecord | null>;
      update(input: { where: { id?: string }; patch: Partial<ShelfRecord> }): Promise<void>;
    }, ctx: undefined) => {
      update(id: string, expectedVersion: number, patch: { version?: number; status?: string | null; details?: { note?: string | null; code?: string | null; cadence?: { kind?: string | null; interval?: number | null } | null; tags?: string[] | null } }): Promise<ShelfRecord>;
      tablePatch(existing: ShelfRecord, patch: Partial<ShelfRecord>): Partial<ShelfRecord>;
    };
  };
  const stored: ShelfRecord = {
    id: 's1', version: 3, status: 'open',
    details: { note: 'keep', code: 'C1', cadence: { kind: 'span', interval: 7 }, tags: ['a', 'b'] },
  };
  let written: Partial<ShelfRecord> | undefined;
  const repo = {
    async findOne(): Promise<ShelfRecord | null> { return stored; },
    async update(input: { patch: Partial<ShelfRecord> }): Promise<void> { written = input.patch; },
  };
  const shelf = new loaded.ShelfAdapter(repo, undefined);
  const changed = shelf.tablePatch(stored, { details: { note: 'next' } });
  assert.deepEqual(changed.details, { note: 'next', code: 'C1', cadence: { kind: 'span', interval: 7 }, tags: ['a', 'b'] });
  assert.equal(JSON.stringify(changed).includes('undefined'), false);
  const cleared = shelf.tablePatch(stored, { details: { note: null } });
  assert.deepEqual(cleared.details, { code: 'C1', cadence: { kind: 'span', interval: 7 }, tags: ['a', 'b'] });
  const oneLeaf = shelf.tablePatch(stored, { details: { cadence: { interval: 3 } } });
  assert.deepEqual(oneLeaf.details?.cadence, { kind: 'span', interval: 3 });
  const dropLeaf = shelf.tablePatch(stored, { details: { cadence: { kind: null } } });
  assert.deepEqual(dropLeaf.details?.cadence, { interval: 7 });
  assert.deepEqual(dropLeaf.details?.tags, ['a', 'b']);
  const replacedList = shelf.tablePatch(stored, { details: { tags: ['c'] } });
  assert.deepEqual(replacedList.details?.tags, ['c']);
  assert.deepEqual(replacedList.details?.cadence, { kind: 'span', interval: 7 });
  const absent = shelf.tablePatch(stored, { status: 'closed' });
  assert.equal('details' in absent, false);
  assert.equal(absent.status, 'closed');
  const flatNull = shelf.tablePatch(stored, { status: null });
  assert.equal(flatNull.status, null);
  assert.equal(Object.values(flatNull).includes(undefined), false);
  await assert.rejects(
    shelf.update('s1', 1, { version: 1, details: { note: 'next' } }),
    (error: unknown) => error instanceof AppError && error.statusCode === 409,
  );
  assert.equal(written, undefined);
  await shelf.update('s1', 3, { version: 3, details: { note: 'next' } });
  assert.deepEqual(written?.details, { note: 'next', code: 'C1', cadence: { kind: 'span', interval: 7 }, tags: ['a', 'b'] });
  assert.equal(written && Object.values(written).includes(undefined), false);
  rmSync(dir, { recursive: true, force: true });
});

test('d1_495 s7: a stage port adapter imports the domain type, not Record from the port', () => {
  const entity = 'Ticket';
  const fn: AdapterFunction = {
    capability: 'read.byId',
    function: 'read_byId',
    params: [{ name: 'id', type: 'string' }],
    returns: 'TicketRecord | null',
    catalog: 'read one ticket',
    writes: [],
  };
  const note: AdapterFunction = {
    capability: 'read.byId',
    function: 'read_note',
    params: [{ name: 'id', type: 'string' }],
    returns: 'NoteRecord | null',
    catalog: 'read one note',
    writes: [],
  };
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: `${entity}Adapter`,
    moduleName: 'desk',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: entity,
      family: 'tdm',
      source: 'l4/desk/ontology/Ticket.defs.ts',
      binding: { kind: 'table', artifactId: `${entity}Table` },
      functions: [fn, note],
    },
  };
  const body = (item: AdapterFunction): string => `${methodHead(item, `${entity}Record`)} {\n  return null;\n}`;
  const port = [
    'import type { Ticket } from \'/_102099_/l1/desk/layer_3_domain/entities/Ticket.js\';',
    'export interface TicketPort {',
    '  read_byId(id: string): Promise<Ticket | null>;',
    '}',
    '',
  ].join('\n');
  const joined = joinAdapter(adapter, new Map([[fn.function, body(fn)], [note.function, body(note)]]), 102099, new Map([[entity, port]]));
  assert.ok('source' in joined);
  assert.equal(/Record[^;\n]*Port\.js/u.test(joined.source), false);
  assert.match(joined.source, /import type \{ TicketPort \} from '\/_102099_\/l1\/desk\/layer_2_application\/ports\/TicketPort\.js';/u);
  assert.match(joined.source, /import type \{ Note \} from '\/_102099_\/l1\/desk\/layer_3_domain\/entities\/Note\.js';/u);
  assert.match(joined.source, /import type \{ Ticket \} from '\/_102099_\/l1\/desk\/layer_3_domain\/entities\/Ticket\.js';/u);
  assert.match(joined.source, /ITableRepository<Ticket>/u);
  assert.match(joined.source, /async read_byId\(id: string\): Promise<Ticket \| null>/u);
  assert.equal(joined.source.includes('TicketRecord'), false);
});

test('d1_504: a literal field-map leaf and a scalar list outside it compile', () => {
  const entity = 'Supplier';
  const portSource = [
    'export interface SupplierRecord {',
    '  id: string;',
    '  version: number;',
    '  details: {',
    '    identification: {',
    '      docType: "CNPJ";',
    '      name: string;',
    '      tags: string[];',
    '      rank?: "A" | "B";',
    '      labels?: string[];',
    '    };',
    '  };',
    '}',
    'export interface SupplierPort {',
    '  read_byId(mdmId: string): Promise<SupplierRecord | null>;',
    '}',
    '',
  ].join('\n');
  const fn: AdapterFunction = {
    capability: 'read.byId',
    function: 'read_byId',
    params: [{ name: 'mdmId', type: 'string' }],
    returns: 'SupplierRecord | null',
    catalog: 'read one supplier',
    writes: [],
  };
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: `${entity}Adapter`,
    moduleName: 'vendor',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: entity,
      family: 'mdm',
      source: 'l4/vendor/ontology/Supplier.defs.ts',
      binding: { kind: 'mdm' },
      roleTag: 'vendor.Supplier',
      subtype: 'Company',
      functions: [fn],
      fieldMap: [
        { from: 'identification.docType', to: 'identification.docType', required: true, type: 'string' },
        { from: 'identification.name', to: 'identification.name', required: true, type: 'string' },
        { from: 'identification.rank', to: 'identification.rank', required: false, type: 'string' },
      ],
    },
  };
  const body = `${methodHead(fn, 'SupplierRecord')} {\n  const [found] = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  if (!found) return null;\n  return this.fromMdm(found);\n}`;
  const joined = joinAdapter(adapter, new Map([[fn.function, body]]), 102099, new Map([[entity, portSource]]));
  assert.ok('source' in joined);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-literal-list-'));
  mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
  mkdirSync(path.join(dir, 'layer_1_external/adapters'), { recursive: true });
  writeFileSync(path.join(dir, 'layer_2_application/ports/SupplierPort.ts'), portSource);
  writeFileSync(path.join(dir, 'layer_1_external/adapters/SupplierAdapter.ts'), joined.source);
  assert.equal(typecheckStrict(dir), '');
  rmSync(dir, { recursive: true, force: true });
  assert.match(joined.source, /identification_docType === 'CNPJ' \? identification_docType : this\.missing\(/u);
  assert.match(joined.source, /\.\.\.\(identification_rank === 'A' \|\| identification_rank === 'B' \? \{ rank: identification_rank \} : \{\}\)/u);
  assert.match(joined.source, /tags: Array\.isArray\(extra_identification_tags\) \? extra_identification_tags\.filter\(\(item\): item is string => typeof item === 'string'\) : this\.missing\('tags'\)/u);
  assert.match(joined.source, /labels: Array\.isArray\(extra_identification_labels\) \? extra_identification_labels\.filter\(\(item\): item is string => typeof item === 'string'\) : undefined/u);
});

test('d1_508 s5: a required non-scalar list and a required nested object outside the field map are read', () => {
  const entity = 'Supplier';
  const portSource = [
    'export interface SupplierRecord {',
    '  id: string;',
    '  version: number;',
    '  details: {',
    '    base: {',
    '      name: string;',
    '      contacts: unknown[];',
    '      notes?: unknown[];',
    '      extra?: { note: string };',
    '    };',
    '  };',
    '}',
    'export interface SupplierPort {',
    '  read_byId(mdmId: string): Promise<SupplierRecord | null>;',
    '}',
    '',
  ].join('\n');
  const fn: AdapterFunction = {
    capability: 'read.byId',
    function: 'read_byId',
    params: [{ name: 'mdmId', type: 'string' }],
    returns: 'SupplierRecord | null',
    catalog: 'read one supplier',
    writes: [],
  };
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: `${entity}Adapter`,
    moduleName: 'vendor',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: entity,
      family: 'mdm',
      source: 'l4/vendor/ontology/Supplier.defs.ts',
      binding: { kind: 'mdm' },
      roleTag: 'vendor.Supplier',
      subtype: 'Company',
      functions: [fn],
      fieldMap: [
        { from: 'base.name', to: 'base.name', required: true, type: 'string' },
      ],
    },
  };
  const body = `${methodHead(fn, 'SupplierRecord')} {\n  const [found] = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  if (!found) return null;\n  return this.fromMdm(found);\n}`;
  const joined = joinAdapter(adapter, new Map([[fn.function, body]]), 102099, new Map([[entity, portSource]]));
  assert.ok('source' in joined);
  assert.match(joined.source, /contacts: Array\.isArray\(extra_base_contacts\) \? extra_base_contacts : this\.missing\('contacts'\)/u);
  assert.match(joined.source, /notes: Array\.isArray\(extra_base_notes\) \? extra_base_notes : undefined/u);
  assert.doesNotMatch(joined.source, /extra_base_extra/u);
  const withCard = portSource.replace('name: string;', 'name: string;\n      card: { last4: string };');
  const cardJoined = joinAdapter(adapter, new Map([[fn.function, body]]), 102099, new Map([[entity, withCard]]));
  assert.ok('source' in cardJoined);
  assert.match(cardJoined.source, /card: typeof extra_base_card === 'object' && extra_base_card !== null \? extra_base_card : this\.missing\('card'\)/u);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-open-list-'));
  mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
  mkdirSync(path.join(dir, 'layer_1_external/adapters'), { recursive: true });
  writeFileSync(path.join(dir, 'layer_2_application/ports/SupplierPort.ts'), portSource);
  writeFileSync(path.join(dir, 'layer_1_external/adapters/SupplierAdapter.ts'), joined.source);
  assert.equal(typecheckStrict(dir), '');
  rmSync(dir, { recursive: true, force: true });
});

test('d1_512 g5: a platform derived field is required on the entity path', () => {
  const pathField = 'details.ns.loginEmail';
  const readFn: AdapterFunction = {
    capability: 'read.byId',
    function: 'read_byId',
    params: [{ name: 'mdmId', type: 'string', optional: false }],
    returns: 'Motorista | null',
    catalog: 'ctx.mdm.collection.getMany',
  };
  const locateFn: AdapterFunction = {
    capability: 'locate.users',
    function: 'locate_users',
    params: [],
    returns: '{ items: Motorista[]; nextCursor?: string }',
    catalog: 'ctx.mdm.identity.listUsers',
  };
  const allowed = allowedCalls('mdm');
  const readBody = [
    'async read_byId(mdmId: string): Promise<Motorista | null> {',
    '  const results = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });',
    '  const read = results[0] ?? null;',
    '  if (read === null || !this.hasRole(read)) return null;',
    '  return this.fromMdm(read);',
    '}',
  ].join('\n');
  const locateTop = [
    'async locate_users(): Promise<{ items: Motorista[]; nextCursor?: string }> {',
    '  const result = await this.ctx.mdm.identity.listUsers({});',
    '  const reads = await this.ctx.mdm.collection.getMany({ mdmIds: result.items.map(item => item.mdmId) });',
    '  const items = await Promise.all(reads.map(async read => ({',
    '    ...this.fromMdm(read),',
    '    loginEmail: (await this.ctx.mdm.identity.getLoginEmail(read.mdmId)) ?? undefined',
    '  })));',
    '  return { items, nextCursor: result.nextCursor ?? undefined };',
    '}',
  ].join('\n');
  const nested = (body: string): string => body.replace(
    'loginEmail: (await this.ctx.mdm.identity.getLoginEmail(read.mdmId)) ?? undefined',
    'details: { ns: { loginEmail: (await this.ctx.mdm.identity.getLoginEmail(read.mdmId)) ?? undefined } }',
  );
  const readNested = [
    'async read_byId(mdmId: string): Promise<Motorista | null> {',
    '  const results = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });',
    '  const read = results[0] ?? null;',
    '  if (read === null || !this.hasRole(read)) return null;',
    '  const translated = this.fromMdm(read);',
    '  const loginEmail = (await this.ctx.mdm.identity.getLoginEmail(read.mdmId)) ?? undefined;',
    '  return { ...translated, details: { ...translated.details, ns: { loginEmail } } };',
    '}',
  ].join('\n');
  const extra = {
    derivedFields: [pathField],
    siblings: [{ name: 'locate_users', body: locateTop, returns: locateFn.returns }],
  };
  const missing = checkAdapterMethod(readBody, readFn, allowed, 'Row', undefined, extra);
  assert.ok(missing.some(item => item.includes('derived field loginEmail is filled by locate_users') && item.includes('must fill it the same way')), missing.join('\n'));
  const outside = checkAdapterMethod(locateTop, locateFn, allowed, 'Row', undefined, {
    derivedFields: [pathField],
    siblings: [{ name: 'read_byId', body: readBody, returns: readFn.returns }],
  });
  assert.ok(outside.some(item => item === `derived field loginEmail must be at ${pathField} of the returned record, not at the top`), outside.join('\n'));
  const locateNested = nested(locateTop);
  assert.deepEqual(checkAdapterMethod(readNested, readFn, allowed, 'Row', undefined, {
    derivedFields: [pathField],
    siblings: [{ name: 'locate_users', body: locateNested, returns: locateFn.returns }],
  }), []);
  assert.deepEqual(checkAdapterMethod(locateNested, locateFn, allowed, 'Row', undefined, {
    derivedFields: [pathField],
    siblings: [{ name: 'read_byId', body: readNested, returns: readFn.returns }],
  }), []);
  const bareMissing = checkAdapterMethod(readBody, readFn, allowed, 'Row', undefined, {
    derivedFields: ['loginEmail'],
    siblings: [{ name: 'locate_users', body: locateTop, returns: locateFn.returns }],
  });
  assert.ok(bareMissing.some(item => item.includes('derived field loginEmail is filled by locate_users')), bareMissing.join('\n'));
  assert.equal(bareMissing.some(item => item.includes('must be at')), false);
  const noEvidence = checkAdapterMethod(readBody, readFn, allowed, 'Row', undefined, {
    derivedFields: [pathField],
    siblings: [{ name: 'locate_users', body: readBody, returns: locateFn.returns }],
  });
  assert.equal(noEvidence.some(item => item.includes('derived field')), false, noEvidence.join('\n'));
  const entity = [
    '{ "path": "details.ns.loginEmail", "derived": true }',
    '{ "path": "id", "writtenBy": "system" }',
    '{ "path": "details.ns.note", "derived": false }',
  ].join('\n');
  assert.deepEqual(derivedEntityPaths(entity), ['details.ns.loginEmail']);
  assert.deepEqual(derivedEntityPaths('{ "path": "id" }'), []);
});

void test('d1_547 s5: a create of a table whose details is only calculated passes the check with {} and stores the row', async () => {
  const fn = { capability: 'create', function: 'create', params: [{ name: 'record', type: '{ code: string }' }], returns: 'Row', writes: ['code'] } as unknown as AdapterFunction;
  const adapter = { data: { family: 'tdm' } } as unknown as L1AdapterDef;
  const table = (required: boolean) => ({ data: { columns: [{ name: 'details', type: 'object', required }] } }) as unknown as Parameters<typeof writableFunction>[2];
  const body = "async create(record: { code: string }): Promise<Shelf> {\n  const empty = {};\n  await this.repo.insert({ record: { id: 'a', version: 1, code: record.code, details: empty } });\n  return { id: 'a', version: 1, code: record.code, details: empty };\n}";
  const check = (entry: AdapterFunction) => checkAdapterMethod(body, entry, ['repo.insert'], 'Shelf');
  assert.match(check(fn).join(' '), /sets details, which is not in writes/u);
  const writable = writableFunction(fn, adapter, table(true));
  assert.deepEqual(writable.writes, ['code', 'details']);
  assert.deepEqual(check(writable), []);
  assert.equal(writableFunction(fn, adapter, table(false)), fn);
  const carrying = { ...fn, writes: ['code', 'details.note'] };
  assert.equal(writableFunction(carrying, adapter, table(true)), carrying);
  const repo = createMemoryTableRepository<{ id: string; version: number; code: string; details: object }>([]);
  const js = ts.transpileModule(`class Host {\n  constructor(repo) { this.repo = repo; }\n${body}\n}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const Host = new Function(`${js}; return Host;`)() as new (store: typeof repo) => { create(record: { code: string }): Promise<unknown> };
  await new Host(repo).create({ code: 'x' });
  assert.deepEqual((await repo.findOne({ where: { id: 'a' } }))?.details, {});
  assert.equal(onlyThrowsUnavailable("async create(): Promise<Shelf> {\n  throw new AppError('PLATFORM_X', 'no', 501);\n}"), true);
  assert.equal(onlyThrowsUnavailable(body), false);
});

interface ContactRow {
  id: string;
  version: number;
  details: { base: { contacts: Array<{ mdmId: string; title: string }> }; workshop?: { specialty?: string; night?: boolean } };
}

interface ContactEntry {
  ownerId: string;
  mdmId: string;
  contactType: string;
  value: string;
}

interface ContactAdapter {
  list_contacts(mdmIds: string[]): Promise<ContactEntry[]>;
  read_byId(mdmId: string): Promise<ContactRow | null>;
  locate_byRole(): Promise<ContactRow[]>;
  assign_role(mdmId: string, fields: { specialty: string; night?: boolean }): Promise<ContactRow>;
  link_contact(mdmId: string, value: string, contactType?: string): Promise<ContactRow>;
  unlink(from: string, to: string): Promise<void>;
}

test('d1_559 s2: the code writes assign_role, link_contact and unlink, proved on the memory MDM', async () => {
  const entity = 'Mechanic';
  const moduleName = 'workshop';
  const role = 'workshop.Mechanic';
  const project = 102099;
  const l4 = {
    entityId: entity,
    kind: 'role',
    subtype: 'Person',
    roleTag: role,
    capabilities: {
      'read.byId': 'Reads one mechanic.',
      'locate.byTag': 'Lists the mechanics.',
      'edit.moduleNamespace': 'Gives the role to the chosen person, informs or corrects the specialty.',
      'link.contact': 'Adds a phone of the mechanic.',
      unlink: 'Ends a contact of the mechanic.',
    },
    record: {
      fields: {
        id: { type: 'uuid', required: true },
        version: { type: 'number', required: true },
        details: {
          type: 'object',
          required: true,
          fields: {
            identification: { type: 'object', fields: { name: { type: 'string', required: true } } },
            base: {
              type: 'object',
              fields: { contacts: { type: 'object', collection: true, required: true, filledBy: 'platform' } },
            },
            workshop: { type: 'object', fields: { specialty: { type: 'string', required: true }, night: { type: 'boolean' } } },
          },
        },
      },
    },
  };
  const l4Path = `l4/${moduleName}/ontology/${entity}.defs.ts`;
  const l4Text = `export const mechanic = ${JSON.stringify(l4)} as const;\nexport default mechanic;\n`;
  const domainFiles = buildDomain(project, moduleName, [{ path: l4Path, text: l4Text }]);
  const entityDef = domainFiles.find(file => file.path.endsWith(`/${entity}.defs.ts`));
  assert.ok(entityDef);
  const entityDefinition = parseDefObject(entityDef.content, entityDef.path) as { artifactId: string; data: DomainEntityData };
  const modelSource = emitDomainEntity({ project, moduleName, artifactId: entityDefinition.artifactId, data: entityDefinition.data, ontology: l4 });
  const stage = buildStagePorts(project, moduleName, [{ path: l4Path, text: l4Text }], domainFiles.map(file => ({ path: `l1/${moduleName}/${file.path}`, text: file.content })));
  const portDefFile = stage.files.find(file => file.path.endsWith(`/${entity}Port.defs.ts`));
  assert.ok(portDefFile);
  const portSource = emitStagePort(parseDefObject(portDefFile.content, portDefFile.path) as StagePortDefinition, project);
  const previousMls = (globalThis as { mls?: unknown }).mls;
  (globalThis as { mls: unknown }).mls = stageStudio(project, [
    { level: 4, folder: `${moduleName}/ontology`, shortName: entity, extension: '.defs.ts', content: l4Text },
    ...domainFiles.map(file => stageSeed(moduleName, 1, file.path, file.content)),
    ...stage.files.map(file => stageSeed(moduleName, 1, file.path, file.content)),
  ]);
  let adapterDef: L1AdapterDef;
  try {
    const persisted = await runPersistenceStage5({ project, moduleName, unitsDone: [] });
    const written = persisted.files.find(file => file.path.endsWith(`/${entity}Adapter.defs.ts`));
    assert.ok(written);
    adapterDef = parseDefObject(written.content, written.path) as L1AdapterDef;
  } finally {
    (globalThis as { mls?: unknown }).mls = previousMls;
  }
  const byName = (name: string): AdapterFunction => {
    const found = adapterDef.data.functions.find(fn => fn.function === name);
    assert.ok(found, name);
    return found;
  };
  assert.deepEqual(adapterDef.data.functions.filter(fn => isCodeWritten(adapterDef, fn)).map(fn => fn.function), ['assign_role', 'link_contact', 'list_contacts', 'unlink']);
  assert.equal(writesAllowedByCapability(byName('list_contacts').capability, 'list_contacts'), 'read');
  assert.deepEqual(writesAllowedByCapability(byName('assign_role').capability, 'assign_role'), ['ctx.mdm.entity.attachRole']);
  assert.ok((writesAllowedByCapability('edit.moduleNamespace', 'edit_moduleNamespace') as string[]).includes('ctx.mdm.entity.update'));

  const edit = byName('edit_moduleNamespace');
  const record = `${entity}Record`;
  const bodies = new Map([
    ['read_byId', `${methodHead(byName('read_byId'), record)} {\n  const [found] = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  if (!found || !this.hasRole(found)) return null;\n  return this.fromMdm(found);\n}`],
    ['locate_byRole', `${methodHead(byName('locate_byRole'), record)} {\n  const page = await this.ctx.mdm.collection.listByType({ type: '${role}', subtype: 'Person', tags: ['${role}'] });\n  const reads = await this.ctx.mdm.collection.getMany({ mdmIds: page.items.map(item => item.mdmId) });\n  return reads.map(read => this.fromMdm(read));\n}`],
    [edit.function, `${methodHead(edit, record)} {\n  const found = await this.ctx.mdm.entity.get({ mdmId });\n  this.assertRole(found);\n  return this.fromMdm(found);\n}`],
  ]);
  const joined = joinAdapter(adapterDef, bodies, project, new Map([[entity, portSource]]), new Map([[entity, modelSource]]));
  assert.ok('source' in joined);
  const emittedTest = emitMdmAdapterTest({ adapter: adapterDef, fields: fieldsFromDomainText(entityDef.content, l4Text), project }).source;
  assert.match(emittedTest, /Mechanic\.assign_role gives the role once/u);
  assert.match(emittedTest, /adapter\.assign_role\(created\.mdmId, \{"specialty":"specialty-1"\}\)/u);
  assert.match(emittedTest, /statusCode === 409/u);
  assert.match(emittedTest, /Mechanic\.edit_moduleNamespace writes the namespace/u);
  assert.equal(emittedTest.includes('assign_role(withRole'), false);
  assert.match(emittedTest, /Mechanic\.list_contacts returns the active contacts of the owner with their type/u);
  assert.match(emittedTest, /adapter\.list_contacts\(\[owner, other\]\)/u);

  const dir = mkdtempSync(path.join(tmpdir(), 'l1-role-contact-'));
  for (const folder of ['layer_3_domain/entities', 'layer_2_application/ports', 'layer_1_external/adapters']) mkdirSync(path.join(dir, folder), { recursive: true });
  writeFileSync(path.join(dir, `layer_3_domain/entities/${entity}.ts`), modelSource);
  writeFileSync(path.join(dir, `layer_2_application/ports/${entity}Port.ts`), portSource);
  const adapterFile = path.join(dir, `layer_1_external/adapters/${entity}Adapter.ts`);
  writeFileSync(adapterFile, joined.source);
  writeFileSync(path.join(dir, `layer_1_external/adapters/${entity}Adapter.test.ts`), emittedTest);
  assert.equal(typecheckStrict(dir), '', joined.source);

  const loaded = await import(pathToFileURL(adapterFile).href) as { MechanicAdapter: new (ctx: unknown) => ContactAdapter };
  const data = createMemoryDataRuntime({ sandbox: true });
  const platform = createRequestContext(data, { sandbox: true });
  const ctx = createRequestContext(data, { sandbox: true, moduleId: moduleName });
  const adapter = new loaded.MechanicAdapter(ctx);
  const person = async (name: string, docId: string): Promise<string> =>
    (await platform.mdm.entity.create({ details: { subtype: 'Person', name, docType: 'Other', docId, countryCode: 'US' } })).mdmId;
  const status = (code: number) => (error: unknown): boolean => error instanceof AppError && error.statusCode === code;
  const titles = async (id: string): Promise<string[]> => (await adapter.read_byId(id))?.details.base.contacts.map(item => item.title) ?? [];
  const relations = async (id: string): Promise<string[]> =>
    ((await ctx.mdm.collection.relatedOfMany({ mdmIds: [id], type: 'HasContact' }))[id] ?? []).map(item => item.mdmId);
  const channelOf = async (id: string, title: string): Promise<string> => {
    const found = (await adapter.read_byId(id))?.details.base.contacts.find(item => item.title === title);
    assert.ok(found, title);
    return found.mdmId;
  };
  const version = async (id: string): Promise<number> => (await ctx.mdm.entity.get({ mdmId: id })).version;

  // No role: the platform would accept the contact, the adapter does not.
  const first = await person('Ana', 'T-1');
  await assert.rejects(adapter.link_contact(first, '+15550100'), status(404));
  await assert.rejects(adapter.unlink(first, first), status(404));
  assert.deepEqual(await relations(first), []);

  // Gives the role; the second time is 409 and the module block stays.
  const given = await adapter.assign_role(first, { specialty: 'brakes', night: true });
  assert.equal(given.id, first);
  const listed = await adapter.locate_byRole();
  assert.deepEqual(listed.map(item => [item.id, item.details.workshop]), [[first, { specialty: 'brakes', night: true }]]);
  await assert.rejects(adapter.assign_role(first, { specialty: 'engine' }), status(409));
  assert.deepEqual((await adapter.read_byId(first))?.details.workshop, { specialty: 'brakes', night: true });

  // A phone appears in the record; the same value again changes nothing.
  const linked = await adapter.link_contact(first, '+15550100');
  assert.deepEqual(linked.details.base.contacts.map(item => item.title), ['+15550100']);
  assert.deepEqual(await titles(first), ['+15550100']);
  const phone = await channelOf(first, '+15550100');
  const channel = await ctx.mdm.entity.get({ mdmId: phone });
  assert.equal((channel.details as { contactType?: string }).contactType, 'Phone');
  const settled = await version(first);
  await adapter.link_contact(first, '+15550100');
  assert.equal(await version(first), settled);
  assert.deepEqual(await titles(first), ['+15550100']);
  assert.deepEqual(await relations(first), [phone]);

  // The same phone on a second record is one channel.
  const second = await person('Bia', 'T-2');
  await adapter.assign_role(second, { specialty: 'paint' });
  await adapter.link_contact(second, '+15550100');
  assert.equal(await channelOf(second, '+15550100'), phone);

  // A second contact keeps the first; the type is the parameter, never read from the value.
  await adapter.link_contact(first, '+15550100', 'WhatsApp');
  const whatsapp = (await relations(first)).find(id => id !== phone);
  assert.ok(whatsapp);
  assert.equal(((await ctx.mdm.entity.get({ mdmId: whatsapp })).details as { contactType?: string }).contactType, 'WhatsApp');
  await adapter.unlink(first, whatsapp);
  await adapter.link_contact(first, '+1 (555) 0199');
  assert.deepEqual(await titles(first), ['+15550100', '+1 (555) 0199']);

  // Ending one of two, even when the platform holds it twice.
  await platform.mdm.entity.link({ fromId: first, toId: phone, type: 'HasContact' });
  assert.equal((await relations(first)).filter(id => id === phone).length, 2);
  await adapter.unlink(first, phone);
  assert.deepEqual(await titles(first), ['+1 (555) 0199']);
  assert.equal((await relations(first)).includes(phone), false);
  assert.deepEqual(await titles(second), ['+15550100']);
  const ended = await version(first);
  await adapter.unlink(first, phone);
  assert.equal(await version(first), ended);

  // An ended number registered again comes back once.
  await adapter.link_contact(first, '+15550100');
  assert.deepEqual(await titles(first), ['+1 (555) 0199', '+15550100']);
  assert.equal((await relations(first)).filter(id => id === phone).length, 1);

  // A record that already has a contact written outside the adapter keeps it.
  const third = await person('Caio', 'T-3');
  await adapter.assign_role(third, { specialty: 'tires' });
  const mail = await ctx.mdm.entity.create({ details: { subtype: 'ContactChannel', name: 'c@example.test', contactType: 'Email', value: 'c@example.test' } });
  await ctx.mdm.entity.link({ fromId: third, toId: mail.mdmId, type: 'HasContact' });
  await ctx.mdm.entity.update({ mdmId: third, expectedVersion: await version(third), patch: { contacts: [{ mdmId: mail.mdmId, title: 'c@example.test' }] } });
  await adapter.link_contact(third, '+15550111');
  assert.deepEqual(await titles(third), ['c@example.test', '+15550111']);

  // d1_559 s1b: two records in one call, one with three contacts and one with none; an ended contact stays out.
  const full = await person('Duda', 'T-4');
  const bare = await person('Enzo', 'T-5');
  await adapter.assign_role(full, { specialty: 'glass' });
  await adapter.assign_role(bare, { specialty: 'seats' });
  await adapter.link_contact(full, '+15550122');
  await adapter.link_contact(full, '+15550133', 'WhatsApp');
  await adapter.link_contact(full, 'd@example.test', 'Email');
  const read = async (ids: string[]): Promise<string[]> =>
    (await adapter.list_contacts(ids)).map(item => `${item.ownerId === full ? 'full' : 'other'} ${item.contactType} ${item.value}`).sort();
  const all = ['full Email d@example.test', 'full Phone +15550122', 'full WhatsApp +15550133'];
  assert.deepEqual(await read([full, bare]), all);
  assert.deepEqual(await read([bare]), []);
  assert.deepEqual(await read([]), []);
  const rows = await adapter.list_contacts([full]);
  assert.deepEqual(rows.map(item => item.mdmId).sort(), (await relations(full)).sort());
  // Held twice by the platform: one row.
  const ending = rows.find(item => item.contactType === 'WhatsApp')?.mdmId ?? '';
  await platform.mdm.entity.link({ fromId: full, toId: ending, type: 'HasContact' });
  assert.deepEqual(await read([full, bare]), all);
  await adapter.unlink(full, ending);
  assert.deepEqual(await read([full, bare]), ['full Email d@example.test', 'full Phone +15550122']);
  // The channel does not own the relationship.
  assert.deepEqual(await adapter.list_contacts([rows[0]?.mdmId ?? '']), []);
  console.log(joined.source.slice(joined.source.indexOf('  async list_contacts'), joined.source.indexOf('  async unlink')));
  rmSync(dir, { recursive: true, force: true });
});

interface ClinicianRow {
  id: string;
  version: number;
  details: {
    identification: { name: string; tags: string[] };
    care?: { category: string; active: boolean; loginEmail?: string };
  };
}

interface ClinicianAdapter {
  read_byId(mdmId: string): Promise<ClinicianRow | null>;
  locate_users(name?: string, status?: string, roleTag?: string, roleTagMode?: string): Promise<{ items: Array<ClinicianRow & { loginEmail?: string }> }>;
  assign_role(mdmId: string, fields: { category: string; active: boolean }): Promise<ClinicianRow>;
}

test('d1_561 s2: the translator reads a person without the role, and reads details.tags', async () => {
  const entity = 'Clinician';
  const moduleName = 'care';
  const role = 'care.Clinician';
  const project = 102099;
  const l4 = {
    entityId: entity,
    kind: 'role',
    subtype: 'Person',
    roleTag: role,
    capabilities: {
      'read.byId': 'Reads one clinician.',
      'locate.users': 'Chooses a clinician from the users; the login e-mail is read from the platform.',
      'edit.moduleNamespace': 'Gives the role to the chosen person, informs or corrects the category.',
    },
    record: {
      fields: {
        id: { type: 'uuid', required: true },
        version: { type: 'number', required: true },
        details: {
          type: 'object',
          required: true,
          fields: {
            identification: {
              type: 'object',
              fields: {
                name: { type: 'string', required: true },
                tags: { type: 'string', required: true, collection: true, filledBy: 'platform' },
              },
            },
            care: {
              type: 'object',
              fields: {
                category: { type: 'string', required: true },
                active: { type: 'boolean', required: true },
                loginEmail: { type: 'string', derived: true },
              },
            },
          },
        },
      },
    },
  };
  const l4Path = `l4/${moduleName}/ontology/${entity}.defs.ts`;
  const l4Text = `export const clinician = ${JSON.stringify(l4)} as const;\nexport default clinician;\n`;
  const domainFiles = buildDomain(project, moduleName, [{ path: l4Path, text: l4Text }]);
  const entityDef = domainFiles.find(file => file.path.endsWith(`/${entity}.defs.ts`));
  assert.ok(entityDef);
  const entityDefinition = parseDefObject(entityDef.content, entityDef.path) as { artifactId: string; data: DomainEntityData };
  const modelSource = emitDomainEntity({ project, moduleName, artifactId: entityDefinition.artifactId, data: entityDefinition.data, ontology: l4 });
  const stage = buildStagePorts(project, moduleName, [{ path: l4Path, text: l4Text }], domainFiles.map(file => ({ path: `l1/${moduleName}/${file.path}`, text: file.content })));
  const portDefFile = stage.files.find(file => file.path.endsWith(`/${entity}Port.defs.ts`));
  assert.ok(portDefFile);
  const portSource = emitStagePort(parseDefObject(portDefFile.content, portDefFile.path) as StagePortDefinition, project);
  const previousMls = (globalThis as { mls?: unknown }).mls;
  (globalThis as { mls: unknown }).mls = stageStudio(project, [
    { level: 4, folder: `${moduleName}/ontology`, shortName: entity, extension: '.defs.ts', content: l4Text },
    ...domainFiles.map(file => stageSeed(moduleName, 1, file.path, file.content)),
    ...stage.files.map(file => stageSeed(moduleName, 1, file.path, file.content)),
  ]);
  let adapterDef: L1AdapterDef;
  try {
    const persisted = await runPersistenceStage5({ project, moduleName, unitsDone: [] });
    const written = persisted.files.find(file => file.path.endsWith(`/${entity}Adapter.defs.ts`));
    assert.ok(written);
    adapterDef = parseDefObject(written.content, written.path) as L1AdapterDef;
  } finally {
    (globalThis as { mls?: unknown }).mls = previousMls;
  }
  const byName = (name: string): AdapterFunction => {
    const found = adapterDef.data.functions.find(fn => fn.function === name);
    assert.ok(found, name);
    return found;
  };
  const record = `${entity}Record`;
  const users = byName('locate_users');
  const edit = byName('edit_moduleNamespace');
  const bodies = new Map([
    ['read_byId', `${methodHead(byName('read_byId'), record)} {\n  const [found] = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  if (!found || !this.hasRole(found)) return null;\n  return this.fromMdm(found);\n}`],
    [users.function, `${methodHead(users, record)} {\n  const page = await this.ctx.mdm.identity.listUsers({ ...(name !== undefined ? { name } : {}), ...(status !== undefined ? { status } : {}), ...(roleTag !== undefined ? { roleTag } : {}), ...(roleTagMode !== undefined ? { roleTagMode } : {}) });\n  const reads = await this.ctx.mdm.collection.getMany({ mdmIds: page.items.map(item => item.mdmId) });\n  const items = await Promise.all(reads.map(async read => ({ ...this.fromMdm(read), loginEmail: (await this.ctx.mdm.identity.getLoginEmail(read.mdmId)) ?? undefined })));\n  return { items };\n}`],
    [edit.function, `${methodHead(edit, record)} {\n  const found = await this.ctx.mdm.entity.get({ mdmId });\n  this.assertRole(found);\n  return this.fromMdm(found);\n}`],
  ]);
  const joined = joinAdapter(adapterDef, bodies, project, new Map([[entity, portSource]]), new Map([[entity, modelSource]]));
  assert.ok('source' in joined);
  // The check on the derived field, with the two defs as the stages wrote them: the top of the record only where the return declares it.
  const derivedFields = [...derivedLeafNames(portDefFile.content), ...derivedEntityPaths(entityDef.content)];
  assert.ok(derivedFields.includes('details.care.loginEmail'), derivedFields.join(', '));
  assert.match(users.returns, /Row & \{ loginEmail\?: string \}/u);
  const check = (fn: AdapterFunction, body: string): string[] =>
    checkAdapterMethod(body, fn, allowedCalls('mdm'), record, methodCheckContext(adapterDef, fn), { derivedFields });
  assert.deepEqual(check(users, bodies.get(users.function) ?? ''), []);
  const atTop = `${methodHead(byName('read_byId'), record)} {\n  const [found] = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });\n  if (!found || !this.hasRole(found)) return null;\n  return { ...this.fromMdm(found), loginEmail: (await this.ctx.mdm.identity.getLoginEmail(found.mdmId)) ?? undefined };\n}`;
  assert.deepEqual(check(byName('read_byId'), atTop), ['derived field loginEmail must be at details.care.loginEmail of the returned record, not at the top']);
  assert.match(joined.source, /const extra_identification_tags = this\.mdmKey\(flat, 'tags'\);/u);
  assert.match(joined.source, /\.\.\.\(block_care === undefined \|\| block_care === null \? \{\} : \{ care: \{/u);

  const dir = mkdtempSync(path.join(tmpdir(), 'l1-without-role-'));
  for (const folder of ['layer_3_domain/entities', 'layer_2_application/ports', 'layer_1_external/adapters']) mkdirSync(path.join(dir, folder), { recursive: true });
  writeFileSync(path.join(dir, `layer_3_domain/entities/${entity}.ts`), modelSource);
  writeFileSync(path.join(dir, `layer_2_application/ports/${entity}Port.ts`), portSource);
  const adapterFile = path.join(dir, `layer_1_external/adapters/${entity}Adapter.ts`);
  writeFileSync(adapterFile, joined.source);
  assert.equal(typecheckStrict(dir), '', joined.source);

  const loaded = await import(pathToFileURL(adapterFile).href) as { ClinicianAdapter: new (ctx: unknown) => ClinicianAdapter };
  const data = createMemoryDataRuntime({ sandbox: true });
  const platform = createRequestContext(data, { sandbox: true });
  const ctx = createRequestContext(data, { sandbox: true, moduleId: moduleName });
  const adapter = new loaded.ClinicianAdapter(ctx);
  const userOf = async (name: string, docId: string, email: string): Promise<string> => {
    const { mdmId } = await platform.mdm.entity.create({ details: { subtype: 'Person', name, docType: 'Other', docId, countryCode: 'US' } });
    await data.mdmTag.insert({ record: { id: `${mdmId}:login`, entityType: 'MdmEntity', entityId: mdmId, tag: email, namespace: 'login', module: 'organization', createdBy: 'test', createdByType: 'system', createdAt: '2026-10-20T00:00:00.000Z' } });
    return mdmId;
  };

  // Without the role: listed with the login e-mail, without the module block; not returned by read_byId.
  const first = await userOf('Ana', 'C-1', 'ana@example.test');
  const before = (await adapter.locate_users(undefined, 'Active', role, 'without')).items;
  assert.deepEqual(before.map(item => [item.id, item.loginEmail, Object.hasOwn(item.details, 'care'), item.details.identification.tags]), [[first, 'ana@example.test', false, []]]);
  assert.equal(await adapter.read_byId(first), null);

  // Receives the role; read_byId returns it with the tags. d1_563: the code writes this read, so the e-mail is in the block.
  await adapter.assign_role(first, { category: 'doctor', active: true });
  const read = await adapter.read_byId(first);
  assert.deepEqual(read?.details.identification.tags, [role]);
  assert.deepEqual(read?.details.care, { category: 'doctor', active: true, loginEmail: 'ana@example.test' });

  // A block that is present and incomplete is still a shape error.
  const second = await userOf('Bia', 'C-2', 'bia@example.test');
  await ctx.mdm.entity.attachRole(second, role, { category: 'therapist' });
  await assert.rejects(adapter.read_byId(second), (error: unknown) => error instanceof AppError && error.code === 'MDM_RECORD_SHAPE' && /care\.active/u.test(error.message));
  rmSync(dir, { recursive: true, force: true });
});
