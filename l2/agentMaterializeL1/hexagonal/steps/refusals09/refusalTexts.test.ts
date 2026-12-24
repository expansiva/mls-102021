/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/refusalTexts.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { decideQueue, hasPageCatalogue } from '/_102020_/l2/aura/agentManageLanguages/helpers/addLanguageCore.js';
import { buildM12PlannedSteps } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { loadAssemblyInput } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { libraryFiles, memoryIo, MODULE as LIBRARY, PROJECT as LIBRARY_PROJECT } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { closeRefusals, markRun, planRefusals, refusalFacts, refusalFileRef, writeRefusalFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/refusalTexts.js';

const PROJECT = 102096;
const MODULE = 'shelf';
const FILE = refusalFileRef(MODULE);
const TARGET = `_${PROJECT}_/l1/${FILE}`;

const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value)} as const;\n`;
const usecase = (name: string, errors: Array<[string, string]>): string => defs({
  schemaVersion: '2026-12-22-l1-usecase-v3', artifactType: 'l1Usecase', name, description: name, input: [], output: `${name}Output`,
  reads: [], writes: [], rules: [], access: [], gaps: [], events: [], transaction: true,
  errors: errors.map(([code, defaultTextEn]) => ({ code, category: 'conflict', defaultTextEn })),
});

function files(userLanguage = 'pt-BR'): Record<string, string> {
  return {
    [`${MODULE}/layer_2_application/usecases/openBox.defs.ts`]: usecase('openBox', [['boxBusy', "The box isn't free."], ['boxGone', 'The box was not found.']]),
    [`${MODULE}/layer_2_application/usecases/closeBox.defs.ts`]: usecase('closeBox', [['boxBusy', 'The box cannot be closed now.']]),
    [`l4/${MODULE}/module.defs.ts`]: defs({ title: 'Shelf', userLanguage }),
    [`l4/${MODULE}/ontology/Box.defs.ts`]: defs({ entityId: 'Box', title: 'Caixa', record: { fields: { label: { title: 'Rótulo' } } } }),
    [`l4/${MODULE}/backend.json`]: JSON.stringify({ operations: [{ operationId: 'web.desk.open', refuses: [{ when: 'busy', says: 'A caixa está ocupada.' }] }] }),
  };
}

const ANSWER = { texts: [
  { key: 'openBox_boxBusy', text: 'A caixa está ocupada.' },
  { key: 'closeBox_boxBusy', text: "A caixa não pode ser fechada 'agora'." },
  { key: 'other_key', text: 'x' },
] };

void test('d1_547 s4: en is first and complete, the same code keeps two texts, a partial answer is marked and named', async () => {
  const io = memoryIo(files());
  const facts = await refusalFacts(io, MODULE);
  assert.equal(facts.locale, 'pt-br');
  assert.match(facts.human, /A caixa está ocupada\./u);
  assert.match(facts.human, /Rótulo/u);
  assert.equal((await planRefusals(io, PROJECT, MODULE)).ask, true);
  assert.equal(io.files[FILE], undefined);
  const report = (await writeRefusalFile(io, PROJECT, MODULE, facts, ANSWER)).join('\n');
  assert.match(report, /approved sentence \(1\): openBox_boxBusy/u);
  assert.match(report, /written \(1\): closeBox_boxBusy/u);
  assert.match(report, /left in English \(1\): openBox_boxGone/u);
  assert.match(report, /not asked for, left out \(1\): other_key/u);
  const source = io.files[FILE] ?? '';
  assert.ok(source.indexOf('const pageMessage_en') < source.indexOf('const pageMessage_pt_br: PageMessageType = { // collab_untranslated'));
  assert.match(source, /'closeBox_boxBusy': 'The box cannot be closed now\.',/u);
  assert.match(source, /'openBox_boxBusy': 'The box isn\\'t free\.',/u);
  assert.equal(source.includes('other_key'), false);
  assert.equal(hasPageCatalogue(source), true);
  assert.deepEqual(decideQueue(source, ['pt-br']).languages, ['pt-br']);
  assert.deepEqual(decideQueue(source, ['es']).languages, ['es']);
});

void test('d1_547 s4: a module in English makes no call', async () => {
  const io = memoryIo(files('en-US'));
  const plan = await planRefusals(io, PROJECT, MODULE);
  assert.equal(plan.ask, false);
  const source = io.files[FILE] ?? '';
  assert.equal(source.includes('pageMessage_pt'), false);
  assert.equal(decideQueue(source, ['en']).reason, 'complete');
});

void test('d1_547 s4: a file that exists stays, also with force and refresh; only its target makes it again', async () => {
  const io = memoryIo(files());
  io.files[FILE] = "const pageMessage_en = { 'openBox_boxBusy': 'kept' };\n";
  // The step receives no force and no refresh: neither can reach the decision.
  for (const run of [{}, { target: '' }, { target: `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/openBox.defs.ts` }]) {
    const plan = await planRefusals(io, PROJECT, MODULE, run);
    assert.equal(plan.ask, false);
    assert.match(plan.lines.join('\n'), /kept[\s\S]*not in the file, answered with the English of the error \(2\): closeBox_boxBusy, openBox_boxGone/u);
    assert.match(io.files[FILE] ?? '', /'kept'/u);
  }
  assert.equal((await planRefusals(io, PROJECT, MODULE, { target: TARGET })).ask, true);
});

void test('d1_547 s4: a call with no answer leaves the English file; the close does not write it again', async () => {
  const io = memoryIo(files());
  await markRun(io, MODULE, false);
  assert.match((await closeRefusals(io, PROJECT, MODULE)).join('\n'), /left in English \(3\)/u);
  const written = io.files[FILE];
  await closeRefusals(io, PROJECT, MODULE);
  assert.equal(io.files[FILE], written);
});

void test('d1_547 s4: over a file that exists, only an answer with every key replaces it', async () => {
  const io = memoryIo(files());
  io.files[FILE] = 'translated\n';
  const facts = await refusalFacts(io, MODULE);
  for (const answer of [ANSWER, null]) {
    const report = (await writeRefusalFile(io, PROJECT, MODULE, facts, answer)).join('\n');
    assert.match(report, /kept: the answer lacks [13] of 3 keys/u);
    assert.equal(io.files[FILE], 'translated\n');
  }
  await writeRefusalFile(io, PROJECT, MODULE, facts, { texts: facts.refusals.map(item => ({ key: item.key, text: 'Frase.' })) });
  assert.match(io.files[FILE] ?? '', /'openBox_boxGone': 'Frase\.',/u);
});

void test('d1_547 s4: with no call and no file the file is written all the same, and the assembly imports it by the form of the module', async () => {
  const io = memoryIo(files());
  const plan = await planRefusals(io, PROJECT, MODULE, { calls: 0 });
  assert.equal(plan.ask, false);
  assert.match(plan.lines.join('\n'), /call cap reached[\s\S]*left in English \(3\)/u);
  assert.match(io.files[FILE] ?? '', /const pageMessage_pt_br: PageMessageType = \{ \/\/ collab_untranslated/u);

  const library = memoryIo({ ...libraryFiles(), [`${LIBRARY}/layer_2_application/usecases/shelveBook.defs.ts`]: usecase('shelveBook', []) });
  const loaded = await loadAssemblyInput(library, LIBRARY_PROJECT, LIBRARY);
  assert.ok(loaded.input, loaded.errors.join(' '));
  assert.equal(library.files[refusalFileRef(LIBRARY)], undefined);
  assert.match(emitAssembly(loaded.input), /import \{ refusalText \} from '[^']*\/layer_1_external\/refusalMessages\.js';/u);
});

void test('d1_547 s4: the target runs the step alone, and the whole plan runs it before the endpoints', () => {
  const agents = (layers: Parameters<typeof buildM12PlannedSteps>[2][number]['layers'], register: boolean) =>
    buildM12PlannedSteps(PROJECT, { scope: MODULE, target: '', force: false }, [{ module: MODULE, layers, register }]);
  assert.deepEqual(agents(['refusalTexts'], false).map(step => (step as { agentName: string }).agentName), ['agentM12Refusals']);
  for (const layers of [['refusalTexts', 'endpoints', 'hexUsecases'], ['l1adapters', 'refusalTexts', 'endpoints', 'hexUsecases', 'routes']] as const) {
    const steps = agents([...layers], true);
    const endpoints = steps.find(step => step.planning?.planId === `endpoints07-${MODULE}`);
    assert.deepEqual(endpoints?.planning?.dependsOn, [`refusals09-${MODULE}`]);
  }
});

void test('d1_547 s4: a module with no sentences has the assembly of before', () => {
  const input = { moduleName: MODULE, project: PROJECT, entities: [], grants: [] };
  const plain = emitAssembly(input);
  assert.equal(plain.includes('refusalText'), false);
  assert.match(plain, /throw refusalOf\(error\);/u);
});

interface Caught { code?: string; statusCode?: number; message?: string; details?: { i18nKey?: string } }

void test('d1_547 s4: the emitted file is imported and callWrite answers with its sentence, else with the English', async () => {
  const io = memoryIo(files());
  await writeRefusalFile(io, PROJECT, MODULE, await refusalFacts(io, MODULE), ANSWER);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-refusal-'));
  try {
    const assembly = emitAssembly({
      moduleName: MODULE, project: PROJECT, entities: [], grants: [], refusalTexts: true,
      errors: ['boxBusy', 'boxGone'].map(code => ({ code, category: 'conflict', i18nKey: `${MODULE}.errors.${code}` })),
    });
    mkdirSync(path.join(dir, 'layer_1_external'), { recursive: true });
    writeFileSync(path.join(dir, FILE.slice(MODULE.length + 1)), io.files[FILE] ?? '');
    writeFileSync(path.join(dir, 'layer_1_external/assembly.ts'), assembly.replaceAll(`/_${PROJECT}_/l1/${MODULE}/`, `${dir}/`));
    const { callWrite } = await import(path.join(dir, 'layer_1_external/assembly.ts'));
    const ctx = { data: { runInTransaction: async (run: (data: unknown) => Promise<unknown>) => run({}) } };
    const thrown = (code: string): Error => Object.assign(new Error('The English text.'), { code });
    async function openBox(input: string): Promise<never> { throw thrown(input); }
    const caught = async (code: string): Promise<Caught> => {
      try { await callWrite(ctx, openBox, code); } catch (error) { return error as Caught; }
      throw new Error('nothing thrown');
    };
    const busy = await caught('boxBusy');
    assert.deepEqual([busy.code, busy.statusCode, busy.message, busy.details?.i18nKey], ['boxBusy', 409, 'A caixa está ocupada.', `${MODULE}.errors.boxBusy`]);
    // `boxGone` of openBox was left in English by the answer: the file answers with it.
    assert.equal((await caught('boxGone')).message, 'The box was not found.');
    async function otherBox(): Promise<never> { throw thrown('boxBusy'); }
    await assert.rejects(() => callWrite(ctx, otherBox, undefined), { message: 'The English text.', code: 'boxBusy', statusCode: 409 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
