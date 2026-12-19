/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/seeds.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { planModules } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { buildM12PlannedSteps } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { acceptSeed, gateCall, openRun, promptAlias, promptFor, seedPackageText, seedWork, writeMdmSeed } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('seeds11', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));
import { useMdmSources } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.js';

const PROJECT = 102096;
const here = fileURLToPath(new URL('.', import.meta.url));
// The Studio reads the MDM table and ontology from the stor; the test reads the same two files from the disk.
useMdmSources(async () => ({
  table: readFileSync(`${here}../../../../../../mls-102034/l1/mdm/persistence.ts`, 'utf8'),
  ontology: readFileSync(`${here}../../../../../../mls-102034/l1/mdm/defs/ontology.ts`, 'utf8'),
}));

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
  stored[`l4/${STAGE_MODULE}/rules.defs.ts`] = 'export const definition = { rules: [{ rule: "a ticket has a title" }] } as const;\n';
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
  assert.deepEqual(pending, [{ tableId: 'TicketTable', pending: true, reason: 'pending' }]);
  const pack = await seedPackageText(io, STAGE_MODULE, 'TicketTable');
  assert.match(pack, /"name":"title","type":"text","required":true/);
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

void test('d1_510 s2x: acceptSeed keeps an owned table initial and rewrites an outside table to test', async () => {
  const io = memoryIo(files());
  const ref = `${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`;
  io.files[ref] = 'export const seedRows0 = {"seedFor":"mdmEntityIndex","purpose":"initial","rows":[{"mdmId":"old"}]} satisfies TableSeedRows;\n';
  const accepted = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', title: 'Open' }] }));
  assert.deepEqual(accepted.problems, []);
  const source = io.files[ref] ?? '';
  assert.match(source, /"seedFor":"ticket","purpose":"initial"/);
  assert.match(source, /"seedFor":"mdmEntityIndex","purpose":"test"/);
});

void test('d1_495 s5: a row that skips a required field is refused and writes nothing', async () => {
  const io = memoryIo(files());
  const refused = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: '6ba7b810-9dad-11d1-80b4-00c04fd430c8' }] }));
  assert.ok(refused.problems.some(line => /title/.test(line)));
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`], undefined);
});

const TICKET_ID = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

function twoTables(): Record<string, string> {
  const stored = files();
  const key = `${STAGE_MODULE}/layer_1_external/persistence/TicketTable.defs.ts`;
  const text = stored[key] ?? '';
  const start = text.indexOf('= {');
  const end = text.lastIndexOf(' as const');
  const def = JSON.parse(text.slice(start + 2, end)) as { data: { columns: Array<{ name: string; type: string; required?: boolean }>; entityId?: string } };
  def.data.columns.push({ name: 'status', type: 'enum', required: true });
  stored[key] = `export const definition = ${JSON.stringify(def)} as const;\n`;
  stored[`l4/${STAGE_MODULE}/ontology/Ticket.defs.ts`] = 'export const definition = { "fields": { "status": { "enum": ["open", "closed"] }, "title": { "required": true } } } as const;\n';
  const note = {
    artifactType: 'l1Table',
    data: {
      entityId: 'Note',
      tableName: 'note',
      source: `l4/${STAGE_MODULE}/ontology/Note.defs.ts`,
      columns: [
        { name: 'id', type: 'uuid', required: true },
        { name: 'ticketId', type: 'uuid', required: true },
        { name: 'body', type: 'text', required: true },
      ],
      foreignKeys: [{ column: 'ticketId', to: 'Ticket' }],
    },
  };
  stored[`${STAGE_MODULE}/layer_1_external/persistence/NoteTable.defs.ts`] = `export const definition = ${JSON.stringify(note)} as const;\n`;
  stored[`l4/${STAGE_MODULE}/ontology/Note.defs.ts`] = 'export const definition = { fields: { body: { required: true } } } as const;\n';
  stored[`${STAGE_MODULE}/layer_3_domain/entities/Ticket.ts`] = 'export type Ticket = { id: string };\n';
  return stored;
}

void test('d1_495 s5b: a note is asked only after the ticket, and the gate refuses enum, type, foreign key and a third failure', async () => {
  const io = memoryIo(twoTables());
  const first = await seedWork(io, STAGE_MODULE);
  assert.deepEqual(first.filter(row => row.pending).map(row => row.tableId), ['TicketTable']);
  const pack = await seedPackageText(io, STAGE_MODULE, 'TicketTable');
  assert.match(pack, /l4|status/);
  assert.match(pack, /a ticket has a title/);
  assert.match(pack, /export type Ticket/);

  const badEnum = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: TICKET_ID, title: 'Open', status: 'later' }] }));
  assert.ok(badEnum.problems.some(line => /enum/.test(line)));
  const badType = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: TICKET_ID, title: 'Open', status: 1 }] }));
  assert.ok(badType.problems.some(line => /type/.test(line)));
  assert.match(promptFor(await promptAlias(io, STAGE_MODULE, 'TicketTable')), /<!-- modelType: reasoning -->/);
  const dropped = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: TICKET_ID, title: 'Open', status: 'nope' }] }));
  assert.ok(dropped.problems.some(line => line.startsWith('notGenerated: TicketTable:')));
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`], undefined);

  const again = memoryIo(twoTables());
  const accepted = await acceptSeed(again, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: TICKET_ID, title: 'Open', status: 'open' }] }));
  assert.deepEqual(accepted.problems, []);
  const next = await seedWork(again, STAGE_MODULE);
  assert.deepEqual(next.filter(row => row.pending).map(row => row.tableId), ['NoteTable']);
  const missingFk = await acceptSeed(again, PROJECT, STAGE_MODULE, 'NoteTable', JSON.stringify({ rows: [{ id: '6ba7b811-9dad-11d1-80b4-00c04fd430c8', ticketId: 'missing', body: 'hi' }] }));
  assert.ok(missingFk.problems.some(line => /accepted id/.test(line)));
  const noted = await acceptSeed(again, PROJECT, STAGE_MODULE, 'NoteTable', JSON.stringify({ rows: [{ id: '6ba7b811-9dad-11d1-80b4-00c04fd430c8', ticketId: TICKET_ID, body: 'hi' }] }));
  assert.equal(noted.written, true);
  const second = await seedWork(again, STAGE_MODULE);
  assert.equal(second.filter(row => row.pending).length, 0);
});

void test('d1_495 s6: two paid seed answers of 0.6 under a ceiling of 1 stop the next call', async () => {
  const io = memoryIo(twoTables());
  await openRun(io, STAGE_MODULE, 'task-cost', 10, 1);
  const paid = ['provider: openai model:m cost:$0.6 llmTime: 00:00:01'];
  const ticket = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: TICKET_ID, title: 'Open', status: 'open' }] }), paid);
  assert.equal(ticket.written, true);
  const note = await acceptSeed(io, PROJECT, STAGE_MODULE, 'NoteTable', JSON.stringify({ rows: [{ id: '6ba7b811-9dad-11d1-80b4-00c04fd430c8', ticketId: TICKET_ID, body: 'hi' }] }), paid);
  assert.equal(note.written, true);
  const run = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/seeds/_run.json`] ?? '{}') as { cost: number; active: boolean; stoppedBy: string; calls: number };
  assert.equal(run.cost, 1.2);
  assert.equal(run.stoppedBy, 'cost');
  const calls = run.calls;
  assert.equal(await gateCall(io, STAGE_MODULE, 'task-cost'), 'cost');
  const after = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/seeds/_run.json`] ?? '{}') as { calls: number };
  assert.equal(after.calls, calls);
});

void test('d1_495 s5b: the fixture plan puts seeds11 after endpoints07 and routes do not wait for it', async () => {
  interface FakeFile extends M12FileInfo { status: string; content: string; updatedAt: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
  const files: Record<string, FakeFile> = {};
  const keyOf = (info: M12FileInfo) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files, getKeyToFile: keyOf, server: { loadProjectInfoIfNeeded: async () => undefined } } };
  for (const file of ticketDeskFiles(PROJECT)) {
    const info = { project: PROJECT, level: 1, folder: file.folder, shortName: file.shortName, extension: '.defs.ts' };
    const stored: FakeFile = { ...info, status: 'changed', content: file.content, updatedAt: 'seed', getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
    files[keyOf(info)] = stored;
  }
  const plan = await planModules(PROJECT, { scope: STAGE_MODULE } as never);
  assert.equal(plan.refusal, '');
  assert.ok(plan.modules[0]?.layers.includes('hexSeeds'));
  const steps = buildM12PlannedSteps(PROJECT, { scope: STAGE_MODULE } as never, plan.modules);
  const depends = (id: string) => steps.find(item => item.planning?.planId === id)?.planning?.dependsOn ?? [];
  assert.deepEqual(depends(`seeds11-${STAGE_MODULE}`), [`endpoints07-${STAGE_MODULE}`]);
  assert.equal(depends(`routes10-${STAGE_MODULE}`).includes(`seeds11-${STAGE_MODULE}`), false);
});

function withAsset(person: boolean): Record<string, string> {
  const stored = files();
  const key = `${STAGE_MODULE}/layer_1_external/persistence/TicketTable.defs.ts`;
  const text = stored[key] ?? '';
  const start = text.indexOf('= {');
  const end = text.lastIndexOf(' as const');
  const def = JSON.parse(text.slice(start + 2, end)) as { data: { columns: Array<{ name: string; type: string; required?: boolean }>; foreignKeys?: Array<{ column: string; to: string }> } };
  const target = person ? 'Person' : 'Asset';
  const column = person ? 'personId' : 'assetId';
  def.data.columns.push({ name: column, type: 'uuid', required: true });
  def.data.foreignKeys = [{ column, to: target }];
  stored[key] = `export const definition = ${JSON.stringify(def)} as const;\n`;
  const adapter = { data: { family: 'mdm', entityId: target, roleTag: person ? 'person' : 'asset', subtype: target } };
  stored[`${STAGE_MODULE}/layer_1_external/persistence/${target}Adapter.defs.ts`] = `export const definition = ${JSON.stringify(adapter)} as const;\n`;
  stored[`l4/${STAGE_MODULE}/ontology/${target}.defs.ts`] = `export const definition = ${JSON.stringify({ record: { fields: { details: { type: 'object', fields: { label: { type: 'string', required: true }, kind: { type: 'enum', required: true, values: ['box', 'bag'] }, aside: { type: 'string' } } } } } })} as const;\n`;
  return stored;
}

void test('d1_495 s5c: the ticket package lists the three MDM ids and the gate accepts one of them', async () => {
  const io = memoryIo(withAsset(false));
  await writeMdmSeed(io, PROJECT, STAGE_MODULE);
  const pack = await seedPackageText(io, STAGE_MODULE, 'TicketTable');
  const ids = [...pack.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gu)].map(match => match[0]);
  assert.equal(new Set(ids).size, 3);
  const refused = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: TICKET_ID, title: 'Open', assetId: 'missing' }] }));
  assert.ok(refused.problems.some(line => /accepted id/.test(line)));
  const accepted = await acceptSeed(io, PROJECT, STAGE_MODULE, 'TicketTable', JSON.stringify({ rows: [{ id: TICKET_ID, title: 'Open', assetId: ids[0] }] }));
  assert.deepEqual(accepted.problems, []);
});

void test('d1_495 s5b: a table with a required column that points at an entity with no table is named, not skipped in silence', async () => {
  const stored = twoTables();
  const key = `${STAGE_MODULE}/layer_1_external/persistence/NoteTable.defs.ts`;
  const def = JSON.parse((stored[key] ?? '').slice((stored[key] ?? '').indexOf('{'), (stored[key] ?? '').lastIndexOf('}') + 1)) as { data: { foreignKeys: Array<{ column: string; to: string }> } };
  def.data.foreignKeys = [{ column: 'ticketId', to: 'Agent' }];
  stored[key] = `export const definition = ${JSON.stringify(def)} as const;\n`;
  const rows = await seedWork(memoryIo(stored), STAGE_MODULE);
  const note = rows.find(row => row.tableId === 'NoteTable');
  assert.equal(note?.pending, false);
  assert.match(note?.reason ?? '', /^notGenerated: NoteTable: the required column ticketId points at Agent, which is not a table of the module/u);
});
