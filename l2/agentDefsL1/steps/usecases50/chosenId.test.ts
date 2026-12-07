/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/chosenId.test.ts" enhancement="_blank"/>

// d1_437: the create of a role that people are chosen into (locate.users, no register.*) reads the person by the `id` a route of the usecase brings. The signature of the domain has no `id` on a create,
// so the id enters the input from the contract of the route; a route that brings none leaves the gap of d1_435; the stored def keeps passing the fidelity check.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { coreUsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import type { D1UsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

setFacadePlatformKeysForTest(readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../mls-102034/l1/mdm/defs/platformDetailKeys.ts'),
  'utf8',
));

const ROUTE = 'tarefas.participants.addParticipant';

function contract(input: string): string {
  return [
    '/// <mls fileReference="_102047_/l2/tarefas/web/contracts/participants.defs.ts" enhancement="_blank"/>',
    '',
    '/** An organization user taking part in the task module, with their platform name and status and the two module marks. */',
    'export interface Participant {',
    '  id: string;',
    '  version: number;',
    '  details: { identification: { name: string }; tarefas: { aceitaTarefas: boolean; podeCriarTarefas: boolean } };',
    '}',
    '',
    'export interface ParticipantsContracts {',
    '  /**',
    '   * Purpose: Adds the chosen organization user as a participant of the task module with their marks.',
    '   * Input: id is the mdmId of the chosen organization user; the marks are the manager choice.',
    '   * Processing: Records the participant in the module namespace referencing the existing user by mdmId only; it registers nobody.',
    '   * Output: The new participant in its saved state.',
    '   */',
    `  '${ROUTE}': {`,
    "    kind: 'cmd';",
    "    writes: 'Membro.create';",
    `    input: ${input};`,
    '    output: { participant: Participant };',
    '    rules: [];',
    "    access: { actors: ['gestor']; grants: ['gestorParticipantes']; scope: 'organization' };",
    '  };',
    '}',
    '',
  ].join('\n');
}

function request(input: string): D1UsecaseRequest {
  const base = coreUsecaseRequest();
  return {
    ...base,
    usecases: [...base.usecases, { usecaseId: 'createMembro', entity: 'Membro', operation: 'create', routes: [ROUTE], defPath: 'l1/agendaClinica/layer_2_application/usecases/createMembro.defs.ts' }],
    entities: [...base.entities, {
      entityId: 'Membro',
      storageTarget: 'mdm',
      defPath: 'l1/agendaClinica/layer_3_domain/entities/membro.defs.ts',
      namespace: 'agendaClinica',
      fields: [{ name: 'id', type: 'uuid', derived: true }, { name: 'version', type: 'integer', derived: true, writePrecondition: true }, { name: 'details.agendaClinica.accepts', type: 'boolean', derived: false }],
      transitions: [],
      rules: [],
      enumerations: [],
      capabilities: ['locate.users', 'read.byId', 'edit.moduleNamespace'],
      platformFields: [],
    }],
    contracts: [...base.contracts, { pageId: 'participants', path: 'l2/tarefas/web/contracts/participants.defs.ts', source: contract(input) }],
  };
}

const errors = (build: ReturnType<typeof buildD1Usecases>) => build.problems.filter(problem => problem.severity === 'error' && problem.path === 'createMembro').map(problem => problem.code);
const mdmOf = (build: ReturnType<typeof buildD1Usecases>) => (build.emit.find(part => (part.definition.data as { usecaseId?: string }).usecaseId === 'createMembro')?.definition.data as { mdm?: { calls: Array<{ method: string; arguments: Array<{ name: string; origin: { kind: string; path?: string } }> }> } } | undefined)?.mdm;

void test('a route that brings the id: [get by that id, attachRole], and no gap', () => {
  const build = buildD1Usecases(request('{ id: string; details: { tarefas: { aceitaTarefas?: boolean } } }'));
  assert.deepEqual(errors(build), []);
  const mdm = mdmOf(build);
  assert.deepEqual(mdm?.calls.map(call => call.method), ['get', 'attachRole']);
  assert.deepEqual(mdm?.calls[0].arguments.map(arg => [arg.name, arg.origin.kind, arg.origin.path]), [['mdmId', 'contract', 'id']]);
});

void test('no route brings the id: the gap of d1_435 stays and no call is invented', () => {
  const build = buildD1Usecases(request('{ details: { tarefas: { aceitaTarefas?: boolean } } }'));
  assert.deepEqual(errors(build), ['MDM_ARGUMENT_UNBOUND', 'MDM_CAPABILITY_MISSING'], 'as the 427 s1b had it');
  assert.equal(mdmOf(build), undefined);
});

void test('a role with register.* is not given the attach plan', () => {
  const withRegister = request('{ id: string }');
  const entity = withRegister.entities.find(item => item.entityId === 'Membro')!;
  entity.capabilities = ['locate.users', 'read.byId', 'register.createOrAttach'];
  assert.equal((mdmOf(buildD1Usecases(withRegister))?.calls ?? []).some(call => call.method === 'attachRole'), false, 'the register branch is not the attach-a-user branch');
});

void test('the usecase with the id passes the fidelity check of its stored def (it binds again with the id the def says a route brought)', () => {
  const build = buildD1Usecases(request('{ id: string; details: { tarefas: { aceitaTarefas?: boolean } } }'));
  assert.equal(build.emit.some(part => (part.definition.data as { usecaseId?: string }).usecaseId === 'createMembro'), true);
  assert.deepEqual(build.problems.filter(problem => problem.severity === 'error'), []);
});
