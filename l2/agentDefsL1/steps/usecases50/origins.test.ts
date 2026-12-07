/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/origins.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { coreUsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import type { D1UsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

setFacadePlatformKeysForTest(readFileSync(
  '/Volumes/WagnerSSD1/collab/mls-base/mls-102034/l1/mdm/defs/platformDetailKeys.ts',
  'utf8',
));

function dataOf(request: D1UsecaseRequest, usecaseId: string): Record<string, unknown> {
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const found = build.emit.find(item => item.definition.artifactId === usecaseId);
  assert.ok(found, usecaseId);
  return { data: found.definition.data, dependencies: found.definition.dependencies };
}

void test('d1_413 s3: each origin kind, the related read, the MDM call, and a 1:N child', () => {
  const request = coreUsecaseRequest();
  const consulta = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  consulta.relationships = [
    { id: 'consultaItem', to: 'Item', cardinality: '1:N' },
    { id: 'consultaNota', to: 'Nota', cardinality: 'N:1' },
  ];
  consulta.fieldRefs = { personId: ['Paciente'] };
  request.entities.push({
    entityId: 'Item',
    storageTarget: 'moduleDatabase',
    defPath: 'l1/agendaClinica/layer_3_domain/entities/item.defs.ts',
    namespace: '',
    fields: [],
    transitions: [],
    rules: [],
    enumerations: [],
  });
  request.ports.push({
    portId: 'ItemRepository',
    entityId: 'Item',
    defPath: 'l1/agendaClinica/layer_2_application/ports/itemRepository.defs.ts',
    methods: ['list'],
  });
  request.usecases.push({
    usecaseId: 'listItem',
    entity: 'Item',
    operation: 'list',
    routes: [],
    defPath: 'l1/agendaClinica/layer_2_application/usecases/listItem.defs.ts',
  });
  request.childWriters = [
    { childId: 'Item', parentId: 'Consulta', relationshipId: 'consultaItem' },
    { childId: 'Nota', parentId: 'Consulta', relationshipId: 'consultaNota' },
  ];
  request.fieldOrigins = {
    'Consulta.note': 'input',
    'Consulta.ownerId': 'session',
    'Consulta.seq': 'computed',
    'Consulta.price': 'fromRelated:consultaItem.details.price',
    'Consulta.personId': 'resolve:register.createOrAttach',
    'Consulta.absent': 'not-a-choice',
  };
  const created = dataOf(request, 'createConsulta');
  const data = created.data as {
    origins: Array<Record<string, string>>;
    children: Array<Record<string, string>>;
    mdm?: { calls: Array<{ method: string; capabilities: string[] }> };
  };
  assert.deepEqual(data.origins, [
    { field: 'note', kind: 'input' },
    { field: 'ownerId', kind: 'session' },
    { field: 'personId', kind: 'resolve', capability: 'register.createOrAttach' },
    { field: 'price', kind: 'fromRelated', relationship: 'consultaItem', source: 'details.price' },
    { field: 'seq', kind: 'computed' },
  ]);
  assert.deepEqual(data.children, [{ childId: 'Item', relationshipId: 'consultaItem', cardinality: 'many' }]);
  assert.equal(created.dependencies.some(path => path.endsWith('usecases/listItem.defs.ts')), true);
  assert.equal(created.dependencies.some(path => path.endsWith('ports/itemRepository.defs.ts')), true);
  assert.equal(data.mdm?.calls.some(call => call.capabilities.includes('register.createOrAttach')), true);
  const listed = dataOf(request, 'listConsulta');
  assert.equal((listed.data as { origins?: unknown }).origins, undefined);
  assert.equal((listed.data as { children?: unknown }).children, undefined);
});

void test('d1_413 s3b: an update or a transition of the same entity does not record origins', () => {
  const request = coreUsecaseRequest();
  const consulta = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  consulta.relationships = [{ id: 'consultaItem', to: 'Item', cardinality: '1:N' }];
  request.childWriters = [{ childId: 'Item', parentId: 'Consulta', relationshipId: 'consultaItem' }];
  request.fieldOrigins = { 'Consulta.note': 'input', 'Consulta.ownerId': 'session' };
  request.usecases.push({
    usecaseId: 'updateConsulta',
    entity: 'Consulta',
    operation: 'update',
    routes: [],
    defPath: 'l1/agendaClinica/layer_2_application/usecases/updateConsulta.defs.ts',
  });
  const created = dataOf(request, 'createConsulta');
  assert.deepEqual((created.data as { origins: unknown }).origins, [
    { field: 'note', kind: 'input' },
    { field: 'ownerId', kind: 'session' },
  ]);
  const updated = dataOf(request, 'updateConsulta');
  assert.equal((updated.data as { origins?: unknown }).origins, undefined);
  assert.deepEqual((updated.data as { children: unknown }).children, [
    { childId: 'Item', relationshipId: 'consultaItem', cardinality: 'many' },
  ]);
  const moved = dataOf(request, 'confirmarConsulta');
  assert.equal((moved.data as { origins?: unknown }).origins, undefined);
});

void test('d1_413 s3: no fieldOrigins and no 1:N child leaves the create def as it is', () => {
  const plain = dataOf(coreUsecaseRequest(), 'createConsulta');
  const request = coreUsecaseRequest();
  const consulta = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  consulta.relationships = [{ id: 'consultaNota', to: 'Nota', cardinality: 'N:1' }];
  request.childWriters = [{ childId: 'Nota', parentId: 'Consulta', relationshipId: 'consultaNota' }];
  const same = dataOf(request, 'createConsulta');
  assert.deepEqual(same, plain);
});

void test('d1_432: a source two relationships away is the origin of the first relationship with the second in the source, and the usecase depends on both reads', () => {
  const request = coreUsecaseRequest();
  const consulta = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  consulta.relationships = [{ id: 'consultaItem', to: 'Item', cardinality: 'N:1' }];
  const bare = (entityId: string, file: string, relationships: Array<{ id: string; to: string; cardinality: string }>) => ({
    entityId,
    storageTarget: 'moduleDatabase' as const,
    defPath: `l1/agendaClinica/layer_3_domain/entities/${file}.defs.ts`,
    namespace: '',
    fields: [],
    transitions: [],
    rules: [],
    enumerations: [],
    relationships,
  });
  request.entities.push(bare('Item', 'item', [{ id: 'itemPlan', to: 'Plan', cardinality: 'N:1' }]), bare('Plan', 'plan', []));
  for (const [entityId, lower] of [['Item', 'item'], ['Plan', 'plan']] as const) {
    request.ports.push({ portId: `${entityId}Repository`, entityId, defPath: `l1/agendaClinica/layer_2_application/ports/${lower}Repository.defs.ts`, methods: ['list'] });
    request.usecases.push({ usecaseId: `list${entityId}`, entity: entityId, operation: 'list', routes: [], defPath: `l1/agendaClinica/layer_2_application/usecases/list${entityId}.defs.ts` });
  }
  request.fieldOrigins = { 'Consulta.price': 'fromRelated:consultaItem.itemPlan.details.price' };
  const created = dataOf(request, 'createConsulta');
  const origins = (created.data as { origins: Array<Record<string, string>> }).origins;
  assert.deepEqual(origins, [{ field: 'price', kind: 'fromRelated', relationship: 'consultaItem', source: 'itemPlan.details.price' }]);
  const dependencies = created.dependencies as string[];
  for (const name of ['usecases/listItem.defs.ts', 'usecases/listPlan.defs.ts', 'ports/itemRepository.defs.ts', 'ports/planRepository.defs.ts']) {
    assert.equal(dependencies.some(path => path.endsWith(name)), true, name);
  }
});
