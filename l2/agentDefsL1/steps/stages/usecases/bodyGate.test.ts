/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  WRITE_STAGE_USECASE,
  WRITE_STAGE_USECASE_PARAMETERS,
  parseUsecaseAnswer,
  type UsecaseAnswer,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { checkUsecaseBody, type BodyGateFacts } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.js';

function facts(): BodyGateFacts {
  return {
    ports: [
      {
        port: 'TicketPort',
        function: 'locate_byOwner',
        params: [
          { name: 'ownerId', type: 'string' },
          { name: 'kind', type: '"parentId"' },
          { name: 'note', type: 'string', optional: true },
        ],
      },
      {
        port: 'TicketPort',
        function: 'save',
        params: [],
        writeFields: ['title'],
      },
      {
        port: 'TicketPort',
        function: 'touch',
        params: [],
      },
    ],
    ruleIds: ['ticket.open'],
    actorIds: ['Clerk'],
    entityIds: ['Ticket'],
    derivedPaths: ['details.shelf.stock'],
  };
}

function answer(patch: Partial<UsecaseAnswer> = {}): UsecaseAnswer {
  return {
    input: [{ name: 'ownerId', type: 'string', required: true }],
    output: [{ name: 'ticket', type: 'Ticket', required: true }],
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"'] }],
    writes: [{ port: 'TicketPort', function: 'save', fields: ['title'] }],
    rules: [{ rule: 'ticket.open', how: 'The ticket stays open.' }],
    access: [{ actor: 'Clerk', how: 'The clerk comes from the context.' }],
    gaps: [{ name: 'l4Gap.missingShelf', text: 'The shelf limit is not defined.' }],
    errors: [{ code: 'l4Gap.missingShelf', category: 'unavailable', defaultTextEn: 'The shelf limit is missing.' }],
    ...patch,
  };
}

test('body gate accepts a complete answer and a trailing optional arg left out', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer()), []);
  const omitted = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"'] }],
  });
  assert.deepEqual(checkUsecaseBody(facts(), omitted), []);
});

test('(a) refuses a missing required arg, a wrong literal and extra args', () => {
  const base = facts();
  const short = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId'] }] });
  assert.ok(checkUsecaseBody(base, short).some(line => line.includes('args must match params')));
  const literal = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'other'] }] });
  assert.ok(checkUsecaseBody(base, literal).some(line => line.includes('must be the literal')));
  const extra = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"', 'note', 'more'] }],
  });
  assert.ok(checkUsecaseBody(base, extra).some(line => line.includes('args must match params')));
});

test('(b) accepts a known write field and refuses an unknown function and a field outside writeFields', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer()), []);
  const missing = answer({ writes: [{ port: 'TicketPort', function: 'drop', fields: [] }] });
  assert.ok(checkUsecaseBody(facts(), missing).some(line => line.includes('is not a port function')));
  const field = answer({ writes: [{ port: 'TicketPort', function: 'save', fields: ['rank'] }] });
  assert.ok(checkUsecaseBody(facts(), field).some(line => line.includes('is not a write field')));
  const bare = answer({ writes: [{ port: 'TicketPort', function: 'touch', fields: ['title'] }] });
  assert.ok(checkUsecaseBody(facts(), bare).some(line => line.includes('has no write fields')));
});

test('(c) accepts known ids and refuses an unknown rule, an unknown actor and a repeat', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer()), []);
  const rule = answer({ rules: [{ rule: 'other', how: 'Used here.' }] });
  assert.ok(checkUsecaseBody(facts(), rule).some(line => line.includes('is not a rule id')));
  const actor = answer({ access: [{ actor: 'Guest', how: 'From the context.' }] });
  assert.ok(checkUsecaseBody(facts(), actor).some(line => line.includes('is not an actor id')));
  const repeat = answer({
    rules: [
      { rule: 'ticket.open', how: 'Once.' },
      { rule: 'ticket.open', how: 'Again.' },
    ],
  });
  assert.ok(checkUsecaseBody(facts(), repeat).some(line => line.includes('is repeated')));
});

test('(d) accepts entity types and refuses an unknown type', () => {
  const ok = answer({
    input: [{ name: 'rows', type: 'Ticket[]', required: true }],
    output: [{ name: 'flag', type: 'boolean', required: false }],
  });
  assert.deepEqual(checkUsecaseBody(facts(), ok), []);
  const bad = answer({ output: [{ name: 'row', type: 'Shelf', required: true }] });
  assert.ok(checkUsecaseBody(facts(), bad).some(line => line.includes('is not a scalar or an entity')));
});

test('(e) accepts a gap with an unavailable error and refuses a bad name', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer()), []);
  const plain = answer({
    gaps: [],
    errors: [{ code: 'CLOSED', category: 'unavailable', defaultTextEn: 'Closed.' }],
  });
  assert.deepEqual(checkUsecaseBody(facts(), plain), []);
  const bad = answer({ gaps: [{ name: 'missingShelf', text: 'Missing.' }] });
  assert.ok(checkUsecaseBody(facts(), bad).some(line => line.includes('is not l4Gap')));
});

test('(f) refuses a required input named after a derived path or its last segment', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer()), []);
  const full = answer({ input: [{ name: 'details.shelf.stock', type: 'number', required: true }] });
  assert.ok(checkUsecaseBody(facts(), full).some(line => line.includes('derived field')));
  const leaf = answer({ input: [{ name: 'stock', type: 'number', required: true }] });
  assert.ok(checkUsecaseBody(facts(), leaf).some(line => line.includes('derived field')));
});

test('(g) refuses an HTTP form input', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer()), []);
  const page = answer({ input: [{ name: 'page', type: 'number', required: false }] });
  assert.ok(checkUsecaseBody(facts(), page).some(line => line.includes('HTTP form')));
});

test('parseUsecaseAnswer reads the host payload, a direct object and a JSON string', () => {
  const body = answer();
  const flexible = [{ type: 'flexible', result: { toolName: WRITE_STAGE_USECASE, arguments: body } }];
  assert.deepEqual(parseUsecaseAnswer(flexible), body);
  assert.deepEqual(parseUsecaseAnswer(body), body);
  const encoded = [{ type: 'flexible', result: { toolName: WRITE_STAGE_USECASE, arguments: JSON.stringify(body) } }];
  assert.deepEqual(parseUsecaseAnswer(encoded), body);
  assert.throws(() => parseUsecaseAnswer([{ type: 'flexible', result: { toolName: 'other', arguments: body } }]), /expected tool/);
  const { input: _input, ...rest } = body;
  assert.throws(() => parseUsecaseAnswer(rest), /requires input/);
});

test('the tool schema is strict at every object', () => {
  walkSchema(WRITE_STAGE_USECASE_PARAMETERS);
});

function walkSchema(node: unknown): void {
  if (!node || typeof node !== 'object') return;
  const row = node as { type?: string; additionalProperties?: boolean; required?: string[]; properties?: Record<string, unknown>; items?: unknown };
  if (row.type === 'object' && row.properties) {
    assert.equal(row.additionalProperties, false);
    assert.deepEqual([...(row.required ?? [])].sort(), Object.keys(row.properties).sort());
    for (const child of Object.values(row.properties)) walkSchema(child);
  }
  if (row.items) walkSchema(row.items);
}
