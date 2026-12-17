/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/assembly/runAssembly.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { runAssemblyStage6 } from '/_102021_/l2/agentDefsL1/steps/stages/assembly/runAssembly.js';
import { checkAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';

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

function seedStage5(files: Record<string, StoredFile>, extraAdapter: boolean): void {
  for (const name of ['AgentAdapter', 'TicketAdapter']) {
    seed(files, {
      project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/persistence`, shortName: name, extension: '.defs.ts',
    }, wrap('definition', `{ "artifactType": "l1Adapter", "artifactId": ${JSON.stringify(name)} }`));
  }
  if (extraAdapter) {
    seed(files, {
      project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/persistence`, shortName: 'ExtraAdapter', extension: '.defs.ts',
    }, wrap('definition', '{ "artifactType": "l1Adapter", "artifactId": "ExtraAdapter" }'));
  }
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, wrap('deskAccess', `{
    "grants": [
      { "grantId": "openTicket", "actorRef": "clerk" },
      { "grantId": "readAgent", "actorRef": "clerk" }
    ]
  }`));
  seed(files, {
    project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/integration`, shortName: 'outbound', extension: '.defs.ts',
  }, wrap('definition', `{
    "artifactType": "l1Outbound",
    "data": { "events": [{ "id": "ticketOpened", "on": "Ticket.create", "entity": "Ticket" }] }
  }`));
}

void test('d1_493 s2: the assembly lists the stage 5 adapters, copies grant and event ids, and derived is empty', async () => {
  const files = installStudio();
  seedStage5(files, false);
  const first = await runAssemblyStage6({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.deepEqual(first.files.map(file => file.path), ['layer_1_external/assembly.defs.ts']);
  const def = parseDefObject(first.files[0].content, 'assembly') as {
    adapters: string[];
    grants: string[];
    events: string[];
    derived: string[];
    access: string;
    integration: string;
  };
  assert.deepEqual(def.adapters, [
    'desk/layer_1_external/persistence/AgentAdapter.defs.ts',
    'desk/layer_1_external/persistence/TicketAdapter.defs.ts',
  ]);
  assert.deepEqual(def.grants, ['openTicket', 'readAgent']);
  assert.deepEqual(def.events, ['ticketOpened']);
  assert.deepEqual(def.derived, []);
  assert.equal(def.access, 'l4/desk/access.defs.ts');
  assert.equal(def.integration, 'l4/desk/integration.defs.ts');
  assert.equal(JSON.stringify(def).includes('fill'), false);

  seed(files, {
    project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external`, shortName: 'assembly', extension: '.defs.ts',
  }, first.files[0].content);
  const second = await runAssemblyStage6({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.deepEqual(second.files, []);
});

void test('d1_493 s2: the check in both directions refuses one adapter more', async () => {
  const files = installStudio();
  seedStage5(files, true);
  const written = await runAssemblyStage6({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const def = parseDefObject(written.files[0].content, 'assembly');
  const pointed = (def as { adapters: string[] }).adapters;
  const moduleAdapters = [...pointed, 'desk/layer_1_external/persistence/GhostAdapter.defs.ts'];
  const errors = checkAssemblyDef(def, MODULE, {
    adapterDefs: moduleAdapters,
    grantIds: ['openTicket', 'readAgent'],
    eventIds: ['ticketOpened'],
    derivedDefs: [],
  });
  assert.match(errors.join('\n'), /GhostAdapter\.defs\.ts is in the module and the assembly does not point it/u);
  const pointedExtra = checkAssemblyDef(
    { ...(def as object), adapters: [...pointed, 'desk/layer_1_external/persistence/GhostAdapter.defs.ts'] },
    MODULE,
    { adapterDefs: pointed, grantIds: ['openTicket', 'readAgent'], eventIds: ['ticketOpened'], derivedDefs: [] },
  );
  assert.match(pointedExtra.join('\n'), /GhostAdapter\.defs\.ts is pointed by the assembly and the module has none/u);
});
