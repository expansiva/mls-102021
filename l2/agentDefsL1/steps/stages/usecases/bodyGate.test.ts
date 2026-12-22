/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  WRITE_STAGE_USECASE,
  WRITE_STAGE_USECASE_PARAMETERS,
  parseUsecaseAnswer,
  type UsecaseAnswer,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { checkUsecaseBody, normalizeUsecaseBody, type BodyGateFacts } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.js';

function facts(): BodyGateFacts {
  return {
    ports: [
      {
        port: 'TicketPort',
        entity: 'Ticket',
        function: 'locate_byOwner',
        params: [
          { name: 'ownerId', type: 'string' },
          { name: 'kind', type: '"parentId"' },
          { name: 'status', type: '"Active" | "Inactive" | "all"', optional: true },
          { name: 'note', type: 'string', optional: true },
        ],
      },
      {
        port: 'TicketPort',
        entity: 'Ticket',
        function: 'save',
        params: [],
        writeFields: ['title'],
      },
      {
        port: 'TicketPort',
        entity: 'Ticket',
        function: 'touch',
        params: [],
      },
    ],
    ruleIds: ['ticket.open'],
    actorIds: ['Clerk'],
    entityIds: ['Ticket'],
    derivedPaths: ['details.shelf.stock'],
    optionalLeaves: {},
    actorPersons: [],
    recordLeaves: {},
    lifecycles: {},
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
  assert.ok(checkUsecaseBody(base, literal).some(line => line.includes('must be one of "parentId"')));
  const extra = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"', '"Active"', 'note', 'more'] }],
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

test('(a) accepts a literal or a union member with or without quotes and refuses any other value', () => {
  const base = facts();
  const bare = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'parentId'] }] });
  assert.deepEqual(checkUsecaseBody(base, bare), []);
  const quoted = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"'] }] });
  assert.deepEqual(checkUsecaseBody(base, quoted), []);
  const wrong = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'other'] }] });
  assert.ok(checkUsecaseBody(base, wrong).some(line => line.includes('must be one of "parentId"')));
  const unionBare = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"', 'Active'] }],
  });
  assert.deepEqual(checkUsecaseBody(base, unionBare), []);
  const unionQuoted = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'parentId', '"Inactive"'] }],
  });
  assert.deepEqual(checkUsecaseBody(base, unionQuoted), []);
  const unionWrong = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"', 'with'] }],
  });
  const refused = checkUsecaseBody(base, unionWrong);
  assert.ok(refused.some(line => line.includes('must be one of "Active", "Inactive", "all"')));
});

test('normalizeUsecaseBody quotes only literal and union args', () => {
  const body = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'parentId', 'Active', 'a note'] }],
  });
  const normalized = normalizeUsecaseBody(facts(), body);
  assert.deepEqual(normalized.reads[0].args, ['ownerId', '"parentId"', '"Active"', 'a note']);
  assert.equal(normalized.input, body.input);
  assert.equal(normalized.output, body.output);
  assert.equal(normalized.writes, body.writes);
  assert.equal(normalized.rules, body.rules);
  assert.equal(normalized.access, body.access);
  assert.equal(normalized.gaps, body.gaps);
  assert.equal(normalized.errors, body.errors);
  assert.deepEqual(body.reads[0].args, ['ownerId', 'parentId', 'Active', 'a note']);
});

test('(g) accepts version and refuses an HTTP form input', () => {
  const version = answer({ input: [{ name: 'version', type: 'number', required: true }] });
  assert.deepEqual(checkUsecaseBody(facts(), version), []);
  const page = answer({ input: [{ name: 'page', type: 'number', required: false }] });
  assert.ok(checkUsecaseBody(facts(), page).some(line => line.includes('HTTP form')));
});

test('d1_512 g3: HTTP paging is refused on output, and a list without it is accepted', () => {
  const base = facts();
  for (const name of ['page', 'pageSize', 'hasMore', 'offset', 'rows.page']) {
    const body = answer({ output: [{ name, type: 'number', required: true }] });
    assert.ok(checkUsecaseBody(base, body).includes(`output ${name} is an HTTP form`));
  }
  const items = answer({ output: [{ name: 'items', type: 'Ticket[]', required: true }] });
  assert.deepEqual(checkUsecaseBody(base, items), []);
  const list = answer({ output: [{ name: 'rows', type: 'Ticket[]', required: true }] });
  assert.deepEqual(checkUsecaseBody(base, list), []);
  for (const name of ['page', 'pageSize', 'hasMore', 'offset', 'items']) {
    const body = answer({ input: [{ name, type: 'number', required: false }] });
    assert.ok(checkUsecaseBody(base, body).includes(`input ${name} is an HTTP form`));
  }
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.match(prompt, /reads every page of the port, following the cursor until it ends, and returns the whole list/u);
  assert.match(prompt, /Neither the input nor the output of the use case carries `page`, `pageSize`, `hasMore` or `offset`/u);
});

test('normalizeUsecaseBody clears required on optional leaves of entities the use case reads or writes', () => {
  const base = facts();
  base.optionalLeaves = { Ticket: ['stock', 'note'], Clerk: ['badge'] };
  const kept = { name: 'note', type: 'string', required: false };
  const body = answer({
    output: [
      { name: 'stock', type: 'number', required: true },
      kept,
      { name: 'badge', type: 'string', required: true },
      { name: 'title', type: 'string', required: true },
    ],
    writes: [],
  });
  assert.deepEqual(checkUsecaseBody(base, body), []);
  const normalized = normalizeUsecaseBody(base, body);
  assert.equal(normalized.output[0].required, false);
  assert.equal(normalized.output[0].name, 'stock');
  assert.equal(normalized.output[1], kept);
  assert.equal(normalized.output[2].name, 'badge');
  assert.equal(normalized.output[2].required, true);
  assert.equal(normalized.output[3].required, true);
});

test('the body prompt states the s7a rules and the L4 gap rule, and not output required false', () => {
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.match(prompt, /A field marked derived with no rule in the L4 rules that computes it is returned absent/u);
  assert.match(prompt, /A param typed as a literal or as a union of literals receives one of its members/u);
  assert.match(prompt, /`output` is never empty/u);
  assert.match(prompt, /Decide a gap from the L4 alone/u);
  assert.match(prompt, /A note in a route need that something is pending in Improve is not a gap by itself/u);
  assert.match(prompt, /return the gap error only for the case the L4 leaves undefined/u);
  assert.match(prompt, /The code adds `actor` \(the session actor\) to the input of every use case that has `access`/u);
  assert.match(prompt, /reads the actor at `input\.actor`/u);
  assert.equal(prompt.includes('A derived field in `output` is `required: false`'), false);
  assert.match(prompt, /When the L2 contract of the route declares a field with `\| null` to clear the stored value, the input field uses ` \| null`/u);
});

test('d1_512 g2: T | null is accepted on input and output, and any other union is refused', () => {
  const base = facts();
  for (const type of ['string | null', 'number | null', 'Ticket | null', 'Ticket[] | null', '  boolean   |   null  ']) {
    assert.deepEqual(checkUsecaseBody(base, answer({
      input: [{ name: 'value', type, required: false }],
      output: [{ name: 'value', type, required: false }],
    })), [], type);
  }
  for (const type of ['foo | null', 'null | string', 'string | number', 'string | undefined', 'null']) {
    const refused = checkUsecaseBody(base, answer({ output: [{ name: 'value', type, required: true }] }));
    assert.ok(refused.some(line => line.includes('is not a scalar or an entity')), `${type}: ${refused.join('; ')}`);
  }
  const described = WRITE_STAGE_USECASE_PARAMETERS.properties.input.items.properties.type.description;
  assert.match(described, /may end in ` \| null`/u);
});

test('s8 B: an output matches an optional leaf by the full name or the last segment', () => {
  const base = facts();
  base.optionalLeaves = { Ticket: ['counter'] };
  const body = answer({
    output: [
      { name: 'details.ext.counter', type: 'number', required: true },
      { name: 'counter', type: 'number', required: true },
    ],
  });
  const normalized = normalizeUsecaseBody(base, body);
  assert.equal(normalized.output[0].required, false);
  assert.equal(normalized.output[0].name, 'details.ext.counter');
  assert.equal(normalized.output[1].required, false);
  assert.equal(normalized.output[1].name, 'counter');
});

test('s8 B2: a required input that is an optional leaf of a written entity becomes optional', () => {
  const base = facts();
  base.optionalLeaves = { Ticket: ['agentId', 'counter'] };
  const body = answer({
    input: [
      { name: 'details.ext.counter', type: 'number', required: true },
      { name: 'id', type: 'string', required: true },
      { name: 'version', type: 'number', required: true },
    ],
  });
  const normalized = normalizeUsecaseBody(base, body);
  assert.equal(normalized.input[0].required, false);
  assert.equal(normalized.input[1].required, true);
  assert.equal(normalized.input[2].required, true);
  const reading = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    writes: [],
  });
  assert.equal(normalizeUsecaseBody(base, reading).input[0].required, true);
});

test('d1_511 s2a: a model field named actor collides with the field the code adds', () => {
  const base = facts();
  base.actorIds = ['agent'];
  const refused = answer({
    input: [{ name: 'actor', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent reads the ticket.' }],
  });
  assert.ok(checkUsecaseBody(base, refused).some(line =>
    line === 'input actor collides with the actor the code adds'));
  const userId = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent reads the ticket.' }],
    writes: [],
  });
  assert.deepEqual(checkUsecaseBody(base, userId), []);
});

test('d1_511 s2d: an input that is the acting user is refused unless the use case writes that field', () => {
  const base = facts();
  base.actorIds = ['agent', 'guest'];
  base.actorPersons = [{ actorId: 'agent', personEntity: 'Agent' }];
  base.entityIds = ['Ticket', 'Agent'];
  base.recordLeaves = { Ticket: [{ name: 'agentId', to: ['Agent'] }] };
  base.ports = base.ports.map(port => port.function === 'save'
    ? { ...port, writeFields: ['title', 'agentId'] }
    : port);
  const refused = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent comes from the context.' }],
    writes: [],
  });
  assert.ok(checkUsecaseBody(base, refused).some(line =>
    line === 'input agentId is the id of the acting user; the acting user comes from input.actor'));
  const dotted = answer({
    input: [{ name: 'details.ext.agentId', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent comes from the context.' }],
    writes: [],
  });
  assert.ok(checkUsecaseBody(base, dotted).some(line =>
    line === 'input details.ext.agentId is the id of the acting user; the acting user comes from input.actor'));
  const writing = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent comes from the context.' }],
    writes: [{ port: 'TicketPort', function: 'save', fields: ['agentId'] }],
  });
  assert.deepEqual(checkUsecaseBody(base, writing), []);
  const noAccess = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    access: [],
    writes: [],
  });
  assert.deepEqual(checkUsecaseBody(base, noAccess), []);
});

test('(h) refuses an empty output', () => {
  const empty = answer({ output: [] });
  assert.ok(checkUsecaseBody(facts(), empty).some(line => line === 'output is empty: a use case returns something'));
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

function lifecycleFacts(): BodyGateFacts {
  const base = facts();
  const writeFields = ['title', 'status'];
  base.ports = [
    ...base.ports,
    { port: 'TicketPort', entity: 'Ticket', function: 'create', params: [], writeFields },
    { port: 'TicketPort', entity: 'Ticket', function: 'update', params: [], writeFields },
    { port: 'TicketPort', entity: 'Ticket', function: 'transition', params: [] },
    { port: 'NotePort', entity: 'Note', function: 'update', params: [], writeFields },
    { port: 'NotePort', entity: 'Note', function: 'transition', params: [] },
  ];
  base.lifecycles = { Ticket: { stateField: 'status', transitionIds: ['close', 'cancel'] } };
  return base;
}

function writing(fn: string, fields: string[], transition?: string, port = 'TicketPort'): string[] {
  const write = transition === undefined ? { port, function: fn, fields } : { port, function: fn, fields, transition };
  return checkUsecaseBody(lifecycleFacts(), answer({ writes: [write] }));
}

test('d1_527 s1: a transition id the entity does not declare is refused', () => {
  assert.deepEqual(writing('transition', [], 'close'), []);
  assert.deepEqual(writing('update', ['status'], 'cancel'), []);
  assert.deepEqual(writing('transition', [], 'reopen'), [
    'write TicketPort.transition transition reopen is not a transition of Ticket; use one of close, cancel',
  ]);
});

test('d1_527 s1: a write that moves the state has to name the transition', () => {
  assert.deepEqual(writing('update', ['title', 'status'], 'close'), []);
  for (const empty of ['', undefined]) {
    assert.deepEqual(writing('transition', [], empty), [
      'write TicketPort.transition moves Ticket to another state; name the transition: close, cancel',
    ]);
    assert.deepEqual(writing('update', ['title', 'status'], empty), [
      'write TicketPort.update moves Ticket to another state; name the transition: close, cancel',
    ]);
  }
});

test('d1_527 s1: a write that does not move the state leaves the transition empty', () => {
  assert.deepEqual(writing('update', ['title']), []);
  assert.deepEqual(writing('update', ['title'], ''), []);
  assert.deepEqual(writing('create', ['title', 'status']), []);
  assert.deepEqual(writing('update', ['title'], 'close'), [
    'write TicketPort.update does not move the state; transition is empty',
  ]);
  assert.deepEqual(writing('create', ['title', 'status'], 'close'), [
    'write TicketPort.create does not move the state; transition is empty',
  ]);
});

test('d1_527 s1: an entity without transitions is not checked', () => {
  assert.deepEqual(writing('update', ['status'], '', 'NotePort'), []);
  assert.deepEqual(writing('transition', [], undefined, 'NotePort'), []);
  assert.deepEqual(writing('update', ['title'], 'close', 'NotePort'), []);
});

test('d1_527 s1: the answer reads transition, and the schema requires it', () => {
  const sent = answer({ writes: [{ port: 'TicketPort', function: 'transition', fields: [], transition: 'close' }] });
  assert.equal(parseUsecaseAnswer(sent).writes[0].transition, 'close');
  assert.equal(parseUsecaseAnswer(answer()).writes[0].transition ?? '', '');
  const wrong = { ...answer(), writes: [{ port: 'TicketPort', function: 'transition', fields: [], transition: 1 }] };
  assert.throws(() => parseUsecaseAnswer(wrong), /writes 0 transition must be a string/u);
  const item = WRITE_STAGE_USECASE_PARAMETERS.properties.writes.items;
  assert.ok((item.required as readonly string[]).includes('transition'));
  assert.equal(item.properties.transition.type, 'string');
});
