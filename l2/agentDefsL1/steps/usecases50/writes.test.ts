/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/writes.test.ts" enhancement="_blank"/>

// d1_433: the def of a write usecase lists `writes` (its entity + what the L4 step of the operation lists in `affects` + its children) when the step adds a record the children do not name;
// the port of what it records is a dependency; a step only some steps of the operation list is not the usecase's.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { coreUsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { affectsOfOperation, type JourneyView } from '/_102021_/l2/agentDefsL1/steps/usecases50/context.js';
import { affectsField } from '/_102021_/l2/agentDefsL1/steps/usecases50/io.js';
import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import type { D1UsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

setFacadePlatformKeysForTest(readFileSync(
  new URL('../../../../../mls-102034/l1/mdm/defs/platformDetailKeys.ts', import.meta.url).pathname,
  'utf8',
));

const step = (entity: string, effect: string, affects: string[], transitionRef = '') => ({ stepId: `${entity}-${effect}`, kind: 'act', entity, effect, affects, transitionRef, description: '' });
const journey = (...steps: ReturnType<typeof step>[]): JourneyView => ({ journeyId: 'j', path: 'l4/m/journeys/j.defs.ts', actorRef: '', goal: '', steps });

void test('affects of the operation: the act steps of the entity with that effect all list it', () => {
  assert.deepEqual(affectsOfOperation([journey(step('Tarefa', 'create', ['ChecklistItem']))], 'Tarefa', 'create', ''), ['ChecklistItem']);
  assert.deepEqual(affectsOfOperation([journey(step('AgentTool', 'create', ['Mark']), step('AgentTool', 'create', []))], 'AgentTool', 'create', ''), [], 'one step of the operation does not list it: it is that step\'s');
  assert.deepEqual(affectsOfOperation([journey(step('Tarefa', 'create', ['Tarefa', 'X']))], 'Tarefa', 'create', ''), ['X'], 'the entity itself is not an extra');
  assert.deepEqual(affectsOfOperation([journey(step('Tarefa', 'transition', ['Log'], 'a'), step('Tarefa', 'transition', [], 'b'))], 'Tarefa', 'transition', 'a'), ['Log']);
  assert.deepEqual(affectsOfOperation([journey(step('Tarefa', 'update', ['Log']))], 'Tarefa', 'create', ''), [], 'another effect');
});

function withNote(affects: string[] | undefined, children = false): D1UsecaseRequest {
  const request = coreUsecaseRequest();
  const consulta = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  request.entities.push({ entityId: 'Nota', storageTarget: 'moduleDatabase', defPath: 'l1/agendaClinica/layer_3_domain/entities/nota.defs.ts', namespace: '', fields: [], transitions: [], rules: [], enumerations: [] });
  request.ports.push({ portId: 'NotaRepository', entityId: 'Nota', defPath: 'l1/agendaClinica/layer_2_application/ports/notaRepository.defs.ts', methods: ['create'] });
  if (children) {
    consulta.relationships = [{ id: 'consultaNota', to: 'Nota', cardinality: '1:N' }];
    request.childWriters = [{ childId: 'Nota', parentId: 'Consulta', relationshipId: 'consultaNota' }];
  }
  const create = request.usecases.find(item => item.usecaseId === 'createConsulta');
  assert.ok(create);
  if (affects) create.affects = affects;
  return request;
}

function dataAndDeps(request: D1UsecaseRequest) {
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const found = build.emit.find(item => item.definition.artifactId === 'createConsulta');
  assert.ok(found);
  return { data: found.definition.data as { writes?: string[]; children?: unknown }, dependencies: found.definition.dependencies as string[] };
}

void test('a step that adds a record the children do not name gives the def `writes`, and the port of the record is a dependency', () => {
  const { data, dependencies } = dataAndDeps(withNote(['Nota']));
  assert.deepEqual(data.writes, ['Consulta', 'Nota']);
  assert.equal(dependencies.some(path => path.endsWith('ports/notaRepository.defs.ts')), true);
});

void test('no affects, or an affects the children already name: no `writes` in the def', () => {
  assert.equal(dataAndDeps(withNote(undefined)).data.writes, undefined);
  const named = dataAndDeps(withNote(['Nota'], true));
  assert.equal(named.data.writes, undefined);
  assert.ok(named.data.children, 'the child stays in `children`');
});

void test('an update or a transition gets no affects in the selection (the route of the step writes it, d1_291): only a create does', () => {
  const journeys = [journey(step('Tarefa', 'create', ['ChecklistItem']), step('Tarefa', 'update', ['Log']), step('Tarefa', 'transition', ['Log'], 'a'))];
  assert.deepEqual(affectsField(journeys, { entity: 'Tarefa', operation: 'create' }), { affects: ['ChecklistItem'] });
  assert.deepEqual(affectsField(journeys, { entity: 'Tarefa', operation: 'update' }), {});
  assert.deepEqual(affectsField(journeys, { entity: 'Tarefa', operation: 'transition', transitionRef: 'a' }), {});
});
