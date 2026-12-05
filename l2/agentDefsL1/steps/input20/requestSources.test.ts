/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/requestSources.test.ts" enhancement="_blank"/>

// d1_399 s1: a derived field of another entity, and a qry whose output is a value, ask resolve25 which lists to read; the answer is `uses`.

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import type { D1InputArtifacts, D1InputSnapshot, D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { buildD1InputSnapshot } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { resolverAnswers } from '/_102021_/l2/agentDefsL1/helpers/d1TestResolver.js';
import {
  requestSourcePath,
  requestSourcesAnswerRoute,
  requestSourcesGaps,
  requestSourcesOf,
} from '/_102021_/l2/agentDefsL1/steps/input20/requestSources.js';

function usecase(entity: string, operation: string): D1SelectedUsecase {
  const usecaseId = `${operation}${entity}`;
  return { usecaseId, entity, operation, status: 'toCreate', existing: '', identity: usecaseId, routes: [] };
}

function body(entityId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    entityId,
    kind: extra.kind ?? 'entity',
    title: extra.title ?? entityId,
    storage: extra.storage ?? { target: 'moduleDatabase' },
    ...(extra.capabilities ? { capabilities: extra.capabilities } : {}),
    ...(extra.relationships ? { relationships: extra.relationships } : {}),
    record: { fields: extra.fields ?? { id: { type: 'uuid', derived: true } } },
  };
}

void test('an entity with a derived field asks the other lists; none and a missing answer leave the sources empty', () => {
  const entities = {
    Board: body('Board', {
      title: 'Board card',
      fields: {
        id: { type: 'uuid', derived: true },
        version: { type: 'integer', derived: true },
        total: { type: 'number', derived: true, description: 'Sum of the lines of this board.' },
      },
      relationships: { lines: { to: 'Line', relationshipId: 'boardLines', title: 'lines of the board', cardinality: '1:N' } },
    }),
    Line: body('Line', { title: 'Board line' }),
    Cell: body('Cell', { title: 'Line cell' }),
  };
  const gaps = requestSourcesGaps({
    usecases: [usecase('Board', 'list'), usecase('Line', 'list'), usecase('Cell', 'list')],
    entities,
    requests: [],
    processing: new Map(),
  });
  assert.deepEqual(gaps.map(item => item.entityId), ['Board']);
  assert.deepEqual(gaps[0].candidates, [
    { entityId: 'Cell', title: 'Line cell', relationship: '' },
    { entityId: 'Line', title: 'Board line', relationship: 'lines of the board' },
  ]);
  assert.equal(gaps[0].description, 'Sum of the lines of this board.');
  assert.equal(requestSourcesAnswerRoute(gaps[0]), 'requestSources:Board');
  assert.equal(requestSourcePath('Line'), 'source.Line');

  const answers = (...choices: string[]): Map<string, Array<{ path: string; choice: string }>> => new Map([[
    'requestSources:Board',
    ['Cell', 'Line'].map((name, index) => ({ path: `source.${name}`, choice: choices[index] ?? 'none' })),
  ]]);
  assert.deepEqual(requestSourcesOf(gaps[0], answers('none', 'Line')), ['Line']);
  assert.deepEqual(requestSourcesOf(gaps[0], answers('none', 'none')), []);
  assert.deepEqual(requestSourcesOf(gaps[0], new Map()), []);
});

void test('a panel with only read.window is not asked; aggregate.byWindow stays unasked', () => {
  const row = body('Row', {
    fields: { total: { type: 'number', derived: true, description: 'Sum of the lines.' } },
  });
  const entities = {
    Window: body('Window', {
      capabilities: { 'read.window': 'Resume by window.' },
      fields: { total: { type: 'number', derived: true, description: 'Sum of the window.' } },
    }),
    Series: body('Series', {
      capabilities: { 'aggregate.byWindow': 'Resume by month.' },
      fields: { total: { type: 'number', derived: true, description: 'Sum of the month.' } },
    }),
    Row: row,
  };
  const gaps = requestSourcesGaps({
    usecases: [usecase('Window', 'list'), usecase('Series', 'list'), usecase('Row', 'list')],
    entities,
    requests: [],
    processing: new Map(),
  });
  assert.deepEqual(gaps.map(item => item.entityId), ['Row']);
});

function detailsOf(groups: Record<string, unknown>): Record<string, unknown> {
  return { details: { type: 'object', fields: groups } };
}

void test('a role with a module-owned derived field is asked; platform, organization, and no owner stay out of the description', () => {
  const entities = {
    Panel: body('Panel', {
      capabilities: { 'aggregate.byWindow': 'Resume by month.' },
      fields: { total: { type: 'number', derived: true, description: 'Sum of the month.' } },
    }),
    Clerk: body('Clerk', {
      kind: 'role',
      storage: { target: 'mdm' },
      fields: detailsOf({
        identification: {
          type: 'object',
          owner: 'platform',
          fields: { label: { type: 'string', derived: true, description: 'Platform label.' } },
        },
        general: {
          type: 'object',
          owner: 'organization',
          fields: { note: { type: 'string', derived: true, description: 'Organization note.' } },
        },
        loose: {
          type: 'object',
          fields: { extra: { type: 'string', derived: true, description: 'Field with no owner.' } },
        },
        desk: {
          type: 'object',
          owner: 'module',
          fields: {
            score: { type: 'number', derived: true, description: 'Count of desks.' },
            code: { type: 'string', description: 'A stored code.' },
          },
        },
      }),
    }),
    Guest: body('Guest', {
      kind: 'role',
      storage: { target: 'mdm' },
      fields: detailsOf({
        identification: {
          type: 'object',
          owner: 'platform',
          fields: { label: { type: 'string', derived: true, description: 'Platform label only.' } },
        },
      }),
    }),
    Vendor: body('Vendor', {
      kind: 'external',
      fields: detailsOf({
        desk: {
          type: 'object',
          owner: 'module',
          fields: { score: { type: 'number', derived: true, description: 'Count of vendors.' } },
        },
      }),
    }),
    Stamp: body('Stamp', {
      fields: {
        id: { type: 'uuid', derived: true },
        version: { type: 'integer', derived: true },
        openedAt: { type: 'timestamp', filledBy: 'system', derived: true, description: 'When it opened.' },
      },
    }),
    Line: body('Line'),
  };
  const gaps = requestSourcesGaps({
    usecases: [
      usecase('Panel', 'list'),
      usecase('Clerk', 'list'),
      usecase('Guest', 'list'),
      usecase('Vendor', 'list'),
      usecase('Stamp', 'list'),
      usecase('Line', 'list'),
    ],
    entities,
    requests: [],
    processing: new Map(),
  });
  assert.deepEqual(gaps.map(item => item.entityId), ['Clerk']);
  assert.equal(gaps[0].description, 'Count of desks.');
  assert.deepEqual(gaps[0].candidates.map(item => item.entityId), ['Guest', 'Line', 'Panel', 'Stamp', 'Vendor']);
});

type PoolRow = { usecaseId: string; entity: string; operation: string; status: string; existing: string };

function artifactsOf(): D1InputArtifacts {
  const files = loadD1Fixture('synthetic-v2');
  const parsed = new Map<string, unknown>();
  const contractTexts: Record<string, string> = {};
  for (const [file, text] of Object.entries(files)) {
    const kind = file.endsWith('.defs.ts') ? 'defs' : 'json';
    parsed.set(file, parseD1Source(text, kind));
    const contract = /^l2\/ledgerDesk\/web\/contracts\/([A-Za-z0-9_]+)\.defs\.ts$/.exec(file);
    if (contract) contractTexts[contract[1]] = text;
  }
  const journeys: Record<string, unknown> = {};
  const entities: Record<string, unknown> = {};
  for (const [file, value] of parsed) {
    if (file.includes('/journeys/') && !file.endsWith('/index.defs.ts')) journeys[file.split('/').pop()?.replace(/\.defs\.ts$/, '') || ''] = value;
    if (file.includes('/ontology/') && !file.endsWith('/index.defs.ts') && !file.includes('/_102034_/')) {
      entities[file.split('/').pop()?.replace(/\.defs\.ts$/, '') || ''] = value;
    }
  }
  const root = 'l4/ledgerDesk';
  return {
    sources: [...parsed.keys()].sort().map(path => ({
      path, sha256: 'fixture', bytes: 1, schemaVersion: '', state: 'present' as const,
    })),
    module: parsed.get(`${root}/module.defs.ts`) ?? null,
    journeyIndex: parsed.get(`${root}/journeys/index.defs.ts`) ?? null,
    journeys,
    ontologyIndex: parsed.get(`${root}/ontology/index.defs.ts`) ?? null,
    entities,
    rules: parsed.get(`${root}/rules.defs.ts`) ?? null,
    workflows: parsed.get(`${root}/workflows.defs.ts`) ?? null,
    access: parsed.get(`${root}/access.defs.ts`) ?? null,
    integration: parsed.get(`${root}/integration.defs.ts`) ?? null,
    menu: parsed.get(`${root}/pool/l2/web/menu.json`) ?? null,
    needs: parsed.get(`${root}/pool/l1/web/needs.json`) ?? null,
    backend: parsed.get(`${root}/pool/l2/web/backend.json`) ?? null,
    effort: parsed.get(`${root}/pool/l2/web/effort.json`) ?? null,
    planner: parsed.get(`${root}/pool/l1/pipeline.json`) ?? null,
    contracts: {},
    contractTexts,
    presentDefs: [],
  };
}

function ontologyBody(entityId: string, fields: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName: 'ledgerDesk',
    entityId,
    kind: extra.kind ?? 'entity',
    class: 'supporting',
    title: extra.title ?? entityId,
    storage: extra.storage ?? { target: 'moduleDatabase' },
    ...(extra.capabilities ? { capabilities: extra.capabilities } : {}),
    ...(extra.relationships ? { relationships: extra.relationships } : {}),
    record: { fields },
  };
}

function registerEntity(artifacts: D1InputArtifacts, row: Record<string, unknown>): void {
  const entityId = String(row.entityId);
  artifacts.entities[entityId] = row;
  (artifacts.ontologyIndex as { entities: Array<Record<string, unknown>> }).entities.push({ entityId, kind: row.kind ?? 'entity', class: 'supporting' });
  artifacts.sources.push({
    path: `l4/ledgerDesk/ontology/${entityId}.defs.ts`,
    sha256: 'fixture',
    bytes: 1,
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    state: 'present',
  });
}

function planPortTable(artifacts: D1InputArtifacts, entity: string, portId: string, tableId: string): void {
  const backend = artifacts.backend as { ports: Array<Record<string, unknown>>; tables: Array<Record<string, unknown>> };
  const effort = artifacts.effort as { tables: Array<Record<string, unknown>>; totals: { tables: { toCreate: number } } };
  backend.ports.push({ portId, entity, status: 'toCreate', tableRefs: [tableId], noTable: 'ok' });
  backend.tables.push({ tableId, entity, status: 'toCreate', tableRefs: [tableId], noTable: 'ok' });
  effort.tables.push({ tableId, entity, status: 'toCreate', tableRefs: [tableId], noTable: 'ok' });
  effort.totals.tables.toCreate += 1;
}

function deskOf(pool: PoolRow[], contract: string): D1InputArtifacts {
  const artifacts = artifactsOf();
  (artifacts.backend as Record<string, unknown>).usecases = pool;
  (artifacts.effort as Record<string, unknown>).usecases = pool.map(item => ({ ...item }));
  artifacts.contractTexts = { board: contract };
  return artifacts;
}

function boardContract(routes: string, extras = ''): string {
  return `/// <mls fileReference="_102047_/l2/ledgerDesk/web/contracts/board.defs.ts" enhancement="_blank"/>

export interface BoardRow {
  id: string;
  version: number;
  total: number;
}

export interface LineRow {
  id: string;
  version: number;
  amount: number;
}

${extras}export interface BoardContracts {
${routes}
}
`;
}

function qry(route: string, key: string, typeName: string, many: boolean): string {
  return `  '${route}': {
    kind: 'qry';
    input: {};
    output: { ${key}: ${typeName}${many ? '[]' : ''} };
    meta: { output: { ${key}: { entity: '${typeName === 'BoardRow' ? 'Board' : typeName === 'LineRow' ? 'Line' : 'DeskNote'}'; many: ${many} } }; lists: {}; params: {} };
    rules: [];
    access: { actors: ['clerk']; grants: ['manageDesk']; scope: 'organization' };
  };`;
}

function valueQry(route: string, processing: string): string {
  return `  /**
   * Purpose: Show a total.
   * Input: None.
   * Processing: ${processing}
   * Output: total.
   */
  '${route}': {
    kind: 'qry';
    input: {};
    output: { total: number };
    meta: { output: {}; lists: {}; params: {} };
    rules: [];
    access: { actors: ['clerk']; grants: ['manageDesk']; scope: 'organization' };
  };`;
}

const BOARD_FIELDS = {
  id: { type: 'uuid', derived: true },
  version: { type: 'integer' },
  total: { type: 'number', derived: true, description: 'Sum of the lines of this board.' },
};
const LINE_FIELDS = {
  id: { type: 'uuid', derived: true },
  version: { type: 'integer' },
  amount: { type: 'number' },
  packed: { type: 'number', derived: true, description: 'Count of the cells of this line.' },
};
const CELL_FIELDS = {
  id: { type: 'uuid', derived: true },
  version: { type: 'integer' },
  mark: { type: 'string' },
};

function withBoardLine(artifacts: D1InputArtifacts, cell = false): void {
  registerEntity(artifacts, ontologyBody('Board', BOARD_FIELDS, {
    title: 'Board card',
    relationships: { lines: { to: 'Line', relationshipId: 'boardLines', title: 'lines of the board', cardinality: '1:N' } },
  }));
  registerEntity(artifacts, ontologyBody('Line', LINE_FIELDS, { title: 'Board line' }));
  planPortTable(artifacts, 'Board', 'BoardRepository', 'board');
  planPortTable(artifacts, 'Line', 'LineRepository', 'line');
  if (cell) {
    registerEntity(artifacts, ontologyBody('Cell', CELL_FIELDS, { title: 'Line cell' }));
    planPortTable(artifacts, 'Cell', 'CellRepository', 'cell');
  }
}

function usesOf(snapshot: D1InputSnapshot, route: string): string[] {
  return snapshot.selection.requests.find(item => item.route === route)?.uses ?? [];
}

void test('a derived field answered with another entity adds that list to the route; none and no answer leave uses', () => {
  const pool: PoolRow[] = [
    { usecaseId: 'listBoard', entity: 'Board', operation: 'list', status: 'toCreate', existing: '' },
    { usecaseId: 'listLine', entity: 'Line', operation: 'list', status: 'toCreate', existing: '' },
  ];
  const artifacts = deskOf(pool, boardContract(`${qry('ledgerDesk.board.load', 'boards', 'BoardRow', true)}\n${qry('ledgerDesk.board.lines', 'lines', 'LineRow', true)}`));
  withBoardLine(artifacts);
  const answers = resolverAnswers(artifacts);
  const asked = buildD1InputSnapshot({ project: 102047, moduleName: 'ledgerDesk' }, artifacts, null, answers);
  const boardGap = asked.selection.requestSourcesGaps?.find(item => item.entityId === 'Board');
  assert.ok(boardGap);
  assert.deepEqual(asked.selection.requestSources?.Board, []);
  assert.deepEqual(usesOf(asked, 'ledgerDesk.board.load'), ['listBoard']);

  answers.set('requestSources:Board', [{ path: 'source.Line', choice: 'none' }]);
  const none = buildD1InputSnapshot({ project: 102047, moduleName: 'ledgerDesk' }, artifacts, null, answers);
  assert.deepEqual(none.selection.requestSources?.Board, []);
  assert.deepEqual(usesOf(none, 'ledgerDesk.board.load'), ['listBoard']);

  answers.set('requestSources:Board', [{ path: 'source.Line', choice: 'Line' }]);
  const answered = buildD1InputSnapshot({ project: 102047, moduleName: 'ledgerDesk' }, artifacts, null, answers);
  assert.deepEqual(answered.selection.requestSources?.Board, ['Line']);
  assert.deepEqual(usesOf(answered, 'ledgerDesk.board.load'), ['listBoard', 'listLine']);
  assert.deepEqual(usesOf(answered, 'ledgerDesk.board.lines'), ['listLine'], 'a route of the source entity is unchanged');
});

void test('a source of a source is closed by transitivity on the request that returns the outer entity', () => {
  const pool: PoolRow[] = [
    { usecaseId: 'listBoard', entity: 'Board', operation: 'list', status: 'toCreate', existing: '' },
    { usecaseId: 'listLine', entity: 'Line', operation: 'list', status: 'toCreate', existing: '' },
    { usecaseId: 'listCell', entity: 'Cell', operation: 'list', status: 'toCreate', existing: '' },
  ];
  const artifacts = deskOf(pool, boardContract(qry('ledgerDesk.board.load', 'boards', 'BoardRow', true)));
  withBoardLine(artifacts, true);
  const answers = resolverAnswers(artifacts);
  answers.set('requestSources:Board', [{ path: 'source.Line', choice: 'Line' }]);
  answers.set('requestSources:Line', [{ path: 'source.Cell', choice: 'Cell' }]);
  const snapshot = buildD1InputSnapshot({ project: 102047, moduleName: 'ledgerDesk' }, artifacts, null, answers);
  assert.deepEqual(usesOf(snapshot, 'ledgerDesk.board.load'), ['listBoard', 'listCell', 'listLine']);
});

void test('a value output of a qry is a separate question; the processing text is what the model reads', () => {
  const pool: PoolRow[] = [
    { usecaseId: 'listBoard', entity: 'Board', operation: 'list', status: 'toCreate', existing: '' },
    { usecaseId: 'listLine', entity: 'Line', operation: 'list', status: 'toCreate', existing: '' },
  ];
  const processing = 'Sum of the lines of every open board.';
  const artifacts = deskOf(pool, boardContract(`${qry('ledgerDesk.board.load', 'boards', 'BoardRow', true)}\n${valueQry('ledgerDesk.board.total', processing)}`));
  withBoardLine(artifacts);
  const answers = resolverAnswers(artifacts);
  const asked = buildD1InputSnapshot({ project: 102047, moduleName: 'ledgerDesk' }, artifacts, null, answers);
  const valueGap = asked.selection.requestSourcesGaps?.find(item => item.route === 'ledgerDesk.board.total');
  assert.ok(valueGap);
  assert.equal(valueGap.description, processing);
  assert.equal(requestSourcesAnswerRoute(valueGap), 'requestValue:ledgerDesk.board.total');
  assert.deepEqual(usesOf(asked, 'ledgerDesk.board.total'), []);

  answers.set('requestValue:ledgerDesk.board.total', [
    { path: 'source.Board', choice: 'Board' },
    { path: 'source.Line', choice: 'Line' },
  ]);
  const answered = buildD1InputSnapshot({ project: 102047, moduleName: 'ledgerDesk' }, artifacts, null, answers);
  assert.deepEqual(answered.selection.requestSources?.['ledgerDesk.board.total'], ['Board', 'Line']);
  assert.deepEqual(usesOf(answered, 'ledgerDesk.board.total'), ['listBoard', 'listLine']);
});

void test('a panel entity stays on derivedSources and is not asked here; a role with a module-owned derived field is asked', () => {
  const pool: PoolRow[] = [
    { usecaseId: 'listPanel', entity: 'Panel', operation: 'list', status: 'toCreate', existing: '' },
    { usecaseId: 'listLine', entity: 'Line', operation: 'list', status: 'toCreate', existing: '' },
    { usecaseId: 'listClerk', entity: 'Clerk', operation: 'list', status: 'toCreate', existing: '' },
  ];
  const artifacts = deskOf(pool, boardContract(qry('ledgerDesk.board.lines', 'lines', 'LineRow', true)));
  registerEntity(artifacts, ontologyBody('Panel', {
    periodo: { type: 'timestamp', derived: true },
    total: { type: 'number', derived: true, description: 'Sum of the month.' },
  }, { capabilities: { 'aggregate.byWindow': 'Resume by month over the named sources.' } }));
  registerEntity(artifacts, ontologyBody('Clerk', {
    details: {
      type: 'object',
      fields: {
        identification: {
          type: 'object',
          owner: 'platform',
          fields: { label: { type: 'string', derived: true, description: 'Platform label.' } },
        },
        desk: {
          type: 'object',
          owner: 'module',
          fields: { score: { type: 'number', derived: true, description: 'Count of desks.' } },
        },
      },
    },
  }, { kind: 'role', storage: { target: 'mdm' } }));
  registerEntity(artifacts, ontologyBody('Line', LINE_FIELDS));
  planPortTable(artifacts, 'Panel', 'PanelRepository', 'panel');
  planPortTable(artifacts, 'Line', 'LineRepository', 'line');
  const snapshot = buildD1InputSnapshot({ project: 102047, moduleName: 'ledgerDesk' }, artifacts, null, resolverAnswers(artifacts));
  assert.equal(snapshot.selection.requestSourcesGaps?.some(item => item.entityId === 'Panel'), false);
  const clerk = snapshot.selection.requestSourcesGaps?.find(item => item.entityId === 'Clerk');
  assert.ok(clerk);
  assert.equal(clerk.description, 'Count of desks.');
});
