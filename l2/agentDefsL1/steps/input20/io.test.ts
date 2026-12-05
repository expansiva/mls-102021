/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/io.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inputFile, plannerPipelineFile, type D1FileInfo } from '/_102021_/l2/agentDefsL1/helpers/d1Core.js';
import { progressFile } from '/_102021_/l2/agentDefsL1/helpers/d1Receipt.js';
import { writeJson } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { fileKey, installStudio, seed, type TestHost } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { loadD1Fixture, seedD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import { assembleD1Input, fileInfoFromDisplay, persistD1Input, sha256Text } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { readContractAst } from '/_102021_/l2/agentDefsL1/steps/usecases50/contractsAst.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures', 'head');
const CONTRACTS = path.join(HERE, 'fixtures', 'contracts');
const MODULE = 'agendaClinica';
const PROJECT = 102047;
const PAGES = ['agenda', 'cadastro_profissional', 'cadastro_recepcionista', 'consultas', 'pacientes'];

/**
 * The frozen head carries backend v1.1 and effort v1.1. D1 reads only the v1.2 plans the producers
 * write (d1_37 effort, d1_39 backend), so both are refused by path and nothing else is reported on them.
 */
function assertEffortRefused(snapshot: { consumersReleased: boolean; problems: Array<{ severity: string; code: string; path: string; message: string }> }): void {
  const errors = snapshot.problems.filter(problem => problem.severity === 'error');
  assert.deepEqual(errors.map(problem => `${problem.code} ${problem.path}`), [
    `SCHEMA_DIVERGENT l4/${MODULE}/pool/l2/web/backend.json`,
    `SCHEMA_DIVERGENT l4/${MODULE}/pool/l2/web/effort.json`,
  ]);
  assert.match(errors[0].message, /'2026-09-21-p1-backend-v1\.1', expected 2026-09-21-p1-backend-v1\.2\. Regenerate/);
  assert.match(errors[1].message, /'2026-09-21-p2-effort-v1\.1', expected 2026-09-21-p2-effort-v1\.2\. Regenerate/);
  assert.equal(snapshot.consumersReleased, false);
}

function walk(dir: string, prefix: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(abs).isDirectory()) out.push(...walk(abs, rel));
    else out.push(rel);
  }
  return out;
}

function seedFixture(host: TestHost): void {
  for (const rel of walk(FIXTURE, '')) {
    const file = rel.endsWith('.defs.txt') ? `${rel.slice(0, -4)}.ts` : rel;
    const info = fileInfoFromDisplay(PROJECT, file);
    assert.ok(info, rel);
    seed(host, info, readFileSync(path.join(FIXTURE, rel), 'utf8'), `frozen-${file}`);
  }
}

void test('input.json reopens the same snapshot and writes nothing outside the receipt', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  const host = installStudio(PROJECT);
  seedFixture(host);
  const neighbors: D1FileInfo[] = [
    plannerPipelineFile(PROJECT, MODULE),
    { project: PROJECT, level: 4, folder: `${MODULE}/pool/l2`, shortName: '20260921173358_agendaClinica-20260921172812_1', extension: '.json' },
    { project: PROJECT, level: 5, folder: MODULE, shortName: 'marker', extension: '.json' },
    { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'pacientes', extension: '.defs.ts' },
    { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Consulta', extension: '.defs.ts' },
  ];
  seed(host, neighbors[1], '{"from":"l1","to":"l2"}\n', 'pool-message');
  seed(host, neighbors[2], '{"l5":true}\n', 'l5-neighbor');
  seed(host, neighbors[3], 'export const pacientesContract = { "moduleName": "agendaClinica", "pageId": "pacientes" } as const;\n', 'l2-neighbor');
  const before = new Map(neighbors.map(info => [fileKey(info), host.files[fileKey(info)]?.content]));
  const mtimes = new Map(neighbors.map(info => [fileKey(info), host.files[fileKey(info)]?.updatedAt]));

  const first = await assembleD1Input(PROJECT, MODULE);
  assert.equal(first.selection.usecases.length, 13);
  assert.equal(first.selection.outbound.length, 3);
  const saved = await persistD1Input(PROJECT, MODULE, first);
  assert.equal(saved.reused, false);
  assert.deepEqual(host.writes, [fileKey(inputFile(PROJECT, MODULE))]);

  first.selection.pages = [];
  const again = await assembleD1Input(PROJECT, MODULE);
  const stored = JSON.parse(host.files[fileKey(inputFile(PROJECT, MODULE))]?.content || '{}') as { snapshotHash: string };
  assert.equal(again.snapshotHash, first.snapshotHash);
  assert.equal(again.snapshotHash, stored.snapshotHash);
  assert.equal(again.selection.pages.length, 5);
  const twice = await persistD1Input(PROJECT, MODULE, again);
  assert.equal(twice.reused, true);
  assert.deepEqual(host.writes, [fileKey(inputFile(PROJECT, MODULE))]);

  for (const info of neighbors) {
    const key = fileKey(info);
    assert.equal(host.files[key]?.content, before.get(key), key);
    assert.equal(host.files[key]?.updatedAt, mtimes.get(key), key);
  }
  assert.equal(host.files[fileKey(neighbors[1])]?.content.includes('from'), true);
  assert.equal(Object.keys(host.files).some(key => key.includes('/layer_')), false);
});

function realContractFiles(): string[] {
  return readdirSync(CONTRACTS).filter(name => name.endsWith('.defs.txt')).sort();
}

void test('with the six agendaClinica L2 contracts parsed, a v1.1 effort alone holds consumers', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  const names = realContractFiles();
  assert.equal(names.length, 6);
  const host = installStudio(PROJECT);
  seedFixture(host);
  for (const [index, name] of names.entries()) {
    const source = readFileSync(path.join(CONTRACTS, name), 'utf8');
    const ast = readContractAst(source, name.replace(/\.txt$/, '.ts'));
    assert.deepEqual(ast.unparsed, [], name);
    if (index >= PAGES.length) continue;
    const pageId = PAGES[index];
    seed(host, fileInfoFromDisplay(PROJECT, `l2/${MODULE}/web/contracts/${pageId}.defs.ts`)!, source, `contract-${pageId}`);
  }
  const snapshot = await assembleD1Input(PROJECT, MODULE);
  assertEffortRefused(snapshot);
  const pacientes = snapshot.sources.find(source => source.path === `l2/${MODULE}/web/contracts/pacientes.defs.ts`);
  assert.equal(pacientes?.state, 'present');
});

void test('a missing L2 contract is CONTRACT_ABSENT', async () => {
  const host = installStudio(PROJECT);
  seedFixture(host);
  const snapshot = await assembleD1Input(PROJECT, MODULE);
  const absent = snapshot.problems.filter(problem => problem.code === 'CONTRACT_ABSENT');
  assert.ok(absent.length >= 1);
  assert.ok(absent.every(problem => problem.path.startsWith(`l2/${MODULE}/web/contracts/`) && problem.path.endsWith('.defs.ts')));
  assert.equal(snapshot.problems.some(problem => problem.code === 'CONTRACT_UNPARSED'), false);
  assert.equal(snapshot.consumersReleased, false);
});

void test('an existing unreadable contract is CONTRACT_UNPARSED, never ABSENT', async () => {
  const host = installStudio(PROJECT);
  seedFixture(host);
  const names = realContractFiles();
  for (const [index, name] of names.entries()) {
    if (index >= PAGES.length) break;
    const pageId = PAGES[index];
    const source = pageId === 'pacientes'
      ? 'export interface Broken { id: string'
      : readFileSync(path.join(CONTRACTS, name), 'utf8');
    seed(host, fileInfoFromDisplay(PROJECT, `l2/${MODULE}/web/contracts/${pageId}.defs.ts`)!, source, `contract-${pageId}`);
  }
  const snapshot = await assembleD1Input(PROJECT, MODULE);
  const contract = `l2/${MODULE}/web/contracts/pacientes.defs.ts`;
  const unparsed = snapshot.problems.filter(problem => problem.code === 'CONTRACT_UNPARSED' && problem.path === contract);
  assert.ok(unparsed.length >= 1);
  assert.match(unparsed[0].message, /Broken/);
  assert.equal(snapshot.problems.some(problem => problem.code === 'CONTRACT_ABSENT' && problem.path === contract), false);
  assert.equal(snapshot.sources.find(source => source.path === contract)?.state, 'invalid');
  assert.equal(snapshot.consumersReleased, false);
});

function seedContracts(host: TestHost): void {
  const names = realContractFiles();
  for (const [index, name] of names.entries()) {
    if (index >= PAGES.length) break;
    const pageId = PAGES[index];
    seed(host, fileInfoFromDisplay(PROJECT, `l2/${MODULE}/web/contracts/${pageId}.defs.ts`)!, readFileSync(path.join(CONTRACTS, name), 'utf8'), `contract-${pageId}`);
  }
}

async function writeUsecaseReceipt(defPath: string, desiredHash: string, snapshotHash: string, finalized = true): Promise<void> {
  await writeJson(progressFile(PROJECT, MODULE, 'usecases50', 'usecases50'), {
    schemaVersion: '2026-09-22-d1-progress-v1',
    project: PROJECT,
    moduleName: MODULE,
    step: 'usecases50',
    unitId: 'usecases50',
    runId: snapshotHash,
    snapshotHash,
    draftHash: 'sha256:aa',
    transaction: false,
    finalized,
    invalidated: false,
    reported: [],
    files: [{ defPath, action: 'write', previousHash: '', desiredHash, status: 'done', outputTs: [] }],
    issues: [],
  });
}

void test('resume reads the writer receipt, keeps the snapshot, and still refuses a changed or unreceipted def', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  const host = installStudio(PROJECT);
  seedFixture(host);
  seedContracts(host);
  const first = await assembleD1Input(PROJECT, MODULE);
  assertEffortRefused(first);
  await persistD1Input(PROJECT, MODULE, first);
  const target = first.files.find(file => file.artifactType === 'usecase');
  assert.ok(target);
  const body = 'export const definition = { resume: true } as const;\n';
  const info = fileInfoFromDisplay(PROJECT, target.defPath);
  assert.ok(info);
  seed(host, info, body, 'written-def');
  const desiredHash = await sha256Text(body);
  await writeUsecaseReceipt(target.defPath, desiredHash, first.snapshotHash);

  const resume = await assembleD1Input(PROJECT, MODULE);
  assert.equal(resume.problems.some(problem => problem.code === 'EXISTS_WITHOUT_RECEIPT'), false);
  assertEffortRefused(resume);
  assert.equal(resume.files.find(file => file.defPath === target.defPath)?.action, 'create');
  assert.equal(resume.snapshotHash, first.snapshotHash);
  const again = await persistD1Input(PROJECT, MODULE, resume);
  assert.equal(again.reused, true);

  seed(host, info, `${body} `, 'tampered');
  const tampered = await assembleD1Input(PROJECT, MODULE);
  const problem = tampered.problems.find(item => item.code === 'EXISTS_WITHOUT_RECEIPT' && item.path === target.defPath);
  assert.ok(problem);
  assert.match(problem.message, new RegExp(desiredHash));
  assert.equal(tampered.consumersReleased, false);

  delete host.files[fileKey(info)];
  const missing = await assembleD1Input(PROJECT, MODULE);
  assert.equal(missing.problems.some(item => item.code === 'EXISTS_WITHOUT_RECEIPT'), false);
  assert.equal(missing.files.find(file => file.defPath === target.defPath)?.action, 'create');
  assertEffortRefused(missing);
  assert.equal(missing.snapshotHash, first.snapshotHash);
});

void test('a worker trace is not a file receipt', async () => {
  const host = installStudio(PROJECT);
  seedFixture(host);
  seedContracts(host);
  const first = await assembleD1Input(PROJECT, MODULE);
  await persistD1Input(PROJECT, MODULE, first);
  const target = first.files.find(file => file.artifactType === 'usecase');
  assert.ok(target);
  const info = fileInfoFromDisplay(PROJECT, target.defPath);
  assert.ok(info);
  seed(host, info, 'export const definition = { traced: true } as const;\n', 'traced-def');
  await writeJson({
    project: PROJECT,
    level: 1,
    folder: `${MODULE}/pipeline/agentDefsL1/traces`,
    shortName: 'usecases50-createPaciente',
    extension: '.json',
  }, {
    usecaseId: 'createPaciente',
    status: 'parsed',
    trace: 'usecases50 recorded steps for createPaciente.',
    reply: [],
  });
  const resume = await assembleD1Input(PROJECT, MODULE);
  assert.equal(resume.problems.some(problem => problem.code === 'EXISTS_WITHOUT_RECEIPT' && problem.path === target.defPath), true);
  assert.equal(resume.consumersReleased, false);
});

void test('an unfinished writer receipt does not authorize a present def', async () => {
  const host = installStudio(PROJECT);
  seedFixture(host);
  seedContracts(host);
  const first = await assembleD1Input(PROJECT, MODULE);
  await persistD1Input(PROJECT, MODULE, first);
  const target = first.files.find(file => file.artifactType === 'usecase');
  assert.ok(target);
  const body = 'export const definition = { pending: true } as const;\n';
  const info = fileInfoFromDisplay(PROJECT, target.defPath);
  assert.ok(info);
  seed(host, info, body, 'pending-def');
  await writeUsecaseReceipt(target.defPath, await sha256Text(body), first.snapshotHash, false);
  const resume = await assembleD1Input(PROJECT, MODULE);
  assert.equal(resume.problems.some(problem => problem.code === 'EXISTS_WITHOUT_RECEIPT' && problem.path === target.defPath), true);
  assert.equal(resume.consumersReleased, false);
});

// d1_39: the current seed. Inputs copied from mls-102047; needs, backend, effort and the planner
// pipeline are the producers' bytes (regenHead.test proves it). This is the real reader over them.
const CURRENT = path.join(HERE, 'fixtures', 'current');
const BACKEND = `l4/${MODULE}/pool/l2/web/backend.json`;
const EFFORT = `l4/${MODULE}/pool/l2/web/effort.json`;

type Json = Record<string, unknown> & { testSupport: Array<Record<string, unknown>> };

async function readCurrent(edit?: (plans: { backend: Json; effort: Json }) => void, rename: Array<[string, string]> = []) {
  const host = installStudio(PROJECT);
  const texts = new Map<string, string>();
  const renamed = (value: string) => rename.reduce((out, [from, to]) => out.split(from).join(to), value);
  for (const rel of walk(CURRENT, '')) {
    const file = rel.endsWith('.defs.txt') ? `${rel.slice(0, -4)}.ts` : rel;
    texts.set(renamed(file), renamed(readFileSync(path.join(CURRENT, rel), 'utf8')));
  }
  if (edit) {
    const plans = { backend: JSON.parse(texts.get(BACKEND)!) as Json, effort: JSON.parse(texts.get(EFFORT)!) as Json };
    edit(plans);
    texts.set(BACKEND, `${JSON.stringify(plans.backend, null, 2)}\n`);
    texts.set(EFFORT, `${JSON.stringify(plans.effort, null, 2)}\n`);
  }
  for (const [file, text] of texts) seed(host, fileInfoFromDisplay(PROJECT, file)!, text, 'current');
  return assembleD1Input(PROJECT, MODULE);
}

function errorsOf(snapshot: { problems: Array<{ severity: string; code: string; path: string; message: string }> }): string[] {
  return snapshot.problems.filter(problem => problem.severity === 'error').map(problem => `${problem.code} ${problem.path}`);
}

// d1_53 r1c: testSupport, schema and hash do not depend on a transition. The stock seed has none.
const STOCK = 'controleEstoque';
const STOCK_BACKEND = `l4/${STOCK}/pool/l2/web/backend.json`;
const STOCK_EFFORT = `l4/${STOCK}/pool/l2/web/effort.json`;

async function readStock(edit?: (plans: { backend: Json; effort: Json }) => void) {
  const host = installStudio(PROJECT);
  const texts = new Map(Object.entries(loadD1Fixture('controleEstoque-39a5166')));
  if (edit) {
    const plans = { backend: JSON.parse(texts.get(STOCK_BACKEND)!) as Json, effort: JSON.parse(texts.get(STOCK_EFFORT)!) as Json };
    edit(plans);
    texts.set(STOCK_BACKEND, `${JSON.stringify(plans.backend, null, 2)}\n`);
    texts.set(STOCK_EFFORT, `${JSON.stringify(plans.effort, null, 2)}\n`);
  }
  for (const [file, text] of texts) {
    const platform = /^_(\d+)_\/(.+)$/.exec(file);
    const info = platform ? fileInfoFromDisplay(Number(platform[1]), platform[2]) : fileInfoFromDisplay(PROJECT, file);
    assert.ok(info, file);
    seed(host, info, text, 'stock');
  }
  return assembleD1Input(PROJECT, STOCK);
}

void test('the current producer outputs are read as they are and release the consumers', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  const snapshot = await readCurrent();
  assert.deepEqual(errorsOf(snapshot), []);
  assert.equal(snapshot.consumersReleased, true);
  const backend = JSON.parse(readFileSync(path.join(CURRENT, BACKEND), 'utf8')) as { schemaVersion: string; endpoints: Array<{ route: string }>; testSupport: unknown[] };
  assert.equal(snapshot.sources.find(source => source.path === BACKEND)?.schemaVersion, '2026-09-21-p1-backend-v1.2');
  assert.equal(snapshot.sources.find(source => source.path === EFFORT)?.schemaVersion, '2026-09-21-p2-effort-v1.2');
  assert.deepEqual(snapshot.selection.routes.map(route => route.route), backend.endpoints.map(endpoint => endpoint.route).sort());
  assert.ok(backend.testSupport.length > 0);
  assert.equal(snapshot.problems.some(problem => problem.code.startsWith('TEST_SUPPORT')), false);
});

void test('an empty testSupport is valid; an absent one is refused on the backend', async () => {
  const empty = await readStock(plans => {
    plans.backend.testSupport = [];
    plans.effort.testSupport = [];
  });
  assert.deepEqual(errorsOf(empty), []);
  const absent = await readStock(plans => {
    delete (plans.backend as Partial<Json>).testSupport;
  });
  assert.deepEqual(errorsOf(absent), [`TEST_SUPPORT_INVALID ${STOCK_BACKEND}`]);
  assert.match(absent.problems.find(problem => problem.code === 'TEST_SUPPORT_INVALID')!.message, /required \(an empty array is valid\)/);
  assert.equal(absent.consumersReleased, false);
});

void test('an invalid testSupport item is refused by field; D1 does not fill it', async () => {
  const snapshot = await readCurrent(plans => {
    const [first, second] = plans.backend.testSupport;
    Object.assign(first, { owner: 'D1', status: 'ready', actorRefs: ['ghost'], entityRefs: ['Ghost'], gap: '' });
    delete second.sourceRefs;
    second.id = first.id;
    plans.effort.testSupport = plans.backend.testSupport.map(item => ({ ...item }));
  });
  const invalid = snapshot.problems.filter(problem => problem.code === 'TEST_SUPPORT_INVALID').map(problem => problem.message.replace(/^testSupport\[\d+\] \([^)]*\): /, ''));
  for (const expected of [
    'status must be toCreate|toUpdate|toRemove|done.',
    'owner must be L1|runtime.',
    'actorRef ghost is not a needs actor.',
    'entityRef Ghost is not an ontology entity.',
    'no executorRef or cleanupRef and no gap.',
    'duplicate id.',
    'sourceRefs must be an array of refs.',
  ]) assert.ok(invalid.includes(expected), expected);
  assert.equal(snapshot.consumersReleased, false);
  const input = JSON.parse(readFileSync(path.join(CURRENT, BACKEND), 'utf8')) as Json;
  assert.equal(input.testSupport.every(item => item.executorRef === '' && item.cleanupRef === '' && String(item.gap) !== ''), true);
});

void test('a done testSupport item needs both refs', async () => {
  const snapshot = await readCurrent(plans => {
    plans.backend.testSupport[0].status = 'done';
    plans.effort.testSupport[0].status = 'done';
  });
  assert.ok(snapshot.problems.some(problem => problem.code === 'TEST_SUPPORT_INVALID' && /done without executorRef and cleanupRef/.test(problem.message)));
});

void test('effort must mirror the backend testSupport and version', async () => {
  const snapshot = await readStock(plans => {
    plans.effort.testSupport = plans.effort.testSupport.slice(1);
    (plans.effort.meta as Record<string, unknown>).sourceVersion = '2026-09-21-p1-backend-v1.1';
  });
  assert.deepEqual(errorsOf(snapshot), [`DIVERGENT_SOURCE ${STOCK_EFFORT}`, `DIVERGENT_SOURCE ${STOCK_EFFORT}`]);
  assert.deepEqual(snapshot.problems.filter(problem => problem.path === STOCK_EFFORT).map(problem => problem.message).sort(), [
    "meta.sourceVersion is '2026-09-21-p1-backend-v1.1', expected 2026-09-21-p1-backend-v1.2.",
    'testSupport[] is not the copy of the backend plan. Regenerate effort from this backend.',
  ]);
});

void test('an old backend plan is refused for regeneration and not converted', async () => {
  const snapshot = await readStock(plans => {
    plans.backend.schemaVersion = '2026-09-21-p1-backend-v1.1';
    delete (plans.backend as Partial<Json>).testSupport;
  });
  assert.deepEqual(errorsOf(snapshot), [`SCHEMA_DIVERGENT ${STOCK_BACKEND}`]);
  assert.match(snapshot.problems.find(problem => problem.code === 'SCHEMA_DIVERGENT')!.message, /expected 2026-09-21-p1-backend-v1\.2\. Regenerate l4\/controleEstoque\/pool\/l2\/web\/backend\.json with its producer; other versions are not converted\./);
  assert.equal(snapshot.consumersReleased, false);
});

void test('divergent refs and totals between the two plans are refused', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  const snapshot = await readCurrent(plans => {
    const endpoints = plans.effort.endpoints as Array<Record<string, unknown>>;
    endpoints[0].usecaseRef = 'otherUsecase';
    ((plans.effort.totals as Record<string, Record<string, number>>).tables).toCreate += 1;
  });
  const codes = errorsOf(snapshot);
  assert.ok(codes.includes(`DIVERGENT_SOURCE ${BACKEND}`), codes.join());
  assert.ok(codes.includes(`TOTALS_DIVERGENT ${EFFORT}`), codes.join());
  assert.equal(snapshot.consumersReleased, false);
});

void test('the current seed with an entity renamed everywhere reads the same way', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  const before = await readCurrent();
  const after = await readCurrent(undefined, [['ContatoPaciente', 'VinculoX'], ['contatoPaciente', 'vinculoX']]);
  assert.deepEqual(errorsOf(after), []);
  assert.equal(after.consumersReleased, true);
  assert.equal(after.selection.routes.length, before.selection.routes.length);
  assert.equal(after.selection.usecases.length, before.selection.usecases.length);
  assert.ok(after.selection.entities.includes('VinculoX'));
  assert.equal(JSON.stringify(after.selection).includes('ContatoPaciente'), false);
});

void test('a testSupport-only change moves the hash and leaves the functional plan alone', async () => {
  const before = await readStock();
  assert.equal((await readStock(() => {})).snapshotHash, before.snapshotHash);
  const after = await readStock(plans => {
    plans.backend.testSupport[0].gap = `${String(plans.backend.testSupport[0].gap)} (edited)`;
    plans.effort.testSupport[0].gap = plans.backend.testSupport[0].gap;
  });
  assert.deepEqual(errorsOf(after), []);
  assert.notEqual(after.snapshotHash, before.snapshotHash);
  assert.notEqual(after.sources.find(source => source.path === STOCK_BACKEND)?.sha256, before.sources.find(source => source.path === STOCK_BACKEND)?.sha256);
  assert.deepEqual(after.selection, before.selection);
  assert.deepEqual(after.files, before.files);
});

/** The frozen L4 of a module with the d1_208 additions: v4, a system the module declares (a serve and a call) and a call to a sibling system. */
function withExternalSystems(source: string, extra: { sibling: boolean }): string {
  const match = /(export const \w+ = )(\{[\s\S]*\})( as const[^;]*;)/u.exec(source);
  assert.ok(match);
  const body = JSON.parse(match[2]) as Record<string, unknown> & { connections?: unknown[] };
  body.schemaVersion = '2026-11-19-ns5-integration-v4';
  body.connections = [
    ...(body.connections ?? []),
    { connectionId: 'repoHost', operationId: 'changePushed', direction: 'serve', usedBy: ['Starts the review of the change that arrived.'], description: 'A change was pushed.' },
    { connectionId: 'repoHost', operationId: 'listChanges', direction: 'call', usedBy: ['reviewChanges.pickProject'], description: 'Reads the latest changes.' },
    ...(extra.sibling ? [{ connectionId: 'zipLookup', operationId: 'findAddress', direction: 'call', usedBy: ['registerCustomer.typeZipCode'], description: 'Fills the address.' }] : []),
  ];
  body.externalSystems = [{
    id: 'repoHost',
    title: 'Repository host',
    description: 'Where the code lives.',
    settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads the repository.', secret: true }],
    operations: [
      { operationId: 'listChanges', direction: 'call', description: 'The latest changes.' },
      { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' },
    ],
  }];
  return `${source.slice(0, match.index)}${match[1]}${JSON.stringify(body, null, 2)}${match[3]}${source.slice(match.index + match[0].length)}`;
}

void test('d1_208: a v4 L4 with a system of its own is read: a def per system, a serve without a catalog file, no missing digest', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'controleEstoque-39a5166', PROJECT);
  const info = fileInfoFromDisplay(PROJECT, 'l4/controleEstoque/integration.defs.ts')!;
  const original = host.files[fileKey(info)].content;
  seed(host, info, withExternalSystems(original, { sibling: false }));
  const snapshot = await assembleD1Input(PROJECT, 'controleEstoque');
  // The v4 version is accepted: nothing on the integration source is refused.
  assert.deepEqual(snapshot.problems.filter(item => item.path === 'l4/controleEstoque/integration.defs.ts' && item.severity === 'error'), []);
  assert.equal(snapshot.problems.some(item => item.code === 'CONNECTION_CATALOG_MISSING'), false);
  const route = snapshot.selection.requests.find(item => item.serves === 'repoHost.changePushed');
  assert.ok(route, 'the serve of the declared system is a route');
  assert.deepEqual([route.route, route.pageId, route.kind, route.params, route.uses], ['controleEstoque.repoHost.changePushed', 'repoHost', 'cmd', [], []]);
  const planned = snapshot.files.find(file => file.artifactType === 'externalConnection');
  assert.equal(planned?.defPath, 'l1/controleEstoque/layer_1_external/connections/repoHost.defs.ts');
  assert.equal(snapshot.files.filter(file => file.artifactType === 'externalConnection').length, 1);
  assert.equal(snapshot.sources.some(item => item.state === 'missing' && item.path.includes('repoHost')), false);
  assert.equal(snapshot.sources.some(item => item.path.includes('organization/registry')), false, 'no sibling is read when nothing needs one');
});

void test('d1_208: a connection no platform file and no own system owns seals the sibling L4 and the project registry in the sources', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'controleEstoque-39a5166', PROJECT);
  const info = fileInfoFromDisplay(PROJECT, 'l4/controleEstoque/integration.defs.ts')!;
  seed(host, info, withExternalSystems(host.files[fileKey(info)].content, { sibling: true }));
  seed(host, fileInfoFromDisplay(PROJECT, 'l4/organization/registry.defs.ts')!, 'export const solutionRegistry = {"modules":[{"moduleName":"controleEstoque"},{"moduleName":"integrations"}]} as const;');
  const integrations = readFileSync(path.join(HERE, '../../../helpers/connections/fixtures/integrationModule.integration.recorded.txt'), 'utf8');
  seed(host, fileInfoFromDisplay(PROJECT, 'l4/integrations/integration.defs.ts')!, integrations);
  const withSibling = await assembleD1Input(PROJECT, 'controleEstoque');
  const paths = withSibling.sources.map(item => item.path);
  assert.equal(paths.includes('l4/organization/registry.defs.ts'), true);
  assert.equal(paths.includes('l4/integrations/integration.defs.ts'), true);
  // A change in the sibling L4 moves the snapshot: the source key sees the sibling side.
  const changed = integrations.replace('The address of one zip code.', 'The full address of one zip code.');
  assert.notEqual(changed, integrations);
  seed(host, fileInfoFromDisplay(PROJECT, 'l4/integrations/integration.defs.ts')!, changed);
  const after = await assembleD1Input(PROJECT, 'controleEstoque');
  assert.notEqual(after.snapshotHash, withSibling.snapshotHash);
});

void test('d1_217: an inbound event line of the L4 becomes a consumes route of the publisher page, with its usecase', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'controleEstoque-39a5166', PROJECT);
  const snapshot = await assembleD1Input(PROJECT, 'controleEstoque');
  const route = snapshot.selection.requests.find(request => request.consumes === 'compras.recebimentoRegistrado');
  assert.ok(route, JSON.stringify(snapshot.selection.requests.map(request => request.route)));
  assert.deepEqual([route.route, route.pageId, route.kind, route.params, route.serves], ['controleEstoque.compras.recebimentoRegistrado', 'compras', 'cmd', [], undefined]);
  assert.equal(route.uses.length, 1, 'the usecase that creates the written entity');
  assert.match(route.uses[0], /MovimentacaoEstoque/u);
  // The publisher page has no L2 contract; its request service def is planned like the one of a connection.
  assert.equal(snapshot.files.some(file => file.defPath === 'l1/controleEstoque/layer_2_application/requests/compras.defs.ts'), true);
});

const CONTEUDO_INBOUND = (JSON.parse(/=\s*(\{[\s\S]*\})\s*as const/u.exec(readFileSync(path.join(HERE, '../../../agentMaterializeL1/steps/requests50/fixtures/conteudoIntegration5a595492.recorded.txt'), 'utf8'))![1]) as { inbound: Array<Record<string, unknown>> }).inbound[0];

void test('d1_225: an inbound event line that writes nothing is a route that only confirms the receipt: with an effect or without, no usecase and no problem', async () => {
  assert.deepEqual([CONTEUDO_INBOUND.writes, CONTEUDO_INBOUND.effect], [[], 'update'], 'the real line of the L4 of conteudo (5a595492)');
  for (const effect of ['update', 'none', 'transition'] as const) {
    const host = installStudio(PROJECT);
    seedD1Fixture(host, 'controleEstoque-39a5166', PROJECT);
    const info = fileInfoFromDisplay(PROJECT, 'l4/controleEstoque/integration.defs.ts')!;
    const text = host.files[fileKey(info)].content;
    const found = /(export const \w+ = )(\{[\s\S]*\})( as const[^;]*;)/u.exec(text)!;
    const body = JSON.parse(found[2]) as { inbound: Array<Record<string, unknown>> };
    const line = { ...CONTEUDO_INBOUND };
    if (effect === 'none') delete line.effect;
    else line.effect = effect;
    body.inbound = [line];
    seed(host, info, `${text.slice(0, found.index)}${found[1]}${JSON.stringify(body, null, 2)}${found[3]}${text.slice(found.index + found[0].length)}`, 'case');
    const snapshot = await assembleD1Input(PROJECT, 'controleEstoque');
    assert.equal(snapshot.problems.some(problem => problem.code === 'CONSUMES_EFFECT_UNKNOWN'), false, effect);
    assert.equal(snapshot.consumersReleased, true, effect);
    const route = snapshot.selection.requests.find(request => request.consumes === 'repoHost.repositorioAlterado');
    assert.ok(route, effect);
    assert.deepEqual([route.route, route.pageId, route.uses, route.writes], ['controleEstoque.repoHost.repositorioAlterado', 'repoHost', [], ''], effect);
    assert.equal(snapshot.files.some(file => file.defPath === 'l1/controleEstoque/layer_2_application/requests/repoHost.defs.ts'), true, effect);
  }
});

void test('d1_225: a line with writes keeps its usecase and still needs an effect it can name', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'controleEstoque-39a5166', PROJECT);
  const info = fileInfoFromDisplay(PROJECT, 'l4/controleEstoque/integration.defs.ts')!;
  const text = host.files[fileKey(info)].content;
  const found = /(export const \w+ = )(\{[\s\S]*\})( as const[^;]*;)/u.exec(text)!;
  const body = JSON.parse(found[2]) as { inbound: Array<Record<string, unknown>> };
  delete body.inbound[0].effect;
  seed(host, info, `${text.slice(0, found.index)}${found[1]}${JSON.stringify(body, null, 2)}${found[3]}${text.slice(found.index + found[0].length)}`, 'case');
  const snapshot = await assembleD1Input(PROJECT, 'controleEstoque');
  assert.equal(snapshot.problems.some(problem => problem.code === 'CONSUMES_EFFECT_UNKNOWN'), true);
});

void test('d1_231: a connection with a call line before its serve line still gives its catalog to the serve route (the first line did not decide the side)', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'controleEstoque-39a5166', PROJECT);
  const catalog = readFileSync(path.join(HERE, '../../../../../mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8');
  seed(host, { project: 102034, level: 2, folder: 'shared/contracts/connections', shortName: 'cm', extension: '.ts' }, catalog);
  const info = fileInfoFromDisplay(PROJECT, 'l4/controleEstoque/integration.defs.ts')!;
  const original = host.files[fileKey(info)].content;
  const match = /(export const \w+ = )(\{[\s\S]*\})( as const[^;]*;)/u.exec(original)!;
  const body = JSON.parse(match[2]) as Record<string, unknown> & { connections?: unknown[] };
  const callLine = { connectionId: 'cm', operationId: 'listAgents', direction: 'call', usedBy: ['registerCustomer.pick'], entityRefs: ['Produto'], effect: 'list', description: 'Lists.' };
  const serveLine = { connectionId: 'cm', operationId: 'record', direction: 'serve', usedBy: ['Records one run.'], entityRefs: ['Produto'], effect: 'create', description: 'Records.' };
  const serveRoute = async (connections: unknown[]) => {
    body.connections = connections;
    seed(host, info, `${original.slice(0, match.index)}${match[1]}${JSON.stringify(body, null, 2)}${match[3]}${original.slice(match.index + match[0].length)}`);
    const snapshot = await assembleD1Input(PROJECT, 'controleEstoque');
    return { snapshot, route: snapshot.selection.requests.find(item => item.serves === 'cm.record') };
  };
  const serveFirst = await serveRoute([serveLine, callLine]);
  const callFirst = await serveRoute([callLine, serveLine]);
  assert.equal(serveFirst.snapshot.problems.some(item => item.code === 'CONNECTION_CATALOG_MISSING'), false);
  assert.equal(callFirst.snapshot.problems.some(item => item.code === 'CONNECTION_CATALOG_MISSING'), false, 'the order of the lines does not change what is read');
  assert.ok(callFirst.route);
  assert.deepEqual(callFirst.route, serveFirst.route);
  assert.equal(callFirst.snapshot.sources.some(item => item.path === '/_102034_/l2/shared/contracts/connections/cm.ts' && item.state === 'present'), true);
});

void test('d1_233: the integration versions input20 accepts are the list of the NS5, v5 included; any other is refused by name', async () => {
  const { NS5_INTEGRATION_SCHEMA_VERSIONS } = await import('/_102035_/l2/solution/types.js');
  const { D1_SOURCE_SCHEMAS } = await import('/_102021_/l2/agentDefsL1/steps/input20/contracts.js');
  assert.deepEqual([...D1_SOURCE_SCHEMAS.integration], [...NS5_INTEGRATION_SCHEMA_VERSIONS]);
  assert.equal(D1_SOURCE_SCHEMAS.integration.includes('2026-11-20-ns5-integration-v5'), true);
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'controleEstoque-39a5166', PROJECT);
  const info = fileInfoFromDisplay(PROJECT, 'l4/controleEstoque/integration.defs.ts')!;
  const original = host.files[fileKey(info)].content;
  const match = /(export const \w+ = )(\{[\s\S]*\})( as const[^;]*;)/u.exec(original)!;
  const withVersion = (version: string) => `${original.slice(0, match.index)}${match[1]}${JSON.stringify({ ...JSON.parse(match[2]), schemaVersion: version }, null, 2)}${match[3]}${original.slice(match.index + match[0].length)}`;
  const divergent = async (version: string) => {
    seed(host, info, withVersion(version));
    return (await assembleD1Input(PROJECT, 'controleEstoque')).problems.filter(item => item.code === 'SCHEMA_DIVERGENT' && item.path === 'l4/controleEstoque/integration.defs.ts');
  };
  assert.deepEqual(await divergent('2026-11-20-ns5-integration-v5'), []);
  assert.deepEqual(await divergent(NS5_INTEGRATION_SCHEMA_VERSIONS[0]), []);
  const unknown = await divergent('2026-12-01-ns5-integration-v6');
  assert.equal(unknown.length, 1);
  assert.match(unknown[0].message, /v5\. Regenerate/);
});

void test('d1_415: the publisher L4 of a maps line is in the digest, and a missing publisher is pending', async () => {
  const buyer = 'buyer';
  const seller = 'seller';
  const item = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Item',
    kind: 'entity',
    record: { fields: { qty: { type: 'number', required: true, description: 'n' } } },
  };
  const lot = { ...item, entityId: 'Lot' };
  const defs = (name: string, value: unknown) => `export const ${name} = ${JSON.stringify(value)};\n`;
  const seedBuyer = (host: TestHost, lotBody: Record<string, unknown> | null): void => {
    seed(host, fileInfoFromDisplay(PROJECT, `l4/${buyer}/integration.defs.ts`)!, defs('integration', {
      inbound: [{ id: 'arrived', kind: 'event', from: seller, event: 'arrived', entityEffects: [{ entityId: 'Item', effects: ['create'] }], maps: [{ field: 'Item.qty', from: 'Lot.qty' }] }],
    }));
    seed(host, fileInfoFromDisplay(PROJECT, `l4/${buyer}/ontology/index.defs.ts`)!, defs('index', { entities: [{ entityId: 'Item' }] }));
    seed(host, fileInfoFromDisplay(PROJECT, `l4/${buyer}/ontology/Item.defs.ts`)!, defs('item', item));
    if (!lotBody) return;
    seed(host, fileInfoFromDisplay(PROJECT, `l4/${seller}/integration.defs.ts`)!, defs('integration', {
      outbound: [{ id: 'arrived', kind: 'event', event: 'arrived', on: 'Lot.qty' }],
    }));
    seed(host, fileInfoFromDisplay(PROJECT, `l4/${seller}/ontology/index.defs.ts`)!, defs('index', { entities: [{ entityId: 'Lot' }] }));
    seed(host, fileInfoFromDisplay(PROJECT, `l4/${seller}/ontology/Lot.defs.ts`)!, defs('lot', lotBody));
  };
  const host = installStudio(PROJECT);
  seedBuyer(host, lot);
  const first = await assembleD1Input(PROJECT, buyer);
  const lotPath = `l4/${seller}/ontology/Lot.defs.ts`;
  assert.equal(first.sources.some(source => source.path === lotPath && source.state === 'present'), true);
  assert.equal(first.selection.pendingArrivals, undefined);
  assert.ok(first.selection.requests.some(request => request.consumes === 'seller.arrived' && request.inboundMaps?.length === 1));
  seed(host, fileInfoFromDisplay(PROJECT, lotPath)!, defs('lot', { ...lot, record: { fields: { other: { type: 'number', required: true, description: 'n' } } } }), 'changed');
  const second = await assembleD1Input(PROJECT, buyer);
  assert.notEqual(second.snapshotHash, first.snapshotHash);
  assert.equal(second.selection.requests.some(request => request.consumes === 'seller.arrived'), false);
  const missing = installStudio(PROJECT);
  seedBuyer(missing, null);
  const third = await assembleD1Input(PROJECT, buyer);
  const integrationPath = `l4/${seller}/integration.defs.ts`;
  assert.equal(third.sources.some(source => source.path === integrationPath && source.state === 'missing'), true);
  assert.deepEqual(third.selection.pendingArrivals?.[0]?.needs, [{ field: 'Item.qty', from: 'Lot.qty', status: 'noSource' }]);
  assert.equal(third.selection.usecases.some(usecase => usecase.usecaseId === 'createItem'), true);
});
