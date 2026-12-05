/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/mdmContactOwner.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { readStoredMdm } from '/_102021_/l2/agentDefsL1/steps/usecases50/fidelity.js';
import { coreUsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { bindMdm, mdmContactOwnerProblems, setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import type { D1MdmPlannedCall } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

setFacadePlatformKeysForTest(readFileSync(
  '/Volumes/WagnerSSD1/collab/mls-base/mls-102034/l1/mdm/defs/platformDetailKeys.ts',
  'utf8',
));

const ROLE = {
  entityId: 'Person',
  namespace: 'mod',
  capabilities: ['register.createOrAttach', 'locate.byContact', 'link.contact'],
  selected: ['register.createOrAttach'],
  platformFields: ['details.identification.name'],
  inputFields: [] as Array<{ path: string; optional: boolean; writePrecondition: boolean }>,
  outputFields: [] as Array<{ path: string }>,
  operation: 'create',
};

void test('d1_414 s2g1: findByContact returns the channel and the person is the owner', () => {
  const bound = bindMdm({
    ...ROLE,
    roleSubtype: 'Person',
    argumentChoices: [
      { path: 'email', choice: 'contact:email' },
      { path: 'name', choice: 'name' },
    ],
  });
  const find = bound.calls.find(call => call.id === 'findContact');
  const person = bound.calls.find(call => call.id === 'createPerson');
  const channel = bound.calls.find(call => call.id === 'createContact');
  const link = bound.calls.find(call => call.id === 'linkContact');
  const attach = bound.calls.find(call => call.id === 'attachRole');
  assert.ok(find && person && channel && link && attach);
  assert.ok(find.result.includes('mdmId'));
  assert.ok(find.result.includes('owners'));
  assert.ok(find.result.includes('owner'));
  assert.deepEqual(person.when, [
    { kind: 'prior', call: 'findContact', path: 'owner', present: false },
    { kind: 'prior', call: 'findContact', path: 'owners', count: 'many', present: false },
  ]);
  assert.deepEqual(channel.when, [{ kind: 'prior', call: 'findContact', path: 'mdmId', present: false }]);
  assert.deepEqual(link.when, [{ kind: 'prior', call: 'createPerson', path: 'mdmId', present: true }]);
  assert.deepEqual(link.arguments.find(arg => arg.name === 'fromId')?.origin.calls, ['createPerson']);
  assert.deepEqual(link.arguments.find(arg => arg.name === 'toId')?.origin.calls, ['findContact', 'createContact']);
  assert.deepEqual(attach.arguments.find(arg => arg.name === 'mdmId')?.origin.sources, [
    { call: 'findContact', path: 'owner' },
    { call: 'createPerson', path: 'mdmId' },
  ]);
  assert.equal(bound.refusals?.[0]?.code, 'CONTACT_OWNED_BY_MANY_PERSONS');
  assert.equal(bound.refusals?.[0]?.status, 409);
  assert.equal(bound.refusals?.[0]?.message, 'The contact belongs to more than one person.');
  assert.deepEqual(bound.refusals?.[0]?.when, [
    { kind: 'prior', call: 'findContact', path: 'owners', count: 'many', present: true },
  ]);
  assert.equal(mdmContactOwnerProblems(bound.calls).length, 0);
});

void test('d1_414 s2g1: locate.byDocument still cites the person mdmId', () => {
  const bound = bindMdm({
    ...ROLE,
    capabilities: ['register.createOrAttach', 'locate.byDocument'],
    argumentChoices: [{ path: 'doc', choice: 'document:cpf' }],
  });
  assert.deepEqual(bound.calls.map(call => call.id), ['findDocument', 'createPerson', 'attachRole']);
  const find = bound.calls[0];
  assert.equal(find.method, 'findByDocument');
  assert.equal(find.result.includes('owners'), false);
  assert.equal(find.refusals, undefined);
  assert.deepEqual(bound.calls[1].when, [{ kind: 'prior', call: 'findDocument', path: 'mdmId', present: false }]);
  assert.deepEqual(bound.calls[2].arguments.find(arg => arg.name === 'mdmId')?.origin.calls, ['findDocument', 'createPerson']);
  assert.equal(bound.calls[2].arguments.find(arg => arg.name === 'mdmId')?.origin.path, 'mdmId');
  assert.equal(bound.refusals, undefined);
  assert.equal(mdmContactOwnerProblems(bound.calls).length, 0);
});

void test('d1_414 s2g1: attachRole must not read the channel id of findByContact', () => {
  const bound = bindMdm({
    ...ROLE,
    argumentChoices: [{ path: 'email', choice: 'contact:email' }, { path: 'name', choice: 'name' }],
  });
  const calls: D1MdmPlannedCall[] = bound.calls.map(call => {
    if (call.id !== 'attachRole') return call;
    return {
      ...call,
      arguments: call.arguments.map(arg => arg.name === 'mdmId'
        ? { ...arg, origin: { kind: 'prior' as const, path: 'mdmId', calls: ['findContact', 'createPerson'] } }
        : arg),
    };
  });
  const problems = mdmContactOwnerProblems(calls);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /findContact\.mdmId/);
  assert.match(problems[0], /contact channel/);
  const document = bindMdm({
    ...ROLE,
    capabilities: ['register.createOrAttach', 'locate.byDocument'],
    argumentChoices: [{ path: 'doc', choice: 'document:cpf' }],
  });
  assert.equal(mdmContactOwnerProblems(document.calls).length, 0);
});

void test('d1_414 s2g1: the stored plan keeps the owner path and the refusal', () => {
  const request = coreUsecaseRequest();
  const consulta = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  consulta.fieldRefs = { personId: ['Paciente'] };
  request.fieldOrigins = { 'Consulta.personId': 'resolve:register.createOrAttach' };
  const paciente = request.entities.find(item => item.entityId === 'Paciente');
  assert.ok(paciente);
  paciente.capabilities = [...(paciente.capabilities || []), 'locate.byContact', 'link.contact'];
  const route = request.usecases.find(item => item.usecaseId === 'createConsulta')?.routes[0];
  assert.ok(route);
  request.mdmArguments = { [`${route}.email`]: 'contact:email', [`${route}.name`]: 'name' };
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const data = build.emit.find(item => item.definition.artifactId === 'createConsulta')?.definition.data;
  assert.ok(data && typeof data === 'object');
  const read = readStoredMdm(data as Record<string, unknown>);
  assert.ok(read);
  const attach = read.calls.find(call => call.id === 'attachRole');
  assert.deepEqual(attach?.arguments.find(arg => arg.name === 'mdmId')?.origin.sources, [
    { call: 'findContact', path: 'owner' },
    { call: 'createPerson', path: 'mdmId' },
  ]);
  assert.equal(read.refusals?.[0]?.code, 'CONTACT_OWNED_BY_MANY_PERSONS');
  assert.equal(read.calls.find(call => call.id === 'findContact')?.refusals?.[0]?.message, 'The contact belongs to more than one person.');
  const person = read.calls.find(call => call.id === 'createPerson');
  assert.equal(person?.when.some(clause => clause.path === 'owner' && clause.present === false), true);
  assert.equal(person?.when.some(clause => clause.count === 'many'), true);
});
