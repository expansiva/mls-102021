/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/seedNotes.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { readImproveNotes } from '/_102035_/l2/solution/improve/notes.js';
import { readStageFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { writeMdmSeed } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { useMdmSources } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.js';

const PROJECT = 102096;
const MODULE = 'shelf';

useMdmSources(async () => ({
  table: readFileSync(fileURLToPath(new URL('../../../../../../mls-102034/l1/mdm/persistence.ts', import.meta.url)), 'utf8'),
  ontology: readFileSync(fileURLToPath(new URL('../../../../../../mls-102034/l1/mdm/defs/ontology.ts', import.meta.url)), 'utf8'),
}));

interface FileInfo { project: number; level: number; folder: string; shortName: string; extension: string }
interface StoredFile extends FileInfo {
  status: string;
  content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

const fileKey = (info: FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function stored(info: FileInfo, content: string): StoredFile {
  const file: StoredFile = { ...info, status: 'changed', content, getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
  return file;
}

const wrap = (value: unknown): string => `export const definition = ${JSON.stringify(value)} as const;\n`;

/** The stor the notebook is written in, with the L4 whose revision stamps each note. */
function installStudio(): Record<string, StoredFile> {
  const files: Record<string, StoredFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    events: { fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: FileInfo) => {
        const file = stored(params, '');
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
  const release: Array<[folder: string, shortName: string, value: Record<string, unknown>]> = [
    [MODULE, 'module', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE }],
    [MODULE, 'workflows', { schemaVersion: 'fixture' }],
    [MODULE, 'integration', { schemaVersion: 'fixture' }],
    [MODULE, 'rules', { schemaVersion: 'fixture' }],
    [MODULE, 'access', { schemaVersion: 'fixture' }],
    [`${MODULE}/ontology`, 'index', { schemaVersion: 'fixture', entities: [] }],
    [`${MODULE}/journeys`, 'index', { schemaVersion: 'fixture', journeys: [] }],
  ];
  for (const [folder, shortName, value] of release) {
    const file = stored({ project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' }, wrap(value));
    files[fileKey(file)] = file;
  }
  return files;
}

/** A module table that points at an MDM entity whose required links the L4 does not give. */
function seedInput(links: readonly string[]): Record<string, string> {
  const table = { data: { entityId: 'Loan', tableName: 'loan', columns: [{ name: 'assetId', type: 'uuid', required: true }], foreignKeys: [{ column: 'assetId', to: 'Asset' }] } };
  const adapter = { data: { family: 'mdm', entityId: 'Asset', roleTag: 'asset', subtype: 'Asset', fieldMap: links.map(link => ({ from: `details.${link}`, to: link, required: true, type: 'uuid' })) } };
  return {
    [`${MODULE}/layer_1_external/persistence/LoanTable.defs.ts`]: wrap(table),
    [`${MODULE}/layer_1_external/persistence/AssetAdapter.defs.ts`]: wrap(adapter),
    [`l4/${MODULE}/ontology/Asset.defs.ts`]: wrap({ record: { fields: { details: { type: 'object', fields: { label: { type: 'string', required: true } } } } } }),
  };
}

const notes = async () => (await readImproveNotes(PROJECT, MODULE, 1))?.notes ?? [];

void test('d1_551 s3: the first records write one note per column in the L1 notebook, and the note of a column that is given leaves', async () => {
  const files = installStudio();
  const l4Improve = { project: PROJECT, level: 4, folder: MODULE, shortName: 'improve', extension: '.defs.ts' };
  const before = wrap({ reports: [] });
  files[fileKey(l4Improve)] = stored(l4Improve, before);

  const report = await writeMdmSeed(memoryIo(seedInput(['ownerId', 'groupId'])), PROJECT, MODULE);
  assert.doesNotMatch(report, /notebook/u);
  const first = await notes();
  assert.deepEqual(first.map(note => [note.where, note.producer, note.origin]).sort(), [
    ['seed:groupId', 'agentMaterializeL1', 'code'],
    ['seed:ownerId', 'agentMaterializeL1', 'code'],
  ]);
  const owner = first.find(note => note.where === 'seed:ownerId');
  assert.deepEqual(
    [owner?.subject, owner?.l4Names, owner?.importance, owner?.l4Says, owner?.decided, owner?.ifWrong, owner?.l4ShouldSay],
    [
      'first records: ownerId', [], 'should',
      'The column is required and has no default, and the first records have no value for it.',
      'The first records without ownerId were not created: mdmDocumentCache.',
      'The module starts without these records.',
      'A value for ownerId in the first records, or that it is not required.',
    ],
  );

  await writeMdmSeed(memoryIo(seedInput(['ownerId'])), PROJECT, MODULE);
  assert.deepEqual((await notes()).map(note => [note.where, note.id]), [['seed:ownerId', owner?.id]]);
  assert.equal(files[fileKey(l4Improve)]?.content, before);
});

void test('d1_551 s3: the notebook at the root of the module is not one of its defs', async () => {
  const files = installStudio();
  for (const [folder, shortName] of [[MODULE, 'improve'], [`${MODULE}/layer_3_domain/entities`, 'Loan']] as const) {
    const info = { project: PROJECT, level: 1, folder, shortName, extension: '.defs.ts' };
    files[fileKey(info)] = stored(info, wrap({}));
  }
  assert.deepEqual((await readStageFiles(PROJECT, MODULE)).map(file => file.path), [`l1/${MODULE}/layer_3_domain/entities/Loan.defs.ts`]);
});
