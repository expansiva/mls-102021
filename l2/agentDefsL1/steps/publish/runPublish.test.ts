/// <mls fileReference="_102021_/l2/agentDefsL1/steps/publish/runPublish.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { RoutePackage } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { useImproveWriter } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { applyCatalog, improveContributions, publishModule, type PublishRoute } from '/_102021_/l2/agentDefsL1/steps/publish/runPublish.js';

const TARGET = fileURLToPath(new URL('../../fixtures/manutencaoFrota/target/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';

interface StoredFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

function fileKey(info: { project: number; level: number; folder: string; shortName: string; extension: string }): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function blankFile(params: { project: number; level: number; folder: string; shortName: string; extension: string }): StoredFile {
  const file: StoredFile = {
    ...params,
    status: 'new',
    content: '',
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  return file;
}

function installStudio(): { files: Record<string, StoredFile> } {
  const files: Record<string, StoredFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: StoredFile) => {
        const file = blankFile(params);
        files[fileKey(file)] = file;
        return file;
      },
      localStor: {
        setContent: async (file: StoredFile, value: { content?: string | null }) => {
          file.content = value.content || '';
          return true;
        },
      },
    },
  };
  return { files };
}

function seed(files: Record<string, StoredFile>, info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function targetRoutes(): PublishRoute[] {
  const usecases = new Map<string, Record<string, unknown>>();
  for (const name of readdirSync(path.join(TARGET, 'usecases'))) {
    usecases.set(name.replace(/\.defs\.ts$/u, ''), parseDefinition(readFileSync(path.join(TARGET, 'usecases', name), 'utf8')));
  }
  const routes: PublishRoute[] = [];
  for (const name of readdirSync(path.join(TARGET, 'endpoints')).sort()) {
    const definition = parseDefinition(readFileSync(path.join(TARGET, 'endpoints', name), 'utf8'));
    for (const endpoint of definition.routes as Array<Record<string, unknown>>) {
      const ids = [...new Set(((endpoint.calls as Array<Record<string, unknown>>) ?? []).map(call => String((call.usecase as { nome?: string }).nome)))];
      routes.push({
        answer: {
          route: endpoint.route,
          endpoint,
          usecases: ids.map(id => usecases.get(id)),
          contractIssues: [],
        },
        cost: 0,
      });
    }
  }
  return routes;
}

function definitionOf(files: Record<string, StoredFile>, folder: string, shortName: string): Record<string, unknown> {
  const file = files[fileKey({ project: PROJECT, level: 1, folder, shortName, extension: '.defs.ts' })];
  assert.ok(file, `${folder}/${shortName}`);
  return parseDefinition(file.content);
}

test('writing the target yields the 15 files', async () => {
  const studio = installStudio();
  const report = await publishModule(PROJECT, MODULE, targetRoutes(), [{ where: 'page', question: 'A format point.', kind: 'format' }]);
  assert.equal(report.usecases.length, 7);
  assert.deepEqual(report.droppedUsecases, []);
  const endpointDir = path.join(TARGET, 'endpoints');
  const usecaseDir = path.join(TARGET, 'usecases');
  assert.equal(readdirSync(endpointDir).length + readdirSync(usecaseDir).length, 15);
  for (const name of readdirSync(endpointDir)) {
    const expected = parseDefinition(readFileSync(path.join(endpointDir, name), 'utf8'));
    assert.deepEqual(definitionOf(studio.files, `${MODULE}/layer_2_application/endpoints`, name.replace(/\.defs\.ts$/u, '')), expected);
  }
  for (const name of readdirSync(usecaseDir)) {
    const expected = parseDefinition(readFileSync(path.join(usecaseDir, name), 'utf8'));
    assert.deepEqual(definitionOf(studio.files, `${MODULE}/layer_2_application/usecases`, name.replace(/\.defs\.ts$/u, '')), expected);
  }
  const gap = report.improve.filter(item => item.cause === 'l4Gap.situacaoDoPlano');
  assert.equal(gap.length, 1);
  assert.equal(gap[0]?.classification, 'moduleGap');
  assert.equal(gap[0]?.priority, 'should');
  assert.deepEqual(gap[0]?.routes, [
    'manutencaoFrota.cadastro_veiculos.listarVeiculosFrota',
    'manutencaoFrota.cadastro_veiculos.obterVeiculo',
    'manutencaoFrota.manutencao_veiculo.abrirOrdem',
    'manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo',
  ]);
  const ambiguities = report.improve.filter(item => item.cause.startsWith('ambiguity.'));
  assert.equal(ambiguities.length, 4);
  assert.ok(ambiguities.every(item => item.classification === 'unclassified' && item.priority === undefined));
  const improve = studio.files[fileKey({ project: PROJECT, level: 4, folder: MODULE, shortName: 'improve', extension: '.defs.ts' })];
  assert.ok(improve);
  assert.match(improve.content, /moduleGap/);
  assert.match(improve.content, /"priority": "should"/u);
  assert.equal(improve.content.includes('"classification": "moduleGap"') && ambiguities.every(item => !improve.content.includes(`"cause": "${item.cause}"`) || improve.content.includes('"classification": "unclassified"')), true);
  for (const item of ambiguities) {
    const causeAt = improve.content.indexOf(`"cause": "${item.cause}"`);
    assert.ok(causeAt >= 0, item.cause);
    const window = improve.content.slice(Math.max(0, causeAt - 400), causeAt + 200);
    assert.equal(window.includes('moduleGap'), false);
    assert.equal(window.includes('"priority"'), false);
  }
  assert.equal(report.blindPoints.length, 1);
  assert.ok(report.ports.length > 0);
  assert.deepEqual(report.outside, [`l4/${MODULE}/improve.defs.ts`]);
});

test('d1_510 s3: Improve written names the file outside l1; a thrown writer and an empty publish do not', async () => {
  installStudio();
  const empty = await publishModule(PROJECT, MODULE, []);
  assert.equal(empty.improve.length, 0);
  assert.equal(empty.outside, undefined);
  useImproveWriter(async () => { throw new Error('disk full'); });
  try {
    const refused = await publishModule(PROJECT, MODULE, targetRoutes());
    assert.equal(refused.outside, undefined);
    assert.match(refused.improveError ?? '', /disk full/u);
  } finally {
    useImproveWriter(null);
  }
});

test('an existing file without generatedBy is refused and stays intact', async () => {
  const studio = installStudio();
  const folder = `${MODULE}/layer_2_application/usecases`;
  const original = 'export const definition = { "usecaseId": "listarVeiculos" };\n';
  seed(studio.files, { project: PROJECT, level: 1, folder, shortName: 'listarVeiculos', extension: '.defs.ts' }, original);
  await assert.rejects(() => publishModule(PROJECT, MODULE, targetRoutes()), /refuses to overwrite/u);
  const kept = studio.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'listarVeiculos', extension: '.defs.ts' })];
  assert.equal(kept?.content, original);
});

test('the Improve mark is not recomputed', () => {
  const contributions = improveContributions(MODULE, [{
    answer: {
      route: 'mod.page.one',
      endpoint: { route: 'mod.page.one', unavailable: { improve: 'ambiguity.kept', missing: 'this prose looks like a gap' } },
      usecases: [],
    },
  }], new Set(['situacaoDoPlano']), '2026-12-14T00:00:00.000Z');
  assert.equal(contributions.length, 1);
  assert.equal(contributions[0]?.classification, 'unclassified');
  assert.equal(contributions[0]?.priority, undefined);
  const hidden = improveContributions(MODULE, [{
    answer: {
      route: 'mod.page.one',
      endpoint: { route: 'mod.page.one', unavailable: { improve: 'l4Gap.situacaoDoPlano', missing: 'already there' } },
      usecases: [],
    },
  }], new Set(['situacaoDoPlano']), '2026-12-14T00:00:00.000Z');
  assert.equal(hidden.length, 0);
});

test('an enlarged use case sends the earlier route back through the gate', () => {
  const id = 'lookup';
  const arquivo = `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/${id}.defs.ts`;
  const base = {
    artifactType: 'l1Usecase',
    schemaVersion: '2026-12-14-d1v2',
    generatedBy: 'agentDefsL1',
    usecaseId: id,
    input: {},
    output: { id: { type: 'uuid' } },
    reads: [],
    checks: [],
    writes: [],
    events: [],
    authority: [],
    transaction: 'none',
  };
  const call = { as: 'a', usecase: { nome: id, arquivo }, want: ['id'] };
  const endpoint = { route: '', kind: 'qry', calls: [call], output: {}, rulesCovered: {} };
  const pack = {
    routeId: `${MODULE}.page.one`,
    pageId: 'page',
    contract: { jsdoc: '', kind: 'qry', writes: '', rules: [], actors: [], grants: [], scope: '', input: '', output: '', interfaces: [] },
    actors: [],
    grants: [],
    rules: [],
    entities: [],
    catalog: [],
  } as RoutePackage;
  const first: PublishRoute = {
    pack,
    answer: { route: `${MODULE}.page.one`, endpoint: { ...endpoint, route: `${MODULE}.page.one` }, usecases: [base] },
  };
  const grown = {
    ...base,
    reads: [{ as: 'row', entity: 'Thing', store: 'module', capability: 'notAPort', order: 1 }],
  };
  const second: PublishRoute = {
    answer: {
      route: `${MODULE}.page.two`,
      endpoint: { ...endpoint, route: `${MODULE}.page.two` },
      usecases: [grown, { ...base, usecaseId: 'nobody', output: {} }],
    },
  };
  const catalog = applyCatalog(PROJECT, [first, second]);
  assert.deepEqual(catalog.dropped, ['nobody']);
  assert.ok((catalog.errors.get(`${MODULE}.page.one`) ?? []).length > 0);
});

test('d1_469 s4: the report lists a cause that has two readings (convention 44)', async () => {
  const cause = 'ambiguity.sharedCause';
  const withReadings = (second: string) => {
    const routes = targetRoutes();
    for (const route of routes) {
      for (const usecase of (route.answer.usecases as Array<Record<string, unknown>>)) {
        for (const item of (usecase.computes as Array<Record<string, unknown>> | undefined) ?? []) {
          if (item.interpretation) item.interpretation = { reading: 'one reading', basedOn: ['l4/m/rules.defs.ts#sharedCause'], improve: cause };
        }
      }
    }
    const holders = routes.flatMap(route => (route.answer.usecases as Array<Record<string, unknown>>).flatMap(usecase => ((usecase.computes as Array<Record<string, unknown>> | undefined) ?? []).filter(item => item.interpretation)));
    assert.ok(holders.length >= 2, 'fixture needs two interpreted computes');
    for (const item of holders) delete item.ruleId;
    (holders[1].interpretation as { reading: string }).reading = second;
    return routes;
  };
  installStudio();
  const same = await publishModule(PROJECT, MODULE, withReadings('one reading'));
  assert.equal(same.readingConflicts?.some(item => item.cause === cause), undefined);
  installStudio();
  const different = await publishModule(PROJECT, MODULE, withReadings('another reading'));
  assert.deepEqual(different.readingConflicts?.find(item => item.cause === cause)?.readings, ['another reading', 'one reading']);
});

test('d1_469 s4: the report counts the use cases and names the ones that serve a single route (convention 47)', async () => {
  installStudio();
  const report = await publishModule(PROJECT, MODULE, targetRoutes());
  assert.equal(report.usecaseCount, 7);
  assert.equal(report.usecaseCount, report.usecases.length);
  for (const row of report.singleRoute) {
    assert.ok(report.usecases.includes(row.usecase), row.usecase);
    assert.equal(typeof row.newBecause, 'string');
  }
  assert.ok(report.singleRoute.some(row => row.usecase === 'abrirOrdemManutencao'));
  assert.equal(report.singleRoute.some(row => row.usecase === 'listarVeiculos'), false);
});

test('d1_470: a route the gate refused at the publish writes no endpoint, and the report says so', async () => {
  const id = 'lookup';
  const arquivo = `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/${id}.defs.ts`;
  const base = {
    artifactType: 'l1Usecase', schemaVersion: '2026-12-14-d1v2', generatedBy: 'agentDefsL1', usecaseId: id,
    input: {}, output: { id: { type: 'uuid' } }, reads: [], checks: [], writes: [], events: [], authority: [], transaction: 'none',
  };
  const call = { as: 'a', usecase: { nome: id, arquivo }, want: ['id'] };
  const endpoint = { route: '', kind: 'qry', calls: [call], output: {}, rulesCovered: {} };
  const pack = {
    routeId: `${MODULE}.page.one`, pageId: 'page',
    contract: { jsdoc: '', kind: 'qry', writes: '', rules: [], actors: [], grants: [], scope: '', input: '', output: '', interfaces: [] },
    actors: [], grants: [], rules: [], entities: [], catalog: [],
  } as RoutePackage;
  const first: PublishRoute = { pack, answer: { route: `${MODULE}.page.one`, endpoint: { ...endpoint, route: `${MODULE}.page.one` }, usecases: [base] } };
  const grown = { ...base, reads: [{ as: 'row', entity: 'Thing', store: 'module', capability: 'notAPort', order: 1 }] };
  const second: PublishRoute = { answer: { route: `${MODULE}.page.two`, endpoint: { ...endpoint, route: `${MODULE}.page.two` }, usecases: [grown] } };
  const studio = installStudio();
  const report = await publishModule(PROJECT, MODULE, [first, second]);
  const rows = Object.fromEntries(report.routes.map(row => [row.route, row]));
  assert.equal(rows[`${MODULE}.page.one`].status, 'failed');
  assert.equal(rows[`${MODULE}.page.one`].endpointWritten, false);
  assert.equal(rows[`${MODULE}.page.two`].endpointWritten, true);
  const written = definitionOf(studio.files, `${MODULE}/layer_2_application/endpoints`, 'page');
  assert.deepEqual((written.routes as Array<{ route: string }>).map(item => item.route), [`${MODULE}.page.two`]);
});

test('d1_470: a def of an earlier generation that this one does not write is removed, and a file this agent did not write stays', async () => {
  const studio = installStudio();
  const unlinked: string[] = [];
  (globalThis as unknown as { mls: { events: unknown } }).mls.events = { fireFileAction: () => undefined };
  (globalThis as unknown as { mls: { stor: { localStor: Record<string, unknown> } } }).mls.stor.localStor.deleteFile = async (file: StoredFile) => {
    file.status = 'deleted';
    unlinked.push(`${file.folder}/${file.shortName}`);
  };
  const folder = `${MODULE}/layer_2_application/usecases`;
  seed(studio.files, { project: PROJECT, level: 1, folder, shortName: 'oldOne', extension: '.defs.ts' }, '{ "generatedBy": "agentDefsL1" }');
  seed(studio.files, { project: PROJECT, level: 1, folder, shortName: 'handMade', extension: '.defs.ts' }, '{ "generatedBy": "outro" }');
  seed(studio.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'oldPage', extension: '.defs.ts' }, '{ "generatedBy": "agentDefsL1" }');
  const report = await publishModule(PROJECT, MODULE, targetRoutes());
  assert.deepEqual(report.removedStale, [`${MODULE}/layer_2_application/endpoints/oldPage`, `${folder}/oldOne`]);
  assert.deepEqual(unlinked.sort(), [`${MODULE}/layer_2_application/endpoints/oldPage`, `${folder}/oldOne`]);
  assert.notEqual(studio.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'handMade', extension: '.defs.ts' })].status, 'deleted');
  const again = await publishModule(PROJECT, MODULE, targetRoutes());
  assert.equal(again.removedStale, undefined, 'nothing is left to remove');
});
