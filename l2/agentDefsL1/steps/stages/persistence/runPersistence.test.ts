/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { buildStagePorts } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { useRevisionReader } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { useEndpointImproveReader, useEndpointImproveWriter } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js';
import { executeStage, sha256Hex, type StageRecord, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { assertPersistenceGate, newRequiredColumnGaps, requiredColumnGapName, requiredColumnNote, runPersistenceStage5, type RequiredColumn } from '/_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.js';

const PROJECT = 102099;
const MODULE = 'desk';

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

function installStudio(): Record<string, StoredFile> {
  const files: Record<string, StoredFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    events: { fireFileAction() {} },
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
          file.status = 'changed';
          return true;
        },
        deleteFile: async (file: StoredFile) => {
          file.status = 'deleted';
        },
      },
    },
  };
  return files;
}

function seed(files: Record<string, StoredFile>, info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

function wrap(name: string, object: string): string {
  return `export const ${name} = ${object} as const;\nexport default ${name};\n`;
}

function entityDef(id: string, storage: 'mdm' | 'table', fields: string): string {
  return wrap('definition', `{
    "schemaVersion": "2026-12-17-l1-domain-v2",
    "artifactType": "l1DomainEntity",
    "artifactId": ${JSON.stringify(id)},
    "moduleName": ${JSON.stringify(MODULE)},
    "status": "pending",
    "dependencies": [],
    "data": { "storage": ${JSON.stringify(storage)}, "fields": ${fields} }
  }`);
}

const TICKET_L4 = wrap('deskTicket', `{
  "entityId": "Ticket",
  "kind": "entity",
  "storage": { "table": "desk_ticket" },
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system" },
      "title": { "type": "string", "required": true }
    }
  },
  "capabilities": { "create": "Creates a ticket.", "read.byId": "Reads one ticket." }
}`);

const AGENT_L4 = wrap('deskAgent', `{
  "entityId": "Agent",
  "kind": "role",
  "roleTag": "desk.agent",
  "subtype": "Person",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system" },
      "details": {
        "type": "object",
        "fields": {
          "identification": { "type": "object", "fields": { "name": { "type": "string", "required": true } } }
        }
      }
    }
  },
  "capabilities": { "read.byId": "Reads one agent." }
}`);

const TICKET_ENTITY = entityDef('Ticket', 'table', `[
  { "path": "id", "writtenBy": "system" },
  { "path": "version", "writtenBy": "system" },
  { "path": "title", "writtenBy": "module" }
]`);

const AGENT_ENTITY = entityDef('Agent', 'mdm', `[
  { "path": "id", "writtenBy": "system" },
  { "path": "details.identification.name", "writtenBy": "organization" }
]`);

const ONE_EVENT = wrap('deskIntegration', `{
  "outbound": [
    { "id": "ticketOpened", "kind": "event", "event": "ticketOpened", "on": "Ticket.create", "description": "A ticket was opened.", "entityRefs": ["Ticket"] }
  ]
}`);

function source(path: string, text: string): { path: string; text: string } {
  return { path, text };
}

function seedModule(files: Record<string, StoredFile>, integration: string | null): void {
  const l4 = [
    source(`l4/${MODULE}/ontology/Agent.defs.ts`, AGENT_L4),
    source(`l4/${MODULE}/ontology/Ticket.defs.ts`, TICKET_L4),
  ];
  const entities = [
    source(`l1/${MODULE}/layer_3_domain/entities/Agent.defs.ts`, AGENT_ENTITY),
    source(`l1/${MODULE}/layer_3_domain/entities/Ticket.defs.ts`, TICKET_ENTITY),
  ];
  if (integration) l4.push(source(`l4/${MODULE}/integration.defs.ts`, integration));
  for (const file of [...l4, ...entities]) {
    const rel = file.path.replace(/^l[14]\/[^/]+\//, '');
    const slash = rel.lastIndexOf('/');
    const folder = slash < 0 ? MODULE : `${MODULE}/${rel.slice(0, slash)}`;
    const base = slash < 0 ? rel : rel.slice(slash + 1);
    const dot = base.indexOf('.');
    const level = file.path.startsWith('l4/') ? 4 : 1;
    seed(files, { project: PROJECT, level, folder, shortName: base.slice(0, dot), extension: base.slice(dot) }, file.text);
  }
  const ports = buildStagePorts(PROJECT, MODULE, l4, entities);
  for (const file of ports.files) {
    const slash = file.path.lastIndexOf('/');
    const folder = `${MODULE}/${file.path.slice(0, slash)}`;
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    seed(files, { project: PROJECT, level: 1, folder, shortName: base.slice(0, dot), extension: base.slice(dot) }, file.content);
  }
}

function defOf(content: string): { data: Record<string, unknown>; artifactType: string } {
  const value = parseDefObject(content, 'written') as { data: Record<string, unknown>; artifactType: string };
  return value;
}

void test('d1_493 s1: adapter functions follow the port, the table is only tdm, and one outbound event is copied by id', async () => {
  const files = installStudio();
  seedModule(files, ONE_EVENT);
  const first = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const paths = first.files.map(file => file.path);
  assert.deepEqual(paths, [
    'layer_1_external/integration/outbound.defs.ts',
    'layer_1_external/persistence/AgentAdapter.defs.ts',
    'layer_1_external/persistence/TicketAdapter.defs.ts',
    'layer_1_external/persistence/TicketTable.defs.ts',
  ]);
  assert.equal(paths.some(path => path.includes('AgentTable')), false);

  const ticketPort = defOf(files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'TicketPort', extension: '.defs.ts' })].content);
  const ticketAdapter = defOf(first.files.find(file => file.path.endsWith('TicketAdapter.defs.ts'))!.content);
  const portFns = (ticketPort.data.functions as Array<{ name: string }>).map(fn => fn.name);
  const adapterFns = (ticketAdapter.data.functions as Array<{ function: string; writes?: string[] }>).map(fn => fn.function);
  assert.deepEqual(adapterFns, portFns);
  assert.equal(ticketAdapter.data.family, 'tdm');
  assert.deepEqual(ticketAdapter.data.binding, { kind: 'table', artifactId: 'TicketTable' });
  const create = (ticketAdapter.data.functions as Array<{ function: string; writes?: string[] }>).find(fn => fn.function === 'create');
  assert.deepEqual(create?.writes, ['title']);

  const table = defOf(first.files.find(file => file.path.endsWith('TicketTable.defs.ts'))!.content);
  const columns = (table.data.columns as Array<{ name: string }>).map(column => column.name);
  assert.ok(columns.includes('title'));
  assert.ok(columns.includes('version'), 'model system key');
  assert.deepEqual(table.data.primaryKey, ['id']);

  const agent = defOf(first.files.find(file => file.path.endsWith('AgentAdapter.defs.ts'))!.content);
  assert.equal(agent.data.family, 'mdm');
  assert.deepEqual(agent.data.binding, { kind: 'mdm' });
  assert.equal(agent.data.subtype, 'Person');

  const outbound = defOf(first.files.find(file => file.path.endsWith('outbound.defs.ts'))!.content);
  assert.deepEqual(outbound.data.events, [{ id: 'ticketOpened', on: 'Ticket.create', entity: 'Ticket' }]);
  assert.equal(JSON.stringify(outbound).includes('A ticket was opened'), false);

  for (const file of first.files) {
    const slash = file.path.lastIndexOf('/');
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/${file.path.slice(0, slash)}`, shortName: base.slice(0, dot), extension: base.slice(dot) }, file.content);
  }
  const second = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.deepEqual(second.files, first.files, 'a disk equal to the output still returns every file of the stage (d1_514 g1)');
});

void test('d1_493 s1: no outbound file when the L4 has no event', async () => {
  const files = installStudio();
  seedModule(files, null);
  const result = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(result.files.some(file => file.path.includes('outbound')), false);
});

void test('d1_493 s1: a missing function or an adapter without a port is refused and nothing is returned', async () => {
  assert.throws(
    () => assertPersistenceGate({
      ports: [{ entity: 'Ticket', functions: ['create', 'read_byId'] }],
      adapters: [{ entity: 'Ticket', functions: ['create'] }],
      tables: ['Ticket'],
      familyByEntity: new Map([['Ticket', 'tdm']]),
    }),
    /function read_byId has no adapter function/,
  );
  assert.throws(
    () => assertPersistenceGate({
      ports: [{ entity: 'Ticket', functions: ['create'] }],
      adapters: [{ entity: 'Ticket', functions: ['create'] }, { entity: 'Extra', functions: ['read_byId'] }],
      tables: ['Ticket'],
      familyByEntity: new Map([['Ticket', 'tdm']]),
    }),
    /adapter Extra has no port/,
  );

  const files = installStudio();
  seedModule(files, null);
  seed(files, {
    project: PROJECT,
    level: 1,
    folder: `${MODULE}/layer_1_external/persistence`,
    shortName: 'ExtraAdapter',
    extension: '.defs.ts',
  }, 'export const definition = { "artifactType": "l1Adapter" } as const;\n');
  await assert.rejects(
    () => runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] }),
    /adapter Extra has no port/,
  );
  const written = Object.values(files).filter(file => file.folder.endsWith('/persistence') && file.shortName === 'TicketAdapter');
  assert.equal(written.length, 0);
});

void test('d1_512 g1b: a new required column without a default is a gap only on a table that already exists', () => {
  const previous: RequiredColumn[] = [
    { name: 'id', required: true },
    { name: 'title', required: true },
    { name: 'version', required: true, default: 1 },
  ];
  const added: RequiredColumn = { name: 'plate', required: true };
  assert.deepEqual(newRequiredColumnGaps(previous, [...previous, added]), ['plate']);
  assert.deepEqual(newRequiredColumnGaps(previous, [...previous, { name: 'plate', required: true, default: 'x' }]), []);
  assert.deepEqual(newRequiredColumnGaps(previous, [...previous, { name: 'plate', required: false }]), []);
  assert.deepEqual(newRequiredColumnGaps(null, [...previous, added]), []);
  assert.deepEqual(newRequiredColumnGaps(previous, previous), []);
  assert.deepEqual(newRequiredColumnGaps(
    previous.filter(column => column.name !== 'version'),
    previous,
  ), []);
  assert.equal(requiredColumnGapName('Ticket', 'plate'), 'l4Gap.newRequiredColumnTicketPlate');
  assert.match(requiredColumnGapName('Ticket', 'plate'), /^l4Gap\.[a-z][A-Za-z0-9]*$/u);
});

void test('d1_512 g1b: stage 5 notes the new column, writes the Improve gap, and still returns the same files', async () => {
  const files = installStudio();
  seedModule(files, null);
  const before = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(before.notes, undefined);
  for (const file of before.files) {
    const slash = file.path.lastIndexOf('/');
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/${file.path.slice(0, slash)}`, shortName: base.slice(0, dot), extension: base.slice(dot) }, file.content);
  }
  const l4 = files[fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Ticket', extension: '.defs.ts' })];
  l4.content = l4.content.replace(
    '"title": { "type": "string", "required": true }',
    '"title": { "type": "string", "required": true }, "plate": { "type": "string", "required": true }',
  );
  const contributions: Array<{ requirement?: string; title: string; verificationStatus?: string; classification?: string; source?: { evidenceRefs?: string[] } }> = [];
  useRevisionReader(async () => 'rev-1');
  useEndpointImproveReader(async () => ({ schemaVersion: 'test', moduleName: MODULE, reports: [], suggestions: [], history: [] }) as never);
  useEndpointImproveWriter(async (_project, _module, rows) => { contributions.push(...rows); });
  try {
    const withGap = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
    const note = requiredColumnNote('Ticket', 'plate');
    assert.deepEqual(withGap.notes, [note]);
    assert.deepEqual(withGap.outside, [`l4/${MODULE}/improve.defs.ts`]);
    assert.equal(contributions.length, 1);
    assert.equal(contributions[0].requirement, 'l4Gap.newRequiredColumnTicketPlate');
    assert.equal(contributions[0].title, note);
    assert.equal(contributions[0].verificationStatus, 'verified');
    assert.equal(contributions[0].classification, 'moduleGap');
    assert.deepEqual(contributions[0].source?.evidenceRefs, ['layer_1_external/persistence/TicketTable.defs.ts']);

    const clean = installStudio();
    seedModule(clean, null);
    const ontology = clean[fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Ticket', extension: '.defs.ts' })];
    ontology.content = l4.content;
    const withoutPrevious = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
    assert.equal(withoutPrevious.notes, undefined);
    const tableOf = (rows: typeof withGap.files) => rows.find(file => file.path.endsWith('TicketTable.defs.ts'))?.content;
    assert.equal(tableOf(withGap.files), tableOf(withoutPrevious.files));
    assert.ok(tableOf(withGap.files)?.includes('"name": "plate"'));
  } finally {
    useRevisionReader(null);
    useEndpointImproveReader(null);
    useEndpointImproveWriter(null);
  }
});

void test('d1_512 g1b: a failed Improve write is a note and the stage still returns its files', async () => {
  const files = installStudio();
  seedModule(files, null);
  const before = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  for (const file of before.files) {
    const slash = file.path.lastIndexOf('/');
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/${file.path.slice(0, slash)}`, shortName: base.slice(0, dot), extension: base.slice(dot) }, file.content);
  }
  const l4 = files[fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Ticket', extension: '.defs.ts' })];
  l4.content = l4.content.replace(
    '"title": { "type": "string", "required": true }',
    '"title": { "type": "string", "required": true }, "plate": { "type": "string", "required": true }',
  );
  useRevisionReader(async () => 'rev-1');
  useEndpointImproveReader(async () => ({ schemaVersion: 'test', moduleName: MODULE, reports: [], suggestions: [], history: [] }) as never);
  useEndpointImproveWriter(async () => { throw new Error('disk full'); });
  try {
    const result = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
    assert.equal(result.outside, undefined);
    assert.deepEqual(result.notes, [
      requiredColumnNote('Ticket', 'plate'),
      'Improve was not written: disk full',
    ]);
    assert.ok(result.files.some(file => file.path.endsWith('TicketTable.defs.ts')));
  } finally {
    useRevisionReader(null);
    useEndpointImproveReader(null);
    useEndpointImproveWriter(null);
  }
});

void test('d1_514 m0 a: a stale stage 5 rerun on a disk equal to its output keeps every def and records them all', async () => {
  const files = installStudio();
  seedModule(files, ONE_EVENT);
  const built = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const records: Array<{ path: string; sha256: string }> = [];
  for (const file of built.files) {
    const slash = file.path.lastIndexOf('/');
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/${file.path.slice(0, slash)}`, shortName: base.slice(0, dot), extension: base.slice(dot) }, file.content);
    records.push({ path: file.path, sha256: await sha256Hex(file.content) });
  }
  const done = (n: number): StageRecord => ({ n, files: [], finishedAt: 't', complete: true });
  const doc: StagesDocument = {
    module: MODULE,
    stages: [done(1), done(2), done(3), done(4), { n: 5, files: records, finishedAt: 't', complete: false, stale: true }],
  };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, JSON.stringify(doc));

  await executeStage(PROJECT, MODULE, 5, false);

  for (const file of built.files) {
    const slash = file.path.lastIndexOf('/');
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    const stored = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/${file.path.slice(0, slash)}`, shortName: base.slice(0, dot), extension: base.slice(dot) })];
    assert.notEqual(stored.status, 'deleted', `${file.path} was deleted`);
    assert.equal(stored.content, file.content);
  }
  const stored = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })];
  const five = (JSON.parse(stored.content) as StagesDocument).stages.find(item => item.n === 5);
  assert.deepEqual(five?.files.map(file => file.path), built.files.map(file => file.path));
});
