/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/seeds.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { acceptSeed, promptFor, seedPackageText, seedWork } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';

const PROJECT = 102096;
const here = fileURLToPath(new URL('.', import.meta.url));

function files(): Record<string, string> {
  const stored: Record<string, string> = {};
  for (const file of ticketDeskFiles(PROJECT)) stored[`${file.folder}/${file.shortName}.defs.ts`] = file.content;
  const key = `${STAGE_MODULE}/layer_1_external/persistence/TicketTable.defs.ts`;
  const text = stored[key] ?? '';
  const start = text.indexOf('= {');
  const end = text.lastIndexOf(' as const');
  const def = JSON.parse(text.slice(start + 2, end)) as { data: { columns: Array<{ name: string; type: string; required?: boolean }> } };
  def.data.columns.push({ name: 'title', type: 'text', required: true });
  stored[key] = `export const definition = ${JSON.stringify(def)} as const;\n`;
  stored[`l4/${STAGE_MODULE}/ontology/Ticket.defs.ts`] = 'export const ticket = { fields: { title: { required: true } } } as const;\n';
  stored[`${STAGE_MODULE}/layer_3_domain/rules.defs.ts`] = 'export const definition = { rules: [{ rule: "a ticket has a title" }] } as const;\n';
  return stored;
}

void test('d1_495 s5: the prompt header is code, in English, and names no module', () => {
  const prompt = readFileSync(`${here}prompt.md`, 'utf8');
  assert.match(prompt.split('\n').slice(0, 3).join('\n'), /<!-- modelType: code -->/);
  assert.equal(/ticketDesk|manutencao|frota/iu.test(prompt), false);
  assert.match(promptFor('code'), /<!-- modelType: code -->/);
});

void test('d1_495 s5: the seed of one fixture table compiles and keeps a required field', async () => {
  const io = memoryIo(files());
  const pending = await seedWork(io, STAGE_MODULE);
  assert.deepEqual(pending, [{ tableId: 'TicketTable', pending: true }]);
  const pack = await seedPackageText(io, STAGE_MODULE, 'TicketTable');
  assert.match(pack, /"name":"title","required":true/);
  assert.match(pack, /a ticket has a title/);
  assert.match(pack, /fields/);
  const accepted = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', title: 'Open' }] }));
  assert.deepEqual(accepted.problems, []);
  const source = io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`] ?? '';
  assert.match(source, /"title":"Open"/);
  const diagnostics = compileUsecaseTree({
    project: PROJECT,
    moduleName: STAGE_MODULE,
    usecaseRel: 'layer_1_external/persistence/seeds.ts',
    source,
    siblings: [],
  });
  assert.equal(diagnostics, '', diagnostics);
  const again = await seedWork(io, STAGE_MODULE);
  assert.equal(again.filter(row => row.pending).length, 0);
  const kept = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: 'other', title: 'Again' }] }));
  assert.equal(kept.written, false);
  assert.match(io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`] ?? '', /Open/);
});

void test('d1_495 s5: a row that skips a required field is refused and writes nothing', async () => {
  const io = memoryIo(files());
  const refused = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: '6ba7b810-9dad-11d1-80b4-00c04fd430c8' }] }));
  assert.ok(refused.problems.some(line => /title/.test(line)));
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`], undefined);
});
