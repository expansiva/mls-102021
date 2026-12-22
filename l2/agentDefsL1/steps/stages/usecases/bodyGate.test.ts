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
    routeActors: [],
    entityIds: ['Ticket'],
    noteSubjects: ['closedShelf'],
    optionalLeaves: {},
    actorPersons: [],
    recordLeaves: {},
    lifecycles: {},
  };
}

function note(subject: string, patch: Partial<UsecaseAnswer['notes'][number]> = {}): UsecaseAnswer['notes'][number] {
  return {
    subject,
    l4Names: ['Ticket'],
    l4Says: 'The L4 says nothing about it.',
    decided: 'The use case refuses.',
    ifWrong: 'The person cannot finish and sees the message.',
    importance: 'must',
    l4ShouldSay: 'The L4 should give the limit.',
    ...patch,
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
    notes: [note('missingShelf')],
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

test('d1_528 s1: a required input named after a calculated field passes', () => {
  const full = answer({ input: [{ name: 'details.shelf.stock', type: 'number', required: true }] });
  assert.deepEqual(checkUsecaseBody(facts(), full), []);
  const leaf = answer({ input: [{ name: 'stock', type: 'number', required: true }] });
  assert.deepEqual(checkUsecaseBody(facts(), leaf), []);
});

test('d1_528 s1: a rule is a rule id of the L4 or the subject of a note of the answer or of the notebook', () => {
  for (const rule of ['ticket.open', 'missingShelf', 'closedShelf']) {
    assert.deepEqual(checkUsecaseBody(facts(), answer({ rules: [{ rule, how: 'Applied here.' }] })), [], rule);
  }
  assert.deepEqual(checkUsecaseBody(facts(), answer({ rules: [{ rule: 'openShelf', how: 'Applied here.' }] })), [
    'rules openShelf is not a rule id or the subject of a note',
  ]);
});

test('d1_528 s1: a note subject is camelCase', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer({ notes: [note('missingShelf'), note('dueDate2')] })), []);
  for (const subject of ['', 'DueDate', 'due date', 'due_date']) {
    assert.deepEqual(checkUsecaseBody(facts(), answer({ notes: [note('missingShelf'), note(subject)] })), [
      `notes ${subject} subject is not camelCase`,
    ]);
  }
});

test('d1_528 s1: a note subject is not repeated in the answer, and may repeat one of the notebook', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer({ notes: [note('missingShelf'), note('closedShelf')] })), []);
  assert.deepEqual(checkUsecaseBody(facts(), answer({ notes: [note('missingShelf'), note('missingShelf')] })), [
    'notes subject missingShelf is repeated',
  ]);
});

test('d1_528 s1: a note says what was decided', () => {
  assert.deepEqual(checkUsecaseBody(facts(), answer({ notes: [note('missingShelf', { importance: 'none', l4ShouldSay: '' })] })), []);
  assert.deepEqual(checkUsecaseBody(facts(), answer({ notes: [note('missingShelf', { decided: '  ' })] })), [
    'notes missingShelf decided is empty',
  ]);
});

test('d1_528 s1: a gap is named after a note of the answer or of the notebook', () => {
  const gap = (subject: string, notes: UsecaseAnswer['notes']): string[] => checkUsecaseBody(facts(), answer({
    notes,
    gaps: [{ name: `l4Gap.${subject}`, text: 'The limit is not defined.' }],
    errors: [{ code: `l4Gap.${subject}`, category: 'unavailable', defaultTextEn: 'The limit is missing.' }],
  }));
  assert.deepEqual(gap('missingShelf', [note('missingShelf')]), []);
  assert.deepEqual(gap('closedShelf', []), []);
  assert.deepEqual(gap('openShelf', [note('missingShelf')]), ['gaps l4Gap.openShelf is not l4Gap.<subject> of a note']);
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
  assert.equal(normalized.notes, body.notes);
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

test('the body prompt states the s7a rules and the d1_528 rules, and not output required false', () => {
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.match(prompt, /What the L4 says, in any place, you follow/u);
  assert.match(prompt, /Every choice you make goes in `notes`, one item for each matter/u);
  assert.match(prompt, /`notebook` has what the use cases before this one decided/u);
  assert.match(prompt, /This use case computes in its body every value it returns, uses or publishes that the port does not bring/u);
  assert.match(prompt, /Write a gap only when the whole operation cannot be done, with an `errors` entry whose `code` is the gap name and whose `category` is `unavailable`\./u);
  assert.match(prompt, /A value the L4 does not give is absent\. It is never zero and never empty\./u);
  assert.doesNotMatch(prompt, /When the L4 does not say how to calculate a value|A field marked derived|Decide a gap|`improve`/u);
  assert.match(prompt, /A param typed as a literal or as a union of literals receives one of its members/u);
  assert.match(prompt, /`output` is never empty/u);
  assert.match(prompt, /The code adds `actor` \(the session actor\) to the input of every use case that has `access`/u);
  assert.match(prompt, /reads the actor at `input\.actor`/u);
  assert.equal(prompt.includes('A derived field in `output` is `required: false`'), false);
  assert.match(prompt, /When the L2 contract of the route declares a field with `\| null` to clear the stored value, the input field uses ` \| null`/u);
});

test('d1_528 s6b: the prompt puts the L4 over the route needs and keeps derived values and code choices out', () => {
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.ok(prompt.includes('\n\nA value marked `derived` in `models` never comes filled from a port, except one the L4 says comes from the platform. This use case computes in its body every value it returns, uses or publishes that the port does not bring, and reads through the ports what it needs for that.'));
  assert.ok(prompt.includes('\n\nThe route needs say what the route asks for. They are not the L4, and the L4 wins over them: when a need says that something is missing, pending or not allowed, look in the L4 and follow it.\n\n'));
  assert.ok(prompt.includes('What the L4 already makes plain is not a choice, and neither is how the code is built: a note is about something the person who wrote `request` could answer. When the L4 goes against `request`'));
  assert.doesNotMatch(prompt, /is returned as the port gives it|They do not say whether the L4 is enough|`notes` is about what the L4 says|limit of the platform/u);
  assert.equal(
    WRITE_STAGE_USECASE_PARAMETERS.properties.notes.items.properties.l4Says.description,
    'What the L4 says about it and where, in its own words, or that it says nothing. A route need is not the L4.',
  );
});

test('d1_528 s6c.2: the prompt says the use case serves every route and every actor, before the route needs', () => {
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.ok(prompt.includes('\n\nThis use case serves every route listed, and every actor of each one.\n\nThe route needs say what the route asks for.'));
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

test('d1_528 s1: the answer reads the notes, and refuses one of the wrong shape', () => {
  const body = answer({ notes: [note('missingShelf'), note('dueDate', { l4Names: [], importance: 'none', l4ShouldSay: '' })] });
  assert.deepEqual(parseUsecaseAnswer(body).notes, body.notes);
  const { notes: _notes, ...without } = body;
  assert.throws(() => parseUsecaseAnswer(without), /requires notes/u);
  const bad = { ...body, notes: [{ ...note('missingShelf'), l4Names: 'Ticket' }] };
  assert.throws(() => parseUsecaseAnswer(bad), /notes 0 l4Names must be an array of strings/u);
});

test('d1_528 s1: the schema requires the notes, with the items in the order of the notebook', () => {
  assert.ok((WRITE_STAGE_USECASE_PARAMETERS.required as readonly string[]).includes('notes'));
  const item = WRITE_STAGE_USECASE_PARAMETERS.properties.notes.items;
  const keys = ['subject', 'l4Names', 'l4Says', 'decided', 'ifWrong', 'importance', 'l4ShouldSay'];
  assert.deepEqual(Object.keys(item.properties), keys);
  assert.deepEqual([...item.required], keys);
  assert.deepEqual([...item.properties.importance.enum], ['must', 'should', 'could', 'none']);
  assert.doesNotMatch(WRITE_STAGE_USECASE_PARAMETERS.properties.rules.items.properties.how.description, /derived field/u);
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

test('d1_528 s6c.2: access covers every actor of every route the use case serves', () => {
  const served: BodyGateFacts = {
    ...facts(),
    actorIds: ['Clerk', 'Keeper'],
    routeActors: [
      { route: 'desk.tickets.list', actors: ['Clerk'] },
      { route: 'store.tickets.list', actors: ['Keeper', 'Clerk'] },
      { route: 'kiosk.tickets.list', actors: [] },
    ],
  };
  const both = answer({
    access: [
      { actor: 'Clerk', how: 'The clerk comes from the context.' },
      { actor: 'Keeper', how: 'The keeper reads only.' },
    ],
  });
  assert.deepEqual(checkUsecaseBody(served, both), []);
  assert.deepEqual(checkUsecaseBody(served, answer()), [
    'access does not cover Keeper, an actor of route store.tickets.list',
  ]);
  assert.deepEqual(checkUsecaseBody(served, answer({ access: [] })), [
    'access does not cover Clerk, an actor of route desk.tickets.list',
    'access does not cover Keeper, an actor of route store.tickets.list',
    'access does not cover Clerk, an actor of route store.tickets.list',
  ]);
});
