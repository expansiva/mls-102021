/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAssemblyDef, renderAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import { MODULE, PROJECT, libraryFiles, memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { runEndpoints } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';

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
  files[`${MODULE}/layer_1_external/assembly.defs.ts`] = renderAssemblyDef(buildAssemblyDef(MODULE, { adapterDefs: [], grantIds: ['browse'], eventIds: [], derivedDefs: [] }));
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
