/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12Smoke.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildM12Report, readSmokeState } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { M12_SMOKE_VERSION, acceptedEntryProblems, evaluateSmoke, smokeInputsHash, smokeState, type SmokeAcceptedEntry, type SmokeCaseLike, type SmokeDiffLike, type SmokeFile } from '/_102021_/l2/agentMaterializeL1/helpers/m12Smoke.js';
import { M12_UNIT_STATUS_VERSION } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { inputsHashOnDisk, lastCleanSmokeCommit } from '/_102021_/l2/agentMaterializeL1/testing/smoke/smokeWrite.js';

const ok = (route: string, extra: Partial<SmokeCaseLike> = {}): SmokeCaseLike => ({ pass: 'happy', route, kind: 'qry', verdict: 'ok', conforms: [], ...extra });
const diff = (key: string, before: string, after: string, arrival = false): SmokeDiffLike => ({ kind: 'code', key, before, after, arrival });
const entry = (over: Partial<SmokeAcceptedEntry> = {}): SmokeAcceptedEntry => ({ case: 'happy a', before: 'refused 400 OLD', after: 'refused 400 NEW', against: 'abc', reason: 'the rule changed on purpose in the L4', by: 'dono', at: '2026-11-26', ...over });

void test('d1_333: 5xx, an exception, an output outside the type and a difference block; a refusal alone and the arrivals do not', () => {
  const results: SmokeCaseLike[] = [
    ok('r1'),
    { pass: 'happy', route: 'r2', kind: 'cmd', verdict: 'refused', status: 400, code: 'X', conforms: [] },
    { pass: 'happy', route: 'r3', kind: 'cmd', verdict: 'failed', status: 501, code: 'NOT_IMPLEMENTED', conforms: [] },
    { pass: 'happy', route: 'r4', kind: 'qry', verdict: 'error', code: 'ERROR', conforms: [] },
    ok('r5', { conforms: ['$.x: missing'] }),
    { pass: 'happy', route: 'arr', kind: 'arrival', verdict: 'error', code: 'ERROR', conforms: [] },
    { pass: 'happy', route: 'sk', kind: 'qry', verdict: 'skipped', conforms: [] },
  ];
  const verdict = evaluateSmoke({ results, differences: [diff('happy a', 'ok 200', 'refused 400 X'), diff('happy arr', 'ok 200', 'refused 403 F', true)], accepted: [], against: 'abc' });
  assert.deepEqual(verdict.blocks.map(item => [item.kind, item.key]), [['failed', 'happy r3'], ['error', 'happy r4'], ['typed', 'happy r5'], ['difference', 'happy a']]);
  assert.deepEqual(verdict.skipped, ['happy sk']);
  assert.equal(verdict.arrivals.cases, 1);
  assert.equal(verdict.arrivals.differences, 1);
});

void test('d1_333: a difference is accepted only by an entry with the same case, before, after and compared commit; an entry that matches nothing is stale', () => {
  const d = [diff('happy a', 'refused 400 OLD', 'refused 400 NEW')];
  const match = evaluateSmoke({ results: [], differences: d, accepted: [entry()], against: 'abc' });
  assert.deepEqual(match.blocks, []);
  assert.equal(match.used.length, 1);
  for (const other of [entry({ case: 'happy b' }), entry({ before: 'x' }), entry({ after: 'y' }), entry({ against: 'zzz' })]) {
    const miss = evaluateSmoke({ results: [], differences: d, accepted: [other], against: 'abc' });
    assert.equal(miss.blocks.length, 1);
    assert.equal(miss.stale.length, 1);
  }
});

void test('d1_333: a reason of at least 20 characters and a name are needed to accept', () => {
  assert.deepEqual(acceptedEntryProblems({ reason: 'too short', by: 'dono' }), ['The reason needs at least 20 characters.']);
  assert.deepEqual(acceptedEntryProblems({ reason: 'the rule changed on purpose', by: ' ' }), ['Say who accepts it.']);
  assert.deepEqual(acceptedEntryProblems({ reason: 'the rule changed on purpose', by: 'dono' }), []);
});

const fileOf = (over: Partial<SmokeFile> = {}): SmokeFile => ({ schemaVersion: M12_SMOKE_VERSION, module: 'm', createdAt: '2026-11-26', against: null, inputsHash: 'h1', counts: { routes: 1, executed: 2, ok: 2, refused: 0, failed: 0, error: 0, skipped: 0, outsideType: 0 }, blocks: [], skipped: [], arrivals: { cases: 0, refused: 0, error: 0, differences: 0 }, differences: [], accepted: [], stale: [], ...over });

void test('d1_333: the state of the smoke: pending without a file, stale when the module changed, blocked with a block, ok otherwise', () => {
  assert.equal(smokeState(null, 'h1').code, 'SMOKE_PENDING');
  assert.equal(smokeState(fileOf(), 'h2').code, 'SMOKE_STALE');
  const blocked = smokeState(fileOf({ blocks: [{ kind: 'error', key: 'happy r', detail: 'ERROR' }] }), 'h1');
  assert.equal(blocked.code, 'SMOKE_BLOCKED');
  assert.match(blocked.detail, /happy r/u);
  assert.deepEqual([smokeState(fileOf(), 'h1').ok, smokeState(fileOf(), 'h1').code], [true, '']);
});

void test('d1_333: the report is complete only when the smoke is ok (and as before when it was not asked)', () => {
  const unit = { schemaVersion: '2026-10-05-m12-unit-v1', layer: 'usecases', unitId: 'u', defRef: 'd', status: 'done', code: '', attempt: 1, diagnostic: '', inputHash: 'x', outputs: {}, updatedAt: 'now' } as never;
  assert.equal(buildM12Report(1, 'm', [unit], [], [], null).status, 'complete');
  assert.equal(buildM12Report(1, 'm', [unit], [], [], null, smokeState(fileOf(), 'h1')).status, 'complete');
  for (const [file, hash] of [[null, 'h1'], [fileOf(), 'h2'], [fileOf({ blocks: [{ kind: 'failed', key: 'k', detail: 'd' }] }), 'h1']] as const) {
    const report = buildM12Report(1, 'm', [unit], [], [], null, smokeState(file, hash));
    assert.equal(report.status, 'partial');
    assert.ok(report.smoke?.code);
  }
});

void test('d1_333: the inputs hash does not depend on the order, and moves with an output or a contract', async () => {
  const a = await smokeInputsHash([{ key: 'usecases/a', outputs: { f: 'h' } }, { key: 'tests/p', outputs: {} }], [{ name: 'x.defs.ts', text: 'X' }]);
  assert.equal(a, await smokeInputsHash([{ key: 'tests/p', outputs: {} }, { key: 'usecases/a', outputs: { f: 'h' } }], [{ name: 'x.defs.ts', text: 'X' }]));
  assert.notEqual(a, await smokeInputsHash([{ key: 'usecases/a', outputs: { f: 'h2' } }, { key: 'tests/p', outputs: {} }], [{ name: 'x.defs.ts', text: 'X' }]));
  assert.notEqual(a, await smokeInputsHash([{ key: 'usecases/a', outputs: { f: 'h' } }, { key: 'tests/p', outputs: {} }], [{ name: 'x.defs.ts', text: 'Y' }]));
});

void test('d1_333: the hash on disk is the one of the receipts and contracts of the module; the compared commit is the last that delivered a smoke without a block', async () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), 'smoke-write-'));
  const write = (rel: string, text: string) => { mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); writeFileSync(path.join(repo, rel), text); };
  write('l1/m/pipeline/agentMaterializeL1/usecases/a.json', JSON.stringify({ schemaVersion: M12_UNIT_STATUS_VERSION, outputs: { f: 'h' } }));
  write('l1/m/pipeline/agentMaterializeL1/drafts/usecases/a_code.txt', 'draft');
  write('l2/m/web/contracts/p.defs.ts', 'X');
  assert.equal(await inputsHashOnDisk(repo, 'm'), await smokeInputsHash([{ key: 'usecases/a', outputs: { f: 'h' } }], [{ name: 'p.defs.ts', text: 'X' }]));
  const git = (...args: string[]) => spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' });
  git('init', '-q');
  assert.equal(lastCleanSmokeCommit(repo, 'm'), null, 'no smoke yet');
  write('l1/m/pipeline/agentMaterializeL1/smoke.json', JSON.stringify(fileOf({ blocks: [{ kind: 'error', key: 'k', detail: 'd' }] })));
  git('add', '.'); git('commit', '-q', '-m', 'blocked');
  assert.equal(lastCleanSmokeCommit(repo, 'm'), null, 'the last smoke blocked');
  write('l1/m/pipeline/agentMaterializeL1/smoke.json', JSON.stringify(fileOf()));
  git('add', '.'); git('commit', '-q', '-m', 'clean');
  const head = git('rev-parse', 'HEAD').stdout.trim();
  assert.equal(lastCleanSmokeCommit(repo, 'm'), head);
});

/** The module as it is on disk, served as the Studio stor: the same files for `inputsHashOnDisk` and for `readSmokeState`. */
function storOf(repo: string, project: number, rels: readonly string[]): void {
  const files: Record<string, { project: number; level: number; folder: string; shortName: string; extension: string; status: string; getContent: () => Promise<string> }> = {};
  const keyOf = (i: { project: number; level: number; folder: string; shortName: string; extension: string }) => `${i.project}_${i.level}_${i.folder}/${i.shortName}${i.extension}`;
  for (const rel of rels) {
    const [lvl, ...rest] = rel.split('/');
    const name = rest[rest.length - 1];
    const doubled = name.endsWith('.defs.ts') ? '.defs.ts' : name.slice(name.lastIndexOf('.'));
    const info = { project, level: Number(lvl.slice(1)), folder: rest.slice(0, -1).join('/'), shortName: name.slice(0, -doubled.length), extension: doubled };
    files[keyOf(info)] = { ...info, status: 'changed', getContent: async () => readFileSync(path.join(repo, rel), 'utf8') };
  }
  (globalThis as { mls: unknown }).mls = { actualProject: project, stor: { files, getKeyToFile: keyOf } };
}

void test('d1_517 m0: a layer folder with a receipt and a JSON that is not one gives the same hash on disk and in the stor, so the smoke is not stale', async () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), 'smoke-receipt-'));
  const write = (rel: string, text: string) => { mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); writeFileSync(path.join(repo, rel), text); };
  const run = 'l1/m/pipeline/agentMaterializeL1';
  write(`${run}/usecases/a.json`, JSON.stringify({ schemaVersion: M12_UNIT_STATUS_VERSION, layer: 'usecases', unitId: 'a', status: 'done', outputs: { f: 'h' } }));
  write(`${run}/usecases/report.json`, JSON.stringify({ text: 'a round report, not a receipt' }));
  write('l2/m/web/contracts/p.defs.ts', 'X');
  const onDisk = await inputsHashOnDisk(repo, 'm');
  write(`${run}/smoke.json`, JSON.stringify(fileOf({ inputsHash: onDisk })));
  storOf(repo, 102099, [`${run}/usecases/a.json`, `${run}/usecases/report.json`, `${run}/smoke.json`, 'l2/m/web/contracts/p.defs.ts']);
  assert.equal(onDisk, await smokeInputsHash([{ key: 'usecases/a', outputs: { f: 'h' } }], [{ name: 'p.defs.ts', text: 'X' }]), 'a JSON that is not a receipt is not an input');
  const state = await readSmokeState(102099, 'm');
  assert.equal(state.code, '', `${state.code}: ${state.detail}`);
});

import { parseSmokeArgs } from '/_102021_/l2/agentMaterializeL1/testing/smoke/smokeCli.js';

void test('d1_335: there is no "accept all": the option is refused, and each --accept takes its own --reason', () => {
  assert.throws(() => parseSmokeArgs(['m', '/repo', '--write', '--accept-all', '--reason', 'a reason of enough characters', '--by', 'x']), /Unknown option --accept-all/u);
  assert.throws(() => parseSmokeArgs(['m', '/repo', '--write', '--accept', 'happy a', '--accept', 'happy b', '--reason', 'only one reason given here ok']), /Each --accept needs its own --reason \(2 --accept, 1 --reason\)/u);
  assert.throws(() => parseSmokeArgs(['m', '/repo', '--write', '--accept', 'happy a']), /Each --accept needs its own --reason/u);
  const ok = parseSmokeArgs(['m', '/repo', '--write', '--accept', 'happy a', '--reason', 'first reason long enough', '--accept', 'failure a [v]', '--reason', 'second reason long enough', '--by', 'dono']);
  assert.deepEqual(ok.accept, [{ case: 'happy a', reason: 'first reason long enough' }, { case: 'failure a [v]', reason: 'second reason long enough' }]);
  assert.deepEqual([ok.module, ok.subject, ok.write, ok.by], ['m', '/repo', true, 'dono']);
  assert.equal(parseSmokeArgs(['m', 'abc123', '--against', 'def456']).against, 'def456');
});

void test('d1_348: a real body or a grown body refused by the validation of the route blocks; the minimum body refused, or another code, does not', () => {
  const arrival = (variant: string, code: string): SmokeCaseLike => ({ pass: 'happy', route: 'telegram.telegram.messageArrived', kind: 'arrival', variant, verdict: 'refused', status: null, code, message: 'message.from.is_bot is not permitted.', conforms: [] });
  const verdict = evaluateSmoke({ results: [arrival('real:update-start @row0', 'VALIDATION_ERROR'), arrival('update_id+grown @row0', 'VALIDATION_ERROR'), arrival('update_id @row0', 'VALIDATION_ERROR'), arrival('real:update-start @row1', 'refused')], differences: [], accepted: [], against: null });
  assert.deepEqual(verdict.blocks.map(item => [item.kind, item.key]), [['input', 'happy telegram.telegram.messageArrived [real:update-start @row0]'], ['input', 'happy telegram.telegram.messageArrived [update_id+grown @row0]']]);
  assert.match(verdict.blocks[0].detail, /is_bot is not permitted/u);
});

import { declaredGapOf, seedEntitiesOf, withDeclaredGap, type SmokeSeedDeclaration } from '/_102021_/l2/agentMaterializeL1/helpers/m12Smoke.js';

const declared: SmokeSeedDeclaration = {
  refs: { Order: ['Person', 'Item'], Item: [] },
  gaps: { Person: { code: 'RUNTIME_MDM_FIXTURE_UNREFERENCED', owner: 'runtime' } },
};

void test('h18 L1-c: a 5xx of a route whose seed points at an entity with a gap the seeds declare is skipped with the gap, and does not block', () => {
  const entities = seedEntitiesOf({ id: '<seed:Order.id>', other: ['<seed:Item.id>'], plain: 'x' });
  assert.deepEqual(entities, ['Order', 'Item']);
  const gap = declaredGapOf(entities, declared);
  assert.deepEqual(gap, { code: 'RUNTIME_MDM_FIXTURE_UNREFERENCED', owner: 'runtime' });
  const failed = { pass: 'happy', route: 'r', kind: 'qry', verdict: 'failed' as const, status: 500, code: 'SOURCE_GAP', message: 'no source', conforms: [] };
  const result = withDeclaredGap(failed, gap);
  assert.equal(result.verdict, 'skipped');
  assert.match(String(result.message), /gap: RUNTIME_MDM_FIXTURE_UNREFERENCED, owner: runtime/u);
  const verdict = evaluateSmoke({ results: [result], differences: [], accepted: [], against: null });
  assert.deepEqual(verdict.blocks, []);
  assert.deepEqual(verdict.skipped, ['happy r (gap: RUNTIME_MDM_FIXTURE_UNREFERENCED, owner: runtime)']);
  assert.equal(verdict.counts.failed, 0);
  assert.equal(verdict.counts.skipped, 1);
});

void test('d1_513: zero executed cases with planned routes blocks; some executed, none planned, or a missing count does not', () => {
  const cause = 'no controllers in the module';
  const empty = evaluateSmoke({ results: [], differences: [], accepted: [], against: null, plannedRoutes: 18, cause });
  assert.deepEqual(empty.blocks.map(item => item.kind), ['empty']);
  assert.match(empty.blocks[0].detail, /smoke executed 0 of 18 routes/u);
  assert.match(empty.blocks[0].detail, new RegExp(cause, 'u'));
  const some = evaluateSmoke({ results: [ok('a'), ok('b'), ok('c'), ok('d'), ok('e')], differences: [], accepted: [], against: null, plannedRoutes: 18 });
  assert.equal(some.blocks.some(item => item.kind === 'empty'), false);
  const none = evaluateSmoke({ results: [], differences: [], accepted: [], against: null, plannedRoutes: 0 });
  assert.deepEqual(none.blocks, []);
  const absent = evaluateSmoke({ results: [], differences: [], accepted: [], against: null });
  assert.deepEqual(absent.blocks, []);
});

const oldCounts = { routes: 0, executed: 0, ok: 0, refused: 0, failed: 0, error: 0, skipped: 0, outsideType: 0 };

void test('d1_513 s1a2: an old smoke.json without plannedRoutes blocks from the module count, or as unknown', () => {
  const old = fileOf({ counts: oldCounts });
  delete old.plannedRoutes;
  const known = smokeState(old, 'h1', 18);
  assert.equal(known.code, 'SMOKE_BLOCKED');
  assert.equal(known.blocks[0]?.kind, 'empty');
  assert.match(known.detail, /smoke executed 0 of 18 routes/u);
  const unknown = smokeState(old, 'h1');
  assert.equal(unknown.code, 'SMOKE_BLOCKED');
  assert.match(unknown.detail, /smoke executed 0 routes, and the planned count is unknown/u);
  const ran = smokeState(fileOf({ counts: { ...oldCounts, executed: 3, ok: 3 } }), 'h1');
  assert.equal(ran.ok, true);
  assert.equal(ran.code, '');
  const filed = smokeState(fileOf({ counts: oldCounts, plannedRoutes: 18, cause: 'no controllers in the module' }), 'h1', 4);
  assert.match(filed.detail, /smoke executed 0 of 18 routes/u);
  assert.match(filed.detail, /no controllers in the module/u);
  assert.equal(filed.detail.includes('4'), false);
  const none = smokeState(old, 'h1', 0);
  assert.equal(none.ok, true);
  assert.equal(none.code, '');
});

void test('d1_513 s1b: a skipped case with NO_SEED blocks; another gap does not', () => {
  const other = { pass: 'happy', route: 'r', kind: 'qry', verdict: 'skipped' as const, status: null, code: 'RUNTIME_MDM_FIXTURE_UNREFERENCED', message: 'gap: RUNTIME_MDM_FIXTURE_UNREFERENCED, owner: runtime', conforms: [], gap: { code: 'RUNTIME_MDM_FIXTURE_UNREFERENCED', owner: 'runtime' } };
  const open = evaluateSmoke({ results: [other], differences: [], accepted: [], against: null, plannedRoutes: 1 });
  assert.equal(open.blocks.some(item => item.kind === 'noSeed'), false);
  const missing = { pass: 'happy', route: 'mod.page.list', kind: 'qry', verdict: 'skipped' as const, status: null, code: 'NO_SEED', message: 'no seed row for Item', conforms: [], gap: { code: 'NO_SEED', owner: 'mod' } };
  const blocked = evaluateSmoke({ results: [missing], differences: [], accepted: [], against: null, plannedRoutes: 1 });
  assert.equal(blocked.blocks.length, 1);
  assert.equal(blocked.blocks[0].kind, 'noSeed');
  assert.equal(blocked.blocks[0].detail, 'happy mod.page.list: no seed row for Item');
  assert.deepEqual(blocked.skipped, ['happy mod.page.list (gap: NO_SEED, owner: mod)']);
  const state = smokeState(fileOf({ counts: { ...oldCounts, routes: 1, executed: 1, skipped: 1 }, blocks: blocked.blocks, skipped: blocked.skipped }), 'h1', 1);
  assert.equal(state.ok, false);
  assert.equal(state.code, 'SMOKE_BLOCKED');
});

void test('d1_513: a smoke.json with 0 of N routes, read from disk, is blocked and not complete', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'smoke-empty-'));
  const rel = path.join(dir, 'smoke.json');
  const written = fileOf({ counts: { routes: 0, executed: 0, ok: 0, refused: 0, failed: 0, error: 0, skipped: 0, outsideType: 0 }, plannedRoutes: 18, cause: 'no controllers in the module' });
  writeFileSync(rel, `${JSON.stringify(written)}\n`);
  const file = JSON.parse(readFileSync(rel, 'utf8')) as SmokeFile;
  const state = smokeState(file, 'h1');
  assert.equal(state.ok, false);
  assert.equal(state.code, 'SMOKE_BLOCKED');
  assert.equal(state.blocks[0]?.kind, 'empty');
  assert.match(state.detail, /smoke executed 0 of 18 routes/u);
});

void test('h18 L1-c: a 500 with no gap declared stays failed and blocks; so do a 501 and a refusal that depend on one', () => {
  assert.equal(declaredGapOf(seedEntitiesOf({ id: '<seed:Item.id>' }), declared), null);
  assert.equal(declaredGapOf([], declared), null);
  const failed = { pass: 'happy', route: 'r', kind: 'qry', verdict: 'failed' as const, status: 500, code: 'SOURCE_GAP', message: 'no source', conforms: [] };
  const alone = withDeclaredGap(failed, null);
  assert.equal(alone.verdict, 'failed');
  assert.deepEqual(evaluateSmoke({ results: [alone], differences: [], accepted: [], against: null }).blocks.map(item => [item.kind, item.key]), [['failed', 'happy r']]);
  const gap = declaredGapOf(['Order'], declared);
  assert.equal(withDeclaredGap({ ...failed, status: 501, code: 'NOT_IMPLEMENTED' }, gap).verdict, 'failed');
  assert.equal(withDeclaredGap({ ...failed, verdict: 'refused' as const, status: 400 }, gap).verdict, 'refused');
});
