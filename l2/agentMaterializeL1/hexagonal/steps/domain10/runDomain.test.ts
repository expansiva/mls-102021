/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/domain10/runDomain.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { runDomainLayer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/domain10/runDomain.js';

const PROJECT = 102096;
interface FakeFile extends M12FileInfo { status: string; content: string; updatedAt: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

const ONTOLOGY = `export const ticketDeskEntityTicket = {
  "entityId": "Ticket",
  "record": { "fields": { "title": { "type": "string", "required": true }, "note": { "type": "string" } } }
} as const;
`;

void test('d1_494 s2: the domain step reads the module ontology even when the platform ontology is the first dependency', async () => {
  const files: Record<string, FakeFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      server: { loadProjectInfoIfNeeded: async () => undefined },
      addOrUpdateFile: async (info: M12FileInfo) => {
        const file: FakeFile = { ...info, status: 'new', content: '', updatedAt: 'now', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
        files[keyOf(info)] = file;
        return file;
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content || ''; file.status = 'changed'; return true; } },
    },
  };
  const put = (level: number, folder: string, shortName: string, content: string): void => {
    const info = { project: PROJECT, level, folder, shortName, extension: '.defs.ts' };
    const file: FakeFile = { ...info, status: 'changed', content, updatedAt: 'seed', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
    files[keyOf(info)] = file;
  };
  for (const file of ticketDeskFiles(PROJECT)) put(1, file.folder, file.shortName, file.content);
  put(4, `${STAGE_MODULE}/ontology`, 'Ticket', ONTOLOGY);
  const run = parseM12StepInvocation(JSON.stringify({ project: PROJECT, module: STAGE_MODULE, refresh: true }), PROJECT);
  assert.notEqual(run.kind, 'refusal');
  if (run.kind === 'refusal') return;
  const lines = await runDomainLayer(run);
  assert.equal(lines.some(line => line.includes('failed')), false, lines.join('\n'));
  const emitted = files[keyOf({ project: PROJECT, level: 1, folder: `${STAGE_MODULE}/layer_3_domain/entities`, shortName: 'Ticket', extension: '.ts' })];
  assert.ok(emitted, lines.join('\n'));
  assert.match(emitted.content, /note\?: string;/u);
});
