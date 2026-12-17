/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { buildStagePorts } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { assertPersistenceGate, runPersistenceStage5 } from '/_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.js';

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
  assert.deepEqual(second.files, []);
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
