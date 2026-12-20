/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/shared/versionDefault.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { tableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { emitTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { buildStagePorts } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { runPersistenceStage5 } from '/_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.js';

const PROJECT = 102099;
const MODULE = 'desk';

function entity(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    entityId: 'Ticket',
    storage: { table: 'desk_ticket' },
    record: { fields: { id: { type: 'uuid', required: true }, ...fields } },
  };
}

function column(table: { data: { columns: Array<{ name: string; default?: unknown }> } }, name: string) {
  const found = table.data.columns.find(item => item.name === name);
  assert.ok(found, name);
  return found;
}

void test('d1_512 g1: version declared by the L4 without a default gets default 1, and the emitter writes defaultSql', () => {
  const table = tableDef(MODULE, 'Ticket', 'src', entity({
    version: { type: 'integer', required: true },
    title: { type: 'string', required: true },
  }), PROJECT);
  assert.equal(column(table, 'version').default, 1);
  assert.equal(column(table, 'title').default, undefined);
  const source = emitTable(table, PROJECT).source;
  assert.match(source, /"name": "version"[\s\S]*?"defaultSql": "1"/);
  assert.equal(source.includes('"name": "title"'), true);
  assert.equal(/"name": "title"[\s\S]*?"defaultSql"/.test(source), false);
});

void test('d1_512 g1: a version default already set by the L4 is kept', () => {
  const table = tableDef(MODULE, 'Ticket', 'src', entity({
    version: { type: 'integer', required: true, default: 7 },
  }), PROJECT);
  assert.equal(column(table, 'version').default, 7);
});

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

/** Path (b): the lean model names `version` and the L4 record has no such leaf. */
void test('d1_512 g1: version added from the lean model gets default 1', async () => {
  const files: Record<string, StoredFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    events: { fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: StoredFile) => {
        const file: StoredFile = {
          ...params,
          status: 'new',
          content: '',
          getValueInfo: async () => ({ content: file.content }),
          getContent: async () => file.content,
        };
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
  const wrap = (name: string, object: string) => `export const ${name} = ${object} as const;\nexport default ${name};\n`;
  const l4 = wrap('deskTicket', `{
    "entityId": "Ticket",
    "kind": "entity",
    "storage": { "table": "desk_ticket" },
    "record": { "fields": { "id": { "type": "uuid", "required": true }, "title": { "type": "string", "required": true } } },
    "capabilities": { "create": "Creates a ticket." }
  }`);
  const domain = wrap('definition', `{
    "schemaVersion": "2026-12-17-l1-domain-v2",
    "artifactType": "l1DomainEntity",
    "artifactId": "Ticket",
    "moduleName": ${JSON.stringify(MODULE)},
    "status": "pending",
    "dependencies": [],
    "data": { "storage": "table", "fields": [
      { "path": "id", "writtenBy": "system" },
      { "path": "version", "writtenBy": "system" },
      { "path": "title", "writtenBy": "module" }
    ] }
  }`);
  const sources = [
    { path: `l4/${MODULE}/ontology/Ticket.defs.ts`, text: l4, level: 4 },
    { path: `l1/${MODULE}/layer_3_domain/entities/Ticket.defs.ts`, text: domain, level: 1 },
  ];
  for (const file of sources) {
    const rel = file.path.replace(/^l[14]\/[^/]+\//, '');
    const slash = rel.lastIndexOf('/');
    const folder = `${MODULE}/${rel.slice(0, slash)}`;
    const base = rel.slice(slash + 1);
    const dot = base.indexOf('.');
    const stored: StoredFile = {
      project: PROJECT,
      level: file.level,
      folder,
      shortName: base.slice(0, dot),
      extension: base.slice(dot),
      status: 'changed',
      content: file.text,
      getValueInfo: async () => ({ content: stored.content }),
      getContent: async () => stored.content,
    };
    files[fileKey(stored)] = stored;
  }
  const ports = buildStagePorts(PROJECT, MODULE, [sources[0]], [sources[1]]);
  for (const file of ports.files) {
    const slash = file.path.lastIndexOf('/');
    const base = file.path.slice(slash + 1);
    const dot = base.indexOf('.');
    const stored: StoredFile = {
      project: PROJECT,
      level: 1,
      folder: `${MODULE}/${file.path.slice(0, slash)}`,
      shortName: base.slice(0, dot),
      extension: base.slice(dot),
      status: 'changed',
      content: file.content,
      getValueInfo: async () => ({ content: stored.content }),
      getContent: async () => stored.content,
    };
    files[fileKey(stored)] = stored;
  }
  const written = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const tableFile = written.files.find(file => file.path.endsWith('TicketTable.defs.ts'));
  assert.ok(tableFile);
  const table = parseDefObject(tableFile.content, 'written') as { data: { columns: Array<{ name: string; default?: unknown }> } };
  assert.equal(column(table, 'version').default, 1);
  assert.equal(column(table, 'title').default, undefined);
});
