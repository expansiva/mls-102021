/// <mls fileReference="_102021_/l2/agentDefsL1/steps/persistence40/gate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  D1_DEFINITION_SCHEMA,
  type D1PortMethod,
  type D1TableData,
} from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { fileKey, installStudio, seed } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { renderDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { D1_DOMAIN_VERSION, type D1DomainBuild } from '/_102021_/l2/agentDefsL1/steps/domain30/contracts.js';
import { buildD1Domain, type D1DomainRequest } from '/_102021_/l2/agentDefsL1/steps/domain30/gate.js';
import {
  bindingRoundTripIssues,
  fieldFromColumn,
  uncoveredMethods,
  type D1PersistenceRequest,
} from '/_102021_/l2/agentDefsL1/steps/persistence40/contracts.js';
import { applicationAdapterIssues, buildD1Persistence } from '/_102021_/l2/agentDefsL1/steps/persistence40/gate.js';
import { commitD1Persistence } from '/_102021_/l2/agentDefsL1/steps/persistence40/io.js';
import {
  MEASURED_TABLE_NAME,
  MEASURED_TABLE_REF,
  changeOrderEntity,
  noteEntity,
  roleEntity,
} from '/_102021_/l2/agentDefsL1/steps/persistence40/fixtures/cases.js';
import { lowerFirst, type D1InputArtifacts, type D1InputSnapshot, type D1SourceDigest } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { buildD1InputSnapshot } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { fileInfoFromDisplay, parseD1Source, sha256Text } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, '../input20/fixtures/head');
const MEASURED_DIR = path.join(HERE, '../../../../../mls-102046/l1/buildFlowFsm/layer_1_external/adapters/persistence');
const MODULE = 'agendaClinica';
const PROJECT = 102047;

function walk(dir: string, prefix: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(abs).isDirectory()) out.push(...walk(abs, rel));
    else out.push(rel);
  }
  return out;
}

function logical(rel: string): string {
  return rel.endsWith('.defs.txt') ? `${rel.slice(0, -4)}.ts` : rel;
}

async function loadHead(): Promise<D1InputArtifacts> {
  const sources: D1SourceDigest[] = [];
  const parsed = new Map<string, unknown>();
  for (const rel of walk(FIXTURE, '')) {
    const file = logical(rel);
    const text = readFileSync(path.join(FIXTURE, rel), 'utf8');
    const kind = file.endsWith('.defs.ts') ? 'defs' : 'json';
    const value = parseD1Source(text, kind);
    sources.push({
      path: file,
      sha256: await sha256Text(text),
      bytes: new TextEncoder().encode(text).length,
      schemaVersion: value && typeof value === 'object' && !Array.isArray(value) ? String((value as { schemaVersion?: string }).schemaVersion || '') : '',
      state: value ? 'present' : 'invalid',
    });
    parsed.set(file, value);
  }
  const journeys: Record<string, unknown> = {};
  const entities: Record<string, unknown> = {};
  for (const [file, value] of parsed) {
    if (file.includes('/journeys/') && !file.endsWith('/index.defs.ts')) journeys[path.basename(file, '.defs.ts')] = value;
    if (file.includes('/ontology/') && !file.endsWith('/index.defs.ts')) entities[path.basename(file, '.defs.ts')] = value;
  }
  const root = `l4/${MODULE}`;
  return {
    sources,
    module: parsed.get(`${root}/module.defs.ts`) ?? null,
    journeyIndex: parsed.get(`${root}/journeys/index.defs.ts`) ?? null,
    journeys,
    ontologyIndex: parsed.get(`${root}/ontology/index.defs.ts`) ?? null,
    entities,
    rules: parsed.get(`${root}/rules.defs.ts`) ?? null,
    workflows: parsed.get(`${root}/workflows.defs.ts`) ?? null,
    access: parsed.get(`${root}/access.defs.ts`) ?? null,
    integration: parsed.get(`${root}/integration.defs.ts`) ?? null,
    menu: parsed.get(`${root}/pool/l2/web/menu.json`) ?? null,
    needs: parsed.get(`${root}/pool/l1/web/needs.json`) ?? null,
    backend: parsed.get(`${root}/pool/l2/web/backend.json`) ?? null,
    effort: parsed.get(`${root}/pool/l2/web/effort.json`) ?? null,
    planner: parsed.get(`l4/${MODULE}/pool/l1/pipeline.json`) ?? null,
    contracts: {},
    presentDefs: [],
  };
}

function agendaDomain(artifacts: D1InputArtifacts, snapshot: D1InputSnapshot): D1DomainBuild {
  const request: D1DomainRequest = {
    project: PROJECT,
    moduleName: MODULE,
    selection: {
      entities: snapshot.selection.entities,
      tables: snapshot.selection.tables.map(table => ({ tableId: table.tableId, entity: table.entity })),
      files: snapshot.files.map(file => ({
        artifactType: file.artifactType,
        identity: file.identity,
        defPath: file.defPath,
        action: file.action,
      })),
    },
    entities: artifacts.entities,
    ontologyIndex: artifacts.ontologyIndex,
    rules: artifacts.rules,
    catalogs: {},
  };
  return buildD1Domain(request);
}

function agendaRequest(artifacts: D1InputArtifacts, snapshot: D1InputSnapshot, domain: D1DomainBuild): D1PersistenceRequest {
  return {
    project: PROJECT,
    moduleName: MODULE,
    selection: {
      ports: snapshot.selection.ports.map(port => ({ portId: port.portId, entity: port.entity, status: port.status })),
      tables: snapshot.selection.tables.map(table => ({ tableId: table.tableId, entity: table.entity, status: table.status })),
      usecases: snapshot.selection.usecases.map(usecase => ({
        usecaseId: usecase.usecaseId,
        entity: usecase.entity,
        operation: usecase.operation,
        status: usecase.status,
      })),
      files: snapshot.files.map(file => ({
        artifactType: file.artifactType,
        identity: file.identity,
        defPath: file.defPath,
        action: file.action,
      })),
    },
    domain,
    entities: artifacts.entities,
    preservedPorts: {},
    physicalCitations: {},
    catalogsRead: [],
  };
}

function codes(build: { problems: Array<{ severity: string; code: string }> }, severity: 'error' | 'review'): string[] {
  return build.problems.filter(problem => problem.severity === severity).map(problem => problem.code);
}

interface Planned {
  moduleName: string;
  entityId: string;
  tableId: string;
  portId: string;
  entities: Record<string, unknown>;
  storageTarget?: string;
  uniqueKeys?: string[][];
  operations?: string[];
  portAction?: string;
  citations?: string[];
  preserved?: unknown;
  catalogsRead?: string[];
}

function planned(input: Planned): D1PersistenceRequest {
  const moduleName = input.moduleName;
  const token = lowerFirst(input.entityId);
  const domainPath = `l1/${moduleName}/layer_3_domain/entities/${token}.defs.ts`;
  const portPath = `l1/${moduleName}/layer_2_application/ports/${token}Repository.defs.ts`;
  const tablePath = `l1/${moduleName}/layer_1_external/adapters/persistence/${input.tableId}.defs.ts`;
  const adapterPath = `l1/${moduleName}/layer_1_external/adapters/persistence/${token}RepositoryAdapter.defs.ts`;
  const operations = input.operations || ['create'];
  const domain: D1DomainBuild = {
    schemaVersion: D1_DOMAIN_VERSION,
    project: PROJECT,
    moduleName,
    llmCalls: 0,
    ok: true,
    entities: [{
      entityId: input.entityId,
      action: 'create',
      defPath: domainPath,
      storageTarget: input.storageTarget || 'moduleDatabase',
      emitsLocalPersistence: false,
      derivedInitial: null,
      uniqueKeys: input.uniqueKeys || [],
      enumerations: [],
      rules: [],
      definition: null,
    }],
    valueObjects: [],
    problems: [],
    normalizations: [],
    preserved: [],
    removed: [],
    emit: [],
  };
  return {
    project: PROJECT,
    moduleName,
    selection: {
      ports: [{ portId: input.portId, entity: input.entityId, status: 'toCreate' }],
      tables: [{ tableId: input.tableId, entity: input.entityId, status: 'toCreate' }],
      usecases: operations.map(operation => ({
        usecaseId: `${operation}${input.entityId}`,
        entity: input.entityId,
        operation,
        status: 'toCreate',
      })),
      files: [
        { artifactType: 'domainEntity', identity: input.entityId, defPath: domainPath, action: 'create' },
        { artifactType: 'repositoryPort', identity: input.portId, defPath: portPath, action: input.portAction || 'create' },
        { artifactType: 'table', identity: input.tableId, defPath: tablePath, action: 'create' },
        { artifactType: 'repositoryAdapter', identity: input.portId, defPath: adapterPath, action: 'create' },
      ],
    },
    domain,
    entities: input.entities,
    preservedPorts: input.preserved ? { [portPath]: input.preserved } : {},
    physicalCitations: input.citations ? { [input.entityId]: input.citations } : {},
    catalogsRead: input.catalogsRead || [],
  };
}

function portBytes(entityId: string, portId: string, methods: D1PortMethod[]): unknown {
  return {
    schemaVersion: D1_DEFINITION_SCHEMA,
    artifactType: 'repositoryPort',
    artifactId: portId,
    moduleName: 'sampleModule',
    data: { entityId, interfaceName: portId, methods },
  };
}

void test('Consulta emits one port, one table and one adapter', { skip: 'frozen agendaClinica plan predates transitionRef (d1_53)' }, async () => {
  const artifacts = await loadHead();
  const snapshot = buildD1InputSnapshot({ project: PROJECT, moduleName: MODULE }, artifacts, null);
  const domain = agendaDomain(artifacts, snapshot);
  assert.equal(domain.ok, true, JSON.stringify(domain.problems.filter(problem => problem.severity === 'error')));
  const request = agendaRequest(artifacts, snapshot, domain);
  const first = buildD1Persistence(request);
  const second = buildD1Persistence(request);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(first.llmCalls, 0);
  assert.equal(first.ok, true, JSON.stringify(first.problems.filter(problem => problem.severity === 'error')));
  assert.equal(first.ports.length, 1);
  assert.equal(first.tables.length, 1);
  assert.equal(first.adapters.length, 1);
  assert.equal(first.emit.length, 3);
  assert.deepEqual(first.emit.map(part => part.definition.artifactType).sort(), ['repositoryAdapter', 'repositoryPort', 'table']);
  assert.equal(first.emit.some(part => part.definition.artifactType === 'persistenceSeeds' || part.definition.artifactType === 'repositoryRegistration'), false);
  assert.equal(first.normalizations.some(item => item.code === 'OUT_OF_STEP'), true);

  const table = first.tables[0].definition!.data as unknown as D1TableData;
  assert.equal(first.tables[0].definition!.artifactId, 'consulta');
  assert.equal(first.tables[0].definition!.artifactId, table.tableId);
  assert.equal(table.tableId, 'consulta');
  assert.equal(table.entityId, 'Consulta');
  assert.equal(table.physicalName, 'agendaClinica_consulta');
  assert.deepEqual(table.primaryKey, ['id']);
  assert.deepEqual(table.uniqueKeys, [['professionalId', 'scheduledAt']]);
  assert.deepEqual(table.indexes.filter(index => index.unique).map(index => index.columns), [['professionalId', 'scheduledAt']]);
  assert.equal(table.physicalName.includes('consultas'), false);
  assert.equal(JSON.stringify(table).includes('professional_id'), false);

  const port = first.ports[0];
  const adapter = first.adapters[0];
  assert.deepEqual(port.methods.map(method => method.name), ['create', 'list', 'transition']);
  assert.deepEqual(adapter.methods.map(method => method.name), port.methods.map(method => method.name));
  assert.deepEqual(uncoveredMethods(port.methods.map(method => method.name), adapter.methods.map(method => method.name)), []);
  assert.equal(adapter.tableId, 'consulta');
  assert.notEqual(adapter.tableId, table.physicalName);
  assert.deepEqual(bindingRoundTripIssues(adapter.bindings), []);

  const version = adapter.bindings.find(binding => binding.field === 'version');
  const note = adapter.bindings.find(binding => binding.field === 'details.attendanceNote');
  const id = adapter.bindings.find(binding => binding.field === 'id');
  assert.equal(version?.column, 'json:version');
  assert.equal(version?.nullable, false);
  assert.equal(fieldFromColumn(version?.column || ''), 'version');
  assert.equal(note?.column, 'json:details.attendanceNote');
  assert.equal(note?.nullable, true);
  assert.equal(fieldFromColumn(note?.column || ''), 'details.attendanceNote');
  assert.equal(id?.column, 'id');
  assert.equal(id?.nullable, false);
  assert.equal(id?.placement, 'column');

  const statusEnum = first.enumerations.find(item => item.entityId === 'Consulta' && item.path === 'status');
  const subtype = first.enumerations.find(item => item.entityId === 'Paciente' && item.path === 'details.identification.subtype');
  assert.equal(first.enumerations.every(item => item.consumed === false), true);
  assert.ok(statusEnum);
  assert.equal(statusEnum?.source, 'domain30.enumerations');
  assert.deepEqual(subtype?.values, ['Person']);
  assert.equal(first.uniqueKeys.find(item => item.entityId === 'Consulta')?.consumed, true);
  assert.equal(first.uniqueKeys.find(item => item.entityId === 'Consulta')?.placedOn, 'table.data.uniqueKeys');
  assert.equal(first.ports.some(item => item.entityId !== 'Consulta'), false);
  assert.equal(first.tables.some(item => item.entityId !== 'Consulta'), false);

  const portEmit = first.emit.find(part => part.definition.artifactType === 'repositoryPort');
  assert.ok(portEmit);
  assert.deepEqual(applicationAdapterIssues(portEmit.pipeline[0]), []);
  const rendered = renderDefinition(portEmit.definition, portEmit.pipeline[0]?.defPath || '');
  assert.equal('issues' in rendered, false);
  if (!('issues' in rendered)) {
    assert.equal(rendered.source.includes('import '), false);
    assert.equal(rendered.source.includes('RepositoryAdapter'), false);
    assert.equal(rendered.source.includes('agentChangeBackend'), false);
  }
});

void test('a missing adapter method is visible to the coverage check', () => {
  assert.deepEqual(uncoveredMethods(['create', 'list'], ['create']), ['list']);
});

void test('change_order does not bind to change_orders', () => {
  const tableText = readFileSync(path.join(MEASURED_DIR, 'changeOrder.defs.ts'), 'utf8');
  const adapterText = readFileSync(path.join(MEASURED_DIR, 'changeOrderRepositoryAdapter.defs.ts'), 'utf8');
  assert.equal(tableText.includes(`"tableName": "${MEASURED_TABLE_NAME}"`), true);
  assert.equal(adapterText.includes(`"tableRef": "${MEASURED_TABLE_REF}"`), true);
  assert.notEqual(MEASURED_TABLE_NAME, MEASURED_TABLE_REF);

  const refused = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'ChangeOrder',
    tableId: 'changeOrder',
    portId: 'ChangeOrderRepository',
    entities: changeOrderEntity,
    citations: [MEASURED_TABLE_REF],
  }));
  assert.equal(refused.ok, false);
  assert.equal(refused.emit.length, 0);
  assert.equal(codes(refused, 'error').includes('DIVERGENT_BINDING'), true);
  for (const problem of refused.problems) {
    assert.equal(problem.message.includes('agentChangeBackend'), false);
    assert.equal(problem.message.includes('agentCb'), false);
  }

  const kept = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'ChangeOrder',
    tableId: 'changeOrder',
    portId: 'ChangeOrderRepository',
    entities: changeOrderEntity,
  }));
  assert.equal(kept.ok, true, JSON.stringify(kept.problems));
  const table = kept.tables[0].definition!.data as unknown as D1TableData;
  assert.equal(table.physicalName, MEASURED_TABLE_NAME);
  assert.equal(kept.adapters[0].tableId, 'changeOrder');
  assert.equal(JSON.stringify(kept.emit).includes(MEASURED_TABLE_REF), false);
});

void test('a get usecase gives the port get(id) returning the entity', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: noteEntity,
    operations: ['get', 'create', 'list'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  assert.equal(codes(build, 'error').includes('OPERATION_UNKNOWN'), false);
  const port = build.ports[0];
  assert.deepEqual(port.methods.map(method => method.name), ['create', 'list', 'get']);
  assert.deepEqual(port.methods.find(method => method.name === 'get'), { name: 'get', params: ['id'], returns: 'Note' });
  assert.deepEqual(build.adapters[0].methods.map(method => method.name), port.methods.map(method => method.name));
});

void test('a preserved port stays put, one that lacks an operation grows, and an incompatible one is diagnosed', async () => {
  const create: D1PortMethod = { name: 'create', params: ['Note'], returns: 'Note' };
  const list: D1PortMethod = { name: 'list', params: ['NoteFilter'], returns: 'Note[]' };
  const portPath = 'l1/sampleModule/layer_2_application/ports/noteRepository.defs.ts';
  const broken = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: noteEntity,
    operations: ['create', 'list'],
    portAction: 'preserve',
    preserved: portBytes('Note', 'NoteRepository', [create]),
  }));
  // d1_267: a preserved port that only lacks a planned operation is written again with the union; before, it was refused ("does not implement list").
  assert.equal(broken.ok, true, JSON.stringify(broken.problems));
  const grownPort = broken.emit.find(part => part.definition.artifactType === 'repositoryPort');
  assert.ok(grownPort, 'the port is emitted');
  assert.deepEqual((grownPort.definition.data.methods as D1PortMethod[]).map(method => method.name), ['create', 'list']);
  assert.equal(broken.ports[0].action, 'update');
  assert.deepEqual(broken.preserved.filter(path => path === portPath), []);
  assert.deepEqual(broken.normalizations.filter(item => item.code === 'PORT_METHODS_ADDED').map(item => item.detail), ['list']);
  // The methods the plan does not name stay in the port.
  const keeps = buildD1Persistence(planned({
    moduleName: 'sampleModule', entityId: 'Note', tableId: 'note', portId: 'NoteRepository', entities: noteEntity, operations: ['create', 'list'], portAction: 'preserve',
    preserved: portBytes('Note', 'NoteRepository', [{ name: 'delete', params: ['id'], returns: 'void' }, create]),
  }));
  assert.deepEqual((keeps.emit.find(part => part.definition.artifactType === 'repositoryPort')?.definition.data.methods as D1PortMethod[]).map(method => method.name), ['create', 'list', 'delete']);
  // A method of another signature, or bytes that cannot be read, is not grown: the port stays refused.
  const clash = buildD1Persistence(planned({
    moduleName: 'sampleModule', entityId: 'Note', tableId: 'note', portId: 'NoteRepository', entities: noteEntity, operations: ['create', 'list'], portAction: 'preserve',
    preserved: portBytes('Note', 'NoteRepository', [{ name: 'create', params: ['Other'], returns: 'Note' }]),
  }));
  assert.equal(clash.ok, false);
  assert.equal(clash.emit.length, 0);
  assert.equal(codes(clash, 'error').includes('PORT_INCOMPATIBLE'), true);
  const unreadable = buildD1Persistence(planned({
    moduleName: 'sampleModule', entityId: 'Note', tableId: 'note', portId: 'NoteRepository', entities: noteEntity, operations: ['create', 'list'], portAction: 'preserve',
    preserved: { unreadable: true },
  }));
  assert.equal(unreadable.ok, false);
  assert.equal(codes(unreadable, 'error').includes('PORT_BYTES_MISSING'), true);

  const host = installStudio(PROJECT);
  const info = fileInfoFromDisplay(PROJECT, portPath);
  assert.ok(info);
  seed(host, info, 'KEEP', 'frozen');
  const kept = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: noteEntity,
    operations: ['create', 'list'],
    portAction: 'preserve',
    preserved: portBytes('Note', 'NoteRepository', [create, list]),
  }));
  assert.equal(kept.ok, true, JSON.stringify(kept.problems));
  assert.equal(kept.emit.some(part => part.definition.artifactType === 'repositoryPort'), false);
  assert.deepEqual(kept.preserved, [portPath]);
  const version = kept.adapters[0].bindings.find(binding => binding.field === 'version');
  const note = kept.adapters[0].bindings.find(binding => binding.field === 'details.note');
  assert.equal(version?.column, 'json:version');
  assert.equal(fieldFromColumn(version?.column || ''), 'version');
  assert.equal(note?.nullable, true);
  assert.equal(fieldFromColumn(note?.column || ''), 'details.note');
  host.writes.length = 0;
  const committed = await commitD1Persistence(PROJECT, kept);
  assert.deepEqual(committed.issues, []);
  assert.equal(host.files[fileKey(info)]?.content, 'KEEP');
  assert.equal(host.files[fileKey(info)]?.updatedAt, 'frozen');
  assert.equal(committed.written.some(file => file.includes('noteRepository.defs')), false);
  assert.equal(committed.written.some(file => file.includes('/seeds.defs')), false);
  assert.equal(committed.written.some(file => file.includes('registerRepositories')), false);
});

void test('MDM, derived storage and an NS4 field list do not gain a local table', () => {
  const mdm = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'PersonRole',
    tableId: 'personRole',
    portId: 'PersonRoleRepository',
    entities: roleEntity,
    storageTarget: 'mdm',
  }));
  assert.equal(mdm.ok, false);
  assert.equal(mdm.emit.length, 0);
  assert.equal(codes(mdm, 'error').includes('MDM_LOCAL_TABLE'), true);
  assert.equal(codes(mdm, 'error').includes('MDM_LOCAL_PORT'), true);

  const derived = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Rollup',
    tableId: 'rollup',
    portId: 'RollupRepository',
    entities: {
      Rollup: {
        entityId: 'Rollup',
        kind: 'entity',
        storage: { target: 'derived' },
        record: { fields: { id: { type: 'uuid', derived: true } } },
      },
    },
    storageTarget: 'derived',
  }));
  assert.equal(codes(derived, 'error').includes('DERIVED_LOCAL_TABLE'), true);
  assert.equal(derived.emit.length, 0);

  const list = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Holder',
    tableId: 'holder',
    portId: 'HolderRepository',
    entities: {
      Holder: {
        entityId: 'Holder',
        kind: 'entity',
        storage: { target: 'moduleDatabase', table: 'sample_holder' },
        record: { fields: [{ fieldId: 'id', type: 'uuid' }] },
      },
    },
  }));
  assert.equal(codes(list, 'error').includes('RECORD_SHAPE'), true);
  assert.equal(list.emit.length, 0);
  assert.equal(JSON.stringify(list.emit).includes('fieldId'), false);
});

void test('an external catalog is read and not copied into a table', () => {
  const source = '/_102034_/l4/ontology/mdm.defs.ts';
  const body = {
    Doc: {
      entityId: 'Doc',
      kind: 'entity',
      source,
      storage: { target: 'external' },
      record: { fields: { id: { type: 'uuid' } } },
    },
  };
  const unread = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Doc',
    tableId: 'doc',
    portId: 'DocRepository',
    entities: body,
    storageTarget: 'external',
  }));
  assert.equal(codes(unread, 'error').includes('CATALOG_UNREAD'), true);
  assert.equal(codes(unread, 'error').includes('EXTERNAL_LOCAL_TABLE'), true);
  assert.equal(unread.emit.length, 0);

  const opened = buildD1Persistence({
    ...planned({
      moduleName: 'sampleModule',
      entityId: 'Doc',
      tableId: 'doc',
      portId: 'DocRepository',
      entities: body,
      storageTarget: 'external',
      catalogsRead: [source],
    }),
    selection: { ports: [], tables: [], usecases: [], files: [] },
  });
  assert.equal(opened.ok, true, JSON.stringify(opened.problems));
  assert.equal(opened.emit.length, 0);
  assert.equal(opened.normalizations.some(item => item.code === 'CATALOG_READ_ONLY' && item.path === source), true);
});

void test('a transition-only entity port also declares the list its M1 body loads the row by (t1_09 r3)', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: noteEntity,
    operations: ['transition'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  const port = build.ports[0];
  assert.deepEqual(port.methods.map(method => method.name).sort(), ['list', 'transition']);
  assert.deepEqual(build.adapters[0].methods.map(method => method.name), port.methods.map(method => method.name));
});

void test('a create-only entity with a unique key declares the list its M1 body checks the key by (t1_09 r3p6)', () => {
  const entities = {
    Note: {
      ...noteEntity.Note,
      uniqueKeys: [['code']],
      record: { fields: { ...noteEntity.Note.record.fields, code: { type: 'string', required: true } } },
    },
  };
  const build = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities,
    operations: ['create'],
    uniqueKeys: [['code']],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  const table = build.tables[0].definition!.data as unknown as D1TableData;
  assert.deepEqual(table.uniqueKeys, [['code']]);
  assert.deepEqual(build.ports[0].methods.map(method => method.name).sort(), ['create', 'list']);

  const plain = buildD1Persistence(planned({
    moduleName: 'sampleModule', entityId: 'Note', tableId: 'note', portId: 'NoteRepository', entities: noteEntity, operations: ['create'],
  }));
  assert.deepEqual(plain.ports[0].methods.map(method => method.name), ['create']);
});

void test('d1_221: the port of an entity its parent writes can create, though only a read of it is selected; any other port is as before', () => {
  const asked = {
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: noteEntity,
    operations: ['list', 'get'],
  };
  const before = buildD1Persistence(planned(asked));
  assert.deepEqual(before.ports[0].methods.map(method => method.name), ['list', 'get']);
  const recorded = buildD1Persistence({ ...planned(asked), recordedWithParent: ['Note'] });
  assert.equal(recorded.ok, true, JSON.stringify(recorded.problems));
  assert.deepEqual(recorded.ports[0].methods.map(method => method.name), ['create', 'list', 'get']);
  assert.deepEqual(recorded.adapters[0].methods.map(method => method.name), ['create', 'list', 'get']);
  const other = buildD1Persistence({ ...planned(asked), recordedWithParent: ['SomethingElse'] });
  assert.deepEqual(other.ports[0].methods.map(method => method.name), ['list', 'get']);
});

void test('d1_232: the port of an entity an arrival upserts by id has get; one found by a unique key (update brings list) and any other port are as before', () => {
  const asked = {
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: noteEntity,
    operations: ['create', 'update'],
  };
  const before = buildD1Persistence(planned(asked));
  assert.deepEqual(before.ports[0].methods.map(method => method.name), ['create', 'list', 'update']);
  const byId = buildD1Persistence({ ...planned(asked), findById: ['Note'] });
  assert.equal(byId.ok, true, JSON.stringify(byId.problems));
  assert.deepEqual(byId.ports[0].methods.map(method => method.name), ['create', 'list', 'get', 'update']);
  assert.deepEqual(byId.adapters[0].methods.map(method => method.name), ['create', 'list', 'get', 'update']);
  const other = buildD1Persistence({ ...planned(asked), findById: ['SomethingElse'] });
  assert.deepEqual(other.ports[0].methods.map(method => method.name), ['create', 'list', 'update']);
});

const messageEntity = {
  Message: {
    entityId: 'Message',
    kind: 'entity',
    writer: 'inbound',
    storage: { target: 'moduleDatabase', kind: 'timeSeries', table: 'telegram_message' },
    record: {
      fields: {
        id: { type: 'uuid', required: true, derived: true, indexed: true },
        text: { type: 'text', required: true },
      },
    },
  },
};

void test('d1_294: a written time series is a hypertable def that only appends', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: messageEntity,
    operations: ['create', 'list'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  const table = build.tables[0].definition!.data as D1TableData;
  assert.equal(table.timeSeries, true);
  assert.deepEqual(table.primaryKey, ['id', 'occurredAt']);
  assert.deepEqual(table.uniqueKeys, []);
  const names = build.adapters[0].methods.map(method => method.name);
  assert.deepEqual(names, ['create', 'list']);
  assert.equal(names.includes('update') || names.includes('delete'), false);
  assert.equal(build.adapters[0].bindings.some(binding => binding.field === 'occurredAt'), false);
});

void test('d1_294: a time series unique key without the time is an error; an update on a series is a review (d1_396 s5)', () => {
  const keyed = {
    Message: {
      ...messageEntity.Message,
      uniqueKeys: [['channelId', 'direction', 'telegramId']],
      record: {
        fields: {
          ...messageEntity.Message.record.fields,
          channelId: { type: 'text', required: true },
          direction: { type: 'text', required: true },
          telegramId: { type: 'text', required: true },
        },
      },
    },
  };
  const unique = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: keyed,
    uniqueKeys: [['channelId', 'direction', 'telegramId']],
    operations: ['create'],
  }));
  assert.equal(unique.ok, false);
  assert.equal(unique.problems.some(problem => problem.code === 'TIMESERIES_UNIQUE_KEY' && problem.path === 'Message'), true);
  assert.equal(unique.tables.length, 0);

  const update = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: messageEntity,
    operations: ['create', 'update', 'delete'],
  }));
  assert.equal(update.ok, true, JSON.stringify(update.problems));
  assert.equal(update.problems.some(problem => problem.code === 'TIMESERIES_APPEND_ONLY' && problem.severity === 'review'), true);
  assert.equal(update.tables.length, 1);

  const unread = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: {
      Message: { ...messageEntity.Message, writer: undefined },
    },
    operations: ['create'],
  }));
  assert.equal(unread.ok, true, JSON.stringify(unread.problems));
  const plain = unread.tables[0].definition!.data as D1TableData;
  assert.equal(plain.timeSeries, undefined);
  assert.deepEqual(plain.primaryKey, ['id']);
});

void test('d1_293: retentionDays on a written time series reaches the table def', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: {
      Message: {
        ...messageEntity.Message,
        storage: { ...messageEntity.Message.storage, retentionDays: 90 },
      },
    },
    operations: ['create', 'list'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  const table = build.tables[0].definition!.data as D1TableData;
  assert.equal(table.retentionDays, 90);
  assert.equal(table.timeSeries, true);
});

void test('d1_293: retentionDays on an entity that is not a written time series is a review and stays off the table (d1_396 s5)', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: {
      Note: {
        ...noteEntity.Note,
        storage: { ...noteEntity.Note.storage, retentionDays: 90 },
      },
    },
    operations: ['create'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  assert.equal(build.problems.some(problem => problem.code === 'RETENTION_NOT_SERIES' && problem.path === 'Note' && problem.severity === 'review'), true);
  assert.equal(build.tables.length, 1);
  assert.equal((build.tables[0].definition!.data as D1TableData).retentionDays, undefined);
});

void test('d1_293: retentionDays that is not an integer greater than 0 is a review and stays off the table (d1_396 s5)', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: {
      Message: {
        ...messageEntity.Message,
        storage: { ...messageEntity.Message.storage, retentionDays: 0 },
      },
    },
    operations: ['create'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  assert.equal(build.problems.some(problem => problem.code === 'RETENTION_DAYS' && problem.path === 'Message' && problem.severity === 'review'), true);
  assert.equal(build.tables.length, 1);
  assert.equal((build.tables[0].definition!.data as D1TableData).retentionDays, undefined);
});

const timedMessage = {
  Message: {
    ...messageEntity.Message,
    uniqueKeys: [['robotId', 'telegramId', 'sentAt']],
    storage: { ...messageEntity.Message.storage, timeField: 'sentAt' },
    record: {
      fields: {
        ...messageEntity.Message.record.fields,
        robotId: { type: 'text', required: true },
        telegramId: { type: 'text', required: true },
        sentAt: { type: 'timestamp', required: true },
        editedAt: { type: 'timestamp', required: false },
      },
    },
  },
};

void test('d1_295: a written series with timeField uses that field as the time column and unique index', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: timedMessage,
    uniqueKeys: [['robotId', 'telegramId', 'sentAt']],
    operations: ['create', 'list'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  const table = build.tables[0].definition!.data as D1TableData;
  assert.equal(table.timeField, 'sentAt');
  assert.equal(table.timeSeries, true);
  assert.deepEqual(table.primaryKey, ['id', 'sentAt']);
  assert.equal(table.primaryKey.includes('occurredAt'), false);
  assert.deepEqual(table.uniqueKeys, [['robotId', 'telegramId', 'sentAt']]);
  assert.deepEqual(table.indexes.filter(index => index.unique), [{
    name: 'telegram_message_robotId_telegramId_sentAt',
    columns: ['robotId', 'telegramId', 'sentAt'],
    unique: true,
  }]);
});

void test('d1_295: timeField that is missing, optional, or not a date and time is a review; the generated time column serves (d1_396 s5)', () => {
  const withField = (sentAt: Record<string, unknown> | undefined, timeField: unknown) => buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: {
      Message: {
        ...messageEntity.Message,
        storage: { ...messageEntity.Message.storage, timeField },
        record: {
          fields: {
            ...messageEntity.Message.record.fields,
            ...(sentAt ? { sentAt } : {}),
          },
        },
      },
    },
    operations: ['create'],
  }));
  const refused = (build: ReturnType<typeof withField>, part: string) => {
    assert.equal(build.ok, true, JSON.stringify(build.problems));
    assert.equal(build.problems.some(problem => problem.code === 'TIME_FIELD' && problem.severity === 'review' && problem.path === 'Message' && problem.message.includes(part)), true);
    const table = build.tables[0].definition!.data as D1TableData;
    assert.equal(table.timeField, undefined);
    assert.deepEqual(table.primaryKey, ['id', 'occurredAt']);
  };
  refused(withField(undefined, 'sentAt'), 'not a field');
  refused(withField({ type: 'timestamp', required: false }, 'sentAt'), 'not required');
  refused(withField({ type: 'text', required: true }, 'sentAt'), 'not a date and time');
  refused(withField({ type: 'date', required: true }, 'sentAt'), 'not a date and time');
});

void test('d1_295: timeField on an entity that is not a written time series is a review and stays off the table (d1_396 s5)', () => {
  const build = buildD1Persistence(planned({
    moduleName: 'sampleModule',
    entityId: 'Note',
    tableId: 'note',
    portId: 'NoteRepository',
    entities: {
      Note: {
        ...noteEntity.Note,
        storage: { ...noteEntity.Note.storage, timeField: 'sentAt' },
        record: {
          fields: {
            ...noteEntity.Note.record.fields,
            sentAt: { type: 'timestamp', required: true },
          },
        },
      },
    },
    operations: ['create'],
  }));
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  assert.equal(build.problems.some(problem => problem.code === 'TIME_NOT_SERIES' && problem.path === 'Note' && problem.severity === 'review'), true);
  assert.equal(build.tables.length, 1);
  assert.equal((build.tables[0].definition!.data as D1TableData).timeField, undefined);
});

void test('d1_295: a unique key that omits timeField is refused, and a series without timeField still requires occurredAt', () => {
  const missing = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: {
      Message: {
        ...timedMessage.Message,
        uniqueKeys: [['robotId', 'telegramId']],
      },
    },
    uniqueKeys: [['robotId', 'telegramId']],
    operations: ['create'],
  }));
  assert.equal(missing.ok, false);
  const refused = missing.problems.find(problem => problem.code === 'TIMESERIES_UNIQUE_KEY' && problem.path === 'Message');
  assert.equal(refused?.message.includes('sentAt'), true);
  assert.equal(refused?.message.includes('was not added'), true);

  const legacy = buildD1Persistence(planned({
    moduleName: 'telegram',
    entityId: 'Message',
    tableId: 'message',
    portId: 'MessageRepository',
    entities: {
      Message: {
        ...messageEntity.Message,
        uniqueKeys: [['channelId']],
        record: {
          fields: {
            ...messageEntity.Message.record.fields,
            channelId: { type: 'text', required: true },
          },
        },
      },
    },
    uniqueKeys: [['channelId']],
    operations: ['create'],
  }));
  const legacyProblem = legacy.problems.find(problem => problem.code === 'TIMESERIES_UNIQUE_KEY');
  assert.equal(legacyProblem?.message.includes('occurredAt'), true);
});
