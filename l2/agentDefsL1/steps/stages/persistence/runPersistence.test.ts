/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { buildStagePorts } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { executeStage, sha256Hex, type StageRecord, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { assertPersistenceGate, newRequiredColumnGaps, requiredColumnNote, requiredColumnSubject, runPersistenceStage5, type RequiredColumn } from '/_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.js';
import { replaceImproveNotes, type ImproveNote } from '/_102035_/l2/solution/improve/notes.js';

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
  "schemaVersion": "fixture",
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
  "schemaVersion": "fixture",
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

const VISIT_L4 = wrap('deskVisit', `{
  "schemaVersion": "fixture",
  "entityId": "Visit",
  "kind": "entity",
  "storage": { "table": "desk_visit" },
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system" },
      "label": { "type": "string", "required": true }
    }
  },
  "capabilities": { "create": "Creates a visit." }
}`);

const VISIT_ENTITY = entityDef('Visit', 'table', `[
  { "path": "id", "writtenBy": "system" },
  { "path": "label", "writtenBy": "module" }
]`);

function seedModule(files: Record<string, StoredFile>, integration: string | null, withVisit = false): void {
  const l4 = [
    source(`l4/${MODULE}/ontology/Agent.defs.ts`, AGENT_L4),
    source(`l4/${MODULE}/ontology/Ticket.defs.ts`, TICKET_L4),
  ];
  const entities = [
    source(`l1/${MODULE}/layer_3_domain/entities/Agent.defs.ts`, AGENT_ENTITY),
    source(`l1/${MODULE}/layer_3_domain/entities/Ticket.defs.ts`, TICKET_ENTITY),
  ];
  if (withVisit) {
    l4.push(source(`l4/${MODULE}/ontology/Visit.defs.ts`, VISIT_L4));
    entities.push(source(`l1/${MODULE}/layer_3_domain/entities/Visit.defs.ts`, VISIT_ENTITY));
  }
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
  assert.equal(requiredColumnSubject('Ticket', 'plate'), 'newRequiredColumnTicketPlate');
  assert.match(requiredColumnSubject('Ticket', 'plate'), /^[a-z][A-Za-z0-9]*$/u);
});

const NOTEBOOK = { project: PROJECT, level: 1, folder: `${MODULE}/pipeline`, shortName: 'improveNotes', extension: '.json' };

/** The rest of the L4: the notebook stamps each note with the release id, which reads every indexed artifact. */
function seedRelease(files: Record<string, StoredFile>, entities: readonly string[] = ['Agent', 'Ticket']): void {
  const release: Array<[folder: string, shortName: string, value: Record<string, unknown>]> = [
    [MODULE, 'module', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE }],
    [MODULE, 'workflows', { schemaVersion: 'fixture' }],
    [MODULE, 'integration', { schemaVersion: 'fixture' }],
    [MODULE, 'rules', { schemaVersion: 'fixture' }],
    [MODULE, 'access', { schemaVersion: 'fixture' }],
    [`${MODULE}/ontology`, 'index', { schemaVersion: 'fixture', entities }],
    [`${MODULE}/journeys`, 'index', { schemaVersion: 'fixture', journeys: [] }],
  ];
  for (const [folder, shortName, value] of release) {
    seed(files, { project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' }, wrap('definition', JSON.stringify(value)));
  }
}

function seedStage(files: Record<string, StoredFile>, written: ReadonlyArray<{ path: string; content: string }>): void {
  for (const file of written) {
    const slash = file.path.lastIndexOf('/');
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/${file.path.slice(0, slash)}`, shortName: base.slice(0, dot), extension: base.slice(dot) }, file.content);
  }
}

/** A module with stage 5 on disk and then, in the L4, a new required column `plate` without a default. */
async function seedNewColumn(): Promise<{ files: Record<string, StoredFile>; ticket: StoredFile }> {
  const files = installStudio();
  seedModule(files, null);
  const before = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(before.notes, undefined);
  seedStage(files, before.files);
  const ticket = files[fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Ticket', extension: '.defs.ts' })];
  ticket.content = ticket.content.replace(
    '"title": { "type": "string", "required": true }',
    '"title": { "type": "string", "required": true }, "plate": { "type": "string", "required": true }',
  );
  return { files, ticket };
}

function notebook(files: Record<string, StoredFile>): ImproveNote[] {
  const file = files[fileKey(NOTEBOOK)];
  return file ? (JSON.parse(file.content) as { notes: ImproveNote[] }).notes : [];
}

void test('d1_528 s3: stage 5 writes the new required column in the notebook, and a rerun with no new column keeps the note', async () => {
  const { files, ticket } = await seedNewColumn();
  seedRelease(files);
  const withGap = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const text = requiredColumnNote('Ticket', 'plate');
  assert.deepEqual(withGap.notes, [text]);
  assert.equal(withGap.outside, undefined);
  assert.equal(Object.values(files).some(file => file.shortName === 'improve'), false, 'no Improve file');
  const written = notebook(files);
  assert.equal(written.length, 1);
  const { id, at, l4Revision, ...note } = written[0];
  assert.ok(id && at && l4Revision);
  assert.deepEqual(note, {
    producer: 'agentDefsL1',
    where: 'table:Ticket.plate',
    origin: 'code',
    subject: 'newRequiredColumnTicketPlate',
    l4Names: ['Ticket'],
    l4Says: 'The field is required and has no default.',
    decided: text,
    ifWrong: 'The publish stops when the table already has rows.',
    l4ShouldSay: 'A default for Ticket.plate, or that it is not required.',
    importance: 'should',
  });

  seedStage(files, withGap.files);
  const again = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(again.notes, undefined);
  assert.deepEqual(notebook(files), written);

  ticket.content = ticket.content.replace('"plate": {', '"color": { "type": "string", "required": true }, "plate": {');
  await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.deepEqual(notebook(files).map(row => row.where), ['table:Ticket.plate', 'table:Ticket.color']);

  const clean = installStudio();
  seedModule(clean, null);
  clean[fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Ticket', extension: '.defs.ts' })].content = ticket.content.replace('"color": { "type": "string", "required": true }, ', '');
  const withoutPrevious = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(withoutPrevious.notes, undefined);
  assert.equal(clean[fileKey(NOTEBOOK)], undefined);
  const tableOf = (rows: typeof withGap.files) => rows.find(file => file.path.endsWith('TicketTable.defs.ts'))?.content;
  assert.equal(tableOf(withGap.files), tableOf(withoutPrevious.files));
  assert.ok(tableOf(withGap.files)?.includes('"name": "plate"'));
});

void test('d1_528 s3: a notebook that cannot be written fails stage 5 with the message', async () => {
  const { files } = await seedNewColumn();
  await assert.rejects(
    () => runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] }),
    /the notebook was not updated for the required columns of desk: Incomplete or mismatched L4 module/u,
  );
  seedRelease(files);
  seed(files, NOTEBOOK, 'not json');
  await assert.rejects(
    () => runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] }),
    /the notebook was not updated for the required columns of desk: .*notes file is unreadable/u,
  );
});

void test('d1_528 s3 r1: stage 5 removes the note of a column that no longer stops the publish', async () => {
  const files = installStudio();
  seedModule(files, null, true);
  seedRelease(files, ['Agent', 'Ticket', 'Visit']);
  const run = async () => {
    const result = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
    seedStage(files, result.files);
  };
  const ontology = (shortName: string) => files[fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName, extension: '.defs.ts' })];
  const change = (shortName: string, from: string, to: string) => {
    const file = ontology(shortName);
    assert.ok(file.content.includes(from), from);
    file.content = file.content.replace(from, to);
  };
  const wheres = () => notebook(files).map(row => `${row.producer} ${row.where}`);
  await run();

  change('Ticket', '"title":', '"plate": { "type": "string", "required": true }, "title":');
  change('Visit', '"label":', '"place": { "type": "string", "required": true }, "label":');
  await run();
  assert.deepEqual(wheres(), ['agentDefsL1 table:Ticket.plate', 'agentDefsL1 table:Visit.place']);
  const visit = notebook(files)[1];

  const stored = files[fileKey(NOTEBOOK)];
  stored.status = 'untouched';
  await run();
  assert.equal(stored.status, 'untouched', 'nothing to remove, so the notebook is not written');

  change('Ticket', '"plate": { "type": "string", "required": true }', '"plate": { "type": "string", "required": true, "default": "none" }');
  await run();
  assert.deepEqual(notebook(files), [visit]);

  change('Visit', '"place": { "type": "string", "required": true }', '"place": { "type": "string", "required": false }');
  await run();
  assert.deepEqual(notebook(files), []);

  const draft = { subject: 'kept', l4Names: [], l4Says: '', decided: 'kept', ifWrong: '', l4ShouldSay: '', importance: 'should' as const };
  const gone = [{ where: 'table:Ticket.removed', notes: [draft] }, { where: 'table:Removed.code', notes: [draft] }];
  await replaceImproveNotes(PROJECT, MODULE, 1, { producer: 'agentDefsL1', units: [...gone, { where: 'listTickets', notes: [draft] }] });
  await replaceImproveNotes(PROJECT, MODULE, 1, { producer: 'otherAgent', units: gone });
  await run();
  assert.deepEqual(wheres(), ['agentDefsL1 listTickets', 'otherAgent table:Ticket.removed', 'otherAgent table:Removed.code']);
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
