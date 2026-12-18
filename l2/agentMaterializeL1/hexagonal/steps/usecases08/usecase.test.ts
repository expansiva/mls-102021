/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecase.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { L1PortDef, PortFunction } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';
import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { emitUsecaseFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.js';
import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { checkUsecaseAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/checkUsecase.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecases.js';
import { createAgent as createFn } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecaseFn.js';
import { createAgent as createJoin } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecaseJoin.js';
import { acceptUsecase, useRealUsecaseCompiler, useUsecaseCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { ANSWER_SCHEMA, citedRulesOf, portEntitiesOf, readUsecaseAnswer, usecasePackage } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

useStepPrompt('usecases08', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));

// A library: lend a book to a member (a table), publish that it was lent.
const PROJECT = 9003;
const MODULE = 'library';
const DEF = {
  artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId: 'LendBook', purpose: 'Lend a book to the member that asks.',
  input: { bookId: { type: 'string', required: true }, days: { type: 'integer', required: true }, actor: { type: 'SessionActor', required: true } },
  output: { 'book.id': { type: 'string', required: true }, 'book.dueIn': { type: 'integer', required: true } },
  actor: { from: 'input.actor' },
  reads: [{ as: 'book', entity: 'Book', store: 'table', capability: 'read.byId', port: 'BookPort', function: 'read_byId' }],
  checks: [
    { grant: 'browse', when: 'the book is not found', error: 404 },
    { rule: 'maxLoanDays', when: 'input.days is above the maximum of the rule', error: 422 },
  ],
  computes: [{ field: 'book.dueIn', rule: 'maxLoanDays', formula: 'The days of the loan, as asked.' }],
  writes: [{ entity: 'Book', store: 'table', operation: 'update', fields: ['status'], port: 'BookPort', function: 'update' }],
  events: [{ eventId: 'bookLent', on: 'Book.update', payload: 'the book' }],
  transaction: 'one',
  authority: [{ actor: 'member', grant: 'lend', entity: 'Book', access: 'write', disclosure: 'fullRecord', for: 'book' }],
  serves: [],
} as unknown as L1UsecaseDef;

const PORT = 'export interface BookRecord { id: string; version: number; status: string }\nexport interface BookPort {\n  read_byId(id: string): Promise<BookRecord | null>;\n  update(id: string, expectedVersion: number, patch: Partial<BookRecord>): Promise<BookRecord>;\n}\n';

function portDef(entityId: string, moduleName: string, functions: PortFunction[]): L1PortDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Port',
    artifactId: `${entityId}Port`,
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId,
      family: 'tdm',
      entityType: 'row',
      source: `l4/${moduleName}/ontology/${entityId}.defs.ts`,
      record: { fields: [
        { name: 'id', type: 'string', required: true },
        { name: 'version', type: 'number', required: true },
        { name: 'status', type: 'string', required: true },
      ] },
      functions,
      notImplemented: [],
    },
  };
}

const fnOf = (name: string, description: string, returns: string, patch = false): PortFunction => ({
  capability: name,
  function: name,
  description,
  params: patch
    ? [{ name: 'id', type: 'string' }, { name: 'expectedVersion', type: 'number' }, { name: 'patch', type: 'Partial<Row>' }]
    : [{ name: 'id', type: 'string' }],
  returns,
});

const BOOK = portDef('Book', MODULE, [
  fnOf('read_byId', 'Reads one book.', 'Row | null'),
  fnOf('update', 'Changes a book.', 'Row', true),
]);
const GOOD = {
  body: [
    'const book = await ports.book.read_byId(input.bookId);',
    'if (!book) refuseBrowse();',
    'if (input.days > 14) refuseMaxLoanDays();',
    "const lent = await ports.book.update(book.id, book.version, { status: 'lent' });",
    'await ports.events.bookLent(lent);',
    'return { book: { id: lent.id, dueIn: input.days } };',
  ].join('\n'),
  helpers: '',
  unexplained: [],
};

void test('d1_477 s2: the package has the head the code writes, the ports it may call, the checks, the computes, the writes, the events and the text of the rules it cites', () => {
  const text = usecasePackage({ def: DEF, project: PROJECT, moduleName: MODULE, ports: { Book: BOOK }, events: [{ eventId: 'bookLent', entityId: 'Book' }], rules: { maxLoanDays: 'A loan lasts at most 14 days.' }, language: 'pt' });
  assert.match(text, /# Head of the file[\s\S]*export interface LendBookInput \{\n  bookId: string;\n  days: number;\n  actor: SessionActor;\n\}/u);
  assert.match(text, /export async function lendBook\(input: LendBookInput, ports: Ports\): Promise<LendBookOutput> \{\n  \/\* the body is yours \*\/\n\}/u);
  assert.match(text, /## ports\.book\n```ts\nexport interface BookRecord/u);
  // the refusals are written by the code in the head: one function for each check, the message of a rule is its text, a 404 is the fixed sentence of the language
  assert.match(text, /function refuseBrowse\(\): never \{\n  throw new AppError\("NOT_FOUND", "Não encontrado\.", 404\);/u);
  assert.match(text, /function refuseMaxLoanDays\(\): never \{\n  throw new AppError\("maxLoanDays", "A loan lasts at most 14 days\.", 422\);/u);
  assert.match(text, /# Rules cited\n- maxLoanDays: A loan lasts at most 14 days\./u);
  assert.match(text, /- bookLent: the record of Book/u);
  assert.match(text, /# Checks[\s\S]*"error": 404/u);
  assert.match(text, /# Computes[\s\S]*The days of the loan, as asked\./u);
  assert.deepEqual(portEntitiesOf(DEF), ['Book']);
  assert.deepEqual(citedRulesOf(DEF), ['maxLoanDays']);
});

void test('d1_477 s2: a port, a rule or an event the def names and the module does not have stops the package with its name', () => {
  const base = { def: DEF, project: PROJECT, moduleName: MODULE, ports: { Book: BOOK }, events: [{ eventId: 'bookLent', entityId: 'Book' }], rules: { maxLoanDays: 'x' } };
  assert.throws(() => usecasePackage({ ...base, ports: {} }), /the port of Book is not in the module/u);
  assert.throws(() => usecasePackage({ ...base, rules: {} }), /the rule maxLoanDays cited by LendBook is not in the L4/u);
  assert.throws(() => usecasePackage({ ...base, events: [] }), /the event bookLent of LendBook is not an outbound event of the module/u);
});

void test('d1_477 s2: the answer is read from the tool; a shape that is not the one is not an answer', () => {
  assert.deepEqual(readUsecaseAnswer([{ type: 'flexible', result: { toolName: 'writeUsecase', arguments: JSON.stringify(GOOD) } }]), GOOD);
  assert.throws(() => readUsecaseAnswer({ arguments: { body: 'x' } }), /needs body, helpers and unexplained/u);
  assert.deepEqual(ANSWER_SCHEMA.required, ['body', 'helpers', 'unexplained']);
});

void test('d1_479 s8: a table update takes the version the caller read', () => {
  const packed = usecasePackage({ def: DEF, project: PROJECT, moduleName: MODULE, ports: { Book: BOOK }, events: [{ eventId: 'bookLent', entityId: 'Book' }], rules: { maxLoanDays: 'A loan lasts at most 14 days.' }, language: 'pt' });
  assert.match(packed, /update\(id, expectedVersion, patch\)/u);
  assert.match(packed, /input\.version/u);
  const here = dirname(fileURLToPath(import.meta.url));
  assert.match(readFileSync(join(here, 'prompt.md'), 'utf8'), /expectedVersion/u);
  assert.match(readFileSync(join(here, '../l1adapters06/prompt.md'), 'utf8'), /version: expectedVersion/u);
  assert.match(readFileSync(join(here, '../l1adapters06/loop.ts'), 'utf8'), /version: expectedVersion/u);
  assert.deepEqual(checkUsecaseAnswer(DEF, GOOD), []);
  const literal = GOOD.body.replace('ports.book.update(book.id, book.version,', 'ports.book.update(book.id, 3,');
  assert.match(checkUsecaseAnswer(DEF, { ...GOOD, body: literal }).join('\n'), /never a numeric literal/u);
  const fromInput = GOOD.body.replace('ports.book.update(book.id, book.version,', 'ports.book.update(book.id, input.version,');
  assert.deepEqual(checkUsecaseAnswer(DEF, { ...GOOD, body: fromInput }), []);
});

void test('d1_477 s2: a body that does what the def says passes the conference', () => {
  assert.deepEqual(checkUsecaseAnswer(DEF, GOOD), []);
});

void test('d1_477 s2: the conference refuses what the def does not allow, by name', () => {
  const refuse = (patch: Partial<typeof GOOD>): string => checkUsecaseAnswer(DEF, { ...GOOD, ...patch }).join('\n');
  assert.match(refuse({ body: GOOD.body.replace('ports.book.update', 'ports.book.delete') }), /ports\.book\.delete is not a read or a write of the def[\s\S]*ports\.book\.update is in the def and the body never calls it/u);
  assert.match(refuse({ body: GOOD.body.replace('ports.events.bookLent(lent)', 'void lent') }), /ports\.events\.bookLent is in the def and the body never publishes it/u);
  assert.match(refuse({ body: `${GOOD.body}\nawait ports.events.other(lent);` }), /ports\.events\.other is not an event of the def/u);
  assert.match(refuse({ body: GOOD.body.replace('refuseMaxLoanDays();', 'void 0;') }), /refuseMaxLoanDays\(\) is a check of the def \(422\) and the body never calls it/u);
  assert.match(refuse({ body: GOOD.body.replace('refuseBrowse()', "(() => { throw new AppError('X', 'x', 404); })()") }), /the refusals are the head's[\s\S]*refuseBrowse\(\) is a check of the def \(404\)/u);
  assert.match(refuse({ body: `const x = ctx.mdm;\n${GOOD.body}` }), /forbidden: ctx/u);
  assert.match(refuse({ body: `${GOOD.body}\nconst all = ports;` }), /`ports` is used only as ports\.<entity>\.<function>/u);
  assert.match(refuse({ helpers: "import { x } from './x.js';" }), /the helpers has an import or an export/u);
  assert.match(refuse({ body: '' }), /the body is empty/u);
  assert.match(refuse({ body: `await ctx.data.runInTransaction(async () => 1);\n${GOOD.body}` }), /forbidden: a transaction/u);
});

void test('d1_477 s2: the file joined by code compiles with strict against the ports and the assembly; a body that breaks the signature does not', () => {
  const assembly = emitAssembly({ moduleName: MODULE, project: PROJECT, entities: [{ entityId: 'Book', family: 'tdm' }], grants: [{ grantId: 'lend', actorRef: 'member', scopeMode: 'own' }], events: [{ eventId: 'bookLent', entityId: 'Book' }] });
  const siblings = [
    { rel: 'layer_2_application/ports/Ports.ts', text: "import type { BookPort, BookRecord } from './BookPort.js';\nexport interface SessionActor { mdmId: string | null; organization: string; roles: string[] }\nexport interface Ports { book: BookPort; events: { bookLent(payload: BookRecord): Promise<{ eventId: string }> }; readonly sessionActor: SessionActor; transaction<T>(cb: (ports: Ports) => Promise<T>): Promise<T>; }\n" },
    { rel: 'layer_1_external/assembly.ts', text: assembly },
    { rel: 'layer_2_application/ports/BookPort.ts', text: PORT },
    { rel: 'layer_1_external/adapters/BookAdapter.ts', text: `import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\nimport type { ITableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';\nimport type { BookPort, BookRecord } from '../../layer_2_application/ports/BookPort.js';\nexport class BookAdapter implements BookPort { constructor(private readonly repo: ITableRepository<BookRecord>, private readonly ctx: RequestContext) { void this.repo; void this.ctx; } async read_byId(): Promise<BookRecord | null> { return null; } async update(): Promise<BookRecord> { throw new Error('x'); } }\n` },
    { rel: 'layer_1_external/persistence/BookTable.ts', text: "export const tableDefinition = { repositoryName: 'book' } as const;\n" },
  ];
  const compile = (body: string): string => compileUsecaseTree({ project: PROJECT, moduleName: MODULE, usecaseRel: 'layer_2_application/usecases/LendBook.ts', siblings, source: emitUsecaseFile(DEF, { body, helpers: '' }, PROJECT, MODULE) });
  assert.equal(compile(GOOD.body), '');
  const withField = {
    ...DEF,
    checks: [...DEF.checks, { rule: 'Book.status', when: 'the member is not active', error: 403 as const }],
  } as L1UsecaseDef;
  const fieldBody = GOOD.body.replace('return { book:', "if (book.status !== 'active') refuseBookStatus();\nreturn { book:");
  const emitted = emitUsecaseFile(withField, { body: fieldBody, helpers: '' }, PROJECT, MODULE, {
    rules: { maxLoanDays: 'A loan lasts at most 14 days.' },
    language: 'en',
    fields: { 'Book.status': 'Only an active member receives a book.' },
  });
  assert.match(emitted, /function refuseBookStatus\(\): never \{\n  throw new AppError\("Book\.status", "Only an active member receives a book\.", 403\);/u);
  assert.equal(compileUsecaseTree({ project: PROJECT, moduleName: MODULE, usecaseRel: 'layer_2_application/usecases/LendBook.ts', siblings, source: emitted }), '');
  // a field the output does not have, and a port function the port does not have: the compiler says it, for the file of the use case only
  assert.match(compile(GOOD.body.replace('dueIn: input.days', 'due: input.days')), /LendBook\.ts\(\d+,\d+\): error TS/u);
  assert.match(compile(GOOD.body.replace('ports.book.update(', 'ports.book.upsert(')), /error TS2339/u);
});

void test('d1_477 s2: the port of the package has only the functions the def uses, with their comments, and the record', () => {
  const readOnly = { ...DEF, writes: [] } as L1UsecaseDef;
  const text = usecasePackage({ def: readOnly, project: PROJECT, moduleName: MODULE, ports: { Book: BOOK }, events: [{ eventId: 'bookLent', entityId: 'Book' }], rules: { maxLoanDays: 'x' }, language: 'en' });
  assert.match(text, /export interface BookRecord/u);
  assert.match(text, /read_byId\(id: string\): Promise<BookRecord \| null>;/u);
  assert.doesNotMatch(text, /update\(/u);
  const both = usecasePackage({ def: DEF, project: PROJECT, moduleName: MODULE, ports: { Book: BOOK }, events: [{ eventId: 'bookLent', entityId: 'Book' }], rules: { maxLoanDays: 'x' }, language: 'en' });
  assert.match(both, /Changes a book[\s\S]*update\(/u);
});

void test('d1_479 s4: the package takes the asked function from the def; marks in the phrase do not cut it', () => {
  const phrase = 'Lists open shelves; an open ( and a < and a } and a { stay in the phrase.';
  const shelf = portDef('Shelf', MODULE, [
    fnOf('read_byId', 'Reads one shelf.', 'Row | null'),
    fnOf('list_open', phrase, 'Row | null'),
    fnOf('update', 'Writes a shelf.', 'Row', true),
  ]);
  const def = {
    ...DEF,
    usecaseId: 'ListOpenShelves',
    reads: [{ as: 'rows', entity: 'Shelf', store: 'table', capability: 'list.open', port: 'ShelfPort', function: 'list_open' }],
    writes: [],
    events: [],
    checks: [],
    computes: [],
  } as L1UsecaseDef;
  const packed = usecasePackage({ def, project: PROJECT, moduleName: MODULE, ports: { Shelf: shelf }, events: [], rules: {} });
  assert.match(packed, /# Ports you may call[\s\S]*list_open\(id: string\): Promise<ShelfRecord \| null>;/u);
  assert.match(packed, /Lists open shelves; an open \( and a < and a \} and a \{ stay in the phrase\./u);
  assert.doesNotMatch(packed, /read_byId\(/u);
  assert.doesNotMatch(packed, /update\(/u);
  assert.equal(shelf.data.functions[1]?.description, phrase);
});

void test('d1_477 s2ccb r1: the loop repairs a body that reads a computed derived the def does not cite, and accepts the one that cites it', async () => {
  const moduleName = 'accounts';
  const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
  const usecase = (usecaseId: string, output: Record<string, unknown>) => ({
    artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId, purpose: usecaseId,
    input: { accountId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } },
    output, actor: { from: 'input.actor' },
    reads: [{ as: 'account', entity: 'Account', store: 'table', capability: 'read.byId', port: 'AccountPort', function: 'read_byId' }],
    checks: [], computes: [], writes: [], events: [], transaction: 'none', authority: [], serves: [],
  });
  const body = 'const account = await ports.account.read_byId(input.accountId);\nreturn { account: { balance: account.balance } };';
  const payload = [{ type: 'flexible', result: { toolName: 'writeUsecase', arguments: JSON.stringify({ body, helpers: '', unexplained: [] }) } }];
  const files: Record<string, string> = {
    [`${moduleName}/layer_2_application/derived/AccountDerived.defs.ts`]: renderDerivedDef(buildDerivedDef('Account', [
      { field: 'balance', answer: 'computed', rules: [], from: ['Item.amount'], how: 'the sum of the items', list: 'one read', ports: ['ItemPort.listByAccount'] },
      { field: 'ownerName', answer: 'platform', portFunction: 'ownerOf', basis: 'the owner' },
      { field: 'tax', answer: 'gap', gap: { what: 'the tax', basedOn: [] } },
    ])),
    [`${moduleName}/layer_2_application/usecases/ReadBalance.defs.ts`]: defs(usecase('ReadBalance', { 'account.balance': { type: 'number', required: true } })),
    [`${moduleName}/layer_2_application/usecases/CountItems.defs.ts`]: defs(usecase('CountItems', { 'account.id': { type: 'string', required: true } })),
    [`${moduleName}/layer_1_external/assembly.ts`]: 'export {};\n',
  };
  const io = memoryIo(files);
  useUsecaseCompiler(() => '');
  try {
    const repaired = await acceptUsecase(io, 9004, moduleName, 'CountItems', payload, []);
    assert.equal(repaired.outcome, 'repair');
    assert.match(repaired.problems.join('\n'), /balance of Account is a derived field and this def does not cite it \(output, computes, checks or from\)/u);
    const accepted = await acceptUsecase(io, 9004, moduleName, 'ReadBalance', payload, []);
    assert.equal(accepted.outcome, 'accepted', accepted.problems.join('\n'));
    assert.deepEqual(accepted.problems, []);
  } finally {
    useRealUsecaseCompiler();
  }
});

void test('d1_477 s1j: the emitted use case passes null to the port and does not send a leaf the input did not bring', async () => {
  const moduleName = 'shelf';
  const def = {
    artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId: 'RetitleShelf', purpose: 'Change the optional note of a shelf.',
    input: { id: { type: 'string', required: true }, note: { type: 'string | null' }, actor: { type: 'SessionActor', required: true } },
    output: { id: { type: 'string', required: true } },
    actor: { from: 'input.actor' },
    reads: [{ as: 'row', entity: 'Shelf', store: 'table', capability: 'read.byId', port: 'ShelfPort', function: 'read_byId' }],
    checks: [], computes: [], writes: [{ entity: 'Shelf', store: 'table', operation: 'update', fields: ['note'], port: 'ShelfPort', function: 'update' }],
    events: [], transaction: 'one', authority: [], serves: [],
  };
  const body = [
    'const row = await ports.shelf.read_byId(input.id);',
    'if (!row) return { id: input.id };',
    'const patch: { note?: string | null } = {};',
    'if (input.note !== undefined) patch.note = input.note;',
    'const saved = await ports.shelf.update(row.id, row.version, patch);',
    'return { id: saved.id };',
  ].join('\n');
  const assembly = [
    'export interface SessionActor { mdmId: string | null; organization: string; roles: readonly string[] }',
    'export interface ShelfPort {',
    '  read_byId(id: string): Promise<{ id: string; version: number; note?: string } | null>;',
    '  update(id: string, expectedVersion: number, patch: { note?: string | null }): Promise<{ id: string }>;',
    '}',
    'export interface Ports { shelf: ShelfPort }',
    '',
  ].join('\n');
  const files: Record<string, string> = {
    [`${moduleName}/layer_2_application/usecases/RetitleShelf.defs.ts`]: `export const definition = ${JSON.stringify(def)} as const;\n`,
    [`${moduleName}/layer_1_external/assembly.ts`]: assembly,
  };
  const io = memoryIo(files);
  const payload = [{ type: 'flexible', result: { toolName: 'writeUsecase', arguments: JSON.stringify({ body, helpers: '', unexplained: [] }) } }];
  const accepted = await acceptUsecase(io, 9005, moduleName, 'RetitleShelf', payload, []);
  assert.equal(accepted.outcome, 'accepted', accepted.problems.join('\n'));
  const written = files[`${moduleName}/layer_2_application/usecases/RetitleShelf.ts`] ?? '';
  assert.match(written, /note\?: string \| null/u);
  assert.match(written, /if \(input\.note !== undefined\) patch\.note = input\.note;/u);
  assert.match(written, /ports\.shelf\.update\(row\.id, row\.version, patch\)/u);
  assert.doesNotMatch(written, /note: input\.note \?\? /u);
});

void test('d1_477 s1kfd: the dispatched step writes the refusal texts, in both host orders', async () => {
  interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
  const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value)} as const;\n`;
  const sentences = {
    en: { missing: 'Not found.', stale: 'Another person changed this record after it was opened. Reload it and try again.', rule: 'A loan lasts at most 14 days.', field: 'The note says what is missing.' },
    pt: { missing: 'Não encontrado.', stale: 'Outra pessoa alterou este registro depois que ele foi aberto. Recarregue e tente de novo.', rule: 'O empréstimo dura no máximo 14 dias.', field: 'A nota diz o que falta.' },
  } as const;
  const body = [
    'if (input.id === "") refuseBrowse();',
    'if (input.id === "long") refuseMaxLoanDays();',
    'if (input.id === "blank") refuseShelfNote();',
    'if (input.id === "stale") refuseConcurrencyConflict();',
    'return { ok: true };',
  ].join('\n');
  const usecase = {
    artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId: 'TagShelf', purpose: 'Tag a shelf.',
    input: { id: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } },
    output: { ok: { type: 'boolean', required: true } },
    actor: { from: 'input.actor' },
    reads: [], checks: [
      { grant: 'browse', when: 'the shelf is not found', error: 404 },
      { rule: 'maxLoanDays', when: 'the loan is too long', error: 422 },
      { rule: 'Shelf.note', when: 'the note is empty', error: 422 },
      { when: 'the version read is not the version of the input', error: 409 },
    ],
    computes: [], writes: [], events: [], transaction: 'none', authority: [], serves: [],
  };
  const assembly = 'export interface SessionActor { mdmId: string | null; organization: string; roles: readonly string[] }\nexport interface Ports {}\n';
  const run = async (project: number, moduleName: string, userLanguage: 'en' | 'pt-BR', order: 'answer-then-join' | 'join-then-answer'): Promise<string> => {
    const lang = userLanguage === 'en' ? 'en' : 'pt';
    const files: Record<string, FakeFile> = {};
    const add = (level: number, folder: string, shortName: string, extension: string, content: string): void => {
      const info = { project, level, folder, shortName, extension };
      const stored: FakeFile = { ...info, status: 'changed', content, getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
      files[keyOf(info)] = stored;
    };
    add(1, `${moduleName}/layer_2_application/usecases`, 'TagShelf', '.defs.ts', defs(usecase));
    add(1, `${moduleName}/layer_1_external`, 'assembly', '.ts', assembly);
    add(4, moduleName, 'module', '.defs.ts', defs({ userLanguage }));
    add(4, moduleName, 'rules', '.defs.ts', defs({ rules: { maxLoanDays: sentences[lang].rule } }));
    add(4, `${moduleName}/ontology`, 'Shelf', '.defs.ts', defs({ entityId: 'Shelf', record: { fields: { note: { type: 'string', description: sentences[lang].field } } } }));
    (globalThis as { mls: unknown }).mls = {
      actualProject: project,
      stor: {
        files,
        getKeyToFile: keyOf,
        addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
          const existing = files[keyOf(info)];
          if (existing) return existing;
          add(info.level, info.folder, info.shortName, info.extension, info.source ?? '');
          return files[keyOf(info)];
        },
        localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
        server: { loadProjectInfoIfNeeded: async () => undefined },
      },
    };
    const phase = createPhase();
    const worker = createFn();
    const join = createJoin();
    const ctx = { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: `task-${moduleName}` } } as mls.msg.ExecutionContext;
    const step = (id: number, prompt: string, planId: string): mls.msg.AIAgentStep => ({ type: 'agent', stepId: id, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep);
    const args = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false });
    const phaseStep = step(4, args, 'usecases08-alpha');
    const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
    const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    assert.ok(fan && fan.type === 'add-step');
    const parent = fan.step as mls.msg.AIAgentStep;
    parent.stepId = 8;
    const child = step(9, 'TagShelf', 'fn-shelf');
    const before = await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'TagShelf');
    const ready = before.find(item => item.type === 'prompt_ready');
    assert.ok(ready && ready.type === 'prompt_ready');
    const words = sentences[lang];
    assert.match(ready.humanPrompt, new RegExp(words.rule.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')));
    assert.match(ready.humanPrompt, new RegExp(words.field.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')));
    assert.match(ready.humanPrompt, new RegExp(words.missing.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')));
    assert.match(ready.humanPrompt, new RegExp(words.stale.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')));
    const answer = async (): Promise<void> => {
      child.interaction = { payload: [{ body, helpers: '', unexplained: [] }], trace: [], cost: 0 } as mls.msg.AIAgentStep['interaction'];
      const after = await worker.afterPromptStep!(worker, ctx, parent, child, 3);
      assert.match(after.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /accepted/);
    };
    const joinNow = async (): Promise<void> => { await join.beforePromptStep!(join, ctx, phaseStep, step(11, args, 'usecases08-join-alpha-1'), 6); };
    if (order === 'join-then-answer') {
      await joinNow();
      assert.equal(files[keyOf({ project, level: 1, folder: `${moduleName}/layer_2_application/usecases`, shortName: 'TagShelf', extension: '.ts' })], undefined);
      await answer();
    } else {
      await answer();
      await joinNow();
    }
    const written = files[keyOf({ project, level: 1, folder: `${moduleName}/layer_2_application/usecases`, shortName: 'TagShelf', extension: '.ts' })]?.content ?? '';
    assert.match(written, new RegExp(`throw new AppError\\("NOT_FOUND", ${JSON.stringify(words.missing)}`));
    assert.match(written, new RegExp(`throw new AppError\\("maxLoanDays", ${JSON.stringify(words.rule)}`));
    assert.match(written, new RegExp(`throw new AppError\\("Shelf\\.note", ${JSON.stringify(words.field)}`));
    assert.match(written, new RegExp(`throw new AppError\\("CONCURRENCY_CONFLICT", ${JSON.stringify(words.stale)}`));
    return written;
  };
  const portuguese = await run(9041, 'pantry', 'pt-BR', 'join-then-answer');
  const english = await run(9042, 'cellar', 'en', 'answer-then-join');
  assert.match(portuguese, /Não encontrado\./u);
  assert.match(english, /Not found\./u);
  assert.doesNotMatch(english, /Não encontrado/u);
});

void test('d1_477 s1f: a 409 is refused by one function with the code CONCURRENCY_CONFLICT and a fixed sentence in the language of the module; it cites no rule', () => {
  const def = { ...DEF, computes: [], checks: [{ grant: 'browse', when: 'the book is not found', error: 404 }, { when: 'the version of the book read is not the version of the input', error: 409 }] } as unknown as L1UsecaseDef;
  const sentences = { en: 'Another person changed this record after it was opened. Reload it and try again.', pt: 'Outra pessoa alterou este registro depois que ele foi aberto. Recarregue e tente de novo.', es: 'Otra persona modificó este registro después de abrirlo. Recárguelo e inténtelo de nuevo.' } as const;
  for (const language of ['en', 'pt', 'es'] as const) {
    const text = usecasePackage({ def, project: PROJECT, moduleName: MODULE, ports: { Book: BOOK }, events: [{ eventId: 'bookLent', entityId: 'Book' }], rules: {}, language });
    assert.match(text, new RegExp(`function refuseConcurrencyConflict\\(\\): never \\{\\n  throw new AppError\\("CONCURRENCY_CONFLICT", ${JSON.stringify(sentences[language]).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}, 409\\);`, 'u'));
  }
});
