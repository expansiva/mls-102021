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
    l4Fields: ['Ticket.details', 'Ticket.details.total', 'Ticket.title'],
    derivedFields: {},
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

const ONE_TICKET = 'export interface loadTicketOutput {\n  ticket: Ticket;\n}';

function check(known: BodyGateFacts, body: UsecaseAnswer): string[] {
  return checkUsecaseBody(known, body, 'loadTicket');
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
    output: ONE_TICKET,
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
  assert.deepEqual(check(facts(), answer()), []);
  const omitted = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"'] }],
  });
  assert.deepEqual(check(facts(), omitted), []);
});

test('(a) refuses a missing required arg, a wrong literal and extra args', () => {
  const base = facts();
  const short = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId'] }] });
  assert.ok(check(base, short).some(line => line.includes('args must match params')));
  const literal = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'other'] }] });
  assert.ok(check(base, literal).some(line => line.includes('must be one of "parentId"')));
  const extra = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"', '"Active"', 'note', 'more'] }],
  });
  assert.ok(check(base, extra).some(line => line.includes('args must match params')));
});

test('(b) accepts a known write field and refuses an unknown function and a field outside writeFields', () => {
  assert.deepEqual(check(facts(), answer()), []);
  const missing = answer({ writes: [{ port: 'TicketPort', function: 'drop', fields: [] }] });
  assert.ok(check(facts(), missing).some(line => line.includes('is not a port function')));
  const field = answer({ writes: [{ port: 'TicketPort', function: 'save', fields: ['rank'] }] });
  assert.ok(check(facts(), field).some(line => line.includes('is not a write field')));
  const bare = answer({ writes: [{ port: 'TicketPort', function: 'touch', fields: ['title'] }] });
  assert.ok(check(facts(), bare).some(line => line.includes('has no write fields')));
});

test('(c) accepts known ids and refuses an unknown rule, an unknown actor and a repeat', () => {
  assert.deepEqual(check(facts(), answer()), []);
  const rule = answer({ rules: [{ rule: 'other', how: 'Used here.' }] });
  assert.ok(check(facts(), rule).some(line => line.includes('is not a rule id')));
  const actor = answer({ access: [{ actor: 'Guest', how: 'From the context.' }] });
  assert.ok(check(facts(), actor).some(line => line.includes('is not an actor id')));
  const repeat = answer({
    rules: [
      { rule: 'ticket.open', how: 'Once.' },
      { rule: 'ticket.open', how: 'Again.' },
    ],
  });
  assert.ok(check(facts(), repeat).some(line => line.includes('is repeated')));
});

test('(d) accepts entity types and refuses an unknown type', () => {
  const ok = answer({ input: [{ name: 'rows', type: 'Ticket[]', required: true }] });
  assert.deepEqual(check(facts(), ok), []);
  const bad = answer({ input: [{ name: 'row', type: 'Shelf', required: true }] });
  assert.ok(check(facts(), bad).some(line => line.includes('is not a scalar, an entity or a union of literals')));
});

test('(e) accepts a gap with an unavailable error and refuses a bad name', () => {
  assert.deepEqual(check(facts(), answer()), []);
  const plain = answer({
    gaps: [],
    errors: [{ code: 'CLOSED', category: 'unavailable', defaultTextEn: 'Closed.' }],
  });
  assert.deepEqual(check(facts(), plain), []);
  const bad = answer({ gaps: [{ name: 'missingShelf', text: 'Missing.' }] });
  assert.ok(check(facts(), bad).some(line => line.includes('is not l4Gap')));
});

test('d1_528 s1: a required input named after a calculated field passes', () => {
  const full = answer({ input: [{ name: 'details.shelf.stock', type: 'number', required: true }] });
  assert.deepEqual(check(facts(), full), []);
  const leaf = answer({ input: [{ name: 'stock', type: 'number', required: true }] });
  assert.deepEqual(check(facts(), leaf), []);
});

test('d1_528 s1: a rule is a rule id of the L4 or the subject of a note of the answer or of the notebook', () => {
  for (const rule of ['ticket.open', 'missingShelf', 'closedShelf']) {
    assert.deepEqual(check(facts(), answer({ rules: [{ rule, how: 'Applied here.' }] })), [], rule);
  }
  assert.deepEqual(check(facts(), answer({ rules: [{ rule: 'openShelf', how: 'Applied here.' }] })), [
    'rules openShelf is not a rule id, an L4 field or the subject of a note',
  ]);
});

test('d1_528 s1: a note subject is camelCase', () => {
  assert.deepEqual(check(facts(), answer({ notes: [note('missingShelf'), note('dueDate2')] })), []);
  for (const subject of ['', 'DueDate', 'due date', 'due_date']) {
    assert.deepEqual(check(facts(), answer({ notes: [note('missingShelf'), note(subject)] })), [
      `notes ${subject} subject is not camelCase`,
    ]);
  }
});

test('d1_528 s1: a note subject is not repeated in the answer, and may repeat one of the notebook', () => {
  assert.deepEqual(check(facts(), answer({ notes: [note('missingShelf'), note('closedShelf')] })), []);
  assert.deepEqual(check(facts(), answer({ notes: [note('missingShelf'), note('missingShelf')] })), [
    'notes subject missingShelf is repeated',
  ]);
});

test('d1_528 s1: a note says what was decided', () => {
  assert.deepEqual(check(facts(), answer({ notes: [note('missingShelf', { importance: 'none', l4ShouldSay: '' })] })), []);
  assert.deepEqual(check(facts(), answer({ notes: [note('missingShelf', { decided: '  ' })] })), [
    'notes missingShelf decided is empty',
  ]);
});

test('d1_528 s1: a gap is named after a note of the answer or of the notebook', () => {
  const gap = (subject: string, notes: UsecaseAnswer['notes']): string[] => check(facts(), answer({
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
  assert.deepEqual(check(base, bare), []);
  const quoted = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"'] }] });
  assert.deepEqual(check(base, quoted), []);
  const wrong = answer({ reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'other'] }] });
  assert.ok(check(base, wrong).some(line => line.includes('must be one of "parentId"')));
  const unionBare = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"', 'Active'] }],
  });
  assert.deepEqual(check(base, unionBare), []);
  const unionQuoted = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', 'parentId', '"Inactive"'] }],
  });
  assert.deepEqual(check(base, unionQuoted), []);
  const unionWrong = answer({
    reads: [{ port: 'TicketPort', function: 'locate_byOwner', args: ['ownerId', '"parentId"', 'with'] }],
  });
  const refused = check(base, unionWrong);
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

/** A port with two closed lists, to send each arg shape to. */
function listFacts(): BodyGateFacts {
  return {
    ...facts(),
    ports: [{
      port: 'TicketPort',
      entity: 'Ticket',
      function: 'locate_byDocument',
      params: [
        { name: 'docType', type: '"SSN" | "CPF"' },
        { name: 'status', type: '"Active" | "Inactive" | "all"' },
        { name: 'tagMode', type: '"with" | "without"' },
      ],
    }],
  };
}

function listRead(args: string[]): UsecaseAnswer {
  return answer({ reads: [{ port: 'TicketPort', function: 'locate_byDocument', args }], writes: [] });
}

test('d1_566 s5: an arg of a closed list that is a value of run time is accepted and written as it came', () => {
  for (const args of [
    ['input.docType', "'Active'", "'without'"],
    ['input.details.identification.docType', "input.x ? 'Active' : 'all'", '"with"'],
    ['resulting docType', 'input.x ? "Active" : "all"', 'input.tagMode'],
  ]) {
    assert.deepEqual(check(listFacts(), listRead(args)), [], args.join(', '));
  }
  const kept = ['input.docType', "input.x ? 'Active' : 'all'", 'resulting tagMode'];
  assert.deepEqual(normalizeUsecaseBody(listFacts(), listRead(kept)).reads[0].args, kept);
});

test('d1_566 s5: a fixed value outside the closed list is refused, quoted or not', () => {
  for (const value of ['"RG"', "'RG'", 'RG', '""']) {
    const refused = check(listFacts(), listRead([value, '"Active"', '"with"']));
    assert.equal(refused.length, 1, value);
    assert.ok(refused[0].startsWith('read TicketPort.locate_byDocument arg 1 must be one of "SSN", "CPF";'), refused[0]);
  }
});

test('d1_566 s5: a fixed value in single quotes is written with double quotes', () => {
  const body = listRead(["'CPF'", "'Active'", 'without']);
  assert.deepEqual(check(listFacts(), body), []);
  assert.deepEqual(normalizeUsecaseBody(listFacts(), body).reads[0].args, ['"CPF"', '"Active"', '"without"']);
});

test('(g) accepts version and refuses an HTTP form input', () => {
  const version = answer({ input: [{ name: 'version', type: 'number', required: true }] });
  assert.deepEqual(check(facts(), version), []);
  const page = answer({ input: [{ name: 'page', type: 'number', required: false }] });
  assert.ok(check(facts(), page).some(line => line.includes('HTTP form')));
});

test('d1_512 g3: HTTP paging is refused on output and on input', () => {
  const base = facts();
  const output = 'export interface loadTicketOutput {\n  rows: Ticket[];\n  page: number;\n}';
  assert.deepEqual(check(base, answer({ output })), ['output loadTicketOutput.page is an HTTP form']);
  for (const name of ['page', 'pageSize', 'hasMore', 'offset', 'items']) {
    const body = answer({ input: [{ name, type: 'number', required: false }] });
    assert.ok(check(base, body).includes(`input ${name} is an HTTP form`));
  }
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.match(prompt, /reads every page of the port, following the cursor until it ends, and returns the whole list/u);
  assert.match(prompt, /Neither the input nor the output of the use case carries `page`, `pageSize`, `hasMore` or `offset`/u);
});

test('d1_530 s1: normalizeUsecaseBody leaves the output as the model wrote it', () => {
  const base = facts();
  base.optionalLeaves = { Ticket: ['ticket'] };
  const body = answer();
  assert.equal(normalizeUsecaseBody(base, body).output, ONE_TICKET);
});

test('the body prompt states the s7a rules and the d1_528 rules, and not output required false', () => {
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.match(prompt, /What the L4 says, in any place, you follow/u);
  assert.match(prompt, /Every choice you make about the business goes in `notes`, one item for each matter/u);
  assert.match(prompt, /`notebook` has what the use cases before this one decided/u);
  assert.match(prompt, /This use case computes in its body every value it returns, uses or publishes that the port does not bring/u);
  assert.match(prompt, /Write a gap only when the whole operation cannot be done, with an `errors` entry whose `code` is the gap name and whose `category` is `unavailable`\./u);
  assert.match(prompt, /A value the L4 does not give is absent\. It is never zero and never empty\./u);
  assert.doesNotMatch(prompt, /When the L4 does not say how to calculate a value|A field marked derived|Decide a gap|`improve`/u);
  assert.match(prompt, /A param typed as a literal or as a union of literals receives one of its members/u);
  assert.doesNotMatch(prompt, /`output` is never empty|`required: false`/u);
  assert.match(prompt, /return the rest, make that part optional and leave it absent/u);
  assert.match(prompt, /Prefer the entity model as output: return the model\./u);
  assert.match(prompt, /The code adds `actor` \(the session actor\) to the input of every use case that has `access`/u);
  assert.match(prompt, /reads the actor at `input\.actor`/u);
  assert.equal(prompt.includes('A derived field in `output` is `required: false`'), false);
  assert.match(prompt, /When the L2 contract of the route declares a field with `\| null` to clear the stored value, the input field uses ` \| null`/u);
});

test('d1_528 s6b: the prompt puts the L4 over the route needs and keeps derived values and code choices out', () => {
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.ok(prompt.includes('\n\nA value marked `derived` in `models` never comes filled from a port, except one the L4 says comes from the platform. This use case computes in its body every value it returns, uses or publishes that the port does not bring, and reads through the ports what it needs for that.'));
  assert.ok(prompt.includes('\n\nThe route needs say what the route asks for. They are not the L4, and the L4 wins over them: when a need says that something is missing, pending or not allowed, look in the L4 and follow it.\n\n'));
  assert.ok(prompt.includes('What the L4 already makes plain is not a note. When the L4 goes against `request`'));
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

test('d1_512 g2: T | null is accepted on input, and any other union is refused', () => {
  const base = facts();
  for (const type of ['string | null', 'number | null', 'Ticket | null', 'Ticket[] | null', '  boolean   |   null  ']) {
    assert.deepEqual(check(base, answer({ input: [{ name: 'value', type, required: false }] })), [], type);
  }
  for (const type of ['foo | null', 'null | string', 'string | number', 'string | undefined', 'null']) {
    const refused = check(base, answer({ input: [{ name: 'value', type, required: true }] }));
    assert.ok(refused.some(line => line.includes('is not a scalar, an entity or a union of literals')), `${type}: ${refused.join('; ')}`);
  }
  const described = WRITE_STAGE_USECASE_PARAMETERS.properties.input.items.properties.type.description;
  assert.match(described, /may end in ` \| null`/u);
});

test('d1_530 s1b: the output description nests the whole record a row points to', () => {
  const described = WRITE_STAGE_USECASE_PARAMETERS.properties.output.description;
  assert.ok(described.includes('declare an interface that `extends` it and nest there what belongs to the row. A record it points to is a field with the name of that entity in camelCase and the entity itself as type (`product: Product`), never loose fields of it (`productName`). What is calculated for the row is a field of the row. '));
  assert.ok(described.includes('When a row is not an entity, declare its own interface, and the same holds for the records it points to.'));
});

test('d1_530 s1b: an accented letter is refused in an output comment, in a rule how and in an access how', () => {
  const commented = (comment: string): string => `export interface loadTicketOutput {\n  ${comment}\n  ticket: Ticket;\n}`;
  for (const comment of ['/** O chamado do usu\u00e1rio. */', '// situa\u00e7\u00e3o', '/** decomposed: e\u0301 */']) {
    const refused = check(facts(), answer({ output: commented(comment) }));
    assert.equal(refused.length, 1, `${comment}: ${refused.join('; ')}`);
    assert.match(refused[0], /^output comment is not in English \(accented letter\): /u);
  }
  assert.deepEqual(check(facts(), answer({ rules: [{ rule: 'ticket.open', how: 'O chamado continua em aten\u00e7\u00e3o.' }] })), [
    'rules ticket.open how is not in English (accented letter)',
  ]);
  assert.deepEqual(check(facts(), answer({ access: [{ actor: 'Clerk', how: 'S\u00f3 o atendente.' }] })), [
    'access Clerk how is not in English (accented letter)',
  ]);
});

test('d1_530 s1b: punctuation, symbols, a literal value and the notebook notes are not checked for accents', () => {
  const output = "export interface loadTicketOutput {\n  /** Open \u2192 closed \u2014 the \u201ccurrent\u201d one, 10\u00d7. */\n  ticket: Ticket;\n  kind: 'revis\u00e3o';\n}";
  const body = answer({
    output,
    rules: [{ rule: 'ticket.open', how: 'The ticket stays open \u2014 amount \u2265 0.' }],
    notes: [note('missingShelf', { l4Says: 'The L4 says "situa\u00e7\u00e3o".' })],
  });
  assert.deepEqual(check(facts(), body), []);
});

test('d1_530 s1b: a union of quoted literals is accepted on input, with or without null, and a mixed union is refused', () => {
  const base = facts();
  for (const type of ['"open" | "received"', '"open" | "received" | null', 'null | "open" | "received"', '"open"']) {
    assert.deepEqual(check(base, answer({ input: [{ name: 'value', type, required: false }] })), [], type);
  }
  for (const type of ['"open" | string', '"open" | Ticket | null', '"open" | 2', '"open" |']) {
    const refused = check(base, answer({ input: [{ name: 'value', type, required: false }] }));
    assert.ok(refused.some(line => line.includes('is not a scalar, an entity or a union of literals')), `${type}: ${refused.join('; ')}`);
  }
  const described = WRITE_STAGE_USECASE_PARAMETERS.properties.input.items.properties.type.description;
  assert.ok(described.includes('a union of quoted literals'));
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
  assert.ok(check(base, refused).some(line =>
    line === 'input actor collides with the actor the code adds'));
  const userId = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent reads the ticket.' }],
    writes: [],
  });
  assert.deepEqual(check(base, userId), []);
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
  assert.ok(check(base, refused).some(line =>
    line === 'input agentId is the id of the acting user; the acting user comes from input.actor'));
  const dotted = answer({
    input: [{ name: 'details.ext.agentId', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent comes from the context.' }],
    writes: [],
  });
  assert.ok(check(base, dotted).some(line =>
    line === 'input details.ext.agentId is the id of the acting user; the acting user comes from input.actor'));
  const writing = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    access: [{ actor: 'agent', how: 'The agent comes from the context.' }],
    writes: [{ port: 'TicketPort', function: 'save', fields: ['agentId'] }],
  });
  assert.deepEqual(check(base, writing), []);
  const noAccess = answer({
    input: [{ name: 'agentId', type: 'string', required: true }],
    access: [],
    writes: [],
  });
  assert.deepEqual(check(base, noAccess), []);
});

test('(h) refuses an output without the interface of the use case', () => {
  assert.deepEqual(check(facts(), answer({ output: '' })), ['output has no interface loadTicketOutput']);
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
  assert.throws(() => parseUsecaseAnswer({ ...body, output: [] }), /requires output/);
  assert.equal(WRITE_STAGE_USECASE_PARAMETERS.properties.output.type, 'string');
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
  return check(lifecycleFacts(), answer({ writes: [write] }));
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
  assert.deepEqual(check(served, both), []);
  assert.deepEqual(check(served, answer()), [
    'access does not cover Keeper, an actor of route store.tickets.list',
  ]);
  assert.deepEqual(check(served, answer({ access: [] })), [
    'access does not cover Clerk, an actor of route desk.tickets.list',
    'access does not cover Keeper, an actor of route store.tickets.list',
    'access does not cover Clerk, an actor of route store.tickets.list',
  ]);
});

test('d1_528 s6d.1: a rule may be a field of record.fields, and a field the L4 does not have is refused', () => {
  const citing = (rule: string): string[] => check(facts(), answer({ rules: [{ rule, how: 'Applied here.' }] }));
  for (const rule of ['Ticket.details.total', 'Ticket.title']) assert.deepEqual(citing(rule), [], rule);
  for (const rule of ['Ticket.details.subtotal', 'Ticket.total', 'details.total', 'Shelf.title', 'Ticket', 'title']) {
    assert.deepEqual(citing(rule), [`rules ${rule} is not a rule id, an L4 field or the subject of a note`]);
  }
});

test('d1_528 s6d.1: an L4 field does not name a gap', () => {
  const body = answer({
    gaps: [{ name: 'l4Gap.title', text: 'The title is not defined.' }],
    errors: [{ code: 'l4Gap.title', category: 'unavailable', defaultTextEn: 'The title is missing.' }],
  });
  assert.deepEqual(check(facts(), body), ['gaps l4Gap.title is not l4Gap.<subject> of a note']);
});

test('d1_528 s6d.1: the schema and the prompt let a rule cite the field, and keep the design out of the notes', () => {
  assert.equal(
    WRITE_STAGE_USECASE_PARAMETERS.properties.rules.items.properties.rule.description,
    'Rule id from the L4 rules, the L4 field whose description says the calculation (`Order.details.total`), or the subject of a note.',
  );
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'promptStageUsecaseBody.md'), 'utf8');
  assert.ok(prompt.includes('Say how in `rules`, under the L4 rule id, the L4 field itself (`<Entity>.<path>`) when its description says the calculation, or the subject of the note.\n\n'));
  assert.ok(prompt.includes("\n\nEvery choice you make about the business goes in `notes`, one item for each matter. A choice that is not there is a mistake even when the choice is good. What is yours to design is not a note: the shape of the input and the output, which port is read and how, where today's date comes from, and what is left to the route or to another use case. What the L4 already makes plain is not a note. When the L4 goes against `request`, narrows it or leaves out something it asks for, follow the L4 and note that too.\n\n"));
});

test('d1_528 s6d.1b: the rules and notes descriptions of the tool say the same as the prompt', () => {
  const { rules, notes } = WRITE_STAGE_USECASE_PARAMETERS.properties;
  assert.equal(rules.description, 'The rules this operation applies and the values it calculates. Each `rule` is a rule id from the L4 rules, the L4 field whose description says the calculation, or the subject of a note. When the output returns an entity, say here how each of its `derived` fields is filled, or why it is absent. When the use case publishes an event, say here how each field its `carries` lists in `integration`, and the port does not bring, is computed before it is published.');
  assert.equal(notes.description, 'Every choice about the business that the L4 leaves open and this use case made, and every place where the L4 goes against the request. How the code is built is not one. The next use cases follow them.');
});

test('d1_528 s6e: an entity the output cites needs a word in rules for each derived field, as the rule or by the field name', () => {
  const known: BodyGateFacts = {
    ...facts(),
    entityIds: ['Shelf', 'Ticket'],
    l4Fields: ['Ticket.details.total', 'Ticket.details.subtotal'],
    derivedFields: { Ticket: ['Ticket.details.subtotal', 'Ticket.details.total'], Shelf: ['Shelf.details.full'] },
  };
  const missing = (field: string, entity = 'Ticket'): string => `output returns ${entity}: say in rules how ${field} is filled, or why it is absent`;
  const both = [missing('Ticket.details.subtotal'), missing('Ticket.details.total')];
  const returning = (output: string, rules: UsecaseAnswer['rules'] = []): string[] => check(known, answer({ output, rules }));
  for (const output of [
    ONE_TICKET,
    'export interface loadTicketOutput {\n  tickets: Ticket[];\n}',
    'export interface loadTicketOutput extends Ticket {}',
    'export interface Row extends Ticket { late: boolean; }\nexport interface loadTicketOutput {\n  rows: Row[];\n}',
  ]) {
    assert.deepEqual(returning(output), both, output);
  }
  assert.deepEqual(returning('export interface loadTicketOutput {\n  count: number;\n}'), [], 'no entity is cited');
  assert.deepEqual(returning(ONE_TICKET, [
    { rule: 'Ticket.details.subtotal', how: 'Sums the lines.' },
    { rule: 'Ticket.details.total', how: 'Takes the discount off.' },
  ]), []);
  assert.deepEqual(returning(ONE_TICKET, [{ rule: 'ticket.open', how: 'The subtotal is summed; `details.total` is absent here.' }]), []);
  assert.deepEqual(returning(ONE_TICKET, [{ rule: 'ticket.open', how: 'The subtotal is summed.' }]), [missing('Ticket.details.total')]);
  assert.deepEqual(returning(ONE_TICKET, [{ rule: 'ticket.open', how: 'The total is summed.' }]), [missing('Ticket.details.subtotal')]);
  assert.deepEqual(returning('export interface loadTicketOutput {\n  shelf: Shelf;\n}'), [missing('Shelf.details.full', 'Shelf')]);
});

test('d1_528 s6e: the description of the rules list asks for the derived fields of a returned entity', () => {
  assert.ok(WRITE_STAGE_USECASE_PARAMETERS.properties.rules.description.includes(
    ' When the output returns an entity, say here how each of its `derived` fields is filled, or why it is absent.',
  ));
});
