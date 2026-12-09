/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/mdmArgumentBinding.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { coreUsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { bindMdm, mdmFlowGaps, setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import type { D1MdmPlannedCall } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

setFacadePlatformKeysForTest(readFileSync(
  '/Volumes/WagnerSSD1/collab/mls-base/mls-102034/l1/mdm/defs/platformDetailKeys.ts',
  'utf8',
));

const ROLE = {
  entityId: 'Person',
  namespace: 'mod',
  capabilities: ['register.createOrAttach', 'locate.byContact', 'locate.byDocument', 'link.contact'],
  selected: ['register.createOrAttach'],
  platformFields: ['details.identification.name'],
  inputFields: [] as Array<{ path: string; optional: boolean; writePrecondition: boolean }>,
  outputFields: [] as Array<{ path: string }>,
  operation: 'create',
};

function methods(calls: readonly D1MdmPlannedCall[]): string[] {
  return calls.map(call => call.method);
}

void test('d1_448: root person fields bind findByDocument and create by name, with no mdmArgument choice', () => {
  const bound = bindMdm({
    ...ROLE,
    platformFields: [],
    inputFields: [
      { path: 'name', optional: false, writePrecondition: false },
      { path: 'docType', optional: true, writePrecondition: false },
      { path: 'docId', optional: true, writePrecondition: false },
      { path: 'countryCode', optional: false, writePrecondition: false },
    ],
  });
  assert.deepEqual(methods(bound.calls), ['findByDocument', 'create', 'attachRole']);
  const find = bound.calls[0];
  assert.deepEqual(find.arguments.map(arg => [arg.name, arg.origin.kind === 'contract' ? arg.origin.path : '']), [
    ['docType', 'docType'],
    ['docId', 'docId'],
  ]);
  assert.deepEqual(find.when, [
    { kind: 'contract', path: 'docType', present: true },
    { kind: 'contract', path: 'docId', present: true },
  ]);
  const create = bound.calls.find(call => call.method === 'create');
  assert.ok(create);
  assert.deepEqual(create.arguments.map(arg => arg.name), ['name', 'docType', 'docId', 'countryCode']);
  assert.equal(bound.gaps.some(gap => gap.code === 'MDM_PATCH_UNBOUND'), false);
});

void test('d1_414 s2b: no mdmArgument answers leave createOrAttach as the contract plan', () => {
  const plain = bindMdm(ROLE);
  const empty = bindMdm({ ...ROLE, argumentChoices: [] });
  assert.deepEqual(methods(plain.calls), methods(empty.calls));
  assert.equal(plain.calls.some(call => call.method === 'findByContact'), false);
  assert.equal(mdmFlowGaps(plain.calls, ROLE).length, mdmFlowGaps(empty.calls, { ...ROLE, argumentChoices: [] }).length);
});

void test('d1_414 s2b: contact and name answers locate, create the person, then the channel, then the role', () => {
  const bound = bindMdm({
    ...ROLE,
    argumentChoices: [
      { path: 'email', choice: 'contact:email' },
      { path: 'name', choice: 'name' },
      { path: 'event.id', choice: 'none' },
    ],
  });
  assert.deepEqual(methods(bound.calls), ['findByContact', 'create', 'create', 'link', 'attachRole']);
  const find = bound.calls[0];
  assert.equal(find.id, 'findContact');
  assert.equal(find.arguments.find(arg => arg.name === 'contactType')?.value, 'Email');
  assert.equal(find.arguments.find(arg => arg.name === 'contactType')?.origin.kind, 'literal');
  assert.equal(find.arguments.find(arg => arg.name === 'value')?.path, 'email');
  const person = bound.calls[1];
  assert.equal(person.id, 'createPerson');
  assert.equal(person.arguments.find(arg => arg.name === 'name')?.path, 'name');
  assert.equal(person.arguments.find(arg => arg.name === 'name')?.role, 'patch');
  const channel = bound.calls[2];
  assert.equal(channel.id, 'createContact');
  assert.deepEqual(channel.when, [{ kind: 'prior', call: 'findContact', path: 'mdmId', present: false }]);
  assert.equal(channel.arguments.find(arg => arg.name === 'subtype')?.value, 'ContactChannel');
  assert.equal(channel.arguments.find(arg => arg.name === 'contactType')?.value, 'Email');
  assert.equal(channel.arguments.find(arg => arg.name === 'value')?.path, 'email');
  const link = bound.calls[3];
  assert.equal(link.id, 'linkContact');
  assert.equal(link.arguments.find(arg => arg.name === 'type')?.value, 'HasContact');
  assert.deepEqual(link.arguments.find(arg => arg.name === 'fromId')?.origin.calls, ['createPerson']);
  assert.deepEqual(link.arguments.find(arg => arg.name === 'toId')?.origin.calls, ['findContact', 'createContact']);
  const attach = bound.calls[4];
  assert.deepEqual(attach.arguments.find(arg => arg.name === 'mdmId')?.origin.sources, [
    { call: 'findContact', path: 'owner' },
    { call: 'createPerson', path: 'mdmId' },
  ]);
  assert.equal(mdmFlowGaps(bound.calls, {
    ...ROLE,
    argumentChoices: [
      { path: 'email', choice: 'contact:email' },
      { path: 'name', choice: 'name' },
    ],
  }).length, 0);
});

void test('d1_414 s2c: a contact type outside the platform enum is refused', () => {
  const bound = bindMdm({
    ...ROLE,
    argumentChoices: [{ path: 'email', choice: 'contact:fax' }, { path: 'name', choice: 'name' }],
  });
  assert.equal(bound.calls.some(call => call.method === 'findByContact'), false);
  assert.equal(bound.calls.some(call => call.id === 'createContact'), false);
  const gap = bound.gaps.find(item => item.code === 'MDM_CONTACT_TYPE_UNKNOWN');
  assert.ok(gap);
  assert.match(gap.evidence, /fax/);
});

void test('d1_414 s2d: the role subtype is a literal on the person create', () => {
  const bound = bindMdm({
    ...ROLE,
    roleSubtype: 'Person',
    argumentChoices: [
      { path: 'email', choice: 'contact:email' },
      { path: 'name', choice: 'name' },
    ],
  });
  const person = bound.calls.find(call => call.id === 'createPerson');
  assert.ok(person);
  assert.equal(person.arguments.find(arg => arg.name === 'subtype')?.value, 'Person');
  assert.equal(person.arguments.find(arg => arg.name === 'subtype')?.origin.kind, 'literal');
  const plain = bindMdm({
    ...ROLE,
    argumentChoices: [{ path: 'name', choice: 'name' }],
  });
  assert.equal(plain.calls.find(call => call.id === 'createPerson')?.arguments.some(arg => arg.name === 'subtype'), false);
});

void test('d1_414 s2b: contact without link.contact does not create the channel', () => {
  const bound = bindMdm({
    ...ROLE,
    capabilities: ['register.createOrAttach', 'locate.byContact'],
    argumentChoices: [{ path: 'email', choice: 'contact:email' }, { path: 'name', choice: 'name' }],
  });
  assert.deepEqual(methods(bound.calls), ['findByContact', 'create', 'attachRole']);
});

void test('d1_414 s2b: document answer is a literal docType and the route field', () => {
  const bound = bindMdm({
    ...ROLE,
    argumentChoices: [{ path: 'doc', choice: 'document:cpf' }],
  });
  const find = bound.calls.find(call => call.method === 'findByDocument');
  assert.ok(find);
  assert.equal(find.arguments.find(arg => arg.name === 'docType')?.value, 'cpf');
  assert.equal(find.arguments.find(arg => arg.name === 'docId')?.path, 'doc');
  assert.equal(bound.calls.some(call => call.method === 'link'), false);
});

void test('d1_414 s2b: the gate passes the route answers into the resolve plan', () => {
  const request = coreUsecaseRequest();
  const consulta = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  consulta.fieldRefs = { personId: ['Paciente'] };
  request.fieldOrigins = { 'Consulta.personId': 'resolve:register.createOrAttach' };
  const route = request.usecases.find(item => item.usecaseId === 'createConsulta')?.routes[0];
  assert.ok(route);
  request.mdmArguments = {
    [`${route}.email`]: 'contact:email',
    [`${route}.name`]: 'name',
    'other.route.email': 'contact:email',
  };
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const data = build.emit.find(item => item.definition.artifactId === 'createConsulta')?.definition.data as {
    mdm?: { calls: D1MdmPlannedCall[] };
  };
  assert.deepEqual(data.mdm?.calls.map(call => call.id), [
    'findContact', 'createPerson', 'createContact', 'linkContact', 'attachRole',
  ]);
  const bare = coreUsecaseRequest();
  const entity = bare.entities.find(item => item.entityId === 'Consulta');
  assert.ok(entity);
  entity.fieldRefs = { personId: ['Paciente'] };
  bare.fieldOrigins = { 'Consulta.personId': 'resolve:register.createOrAttach' };
  const without = buildD1Usecases(bare);
  const plain = without.emit.find(item => item.definition.artifactId === 'createConsulta')?.definition.data as {
    mdm?: { calls: D1MdmPlannedCall[] };
  };
  assert.equal(plain.mdm?.calls.some(call => call.method === 'findByContact'), false);
});
