/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/outputFollowsFk.test.ts" enhancement="_blank"/>

// d1_438: the only leaf of a nested object that is a `record` field of the parent (`responsavelId`, `to: ["Participante"]`) makes the object the entity it points at, through the relationship that holds the field;
// the one link between the owner and itself (`tarefaPai`) is no longer chosen in its place; a name that is a relationship of the parent whose other end is not the entity of the object is a gap, not a guess.

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseD2ContractV2 } from '/_102020_/l2/helpers/contractV2/render.js';
import { D1_GAP_NONE } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { applyResolutions, deriveRequest } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';

const ENTITIES = {
  Participante: { entityId: 'Participante', record: { fields: { id: { type: 'uuid' }, details: { type: 'object', fields: { identification: { type: 'object', fields: { name: { type: 'string' } } } } } } } },
  Tarefa: {
    entityId: 'Tarefa',
    record: { fields: { id: { type: 'uuid' }, titulo: { type: 'string' }, responsavelId: { type: 'record', to: ['Participante'] }, tarefaPaiId: { type: 'record', to: ['Tarefa'] } } },
    relationships: {
      responsavel: { relationshipId: 'tarefaResponsavel', to: 'Participante', via: 'Tarefa.responsavelId', cardinality: 'N:1', mode: 'fk' },
      tarefaPai: { relationshipId: 'tarefaPai', to: 'Tarefa', via: 'Tarefa.tarefaPaiId', cardinality: 'N:1', mode: 'fk' },
    },
  },
};

function contract(types: string, output: string): ReturnType<typeof parseD2ContractV2> {
  return parseD2ContractV2([
    '/// <mls fileReference="_102047_/l2/tarefas/web/contracts/task.defs.ts" enhancement="_blank"/>',
    '',
    types.split('\n').map(line => (line.startsWith('export interface') ? `/** A type of the page. */\n${line}` : line)).join('\n'),
    '',
    'export interface TaskContracts {',
    '  /**',
    '   * Purpose: Loads one task.',
    '   * Input: id is the task.',
    '   * Processing: Reads the task.',
    '   * Output: The task.',
    '   */',
    "  'tarefas.task.getTask': {",
    "    kind: 'qry';",
    '    input: { id: string };',
    `    output: ${output};`,
    '    rules: [];',
    "    access: { actors: ['a']; grants: ['g']; scope: 'organization' };",
    '  };',
    '}',
    '',
  ].join('\n'));
}

const NAME_GAP = 'output.task.responsavel.participante.details.identification.name';

function derive(def: ReturnType<typeof parseD2ContractV2>, answered: boolean) {
  const route = def.routes[0];
  const first = deriveRequest(route, def, ENTITIES);
  return answered ? applyResolutions({ route, definition: def, entities: ENTITIES }, [{ path: NAME_GAP, kind: 'fieldPath', choice: D1_GAP_NONE }]) : first;
}

const PERSON = [
  'export interface ResponsiblePerson {',
  '  responsavelId: string;',
  '  participante: {',
  '    details: {',
  '      identification: {',
  '        name: string;',
  '      };',
  '    };',
  '  };',
  '}',
  'export interface TaskRecord {',
  '  id: string;',
  '  titulo: string;',
  '  responsavel: ResponsiblePerson;',
  '}',
].join('\n');

void test('the fk leaf of a nested object leads to the entity it points at, through the relationship that holds it', () => {
  const derived = derive(contract(PERSON, '{ task: TaskRecord }'), true);
  const output = derived.outputs.find(item => item.key === 'task.responsavel');
  assert.deepEqual(output, { key: 'task.responsavel', entity: 'Participante', many: false, parent: 'task', relationship: 'tarefaResponsavel', computed: ['participante.details.identification.name'], mapped: [{ field: 'responsavelId', path: 'id' }] });
  assert.equal(derived.outputs.some(item => item.relationship === 'tarefaPai'), false, 'the parent task relationship is not chosen');
});

void test('an object that names a relationship to its own entity stays as it was', () => {
  const types = ['export interface TaskRecord {', '  id: string;', '  titulo: string;', '  tarefaPai: {', '    id: string;', '    titulo: string;', '  };', '}'].join('\n');
  const derived = derive(contract(types, '{ task: TaskRecord }'), false);
  const parent = derived.outputs.find(item => item.key === 'task.tarefaPai');
  assert.equal(parent?.entity, 'Tarefa');
  assert.equal(parent?.relationship, 'tarefaPai');
  assert.deepEqual(derived.unresolved.filter(item => item.kind === 'relationship'), []);
});

void test('a name that is a relationship of the parent leading elsewhere is a gap with its own code, and no relationship is chosen', () => {
  const types = ['export interface TaskLike {', '  id: string;', '  titulo: string;', '}', 'export interface TaskRecord {', '  id: string;', '  titulo: string;', '  responsavel: TaskLike;', '}'].join('\n');
  const derived = derive(contract(types, '{ task: TaskRecord }'), false);
  const output = derived.outputs.find(item => item.key === 'task.responsavel');
  assert.equal(output?.entity, 'Tarefa');
  assert.equal(output?.relationship, undefined);
  const gap = derived.unresolved.find(item => item.path === 'output.task.responsavel');
  assert.equal(gap?.code, 'OUTPUT_RELATION_UNRESOLVED');
  assert.deepEqual(gap?.candidates, [D1_GAP_NONE]);
  assert.match(gap?.reason ?? '', /tarefaResponsavel/u);
});
