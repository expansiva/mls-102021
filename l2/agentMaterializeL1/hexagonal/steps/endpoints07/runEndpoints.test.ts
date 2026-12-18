/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAssemblyDef, renderAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { MODULE, PROJECT, libraryFiles, memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { runEndpoints } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { acceptUsecase, useRealUsecaseCompiler, useUsecaseCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';

const ASSEMBLY = `${MODULE}/layer_1_external/assembly.ts`;
const PAGE = `${MODULE}/layer_2_application/endpoints/loans.ts`;

void test('d1_477 s3: the step writes the assembly and the page of the endpoints by code, from the assembly def and the defs it points', async () => {
  const io = memoryIo(libraryFiles());
  const run = await runEndpoints(io, PROJECT, MODULE);
  assert.equal(run.failed, false);
  assert.deepEqual(run.lines.filter(line => !line.startsWith('  note')), [`${ASSEMBLY}: written`, `${PAGE}: written`]);
  assert.match(io.files[ASSEMBLY] ?? '', /export const entries[\s\S]*\{ grantId: "lend", actorRef: "member", scope: "own" \}/u);
  assert.match(io.files[ASSEMBLY] ?? '', /bookLent\(payload: BookRecord\)/u);
  assert.match(io.files[ASSEMBLY] ?? '', /book: new BookAdapter\(await ctx\.data\.moduleData\.getTable<BookRecord>\(bookTable\.repositoryName\), ctx\)/u);
  assert.match(io.files[ASSEMBLY] ?? '', /member: new MemberAdapter\(ctx\)/u);
  const page = io.files[PAGE] ?? '';
  assert.match(page, /\{ key: 'library\.loans\.lend'/u);
  assert.match(page, /callWrite\(input\.ctx, lendBook/u);
  assert.match(page, /callRead\(input\.ctx, listLoans/u);
  assert.match(page, /Esta função ainda não está disponível\. Falta uma definição no módulo para: \\"The fine of a late loan\.\\"/u, 'the language of the module is read from its def');
});

void test('d1_477 s3: a `.ts` that exists is not made again: the same text is kept, another text is said by its name', async () => {
  const io = memoryIo(libraryFiles());
  await runEndpoints(io, PROJECT, MODULE);
  const again = await runEndpoints(io, PROJECT, MODULE);
  assert.deepEqual(again.lines.filter(line => !line.startsWith('  note')), [`${ASSEMBLY}: kept`, `${PAGE}: kept`]);
  // a hand edit, and a def that changed: the file stays, and the line says which one
  io.files[PAGE] = '// edited\n';
  io.files[`${MODULE}/layer_2_application/usecases/ListLoans.defs.ts`] = io.files[`${MODULE}/layer_2_application/usecases/ListLoans.defs.ts`] as string;
  const stale = await runEndpoints(io, PROJECT, MODULE);
  assert.match(stale.lines.join('\n'), new RegExp(`${PAGE.replaceAll('/', '\\/')}: STALE, kept`, 'u'));
  assert.equal(io.files[PAGE], '// edited\n');
  // asked to redo, it writes again
  const forced = await runEndpoints(io, PROJECT, MODULE, true);
  assert.match(forced.lines.join('\n'), new RegExp(`${PAGE.replaceAll('/', '\\/')}: written`, 'u'));
});

void test('d1_477 s3: an assembly def that does not close stops the step and nothing is written', async () => {
  const files = libraryFiles();
  files[`${MODULE}/layer_1_external/assembly.defs.ts`] = renderAssemblyDef(PROJECT, buildAssemblyDef(MODULE, { adapterDefs: [], grantIds: ['browse'], eventIds: [], derivedDefs: [] }));
  const io = memoryIo(files);
  const run = await runEndpoints(io, PROJECT, MODULE);
  assert.equal(run.failed, true);
  assert.match(run.lines.join('\n'), /STOPPED, nothing was written/u);
  assert.match(run.lines.join('\n'), /grant lend is in the module and the assembly does not point it/u);
  assert.equal(io.files[ASSEMBLY], undefined);
  assert.equal(io.files[PAGE], undefined);
});

void test('d1_477 s3: a route that is not ready nor unavailable refuses its page, by its name, and the others go on', async () => {
  const files = libraryFiles();
  const page = files[`${MODULE}/layer_2_application/endpoints/loans.defs.ts`] as string;
  files[`${MODULE}/layer_2_application/endpoints/loans.defs.ts`] = page.replace('"status": "ready"', '"status": "needs"');
  files[`${MODULE}/layer_2_application/endpoints/other.defs.ts`] = page.replace('"page": "loans"', '"page": "other"').replace(/"status": "ready"/gu, '"status": "unavailable"');
  const io = memoryIo(files);
  const run = await runEndpoints(io, PROJECT, MODULE);
  assert.equal(run.failed, true);
  assert.match(run.lines.join('\n'), /loans\.defs\.ts: refused: the route library\.loans\.lend is needs/u);
});

void test('d1_477 s2ccb r1: the step passes fills only on the route whose use case cites a computed derived; a module with no l1Derived emits the text of before', async () => {
  const plain = memoryIo(libraryFiles());
  await runEndpoints(plain, PROJECT, MODULE);
  assert.doesNotMatch(plain.files[PAGE] ?? '', /call(?:Read|Write)\([\s\S]*?,\s*\[/u);

  const accounts = 'accounts';
  const project = 9004;
  const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
  const adapters = [`${accounts}/layer_1_external/adapters/AccountAdapter.defs.ts`, `${accounts}/layer_1_external/adapters/ItemAdapter.defs.ts`];
  const derivedRef = `${accounts}/layer_2_application/derived/AccountDerived.defs.ts`;
  const call = (as: string, name: string) => ({ as, needId: as, usecase: { name, file: `${accounts}/layer_2_application/usecases/${name}.defs.ts` }, args: { accountId: 'input.accountId', actor: 'session.actor' }, want: [] });
  const route = (name: string, usecase: string) => ({
    route: `${accounts}.statements.${name}`, kind: 'qry', status: 'ready', actors: ['member'],
    needs: [{ needId: name, purpose: name, params: [{ name: 'accountId', type: 'string', from: 'input.accountId' }], wants: [], writes: false, rules: [], interpretations: [], paging: null }],
    calls: [call(name, usecase)], authority: [], gaps: [], output: {},
  });
  const usecase = (usecaseId: string, output: Record<string, unknown>) => ({
    artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId, purpose: usecaseId,
    input: { accountId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } },
    output, actor: { from: 'input.actor' }, reads: [], checks: [], computes: [], writes: [], events: [], authority: [], serves: [],
  });
  const files: Record<string, string> = {
    [`${accounts}/layer_2_application/endpoints/statements.defs.ts`]: defs({
      artifactType: 'l1Endpoint', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', page: 'statements', contract: `_${project}_/l2/${accounts}/web/contracts/statements.defs.ts`,
      routes: [route('balance', 'ReadBalance'), route('items', 'ListItems')],
    }),
    [`${accounts}/layer_2_application/usecases/ReadBalance.defs.ts`]: defs(usecase('ReadBalance', { 'account.balance': { type: 'number', required: true } })),
    [`${accounts}/layer_2_application/usecases/ListItems.defs.ts`]: defs(usecase('ListItems', { 'items[].id': { type: 'string', required: true } })),
    [derivedRef]: renderDerivedDef(buildDerivedDef('Account', [
      { field: 'balance', answer: 'computed', rules: [], from: ['Item.amount'], how: 'the sum of the items of the account', list: 'one read of the items', ports: ['ItemPort.listByAccount'] },
      { field: 'ownerName', answer: 'platform', portFunction: 'ownerOf', basis: 'the owner comes from the platform' },
      { field: 'tax', answer: 'gap', gap: { what: 'the tax of the account', basedOn: ['Account.balance'] } },
    ])),
    [`${accounts}/layer_1_external/assembly.defs.ts`]: renderAssemblyDef(PROJECT, buildAssemblyDef(accounts, { adapterDefs: adapters, grantIds: ['browse'], eventIds: [], derivedDefs: [derivedRef] })),
    [adapters[0] as string]: defs({ data: { entityId: 'Account', family: 'tdm' } }),
    [adapters[1] as string]: defs({ data: { entityId: 'Item', family: 'tdm' } }),
    [`${accounts}/layer_2_application/ports/AccountPort.defs.ts`]: defs({ data: { entityId: 'Account', functions: [{ function: 'read_byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null' }] } }),
    [`${accounts}/layer_2_application/ports/ItemPort.defs.ts`]: defs({ data: { entityId: 'Item', functions: [{ function: 'listByAccount', params: [{ name: 'accountId', type: 'string' }], returns: 'Row[]' }] } }),
    [`l4/${accounts}/access.defs.ts`]: defs({ grants: [{ grantId: 'browse', actorRef: 'member', dataScope: { mode: 'organization' } }] }),
    [`l4/${accounts}/integration.defs.ts`]: defs({ outbound: [] }),
    [`l4/${accounts}/module.defs.ts`]: defs({ userLanguage: 'en' }),
  };
  const io = memoryIo(files);
  const run = await runEndpoints(io, project, accounts);
  assert.equal(run.failed, false, run.lines.join('\n'));
  const page = io.files[`${accounts}/layer_2_application/endpoints/statements.ts`] ?? '';
  const balance = page.slice(page.indexOf('function handleBalance'), page.indexOf('function handleItems'));
  const items = page.slice(page.indexOf('function handleItems'));
  assert.match(balance, /callRead\(input\.ctx, readBalance, \{[\s\S]*\} as Parameters<typeof readBalance>\[0\], \["Account"\]\)/u);
  assert.doesNotMatch(items, /\["Account"\]/u);
  assert.doesNotMatch(page, /ownerName|tax/u);
});

void test('d1_477 s2ccb r2: an unreadable l1Derived stops the endpoint step and the use case loop, naming the file, and writes neither .ts', async () => {
  const accounts = 'accounts';
  const project = 9004;
  const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
  const derivedRef = `${accounts}/layer_2_application/derived/AccountDerived.defs.ts`;
  const adapters = [`${accounts}/layer_1_external/adapters/AccountAdapter.defs.ts`];
  const pageRef = `${accounts}/layer_2_application/endpoints/statements.ts`;
  const usecaseRef = `${accounts}/layer_2_application/usecases/ReadBalance.ts`;
  const files: Record<string, string> = {
    [`${accounts}/layer_2_application/endpoints/statements.defs.ts`]: defs({
      artifactType: 'l1Endpoint', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', page: 'statements', contract: `_${project}_/l2/${accounts}/web/contracts/statements.defs.ts`,
      routes: [],
    }),
    [`${accounts}/layer_2_application/usecases/ReadBalance.defs.ts`]: defs({
      artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId: 'ReadBalance', purpose: 'ReadBalance',
      input: { accountId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } },
      output: { 'account.id': { type: 'string', required: true } }, actor: { from: 'input.actor' },
      reads: [], checks: [], computes: [], writes: [], events: [], authority: [], serves: [],
    }),
    [derivedRef]: 'not a def\n',
    [`${accounts}/layer_1_external/assembly.defs.ts`]: renderAssemblyDef(PROJECT, buildAssemblyDef(accounts, { adapterDefs: adapters, grantIds: ['browse'], eventIds: [], derivedDefs: [derivedRef] })),
    [adapters[0] as string]: defs({ data: { entityId: 'Account', family: 'tdm' } }),
    [`l4/${accounts}/access.defs.ts`]: defs({ grants: [{ grantId: 'browse', actorRef: 'member', dataScope: { mode: 'organization' } }] }),
    [`l4/${accounts}/integration.defs.ts`]: defs({ outbound: [] }),
    [`l4/${accounts}/module.defs.ts`]: defs({ userLanguage: 'en' }),
  };
  const io = memoryIo(files);
  const run = await runEndpoints(io, project, accounts);
  assert.equal(run.failed, true);
  assert.match(run.lines.join('\n'), new RegExp(derivedRef.replaceAll('/', '\\/'), 'u'));
  assert.equal(io.files[pageRef], undefined);

  const payload = [{ type: 'flexible', result: { toolName: 'writeUsecase', arguments: JSON.stringify({ body: 'return { account: { id: input.accountId } };', helpers: '', unexplained: [] }) } }];
  useUsecaseCompiler(() => '');
  try {
    await assert.rejects(() => acceptUsecase(io, project, accounts, 'ReadBalance', payload, []), new RegExp(derivedRef.replaceAll('/', '\\/'), 'u'));
  } finally {
    useRealUsecaseCompiler();
  }
  assert.equal(io.files[usecaseRef], undefined);
});
