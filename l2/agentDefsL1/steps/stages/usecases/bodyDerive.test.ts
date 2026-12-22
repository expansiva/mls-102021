/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyDerive.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { USECASE_SCHEMA, type UsecaseAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { deriveBody, renderNotGeneratedDef, renderUsecaseDef, withActorInput } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyDerive.js';
import type { BodySourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.js';

function wrap(body: unknown): string {
  return `export const definition = ${JSON.stringify(body)} as const;\n`;
}

function source(filePath: string, body: unknown): BodySourceFile {
  return { path: filePath, text: wrap(body) };
}

const PORTS = [
  source('l1/shelf/layer_2_application/ports/TicketPort.defs.ts', {
    artifactType: 'l1Port',
    artifactId: 'TicketPort',
    data: { entity: 'Ticket', functions: [] },
  }),
];

const INDEX = source('l1/shelf/layer_2_application/ports/Ports.defs.ts', {
  artifactType: 'l1Ports',
  artifactId: 'Ports',
  data: {
    events: [
      { name: 'ticketFiled', on: 'Ticket.locate_byOwner', entity: 'Ticket' },
      { name: 'ticketOpened', on: 'Ticket.create', entity: 'Ticket' },
      { name: 'ticketOpened', on: 'Ticket.create', entity: 'Ticket' },
    ],
  },
});

function answer(writes: UsecaseAnswer['writes']): UsecaseAnswer {
  return {
    input: [{ name: 'ticket', type: 'Ticket', required: true }],
    output: [],
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['clerk'] }],
    writes,
    rules: writes.length > 0 ? [{ rule: 'titlePresent', how: 'The title is present on this ticket.' }] : [],
    access: [],
    gaps: [],
    errors: [{ code: 'MISSING', category: 'notFound', defaultTextEn: 'The ticket is missing.' }],
  };
}

void test('d1_491 s4b: events follow writes, and the transaction follows whether anything is written', () => {
  const written = deriveBody(102021, 'shelf', answer([
    { port: 'TicketPort', function: 'create', fields: ['details.title'] },
  ]), PORTS, INDEX);
  assert.deepEqual(written.events, [{ name: 'ticketOpened', on: 'Ticket.create', entity: 'Ticket' }]);
  assert.equal(written.transaction, true);
  assert.deepEqual(written.dependencies, [
    '_102021_/l1/shelf/layer_2_application/ports/Ports.defs.ts',
    '_102021_/l1/shelf/layer_2_application/ports/TicketPort.defs.ts',
    '_102021_/l1/shelf/layer_3_domain/entities/Ticket.defs.ts',
    '_102021_/l4/shelf/rules.defs.ts',
  ]);
  const readOnly = deriveBody(102021, 'shelf', answer([]), PORTS, INDEX);
  assert.deepEqual(readOnly.events, []);
  assert.equal(readOnly.transaction, false);
  assert.equal(readOnly.dependencies.includes('_102021_/l4/shelf/rules.defs.ts'), false);
  assert.equal(readOnly.dependencies.includes('_102021_/l4/shelf/access.defs.ts'), false);
  const withAccess = answer([]);
  withAccess.access = [{ actor: 'clerk', how: 'The clerk reads the ticket.' }];
  const accessed = deriveBody(102021, 'shelf', withAccess, PORTS, INDEX);
  assert.equal(accessed.dependencies.includes('_102021_/l4/shelf/access.defs.ts'), true);
});

void test('d1_491 s4b: the rendered def is importable and keeps the key order', () => {
  const derived = deriveBody(102021, 'shelf', answer([
    { port: 'TicketPort', function: 'create', fields: ['details.title'] },
  ]), PORTS, INDEX);
  const file = renderUsecaseDef(102021, 'shelf', 'restockBin', 'The clerk restocks a bin.', answer([
    { port: 'TicketPort', function: 'create', fields: ['details.title'] },
  ]), derived);
  assert.equal(file.path, 'l1/shelf/layer_2_application/usecases/restockBin.defs.ts');
  const value = parseDefObject(file.content, file.path) as Record<string, unknown>;
  assert.equal(value.schemaVersion, USECASE_SCHEMA);
  assert.equal(value.artifactType, 'l1Usecase');
  const order = ['schemaVersion', 'artifactType', 'name', 'description', 'dependencies', 'input', 'output', 'reads', 'writes', 'rules', 'access', 'gaps', 'errors', 'events', 'transaction'];
  assert.deepEqual(Object.keys(value), order);
  const errors = value.errors as Array<{ i18nKey: string }>;
  assert.equal(errors[0].i18nKey, 'shelf.errors.MISSING');
  for (const dropped of ['serves', 'calls', 'checks', 'computes', 'scopes']) {
    assert.equal(dropped in value, false);
  }
  const refused = renderNotGeneratedDef(102021, 'shelf', 'restockBin', 'The clerk restocks a bin.', 'This use case is not defined.');
  const refusedValue = parseDefObject(refused.content, refused.path) as Record<string, unknown>;
  assert.equal(refusedValue.notGenerated, true);
  const refusedErrors = refusedValue.errors as Array<{ code: string; category: string; i18nKey: string }>;
  assert.equal(refusedErrors[0].code, 'USECASE_NOT_DEFINED');
  assert.equal(refusedErrors[0].category, 'unavailable');
  assert.equal(refusedErrors[0].i18nKey, 'shelf.errors.USECASE_NOT_DEFINED');
  assert.equal(refusedValue.transaction, false);
});

void test('d1_511 s3a: withActorInput appends the actor only when access is not empty', () => {
  const input = [{ name: 'id', type: 'string', required: true }];
  assert.equal(withActorInput(input, []), input);
  assert.deepEqual(withActorInput(input, [{ actor: 'clerk', how: 'reads' }]), [
    { name: 'id', type: 'string', required: true },
    { name: 'actor', type: 'SessionActor', required: true },
  ]);
});

void test('d1_511 s2a: access puts actor at the end of the rendered input, and an empty access does not', () => {
  const written = answer([{ port: 'TicketPort', function: 'create', fields: ['details.title'] }]);
  const derived = deriveBody(102021, 'shelf', written, PORTS, INDEX);
  const without = parseDefObject(
    renderUsecaseDef(102021, 'shelf', 'restockBin', 'The clerk restocks a bin.', written, derived).content,
    'restockBin',
  ) as { input: Array<{ name: string }> };
  assert.deepEqual(without.input.map(field => field.name), ['ticket']);
  const withAccess = { ...written, access: [{ actor: 'clerk', how: 'The clerk restocks the bin.' }] };
  const accessed = parseDefObject(
    renderUsecaseDef(102021, 'shelf', 'restockBin', 'The clerk restocks a bin.', withAccess, derived).content,
    'restockBin',
  ) as { input: Array<{ name: string; type: string; required: boolean }> };
  assert.deepEqual(accessed.input, [
    { name: 'ticket', type: 'Ticket', required: true },
    { name: 'actor', type: 'SessionActor', required: true },
  ]);
});

const LIFECYCLE_INDEX = source('l1/shelf/layer_2_application/ports/Ports.defs.ts', {
  artifactType: 'l1Ports',
  artifactId: 'Ports',
  data: {
    events: [
      { name: 'ticketOpened', on: 'Ticket.create', entity: 'Ticket' },
      { name: 'ticketClosed', on: 'Ticket.close', entity: 'Ticket' },
      { name: 'ticketCancelled', on: 'Ticket.cancel', entity: 'Ticket' },
    ],
  },
});

function eventNames(writes: UsecaseAnswer['writes']): string[] {
  return deriveBody(102021, 'shelf', answer(writes), PORTS, LIFECYCLE_INDEX).events.map(event => event.name);
}

void test('d1_527 s1: the event of the named transition goes out, by transition or by update', () => {
  assert.deepEqual(eventNames([{ port: 'TicketPort', function: 'create', fields: ['details.title'] }]), ['ticketOpened']);
  assert.deepEqual(eventNames([{ port: 'TicketPort', function: 'transition', fields: [], transition: 'close' }]), ['ticketClosed']);
  assert.deepEqual(eventNames([{ port: 'TicketPort', function: 'update', fields: ['status'], transition: 'cancel' }]), ['ticketCancelled']);
});

void test('d1_527 s1: no event without a named transition, or for a transition the L4 does not publish', () => {
  assert.deepEqual(eventNames([{ port: 'TicketPort', function: 'update', fields: ['details.title'] }]), []);
  assert.deepEqual(eventNames([{ port: 'TicketPort', function: 'update', fields: ['details.title'], transition: '' }]), []);
  // Three transitions on the entity; `reopen` has no event.
  assert.deepEqual(eventNames([{ port: 'TicketPort', function: 'transition', fields: [], transition: 'reopen' }]), []);
});

void test('d1_527 s1: the def writes transition only when it is not empty', () => {
  const rendered = (write: UsecaseAnswer['writes'][number]): Array<Record<string, unknown>> => {
    const body = answer([write]);
    const derived = deriveBody(102021, 'shelf', body, PORTS, LIFECYCLE_INDEX);
    const file = renderUsecaseDef(102021, 'shelf', 'closeTicket', 'The clerk closes a ticket.', body, derived);
    return (parseDefObject(file.content, file.path) as { writes: Array<Record<string, unknown>> }).writes;
  };
  const base = { port: 'TicketPort', function: 'update', fields: ['status'] };
  assert.deepEqual(Object.keys(rendered(base)[0]), ['port', 'function', 'fields']);
  assert.deepEqual(Object.keys(rendered({ ...base, transition: '' })[0]), ['port', 'function', 'fields']);
  const named = rendered({ transition: 'close', ...base })[0];
  assert.deepEqual(Object.keys(named), ['port', 'function', 'fields', 'transition']);
  assert.equal(named.transition, 'close');
});
