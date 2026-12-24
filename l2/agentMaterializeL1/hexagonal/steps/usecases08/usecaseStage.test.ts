/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecaseStage.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { DomainEntityData, DomainError } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { StagePortDefinition, StagePortsIndex } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { emitDomainEntity, emitDomainErrors } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { emitStagePort, emitStagePortsIndex } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import { acceptUsecase, countUsecaseCall, gateCall, openRun, resetUsecaseRound, promptAlias, promptFor, stubClosedStage, useRealUsecaseCompiler, useUsecaseCompiler, usecaseWork } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('usecases08', readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'prompt.md'), 'utf8'));
import { STAGE_USECASE_SCHEMA, checkStageUsecase, emitStageNotGenerated, emitStageUsecaseFile, stageUsecasePackage, type StageUsecaseDef } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

const PROJECT = 102096;
const here = dirname(fileURLToPath(import.meta.url));

const ONTOLOGY = `export const ticketDeskEntityTicket = {
  "entityId": "Ticket",
  "record": { "fields": {
    "id": { "type": "uuid", "required": true, "description": "Identifier." },
    "version": { "type": "integer", "required": true, "description": "Version." },
    "title": { "type": "string", "required": true, "description": "Title." }
  } }
} as const;
`;

const RULES = `export const definition = { "rules": { "titleRequired": "The title is present." } } as const;\n`;

function parse(content: string): Record<string, unknown> {
  const start = content.indexOf('= {');
  const end = content.lastIndexOf(' as const');
  return JSON.parse(content.slice(start + 2, end)) as Record<string, unknown>;
}

function stageDef(name: string, patch: Partial<StageUsecaseDef>): StageUsecaseDef {
  return {
    schemaVersion: STAGE_USECASE_SCHEMA,
    artifactType: 'l1Usecase',
    name,
    description: name,
    dependencies: [],
    input: [{ name: 'id', type: 'string', required: true }],
    output: [{ name: 'ticket', type: 'Ticket', required: true }],
    reads: [{ port: 'TicketPort', function: 'read_byId', args: ['input.id'] }],
    writes: [],
    rules: [],
    access: [{ actor: 'clerk', how: 'The clerk comes from the session.' }],
    gaps: [],
    errors: [{ code: 'NOT_FOUND', category: 'notFound', defaultTextEn: 'Not found.', i18nKey: 'ticketDesk.errors.NOT_FOUND' }],
    events: [],
    transaction: false,
    ...patch,
  } as StageUsecaseDef;
}

function files(): Record<string, string> {
  const stored: Record<string, string> = {};
  for (const file of ticketDeskFiles(PROJECT)) {
    stored[`${file.folder}/${file.shortName}.defs.ts`] = file.content;
  }
  const entity = parse(stored[`${STAGE_MODULE}/layer_3_domain/entities/Ticket.defs.ts`] ?? '') as { moduleName: string; artifactId: string; data: DomainEntityData };
  const port = parse(stored[`${STAGE_MODULE}/layer_2_application/ports/TicketPort.defs.ts`] ?? '') as unknown as StagePortDefinition;
  port.data.functions.push({
    name: 'update',
    capability: 'update',
    params: [
      { name: 'id', type: 'string' },
      { name: 'expectedVersion', type: 'number' },
      { name: 'patch', type: 'Partial<Row>' },
    ],
    returns: 'Row',
    sentence: 'Writes the fields of one ticket.',
  });
  const index = parse(stored[`${STAGE_MODULE}/layer_2_application/ports/Ports.defs.ts`] ?? '') as unknown as StagePortsIndex;
  const errors = parse(stored[`${STAGE_MODULE}/layer_3_domain/errors.defs.ts`] ?? '') as { data: { errors: DomainError[] } };
  stored[`${STAGE_MODULE}/layer_3_domain/entities/Ticket.ts`] = emitDomainEntity({
    project: PROJECT, moduleName: entity.moduleName, artifactId: entity.artifactId, data: entity.data, ontology: parse(ONTOLOGY),
  });
  stored[`${STAGE_MODULE}/layer_3_domain/errors.ts`] = emitDomainErrors(PROJECT, STAGE_MODULE, errors.data.errors);
  stored[`${STAGE_MODULE}/layer_2_application/ports/TicketPort.ts`] = emitStagePort(port, PROJECT);
  stored[`${STAGE_MODULE}/layer_2_application/ports/Ports.ts`] = emitStagePortsIndex(index, PROJECT);
  stored[`l4/${STAGE_MODULE}/ontology/Ticket.defs.ts`] = ONTOLOGY;
  stored[`l4/${STAGE_MODULE}/rules.defs.ts`] = RULES;
  const read = stageDef('ReadTicket', {});
  const save = stageDef('SaveTicket', {
    description: 'Save the title of one ticket.',
    input: [
      { name: 'id', type: 'string', required: true },
      { name: 'version', type: 'number', required: true },
      { name: 'title', type: 'string', required: true },
    ],
    reads: [],
    writes: [{ port: 'TicketPort', function: 'update', fields: ['title'] }],
    transaction: true,
  });
  for (const def of [read, save]) {
    stored[`${STAGE_MODULE}/layer_2_application/usecases/${def.name}.defs.ts`] = `export const definition = ${JSON.stringify(def)} as const;\n`;
  }
  return stored;
}

function withGap(stored: Record<string, string>): void {
  const gap = stageDef('HoldTicket', {
    description: 'The shelf limit is not defined.',
    output: [],
    reads: [],
    gaps: [{ name: 'l4Gap.shelf', text: 'The shelf limit is not defined.' }],
    errors: [{ code: 'l4Gap.shelf', category: 'unavailable', defaultTextEn: 'The shelf limit is not defined.', i18nKey: 'ticketDesk.errors.l4Gap.shelf' }],
  });
  stored[`${STAGE_MODULE}/layer_2_application/usecases/${gap.name}.defs.ts`] = `export const definition = ${JSON.stringify(gap)} as const;\n`;
}

const answer = (body: string) => ({ body, helpers: '', unexplained: [] as string[] });

const READ_BODY = `/**
 * Reads one ticket by id. It does not change the ticket.
 */
const found = await ports.ticket.read_byId(input.id);
if (!found) throw Object.assign(new Error('Not found.'), { code: 'NOT_FOUND' });
return { ticket: found };`;

const SAVE_BODY = `/**
 * Saves the title of one ticket. It does not close the ticket.
 */
const ticket = await ports.transaction(async (bound) => bound.ticket.update(input.id, input.version, { title: input.title }));
return { ticket };`;

const GAP_BODY = `/**
 * Does not read or write a ticket. The shelf limit is a gap: l4Gap.shelf.
 */
throw Object.assign(new Error('The shelf limit is not defined.'), { code: 'l4Gap.shelf' });`;

void test('d1_495 s1: the prompt header is code, in English, and names no module', () => {
  const prompt = readFileSync(join(here, 'prompt.md'), 'utf8');
  const header = prompt.split('\n').slice(0, 3).join('\n');
  assert.match(header, /<!-- modelType: code -->/);
  assert.equal(/ticketDesk|manutencao|frota/iu.test(prompt), false);
  assert.match(promptFor('code'), /<!-- modelType: code -->/);
  assert.match(promptFor('reasoning'), /<!-- modelType: reasoning -->/);
});

void test('d1_495 s1: a read and a write of the ticket desk compile, and the next round asks nothing', async () => {
  useRealUsecaseCompiler();
  const io = memoryIo(files());
  const read = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', answer(READ_BODY), []);
  assert.deepEqual(read.problems, [], read.problems.join('\n'));
  assert.equal(read.outcome, 'accepted');
  const save = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'SaveTicket', answer(SAVE_BODY), []);
  assert.deepEqual(save.problems, [], save.problems.join('\n'));
  assert.equal(save.outcome, 'accepted');
  assert.match(io.files[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`] ?? '', /ports\.transaction/);
  const again = await usecaseWork(io, STAGE_MODULE, false);
  assert.equal(again.filter(row => row.pending).length, 0);
});

void test('d1_495 s1: a JSDoc that misses a rule is refused, and an HTTP status is refused', () => {
  const ruled = stageDef('SaveTicket', { rules: [{ rule: 'titleRequired', how: 'The title is present.' }] });
  const missing = checkStageUsecase(ruled, answer(`/**\n * Saves a title.\n */\nreturn { ticket: { id: input.id, version: input.version, title: input.title } };`));
  assert.ok(missing.some(line => line.includes('titleRequired')));
  const status = checkStageUsecase(stageDef('ReadTicket', {}), answer(`${READ_BODY}\nthrow Object.assign(new Error('missing'), { status: 404 });`));
  assert.ok(status.some(line => /HTTP status/u.test(line)));
});

void test('d1_495 s1: a gap throws the declared error', async () => {
  useRealUsecaseCompiler();
  const stored = files();
  withGap(stored);
  const io = memoryIo(stored);
  const held = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'HoldTicket', answer(GAP_BODY), []);
  assert.deepEqual(held.problems, [], held.problems.join('\n'));
  assert.match(io.files[`${STAGE_MODULE}/layer_2_application/usecases/HoldTicket.ts`] ?? '', /l4Gap\.shelf/);
});

void test('d1_508 s1: an entity status passes, an HTTP status is refused, and a conditional gap may return', () => {
  const portCall = `/**
 * Reads one ticket by id. It does not change the ticket.
 */
const found = await ports.ticket.read_byId({ status: "open" });
if (!found) throw Object.assign(new Error('Not found.'), { code: 'NOT_FOUND' });
return { ticket: found };`;
  assert.deepEqual(checkStageUsecase(stageDef('ReadTicket', {}), answer(portCall)), []);
  const http = checkStageUsecase(stageDef('ReadTicket', {}), answer(`${READ_BODY}\nreturn { statusCode: 404 };`));
  assert.ok(http.some(line => /HTTP status/u.test(line)));
  const gap = stageDef('HoldTicket', {
    gaps: [{ name: 'l4Gap.shelf', text: 'The shelf limit is not defined.' }],
  });
  const branched = `/**
 * Holds one ticket when the shelf is known. The shelf limit is a gap: l4Gap.shelf.
 */
if (!input.shelf) throw Object.assign(new Error('The shelf limit is not defined.'), { code: 'l4Gap.shelf' });
return { ticket: { id: input.id, version: 1, title: input.title } };`;
  assert.deepEqual(checkStageUsecase(gap, answer(branched)), []);
  const missingThrow = checkStageUsecase(gap, answer(`/**
 * Holds one ticket.
 */
return { ticket: { id: input.id, version: 1, title: input.title } };`));
  assert.ok(missingThrow.some(line => line.includes('l4Gap.shelf') && line.includes('does not throw')));
});

void test('d1_495 s1: two tsc refusals select reasoning, and the fourth writes USECASE_NOT_DEFINED', async () => {
  useUsecaseCompiler(() => 'usecases/ReadTicket.ts(1,1): error TS2322: Type number is not assignable to type string.');
  const io = memoryIo(files());
  const aliases: Array<'code' | 'reasoning'> = [];
  for (let call = 0; call < 4; call += 1) {
    aliases.push(await promptAlias(io, STAGE_MODULE, 'ReadTicket'));
    await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', answer(READ_BODY), []);
  }
  assert.deepEqual(aliases, ['code', 'code', 'reasoning', 'reasoning']);
  const written = io.files[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.ts`] ?? '';
  assert.match(written, /USECASE_NOT_DEFINED/);
  assert.equal(written.includes('NOT_FOUND'), false);
  assert.match(written, /TS2322/);
  const again = await usecaseWork(io, STAGE_MODULE, false);
  assert.equal(again.find(row => row.name === 'ReadTicket')?.pending, false);
  useRealUsecaseCompiler();
});

const PAID = ['provider: openai model:m cost:$0.6 llmTime: 00:00:01'];

void test('d1_495 s6: two paid answers of 0.6 under a ceiling of 1 stop the next call', async () => {
  useUsecaseCompiler(() => '');
  const io = memoryIo(files());
  await openRun(io, STAGE_MODULE, 'task-cost', 10, 1);
  const first = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', answer(READ_BODY), PAID);
  assert.equal(first.outcome, 'accepted');
  const second = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'SaveTicket', answer(SAVE_BODY), PAID);
  assert.equal(second.outcome, 'accepted');
  assert.match(io.files[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`] ?? '', /ports\.transaction/);
  const run = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/_run.json`] ?? '{}') as { cost: number; active: boolean; stoppedBy: string; calls: number };
  assert.equal(run.cost, 1.2);
  assert.equal(run.active, false);
  assert.equal(run.stoppedBy, 'cost');
  const calls = run.calls;
  assert.equal(await gateCall(io, STAGE_MODULE, 'task-cost'), 'cost');
  const after = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/_run.json`] ?? '{}') as { calls: number };
  assert.equal(after.calls, calls);
  useRealUsecaseCompiler();
});

void test('d1_495 s6: a use case that reads A and types B compiles with entities/B.ts', async () => {
  useRealUsecaseCompiler();
  const stored = files();
  stored[`${STAGE_MODULE}/layer_3_domain/entities/Desk.ts`] = 'export type Desk = { id: string; version: number; title: string };\n';
  stored[`l4/${STAGE_MODULE}/ontology/Desk.defs.ts`] = 'export const desk = { entityId: "Desk" } as const;\n';
  const typed = stageDef('ReadDesk', { output: [{ name: 'desk', type: 'Desk', required: true }] });
  stored[`${STAGE_MODULE}/layer_2_application/usecases/ReadDesk.defs.ts`] = `export const definition = ${JSON.stringify(typed)} as const;\n`;
  const io = memoryIo(stored);
  const body = `/**
 * Reads one ticket and returns it as a desk. It does not change the ticket.
 */
const found = await ports.ticket.read_byId(input.id);
if (!found) throw Object.assign(new Error('Not found.'), { code: 'NOT_FOUND' });
return { desk: found };`;
  const accepted = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadDesk', answer(body), []);
  assert.deepEqual(accepted.problems, [], accepted.problems.join('\n'));
  assert.equal(accepted.outcome, 'accepted');
});

void test('d1_506 s2: a stage use case refused to the end writes the stub', async () => {
  useRealUsecaseCompiler();
  const io = memoryIo(files());
  const bad = answer('return { ticket: { id: input.id } };');
  const first = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', bad, []);
  assert.equal(first.outcome, 'repair');
  const second = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', bad, []);
  assert.equal(second.outcome, 'accepted');
  const written = io.files[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.ts`] ?? '';
  assert.match(written, /code: "USECASE_NOT_DEFINED"/);
  assert.match(written, /This use case is not defined\./);
  assert.equal(written.includes('NOT_FOUND'), false);
  const record = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/ReadTicket.json`] ?? '{}') as { status: string; reportNote: string; body: string; problems: string[] };
  assert.equal(record.status, 'accepted');
  assert.match(record.reportNote, /^notGenerated: ReadTicket: /u);
  assert.ok(record.problems.length > 0);
  assert.equal(record.body, bad.body);
});

void test('d1_506 s2: a stopped stage use case writes the stub', async () => {
  const io = memoryIo(files());
  const payload = { body: 'return {};', helpers: '', unexplained: ['ticket'] };
  const stopped = await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', payload, []);
  assert.equal(stopped.outcome, 'accepted');
  const written = io.files[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.ts`] ?? '';
  assert.match(written, /does not explain ticket/u);
  const record = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/ReadTicket.json`] ?? '{}') as { status: string; reportNote: string };
  assert.equal(record.status, 'accepted');
  assert.match(record.reportNote, /^notGenerated: ReadTicket: STOPPED ReadTicket: the def does not explain ticket$/u);
});

void test('d1_506 s2: an old failed record without a file becomes a stub when the step opens', async () => {
  const stored = files();
  const io = memoryIo(stored);
  const defText = stored[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.defs.ts`] ?? '';
  const hash = packageHash(JSON.stringify(parseDefsText(defText)));
  io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/ReadTicket.json`] = `${JSON.stringify({
    defHash: hash, calls: 1, attempts: 2, status: 'failed', problems: ['the body is empty'], body: 'old', helpers: '', unexplained: [], cost: 0, model: '',
  })}\n`;
  await stubClosedStage(io, PROJECT, STAGE_MODULE);
  const written = io.files[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.ts`] ?? '';
  assert.match(written, /the body is empty/u);
  const record = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/ReadTicket.json`] ?? '{}') as { status: string; reportNote: string; calls: number };
  assert.equal(record.status, 'accepted');
  assert.equal(record.calls, 1);
  assert.equal(record.reportNote, 'notGenerated: ReadTicket: the body is empty');
  assert.equal(io.files[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`], undefined);
});

void test('d1_508 s3: an accepted stub whose file is the old declared error is rewritten without a call', async () => {
  const stored = files();
  const defText = stored[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.defs.ts`] ?? '';
  const hash = packageHash(JSON.stringify(parseDefsText(defText)));
  const reason = 'the body is empty';
  const old = emitStageUsecaseFile(stageDef('ReadTicket', {}), PROJECT, STAGE_MODULE, '  throw Object.assign(new Error("Not found."), { code: "NOT_FOUND", reason: "the body is empty" });', '');
  stored[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.ts`] = old;
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/ReadTicket.json`] = `${JSON.stringify({
    defHash: hash, calls: 4, attempts: 4, status: 'accepted', problems: [reason], body: 'old', helpers: '', unexplained: [], cost: 0, model: '',
    reportNote: `notGenerated: ReadTicket: ${reason}`,
  })}\n`;
  const saveRef = `${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.defs.ts`;
  stored[saveRef] = (stored[saveRef] ?? '').replace('"transaction":true', '"transaction":true,"notGenerated":true');
  const saveHash = packageHash(JSON.stringify(parseDefsText(stored[saveRef] ?? '')));
  const modelStub = 'export async function saveTicket() { throw new Error("model"); }\n';
  stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`] = modelStub;
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/SaveTicket.json`] = `${JSON.stringify({
    defHash: saveHash, calls: 2, attempts: 2, status: 'accepted', problems: [], body: '', helpers: '', unexplained: [], cost: 0, model: '',
    reportNote: 'notGenerated: SaveTicket: written by the model',
  })}\n`;
  const io = memoryIo(stored);
  await stubClosedStage(io, PROJECT, STAGE_MODULE);
  const written = io.files[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.ts`] ?? '';
  assert.equal(written, emitStageNotGenerated(stageDef('ReadTicket', {}), PROJECT, STAGE_MODULE, reason));
  const record = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/ReadTicket.json`] ?? '{}') as { calls: number; status: string };
  assert.equal(record.calls, 4);
  assert.equal(record.status, 'accepted');
  assert.equal(io.files[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`], modelStub);
});

void test('d1_495 s1: a field name with dots becomes a nested type, and an object under which a field is required is required', () => {
  const def = stageDef('readNested', {
    input: [{ name: 'id', type: 'string', required: true }, { name: 'details.ext.counter', type: 'number', required: false }],
    output: [{ name: 'details.ext.counter', type: 'number', required: true }, { name: 'details.note', type: 'string', required: false }],
  });
  const source = emitStageUsecaseFile(def, PROJECT, STAGE_MODULE, '  throw new Error(\'x\');', '');
  assert.match(source, /export interface readNestedInput \{\n {2}id: string;\n {2}details\?: \{\n {4}ext\?: \{\n {6}counter\?: number;/u);
  assert.match(source, /export interface readNestedOutput \{\n {2}details: \{\n {4}ext: \{\n {6}counter: number;\n {4}\};\n {4}note\?: string;/u);
  assert.equal(source.includes('details.ext'), false);
  assert.throws(() => emitStageUsecaseFile(stageDef('clash', { input: [{ name: 'a', type: 'string', required: true }, { name: 'a.b', type: 'string', required: true }] }), PROJECT, STAGE_MODULE, '', ''), /both a value and the start of a path/u);
});

void test('d1_512 g2: an optional nullable input is emitted as T | null and only the entity is imported', () => {
  const source = emitStageUsecaseFile(stageDef('clearLink', {
    input: [
      { name: 'campo', type: 'string | null', required: false },
      { name: 'row', type: 'Ticket | null', required: false },
    ],
    output: [{ name: 'ok', type: 'boolean', required: true }],
  }), PROJECT, STAGE_MODULE, '  return { ok: true };', '');
  assert.match(source, /campo\?: string \| null;/u);
  assert.match(source, /import type \{ Ticket \} from /u);
  assert.equal(source.includes('import type { null'), false);
  assert.equal(source.includes('string | null }'), false);
});

const PAGE_FNS = new Set(['person.locate_users']);

void test('d1_512 g3b: a paged port call without a cursor loop is refused, a loop is accepted, and the check is idle without the set', () => {
  const once = `/**
 * Lists people. It does not write.
 */
const result = await ports.person.locate_users(input.nome, "all", "desk.Person", "with");
return { rows: result.items };`;
  const refused = checkStageUsecase(stageDef('ListPeople', {}), answer(once), PAGE_FNS);
  assert.deepEqual(refused, ['read every page: person.locate_users returns nextCursor; pass cursor and loop until nextCursor is absent']);
  const looped = `/**
 * Lists people. It does not write.
 */
const rows: string[] = [];
let cursor: string | undefined;
do {
  const page = await ports.person.locate_users("", "all", "desk.Person", "with", undefined, cursor);
  rows.push(...page.items);
  cursor = page.nextCursor;
} while (cursor !== undefined);
return { rows };`;
  assert.deepEqual(checkStageUsecase(stageDef('ListPeople', {}), answer(looped), PAGE_FNS), []);
  const plain = `/**
 * Reads one row. It does not write.
 */
const found = await ports.person.read_byId(input.id);
return { row: found };`;
  assert.deepEqual(checkStageUsecase(stageDef('ReadOne', {}), answer(plain), PAGE_FNS), []);
  assert.deepEqual(checkStageUsecase(stageDef('ListPeople', {}), answer(once)), []);
});

void test('d1_512 g3c: a paged call through the ports.transaction callback is the same rule', () => {
  const doc = `/**
 * Lists people inside a write. It does not publish.
 */
`;
  const bare = `${doc}await ports.transaction(async tx => {
  const page = await tx.person.locate_users(input.nome, "all", "desk.Person", "with");
  return { rows: page.items };
});`;
  assert.deepEqual(checkStageUsecase(stageDef('ListPeople', {}), answer(bare), PAGE_FNS), ['read every page: person.locate_users returns nextCursor; pass cursor and loop until nextCursor is absent']);
  const looped = `${doc}await ports.transaction(async tx => {
  const rows: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await tx.person.locate_users("", "all", "desk.Person", "with", undefined, cursor);
    rows.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return { rows };
});`;
  assert.deepEqual(checkStageUsecase(stageDef('ListPeople', {}), answer(looped), PAGE_FNS), []);
  const other = `${doc}await other(async tx => {
  const page = await tx.person.locate_users(input.nome, "all", "desk.Person", "with");
  return { rows: page.items };
});`;
  assert.deepEqual(checkStageUsecase(stageDef('ListPeople', {}), answer(other), PAGE_FNS), []);
});

void test('d1_556 s1: the package of a case says what each notice takes, only when the def says it', () => {
  const packageOf = (events: StageUsecaseDef['events']): string => stageUsecasePackage({
    def: stageDef('SaveTicket', { events }), project: PROJECT, moduleName: STAGE_MODULE,
    l4ByEntity: { Ticket: ONTOLOGY }, rulesText: RULES, portsTs: {}, domainTs: {}, errorsTs: '',
  });
  const base = { name: 'ticketFiled', on: 'Ticket.update', entity: 'Ticket' };
  const approved = 'Publishes that a ticket was filed: its id and its title.';
  const carries = ['Ticket.id', 'Ticket.title'];
  const eventsOf = (text: string): string => /^# Events\n[\s\S]*?(?=\n\n# )/mu.exec(text)?.[0] ?? '';
  const limit = 'Leave every other optional field of the record out of the payload.';
  const both = eventsOf(packageOf([{ ...base, publishes: approved, carries }]));
  console.log(both);
  assert.equal(both, `# Events\n- ticketFiled, after Ticket.update: carries only Ticket.id, Ticket.title. Approved: "${approved}"\n${limit}`);
  assert.equal(eventsOf(packageOf([{ ...base, publishes: approved }])), `# Events\n- ticketFiled, after Ticket.update: Approved: "${approved}"\n${limit}`);
  assert.equal(eventsOf(packageOf([{ ...base, carries }, { ...base, name: 'ticketSeen' }])), `# Events\n- ticketFiled, after Ticket.update: carries only Ticket.id, Ticket.title.\n${limit}`);
  assert.equal(eventsOf(packageOf([base])), '');
  assert.equal(eventsOf(packageOf([])), '');
});

const ticketRef = (name: string): string => `${STAGE_MODULE}/layer_2_application/usecases/${name}.ts`;
const recordRef = `${STAGE_MODULE}/pipeline/agentMaterializeL1/usecases/ReadTicket.json`;
const askedCases = async (io: ReturnType<typeof memoryIo>, taskId: string): Promise<string[]> => (await usecaseWork(io, STAGE_MODULE, false, undefined, { taskId })).filter(row => row.pending).map(row => row.name);

void test('d1_552 s1: with no record and every file, no use case is asked; without one file, only that one', async () => {
  const stored = files();
  stored[ticketRef('ReadTicket')] = 'export {};\n';
  stored[ticketRef('SaveTicket')] = 'export {};\n';
  const io = memoryIo(stored);
  assert.deepEqual(await askedCases(io, 'task-b'), []);
  delete io.files[ticketRef('SaveTicket')];
  assert.deepEqual(await askedCases(io, 'task-b'), ['SaveTicket']);
});

void test('d1_552 s1: a use case with a failure record is work in the next run and not in the same one', async () => {
  useRealUsecaseCompiler();
  const stored = files();
  stored[ticketRef('SaveTicket')] = 'export {};\n';
  const io = memoryIo(stored);
  const bad = answer('return { ticket: { id: input.id } };');
  for (let call = 0; call < 2; call += 1) {
    await countUsecaseCall(io, STAGE_MODULE, 'ReadTicket', 'task-a');
    await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', bad, []);
  }
  assert.deepEqual(await askedCases(io, 'task-a'), []);
  assert.deepEqual(await askedCases(io, 'task-b'), ['ReadTicket']);
  await resetUsecaseRound(io, STAGE_MODULE, 'ReadTicket', false, 'task-b');
  // Opened and never asked: the next run still sees the failure.
  assert.deepEqual(await askedCases(io, 'task-c'), ['ReadTicket']);
  await countUsecaseCall(io, STAGE_MODULE, 'ReadTicket', 'task-c');
  assert.equal((await acceptUsecase(io, PROJECT, STAGE_MODULE, 'ReadTicket', answer(READ_BODY), [])).outcome, 'accepted');
  const record = JSON.parse(io.files[recordRef] ?? '{}') as { reportNote?: string; retrying?: boolean };
  assert.deepEqual([record.reportNote, record.retrying], [undefined, undefined]);
  assert.deepEqual(await askedCases(io, 'task-d'), []);
});

void test('d1_552 s1: a use case whose def says notGenerated is written by code and never asked', async () => {
  const stored = files();
  stored[ticketRef('ReadTicket')] = 'export {};\n';
  stored[ticketRef('SaveTicket')] = 'export {};\n';
  const def = stageDef('LendTicket', { notGenerated: true, output: [], reads: [] } as Partial<StageUsecaseDef>);
  stored[`${STAGE_MODULE}/layer_2_application/usecases/LendTicket.defs.ts`] = `export const definition = ${JSON.stringify(def)} as const;\n`;
  const io = memoryIo(stored);
  assert.deepEqual(await askedCases(io, 'task-a'), []);
  await stubClosedStage(io, PROJECT, STAGE_MODULE);
  assert.match(io.files[ticketRef('LendTicket')] ?? '', /USECASE_NOT_DEFINED/u);
  assert.deepEqual(await askedCases(io, 'task-b'), []);
});
