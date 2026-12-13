/// <mls fileReference="_102021_/l2/agentDefsL1/steps/finalize80/improvePublish.test.ts" enhancement="_blank"/>

// d1_464: the finalize80 write, on the simulated host. One contribution lands in improve.defs.ts,
// a second call keeps the id and the other producer, and a failed write stays a review on the report.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { installStudio } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/source.js';
import type { D1FinalizeReport } from '/_102021_/l2/agentDefsL1/steps/finalize80/contracts.js';
import { improveContributions, type ImproveReportInput, type ImproveReportRequest } from '/_102021_/l2/agentDefsL1/steps/finalize80/improveReport.js';
import { publishDerivedImprove } from '/_102021_/l2/agentDefsL1/steps/finalize80/improvePublish.js';
import { readImproveStore, writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';

const PROJECT = 102047;
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/improveReport');
const FIRST_SEEN = '20261213120000.1000';
const SECOND_SEEN = '20261213130000.1000';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function load(moduleDir: string): ImproveReportInput {
  const read = (file: string) => readFileSync(path.join(moduleDir, file), 'utf8');
  const moduleBody = parseD1Source(read('module.defs.ts'), 'defs');
  const input = JSON.parse(read('input.json')) as { problems?: ImproveReportInput['problems']; selection?: unknown };
  const entities: Record<string, unknown> = {};
  for (const name of readdirSync(path.join(moduleDir, 'ontology'))) {
    if (!name.endsWith('.defs.ts') || name === 'index.defs.ts') continue;
    const body = parseD1Source(readFileSync(path.join(moduleDir, 'ontology', name), 'utf8'), 'defs');
    if (isRecord(body) && typeof body.entityId === 'string') entities[body.entityId] = body;
  }
  const moduleName = isRecord(moduleBody) && typeof moduleBody.moduleName === 'string' ? moduleBody.moduleName : '';
  const userLanguage = isRecord(moduleBody) && typeof moduleBody.userLanguage === 'string' ? moduleBody.userLanguage : 'en';
  const requestDir = path.join(moduleDir, 'requests');
  const requests: ImproveReportRequest[] = [];
  try {
    for (const name of readdirSync(requestDir)) {
      if (!name.endsWith('.defs.ts')) continue;
      requests.push({
        path: path.posix.join('requests', name),
        body: parseD1Source(readFileSync(path.join(requestDir, name), 'utf8'), 'defs'),
      });
    }
  } catch {
    // A control receipt has no request defs.
  }
  return {
    moduleName,
    problems: input.problems ?? [],
    selection: input.selection,
    entities,
    requests,
    inputPath: 'input.json',
    userLanguage,
    seenAt: FIRST_SEEN,
    baseRevision: 'rev-fixture',
  };
}

function routeNames(file: ImproveReportRequest): string[] {
  const data = isRecord(file.body) && isRecord(file.body.data) ? file.body.data : file.body;
  const list = isRecord(data) && Array.isArray(data.requests) ? data.requests : [];
  return list.filter(isRecord).map(item => item.route).filter((route): route is string => typeof route === 'string');
}

/** The request file that holds the unresolved route and still reports. The full receipt is the false positive. */
function reportedInput(): ImproveReportInput {
  const hits = readdirSync(FIXTURES)
    .filter(name => !name.startsWith('.'))
    .map(name => load(path.join(FIXTURES, name)))
    .flatMap(input => {
      const unresolved = new Set(input.problems.map(problem => problem.ownerRef).filter((route): route is string => typeof route === 'string'));
      return input.requests
        .filter(file => routeNames(file).some(route => unresolved.has(route)))
        .map(file => ({ ...input, requests: [file] }))
        .filter(candidate => improveContributions(candidate).length === 1);
    });
  hits.sort((left, right) => left.requests[0].path.localeCompare(right.requests[0].path));
  assert.ok(hits.length >= 1);
  return hits[0];
}

async function put(level: number, folder: string, shortName: string, extension: string, content: string): Promise<void> {
  const file = await mls.stor.addOrUpdateFile({ project: PROJECT, level, folder, shortName, extension, status: 'new' });
  await mls.stor.localStor.setContent(file, { contentType: 'string', content });
}

function stub(moduleName: string, shortName: string, body: Record<string, unknown>): Promise<void> {
  const folder = shortName.includes('/') ? `${moduleName}/${shortName.slice(0, shortName.lastIndexOf('/'))}` : moduleName;
  const name = shortName.slice(shortName.lastIndexOf('/') + 1).replace(/\.defs\.ts$/, '');
  return put(4, folder, name, '.defs.ts', `export const artifact = ${JSON.stringify({ ...body, moduleName })} as const;\n`);
}

async function seed(moduleName: string, requests: readonly ImproveReportRequest[]): Promise<void> {
  const dir = path.join(FIXTURES, moduleName);
  await put(4, moduleName, 'module', '.defs.ts', readFileSync(path.join(dir, 'module.defs.ts'), 'utf8'));
  await put(4, `${moduleName}/ontology`, 'index', '.defs.ts', readFileSync(path.join(dir, 'ontology/index.defs.ts'), 'utf8'));
  for (const name of readdirSync(path.join(dir, 'ontology'))) {
    if (!name.endsWith('.defs.ts') || name === 'index.defs.ts') continue;
    await put(4, `${moduleName}/ontology`, name.replace(/\.defs\.ts$/, ''), '.defs.ts', readFileSync(path.join(dir, 'ontology', name), 'utf8'));
  }
  for (const file of requests) {
    const name = path.posix.basename(file.path).replace(/\.defs\.ts$/, '');
    await put(1, `${moduleName}/layer_2_application/requests`, name, '.defs.ts', `export const definition = ${JSON.stringify(file.body)} as const;\n`);
  }
  await stub(moduleName, 'journeys/index.defs.ts', { schemaVersion: '2026-09-10-ns5-journey-v1', journeys: [] });
  await stub(moduleName, 'rules.defs.ts', { schemaVersion: '2026-09-16-ns5-rules-v2', rules: {} });
  await stub(moduleName, 'workflows.defs.ts', { schemaVersion: '2026-09-17-ns5-workflows-v3', processes: [] });
  await stub(moduleName, 'access.defs.ts', { schemaVersion: '2026-09-12-ns5-access-v3', actors: [] });
  await stub(moduleName, 'integration.defs.ts', { schemaVersion: '2026-11-17-ns5-integration-v3', inbound: [], outbound: [] });
}

function bareReport(): D1FinalizeReport {
  return { findings: [] } as unknown as D1FinalizeReport;
}

test('finalize80 writes the contribution, a second call does not duplicate it, and a failed write is a review', async () => {
  const input = reportedInput();
  const moduleName = input.moduleName;
  installStudio(PROJECT);
  await seed(moduleName, input.requests);
  await writeImproveContribution(PROJECT, moduleName, [{
    moduleName,
    requirement: 'kept-by-another-producer',
    target: 'kept-by-another-producer',
    cause: 'OTHER',
    title: 'kept',
    motivation: 'kept',
    seenAt: '20261213000000.1000',
    baseRevision: 'rev-other',
    source: { producer: 'plannerL4', layer: 'L4', code: 'OTHER', authorId: 'plannerL4', evidenceRefs: [] },
  }]);

  const first = await publishDerivedImprove(PROJECT, moduleName, input, bareReport(), FIRST_SEEN);
  assert.equal(first.trace, '');
  const stored = await readImproveStore(PROJECT, moduleName);
  const ours = stored.reports.filter(item => item.source.some(source => source.producer === 'agentDefsL1'));
  assert.equal(ours.length, 1);
  assert.equal(ours[0].requirement, improveContributions(input)[0].requirement);
  assert.equal(ours[0].lastSeenAt, FIRST_SEEN);
  assert.equal(stored.reports.some(item => item.source.some(source => source.producer === 'plannerL4')), true);
  const id = ours[0].id;

  const second = await publishDerivedImprove(PROJECT, moduleName, input, bareReport(), SECOND_SEEN);
  assert.equal(second.trace, '');
  const again = await readImproveStore(PROJECT, moduleName);
  const repeated = again.reports.filter(item => item.source.some(source => source.producer === 'agentDefsL1'));
  assert.equal(repeated.length, 1);
  assert.equal(repeated[0].id, id);
  assert.equal(repeated[0].lastSeenAt, SECOND_SEEN);
  assert.equal(again.reports.some(item => item.source.some(source => source.producer === 'plannerL4')), true);
  const improve = Object.values(mls.stor.files).find(file => file && file.shortName === 'improve' && file.extension === '.defs.ts');
  assert.ok(improve && typeof improve.content === 'string' && improve.content.includes(id));

  installStudio(PROJECT);
  await seed(moduleName, input.requests);
  await put(4, moduleName, 'rules', '.defs.ts', '');
  const failed = await publishDerivedImprove(PROJECT, moduleName, input, bareReport(), FIRST_SEEN);
  assert.match(failed.trace, /^IMPROVE_WRITE_FAILED: /);
  const finding = failed.report.findings.find(item => item.code === 'IMPROVE_WRITE_FAILED');
  assert.ok(finding);
  assert.equal(finding.severity, 'review');
  assert.equal(failed.trace.includes(finding.message), true);
  assert.equal(Object.values(mls.stor.files).some(file => file && file.shortName === 'improve'), false);
});
