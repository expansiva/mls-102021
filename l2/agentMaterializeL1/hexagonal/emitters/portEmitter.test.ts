/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/portEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { L1AdapterDef, L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { buildPort, type L1PortDef, type PortField } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { checkUsecaseAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/checkUsecase.js';
import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { handlerFor } from '/_102021_/l2/agentMaterializeL1/emitters/registry.js';
import { checkAdapterMethod, extractRuntimeSignatures, joinAdapter, methodCheckContext, methodHead } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { emitAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.js';
import { emitPort, emitStagePort, emitStagePortsIndex, materializePortFile, shouldWritePort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { StagePortDefinition, StagePortsIndex } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';

const INPUT = fileURLToPath(new URL('../../../agentDefsL1/fixtures/manutencaoFrota/input/l4/manutencaoFrota/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));

function parseDefs(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function fixtureEntities(): Record<string, unknown>[] {
  return readdirSync(path.join(INPUT, 'ontology'))
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .map(name => parseDefs(readFileSync(path.join(INPUT, 'ontology', name), 'utf8')));
}

function portsOfFixture(): L1PortDef[] {
  const integrationPath = path.join(INPUT, 'integration.defs.ts');
  const integration = parseDefs(readFileSync(integrationPath, 'utf8'));
  const entities = fixtureEntities();
  return readdirSync(path.join(INPUT, 'ontology'))
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .sort()
    .map(name => buildPort(MODULE, parseDefs(readFileSync(path.join(INPUT, 'ontology', name), 'utf8')), integration, {
      project: PROJECT,
      sourceFile: `l4/${MODULE}/ontology/${name}`,
      entities,
    }));
}

test('d1_472 s5a: no port function carries a platform block, and the call map file is gone', () => {
  const map = fileURLToPath(new URL(`../../../helpers/l1Defs/${'mdm' + 'Port' + 'Map'}.ts`, import.meta.url));
  assert.equal(existsSync(map), false);
  for (const port of portsOfFixture()) {
    for (const fn of port.data.functions) assert.equal('platform' in fn, false, `${port.artifactId}.${fn.function}`);
    const source = emitPort(port, PROJECT);
    assert.equal(/\bplatform\b/u.test(source), false, port.artifactId);
    assert.equal(/\bpromise\b/u.test(source), false, port.artifactId);
    assert.equal(/\bcalls\b/u.test(source), false, port.artifactId);
  }
});

test('l1Port is a known type and its structure handler calls no model', () => {
  const handler = handlerFor('l1Port', 'structure');
  assert.equal(handler?.artifactType, 'l1Port');
  assert.equal(handler?.needsLlm, false);
  assert.equal(handlerFor('l1Port', 'implement'), null);
});

test('a port file is written only when the defs file exists and the ts file does not', () => {
  assert.equal(shouldWritePort({ defsExists: true, tsExists: false }), true);
  assert.equal(shouldWritePort({ defsExists: true, tsExists: true }), false);
  assert.equal(shouldWritePort({ defsExists: false, tsExists: false }), false);
  const files = new Map<string, string>([['a.defs.ts', 'def']]);
  assert.equal(materializePortFile(files, 'a.defs.ts', 'first'), true);
  assert.equal(files.get('a.ts'), 'first');
  assert.equal(materializePortFile(files, 'a.defs.ts', 'second'), false);
  assert.equal(files.get('a.ts'), 'first');
  assert.equal(materializePortFile(files, 'missing.defs.ts', 'no'), false);
});

test('each fixture port compiles, names every function, and a second run writes nothing', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'port-emit-'));
  const tsc = path.join(MLS, 'node_modules/typescript/bin/tsc');
  try {
    const files = new Map<string, string>();
    for (const port of portsOfFixture()) {
      const defs = `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/${port.artifactId}.defs.ts`;
      const source = emitPort(port, PROJECT);
      files.set(defs, 'def');
      assert.equal(materializePortFile(files, defs, source), true, port.artifactId);
      for (const fn of port.data.functions) {
        assert.match(source, new RegExp(`\\b${fn.function}\\(`), `${port.artifactId} ${fn.function}`);
      }
      assert.match(source, new RegExp(`export interface ${port.artifactId}`));
      assert.equal(/\bplatform\b/u.test(source), false, port.artifactId);
      assert.equal(/\bpromise\b/u.test(source), false, port.artifactId);
      assert.equal(/\bcalls\b/u.test(source), false, port.artifactId);
      for (const fn of port.data.functions) assert.equal('platform' in fn, false, fn.function);
      assert.equal(source.includes('"details.'), false, port.artifactId);
      assert.match(source, /details: \{/u, port.artifactId);
      for (const fn of port.data.functions) {
        assert.match(source, new RegExp(`\\b${fn.function}\\([^)]*\\): Promise<`), `${port.artifactId} ${fn.function}`);
      }
      const file = path.join(dir, `${port.artifactId}.ts`);
      writeFileSync(file, source);
      assert.equal(materializePortFile(files, defs, 'again'), false, port.artifactId);
      assert.equal(files.get(defs.replace(/\.defs\.ts$/u, '.ts')), source);
    }
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
      compilerOptions: {
        strict: true, noEmit: true, target: 'ES2022', module: 'nodenext', moduleResolution: 'nodenext', skipLibCheck: true, baseUrl: MLS,
        paths: { [`/_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/*`]: [`${dir}/*`] },
      },
      include: ['*.ts'],
    }));
    const ordem = portsOfFixture().find(port => port.artifactId === 'OrdemManutencaoPort');
    assert.ok(ordem);
    const ordemSource = files.get(`_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/OrdemManutencaoPort.ts`) ?? '';
    assert.match(ordemSource, /field: "veiculoId" \| "planoManutencaoId"/u);
    assert.match(ordemSource, /read_mdmRecord\(veiculoId: string\): Promise<VeiculoRecord \| null>/u);
    assert.equal(ordemSource.includes('PlanoManutencaoRecord'), false);
    const abastecimento = files.get(`_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/AbastecimentoPort.ts`) ?? '';
    const plano = files.get(`_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/PlanoManutencaoPort.ts`) ?? '';
    assert.match(abastecimento, /import type \{ VeiculoRecord \} from '\/_102047_\/l1\/manutencaoFrota\/layer_2_application\/ports\/VeiculoPort\.js'/u);
    assert.match(abastecimento, /read_mdmRecord\(veiculoId: string\): Promise<VeiculoRecord \| null>/u);
    assert.match(plano, /read_mdmRecord\(veiculoId: string\): Promise<VeiculoRecord \| null>/u);
    assert.match(ordemSource, /limit\?: number/u);
    const searchNote = 'search columns are not structured in the L4';
    assert.equal(ordemSource.split(searchNote).length - 1, 1);
    assert.match(ordemSource, /locate_byText\(text: string\): Promise</u);
    assert.match(abastecimento, /orderBy\?: \{ field: "id" \| "veiculoId" \| "data"; direction: "asc" \| "desc" \}/u);
    assert.match(abastecimento, /locate_byColumn\([^)]*\): Promise<\{ items: AbastecimentoRecord\[\]; pageSize: number \}>/u);
    assert.match(ordemSource, /locate_byColumn\([^)]*\): Promise<\{ items: OrdemManutencaoRecord\[\]; pageSize: number \}>/u);
    const motorista = files.get(`_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/MotoristaPort.ts`) ?? '';
    assert.match(motorista, /locate_users\([^)]*roleTagMode\?: "with" \| "without"[^)]*\): Promise<\{ items: Array<MotoristaRecord & \{ loginEmail\?: string \}>; nextCursor\?: string \}>/u);
    for (const [name, source] of files) {
      if (name.endsWith('OrdemManutencaoPort.ts')) continue;
      assert.equal(source.includes(searchNote), false, name);
    }
    const sample = emitPort(syntheticPort(), PROJECT);
    assert.match(sample, /box: \{\n    inner\?: \{\n      note\?: string;\n    \};\n  \};/u);
    assert.match(sample, /amount: string;/u);
    assert.match(sample, /ownerId: string;/u);
    assert.match(sample, /kind: "A" \| "B";/u);
    assert.match(sample, /when: string;/u);
    assert.match(sample, /limit\?: number/u);
    assert.match(sample, /read_byId\(id: string, limit\?: number\): Promise<SampleRecord \| null>;/u);
    assert.equal(sample.includes('"details.'), false);
    writeFileSync(path.join(dir, 'SamplePort.ts'), sample);
    assert.match(abastecimento, /create\(record: Omit<AbastecimentoRecord, "id" \| "version">\)/u);
    assert.match(plano, /create\(record: Omit<PlanoManutencaoRecord, "id" \| "version">\)/u);
    assert.match(ordemSource, /custo\?: string \| null/u);
    assert.equal(ordemSource.includes('Partial<Omit'), false);
    const recordHead = ordemSource.slice(ordemSource.indexOf('export interface'), ordemSource.indexOf('\nexport interface', ordemSource.indexOf('export interface') + 1));
    assert.match(recordHead, /custo\?: string;/u);
    assert.equal(recordHead.includes('| null'), false);
    writeFileSync(path.join(dir, 'orderByString.ts'), [
      "import type { AbastecimentoPort } from './AbastecimentoPort.js';",
      'export function refuseStringOrder(port: AbastecimentoPort): void {',
      '  // @ts-expect-error orderBy is { field, direction }, not a string',
      "  port.locate_byColumn({}, 'id');",
      '}',
      '',
    ].join('\n'));
    writeFileSync(path.join(dir, 'derivedWrite.ts'), [
      "import type { OrdemManutencaoPort } from './OrdemManutencaoPort.js';",
      'export function refuseDerived(port: OrdemManutencaoPort): void {',
      '  // @ts-expect-error id and version are derived and are not part of the patch',
      '  port.update("x", { id: "x", version: 1 });',
      '}',
      '',
    ].join('\n'));
    execFileSync(process.execPath, [tsc, '-p', dir], { stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function field(name: string, type: string, required: boolean, extra?: Partial<PortField>): PortField {
  return { name, type, required, ...extra };
}

/** One of each platform scalar, plus a two-level object. Not a module from disk. */
function syntheticPort(): L1PortDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Port',
    artifactId: 'SamplePort',
    moduleName: 'sample',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Sample',
      family: 'tdm',
      entityType: 'row',
      source: 'l4/sample/ontology/Sample.defs.ts',
      record: {
        fields: [
          field('amount', 'money', true),
          field('ownerId', 'record', true, { to: ['Other'] }),
          field('kind', 'enum', true, { enum: ['A', 'B'] }),
          field('when', 'date', true),
          field('box', 'object', true),
          field('box.inner', 'object', false),
          field('box.inner.note', 'string', false),
        ],
      },
      functions: [
        {
          capability: 'read.byId',
          function: 'read_byId',
          description: 'Reads one row.',
          params: [
            { name: 'id', type: 'string' },
            { name: 'limit', type: 'number', optional: true, default: 20 },
          ],
          returns: 'Row | null',
        },
        {
          capability: 'listByForeignKey',
          function: 'listByForeignKey',
          description: 'Lists by one foreign key.',
          params: [
            { name: 'field', type: '"ownerId" | "kind"' },
            { name: 'value', type: 'string' },
          ],
          returns: 'Row[]',
        },
      ],
      notImplemented: [],
    },
  };
}

test('d1_472 s7r2: an unnamed platform edit writes nothing and says so in the JSDoc', () => {
  const port = buildPort('sample', {
    entityId: 'Gestor',
    kind: 'role',
    subtype: 'Person',
    capabilities: { 'edit.platformFields': 'Atualiza os dados mestres permitidos do gestor' },
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            identification: {
              type: 'object',
              fields: {
                name: { type: 'string', title: 'Nome' },
              },
            },
          },
        },
      },
    },
  });
  const fn = port.data.functions.find(item => item.function === 'edit_platformFields');
  assert.deepEqual(fn?.writes, []);
  assert.deepEqual(fn?.missingFromL4, ['platformFields']);
  assert.equal(fn?.params.find(param => param.name === 'patch')?.type, 'Record<string, never>');
  const source = emitPort(port, PROJECT);
  assert.match(source, /platform fields are not named in the L4/u);
  assert.match(source, /edit_platformFields\(mdmId: string, patch: Record<string, never>\): Promise<GestorRecord>/u);
});

test('d1_479 s1: an mdm details group with a required leaf is present; an optional group and a record stay optional', () => {
  const port = cratePort('mdm');
  const source = emitPort(port, 102099);
  assert.match(source, /stamp: \{\n {6}plate: string;\n {4}\};/u);
  assert.match(source, /memo\?: \{\n {6}note\?: string;\n {4}\};/u);
  assert.match(source, /base\?: Record<string, unknown>;/u);
  assert.equal(/stamp\?:/u.test(source), false);

  const table = emitPort(cratePort('tdm'), 102099);
  assert.match(table, /stamp\?: \{\n {6}plate: string;\n {4}\};/u);

  const usecase = [
    "import type { CrateRecord } from '../../layer_2_application/ports/CratePort.js';",
    'export function plateOf(registro: CrateRecord): string {',
    '  return registro.details.stamp.plate;',
    '}',
    '',
  ].join('\n');
  const compiled = compileUsecaseTree({
    project: 102099,
    moduleName: 'yard',
    usecaseRel: 'layer_2_application/usecases/PlateOf.ts',
    source: usecase,
    siblings: [{ rel: 'layer_2_application/ports/CratePort.ts', text: source }],
  });
  assert.equal(compiled, '');

  const read = port.data.functions[0];
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'CrateAdapter',
    moduleName: 'yard',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Crate',
      family: 'mdm',
      source: 'l4/yard/ontology/Crate.defs.ts',
      binding: { kind: 'mdm' },
      roleTag: 'yard.Crate',
      subtype: 'AssetGeneric',
      functions: [{
        capability: read.capability,
        function: read.function,
        params: read.params,
        returns: read.returns,
        catalog: read.description,
      }],
      fieldMap: [{ from: 'memo.note', to: 'memo.note', required: false, type: 'string' }],
    },
  };
  const head = methodHead(adapter.data.functions[0], 'CrateRecord');
  const body = `${head} {\n  const found = await this.ctx.mdm.entity.get({ mdmId: id });\n  if (!found) return null;\n  return this.fromMdm(found);\n}`;
  const joined = joinAdapter(adapter, new Map([[read.function, body]]), 102099, new Map([['Crate', source]]));
  assert.ok('source' in joined);
  assert.match(joined.source, /stamp: \{/u);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-crate-'));
  try {
    mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
    mkdirSync(path.join(dir, 'layer_1_external/adapters'), { recursive: true });
    writeFileSync(path.join(dir, 'layer_2_application/ports/CratePort.ts'), source);
    writeFileSync(path.join(dir, 'layer_1_external/adapters/CrateAdapter.ts'), joined.source);
    assert.equal(typecheckStrict(dir), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('d1_479 s2: a table update and delete take id; locate and count keep where', () => {
  const port = buildPort('yard', {
    entityId: 'Bin',
    class: 'table',
    capabilities: {
      update: 'Patches a bin.',
      delete: 'Removes a bin.',
      'locate.byColumn': 'Lists bins by a column.',
      count: 'Counts bins.',
    },
    record: {
      fields: {
        id: { type: 'uuid' },
        version: { type: 'number', required: true },
        title: { type: 'string', required: true },
      },
    },
  });
  const source = emitPort(port, 102099);
  assert.match(source, /update\(id: string, expectedVersion: number, patch:/u);
  assert.match(source, /delete\(id: string\): Promise<void>/u);
  assert.equal(/update\(where/u.test(source), false);
  assert.equal(/delete\(where/u.test(source), false);
  assert.match(source, /locate_byColumn\(where:/u);
  assert.match(source, /count\(where:/u);

  const functions = port.data.functions
    .filter(fn => fn.capability === 'update' || fn.capability === 'delete')
    .map(fn => ({
      capability: fn.capability,
      function: fn.function,
      params: fn.params,
      returns: fn.returns,
      catalog: fn.description,
      ...(fn.writes ? { writes: fn.writes } : {}),
    }));
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'BinAdapter',
    moduleName: 'yard',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Bin',
      family: 'tdm',
      source: 'l4/yard/ontology/Bin.defs.ts',
      binding: { kind: 'table', artifactId: 'BinTable' },
      functions,
    },
  };
  const allowed = extractRuntimeSignatures('tdm').allowed;
  const update = functions.find(fn => fn.capability === 'update');
  const deleted = functions.find(fn => fn.capability === 'delete');
  assert.ok(update && deleted);
  const updateHead = methodHead(update, 'BinRecord');
  const deleteHead = methodHead(deleted, 'BinRecord');
  const updateBody = `${updateHead} {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError('NOT_FOUND', 'missing', 404);\n  await this.repo.update({ where: { id, version: expectedVersion }, patch: this.tablePatch(existing, patch) });\n  return existing;\n}`;
  const deleteBody = `${deleteHead} {\n  const existing = await this.repo.findOne({ where: { id } });\n  if (!existing) throw new AppError('NOT_FOUND', 'missing', 404);\n  await this.repo.delete({ where: { id } });\n}`;
  assert.deepEqual(checkAdapterMethod(updateBody, update, allowed, 'BinRecord'), []);
  assert.deepEqual(checkAdapterMethod(deleteBody, deleted, allowed, 'BinRecord'), []);
  const empty = checkAdapterMethod(
    `${deleteHead} {\n  await this.repo.delete({ where: {} });\n}`,
    deleted,
    allowed,
    'BinRecord',
  );
  assert.ok(empty.some(item => item.includes('{ where: { id } }')), empty.join('\n'));
  const joined = joinAdapter(adapter, new Map([['update', updateBody], ['delete', deleteBody]]), 102099);
  assert.ok('source' in joined);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-bin-'));
  try {
    mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
    mkdirSync(path.join(dir, 'layer_1_external/persistence'), { recursive: true });
    mkdirSync(path.join(dir, 'layer_1_external/adapters'), { recursive: true });
    const implemented = source.split('\n').filter(line => !/^\s+(locate_byColumn|count)\(/u.test(line)).join('\n');
    writeFileSync(path.join(dir, 'layer_2_application/ports/BinPort.ts'), implemented);
    writeFileSync(path.join(dir, 'layer_1_external/persistence/BinTable.ts'), "export const tableDefinition = { tableName: 'bin' };\n");
    writeFileSync(path.join(dir, 'layer_1_external/adapters/BinAdapter.ts'), joined.source);
    assert.equal(typecheckStrict(dir), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const table: L1TableDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Table',
    artifactId: 'BinTable',
    moduleName: 'yard',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Bin',
      source: 'l4/yard/ontology/Bin.defs.ts',
      tableName: 'bin',
      columns: [
        { name: 'id', type: 'uuid', required: true },
        { name: 'title', type: 'text', required: true },
      ],
      primaryKey: ['id'],
      foreignKeys: [],
      indexes: [],
      uniqueKeys: [],
    },
  };
  const proofAdapter: L1AdapterDef = {
    ...adapter,
    data: {
      ...adapter.data,
      functions: port.data.functions.map(fn => ({
        capability: fn.capability,
        function: fn.function,
        params: fn.params,
        returns: fn.returns,
        catalog: fn.description,
        ...(fn.writes ? { writes: fn.writes } : {}),
      })),
    },
  };
  const proof = emitAdapterTest({ adapter: proofAdapter, table, fields: port.data.record.fields, project: 102099 });
  assert.match(proof, /adapter\.update\(input\.id,/u);
  assert.match(proof, /adapter\.delete\(input\.id\)/u);
  assert.match(proof, /adapter\.locate_byColumn\(\{ /u);
  assert.match(proof, /adapter\.count\(\{ /u);
});

test('d1_479 s3: locate.byTag emits locate_byRole() and the use case cannot pass the role as text', () => {
  const port = buildPort('yard', {
    entityId: 'Crate',
    kind: 'role',
    capabilities: { 'locate.byTag': 'Lists the crates of this role.' },
    record: {
      fields: {
        id: { type: 'string', required: true },
        version: { type: 'number', required: true },
        details: { type: 'object', required: true, fields: { memo: { type: 'object', required: false, fields: { note: { type: 'string', required: false } } } } },
      },
    },
  });
  const fn = port.data.functions.find(item => item.capability === 'locate.byTag');
  assert.ok(fn);
  assert.equal(fn.function, 'locate_byRole');
  assert.deepEqual(fn.params, []);
  const source = emitPort(port, 102099);
  assert.match(source, /locate_byRole\(\): Promise<CrateRecord\[\]>/u);
  assert.equal(source.includes('locate_byTag'), false);

  const adapterFn = {
    capability: fn.capability,
    function: fn.function,
    params: fn.params,
    returns: fn.returns,
    catalog: fn.description,
  };
  const adapter: L1AdapterDef = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'CrateAdapter',
    moduleName: 'yard',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Crate',
      family: 'mdm',
      source: 'l4/yard/ontology/Crate.defs.ts',
      binding: { kind: 'mdm' },
      roleTag: 'yard.Crate',
      subtype: 'AssetGeneric',
      functions: [adapterFn],
      fieldMap: [{ from: 'memo.note', to: 'note', required: false, type: 'string' }],
    },
  };
  const head = methodHead(adapterFn, 'CrateRecord');
  const body = `${head} {\n  const page = await this.ctx.mdm.collection.listByType({ type: 'yard.Crate', subtype: 'AssetGeneric', tags: ['yard.Crate'], page: 1 });\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: (page.items ?? []).map(item => item.mdmId) });\n  return rows.filter(item => this.hasRole(item)).map(item => this.fromMdm(item));\n}`;
  const allowed = extractRuntimeSignatures('mdm').allowed;
  const role = methodCheckContext(adapter, adapterFn);
  assert.deepEqual(checkAdapterMethod(body, adapterFn, allowed, 'CrateRecord', role), []);
  const namespace = checkAdapterMethod(
    `${head} {\n  throw new AppError('PLATFORM_NO_TAG_NAMESPACE', 'the platform has no tag namespace', 501);\n}`,
    adapterFn,
    allowed,
    'CrateRecord',
    role,
  );
  assert.ok(namespace.some(item => item.includes('PLATFORM_NO_TAG_NAMESPACE')), namespace.join('\n'));
  const joined = joinAdapter(adapter, new Map([['locate_byRole', body]]), 102099, new Map([['Crate', source]]));
  assert.ok('source' in joined);
  assert.equal(joined.source.includes('locate_byTag'), false);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-crate-role-'));
  try {
    mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
    mkdirSync(path.join(dir, 'layer_1_external/adapters'), { recursive: true });
    writeFileSync(path.join(dir, 'layer_2_application/ports/CratePort.ts'), source);
    writeFileSync(path.join(dir, 'layer_1_external/adapters/CrateAdapter.ts'), joined.source);
    assert.equal(typecheckStrict(dir), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const usecase = [
    "import type { CratePort, CrateRecord } from '../../layer_2_application/ports/CratePort.js';",
    'export async function listCrates(ports: { crate: CratePort }): Promise<CrateRecord[]> {',
    '  return ports.crate.locate_byRole();',
    '}',
    '',
  ].join('\n');
  assert.equal(compileUsecaseTree({
    project: 102099,
    moduleName: 'yard',
    usecaseRel: 'layer_2_application/usecases/ListCrates.ts',
    source: usecase,
    siblings: [{ rel: 'layer_2_application/ports/CratePort.ts', text: source }],
  }), '');
  const refused = [
    "import type { CratePort } from '../../layer_2_application/ports/CratePort.js';",
    'export function refuseRoleText(ports: { crate: CratePort }): void {',
    '  // @ts-expect-error locate_byRole takes no role text',
    "  void ports.crate.locate_byRole('yard.Crate');",
    '}',
    '',
  ].join('\n');
  assert.equal(compileUsecaseTree({
    project: 102099,
    moduleName: 'yard',
    usecaseRel: 'layer_2_application/usecases/RefuseRoleText.ts',
    source: refused,
    siblings: [{ rel: 'layer_2_application/ports/CratePort.ts', text: source }],
  }), '');

  const def = {
    reads: [{ entity: 'Crate', function: 'locate_byRole' }],
    writes: [],
    events: [],
    checks: [],
    output: {},
    computes: [],
  } as unknown as L1UsecaseDef;
  assert.deepEqual(checkUsecaseAnswer(def, { body: 'return ports.crate.locate_byRole();', helpers: '', unexplained: [] }), []);
  assert.match(
    checkUsecaseAnswer(def, { body: "return ports.crate.locate_byRole('yard.Crate');", helpers: '', unexplained: [] }).join('\n'),
    /locate_byRole\(\) takes no argument/,
  );

  const assembly = emitAssembly({
    moduleName: 'yard',
    project: 102099,
    entities: [{ entityId: 'Crate', family: 'mdm' }],
    grants: [],
    derived: [{
      entityId: 'Crate',
      fields: ['details.note'],
      portEntities: ['Crate'],
      functions: [{ name: 'locate_byRole', params: [], returns: 'Row[]', shape: 'list', nullable: false }],
    }],
  });
  assert.match(assembly, /locate_byRole: async \(\): Promise<CrateRecord\[\]> => fill\(await port\.locate_byRole\(\)\)/u);
});

function cratePort(family: 'mdm' | 'tdm'): L1PortDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Port',
    artifactId: 'CratePort',
    moduleName: 'yard',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Crate',
      family,
      entityType: family === 'mdm' ? 'AssetGeneric' : 'row',
      source: 'l4/yard/ontology/Crate.defs.ts',
      record: {
        fields: [
          field('id', 'string', true),
          field('version', 'number', true),
          field('details', 'object', true),
          field('details.stamp', 'object', false),
          field('details.stamp.plate', 'string', true),
          field('details.memo', 'object', false),
          field('details.memo.note', 'string', false),
          field('details.base', 'object', false),
        ],
      },
      functions: [{
        capability: 'read.byId',
        function: 'read_byId',
        description: 'Reads one crate.',
        params: [{ name: 'id', type: 'string' }],
        returns: 'Row | null',
      }],
      notImplemented: [],
    },
  };
}

test('d1_479 s4: the JSDoc keeps the business phrase and drops the middle of exactly three parts', () => {
  const port = cratePort('tdm');
  const fn = port.data.functions[0] as { description: string };
  const three = 'Lists crates · mdm.tag.findByTag on an index · for the yard clerk';
  fn.description = three;
  const source = emitPort(port, 102099);
  assert.match(source, /Lists crates · for the yard clerk/u);
  assert.equal(source.includes('mdm.tag.findByTag'), false);
  assert.equal(fn.description, three);
  fn.description = 'Lists crates · for the yard clerk';
  assert.match(emitPort(port, 102099), /Lists crates · for the yard clerk/u);
  fn.description = 'Lists crates for the yard clerk';
  assert.match(emitPort(port, 102099), /Lists crates for the yard clerk/u);
});

test('d1_494 s3: a stage port uses the sentence as JSDoc and Row is the M1 type; the old port still emits its record', () => {
  const project = 102096;
  const files = ticketDeskFiles(project);
  const portFile = files.find(file => file.shortName === 'TicketPort');
  const indexFile = files.find(file => file.shortName === 'Ports');
  assert.ok(portFile && indexFile);
  const port = parseDefObject(portFile.content, 'TicketPort.defs.ts') as StagePortDefinition;
  const index = parseDefObject(indexFile.content, 'Ports.defs.ts') as StagePortsIndex;
  const source = emitStagePort(port, project);
  assert.match(source, /Reads one ticket by id\./u);
  assert.match(source, /import type \{ Ticket \} from '\/_102096_\/l1\/ticketDesk\/layer_3_domain\/entities\/Ticket\.js'/u);
  assert.equal(source.includes("from '."), false);
  assert.match(source, /read_byId\(id: string\): Promise<Ticket \| null>;/u);
  assert.equal(source.includes('TicketRecord'), false);
  const ports = emitStagePortsIndex(index, project);
  assert.match(ports, /import type \{ TicketPort \} from '\/_102096_\/l1\/ticketDesk\/layer_2_application\/ports\/TicketPort\.js'/u);
  assert.match(ports, /ticket: TicketPort;/u);
  assert.match(ports, /transaction<T>\(cb: \(ports: Ports\) => Promise<T>\): Promise<T>;/u);
  const old = emitPort(syntheticPort(), project);
  assert.match(old, /export interface SampleRecord \{/u);
  assert.match(old, /Reads one row\./u);
  assert.match(old, /read_byId\(id: string, limit\?: number\): Promise<SampleRecord \| null>;/u);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-ports-'));
  try {
    mkdirSync(path.join(dir, 'layer_3_domain/entities'), { recursive: true });
    mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
    writeFileSync(path.join(dir, 'layer_3_domain/entities/Ticket.ts'), 'export type Ticket = { id: string; version: number; title: string };\n');
    writeFileSync(path.join(dir, 'layer_2_application/ports/TicketPort.ts'), source);
    writeFileSync(path.join(dir, 'layer_2_application/ports/Ports.ts'), ports);
    assert.equal(typecheckStrict(dir), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('d1_497 s11b: Ports carries one publisher per index event, and an empty index still has events', () => {
  const project = 102096;
  const files = ticketDeskFiles(project);
  const indexFile = files.find(file => file.shortName === 'Ports');
  assert.ok(indexFile);
  const index = parseDefObject(indexFile.content, 'Ports.defs.ts') as StagePortsIndex;
  const empty = emitStagePortsIndex(index, project);
  assert.match(empty, /readonly events: \{\};/u);
  assert.match(empty, /export const events = \[\n\] as const;/u);
  index.data.events = [
    { name: 'ticketOpened', on: 'Ticket.create', entity: 'Ticket' },
    { name: 'noteAdded', on: 'Ticket.update', entity: 'Note' },
  ];
  const source = emitStagePortsIndex(index, project);
  assert.match(source, /import type \{ Note \} from '\/_102096_\/l1\/ticketDesk\/layer_3_domain\/entities\/Note\.js'/u);
  assert.match(source, /import type \{ Ticket \} from '\/_102096_\/l1\/ticketDesk\/layer_3_domain\/entities\/Ticket\.js'/u);
  assert.match(source, /readonly events: \{\n    ticketOpened\(payload: Ticket\): Promise<\{ eventId: string \}>;\n    noteAdded\(payload: Note\): Promise<\{ eventId: string \}>;\n  \};/u);
  assert.match(source, /\{ name: "ticketOpened", on: "Ticket\.create", entity: "Ticket" \},/u);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-ports-events-'));
  try {
    mkdirSync(path.join(dir, 'layer_3_domain/entities'), { recursive: true });
    mkdirSync(path.join(dir, 'layer_2_application/ports'), { recursive: true });
    writeFileSync(path.join(dir, 'layer_3_domain/entities/Ticket.ts'), 'export type Ticket = { id: string };\n');
    writeFileSync(path.join(dir, 'layer_3_domain/entities/Note.ts'), 'export type Note = { id: string };\n');
    writeFileSync(path.join(dir, 'layer_2_application/ports/TicketPort.ts'), "import type { Ticket } from '../../layer_3_domain/entities/Ticket.js';\nexport interface TicketPort { read_byId(id: string): Promise<Ticket | null>; }\n");
    writeFileSync(path.join(dir, 'layer_2_application/ports/Ports.ts'), source);
    assert.equal(typecheckStrict(dir), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
