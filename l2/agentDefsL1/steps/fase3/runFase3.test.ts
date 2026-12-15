/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/runFase3.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { readInventoryFromStor } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { useImproveWriter, useRevisionReader } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { L1_DEFS_SCHEMA_VERSION } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { mdmPlatformCatalog } from '/_102034_/l4/ontology/platform.defs.js';
import { renderL4Inventory } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { checkNeeds, DERIVED_NOT_A_READING, explainedDerived, flattenLeaves, unavailableNote, packageShowsNoCatalog, parseWriteNeeds, renderNeedsPackage, stampGapCause, stampInterpretationCause } from '/_102021_/l2/agentDefsL1/steps/fase3/needs.js';
import { renderUsecasePackage } from '/_102021_/l2/agentDefsL1/steps/fase3/usecases.js';
import { contractSliceLegacy, keptUsecases, readDerivedDefTexts, readState, reportText, writeAssemblyDef } from '/_102021_/l2/agentDefsL1/steps/fase3/runFase3.js';
import { needContent } from '/_102021_/l2/agentDefsL1/steps/fase3/settle.js';
import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { derivedSlice } from '/_102021_/l2/agentDefsL1/steps/derived/derivedSlice.js';
import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';

const PROJECT = 102099;
// The Improve store and the revision of the L4 belong to the platform: the tests give them (what is written is read back in the tests of the report).
const improveWrites: Array<{ moduleName: string; cause?: string; baseRevision: string; priority?: string; proposedChange?: string }[]> = [];
useRevisionReader(async () => 'rev-test');
useImproveWriter(async (_project, _module, contributions) => { improveWrites.push([...contributions]); });

const MODULE = 'alpha';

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
  const file: StoredFile = { ...params, status: 'new', content: '', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
  return file;
}

function installStudio(): { files: Record<string, StoredFile> } {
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
      localStor: { setContent: async (file: StoredFile, value: { content?: string | null }) => { file.content = value.content || ''; return true; } },
    },
  };
  for (const name of ['prompt', 'promptDecide', 'promptUsecase', 'hexagonal']) {
    const stored = blankFile({ project: 102021, level: 2, folder: 'agentDefsL1/steps/fase3', shortName: name, extension: '.md' });
    stored.content = readFileSync(fileURLToPath(new URL(`./${name}.md`, import.meta.url)), 'utf8');
    stored.status = 'changed';
    files[fileKey(stored)] = stored;
  }
  return { files };
}

function seed(files: Record<string, StoredFile>, info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

const CONTRACT = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/rows.defs.ts" enhancement="_blank"/>

export interface WidgetRow {
  id: string;
}

export interface RowsContracts {
  /**
   * Purpose: Load widgets.
   * Input: None.
   * Processing: List them.
   * Output: The widgets.
   */
  '${MODULE}.rows.load': {
    kind: 'qry';
    input: {};
    output: { widgets: WidgetRow[] };
    rules: ['keep'];
    access: { actors: ['clerk']; grants: ['manage']; scope: 'organization' };
  };
  /**
   * Purpose: Save a widget.
   * Input: The code.
   * Processing: Refuses an empty code.
   * Output: The widget.
   */
  '${MODULE}.rows.save': {
    kind: 'cmd';
    writes: 'Widget.create';
    input: { code: string };
    output: { widget: WidgetRow };
    rules: ['keep'];
    access: { actors: ['clerk']; grants: ['manage']; scope: 'organization' };
  };
}
`;

const ENTITY = `export const definition = {
  "entityId": "Widget",
  "title": "Widget",
  "description": "A widget",
  "kind": "record",
  "class": "Widget",
  "roleTag": "${MODULE}.Widget",
  "rules": ["keep"],
  "record": { "fields": { "id": { "type": "string", "required": true }, "code": { "type": "string", "required": true }, "total": { "type": "number", "derived": true, "description": "derived" } } },
  "capabilities": {}
} as const;
`;

const OTHER = `export const definition = {
  "entityId": "Note",
  "title": "Note",
  "description": "Another entity of the same module",
  "kind": "record",
  "class": "Note",
  "roleTag": "${MODULE}.Note",
  "rules": [],
  "record": { "fields": { "text": { "type": "string", "required": true } } },
  "capabilities": {}
} as const;
`;

// The real shape of a port def: an `l1Port` artifact with the functions under `data` and the params as an array (measured on the Frota; a bare `{ functions }` hid an empty package in the real run).
const PORT = `export const definition = { "artifactType": "l1Port", "data": { "functions": [ { "function": "loadById", "capability": "read.byId", "description": "load one", "params": [ { "name": "id", "type": "string" } ], "returns": "Widget | null" } ] } } as const;
`;

function seedModule(files: Record<string, StoredFile>, contract = CONTRACT): void {
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'rows', extension: '.defs.ts' }, contract);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Widget', extension: '.defs.ts' }, ENTITY);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Note', extension: '.defs.ts' }, OTHER);
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, 'export const definition = { "rules": { "keep": "Keep the code", "unused": "A rule nobody cites" } } as const;\n');
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'WidgetPort', extension: '.defs.ts' }, PORT);
  // d1_477 s1d: the derived field of the entity (`total`) the record does not carry is explained by a derived def: without it the phase does not start. s1e: the def records what it rests on, so it is kept only while the L4 under it is the same.
  const fields = [{ field: 'total', answer: 'computed' as const, rules: [], from: ['code'], how: 'The total of the widget.', list: 'One read for each widget.', ports: ['WidgetPort.loadById'] }];
  const l4 = inventoryFromFiles(Object.values(files).filter(file => file.extension === '.defs.ts' && ((file.level === 4 && (file.folder === MODULE || file.folder === `${MODULE}/ontology`)) || (file.level === 2 && file.folder === `${MODULE}/web/contracts`))).map(file => ({ path: `l${file.level}/${file.folder}/${file.shortName}${file.extension}`, text: file.content })));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/derived`, shortName: 'WidgetDerived', extension: '.defs.ts' }, renderDerivedDef(buildDerivedDef('Widget', fields, { slice: derivedSlice(l4, 'Widget', fields) })));
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: '', visibility: 'public' };
}

function context(command: string) {
  return {
    message: { orderAt: 'm1', threadId: 't1', content: command },
    task: { PK: 'task-1' },
  } as mls.msg.ExecutionContext;
}

function parent(): mls.msg.AIAgentStep {
  return { stepId: 1, type: 'agent', stepTitle: 'root', status: 'in_progress', nextSteps: [], agentName: 'agentDefsL1', prompt: '', rags: [] } as mls.msg.AIAgentStep;
}

function answer(needs: unknown[], gaps: unknown[] = []): mls.msg.AIInteraction {
  return {
    input: [],
    cost: 0.25,
    trace: ['provider: xai model: grok-reason alias: reasoning_high cost:$0.25 llmTime: 0:0:1'],
    payload: [{ type: 'flexible', result: { toolName: 'writeNeeds', arguments: { needs, gaps } } }],
  } as mls.msg.AIInteraction;
}

const goodLoad = [{ needId: 'list', purpose: 'List widgets', params: [], wants: ['widgets[].id'], writes: false, rules: ['keep'], interpretations: [], paging: null }];
const goodSave = [{ needId: 'save', purpose: 'Save the code', params: [{ name: 'code', type: 'string', from: 'input.code' }], wants: ['widget.id'], writes: true, rules: ['keep'], interpretations: [], paging: null }];

void test('fase3 package has the whole L4 and no catalog', () => {
  const files: DefsFile[] = [
    { path: `l2/${MODULE}/web/contracts/rows.defs.ts`, text: CONTRACT },
    { path: `l4/${MODULE}/ontology/Widget.defs.ts`, text: ENTITY },
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: OTHER },
    { path: `l4/${MODULE}/rules.defs.ts`, text: 'export const definition = { "rules": [] } as const;\n' },
  ];
  const inventory = inventoryFromFiles(files);
  const text = renderNeedsPackage(inventory, `${MODULE}.rows.load`, `${ENTITY}\n${OTHER}`, [{ port: 'WidgetPort', name: 'loadById', input: 'id', output: 'Widget', description: 'load one' }], '## Use cases in the hexagonal architecture\n- A use case is an application service.');
  assert.equal(packageShowsNoCatalog(text), true);
  assert.match(text, /entityId": "Note"/);
  assert.match(text, /roleTag/);
  assert.match(text, /loadById/);
  assert.match(text, /Hexagonal/);
  assert.match(text, /# Session paths/);
  assert.match(text, /session\.person\.mdmId/);
  assert.equal(text.includes(DERIVED_NOT_A_READING), false);
});

void test('d1_477 s1ki: only a computed derived field is marked; platform, gap, a field without a def and a module without the def are not', () => {
  const files: DefsFile[] = [
    { path: `l2/${MODULE}/web/contracts/rows.defs.ts`, text: CONTRACT },
    { path: `l4/${MODULE}/ontology/Widget.defs.ts`, text: ENTITY },
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: OTHER },
    { path: `l4/${MODULE}/rules.defs.ts`, text: 'export const definition = { "rules": [] } as const;\n' },
  ];
  const inventory = inventoryFromFiles(files);
  const l4 = [
    '# Entities',
    '## Widget',
    'fields:',
    '- total: number (derived) — derived',
    '- badge: string (derived)',
    '- missing: string (derived) — not in the module',
    '## Note',
    'fields:',
    '- text: string (required)',
  ].join('\n');
  const ports = [{ port: 'WidgetPort', name: 'loadById', input: 'id', output: 'Widget', description: 'load one' }];
  const hex = '## Use cases in the hexagonal architecture\n- A use case is an application service.';
  const plain = renderNeedsPackage(inventory, `${MODULE}.rows.load`, l4, ports, hex);
  assert.equal(renderNeedsPackage(inventory, `${MODULE}.rows.load`, l4, ports, hex, []), plain);
  const defs = renderDerivedDef(buildDerivedDef('Widget', [
    { field: 'total', answer: 'computed', rules: [], from: ['code'], how: 'The total of the widget.', list: 'One read for each widget.', ports: ['WidgetPort.loadById'] },
    { field: 'badge', answer: 'platform', portFunction: 'loadById', basis: 'The platform keeps the badge.' },
    { field: 'missing', answer: 'gap', gap: { what: 'The module does not say it.', basedOn: ['missing'] } },
  ]));
  const marked = renderNeedsPackage(inventory, `${MODULE}.rows.load`, l4, ports, hex, [{ name: 'WidgetDerived.defs.ts', text: defs }]);
  const line = (name: string) => marked.split('\n').find(item => item.startsWith(`- ${name}:`)) ?? '';
  assert.match(line('total'), new RegExp(DERIVED_NOT_A_READING, 'u'));
  assert.equal(line('badge').includes(DERIVED_NOT_A_READING), false);
  assert.equal(line('missing').includes(DERIVED_NOT_A_READING), false);
  assert.equal(line('text').includes(DERIVED_NOT_A_READING), false);
  assert.throws(() => explainedDerived([{ name: 'WidgetDerived.defs.ts', text: 'not a def' }]), /WidgetDerived\.defs\.ts/);
});

void test('d1_477 s1kd: the step reads the derived defs of the module and stops on an empty file', async () => {
  const host = installStudio();
  seedModule(host.files);
  const read = await readDerivedDefTexts(PROJECT, MODULE);
  assert.equal(read.length, 1);
  assert.equal(read[0]?.name, 'WidgetDerived.defs.ts');
  assert.match(read[0]?.text ?? '', /"answer": "computed"/u);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/derived`, shortName: 'NoteDerived', extension: '.defs.ts' }, '   ');
  await assert.rejects(readDerivedDefTexts(PROJECT, MODULE), /NoteDerived\.defs\.ts/);
});

void test('fase3 check accepts a closed need and refuses each rule', () => {
  const facts = { inputLeaves: ['code'], outputLeaves: ['widget.id'], derived: ['total'], known: ['code', 'id', 'widget', 'keep', 'loadById'] };
  assert.deepEqual(checkNeeds(facts, goodSave as never), []);
  assert.match(checkNeeds(facts, [{ ...goodSave[0], params: [] }] as never).join('\n'), /input code/);
  assert.match(checkNeeds(facts, [{ ...goodSave[0], wants: [] }] as never).join('\n'), /output widget\.id/);
  assert.match(checkNeeds(facts, [{ ...goodSave[0], params: [{ name: 'total', type: 'number', from: 'input.total' }], writes: true }] as never).join('\n'), /derived total/);
  assert.match(checkNeeds(facts, [{ ...goodSave[0], rules: ['missing'] }] as never).join('\n'), /missing/);
  assert.match(checkNeeds(facts, [{ ...goodSave[0], params: [{ name: 'code', type: 'string', from: 'other.field' }] }] as never).join('\n'), /does not exist/);
  assert.equal(stampGapCause({ what: 'no port', basedOn: ['loadById'] }).cause, 'l4Gap.loadById');
  assert.equal(stampGapCause({ what: 'no port', basedOn: [] }).cause, 'l4Gap.unplaced');
  const sessionFacts = { ...facts, inputLeaves: [] as string[] };
  assert.match(checkNeeds(sessionFacts, [{ ...goodSave[0], params: [{ name: 'code', type: 'string', from: 'session.mdmId' }] }] as never).join('\n'), /session\.mdmId is not a session path/);
  assert.match(checkNeeds(sessionFacts, [{ ...goodSave[0], params: [{ name: 'code', type: 'string', from: 'session.mdmId' }] }] as never).join('\n'), /session\.person\.mdmId/);
  assert.deepEqual(checkNeeds(sessionFacts, [{ ...goodSave[0], params: [{ name: 'code', type: 'string', from: 'session.person.mdmId' }] }] as never), []);
  assert.equal(stampInterpretationCause({ reading: 'latest by the panel field', basedOn: ['rule.latest'] }).cause, 'ambiguity.rule.latest');
  assert.equal(stampInterpretationCause({ reading: 'no basis', basedOn: [] }).cause, 'ambiguity.unplaced');
});

void test('fase3 refuses a legacy endpoint and writes needs for the routes', async () => {
  const host = installStudio();
  seedModule(host.files);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'old', extension: '.defs.ts' }, 'export const definition = { "artifactType": "l1Endpoint", "generatedBy": "agentDefsL1", "routes": [ { "route": "x" } ] } as const;\n');
  const agent = createAgent();
  const refused = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3`), `@@agentDefsL1 ${MODULE} /fase3`);
  assert.match(JSON.stringify(refused), /without status/);
  delete host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'old', extension: '.defs.ts' })];

  const opened = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3`), `@@agentDefsL1 ${MODULE} /fase3`);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep; executionMode?: { type: string; args: string[]; maxParallel: number } };
  assert.ok(fan.step.interaction);
  assert.equal(fan.step.planning?.planId, 'fase3-route');
  assert.equal(fan.executionMode?.maxParallel, 10);
  assert.equal(fan.executionMode?.args.length, 2);
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join');
  assert.ok(join);

  const ready = await agent.beforePromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }) } as mls.msg.AIAgentStep, 1, `${MODULE}.rows.save`);
  const prompt = ready[0] as { type: string; humanPrompt: string; tools: Array<{ function: { name: string; parameters: { required: string[] } } }>; toolChoice: { function: { name: string } } };
  assert.equal(prompt.type, 'prompt_ready');
  assert.equal(packageShowsNoCatalog(prompt.humanPrompt), true);
  assert.match(prompt.humanPrompt, /Note/);
  assert.equal(prompt.tools[0].function.name, 'writeNeeds');
  assert.deepEqual(prompt.tools[0].function.parameters.required, ['needs', 'gaps']);
  assert.equal(prompt.toolChoice.function.name, 'writeNeeds');

  const child = { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer(goodSave) } as mls.msg.AIAgentStep;
  await agent.afterPromptStep!(meta(), context(''), parent(), child, 2);
  const loadChild = { ...fan.step, stepId: 3, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep;
  await agent.afterPromptStep!(meta(), context(''), parent(), loadChild, 3);
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), (join as { step: mls.msg.AIAgentStep }).step, 4);
  assert.match(JSON.stringify(joined), /model grok-reason/);
  const written = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })];
  const parsed = JSON.parse(written.content.slice(written.content.indexOf('= ') + 2, written.content.indexOf(' as const')));
  assert.deepEqual(validateL1Endpoint(parsed), []);
  assert.equal(parsed.routes[0].status, 'needs');
  assert.equal(parsed.routes[0].calls[0].usecase, null);

  const state = await readState(PROJECT, MODULE);
  assert.ok(state);
  assert.match(reportText(state), /cost 0.25/);
  const again = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3`), `@@agentDefsL1 ${MODULE} /fase3`);
  assert.equal(again.filter(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress).length, 0);
  const kept = await readState(PROJECT, MODULE);
  assert.ok(kept?.routes.every(row => row.reason === 'kept'));
  assert.equal(kept?.calls, 0);
});

void test('fase3 repairs once and then fails, and a changed contract redoes one route', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const bad = { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer([{ needId: 'save', purpose: 'Save', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }]) } as mls.msg.AIAgentStep;
  await agent.afterPromptStep!(meta(), context(''), parent(), bad, 2);
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const repaired = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  assert.match(JSON.stringify(repaired), /repair/);
  const second = { ...fan.step, stepId: 4, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer([{ needId: 'save', purpose: 'Save', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }]) } as mls.msg.AIAgentStep;
  const failed = await agent.afterPromptStep!(meta(), context(''), parent(), second, 4);
  assert.equal((failed[0] as { status: string }).status, 'completed');
  assert.match((failed[0] as { traceMsg: string }).traceMsg, /unavailable/);
  const joinAgain = repaired.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  await agent.beforePromptStep!(meta(), context(''), parent(), joinAgain.step, 5);
  assert.equal((await readState(PROJECT, MODULE))?.routes.find(row => row.routeId.endsWith('.save'))?.status, 'unavailable');

  const host2 = installStudio();
  seedModule(host2.files);
  await agent.beforePromptImplicit!(meta(), context(command), command);
  const opened2 = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan2 = opened2.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join2 = opened2.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan2.step, stepId: 8, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 8);
  }
  await agent.beforePromptStep!(meta(), context(''), parent(), join2.step, 9);
  const changed = CONTRACT.replace('input: { code: string };', 'input: { code: string; extra: string };');
  seed(host2.files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'rows', extension: '.defs.ts' }, changed);
  const redo = await agent.beforePromptImplicit!(meta(), context(command), command);
  const mode = redo.find(item => (item as { executionMode?: { args?: string[] } }).executionMode) as { executionMode: { args: string[] } };
  assert.deepEqual(mode.executionMode.args, [`${MODULE}.rows.save`]);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.routes.find(row => row.routeId.endsWith('.save'))?.reason, 'redo: package changed');
  assert.equal(state?.routes.find(row => row.routeId.endsWith('.load'))?.reason, 'kept');
});

void test('fase3 stops when the call limit is already spent', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const bad = [{ needId: 'save', purpose: 'Save', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }];
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer(bad) } as mls.msg.AIAgentStep, 2);
  const state = await readState(PROJECT, MODULE);
  assert.ok(state);
  const short = `${MODULE}.rows.save`.replaceAll('.', '--');
  const unitKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: short, extension: '.json' });
  void unitKey;
  // The budget of the round is spent: the repair of the refused route needs one more call and is cut.
  const stateFile = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' });
  host.files[stateFile].content = `${JSON.stringify({ ...state, limit: 0 })}\n`;
  const stopped = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  assert.match(JSON.stringify(stopped), /FASE3_CALL_LIMIT/);
  assert.equal(stopped.some(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args), false);
  const saved = await readState(PROJECT, MODULE);
  assert.equal(saved?.routes.find(row => row.routeId.endsWith('.save'))?.status, 'unavailable');
  assert.match(saved?.stopped ?? '', /FASE3_CALL_LIMIT/);
});

const USECASE = `export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "${L1_DEFS_SCHEMA_VERSION}",
  "generatedBy": "agentDefsL1",
  "usecaseId": "loadWidgets",
  "purpose": "List widgets",
  "input": { "actor": { "type": "string", "required": true } },
  "output": { "widgets": { "type": "array" } }
} as const;
`;

function decisionAnswer(decisions: unknown[], pairs: unknown[] = [], gapGroups: unknown[] = []): mls.msg.AIInteraction {
  return {
    input: [],
    cost: 0.4,
    trace: ['provider: xai model: grok-reason alias: reasoning_high cost:$0.40 llmTime: 0:0:1'],
    payload: [{ type: 'flexible', result: { toolName: 'writeDecision', arguments: { decisions, samePurposePairs: pairs, gapGroups } } }],
  } as mls.msg.AIInteraction;
}

void test('fase3 decide runs after the join, sees the catalog, and skips a route the conference refused', async () => {
  const host = installStudio();
  seedModule(host.files);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'loadWidgets', extension: '.defs.ts' }, USECASE);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'saveWidget', extension: '.defs.ts' }, USECASE.replace('loadWidgets', 'saveWidget').replace('List widgets', 'Save a widget'));
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer(goodSave) } as mls.msg.AIAgentStep, 2);
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 3, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep, 3);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'oldCase', extension: '.defs.ts' }, USECASE.replace(L1_DEFS_SCHEMA_VERSION, '2026-12-14-d1v2').replace('loadWidgets', 'oldCase'));
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 4);
  const decide = joined.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string; dependsOn?: string[] } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  assert.ok(decide);
  assert.deepEqual(decide.step.planning?.dependsOn, ['fase3-join']);

  const ready = await agent.beforePromptStep!(meta(), context(''), parent(), { ...decide.step, stepId: 5 }, 5);
  const prompt = ready[0] as { type: string; humanPrompt: string; systemPrompt: string; tools: Array<{ function: { name: string; parameters: { required: string[]; additionalProperties: boolean } } }> };
  assert.equal(prompt.type, 'prompt_ready');
  assert.match(prompt.systemPrompt, /x-tool-strict/);
  assert.match(prompt.humanPrompt, /loadWidgets/);
  assert.match(prompt.humanPrompt, /List widgets/);
  assert.doesNotMatch(prompt.humanPrompt, /oldCase/);
  assert.match(prompt.humanPrompt, /Hexagonal/);
  assert.equal(prompt.tools[0].function.name, 'writeDecision');
  assert.equal(prompt.tools[0].function.parameters.additionalProperties, false);
  assert.deepEqual(prompt.tools[0].function.parameters.required, ['decisions', 'samePurposePairs', 'gapGroups']);

  const accepted = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer(
      [
        { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'reuse', usecase: 'loadWidgets' },
        { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'extend', usecase: 'saveWidget' },
      ],
      [{ a: 'loadWidgets', b: 'saveWidget', decision: 'two', reason: 'Save takes a code.' }],
    ),
  } as mls.msg.AIAgentStep, 6);
  assert.match((accepted.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg, /reuse loadWidgets/);
  assert.match((accepted.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg, /extend saveWidget/);
  assert.match((accepted.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg, /pair loadWidgets \/ saveWidget: two/);
  assert.match((accepted.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg, /cost 0.4/);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.decision?.status, 'accepted');
  assert.equal(state?.decision?.model, 'grok-reason');
  const fanOut = accepted.find(item => (item as { step?: { progress?: unknown; planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-usecase' && (item as { step?: { progress?: unknown } }).step?.progress) as { executionMode?: { args: string[]; maxParallel: number } };
  // d1_476 s4: the use case of the catalog does not serve this need (its `serves` is empty), so the `reuse` is an `extend` and asks the model, which writes the `serves`.
  assert.deepEqual(fanOut.executionMode?.args, ['loadWidgets', 'saveWidget']);
  assert.equal(fanOut.executionMode?.maxParallel, 10);
  assert.equal(state?.active, true);
  assert.equal(state?.limit, 2 * 2 + 2 + 2 * 2);

  const failedHost = installStudio();
  seedModule(failedHost.files);
  const openedFail = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fanFail = openedFail.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const joinFail = openedFail.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const bad = await agent.afterPromptStep!(meta(), context(''), parent(), { ...fanFail.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer([{ needId: 'save', purpose: 'Save', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }]) } as mls.msg.AIAgentStep, 2);
  assert.match(JSON.stringify(bad), /repair|input code/);
  const again = await agent.afterPromptStep!(meta(), context(''), parent(), { ...fanFail.step, stepId: 3, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer([{ needId: 'save', purpose: 'Save', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }]) } as mls.msg.AIAgentStep, 3);
  assert.match((again[0] as { traceMsg: string }).traceMsg, /unavailable/);
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fanFail.step, stepId: 4, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep, 4);
  const blocked = await agent.beforePromptStep!(meta(), context(''), parent(), joinFail.step, 5);
  const decideFail = blocked.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  assert.ok(decideFail);
  const refusedFile = failedHost.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })];
  assert.match(refusedFile.content, /ROUTE_UNAVAILABLE/);
  assert.match(refusedFile.content, /generator\.unfinished/);
  assert.match(refusedFile.content, /"status": 501/);
  const readyFail = await agent.beforePromptStep!(meta(), context(''), parent(), decideFail.step, 6);
  const refusedPrompt = (readyFail[0] as { humanPrompt: string }).humanPrompt;
  assert.match(refusedPrompt, /List widgets/);
  assert.doesNotMatch(refusedPrompt, /Save the code/);
});

void test('fase3 decide repairs once and fails on the second answer', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const missing = decisionAnswer([{ endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' }]);
  const first = await agent.afterPromptStep!(meta(), context(''), parent(), { ...decide.step, stepId: 6, interaction: missing } as mls.msg.AIAgentStep, 6);
  assert.match(JSON.stringify(first), /repair/);
  assert.equal(first.some(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide'), true);
  // A run resumed at the decide has no join to wait on: the repair step must not depend on one.
  const repairStep = first.find(item => item.type === 'add-step') as { step: mls.msg.AIAgentStep };
  assert.deepEqual(repairStep.step.planning?.dependsOn, []);
  assert.equal(repairStep.step.status, 'waiting_human_input');
  const second = await agent.afterPromptStep!(meta(), context(''), parent(), { ...decide.step, stepId: 7, interaction: missing } as mls.msg.AIAgentStep, 7);
  assert.equal((second[0] as { status: string }).status, 'failed');
  assert.equal(second.some(item => item.type === 'add-step'), false);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.decision?.status, 'failed');
  assert.equal(state?.decision?.attempts, 2);
  // the decision costs both calls (0.4 each), not the last one only
  assert.equal(Math.round((state?.decision?.cost ?? 0) * 100), 80);
});

function usecaseAnswer(raw: Record<string, unknown>): mls.msg.AIInteraction {
  return {
    input: [],
    cost: 0.15,
    trace: ['provider: xai model: grok-reason alias: reasoning_high cost:$0.15 llmTime: 0:0:1'],
    payload: [{ type: 'flexible', result: { toolName: 'writeUsecase', arguments: raw } }],
  } as mls.msg.AIInteraction;
}

function usecaseBody(name: string, serves: unknown[], patch: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    usecaseId: name,
    purpose: 'Save the code',
    input: { code: { type: 'string', required: true }, actor: { type: 'string', required: true } },
    output: { widget: { type: 'object' }, widgets: { type: 'array' } },
    actor: { id: 'string' },
    reads: [{ as: 'row', entity: 'Widget', store: 'table', capability: 'load', port: 'WidgetPort', function: 'loadById' }],
    checks: [{ rule: 'keep', when: 'the record is not visible to the actor argument', error: 403 }],
    computes: [],
    writes: [],
    events: [],
    authority: [],
    serves,
    ...patch,
  };
}

void test('fase3 writes each accepted use case after the join, repairs one without stopping the other', async () => {
  const host = installStudio();
  seedModule(host.files);
  const current = `export const definition = ${JSON.stringify({
    artifactType: 'l1Usecase',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    usecaseId: 'saveWidget',
    purpose: 'Save a widget',
    input: { code: { type: 'string' } },
    output: { widget: { type: 'object' } },
    serves: [{ endpoint: `${MODULE}.rows.other`, needId: 'prior', args: { code: 'code' } }],
  })} as const;\n`;
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'saveWidget', extension: '.defs.ts' }, current);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'extend', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = decided.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep; executionMode?: { args: string[] } };
  assert.deepEqual(usecaseFan.executionMode?.args?.slice().sort(), ['listWidgets', 'saveWidget']);
  const usecaseJoin = decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };

  const saveStep = { ...usecaseFan.step, stepId: 8, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, usecase: 'saveWidget' }) } as mls.msg.AIAgentStep;
  const ready = await agent.beforePromptStep!(meta(), context(''), parent(), saveStep, 7, 'saveWidget');
  const prompt = ready[0] as { humanPrompt: string; systemPrompt: string; tools: Array<{ function: { name: string; parameters: { additionalProperties: boolean; required: string[] } } }> };
  assert.match(prompt.systemPrompt, /x-tool-strict/);
  assert.match(prompt.humanPrompt, /Save the code/);
  assert.match(prompt.humanPrompt, /Current def/);
  assert.match(prompt.humanPrompt, /rows.other/);
  assert.equal(prompt.tools[0].function.name, 'writeUsecase');
  assert.equal(prompt.tools[0].function.parameters.additionalProperties, false);
  assert.ok(prompt.tools[0].function.parameters.required.includes('serves'));

  const dropped = usecaseBody('saveWidget', [{ endpoint: `${MODULE}.rows.save`, needId: 'save', args: { code: 'code' } }]);
  const first = await agent.afterPromptStep!(meta(), context(''), parent(), { ...saveStep, interaction: usecaseAnswer(dropped) } as mls.msg.AIAgentStep, 8);
  assert.match(JSON.stringify(first), /dropped serves/);
  const saveUnit = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-saveWidget', extension: '.json' })].content) as { status: string };
  assert.equal(saveUnit.status, 'repair');
  // The refused answer stays in the unit, to read what the model got wrong.
  assert.equal((saveUnit as { answers?: unknown[] }).answers?.length, 1);
  const fileKeySave = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'saveWidget', extension: '.defs.ts' });
  assert.match(host.files[fileKeySave].content, /rows.other/);
  const second = await agent.afterPromptStep!(meta(), context(''), parent(), { ...saveStep, stepId: 9, interaction: usecaseAnswer(dropped) } as mls.msg.AIAgentStep, 9);
  assert.equal((second[0] as { status: string }).status, 'failed');

  const listStep = { ...usecaseFan.step, stepId: 10, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, usecase: 'listWidgets' }) } as mls.msg.AIAgentStep;
  const listBody = usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }]);
  const listed = await agent.afterPromptStep!(meta(), context(''), parent(), { ...listStep, interaction: usecaseAnswer(listBody) } as mls.msg.AIAgentStep, 10);
  assert.match((listed[0] as { traceMsg: string }).traceMsg, /accepted/);
  const listKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'listWidgets', extension: '.defs.ts' });
  assert.equal(host.files[listKey], undefined);

  const closed = await agent.beforePromptStep!(meta(), context(''), parent(), usecaseJoin.step, 11);
  assert.match((closed.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg, /listWidgets: new model grok-reason cost 0.15/);
  assert.match((closed.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg, /saveWidget: extend/);
  assert.match(host.files[listKey].content, /listWidgets/);
  assert.match(host.files[fileKeySave].content, /Save a widget/);
  assert.match(host.files[fileKeySave].content, /rows.other/);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.active, true);
  assert.ok((closed as mls.msg.AgentIntent[]).some(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-endpoints'));
  assert.equal(state?.usecases?.find(row => row.name === 'listWidgets')?.status, 'accepted');
  assert.equal(state?.usecases?.find(row => row.name === 'saveWidget')?.status, 'failed');

  const listUnitKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-listWidgets', extension: '.json' });
  const listUnit = JSON.parse(host.files[listUnitKey].content) as { calls: number; status: string; attempts: number };
  listUnit.calls = 1;
  listUnit.status = 'repair';
  listUnit.attempts = 1;
  host.files[listUnitKey].content = `${JSON.stringify(listUnit)}\n`;
  // The call budget is spent: a repair that would need one more call is cut.
  const stateKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' });
  host.files[stateKey].content = `${JSON.stringify({ ...JSON.parse(host.files[stateKey].content), limit: 1 })}\n`;
  const stopped = await agent.beforePromptStep!(meta(), context(''), parent(), usecaseJoin.step, 12);
  assert.match(JSON.stringify(stopped), /FASE3_CALL_LIMIT/);
  assert.match((await readState(PROJECT, MODULE))?.stopped ?? '', /FASE3_CALL_LIMIT: stopped after/);
  assert.equal((await readState(PROJECT, MODULE))?.usecases?.find(row => row.name === 'listWidgets')?.status, 'failed');
});

const NOTE = CONTRACT.replace(
  `  '${MODULE}.rows.save': {`,
  `  '${MODULE}.rows.note': {
    kind: 'qry';
    input: {};
    output: { widgets: WidgetRow[] };
    rules: ['keep'];
    access: { actors: ['clerk']; grants: ['manage']; scope: 'organization' };
  };
  '${MODULE}.rows.save': {`,
);

void test('fase3 a refused route stays unavailable and the decide sees only the other two', async () => {
  const host = installStudio();
  seedModule(host.files, NOTE);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const bad = [{ needId: 'save', purpose: 'Drop this route', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }];
  for (const [routeId, needs] of [[`${MODULE}.rows.note`, goodLoad], [`${MODULE}.rows.load`, goodLoad], [`${MODULE}.rows.save`, bad], [`${MODULE}.rows.save`, bad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  assert.ok(decide);
  const ready = await agent.beforePromptStep!(meta(), context(''), parent(), decide.step, 4);
  const human = (ready[0] as { humanPrompt: string }).humanPrompt;
  assert.match(human, new RegExp(`${MODULE}\\.rows\\.load`));
  assert.match(human, new RegExp(`${MODULE}\\.rows\\.note`));
  assert.doesNotMatch(human, /Drop this route/);
  const written = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })];
  assert.match(written.content, /"status": "unavailable"/);
  assert.match(written.content, /generator\.unfinished/);
});

void test('fase3 a host exception stops the round', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const thrown = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...fan.step,
    stepId: 2,
    prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }),
    interaction: { input: [], cost: 0, trace: [], payload: [{ type: 'flexible', result: { toolName: 'other', arguments: { needs: [], gaps: [] } } }] },
  } as mls.msg.AIAgentStep, 2);
  assert.equal((thrown[0] as { status: string }).status, 'failed');
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 3, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep, 3);
  const blocked = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 4);
  assert.equal(blocked.some(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide'), false);
  assert.equal((await readState(PROJECT, MODULE))?.active, false);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })], undefined);
});

function endpointText(host: { files: Record<string, StoredFile> }): string {
  return host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })].content;
}

void test('fase3 runs the whole dispatch to ready, returns a route once, and stops on the call limit', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ], [{ a: 'listWidgets', b: 'saveWidget', decision: 'two', reason: 'Save takes a code.' }]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = decided.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const usecaseJoin = decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
  const listBody = usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }], {
    purpose: 'List widgets',
    input: { actor: { type: 'string' } },
    writes: [],
    transaction: undefined,
    authority: [{ actor: 'clerk', grant: 'manage', entity: 'Widget', access: 'read', disclosure: 'fullRecord', for: 'row' }],
  });
  const saveBody = usecaseBody('saveWidget', [{ endpoint: `${MODULE}.rows.save`, needId: 'save', args: { code: 'code' } }], {
    input: { code: { type: 'string', required: true }, actor: { type: 'string' } },
    writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }],
    transaction: 'single',
    authority: [{ actor: 'clerk', grant: 'manage', entity: 'Widget', access: 'write', disclosure: 'fullRecord', for: 'Widget' }],
  });
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...usecaseFan.step, stepId: 8, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, usecase: 'listWidgets' }), interaction: usecaseAnswer(listBody) } as mls.msg.AIAgentStep, 8);
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...usecaseFan.step, stepId: 9, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, usecase: 'saveWidget' }), interaction: usecaseAnswer(saveBody) } as mls.msg.AIAgentStep, 9);
  const closed = await agent.beforePromptStep!(meta(), context(''), parent(), usecaseJoin.step, 10);
  const endpoints = closed.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-endpoints') as { step: mls.msg.AIAgentStep };
  const ready = await agent.beforePromptStep!(meta(), context(''), parent(), endpoints.step, 11);
  assert.equal((ready[0] as { status: string }).status, 'completed', JSON.stringify((await readState(PROJECT, MODULE))?.routes.map(row => [row.routeId, row.status, row.errors])));
  assert.match(endpointText(host), /"status": "ready"/);
  assert.match(endpointText(host), /saveWidget\.defs\.ts/);
  assert.match(endpointText(host), /input\.code/);
  const report = (ready[0] as { traceMsg: string }).traceMsg;
  assert.match(report, /ready/);
  assert.match(report, /pair listWidgets \/ saveWidget: two/);
  assert.match(report, /model grok-reason cost 0.25/);
  assert.match(report, /listWidgets: new model grok-reason cost 0.15/);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.routes.every(row => row.ready), true);
  assert.equal(state?.active, false);

  const broken = usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }], {
    input: { actor: { type: 'string' } },
    output: { other: { type: 'array' } },
    writes: [],
  });
  state!.usecases = (state!.usecases ?? []).map(row => row.name === 'listWidgets' ? { ...row, def: undefined } : row);
  state!.routes = state!.routes.map(row => row.routeId.endsWith('.load') ? { ...row, ready: false, status: 'accepted' as const } : row);
  state!.active = true;
  host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'listWidgets', extension: '.defs.ts' })].content = `export const definition = ${JSON.stringify({ ...broken, artifactType: 'l1Usecase', schemaVersion: L1_DEFS_SCHEMA_VERSION, generatedBy: 'agentDefsL1' })} as const;\n`;
  host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' })].content = `${JSON.stringify(state)}\n`;
  const firstFail = await agent.beforePromptStep!(meta(), context(''), parent(), endpoints.step, 12);
  const firstStatus = firstFail.find(item => item.type === 'update-status') as { status: string; traceMsg: string };
  assert.equal(firstStatus.status, 'failed');
  assert.match(firstStatus.traceMsg, /want widgets/);
  const back = firstFail.find(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args) as { executionMode: { args: string[] } };
  assert.deepEqual(back.executionMode.args, [`${MODULE}.rows.load`]);
  assert.equal((await readState(PROJECT, MODULE))?.routes.find(row => row.routeId.endsWith('.load'))?.returns, 1);
  const repairPrompt = await agent.beforePromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 13, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT }) } as mls.msg.AIAgentStep, 13, `${MODULE}.rows.load`);
  assert.match((repairPrompt[0] as { humanPrompt: string }).humanPrompt, /want widgets/);

  const again = await readState(PROJECT, MODULE);
  again!.routes = again!.routes.map(row => row.routeId.endsWith('.load') ? { ...row, status: 'accepted' as const, needs: goodLoad as never } : row);
  host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' })].content = `${JSON.stringify(again)}\n`;
  const secondFail = await agent.beforePromptStep!(meta(), context(''), parent(), endpoints.step, 14);
  assert.equal((secondFail[0] as { status: string }).status, 'failed');
  assert.equal(secondFail.some(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args), false);
  assert.equal((await readState(PROJECT, MODULE))?.routes.find(row => row.routeId.endsWith('.load'))?.status, 'unavailable');
  assert.match(endpointText(host), /"status": "unavailable"/);

  const limited = await readState(PROJECT, MODULE);
  const saveKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: `${MODULE}.rows.save`.replaceAll('.', '--'), extension: '.json' });
  const saveUnit = JSON.parse(host.files[saveKey].content) as { calls: number; status: string; attempts: number };
  saveUnit.calls = 1;
  saveUnit.status = 'repair';
  saveUnit.attempts = 1;
  host.files[saveKey].content = `${JSON.stringify(saveUnit)}\n`;
  // The budget of the round is spent (limit 0): the repair that needs one more call is cut.
  const limitFile = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' });
  host.files[limitFile].content = `${JSON.stringify({ ...limited, limit: 0 })}\n`;
  const stopped = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 15);
  assert.match(JSON.stringify(stopped), /FASE3_CALL_LIMIT/);
  assert.match((await readState(PROJECT, MODULE))?.stopped ?? '', /stopped after 0 calls/);
  assert.equal((await readState(PROJECT, MODULE))?.routes.find(row => row.routeId.endsWith('.save'))?.status, 'unavailable');
});

void test('fase3 with a route runs step 1 of that route only and stops before the decision', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const refused = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.nothing`), `@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.nothing`);
  assert.match(JSON.stringify(refused), /Unknown route/);
  const opened = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.load`), `@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.load`);
  // The real host needs the opening message to carry the thread: without it the host answers 409 "Thread not found: undefined".
  const message = opened.find(item => item.type === 'add-message-ai') as { request: { threadId?: string; taskTitle?: string; longTermMemory?: { command?: string } } };
  assert.ok(message.request.threadId, 'the opening message carries threadId');
  assert.match(message.request.taskTitle ?? '', /\/fase3/);
  assert.equal(message.request.longTermMemory?.command, 'fase3');
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep; executionMode?: { args: string[] } };
  assert.deepEqual(fan.executionMode?.args, [`${MODULE}.rows.load`]);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.only, `${MODULE}.rows.load`);
  assert.equal(state?.limit, 2);
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const child = { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep;
  await agent.afterPromptStep!(meta(), context(''), parent(), child, 2);
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  assert.equal(joined.some(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide'), false);
  const written = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })];
  const parsed = JSON.parse(written.content.slice(written.content.indexOf('= ') + 2, written.content.indexOf(' as const')));
  assert.deepEqual(validateL1Endpoint(parsed), []);
  assert.equal(parsed.routes.length, 1);
  assert.equal(parsed.routes[0].status, 'needs');

  const named = `@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.load`;
  const redo = await agent.beforePromptImplicit!(meta(), context(named), named);
  const again = redo.find(item => (item as { executionMode?: { args?: string[] } }).executionMode) as { executionMode: { args: string[] } };
  assert.deepEqual(again.executionMode.args, [`${MODULE}.rows.load`]);
  assert.equal((await readState(PROJECT, MODULE))?.routes[0].reason, 'redo: target');
});

void test('fase3 report lists an interpretation and the unavailable line keeps its cause', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.load`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const withReading = [{
    ...goodLoad[0],
    wants: [],
    interpretations: [{ reading: 'latest means the greatest panel value', basedOn: ['rule.latest'] }],
  }];
  await agent.afterPromptStep!(meta(), context(''), fan.step, { stepId: 2, prompt: `${MODULE}.rows.load`, interaction: answer(withReading) } as mls.msg.AIAgentStep, 2);
  await agent.afterPromptStep!(meta(), context(''), fan.step, { stepId: 3, prompt: `${MODULE}.rows.load`, interaction: answer(withReading) } as mls.msg.AIAgentStep, 3);
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  await agent.beforePromptStep!(meta(), context(''), fan.step, join.step, 4);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.routes[0].needs?.[0].interpretations[0].cause, 'ambiguity.rule.latest');
  assert.match(reportText(state!), /latest means the greatest panel value \(ambiguity\.rule\.latest\)/);
  assert.equal(state?.routes[0].unavailable?.code, 'ROUTE_UNAVAILABLE');
});

void test('fase3 child steps have the real host shape: a clone of the fan-out step, the route id as the plain prompt and as args', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const opened = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.load`), `@@agentDefsL1 ${MODULE} /fase3 ${MODULE}.rows.load`);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const routeId = `${MODULE}.rows.load`;
  // The host clone keeps `progress` and carries the argument as the prompt; the module and the project stay on the fan-out step.
  // The real host hands the hook a bare child: `stepId` and `args`, no `planning`, no `prompt` (measured in the real run: AGENT_DEBUG).
  const child = { stepId: 3 } as mls.msg.AIAgentStep;
  const ready = await agent.beforePromptStep!(meta(), context(''), fan.step, child, 3, routeId);
  assert.equal((ready[0] as { type: string }).type, 'prompt_ready', JSON.stringify(ready).slice(0, 300));
  assert.match((ready[0] as unknown as { humanPrompt: string }).humanPrompt, /rows\.load/);
  // The package lists the port functions of the real port def (the real run sent none).
  assert.match((ready[0] as unknown as { humanPrompt: string }).humanPrompt, /WidgetPort\.loadById \(id: string\) -> Widget \| null: \[read\.byId\] load one/);
  // The host matches the prompt result by `args`, so the prompt_ready carries the argument it passed; the after hook sees it as the prompt.
  assert.equal((ready[0] as unknown as { args: string }).args, routeId);
  const answered = { stepId: 3, prompt: routeId, interaction: answer(goodLoad) } as mls.msg.AIAgentStep;
  await agent.afterPromptStep!(meta(), context(''), fan.step, answered, 4);
  const joined = await agent.beforePromptStep!(meta(), context(''), fan.step, join.step, 5);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.routes[0].status, 'accepted', JSON.stringify(state?.routes[0]));
  assert.ok(joined.length > 0);
});

void test('fase3 flattens a nested output type into leaf paths with [] after a list and checks exact wants', () => {
  const projections = [
    { name: 'Vehicle', body: '{ details: { identification: { name: string }; assetVehicle: { plate: string; year: number } }; km?: number }' },
    { name: 'Loop', body: '{ next: Loop }' },
  ];
  assert.deepEqual(flattenLeaves('{ vehicle: Vehicle }', projections), [
    'vehicle.details.identification.name', 'vehicle.details.assetVehicle.plate', 'vehicle.details.assetVehicle.year', 'vehicle.km',
  ]);
  assert.deepEqual(flattenLeaves('{ rows: Vehicle[]; total: number | null; tags: string[] }', projections), [
    'rows[].details.identification.name', 'rows[].details.assetVehicle.plate', 'rows[].details.assetVehicle.year', 'rows[].km', 'total', 'tags[]',
  ]);
  assert.deepEqual(flattenLeaves('{ chain: Loop }', projections), ['chain.next']);
  // A `readonly` member and a comment line are read as the real contracts write them (the Frota had `readonly km?: number`).
  const real = [{ name: 'Rec', body: '{\n  /** the plate */\n  plate: string;\n  readonly km?: number; // current\n}' }];
  assert.deepEqual(flattenLeaves('{ rec: Rec }', real), ['rec.plate', 'rec.km']);
  const leaves = flattenLeaves('{ vehicle: Vehicle }', projections);
  const facts = { inputLeaves: [], outputLeaves: leaves, derived: [], known: ['details.identification.name', 'details.assetVehicle.plate', 'details.assetVehicle.year', 'km'] };
  const need = { needId: 'v', purpose: 'p', params: [], wants: leaves, writes: false, rules: [], interpretations: [], paging: null };
  assert.deepEqual(checkNeeds(facts, [need] as never), []);
  const short = { ...need, wants: [leaves[0]] };
  assert.ok(checkNeeds(facts, [short] as never).some(error => error.includes('vehicle.details.assetVehicle.plate is not in wants')));
});

void test('fase3 until=needs stops after step 1, and a later run resumes at the decision, which stops with until=decide', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const first = `@@agentDefsL1 ${MODULE} /fase3 until=needs`;
  const opened = await agent.beforePromptImplicit!(meta(), context(first), first);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer(goodSave) } as mls.msg.AIAgentStep, 2);
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 3, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep, 3);
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 4);
  assert.equal(joined.some(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide'), false);
  assert.equal((await readState(PROJECT, MODULE))?.until, 'needs');

  // Every route is kept now: the next run asks nothing in step 1 and resumes at the decision, with no dependency on a join that is not there.
  const second = `@@agentDefsL1 ${MODULE} /fase3 until=decide`;
  const resumed = await agent.beforePromptImplicit!(meta(), context(second), second);
  const decide = resumed.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  assert.ok(decide, JSON.stringify(resumed).slice(0, 300));
  assert.deepEqual(decide.step.planning?.dependsOn, []);
  const accepted = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'loadWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  assert.equal(accepted.some(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-usecase'), false);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.decision?.status, 'accepted');
  assert.equal(state?.active, false);
  // A run without until continues from the saved decision into step 3.
  const third = `@@agentDefsL1 ${MODULE} /fase3`;
  const onward = await agent.beforePromptImplicit!(meta(), context(third), third);
  const usecaseFan = onward.find(item => (item as { step?: { progress?: unknown; planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-usecase' && (item as { step?: { progress?: unknown } }).step?.progress) as { executionMode?: { args: string[] } };
  assert.deepEqual(usecaseFan.executionMode?.args.sort(), ['loadWidgets', 'saveWidget']);
  // `redecide` drops the saved decision and asks again, with the routes kept; the dry says so and writes nothing.
  const again = `@@agentDefsL1 ${MODULE} /fase3 until=decide redecide`;
  const before = JSON.stringify(await readState(PROJECT, MODULE));
  // The saved decision is accepted and every route is kept: a dry of the plain command plans step 3 (two use cases here).
  const plain = `@@agentDefsL1 ${MODULE} /fase3 dry`;
  assert.match(JSON.stringify(await agent.beforePromptImplicit!(meta(), context(plain), plain)), /use cases to write: 2 \(2 calls expected, 4 at most\); run with --max-steps 14/);
  assert.match(JSON.stringify(await agent.beforePromptImplicit!(meta(), context(`${again} dry`), `${again} dry`)), /decision: asked again/);
  assert.equal(JSON.stringify(await readState(PROJECT, MODULE)), before);
  const redone = await agent.beforePromptImplicit!(meta(), context(again), again);
  assert.ok(redone.some(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide'));
  assert.equal((await readState(PROJECT, MODULE))?.decision, undefined);
});

// d1_474 s6 (host real, 15/12): the children of a fan-out run at the same time. Each used to read the whole fase3.json, change its own
// route and write the whole file back, so one child erased the other's result. The simulated host must run the children interleaved.
void test('fase3 children that run at the same time do not erase each other: both routes reach the endpoint file', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3 until=needs`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const routes = [`${MODULE}.rows.save`, `${MODULE}.rows.load`];
  const answers = [answer(goodSave), answer(goodLoad)];
  // The before hooks first, together: each one counts its call.
  const ready = await Promise.all(routes.map((routeId, index) => agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: 3 + index } as mls.msg.AIAgentStep, 3 + index, routeId)));
  assert.deepEqual(ready.map(items => (items[0] as { type: string }).type), ['prompt_ready', 'prompt_ready']);
  // The after hooks together: each one writes its answer.
  await Promise.all(routes.map((routeId, index) => agent.afterPromptStep!(meta(), context(''), fan.step, { stepId: 3 + index, prompt: routeId, interaction: answers[index] } as mls.msg.AIAgentStep, 5 + index)));
  await agent.beforePromptStep!(meta(), context(''), fan.step, join.step, 9);
  const written = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })];
  assert.ok(written, 'the endpoint file was not written: a route result was lost');
  const parsed = JSON.parse(written.content.slice(written.content.indexOf('= ') + 2, written.content.indexOf(' as const')));
  assert.deepEqual(parsed.routes.map((route: { route: string }) => route.route).sort(), [...routes].sort());
  assert.deepEqual(parsed.routes.map((route: { status: string }) => route.status), ['needs', 'needs']);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.calls, routes.length);
  assert.equal(state?.routes.reduce((sum, row) => sum + (row.modelCalls ?? 0), 0), routes.length);
  const costFile = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'cb-cost', extension: '.json' })];
  assert.equal(sumCbCostUsd(costFile.content), 0.5);
  assert.equal(state?.routes.reduce((sum, row) => sum + (row.cost ?? 0), 0), 0.5);
});

/** Same sum as `sumCbCostUsd` in the collabmsg guard: add `cost` of every top-level key. */
function sumCbCostUsd(text: string): number {
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
  let sum = 0;
  for (const value of Object.values(parsed as Record<string, unknown>)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const cost = (value as { cost?: unknown }).cost;
      if (typeof cost === 'number' && Number.isFinite(cost)) sum += cost;
    }
  }
  return sum;
}

void test('fase3 two repair waves never prompt a route more than twice, even when the children are interleaved', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3 until=needs`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  let join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const routes = [`${MODULE}.rows.save`, `${MODULE}.rows.load`];
  const bad = answer([{ needId: 'save', purpose: 'Save', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }]);
  let prompts = 0;
  for (let wave = 0; wave < 3; wave += 1) {
    const ready = await Promise.all(routes.map((routeId, index) => agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: 10 + wave * 10 + index } as mls.msg.AIAgentStep, 10 + wave, routeId)));
    prompts += ready.filter(items => (items[0] as { type: string }).type === 'prompt_ready').length;
    await Promise.all(routes.map((routeId, index) => agent.afterPromptStep!(meta(), context(''), fan.step, { stepId: 10 + wave * 10 + index, prompt: routeId, interaction: bad } as mls.msg.AIAgentStep, 20 + wave)));
    const joined = await agent.beforePromptStep!(meta(), context(''), fan.step, join.step, 30 + wave);
    const next = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep } | undefined;
    if (!next) break;
    join = next;
  }
  assert.equal(prompts, 2 * routes.length);
  const exhausted = await Promise.all(routes.map((routeId, index) => agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: 90 + index } as mls.msg.AIAgentStep, 90, routeId)));
  assert.ok(exhausted.every(items => (items[0] as { type: string }).type !== 'prompt_ready'));
  const state = await readState(PROJECT, MODULE);
  assert.ok(state?.routes.every(row => row.attempts <= 2));
  assert.ok(state?.routes.every(row => row.status === 'unavailable'));
});

void test('fase3 use-case children that run together keep every call, and the join sums the cost', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = decided.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const usecaseJoin = decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
  const names = ['listWidgets', 'saveWidget'];
  const bodies = [
    usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }]),
    usecaseBody('saveWidget', [{ endpoint: `${MODULE}.rows.save`, needId: 'save', args: { code: 'code' } }], { writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }], transaction: 'single' }),
  ];
  const ready = await Promise.all(names.map((name, index) => agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: 8 + index, ...(index ? { prompt: name } : {}) } as mls.msg.AIAgentStep, 8, name)));
  // The second child is a second-wave child: it reuses a finished step and its prompt is the plain use-case name (not JSON); it must still be prompted.
  assert.deepEqual(ready.map(items => (items[0] as { type: string }).type), ['prompt_ready', 'prompt_ready']);
  await Promise.all(names.map((name, index) => agent.afterPromptStep!(meta(), context(''), usecaseFan.step, { stepId: 8 + index, prompt: name, interaction: usecaseAnswer(bodies[index]) } as mls.msg.AIAgentStep, 9)));
  await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, usecaseJoin.step, 10);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.usecases?.reduce((sum, row) => sum + (row.modelCalls ?? 0), 0), names.length);
  assert.equal(state?.usecases?.every(row => row.status === 'accepted'), true);
  assert.equal(state?.usecases?.reduce((sum, row) => sum + (row.cost ?? 0), 0), 0.3);
  const costFile = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'cb-cost', extension: '.json' })];
  assert.ok(Math.abs(sumCbCostUsd(costFile.content) - (0.25 * 2 + 0.4 + 0.15 * 2)) < 1e-9);
});

// d1_474 s6h (real run, 15/12): the join of a use-case repair wave ran before the host read the answers and added waves until --max-steps cut the run.
void test('fase3 a repair already sent is not asked again by the use-case join, and the next run keeps the accepted use cases', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = decided.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const usecaseJoin = decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
  const refused = usecaseBody('saveWidget', []);
  const accepted = usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }]);
  const named = (name: string, stepId: number): mls.msg.AIAgentStep => ({ ...usecaseFan.step, stepId, prompt: name }) as mls.msg.AIAgentStep;
  for (const [name, index] of [['listWidgets', 8], ['saveWidget', 9]] as const) await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: index } as mls.msg.AIAgentStep, index, name);
  await agent.afterPromptStep!(meta(), context(''), usecaseFan.step, { ...named('listWidgets', 8), interaction: usecaseAnswer(accepted) } as mls.msg.AIAgentStep, 8);
  await agent.afterPromptStep!(meta(), context(''), usecaseFan.step, { ...named('saveWidget', 9), interaction: usecaseAnswer(refused) } as mls.msg.AIAgentStep, 9);
  // First join: one use case is in repair with one call, so a repair wave goes out.
  const wave = await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, usecaseJoin.step, 10);
  const repairFan = wave.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { executionMode?: { args: string[] } };
  assert.deepEqual(repairFan.executionMode?.args, ['saveWidget']);
  // The repair child is prompted (second call), and the join runs before the host reads its answer: no new wave and no step 4.
  const sent = await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: 12, prompt: 'saveWidget' } as mls.msg.AIAgentStep, 12, 'saveWidget');
  assert.equal((sent[0] as { type: string }).type, 'prompt_ready');
  const waiting = await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, usecaseJoin.step, 13);
  assert.equal(waiting.some(item => item.type === 'add-step'), false, JSON.stringify(waiting).slice(0, 400));
  assert.match(JSON.stringify(waiting), /waiting for the answer of: saveWidget/);

  // The next run keeps the accepted use case and the one with a call in flight: nothing is reset, nothing is asked, the round stays open with the reason.
  const again = await agent.beforePromptImplicit!(meta(), context(command), command);
  assert.equal(again.some(item => (item as { step?: { progress?: unknown } }).step?.progress !== undefined), false);
  assert.match((await readState(PROJECT, MODULE))?.stopped ?? '', /waiting for the answer of: saveWidget/);
  const flying = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-saveWidget', extension: '.json' })].content) as { calls: number; attempts: number };
  assert.equal(flying.calls > flying.attempts, true, 'the unit in flight is not reset');
  const listUnit = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-listWidgets', extension: '.json' })].content) as { status: string };
  assert.equal(listUnit.status, 'accepted');
});

// d1_474 s6n (real run, 15/12): a resumed run whose use cases are all settled joined them in a step of its own, and the step 4 it added was refused with HTTP 409.
void test('fase3 a resumed run with every use case settled joins them in place and goes straight to step 4', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = decided.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const bodies: Array<[string, Record<string, unknown>]> = [
    ['listWidgets', usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }])],
    ['saveWidget', usecaseBody('saveWidget', [{ endpoint: `${MODULE}.rows.save`, needId: 'save', args: { code: 'code' } }], { writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }], transaction: 'one' })],
  ];
  let id = 8;
  for (const [name, body] of bodies) {
    await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: id } as mls.msg.AIAgentStep, id, name);
    await agent.afterPromptStep!(meta(), context(''), usecaseFan.step, { ...usecaseFan.step, stepId: id, prompt: name, interaction: usecaseAnswer(body) } as mls.msg.AIAgentStep, id);
    id += 1;
  }
  // The run was cut before the join: the next run finds both units accepted and nothing to ask.
  const again = await agent.beforePromptImplicit!(meta(), context(command), command);
  const steps = again.filter(item => item.type === 'add-step') as Array<{ step: mls.msg.AIAgentStep; parentStepId?: number }>;
  assert.equal(steps.some(item => item.step.planning?.planId === 'fase3-endpoints'), true, JSON.stringify(again).slice(0, 300));
  assert.equal(steps.some(item => item.step.planning?.planId === 'fase3-usecase'), false);
  const endpoints = steps.find(item => item.step.planning?.planId === 'fase3-endpoints')!;
  assert.deepEqual(endpoints.step.planning?.dependsOn, []);
  const listKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'listWidgets', extension: '.defs.ts' });
  assert.match(host.files[listKey]?.content ?? '', /listWidgets/);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.usecases?.every(row => row.status === 'accepted'), true);
  // An accepted use case whose artifact is not rendered is an error of the round: no step 4, and the reason is written (d1_475 s2).
  const unitKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-listWidgets', extension: '.json' });
  const unitBody = JSON.parse(host.files[unitKey].content) as Record<string, unknown>;
  delete unitBody.def;
  host.files[unitKey].content = `${JSON.stringify(unitBody)}\n`;
  delete host.files[listKey];
  const broken = await agent.beforePromptImplicit!(meta(), context(command), command);
  assert.equal(broken.some(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-endpoints'), false);
  assert.match((await readState(PROJECT, MODULE))?.stopped ?? '', /accepted without artifact: listWidgets/);
});

// d1_474 s6o (real run, 15/12): `calls=<n>` is the agent's own cap, and a route step 4 returned is redone by code before step 1 is asked again.
void test('fase3 calls=0 stops with the reason before any prompt, and a returned route is redone by step 4 with no call', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = decided.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  // Only listWidgets is answered: saveWidget would need a model call.
  await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: 8 } as mls.msg.AIAgentStep, 8, 'listWidgets');
  await agent.afterPromptStep!(meta(), context(''), usecaseFan.step, { ...usecaseFan.step, stepId: 8, prompt: 'listWidgets', interaction: usecaseAnswer(usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }])) } as mls.msg.AIAgentStep, 8);

  const capped = `${command} calls=0`;
  const stopped = await agent.beforePromptImplicit!(meta(), context(capped), capped);
  assert.equal(stopped.some(item => item.type === 'prompt_ready' || (item as { step?: { progress?: unknown } }).step?.progress !== undefined), false, JSON.stringify(stopped).slice(0, 300));
  const state = await readState(PROJECT, MODULE);
  assert.match(state?.stopped ?? '', /^call cap reached: step 3 \(saveWidget\) needed a model call/);
  assert.equal(state?.active, false);
  assert.equal(state?.cap, 0);
  // Whatever hook is asked for a prompt while the cap is 0 answers with the reason and sends none.
  const child = await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: 9 } as mls.msg.AIAgentStep, 9, 'saveWidget');
  assert.equal(child.some(item => item.type === 'prompt_ready'), false);
  assert.match(JSON.stringify(child), /call cap reached: step 3 \(saveWidget\) needed a model call \(cap 0\)/);

  // saveWidget answered: now nothing needs the model. A route step 4 returned (returns 1) is redone by step 4, not by step 1.
  const saveBody = usecaseBody('saveWidget', [{ endpoint: `${MODULE}.rows.save`, needId: 'save', args: { code: 'code' } }], { writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }], transaction: 'one' });
  await agent.afterPromptStep!(meta(), context(''), usecaseFan.step, { ...usecaseFan.step, stepId: 10, prompt: 'saveWidget', interaction: usecaseAnswer(saveBody) } as mls.msg.AIAgentStep, 10);
  const stateKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' });
  const saved = JSON.parse(host.files[stateKey].content) as { routes: Array<{ routeId: string; status: string; returns?: number; errors: string[] }> };
  const back = saved.routes.find(row => row.routeId === `${MODULE}.rows.load`)!;
  back.status = 'repair';
  back.returns = 1;
  back.errors = ['want x is one record and y returns a collection: the cardinality differs'];
  host.files[stateKey].content = `${JSON.stringify(saved)}\n`;
  const resumed = await agent.beforePromptImplicit!(meta(), context(capped), capped);
  const steps = resumed.filter(item => item.type === 'add-step') as Array<{ step: mls.msg.AIAgentStep }>;
  assert.equal(steps.some(item => item.step.planning?.planId === 'fase3-route'), false, 'the route is not sent to step 1 again');
  assert.equal(steps.some(item => item.step.planning?.planId === 'fase3-endpoints'), true);
  assert.equal((await readState(PROJECT, MODULE))?.stopped, undefined);
  // A route unavailable for the contract of the L2 is not sent to step 1 either: step 4 is done again for it.
  const again = JSON.parse(host.files[stateKey].content) as { routes: Array<{ routeId: string; status: string; returns?: number; unavailable?: unknown }> };
  const lost = again.routes.find(row => row.routeId === `${MODULE}.rows.load`)!;
  lost.status = 'unavailable';
  lost.unavailable = { code: 'ROUTE_UNAVAILABLE', status: 422, missing: 'the cardinality differs', improve: 'l2Contract.cardinality', convention: '37' };
  host.files[stateKey].content = `${JSON.stringify(again)}\n`;
  const third = await agent.beforePromptImplicit!(meta(), context(capped), capped);
  const thirdSteps = third.filter(item => item.type === 'add-step') as Array<{ step: mls.msg.AIAgentStep }>;
  assert.equal(thirdSteps.some(item => item.step.planning?.planId === 'fase3-route'), false);
  assert.equal(thirdSteps.some(item => item.step.planning?.planId === 'fase3-endpoints'), true);
});

// d1_475 s2b: the join of the FIRST wave may run before the answers are read too, and a lost answer must be freed by an explicit option.
void test('fase3 a join that runs before the answers of the first wave waits (routes and use cases) and lost= frees a unit explicitly', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const routes = [`${MODULE}.rows.save`, `${MODULE}.rows.load`];
  let id = 2;
  for (const routeId of routes) await agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: id++ } as mls.msg.AIAgentStep, id, routeId);
  // The host runs the join BEFORE it delivers the answers: nothing to decide yet.
  const early = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 4);
  assert.equal(early.some(item => item.type === 'add-step'), false, JSON.stringify(early).slice(0, 300));
  assert.match(JSON.stringify(early), /waiting for the answer of: /);
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 5);
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  assert.ok(decide, 'with the answers read the join goes to the decision');
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 6,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 7);
  const usecaseFan = decided.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const usecaseJoin = decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
  for (const name of ['listWidgets', 'saveWidget']) await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: 20 } as mls.msg.AIAgentStep, 20, name);
  // The join of the use cases before their answers: step 4 is not scheduled.
  const earlyUse = await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, usecaseJoin.step, 22);
  assert.equal(earlyUse.some(item => item.type === 'add-step'), false, JSON.stringify(earlyUse).slice(0, 300));
  assert.match(JSON.stringify(earlyUse), /waiting for the answer of: /);

  // The task that held the answer of saveWidget is gone. A run without `lost=` does not ask it again; `lost=` frees it, explicitly.
  const stuck = await agent.beforePromptImplicit!(meta(), context(command), command);
  assert.equal(stuck.some(item => (item as { step?: { progress?: unknown } }).step?.progress !== undefined), false);
  const refused = `${command} lost=${MODULE}.rows.nothing`;
  assert.match(JSON.stringify(await agent.beforePromptImplicit!(meta(), context(refused), refused)), /neither a route nor a use case/);
  const freed = `${command} lost=saveWidget`;
  const again = await agent.beforePromptImplicit!(meta(), context(freed), freed);
  const stateAfter = await readState(PROJECT, MODULE);
  assert.deepEqual(stateAfter?.lost, ['saveWidget']);
  const unitKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-saveWidget', extension: '.json' });
  const unit = JSON.parse(host.files[unitKey].content) as { calls: number; attempts: number; status: string };
  assert.deepEqual({ calls: unit.calls, attempts: unit.attempts, status: unit.status }, { calls: 1, attempts: 1, status: 'repair' });
  const refan = again.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { executionMode?: { args: string[] } } | undefined;
  assert.ok(refan, 'the freed unit goes to a new fan-out');
  assert.ok(refan?.executionMode?.args.includes('saveWidget'));
  const prompted = await agent.beforePromptStep!(meta(), context(''), usecaseFan.step, { stepId: 30 } as mls.msg.AIAgentStep, 30, 'saveWidget');
  assert.equal((prompted[0] as { type: string }).type, 'prompt_ready');
  assert.match(reportText(stateAfter!), /lost: saveWidget \(the call of each is counted as paid/);
});

// d1_475 s2b (measured by the from-scratch replay, order B): the join ran before the answers, the answers were read afterwards, and every later
// run reset the routes and asked them again: 120 calls in 8 runs, never converging.
void test('fase3 a run after answers read without a join keeps those routes and goes to the decision', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const routes: Array<[string, typeof goodSave]> = [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad as never]];
  let id = 2;
  for (const [routeId] of routes) await agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: id++ } as mls.msg.AIAgentStep, id, routeId);
  await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 4);
  for (const [routeId, needs] of routes) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  // The next run: no route goes back to step 1, the state has them accepted, and the decision is next.
  const again = await agent.beforePromptImplicit!(meta(), context(command), command);
  const added = again.filter(item => item.type === 'add-step') as Array<{ step: mls.msg.AIAgentStep }>;
  assert.equal(added.some(item => item.step.planning?.planId === 'fase3-route'), false, JSON.stringify(again).slice(0, 300));
  assert.equal(added.some(item => item.step.planning?.planId === 'fase3-decide'), true);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.routes.every(row => row.status === 'accepted'), true);
  const unit = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: `${MODULE}.rows.save`.replaceAll('.', '--'), extension: '.json' })].content) as { calls: number; attempts: number };
  assert.deepEqual({ calls: unit.calls, attempts: unit.attempts }, { calls: 1, attempts: 1 }, 'the unit was not reset');
});

// d1_475 s4 (measured 15/12, task 20261215090031): the step that carries a dry was a `fase3-join` step; the host ran it as a join, and with the
// state left `active` by a cut task the join added the decide, a paid call, for a command that said dry.
void test('fase3 the step of a dry only reports: run by the host it adds no step, even with the state active', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  // The state of a cut task: active, with every route accepted and no decision yet.
  const stateKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' });
  host.files[stateKey].content = `${JSON.stringify({ ...JSON.parse(host.files[stateKey].content), active: true, decision: undefined })}\n`;
  const dry = `${command} dry`;
  const intents = await agent.beforePromptImplicit!(meta(), context(dry), dry);
  const closed = intents.find(item => item.type === 'add-step') as { step: mls.msg.AIAgentStep };
  assert.equal(closed.step.planning?.planId, 'fase3-closed');
  const ran = await agent.beforePromptStep!(meta(), context(''), parent(), { ...closed.step, stepId: 2 } as mls.msg.AIAgentStep, 2);
  assert.equal(ran.some(item => item.type === 'add-step'), false, JSON.stringify(ran).slice(0, 300));
  assert.match(JSON.stringify(ran), /dry alpha/);
  assert.equal(JSON.parse(host.files[stateKey].content).decision, undefined, 'the state is not touched');
});

// d1_475 s4 (measured 15/12, the 409 of p14, p16, p21): the host refuses a step under a root that is already complete, and the root completes when
// the step that closes is the last open one. A step that adds steps adds them BEFORE it closes itself.
void test('fase3 a step that adds steps adds them before it closes itself', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join.step, 3);
  const lastAdd = (items: mls.msg.AgentIntent[]): number => Math.max(...items.map((item, index) => (item.type === 'add-step' || (item as { executionMode?: unknown }).executionMode ? index : -1)));
  const firstClose = (items: mls.msg.AgentIntent[]): number => items.findIndex(item => item.type === 'update-status');
  assert.ok(lastAdd(joined) < firstClose(joined), 'the join adds the decide before it closes');
  const decide = joined.find(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide') as { step: mls.msg.AIAgentStep };
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  assert.ok(lastAdd(decided) < firstClose(decided), 'the decision adds the use-case fan-out before it closes');
});

// d1_474 s6 (real run, 15/12): the false negatives of the step 1 conference. Each case below refused a good answer in the real module.
void test('fase3 conference: a parameter name is free, only its from is checked', () => {
  const facts = { inputLeaves: ['code'], outputLeaves: ['widget.id'], derived: [], known: ['code', 'id', 'widget', 'loadById'] };
  const need = { needId: 'n', purpose: 'p', params: [{ name: 'actorId', type: 'string', from: 'session.actorId' }, { name: 'busca', type: 'string', from: 'input.code' }], wants: ['widget.id'], writes: false, rules: [], interpretations: [], paging: null };
  assert.deepEqual(checkNeeds(facts, [need] as never), []);
  const bogus = { ...need, params: [{ name: 'x', type: 'string', from: 'input.bogus' }] };
  assert.ok(checkNeeds({ ...facts, inputLeaves: [] }, [bogus] as never).some(error => error.includes('input.bogus is not an input of the route')));
});

void test('fase3 conference: a nested input needs only its scalar leaves, and a whole object above a leaf covers it', () => {
  const facts = { inputLeaves: ['id', 'details.liters', 'details.price'], outputLeaves: ['ok'], derived: [], known: ['ok'] };
  const base = { needId: 'n', purpose: 'p', wants: ['ok'], writes: true, rules: [], interpretations: [], paging: null };
  const exact = { ...base, params: [{ name: 'id', type: 's', from: 'input.id' }, { name: 'liters', type: 's', from: 'input.details.liters' }, { name: 'price', type: 's', from: 'input.details.price' }] };
  assert.deepEqual(checkNeeds(facts, [exact] as never), []);
  const whole = { ...base, params: [{ name: 'id', type: 's', from: 'input.id' }, { name: 'details', type: 'o', from: 'input.details' }] };
  assert.deepEqual(checkNeeds(facts, [whole] as never), []);
  const missing = { ...base, params: [{ name: 'id', type: 's', from: 'input.id' }, { name: 'liters', type: 's', from: 'input.details.liters' }] };
  assert.ok(checkNeeds(facts, [missing] as never).some(error => error.includes('input details.price has no params destination')));
});

void test('fase3 conference: a want is the exact path of an output leaf, with [] after a list', () => {
  const facts = { inputLeaves: [], outputLeaves: ['rows[].id', 'rows[].details.plate', 'page.items[].id'], derived: [], known: ['id', 'details.plate'] };
  const need = { needId: 'n', purpose: 'p', params: [], wants: ['rows[].id', 'rows[].details.plate', 'page.items[].id'], writes: false, rules: [], interpretations: [], paging: null };
  assert.deepEqual(checkNeeds(facts, [need] as never), []);
  // The item-relative path (`id`), the dotted path without the list mark and the whole list are not output leaves.
  for (const bad of ['id', 'rows.id', 'rows']) {
    const errors = checkNeeds(facts, [{ ...need, wants: [bad] }] as never);
    assert.ok(errors.some(error => error.includes(`want ${bad} is not the exact path`)), `${bad}: ${errors.join('\n')}`);
  }
});

void test('fase3 conference: the paging envelope is the use case\'s, and page and pageSize come from the input', () => {
  const facts = { inputLeaves: ['nome', 'page', 'pageSize'], outputLeaves: ['items.items[].id', 'items.page', 'items.pageSize', 'items.hasMore'], derived: [], known: ['id'] };
  const base = { needId: 'n', purpose: 'p', params: [{ name: 'nome', type: 's', from: 'input.nome' }, { name: 'page', type: 'n', from: 'input.page' }, { name: 'pageSize', type: 'n', from: 'input.pageSize' }], wants: ['items.items[].id', 'items.page', 'items.pageSize', 'items.hasMore'], writes: false, rules: [], interpretations: [] };
  const withoutPaging = checkNeeds(facts, [{ ...base, paging: null }] as never);
  assert.ok(withoutPaging.some(error => error.includes('name items.page is not in the L4')), withoutPaging.join('\n'));
  const paged = { ...base, paging: { page: 'input.page', pageSize: 'input.pageSize', leaves: ['items.page', 'items.pageSize', 'items.hasMore'] } };
  assert.deepEqual(checkNeeds(facts, [paged] as never), []);
  const loose = checkNeeds(facts, [{ ...paged, paging: { ...paged.paging, page: 'input.other', leaves: ['items.nope'] } }] as never);
  assert.ok(loose.some(error => error.includes('paging input.other is not an input')), loose.join('\n'));
  assert.ok(loose.some(error => error.includes('paging leaf items.nope is not a leaf')), loose.join('\n'));
});

void test('fase3 conference: a leaf the L4 has no field for passes only when a gap names it (convention 37)', () => {
  const facts = { inputLeaves: [], outputLeaves: ['vehicle.id', 'vehicle.alert'], derived: [], known: ['id'] };
  const need = { needId: 'n', purpose: 'p', params: [], wants: ['vehicle.id', 'vehicle.alert'], writes: false, rules: [], interpretations: [], paging: null };
  const refused = checkNeeds(facts, [need] as never);
  assert.ok(refused.some(error => error.includes('name vehicle.alert is not in the L4')), refused.join('\n'));
  assert.deepEqual(checkNeeds(facts, [need] as never, [{ basedOn: ['alert'] }]), []);
});

void test('fase3 replay runs the saved answers through the conference with no model and writes the endpoint through the agent', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const refused = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3 replay`), `@@agentDefsL1 ${MODULE} /fase3 replay`);
  assert.match(JSON.stringify(refused), /saved fase3\.json/);
  // A first round saves the answers: one good, one that the conference refuses.
  const first = `@@agentDefsL1 ${MODULE} /fase3 until=needs`;
  const opened = await agent.beforePromptImplicit!(meta(), context(first), first);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const routes = [`${MODULE}.rows.save`, `${MODULE}.rows.load`];
  const bad = [{ needId: 'save', purpose: 'p', params: [], wants: ['widget.id'], writes: true, rules: ['keep'], interpretations: [], paging: null }];
  const answers = [answer(bad), answer(goodLoad)];
  for (const [index, routeId] of routes.entries()) {
    await agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: 3 + index } as mls.msg.AIAgentStep, 3 + index, routeId);
    await agent.afterPromptStep!(meta(), context(''), fan.step, { stepId: 3 + index, prompt: routeId, interaction: answers[index] } as mls.msg.AIAgentStep, 5 + index);
  }
  await agent.beforePromptStep!(meta(), context(''), fan.step, join.step, 9);
  // The replay: no model step is opened, the cost stays at zero, and the verdict names each route.
  const replay = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /fase3 replay`), `@@agentDefsL1 ${MODULE} /fase3 replay`);
  const text = JSON.stringify(replay);
  assert.equal(replay.some(item => (item as { step?: { progress?: unknown } }).step?.progress), false);
  assert.match(text, /replay \d of 2 routes pass the current conference/);
  assert.match(text, /replay alpha\.rows\.load: accepted/);
  assert.match(text, /replay alpha\.rows\.save: unavailable/);
  const written = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' })];
  const parsed = JSON.parse(written.content.slice(written.content.indexOf('= ') + 2, written.content.indexOf(' as const')));
  assert.deepEqual(validateL1Endpoint(parsed), []);
  assert.deepEqual(Object.fromEntries(parsed.routes.map((route: { route: string; status: string }) => [route.route, route.status])), { [`${MODULE}.rows.load`]: 'needs', [`${MODULE}.rows.save`]: 'unavailable' });
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.calls, 0);
});

void test('fase3 the cause of an interpretation does not repeat the ambiguity prefix the model already wrote', () => {
  const payload = [{ type: 'flexible', result: { toolName: 'writeNeeds', arguments: {
    needs: [{ needId: 'n', purpose: 'p', params: [], wants: [], writes: false, rules: [], paging: null, interpretations: [
      { reading: 'r', basedOn: ['ambiguity.someRule', 'other'] },
      { reading: 'r', basedOn: ['plainRule'] },
    ] }],
    gaps: [],
  } } }];
  const parsed = parseWriteNeeds(payload);
  assert.deepEqual(parsed.needs[0].interpretations.map(item => item.cause), ['ambiguity.someRule', 'ambiguity.plainRule']);
});

void test('fase3 routes= redoes the named routes only, and dry plans the round without a model or a write', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  // A first round saves both routes.
  const first = `@@agentDefsL1 ${MODULE} /fase3 until=needs`;
  const opened = await agent.beforePromptImplicit!(meta(), context(first), first);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const join = opened.find(item => item.type === 'add-step' && (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-join') as { step: mls.msg.AIAgentStep };
  const routes = [`${MODULE}.rows.save`, `${MODULE}.rows.load`];
  const answers = [answer(goodSave), answer(goodLoad)];
  for (const [index, routeId] of routes.entries()) {
    await agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: 3 + index } as mls.msg.AIAgentStep, 3 + index, routeId);
    await agent.afterPromptStep!(meta(), context(''), fan.step, { stepId: 3 + index, prompt: routeId, interaction: answers[index] } as mls.msg.AIAgentStep, 5 + index);
  }
  await agent.beforePromptStep!(meta(), context(''), fan.step, join.step, 9);
  const before = JSON.stringify(await readState(PROJECT, MODULE));
  // The dry round names one route: it plans one call, keeps the other, and writes nothing.
  const dryCommand = `@@agentDefsL1 ${MODULE} /fase3 until=needs routes=${MODULE}.rows.load dry`;
  const dry = await agent.beforePromptImplicit!(meta(), context(dryCommand), dryCommand);
  const text = JSON.stringify(dry);
  assert.match(text, /SEND alpha\.rows\.load \(redo: target\)/);
  assert.match(text, /keep alpha\.rows\.save \(kept\)/);
  assert.match(text, /routes to send: 1 of 2/);
  assert.match(text, /model calls: 1 expected, 2 at most/);
  assert.match(text, /--max-steps 12/);
  assert.equal(dry.some(item => (item as { step?: { progress?: unknown } }).step?.progress), false);
  assert.equal(JSON.stringify(await readState(PROJECT, MODULE)), before);
  // The same command without dry schedules exactly that route, with a limit of its own.
  const real = await agent.beforePromptImplicit!(meta(), context(dryCommand.replace(' dry', '')), dryCommand.replace(' dry', ''));
  const sent = real.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { executionMode?: { args: string[] } };
  assert.deepEqual(sent.executionMode?.args, [`${MODULE}.rows.load`]);
  assert.equal((await readState(PROJECT, MODULE))?.limit, 2);
  const unknown = `@@agentDefsL1 ${MODULE} /fase3 until=needs routes=${MODULE}.rows.nothing dry`;
  assert.match(JSON.stringify(await agent.beforePromptImplicit!(meta(), context(unknown), unknown)), /Unknown route/);
});

void test('fase3 usecases= redoes the named use cases only, and refuses a name that is not in the decision', async () => {
  const saved = {
    generatedBy: 'agentDefsL1',
    moduleName: MODULE,
    taskId: 'old',
    active: false,
    limit: 8,
    calls: 3,
    lastStep: 1,
    project: PROJECT,
    routes: [
      { routeId: `${MODULE}.rows.load`, page: 'rows', key: 'k', reason: 'new', status: 'accepted', attempts: 1, errors: [], modelCalls: 1 },
      { routeId: `${MODULE}.rows.save`, page: 'rows', key: 'k2', reason: 'new', status: 'accepted', attempts: 1, errors: [], modelCalls: 1 },
    ],
    decision: {
      status: 'accepted',
      attempts: 1,
      errors: [],
      decisions: [
        { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'caseA' },
        { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'caseB' },
        { endpoint: `${MODULE}.rows.load`, needId: 'other', kind: 'new', usecase: 'caseC' },
      ],
      samePurposePairs: [],
    },
    usecases: ['caseA', 'caseB', 'caseC'].map(name => ({ name, reason: 'new', status: 'accepted', attempts: 1, errors: [] })),
  };
  const seedRound = () => {
    const host = installStudio();
    seedModule(host.files);
    seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' }, `${JSON.stringify(saved)}\n`);
    for (const name of ['caseA', 'caseB', 'caseC']) {
      seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: `usecase-${name}`, extension: '.json' }, `${JSON.stringify({ attempts: 1, calls: 1, errors: [], status: 'accepted', cost: 0.1 })}\n`);
    }
    return host;
  };
  const agent = createAgent();
  seedRound();
  const before = JSON.stringify(await readState(PROJECT, MODULE));
  const both = `@@agentDefsL1 ${MODULE} /fase3 routes=${MODULE}.rows.load usecases=caseA`;
  assert.match(JSON.stringify(await agent.beforePromptImplicit!(meta(), context(both), both)), /use one of them/);
  assert.equal(JSON.stringify(await readState(PROJECT, MODULE)), before);
  const unknown = `@@agentDefsL1 ${MODULE} /fase3 usecases=caseA,missingCase`;
  const unknownOut = await agent.beforePromptImplicit!(meta(), context(unknown), unknown);
  assert.match(JSON.stringify(unknownOut), /Unknown use case: missingCase/);
  assert.equal(unknownOut.some(item => (item as { step?: { progress?: unknown } }).step?.progress), false);
  assert.equal(JSON.stringify(await readState(PROJECT, MODULE)), before);
  const dryCommand = `@@agentDefsL1 ${MODULE} /fase3 usecases=caseA,caseB dry`;
  const dryText = JSON.stringify(await agent.beforePromptImplicit!(meta(), context(dryCommand), dryCommand));
  assert.match(dryText, /SEND caseA \(extend, redo: target\)/);
  assert.match(dryText, /SEND caseB \(extend, redo: target\)/);
  assert.doesNotMatch(dryText, /SEND caseC/);
  assert.doesNotMatch(dryText, /rows\.(load|save)/);
  assert.equal(JSON.stringify(await readState(PROJECT, MODULE)), before);
  const capped = `@@agentDefsL1 ${MODULE} /fase3 usecases=caseA,caseB calls=1`;
  assert.match(JSON.stringify(await agent.beforePromptImplicit!(meta(), context(capped), capped)), /call cap reached: step 3 \(caseA, caseB\)/);
  // Without the option the round is the one of today: the routes are asked, and the accepted use cases are not forced.
  seedRound();
  const plain = `@@agentDefsL1 ${MODULE} /fase3`;
  const plainOut = await agent.beforePromptImplicit!(meta(), context(plain), plain);
  const plainFan = plainOut.find(item => (item as { step?: { progress?: unknown; planning?: { planId?: string } } }).step?.progress) as { executionMode?: { args: string[] }; step?: { planning?: { planId?: string } } };
  assert.equal(plainFan.step?.planning?.planId, 'fase3-route');
  assert.deepEqual(plainFan.executionMode?.args?.slice().sort(), [`${MODULE}.rows.load`, `${MODULE}.rows.save`]);
  seedRound();
  const command = `@@agentDefsL1 ${MODULE} /fase3 usecases=caseA,caseB`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const sent = opened.find(item => (item as { step?: { progress?: unknown } }).step?.progress) as { executionMode?: { args: string[] }; step: mls.msg.AIAgentStep };
  assert.deepEqual(sent.executionMode?.args, ['caseA', 'caseB']);
  assert.equal(sent.step.planning?.planId, 'fase3-usecase');
  assert.equal(opened.some(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-route'), false);
  assert.equal(opened.some(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === 'fase3-decide'), false);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.usecases?.find(row => row.name === 'caseA')?.redo, 'target');
  assert.equal(state?.usecases?.find(row => row.name === 'caseA')?.reason, 'extend');
  assert.equal(state?.usecases?.find(row => row.name === 'caseC')?.status, 'kept');
  assert.equal(state?.usecases?.find(row => row.name === 'caseC')?.redo, undefined);
  assert.ok(state?.routes.every(row => row.reason === 'kept'));
  assert.equal(state?.decision?.carried, true);
  assert.equal(state?.limit, 4);
  assert.equal(state?.calls, 0);
  const asked = await agent.beforePromptStep!(meta(), context(''), sent.step, { ...sent.step, stepId: 4 }, 4, 'caseA');
  assert.equal((asked[0] as { type: string }).type, 'prompt_ready');
  const caseCUnit = JSON.parse((await (globalThis as { mls: { stor: { files: Record<string, { content: string }> } } }).mls.stor.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-caseC', extension: '.json' })].content)) as { calls: number };
  assert.equal(caseCUnit.calls, 1);
});

void test('d1_474 s6c: a port function whose adapter only throws is marked with the error code and status, read from the accepted body', () => {
  const only = "async locate_byTag(tag: string): Promise<Row[]> {\n  throw new AppError('PLATFORM_NO_TAG_LOOKUP', 'the platform has no tag lookup', 501);\n}";
  assert.match(unavailableNote(only, []), /^UNAVAILABLE: always throws AppError PLATFORM_NO_TAG_LOOKUP 501/);
  const partly = "async edit(id: string, assign: boolean): Promise<Row> {\n  if (!assign) {\n    throw new AppError('PLATFORM_NO_ROLE_REMOVAL', 'no removal', 501);\n  }\n  const read = await this.ctx.mdm.entity.attachRole(id, 'x.Y');\n  return this.fromMdm(read);\n}";
  assert.match(unavailableNote(partly, ['removeRole']), /^PARTLY UNAVAILABLE: throws AppError PLATFORM_NO_ROLE_REMOVAL 501 for what is missing \(missing: removeRole\)/);
  // A working function with a not-found guard is not marked; the def says nothing is missing.
  const guard = "async read(id: string): Promise<Row> {\n  const row = await this.repo.findOne({ where: { id } });\n  if (!row) throw new AppError('NOT_FOUND', 'x', 404);\n  return row;\n}";
  assert.equal(unavailableNote(guard, []), '');
  assert.equal(unavailableNote("async count(): Promise<number> {\n  return this.repo.count({});\n}", []), '');
  assert.match(unavailableNote("async locate_byText(t: string): Promise<Row[]> {\n  throw new AppError('L4_NO_SEARCH_FIELDS', 'x', 400);\n}", ['searchFields']), /always throws AppError L4_NO_SEARCH_FIELDS 400 \(missing: searchFields\)/);
});

void test('d1_474 s6c: the L4 of the package is the inventory render, with the attributes step 1 needs and no Improve text', () => {
  const text = renderL4Inventory({
    moduleName: 'alpha',
    routes: [],
    actors: [{ actorId: 'gestor', title: 'G', description: 'manages', personEntity: 'Pessoa' }],
    grants: [{ grantId: 'g1', actorRef: 'gestor', title: 'T', description: 'reads', entityRefs: ['Widget'], scopeMode: 'all', scopeDescription: '', disclosureMode: 'partial', disclosureDescription: 'hides the cost' }],
    rules: [{ ruleId: 'r1', text: 'the km never goes down', entities: ['Widget'] }],
    entities: [{
      entityId: 'Widget', title: 'W', description: 'A widget.', kind: 'role', className: 'crud', roleTag: 'alpha.Widget',
      fields: [{ path: 'details.km', type: 'integer', required: true, derived: true, description: 'Odometer.', min: 0 }],
      capabilities: [{ name: 'locate.byColumn', description: 'finds by column' }],
      ruleIds: ['r1'], events: [{ eventId: 'e1', on: 'create', description: 'announced' }],
      references: [{ field: 'ownerId', to: 'Owner', required: true }],
    }],
  });
  for (const part of ['roleTag: alpha.Widget', 'details.km: integer (required, derived, min 0)', 'locate.byColumn: finds by column', 'r1: the km never goes down', 'disclosure partial: hides the cost', 'e1 on create', 'ownerId -> Owner (required)']) assert.match(text, new RegExp(part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'));
  assert.doesNotMatch(text, /improve/iu);
});

void test('fase3 a route is sent twice at most, even when a repair wave starts before the answers of the last wave are read', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = opened.find(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep };
  const routeId = `${MODULE}.rows.save`;
  const send = async (stepId: number) => JSON.stringify(await agent.beforePromptStep!(meta(), context(''), fan.step, { stepId } as mls.msg.AIAgentStep, stepId, routeId));
  assert.match(await send(3), /prompt_ready/);
  // The second wave starts with no answer read yet: the child waits for the call in flight and does not prompt again.
  const waiting = await send(4);
  assert.doesNotMatch(waiting, /prompt_ready/);
  assert.match(waiting, /waiting for the answer of/);
  // The answer is read (refused): the repair is asked once; the next wave, before its answer, waits again.
  const bad = [{ needId: 'save', purpose: 'Drop this', params: [], wants: ['widget.id'], writes: false, rules: ['keep'], interpretations: [], paging: null }];
  await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 5, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(bad) } as mls.msg.AIAgentStep, 5);
  assert.match(await send(6), /prompt_ready/);
  assert.doesNotMatch(await send(7), /prompt_ready/);
});


// ---- d1_475 s5 and s6: a route with a gap answers an error; the decision holds for the other routes; the report goes to the Improve ----

const L4_GAP = [{ what: 'the L4 has no overdue field', basedOn: ['widgets[].id', 'overdue'] }];
const isPlan = (item: mls.msg.AgentIntent, planId: string): boolean => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId === planId;
const stepOf = (items: mls.msg.AgentIntent[], planId: string): mls.msg.AIAgentStep => (items.find(item => isPlan(item, planId)) as { step: mls.msg.AIAgentStep }).step;
const stateFileKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' });

function listBody(): Record<string, unknown> {
  return usecaseBody('listWidgets', [{ endpoint: `${MODULE}.rows.load`, needId: 'list', args: {} }], {
    purpose: 'List widgets',
    input: { actor: { type: 'string' } },
    writes: [],
    transaction: undefined,
    authority: [{ actor: 'clerk', grant: 'manage', entity: 'Widget', access: 'read', disclosure: 'fullRecord', for: 'row' }],
  });
}

function saveBody(): Record<string, unknown> {
  return usecaseBody('saveWidget', [{ endpoint: `${MODULE}.rows.save`, needId: 'save', args: { code: 'code' } }], {
    input: { code: { type: 'string', required: true }, actor: { type: 'string' } },
    writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }],
    transaction: 'single',
    authority: [{ actor: 'clerk', grant: 'manage', entity: 'Widget', access: 'write', disclosure: 'fullRecord', for: 'Widget' }],
  });
}

/** A whole round with the answers given: step 1 for both routes, the decision, the use cases and step 4. */
async function wholeRound(loadNeeds: unknown[] = goodLoad, loadGaps: unknown[] = [], extra = '', prepare?: (host: { files: Record<string, StoredFile> }) => void): Promise<{ host: { files: Record<string, StoredFile> }; agent: ReturnType<typeof createAgent>; command: string; decidePrompt: string; step4: mls.msg.AgentIntent[]; endpoints: mls.msg.AIAgentStep }> {
  const host = installStudio();
  seedModule(host.files);
  prepare?.(host);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3${extra}`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = stepOf(opened, 'fase3-route');
  const answers: Array<[string, unknown[], unknown[]]> = [[`${MODULE}.rows.save`, goodSave, []], [`${MODULE}.rows.load`, loadNeeds, loadGaps]];
  for (const [routeId, needs, gaps] of answers) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs, gaps) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), stepOf(opened, 'fase3-join'), 3);
  const decide = stepOf(joined, 'fase3-decide');
  const asked = await agent.beforePromptStep!(meta(), context(''), parent(), decide, 4);
  const decidePrompt = String((asked[0] as { humanPrompt?: string }).humanPrompt ?? '');
  const decisions = [
    ...(loadGaps.length ? [] : [{ endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' }]),
    { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
  ];
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), { ...decide, stepId: 5, interaction: decisionAnswer(decisions) } as mls.msg.AIAgentStep, 6);
  const usecaseFan = stepOf(decided, 'fase3-usecase');
  let id = 8;
  for (const [name, body] of [['listWidgets', listBody()], ['saveWidget', saveBody()]] as const) {
    if (name === 'listWidgets' && loadGaps.length) continue;
    await agent.beforePromptStep!(meta(), context(''), usecaseFan, { stepId: id } as mls.msg.AIAgentStep, id, name);
    await agent.afterPromptStep!(meta(), context(''), usecaseFan, { ...usecaseFan, stepId: id, prompt: name, interaction: usecaseAnswer(body) } as mls.msg.AIAgentStep, id);
    id += 1;
  }
  const usecaseJoin = decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
  const closed = await agent.beforePromptStep!(meta(), context(''), parent(), usecaseJoin.step, 10);
  const endpoints = stepOf(closed, 'fase3-endpoints');
  const step4 = await agent.beforePromptStep!(meta(), context(''), parent(), endpoints, 11);
  return { host, agent, command, decidePrompt, step4, endpoints };
}

function useCaseFile(host: { files: Record<string, StoredFile> }, name: string): StoredFile | undefined {
  const found = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: name, extension: '.defs.ts' })];
  return found && found.status !== 'deleted' ? found : undefined;
}

void test('d1_475 s6: a route with a gap of the L4 answers MODULE_DEFINITION_MISSING (501), asks nothing of the decide and has no use case', async () => {
  for (const basedOn of [['widgets[].id', 'overdue'], ['overdue']]) {
    const round = await wholeRound(goodLoad, [{ what: 'the L4 has no overdue field', basedOn }]);
    // The gap route is no need of the decision: the decide package knows the save route only.
    assert.doesNotMatch(round.decidePrompt, /List widgets/);
    assert.match(round.decidePrompt, /Save the code/);
    const state = await readState(PROJECT, MODULE);
    const load = state!.routes.find(row => row.routeId.endsWith('.load'))!;
    assert.equal(load.status, 'unavailable');
    assert.equal(load.ready, false);
    assert.equal(load.calls, undefined);
    assert.equal(load.unavailable?.code, 'MODULE_DEFINITION_MISSING');
    assert.equal(load.unavailable?.status, 501);
    assert.equal(load.unavailable?.message, 'This route cannot answer: the module definition is missing overdue.');
    assert.deepEqual(load.unavailable?.details.missing, [{ cause: 'l4Gap.overdue', what: 'the L4 has no overdue field', words: 'the L4 has no overdue field' }]); // d1_477 s1a: a name the L4 does not have says the gap
    assert.equal(load.unavailable?.improve, 'l4Gap.overdue');
    assert.equal(state!.routes.find(row => row.routeId.endsWith('.save'))?.ready, true);
    // The route stays in the def, with the error; the use case of the gap route was never written.
    assert.match(endpointText(round.host), /"code": "MODULE_DEFINITION_MISSING"/);
    assert.match(endpointText(round.host), /"status": 501/);
    assert.equal(useCaseFile(round.host, 'listWidgets'), undefined);
    assert.ok(useCaseFile(round.host, 'saveWidget'));
    assert.deepEqual(state!.usecases?.map(row => row.name), ['saveWidget']);
  }
});

void test('d1_475 s6: a route that has only an interpretation is ready, and the reading goes to the Improve', async () => {
  const reading = [{ ...goodLoad[0], interpretations: [{ reading: 'latest means the greatest panel value', basedOn: ['SomePort.read', 'keep'] }] }];
  improveWrites.length = 0;
  const round = await wholeRound(reading);
  assert.equal((await readState(PROJECT, MODULE))?.routes.every(row => row.ready), true);
  assert.match(endpointText(round.host), /"status": "ready"/);
  const written = improveWrites.at(-1) ?? [];
  // The cause in the Improve is the first name the L4 has (the rule); the one kept in the def stays the first the model wrote.
  assert.deepEqual(written.map(item => item.cause), ['ambiguity.keep']);
  assert.equal(written[0].baseRevision, 'rev-test');
  assert.equal((await readState(PROJECT, MODULE))?.routes.find(row => row.routeId.endsWith('.load'))?.needs?.[0].interpretations[0].cause, 'ambiguity.SomePort.read');
});

void test('d1_475 s6: a use case that no route ready calls goes out of the module, one that a ready route calls stays, a file of someone else stays', async () => {
  const round = await wholeRound();
  const host = round.host;
  (globalThis as unknown as { mls: { stor: { localStor: Record<string, unknown> } } }).mls.stor.localStor.deleteFile = async (file: StoredFile) => { file.status = 'deleted'; };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'handMade', extension: '.defs.ts' }, '{ "generatedBy": "outro" }');
  assert.ok(useCaseFile(host, 'listWidgets') && useCaseFile(host, 'saveWidget'));
  // The load route now has a gap: its use case is called by no route ready.
  const state = JSON.parse(host.files[stateFileKey].content) as { routes: Array<{ routeId: string; status: string; ready?: boolean; gaps?: unknown[] }> };
  const load = state.routes.find(row => row.routeId.endsWith('.load'))!;
  (state as { active?: boolean }).active = true;
  load.status = 'accepted';
  load.ready = false;
  load.gaps = [{ what: 'the L4 has no overdue field', basedOn: ['overdue'], cause: 'l4Gap.overdue' }];
  host.files[stateFileKey].content = `${JSON.stringify(state)}\n`;
  const again = await round.agent.beforePromptStep!(meta(), context(''), parent(), round.endpoints, 12);
  assert.equal((again.find(item => item.type === 'update-status') as { status: string }).status, 'completed', JSON.stringify(again).slice(0, 600));
  assert.equal(useCaseFile(host, 'listWidgets'), undefined);
  assert.ok(useCaseFile(host, 'saveWidget'));
  assert.ok(useCaseFile(host, 'handMade'));
  const after = await readState(PROJECT, MODULE);
  assert.deepEqual(after?.removed?.map(row => row.name), ['listWidgets']);
  assert.match(reportText(after!), /removed use cases \(no route ready calls them\): listWidgets/);
  // What was paid for it stays in the round.
  assert.equal(after!.removed![0].cost, 0.15);
});

/** The module after a whole round, and a round that asks the load route again (`routes=`): its answer, the join, and the decide step. */
async function secondRound(answerNeeds: unknown[], answerGaps: unknown[] = []): Promise<{ intents: mls.msg.AgentIntent[]; promptAsked: boolean; state: Fase3State | null }> {
  const round = await wholeRound();
  const command = `${round.command} calls=9 routes=${MODULE}.rows.load`;
  const opened = await round.agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = stepOf(opened, 'fase3-route');
  await round.agent.afterPromptStep!(meta(), context(''), parent(), { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(answerNeeds, answerGaps) } as mls.msg.AIAgentStep, 2);
  const joined = await round.agent.beforePromptStep!(meta(), context(''), parent(), stepOf(opened, 'fase3-join'), 3);
  const decide = stepOf(joined, 'fase3-decide');
  const intents = await round.agent.beforePromptStep!(meta(), context(''), parent(), decide, 4);
  return { intents, promptAsked: intents.some(item => item.type === 'prompt_ready'), state: await readState(PROJECT, MODULE) };
}

void test('d1_475 s6: the saved decision holds when the asked route comes back with a gap or with the same need, and is asked again when the need changed', async () => {
  // A route asked again that comes back with a gap: nothing to decide, no use case, step 4 follows.
  const gap = await secondRound(goodLoad, [{ what: 'the L4 has no overdue field', basedOn: ['overdue'] }]);
  assert.equal(gap.promptAsked, false);
  assert.equal(gap.intents.some(item => isPlan(item, 'fase3-usecase')), false, 'no use case is asked');
  assert.equal(gap.intents.some(item => isPlan(item, 'fase3-endpoints')), true);
  assert.equal(gap.state?.decision?.status, 'accepted');
  // The same need: the decision holds, the use cases are settled, step 4 follows.
  const same = await secondRound(goodLoad);
  assert.equal(same.promptAsked, false);
  assert.equal(same.intents.some(item => isPlan(item, 'fase3-usecase')), false);
  assert.equal(same.intents.some(item => isPlan(item, 'fase3-endpoints')), true);
  assert.match(JSON.stringify(same.intents), /decision kept/);
  // The calls of the decision of an earlier round are not this round's: the cap counts the round's own.
  assert.equal(same.state?.calls, 0);
  // Other words for the same need (d1_476: the purpose is not content): the decision holds.
  const words = await secondRound([{ ...goodLoad[0], purpose: 'List every widget with its code' }]);
  assert.equal(words.promptAsked, false);
  // Another need, no gap (the rules it applies changed): the decision is asked again.
  const other = await secondRound([{ ...goodLoad[0], rules: [] }]);
  assert.equal(other.promptAsked, true);
  // d1_476 s3: only the need that changed is asked; the decision of the others stays.
  assert.equal(other.state?.reopen?.keys.length, 1);
  assert.equal(other.state?.decision?.status, 'accepted');
});

void test('d1_475 s5: the report goes to the Improve with the group of the missing thing, priority must, the revision and a request; the filter on the names of the L4 does not apply', async () => {
  improveWrites.length = 0;
  // `code` is a field of the L4 and `overdue` is not: the group takes the name of the field, and the report is written all the same.
  await wholeRound(goodLoad, [{ what: 'the L4 has no overdue field.', basedOn: ['code', 'overdue'] }]);
  const written = improveWrites.at(-1) ?? [];
  assert.equal(written.length, 1);
  assert.equal(written[0].cause, 'l4Gap.code');
  assert.equal(written[0].priority, 'must');
  assert.equal(written[0].baseRevision, 'rev-test');
  assert.equal(written[0].proposedChange, 'Change the module definition so that it states everything code needs to be applied. What is missing today: the L4 has no overdue field.');
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.improve?.written, true);
  assert.match(reportText(state!), /improve: written on revision rev-test/);
});

void test('d1_475 s5: noimprove writes nothing and says what it would have written; an unreadable revision writes nothing and fails the step', async () => {
  improveWrites.length = 0;
  const skipped = await wholeRound(goodLoad, [{ what: 'the L4 has no overdue field', basedOn: ['overdue'] }], ' noimprove');
  assert.equal(improveWrites.length, 0);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.noImprove, true);
  assert.equal(state?.improve?.written, false);
  assert.equal(state?.improve?.groups[0].cause, 'l4Gap.overdue');
  assert.match(reportText(state!), /improve: NOT written \(the round asked not to write the Improve/);
  assert.equal((skipped.step4.find(item => item.type === 'update-status') as { status: string }).status, 'completed');
  // The revision cannot be read: nothing is written and the reason is the report, never a silence.
  useRevisionReader(async () => { throw new Error('no snapshot'); });
  try {
    const broken = await wholeRound(goodLoad, [{ what: 'the L4 has no overdue field', basedOn: ['overdue'] }]);
    assert.equal(improveWrites.length, 0);
    assert.equal((broken.step4.find(item => item.type === 'update-status') as { status: string }).status, 'failed');
    assert.match((await readState(PROJECT, MODULE))?.improve?.why ?? '', /current L4 revision could not be read: no snapshot/);
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});

void test('d1_475 s5: dry and lost= are refused together, because freeing a unit writes', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3 dry lost=${MODULE}.rows.load`;
  const out = await agent.beforePromptImplicit!(meta(), context(command), command);
  assert.match(JSON.stringify(out), /`dry` writes nothing and `lost=` frees a unit/);
  assert.equal(out.some(item => item.type === 'prompt_ready'), false);
});

void test('d1_475 s6b: the use case of a route the generator did not close stays; the one whose routes all answer MODULE_DEFINITION_MISSING goes', async () => {
  const round = await wholeRound();
  const host = round.host;
  (globalThis as unknown as { mls: { stor: { localStor: Record<string, unknown> } } }).mls.stor.localStor.deleteFile = async (file: StoredFile) => { file.status = 'deleted'; };
  const state = JSON.parse(host.files[stateFileKey].content) as { active?: boolean; routes: Array<{ routeId: string; status: string; ready?: boolean; gaps?: unknown[]; unavailable?: unknown; errors?: string[] }> };
  state.active = true;
  const load = state.routes.find(row => row.routeId.endsWith('.load'))!;
  // The load route was cut by the call ceiling (temporary), and the save route has a gap of the L4.
  load.status = 'unavailable';
  load.ready = false;
  load.unavailable = { code: 'ROUTE_UNAVAILABLE', status: 501, message: 'x', details: { missing: [], generator: 'FASE3_CALL_LIMIT' }, improve: 'generator.unfinished' };
  const save = state.routes.find(row => row.routeId.endsWith('.save'))!;
  save.status = 'accepted';
  save.ready = false;
  save.gaps = [{ what: 'the L4 has no overdue field', basedOn: ['overdue'], cause: 'l4Gap.overdue' }];
  host.files[stateFileKey].content = `${JSON.stringify(state)}\n`;
  await round.agent.beforePromptStep!(meta(), context(''), parent(), round.endpoints, 12);
  assert.ok(useCaseFile(host, 'listWidgets'), 'the use case of the temporary route stays');
  assert.equal(useCaseFile(host, 'saveWidget'), undefined, 'the use case whose route answers MODULE_DEFINITION_MISSING goes');
  assert.deepEqual((await readState(PROJECT, MODULE))?.removed?.map(row => row.name), ['saveWidget']);
});

void test('d1_475 s6b: a route named to be redone whose old call was lost is freed by lost= with two calls of its own, and waits without it', async () => {
  const round = await wholeRound();
  const unitKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: `${MODULE}.rows.load`.replaceAll('.', '--'), extension: '.json' });
  const unit = JSON.parse(round.host.files[unitKey].content) as { calls: number; attempts: number; cost: number };
  // Two prompts left, one answer was read: the second is in flight, and no task will bring it.
  unit.calls = 2;
  unit.attempts = 1;
  unit.cost = 0.4;
  round.host.files[unitKey].content = `${JSON.stringify(unit)}\n`;
  const waiting = await round.agent.beforePromptImplicit!(meta(), context(`${round.command} calls=2 routes=${MODULE}.rows.load`), `${round.command} calls=2 routes=${MODULE}.rows.load`);
  assert.match(JSON.stringify(waiting), /waiting for the answer of: alpha\.rows\.load/);
  assert.equal(waiting.some(item => item.type === 'add-step' && (item as { step?: { progress?: unknown } }).step?.progress !== undefined), false);
  const command = `${round.command} calls=2 lost=${MODULE}.rows.load routes=${MODULE}.rows.load`;
  const freed = await round.agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = freed.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode) as { step: mls.msg.AIAgentStep; executionMode: { args: string[] } };
  assert.deepEqual(fan.executionMode.args, [`${MODULE}.rows.load`]);
  const fresh = JSON.parse(round.host.files[unitKey].content) as { calls: number; attempts: number; cost: number };
  assert.deepEqual([fresh.calls, fresh.attempts, fresh.cost], [0, 0, 0.4], 'a budget of its own; what was paid stays in the cost');
  const asked = await round.agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: 20 } as mls.msg.AIAgentStep, 20, `${MODULE}.rows.load`);
  assert.equal(asked.some(item => item.type === 'prompt_ready'), true);
});

void test('d1_475 s6b: a round whose decision asks for use cases beyond the cap stops with the reason, before any prompt of step 3', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3 calls=2`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = stepOf(opened, 'fase3-route');
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), parent(), { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), stepOf(opened, 'fase3-join'), 3);
  const decide = stepOf(joined, 'fase3-decide');
  const asked = await agent.beforePromptStep!(meta(), context(''), parent(), decide, 4);
  assert.equal(asked.some(item => item.type === 'prompt_ready'), true, 'the decide is the call of the cap');
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  assert.equal(decided.some(item => isPlan(item, 'fase3-usecase')), false, 'no use case is asked');
  const state = await readState(PROJECT, MODULE);
  assert.match(state?.stopped ?? '', /^call cap reached: step 3 \(listWidgets, saveWidget\) needs 2 model calls \(cap 2, the round has used 1\)/);
  assert.equal(state?.active, false);
  assert.equal(state?.decision?.status, 'accepted');
});

void test('d1_475 s6b: a route whose contract changed and whose old call was lost is freed by lost= with a budget of its own, with no routes=', async () => {
  const round = await wholeRound();
  const unitKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: `${MODULE}.rows.load`.replaceAll('.', '--'), extension: '.json' });
  const unit = JSON.parse(round.host.files[unitKey].content) as { calls: number; attempts: number; cost: number };
  unit.calls = 2;
  unit.attempts = 1;
  unit.cost = 0.4;
  round.host.files[unitKey].content = `${JSON.stringify(unit)}\n`;
  // The contract of the load route changes: the old call was for another question.
  const contractKey = fileKey({ project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'rows', extension: '.defs.ts' });
  round.host.files[contractKey].content = round.host.files[contractKey].content.replace('output: { widgets: WidgetRow[] };', 'output: { widgets: WidgetRow[]; total: number };');
  const command = `${round.command} calls=2 lost=${MODULE}.rows.load`;
  const freed = await round.agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = freed.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode) as { step: mls.msg.AIAgentStep; executionMode: { args: string[] } };
  assert.deepEqual(fan.executionMode.args, [`${MODULE}.rows.load`]);
  const fresh = JSON.parse(round.host.files[unitKey].content) as { calls: number; attempts: number; cost: number };
  assert.deepEqual([fresh.calls, fresh.attempts, fresh.cost], [0, 0, 0.4]);
});

// ---- d1_476 s1 and s2: the answer asked again against the earlier one, by the direct slice of the L4 ----

type Host = { files: Record<string, StoredFile> };
const l4Key = (folder: string, shortName: string): string => fileKey({ project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' });

/** The copy the New Release keeps of the L4 of a revision: the root and `ontology/` of the module, under `pipeline/releases/<revision>/l4`. */
function seedCopy(host: Host, revision: string): void {
  for (const file of Object.values(host.files)) {
    if (file.level !== 4 || (file.folder !== MODULE && file.folder !== `${MODULE}/ontology`)) continue;
    seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pipeline/releases/${revision}/l4${file.folder === MODULE ? '' : '/ontology'}`, shortName: file.shortName, extension: '.defs.ts' }, file.content);
  }
}

interface L4Round {
  round: Awaited<ReturnType<typeof wholeRound>>;
  state: Fase3State;
  opened: mls.msg.AgentIntent[];
  joined: mls.msg.AgentIntent[];
  next: mls.msg.AgentIntent[];
  before: Fase3State;
}

/** A whole round on `rev1`, the L4 changed, and a round on `rev2` that asks every route again with the answers given. */
async function l4Round(options: { mutate: (host: Host) => void; load?: unknown[]; save?: unknown[]; copy?: boolean; sameRevision?: boolean; savedBefore?: boolean }): Promise<L4Round> {
  let revision = 'rev1';
  useRevisionReader(async () => revision);
  try {
    const round = await wholeRound();
    const before = (await readState(PROJECT, MODULE))!;
    if (options.savedBefore) await asSavedBefore(round);
    if (options.copy !== false) seedCopy(round.host, 'rev1');
    options.mutate(round.host);
    if (!options.sameRevision) revision = 'rev2';
    const command = `${round.command} calls=20`;
    const opened = await round.agent.beforePromptImplicit!(meta(), context(command), command);
    const fan = stepOf(opened, 'fase3-route');
    for (const [routeId, needs] of [[`${MODULE}.rows.save`, options.save ?? goodSave], [`${MODULE}.rows.load`, options.load ?? goodLoad]] as const) {
      await round.agent.afterPromptStep!(meta(), context(''), parent(), { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
    }
    const joined = await round.agent.beforePromptStep!(meta(), context(''), parent(), stepOf(opened, 'fase3-join'), 3);
    const decide = joined.find(item => isPlan(item, 'fase3-decide')) as { step: mls.msg.AIAgentStep } | undefined;
    const next = decide ? await round.agent.beforePromptStep!(meta(), context(''), parent(), decide.step, 4) : [];
    return { round, state: (await readState(PROJECT, MODULE))!, opened, joined, next, before };
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
}

const otherWords = (need: Record<string, unknown>, id: string) => [{ ...need, needId: id, purpose: 'Other words for the same thing' }];
const touchNote = (host: Host): void => {
  const key = l4Key(`${MODULE}/ontology`, 'Note');
  host.files[key].content = host.files[key].content.replace('"text": { "type": "string", "required": true }', '"text": { "type": "string", "required": true }, "extra": { "type": "string" }');
};
const touchKeep = (host: Host): void => {
  const key = l4Key(MODULE, 'rules');
  host.files[key].content = host.files[key].content.replace('Keep the code', 'Keep the code, trimmed');
};

void test('d1_476 s2: the answer comes back the same and nothing the route uses directly changed: the earlier answer stays, whole (needId and words included)', async () => {
  const run = await l4Round({ mutate: touchNote, load: otherWords(goodLoad[0], 'listAgain'), save: otherWords(goodSave[0], 'saveAgain') });
  for (const row of run.state.routes) {
    const old = run.before.routes.find(item => item.routeId === row.routeId)!;
    assert.deepEqual(row.needs, old.needs, `${row.routeId}: byte for byte the earlier answer`);
    assert.equal(row.settle?.keep, 'prior');
    assert.equal(row.settle?.before, 'copy');
    assert.deepEqual(row.settle?.directChanges, []);
    assert.equal(row.l4Revision, 'rev2');
  }
  // The decision holds, with no model call, and nothing asks the use cases again.
  assert.equal(run.next.some(item => item.type === 'prompt_ready'), false);
  assert.equal(run.next.some(item => isPlan(item, 'fase3-usecase')), false);
});

const BAD_NEED = [{ needId: 'save', purpose: 'Drop this', params: [], wants: ['missing.field'], writes: false, rules: ['missing'], interpretations: [], paging: null }];

function planIdOf(item: mls.msg.AgentIntent): string {
  return (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId ?? '';
}

function unitStatus(host: { files: Record<string, StoredFile> }, shortName: string): string {
  const key = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName, extension: '.json' });
  return (JSON.parse(host.files[key].content) as { status: string }).status;
}

/** Step 1 of both routes refused, then the repair wave is sent and not yet read. */
async function repairRoutesReady(): Promise<{ host: { files: Record<string, StoredFile> }; agent: ReturnType<typeof createAgent>; fan: mls.msg.AIAgentStep; repairJoin: mls.msg.AIAgentStep }> {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = (opened.find(item => planIdOf(item) === 'fase3-route' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const join = (opened.find(item => planIdOf(item) === 'fase3-join') as { step: mls.msg.AIAgentStep }).step;
  let sent = 2;
  for (const routeId of [`${MODULE}.rows.save`, `${MODULE}.rows.load`]) {
    await agent.beforePromptStep!(meta(), context(''), fan, { stepId: sent } as mls.msg.AIAgentStep, sent, routeId);
    await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: sent, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(BAD_NEED) } as mls.msg.AIAgentStep, sent);
    sent += 1;
  }
  const wave = await agent.beforePromptStep!(meta(), context(''), parent(), join, 3);
  const repairFan = (wave.find(item => planIdOf(item) === 'fase3-route' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const repairJoin = (wave.find(item => planIdOf(item) === 'fase3-join') as { step: mls.msg.AIAgentStep }).step;
  let id = 4;
  for (const routeId of [`${MODULE}.rows.save`, `${MODULE}.rows.load`]) {
    await agent.beforePromptStep!(meta(), context(''), repairFan, { stepId: id } as mls.msg.AIAgentStep, id, routeId);
    id += 1;
  }
  return { host, agent, fan: repairFan, repairJoin };
}

async function readRepairAnswers(round: Awaited<ReturnType<typeof repairRoutesReady>>, needsFor: (routeId: string) => unknown[]): Promise<mls.msg.AgentIntent[]> {
  let last: mls.msg.AgentIntent[] = [];
  for (const routeId of [`${MODULE}.rows.save`, `${MODULE}.rows.load`]) {
    last = await round.agent.afterPromptStep!(meta(), context(''), round.fan, { ...round.fan, stepId: 8, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needsFor(routeId)) } as mls.msg.AIAgentStep, 8);
  }
  return last;
}

void test('d1_477 s1kba: a repair join that runs before the two route answers still ends with those routes accepted, the same as the join that runs after', async () => {
  const needsFor = (routeId: string) => routeId.endsWith('.save') ? goodSave : goodLoad;
  const picture = async (host: { files: Record<string, StoredFile> }) => {
    const state = await readState(PROJECT, MODULE);
    const rows = Object.fromEntries(state!.routes.map(row => [row.routeId, row.status]));
    const files = {
      [`${MODULE}.rows.save`]: unitStatus(host, `${MODULE}.rows.save`.replaceAll('.', '--')),
      [`${MODULE}.rows.load`]: unitStatus(host, `${MODULE}.rows.load`.replaceAll('.', '--')),
    };
    return { rows, files, joinWaited: state?.waves?.joinWaited ?? null };
  };
  const early = await repairRoutesReady();
  const waited = await early.agent.beforePromptStep!(meta(), context(''), early.fan, early.repairJoin, 9);
  assert.equal(waited.some(item => item.type === 'add-step'), false);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, 2);
  const late = await readRepairAnswers(early, needsFor);
  const again = late.find(item => planIdOf(item) === 'fase3-join-again') as { step: mls.msg.AIAgentStep };
  assert.ok(again, JSON.stringify(late).slice(0, 400));
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, undefined);
  await early.agent.beforePromptStep!(meta(), context(''), early.fan, again.step, 10);
  const left = await picture(early.host);

  const normal = await repairRoutesReady();
  const noAgain = await readRepairAnswers(normal, needsFor);
  assert.equal(noAgain.some(item => planIdOf(item) === 'fase3-join-again'), false);
  await normal.agent.beforePromptStep!(meta(), context(''), normal.fan, normal.repairJoin, 9);
  const right = await picture(normal.host);
  assert.deepEqual(left, right);
  assert.deepEqual(left.rows, { [`${MODULE}.rows.save`]: 'accepted', [`${MODULE}.rows.load`]: 'accepted' });
  assert.deepEqual(left.files, left.rows);
});

void test('d1_477 s1kba: a refused route answer that arrives after the join schedules the next wave', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = (opened.find(item => planIdOf(item) === 'fase3-route' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const join = (opened.find(item => planIdOf(item) === 'fase3-join') as { step: mls.msg.AIAgentStep }).step;
  let id = 2;
  for (const routeId of [`${MODULE}.rows.save`, `${MODULE}.rows.load`]) {
    await agent.beforePromptStep!(meta(), context(''), fan, { stepId: id } as mls.msg.AIAgentStep, id, routeId);
    id += 1;
  }
  const waiting = await agent.beforePromptStep!(meta(), context(''), fan, join, 6);
  assert.equal(waiting.some(item => item.type === 'add-step'), false);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, 1);
  const first = await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: 7, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer(BAD_NEED) } as mls.msg.AIAgentStep, 7);
  assert.equal(first.some(item => item.type === 'add-step'), false, 'the other route is still in flight');
  const second = await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: 8, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep, 8);
  const again = second.find(item => planIdOf(item) === 'fase3-join-again') as { step: mls.msg.AIAgentStep };
  assert.ok(again);
  const next = await agent.beforePromptStep!(meta(), context(''), fan, again.step, 9);
  const fanOut = next.find(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args) as { executionMode: { args: string[] } };
  assert.deepEqual(fanOut.executionMode.args, [`${MODULE}.rows.save`]);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.routes.find(row => row.routeId.endsWith('.save'))?.status, 'repair');
  assert.equal(state?.routes.find(row => row.routeId.endsWith('.load'))?.status, 'accepted');
  assert.equal(unitStatus(host, `${MODULE}.rows.save`.replaceAll('.', '--')), 'repair');
  assert.equal(state?.waves?.joinWaited, undefined);
  void host;
});

async function usecasesSentToRepair(stopAtFlight = false): Promise<{ host: { files: Record<string, StoredFile> }; agent: ReturnType<typeof createAgent>; fan: mls.msg.AIAgentStep; repairJoin: mls.msg.AIAgentStep }> {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = (opened.find(item => planIdOf(item) === 'fase3-route' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const join = (opened.find(item => planIdOf(item) === 'fase3-join') as { step: mls.msg.AIAgentStep }).step;
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join, 3);
  const decide = (joined.find(item => planIdOf(item) === 'fase3-decide') as { step: mls.msg.AIAgentStep }).step;
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = (decided.find(item => planIdOf(item) === 'fase3-usecase' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const usecaseJoin = (decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep }).step;
  for (const name of ['listWidgets', 'saveWidget']) await agent.beforePromptStep!(meta(), context(''), usecaseFan, { stepId: 8 } as mls.msg.AIAgentStep, 8, name);
  if (stopAtFlight) return { host, agent, fan: usecaseFan, repairJoin: usecaseJoin };
  for (const name of ['listWidgets', 'saveWidget']) {
    await agent.afterPromptStep!(meta(), context(''), usecaseFan, { ...usecaseFan, stepId: 8, prompt: name, interaction: usecaseAnswer(usecaseBody(name, [])) } as mls.msg.AIAgentStep, 8);
  }
  const wave = await agent.beforePromptStep!(meta(), context(''), usecaseFan, usecaseJoin, 10);
  const repairFan = (wave.find(item => planIdOf(item) === 'fase3-usecase' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const repairJoin = (wave.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep }).step;
  for (const name of ['listWidgets', 'saveWidget']) await agent.beforePromptStep!(meta(), context(''), repairFan, { stepId: 12 } as mls.msg.AIAgentStep, 12, name);
  return { host, agent, fan: repairFan, repairJoin };
}

async function readUsecaseRepair(round: Awaited<ReturnType<typeof usecasesSentToRepair>>, bodyFor: (name: string) => Record<string, unknown>): Promise<mls.msg.AgentIntent[]> {
  let last: mls.msg.AgentIntent[] = [];
  for (const name of ['listWidgets', 'saveWidget']) {
    last = await round.agent.afterPromptStep!(meta(), context(''), round.fan, { ...round.fan, stepId: 13, prompt: name, interaction: usecaseAnswer(bodyFor(name)) } as mls.msg.AIAgentStep, 13);
  }
  return last;
}

void test('d1_477 s1kba: a use-case repair join that runs before the two answers still ends accepted, the same as the join that runs after', async () => {
  const bodyFor = (name: string) => name === 'listWidgets' ? listBody() : saveBody();
  const picture = async (host: { files: Record<string, StoredFile> }) => {
    const state = await readState(PROJECT, MODULE);
    const rows = Object.fromEntries((state!.usecases ?? []).map(row => [row.name, row.status]));
    const files = {
      listWidgets: unitStatus(host, 'usecase-listWidgets'),
      saveWidget: unitStatus(host, 'usecase-saveWidget'),
    };
    return { rows, files, joinWaited: state?.waves?.joinWaited ?? null };
  };
  const early = await usecasesSentToRepair();
  const waited = await early.agent.beforePromptStep!(meta(), context(''), early.fan, early.repairJoin, 14);
  assert.equal(waited.some(item => item.type === 'add-step'), false, JSON.stringify(waited).slice(0, 300));
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, 2);
  const late = await readUsecaseRepair(early, bodyFor);
  const again = late.find(item => planIdOf(item) === 'fase3-usecase-again') as { step: mls.msg.AIAgentStep };
  assert.ok(again, JSON.stringify(late).slice(0, 400));
  await early.agent.beforePromptStep!(meta(), context(''), early.fan, again.step, 15);
  const left = await picture(early.host);

  const normal = await usecasesSentToRepair();
  const noAgain = await readUsecaseRepair(normal, bodyFor);
  assert.equal(noAgain.some(item => planIdOf(item) === 'fase3-usecase-again'), false);
  await normal.agent.beforePromptStep!(meta(), context(''), normal.fan, normal.repairJoin, 14);
  const right = await picture(normal.host);
  assert.deepEqual(left, right);
  assert.deepEqual(left.rows, { listWidgets: 'accepted', saveWidget: 'accepted' });
  assert.deepEqual(left.files, left.rows);
});

void test('d1_477 s1kba: a refused use-case answer that arrives after the join schedules the next wave', async () => {
  const round = await usecasesSentToRepair(true);
  await round.agent.beforePromptStep!(meta(), context(''), round.fan, round.repairJoin, 14);
  const first = await round.agent.afterPromptStep!(meta(), context(''), round.fan, { ...round.fan, stepId: 15, prompt: 'saveWidget', interaction: usecaseAnswer(usecaseBody('saveWidget', [])) } as mls.msg.AIAgentStep, 15);
  assert.equal(first.some(item => item.type === 'add-step'), false);
  const second = await round.agent.afterPromptStep!(meta(), context(''), round.fan, { ...round.fan, stepId: 16, prompt: 'listWidgets', interaction: usecaseAnswer(listBody()) } as mls.msg.AIAgentStep, 16);
  const again = second.find(item => planIdOf(item) === 'fase3-usecase-again') as { step: mls.msg.AIAgentStep };
  assert.ok(again);
  const next = await round.agent.beforePromptStep!(meta(), context(''), round.fan, again.step, 17);
  const fanOut = next.find(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args) as { executionMode: { args: string[] } };
  assert.deepEqual(fanOut.executionMode.args, ['saveWidget']);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.usecases?.find(row => row.name === 'saveWidget')?.status, 'repair');
  assert.equal(unitStatus(round.host, 'usecase-saveWidget'), 'repair');
  assert.equal(state?.usecases?.find(row => row.name === 'listWidgets')?.status, 'accepted');
});

function joinsNamed(intents: mls.msg.AgentIntent[], plan: string): number {
  return intents.filter(item => planIdOf(item) === plan).length;
}

void test('d1_477 s1kba r1: two late route answers schedule one join; the first leaves the mark', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = (opened.find(item => planIdOf(item) === 'fase3-route' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const join = (opened.find(item => planIdOf(item) === 'fase3-join') as { step: mls.msg.AIAgentStep }).step;
  let id = 2;
  for (const routeId of [`${MODULE}.rows.save`, `${MODULE}.rows.load`]) {
    await agent.beforePromptStep!(meta(), context(''), fan, { stepId: id } as mls.msg.AIAgentStep, id, routeId);
    id += 1;
  }
  await agent.beforePromptStep!(meta(), context(''), fan, join, 6);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, 1);
  const first = await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: 7, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.save` }), interaction: answer(BAD_NEED) } as mls.msg.AIAgentStep, 7);
  assert.equal(joinsNamed(first, 'fase3-join-again'), 0);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, 1);
  const second = await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: 8, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId: `${MODULE}.rows.load` }), interaction: answer(goodLoad) } as mls.msg.AIAgentStep, 8);
  assert.equal(joinsNamed([...first, ...second], 'fase3-join-again'), 1);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, undefined);
  void host;
});

void test('d1_477 s1kba r1: two late use-case answers schedule one join; the first leaves the mark', async () => {
  const round = await usecasesSentToRepair(true);
  await round.agent.beforePromptStep!(meta(), context(''), round.fan, round.repairJoin, 14);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, 1);
  const first = await round.agent.afterPromptStep!(meta(), context(''), round.fan, { ...round.fan, stepId: 15, prompt: 'saveWidget', interaction: usecaseAnswer(usecaseBody('saveWidget', [])) } as mls.msg.AIAgentStep, 15);
  assert.equal(joinsNamed(first, 'fase3-usecase-again'), 0);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, 1);
  const second = await round.agent.afterPromptStep!(meta(), context(''), round.fan, { ...round.fan, stepId: 16, prompt: 'listWidgets', interaction: usecaseAnswer(listBody()) } as mls.msg.AIAgentStep, 16);
  assert.equal(joinsNamed([...first, ...second], 'fase3-usecase-again'), 1);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, undefined);
});

/** The join that did not wait: one next step and the closed join. That count is the one from before the mark. */
const JOIN_WITHOUT_MARK = 2;

void test('d1_477 s1kba r1: route answers before the join keep the earlier intent counts and never write the mark', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = (opened.find(item => planIdOf(item) === 'fase3-route' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const join = (opened.find(item => planIdOf(item) === 'fase3-join') as { step: mls.msg.AIAgentStep }).step;
  const children: mls.msg.AgentIntent[][] = [];
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    children.push(await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2));
  }
  for (const child of children) {
    assert.equal(child.length, 1);
    assert.equal(child.some(item => item.type === 'add-step'), false);
  }
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, undefined);
  const joined = await agent.beforePromptStep!(meta(), context(''), fan, join, 4);
  assert.equal(joined.length, JOIN_WITHOUT_MARK);
  assert.equal(joinsNamed(joined, 'fase3-decide'), 1);
  assert.equal(joinsNamed(joined, 'fase3-join-again'), 0);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, undefined);
  void host;
});

void test('d1_477 s1kba r1: use-case answers before the join keep the earlier intent counts and never write the mark', async () => {
  const host = installStudio();
  seedModule(host.files);
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase3`;
  const opened = await agent.beforePromptImplicit!(meta(), context(command), command);
  const fan = (opened.find(item => planIdOf(item) === 'fase3-route' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const join = (opened.find(item => planIdOf(item) === 'fase3-join') as { step: mls.msg.AIAgentStep }).step;
  for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
    await agent.afterPromptStep!(meta(), context(''), fan, { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
  }
  const joined = await agent.beforePromptStep!(meta(), context(''), parent(), join, 3);
  const decide = (joined.find(item => planIdOf(item) === 'fase3-decide') as { step: mls.msg.AIAgentStep }).step;
  const decided = await agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide,
    stepId: 5,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'new', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'new', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 6);
  const usecaseFan = (decided.find(item => planIdOf(item) === 'fase3-usecase' && (item as { step?: { progress?: unknown } }).step?.progress) as { step: mls.msg.AIAgentStep }).step;
  const usecaseJoin = (decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep }).step;
  const children: mls.msg.AgentIntent[][] = [];
  for (const name of ['listWidgets', 'saveWidget']) {
    children.push(await agent.afterPromptStep!(meta(), context(''), usecaseFan, { ...usecaseFan, stepId: 8, prompt: name, interaction: usecaseAnswer(name === 'listWidgets' ? listBody() : saveBody()) } as mls.msg.AIAgentStep, 8));
  }
  for (const child of children) {
    assert.equal(child.length, 1);
    assert.equal(child.some(item => item.type === 'add-step'), false);
  }
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, undefined);
  const closed = await agent.beforePromptStep!(meta(), context(''), usecaseFan, usecaseJoin, 10);
  assert.equal(closed.length, JOIN_WITHOUT_MARK);
  assert.equal(joinsNamed(closed, 'fase3-endpoints'), 1);
  assert.equal(joinsNamed(closed, 'fase3-usecase-again'), 0);
  assert.equal((await readState(PROJECT, MODULE))?.waves?.joinWaited, undefined);
  void host;
});

void test('d1_476 s2: the rule the route cites changed: the new answer enters, with the old needId where the content is the same, and the use cases that cite it are asked again', async () => {
  const run = await l4Round({ mutate: touchKeep, load: otherWords(goodLoad[0], 'listAgain'), save: otherWords(goodSave[0], 'saveAgain') });
  for (const row of run.state.routes) {
    assert.equal(row.settle?.keep, 'new');
    assert.deepEqual(row.settle?.directChanges, ['rule:keep'], `${row.routeId}: the text of the rule it cites`);
    assert.equal(row.settle?.withoutDirectCause, false);
    assert.equal(row.needs?.[0].purpose, 'Other words for the same thing', 'the new answer entered');
    assert.match(row.needs?.[0].needId ?? '', /^(list|save)$/u, 'with the old needId');
  }
  // The use cases cite `keep` in their checks: they are asked again, as an `extend`.
  assert.equal(run.state.usecases?.every(row => row.reason === 'extend' && /direct slice changed: rule:keep/u.test(row.redo ?? '')), true, JSON.stringify(run.state.usecases?.map(row => [row.name, row.reason, row.redo])));
  assert.equal(run.next.some(item => isPlan(item, 'fase3-usecase')), true);
});

void test('d1_476 s2: the content changed and nothing direct did: the new answer enters and the route is marked for reading', async () => {
  const run = await l4Round({ mutate: touchNote, load: [{ ...goodLoad[0], rules: [] }] });
  const load = run.state.routes.find(row => row.routeId.endsWith('.load'))!;
  assert.equal(load.settle?.keep, 'new');
  assert.equal(load.settle?.withoutDirectCause, true);
  assert.deepEqual(load.settle?.changedNeeds, ['list']);
  assert.deepEqual(load.needs?.[0].rules, []);
  // The other route kept its answer.
  assert.equal(run.state.routes.find(row => row.routeId.endsWith('.save'))?.settle?.keep, 'prior');
});

void test('d1_476 s1: the revision of the answers has no copy on the disk: the slice recorded with the answer decides; a name it has no record of counts as changed', async () => {
  // Nothing of the L4 that the routes use changed: the answers stay, with the slice recorded as the before.
  const same = await l4Round({ mutate: touchNote, copy: false });
  for (const row of same.state.routes) {
    assert.equal(row.settle?.before, 'recorded');
    assert.equal(row.settle?.keep, 'prior');
  }
  // A rule they cite changed: the recorded hash is not the one of now.
  const rule = await l4Round({ mutate: touchKeep, copy: false });
  for (const row of rule.state.routes) {
    assert.equal(row.settle?.before, 'recorded');
    assert.deepEqual(row.settle?.directChanges, ['rule:keep']);
    assert.equal(row.settle?.keep, 'new');
  }
  // A name that only the new answer cites has no record: it counts as changed.
  const unseen = await l4Round({ mutate: touchNote, copy: false, load: [{ ...goodLoad[0], interpretations: [{ reading: 'r', basedOn: ['unused'] }] }] });
  assert.deepEqual(unseen.state.routes.find(row => row.routeId.endsWith('.load'))?.settle?.directChanges, ['rule:unused']);
});

void test('d1_476 s2: the round records the L4 revision, and a route with a gap always receives the new answer', async () => {
  const run = await l4Round({ mutate: touchNote, load: goodLoad, save: goodSave });
  assert.equal(run.before.l4Revision, 'rev1');
  assert.equal(run.state.l4Revision, 'rev2');
  assert.equal(run.state.fromL4Revision, 'rev1');
  assert.ok(Object.keys(run.state.routes[0].slice ?? {}).length > 0, 'the direct slice is recorded with the answer');
});

/** d1_477 s1g: the accepted save need receives the record version. The content hash counts `from`, so the basis is rewritten to the same need. */
const VERSION_PARAM = { name: 'version', type: 'number', from: 'input.code' };

function plantVersionOnAcceptedSave(host: Host, withConflict: boolean): void {
  const state = JSON.parse(host.files[stateFileKey].content) as {
    routes: Array<{ routeId: string; needs?: Array<{ needId: string; params: unknown[]; wants: string[]; writes: boolean; rules: string[]; computed?: Array<{ leaf: string; rules: string[]; from: string[] }> }> }>;
    decision?: { basis?: Record<string, string> };
  };
  const save = state.routes.find(row => row.routeId.endsWith('.save'));
  const need = save?.needs?.[0];
  assert.ok(save && need, 'the accepted save need is on disk');
  need.params = [...need.params, VERSION_PARAM];
  if (state.decision?.basis) {
    state.decision.basis[`${save.routeId}\n${need.needId}`] = needContent({
      params: need.params as Array<{ name: string; type: string; from: string }>,
      wants: need.wants,
      writes: need.writes,
      rules: need.rules,
      paging: null,
      computed: need.computed,
    });
  }
  host.files[stateFileKey].content = `${JSON.stringify(state)}\n`;
  const unitKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName: 'usecase-saveWidget', extension: '.json' });
  const unit = JSON.parse(host.files[unitKey].content) as { def?: { checks: unknown[]; input: Record<string, unknown>; serves: Array<{ args: Record<string, string> }> } };
  assert.ok(unit.def, 'the accepted use case is on disk');
  // The accepted def already receives the parameter. Only the 409 check is what the new rule adds.
  unit.def.input = { ...unit.def.input, version: { type: 'number', required: true } };
  unit.def.serves[0].args = { ...unit.def.serves[0].args, version: 'version' };
  if (withConflict) unit.def.checks = [...unit.def.checks, { when: 'the version read is not the one received', error: 409 }];
  host.files[unitKey].content = `${JSON.stringify(unit)}\n`;
}

const saveWithVersion = [{ ...goodSave[0], params: [...goodSave[0].params, VERSION_PARAM] }];

void test('d1_477 s1g: a kept use case that writes and receives version, without a 409, is asked again', async () => {
  const run = await l4Round({
    sameRevision: true,
    save: saveWithVersion,
    mutate: host => {
      touchNote(host);
      plantVersionOnAcceptedSave(host, false);
    },
  });
  const save = run.state.usecases?.find(row => row.name === 'saveWidget');
  assert.match(save?.redo ?? '', /^no longer passes the conference:.*\b409\b/u, JSON.stringify(run.state.usecases?.map(row => [row.name, row.reason, row.redo])));
  assert.equal(save?.reason, 'extend');
  const fan = run.next.find(item => isPlan(item, 'fase3-usecase') && (item as { executionMode?: { args?: string[] } }).executionMode) as { executionMode?: { args?: string[] } } | undefined;
  assert.ok(fan?.executionMode?.args?.includes('saveWidget'), JSON.stringify(run.next.map(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId)));
});

void test('d1_477 s1g: the same kept use case with a 409 and a read of the entity stays, with no call', async () => {
  const run = await l4Round({
    sameRevision: true,
    save: saveWithVersion,
    mutate: host => {
      touchNote(host);
      plantVersionOnAcceptedSave(host, true);
    },
  });
  const save = run.state.usecases?.find(row => row.name === 'saveWidget');
  assert.equal(save?.carried, true, JSON.stringify(save));
  assert.equal(save?.redo, undefined);
  assert.equal(run.next.some(item => isPlan(item, 'fase3-usecase')), false, 'the kept use case is not asked');
  assert.equal(run.next.some(item => item.type === 'prompt_ready'), false);
});

void test('d1_476 s2: a use case kept that no longer passes the conference of now (a port function that left) is asked again as an extend', async () => {
  // Same L4 revision: only the port changed. The routes are asked again (the port is in their key) and come back the same.
  const run = await l4Round({
    sameRevision: true,
    mutate: host => {
      const key = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'WidgetPort', extension: '.defs.ts' });
      host.files[key].content = host.files[key].content.replaceAll('loadById', 'loadOther');
    },
  });
  assert.equal(run.state.routes.every(row => row.settle?.keep === 'prior'), true);
  const redone = (run.state.usecases ?? []).filter(row => /no longer passes the conference/u.test(row.redo ?? ''));
  assert.ok(redone.length > 0, JSON.stringify(run.state.usecases?.map(row => [row.name, row.reason, row.redo])));
  assert.equal(run.next.some(item => isPlan(item, 'fase3-usecase')), true);
});

void test('d1_476 s2: keep=<route> gives the earlier answer back, explicit and recorded, and refuses a route with none', async () => {
  const run = await l4Round({ mutate: touchNote, load: [{ ...goodLoad[0], rules: [] }] });
  const load = run.state.routes.find(row => row.routeId.endsWith('.load'))!;
  assert.equal(load.settle?.withoutDirectCause, true);
  const command = `${run.round.command} keep=${MODULE}.rows.load`;
  // Nothing was asked in the round before this one: the state is the one the reading was done on.
  const out = await run.round.agent.beforePromptImplicit!(meta(), context(command), command);
  const state = await readState(PROJECT, MODULE);
  const kept = state!.routes.find(row => row.routeId.endsWith('.load'))!;
  const old = run.before.routes.find(row => row.routeId.endsWith('.load'))!;
  assert.deepEqual(kept.needs, old.needs, 'the earlier answer is the answer again');
  assert.equal(kept.settle?.explicit, true);
  assert.equal(out.some(item => item.type === 'prompt_ready'), false);
  const none = await run.round.agent.beforePromptImplicit!(meta(), context(`${run.round.command} keep=${MODULE}.rows.nothing`), `${run.round.command} keep=${MODULE}.rows.nothing`);
  assert.match(JSON.stringify(none), /no earlier answer of that route is kept/);
});

// ---- d1_476 s2b: the names the model cites are no change of the L4; the form of the contract is direct ----

const contractKey = (): string => fileKey({ project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'rows', extension: '.defs.ts' });
const editContract = (from: string, to: string) => (host: Host): void => {
  assert.ok(host.files[contractKey()].content.includes(from), `the contract has ${from}`);
  host.files[contractKey()].content = host.files[contractKey()].content.replace(from, to);
};
const touchUnused = (host: Host): void => {
  const key = l4Key(MODULE, 'rules');
  host.files[key].content = host.files[key].content.replace('A rule nobody cites', 'A rule that somebody will cite now');
};
const citesUnused = (need: Record<string, unknown>) => [{ ...need, interpretations: [{ reading: 'a reading that cites another name', basedOn: ['SomePort.read', 'unused'] }] }];

void test('d1_476 s2b: the same content with readings that cite other names, and the same L4: the earlier answer stays', async () => {
  const run = await l4Round({ mutate: touchNote, load: citesUnused(goodLoad[0]), save: citesUnused(goodSave[0]) });
  for (const row of run.state.routes) {
    assert.equal(row.settle?.before, 'copy');
    assert.deepEqual(row.settle?.directChanges, [], `${row.routeId}: the name the model cites now is no change`);
    assert.equal(row.settle?.keep, 'prior');
    assert.deepEqual(row.needs, run.before.routes.find(item => item.routeId === row.routeId)?.needs);
  }
});

void test('d1_476 s2b: a name that only the new answer cites and that changed in the L4: the new answer enters', async () => {
  const run = await l4Round({ mutate: touchUnused, load: citesUnused(goodLoad[0]) });
  const load = run.state.routes.find(row => row.routeId.endsWith('.load'))!;
  assert.deepEqual(load.settle?.directChanges, ['rule:unused']);
  assert.equal(load.settle?.keep, 'new');
  // The save route does not cite it: it stays.
  assert.equal(run.state.routes.find(row => row.routeId.endsWith('.save'))?.settle?.keep, 'prior');
});

void test('d1_476 s2b: the type of a parameter changes: the new answer enters and the use case that serves it is asked again', async () => {
  const run = await l4Round({ mutate: editContract('input: { code: string };', 'input: { code: number };') });
  const save = run.state.routes.find(row => row.routeId.endsWith('.save'))!;
  assert.equal(save.settle?.contract, 'changed');
  assert.deepEqual(save.settle?.directChanges, ['contract:shape']);
  assert.equal(save.settle?.keep, 'new');
  assert.equal(run.state.routes.find(row => row.routeId.endsWith('.load'))?.reason, 'kept', 'the other route has the same form and the same key: it is not even asked');
  const saveWidget = run.state.usecases?.find(row => row.name === 'saveWidget');
  assert.equal(saveWidget?.reason, 'extend');
  assert.match(saveWidget?.redo ?? '', /contract:alpha\.rows\.save/);
  const listWidgets = run.state.usecases?.find(row => row.name === 'listWidgets');
  assert.equal(listWidgets?.redo, undefined, 'a use case of a route that did not change is not asked again');
  assert.equal(listWidgets?.carried, true);
});

void test('d1_476 s2b: a field of the output turns optional (an interface of the contract): the routes that name it are new, and their use cases are asked again', async () => {
  const run = await l4Round({ mutate: editContract('  id: string;\n}', '  id?: string;\n}') });
  for (const row of run.state.routes) {
    assert.equal(row.settle?.contract, 'changed', row.routeId);
    assert.equal(row.settle?.keep, 'new');
  }
  assert.equal(run.state.usecases?.every(row => row.reason === 'extend'), true);
});

void test('d1_476 s2b: only the comment of the contract changed: the answer stays, and the row says the text of the contract changed', async () => {
  const run = await l4Round({ mutate: editContract('Purpose: Save a widget.', 'Purpose: Save a widget, and say so.') });
  const save = run.state.routes.find(row => row.routeId.endsWith('.save'))!;
  assert.equal(save.settle?.contract, 'same');
  assert.equal(save.settle?.contractText, true);
  assert.deepEqual(save.settle?.directChanges, []);
  assert.equal(save.settle?.keep, 'prior');
  assert.equal(run.next.some(item => isPlan(item, 'fase3-usecase')), false);
});

// ---- d1_476 s3: the decision is asked only for the needs that are new or changed ----

void test('d1_476 s3: a need changed: the package of the decision carries that need only, the use cases of the disk are the existing ones, and the decision of the others stays', async () => {
  const run = await l4Round({ mutate: touchNote, load: [{ ...goodLoad[0], rules: [] }] });
  const prompt = (run.next.find(item => item.type === 'prompt_ready') as { humanPrompt?: string } | undefined)?.humanPrompt ?? '';
  assert.match(prompt, /List widgets/, 'the need that changed');
  const needs = prompt.split('# Gaps')[0];
  assert.doesNotMatch(needs, /"needId":"save"/, 'the need that did not change is not asked again');
  assert.match(prompt, /listWidgets/);
  assert.match(prompt, /saveWidget/, 'the use cases of the disk are in the package as the existing ones');
  assert.equal(run.state.reopen?.keys.length, 1);
  assert.equal(run.state.decision?.status, 'accepted');
  const kept = run.state.decision?.decisions.find(item => item.endpoint.endsWith('.save'));
  // The model answers for the one need: extend the use case that exists.
  const decide = run.joined.find(item => isPlan(item, 'fase3-decide')) as { step: mls.msg.AIAgentStep };
  const decided = await run.round.agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 9,
    interaction: decisionAnswer([{ endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'extend', usecase: 'listWidgets' }]),
  } as mls.msg.AIAgentStep, 10);
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.reopen, undefined);
  assert.deepEqual(state?.decision?.decisions.find(item => item.endpoint.endsWith('.save')), kept, 'the decision of the need that did not change is the one it had');
  assert.equal(state?.decision?.decisions.find(item => item.endpoint.endsWith('.load'))?.kind, 'extend');
  // Only the use case of the need asked again is asked; the other stays.
  const fan = decided.find(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args) as { executionMode: { args: string[] } };
  assert.deepEqual(fan.executionMode.args, ['listWidgets']);
});

void test('d1_476 s3: a need that is new, with use cases already on the disk: one need in the package', async () => {
  const run = await l4Round({ mutate: touchNote, load: [{ ...goodLoad[0], needId: 'listTwo', rules: [] }, { ...goodLoad[0], needId: 'listOne' }] });
  // The need that matches the old content takes the old id; the one with another content is asked.
  const prompt = (run.next.find(item => item.type === 'prompt_ready') as { humanPrompt?: string } | undefined)?.humanPrompt ?? '';
  assert.doesNotMatch(prompt.split('# Gaps')[0], /"needId":"save"/);
  assert.ok(run.state.reopen && run.state.reopen.keys.length >= 1);
});

// ---- d1_476 s4: a reuse that closes ----

function setServes(host: Host, name: string, serves: unknown[]): void {
  const key = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: name, extension: '.defs.ts' });
  const text = host.files[key].content;
  const start = text.indexOf('= ') + 2;
  const end = text.indexOf(' as const', start);
  const def = JSON.parse(text.slice(start, end)) as Record<string, unknown>;
  def.serves = serves;
  host.files[key].content = `${text.slice(0, start)}${JSON.stringify(def, null, 2)}${text.slice(end)}`;
}

async function redecideRound(round: Awaited<ReturnType<typeof wholeRound>>): Promise<{ decide: mls.msg.AIAgentStep; intents: mls.msg.AgentIntent[] }> {
  const command = `${round.command} redecide`;
  const intents = await round.agent.beforePromptImplicit!(meta(), context(command), command);
  const decide = stepOf(intents, 'fase3-decide');
  return { decide, intents };
}

void test('d1_476 s4: a reuse of a use case that serves the need needs no call, and the routes close ready', async () => {
  const round = await wholeRound();
  const { decide } = await redecideRound(round);
  const asked = await round.agent.beforePromptStep!(meta(), context(''), parent(), decide, 20);
  assert.equal(asked.some(item => item.type === 'prompt_ready'), true);
  const decided = await round.agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide,
    stepId: 21,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'reuse', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'reuse', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 22);
  assert.equal(decided.some(item => (item as { executionMode?: unknown }).executionMode), false, 'no use case is asked');
  const endpoints = stepOf(decided, 'fase3-endpoints');
  const closed = await round.agent.beforePromptStep!(meta(), context(''), parent(), endpoints, 23);
  assert.equal((closed.find(item => item.type === 'update-status') as { status: string }).status, 'completed', JSON.stringify([(closed.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg.slice(0, 400), (await readState(PROJECT, MODULE))?.routes.map(r => r.errors)]));
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.routes.every(row => row.ready), true);
  assert.equal(state?.usecases?.every(row => row.status === 'kept'), true);
});

void test('d1_476 s4: a reuse outside the serves of the use case becomes an extend: one call, the serves it had are kept, and the routes close ready', async () => {
  const round = await wholeRound();
  // The use case exists and serves another endpoint, not this need.
  setServes(round.host, 'saveWidget', [{ endpoint: `${MODULE}.rows.other`, needId: 'old', args: { code: 'code' } }]);
  const { decide } = await redecideRound(round);
  await round.agent.beforePromptStep!(meta(), context(''), parent(), decide, 20);
  const decided = await round.agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide,
    stepId: 21,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'reuse', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'reuse', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 22);
  const fan = decided.find(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args) as { executionMode: { args: string[] }; step: mls.msg.AIAgentStep };
  assert.deepEqual(fan.executionMode.args, ['saveWidget'], 'only the use case that does not serve the need is asked');
  const row = (await readState(PROJECT, MODULE))?.usecases?.find(item => item.name === 'saveWidget');
  assert.equal(row?.reason, 'extend');
  assert.match(row?.redo ?? '', /reuse outside its serves/);
  const asked = await round.agent.beforePromptStep!(meta(), context(''), parent(), fan.step, 24, 'saveWidget');
  assert.equal(asked.some(item => item.type === 'prompt_ready'), true, 'one call');
  await round.agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: 24, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, usecase: 'saveWidget' }), interaction: usecaseAnswer({ ...saveBody(), serves: [...(saveBody().serves as unknown[]), { endpoint: `${MODULE}.rows.other`, needId: 'old', args: { code: 'code' } }] }) } as mls.msg.AIAgentStep, 25);
  const usecaseJoin = decided.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
  const closed = await round.agent.beforePromptStep!(meta(), context(''), parent(), usecaseJoin.step, 26);
  const endpoints = stepOf(closed, 'fase3-endpoints');
  const ready = await round.agent.beforePromptStep!(meta(), context(''), parent(), endpoints, 27);
  assert.equal((ready.find(item => item.type === 'update-status') as { status: string }).status, 'completed', JSON.stringify((await readState(PROJECT, MODULE))?.routes.map(r => [r.routeId, r.status, r.errors])));
  assert.equal((await readState(PROJECT, MODULE))?.routes.every(r => r.ready), true);
  const key = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'saveWidget', extension: '.defs.ts' });
  assert.match(round.host.files[key].content, /alpha\.rows\.other/, 'the serves it had are kept');
  assert.match(round.host.files[key].content, /alpha\.rows\.save/, 'and the one of this need is written');
});

// ---- d1_476 s4b: the next round with no change asks nothing, in a module from zero, after an extend, and for an answer saved before the records ----

const idle = (items: mls.msg.AgentIntent[]): boolean => !items.some(item => item.type === 'prompt_ready' || (item as { executionMode?: unknown }).executionMode !== undefined || isPlan(item, 'fase3-decide') || isPlan(item, 'fase3-route') || isPlan(item, 'fase3-usecase'));
const planIds = (items: mls.msg.AgentIntent[]): string => JSON.stringify(items.map(item => (item as { step?: { planning?: { planId?: string } } }).step?.planning?.planId ?? item.type));
const unitKey = (shortName: string): string => fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/fase3`, shortName, extension: '.json' });

void test('d1_476 s4b: a module from zero: every route and use case accepted is recorded with the form of the contract and the slice, and the next round with no change asks nothing', async () => {
  const round = await wholeRound();
  const state = (await readState(PROJECT, MODULE))!;
  for (const row of state.routes) {
    assert.ok(row.shape, `${row.routeId}: the form of the contract`);
    assert.ok(Object.keys(row.slice ?? {}).length > 0, `${row.routeId}: the slice`);
    assert.equal(row.l4Revision, 'rev-test');
  }
  for (const name of ['listWidgets', 'saveWidget']) {
    const unit = JSON.parse(round.host.files[unitKey(`usecase-${name}`)].content) as { slice?: Record<string, string>; shapes?: Record<string, string> };
    assert.ok(Object.keys(unit.slice ?? {}).length > 0, `${name}: the slice`);
    assert.deepEqual(Object.keys(unit.shapes ?? {}), [name === 'listWidgets' ? `${MODULE}.rows.load` : `${MODULE}.rows.save`], `${name}: the form of the contract of each route it serves`);
  }
  const again = await round.agent.beforePromptImplicit!(meta(), context(round.command), round.command);
  assert.equal(idle(again), true, planIds(again));
});

async function finishUsecases(run: L4Round): Promise<void> {
  const fan = run.next.find(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args) as { executionMode: { args: string[] }; step: mls.msg.AIAgentStep };
  let id = 40;
  for (const name of fan.executionMode.args) {
    await run.round.agent.beforePromptStep!(meta(), context(''), fan.step, { stepId: id } as mls.msg.AIAgentStep, id, name);
    await run.round.agent.afterPromptStep!(meta(), context(''), parent(), { ...fan.step, stepId: id, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, usecase: name }), interaction: usecaseAnswer(name === 'saveWidget' ? saveBody() : listBody()) } as mls.msg.AIAgentStep, id);
    id += 1;
  }
  const usecaseJoin = run.next.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
  const closed = await run.round.agent.beforePromptStep!(meta(), context(''), parent(), usecaseJoin.step, 60);
  await run.round.agent.beforePromptStep!(meta(), context(''), parent(), stepOf(closed, 'fase3-endpoints'), 61);
}

void test('d1_476 s4b: after the use case is asked again (an extend) and accepted, the next round with no change does not ask it again', async () => {
  const run = await l4Round({ mutate: editContract('input: { code: string };', 'input: { code: number };') });
  assert.match(run.state.usecases?.find(row => row.name === 'saveWidget')?.redo ?? '', /contract:alpha\.rows\.save/);
  await finishUsecases(run);
  // The next round: the same L4 (the revision of the round before), the same contract. Nothing is asked.
  useRevisionReader(async () => 'rev2');
  try {
    const again = await run.round.agent.beforePromptImplicit!(meta(), context(run.round.command), run.round.command);
    assert.equal(idle(again), true, planIds(again));
    const state = await readState(PROJECT, MODULE);
    assert.equal(state?.usecases?.every(row => !row.redo), true, JSON.stringify(state?.usecases?.map(row => [row.name, row.redo])));
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});

/** The state as an earlier version saved it: the key in the old format (without the form of the contract), and no slice, form or revision. */
async function asSavedBefore(round: Awaited<ReturnType<typeof wholeRound>>): Promise<void> {
  const inventory = await readInventoryFromStor(PROJECT, MODULE);
  const state = JSON.parse(round.host.files[stateFileKey].content) as { l4Revision?: string; routes: Array<{ routeId: string; key: string; slice?: unknown; shape?: unknown; l4Revision?: string }> };
  delete state.l4Revision;
  for (const row of state.routes) {
    const item = inventory.routes.find(entry => entry.routeId === row.routeId)!;
    row.key = `${packageHash(contractSliceLegacy(item))}:${row.key.split(':')[1]}`;
    delete row.slice;
    delete row.shape;
    delete row.l4Revision;
  }
  round.host.files[stateFileKey].content = `${JSON.stringify(state)}\n`;
  for (const file of Object.values(round.host.files)) {
    if (!file.folder.endsWith('pipeline/agentDefsL1/fase3') || file.status === 'deleted') continue;
    const unit = JSON.parse(file.content) as Record<string, unknown>;
    for (const field of ['slice', 'shape', 'shapes', 'l4Revision', 'settled', 'served', 'prior']) delete unit[field];
    file.content = `${JSON.stringify(unit)}\n`;
  }
}

void test('d1_476 s4b: an answer saved before the form was in the key: the same contract and the same L4 is kept without a question, and the form, the slice and the new key are recorded', async () => {
  const round = await wholeRound();
  await asSavedBefore(round);
  const again = await round.agent.beforePromptImplicit!(meta(), context(round.command), round.command);
  assert.equal(idle(again), true, planIds(again));
  const state = (await readState(PROJECT, MODULE))!;
  for (const row of state.routes) {
    assert.equal(row.reason, 'kept');
    assert.ok(row.shape && Object.keys(row.slice ?? {}).length > 0, `${row.routeId}: recorded`);
  }
  // The use cases have no record either: they are kept (the revision is the same) and recorded.
  assert.equal(state.usecases?.every(row => !row.redo), true, JSON.stringify(state.usecases?.map(row => [row.name, row.redo])));
  assert.ok(JSON.parse(round.host.files[unitKey('usecase-saveWidget')].content).slice, 'the use case is recorded too');
});

void test('d1_476 s4b: an answer saved before the form was in the key, the contract the same and the L4 changed: the route is asked and the contract counts as the same', async () => {
  const round = await wholeRound();
  await asSavedBefore(round);
  touchKeep(round.host);
  useRevisionReader(async () => 'rev3');
  try {
    const command = `${round.command} calls=20`;
    const opened = await round.agent.beforePromptImplicit!(meta(), context(command), command);
    assert.equal(opened.some(item => isPlan(item, 'fase3-route')), true, 'the L4 changed: the routes are asked');
    const unit = JSON.parse(round.host.files[unitKey(`${MODULE}.rows.save`.replaceAll('.', '--'))].content) as { prior?: { shape?: string } };
    assert.ok(unit.prior?.shape, 'the contract is the same in the old format: the form of now is the form of before');
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});

void test('d1_476 s4b: the decision of the needs asked again fails twice: the decision of the other needs stays', async () => {
  const run = await l4Round({ mutate: touchNote, load: [{ ...goodLoad[0], rules: [] }] });
  const decide = run.joined.find(item => isPlan(item, 'fase3-decide')) as { step: mls.msg.AIAgentStep };
  const kept = run.state.decision?.decisions.find(item => item.endpoint.endsWith('.save'));
  assert.ok(kept);
  const wrong = decisionAnswer([{ endpoint: `${MODULE}.rows.load`, needId: 'nothing', kind: 'extend', usecase: 'listWidgets' }]);
  const first = await run.round.agent.afterPromptStep!(meta(), context(''), parent(), { ...decide.step, stepId: 9, interaction: wrong } as mls.msg.AIAgentStep, 10);
  assert.match(JSON.stringify(first), /repair/);
  const second = await run.round.agent.afterPromptStep!(meta(), context(''), parent(), { ...decide.step, stepId: 11, interaction: wrong } as mls.msg.AIAgentStep, 12);
  assert.equal((second.find(item => item.type === 'update-status') as { status: string }).status, 'failed');
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.decision?.status, 'accepted');
  assert.deepEqual(state?.decision?.decisions.find(item => item.endpoint.endsWith('.save')), kept, 'the decision of the need that did not change is there');
  assert.match(state?.stopped ?? '', /decision refused for the needs asked again/);
});

// ---- d1_476 s4c: with a cap, the round counts what it would ask before it writes anything ----

void test('d1_476 s4c: another revision and no copy of it, calls=0: no unit is changed, nothing is opened, and the reason lists the use cases it would ask again', async () => {
  const round = await wholeRound();
  // The state as an earlier version saved it (the Frota today): no slice, form or revision recorded with the use cases.
  await asSavedBefore(round);
  const units = Object.fromEntries(['listWidgets', 'saveWidget'].map(name => [name, round.host.files[unitKey(`usecase-${name}`)].content]));
  useRevisionReader(async () => 'revX');
  try {
    const command = `${round.command} calls=0`;
    const out = await round.agent.beforePromptImplicit!(meta(), context(command), command);
    assert.equal(idle(out), true, planIds(out));
    for (const [name, content] of Object.entries(units)) assert.equal(round.host.files[unitKey(`usecase-${name}`)].content, content, `${name}: the unit is as it was`);
    const state = await readState(PROJECT, MODULE);
    assert.match(state?.stopped ?? '', /call cap reached: step 3 \(listWidgets, saveWidget\) needs 2 model calls \(cap 0/);
    assert.match(state?.stopped ?? '', /nothing was changed/);
    assert.equal(state?.active, false);
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});

void test('d1_476 s4c: a round that stops before step 4 does not rewrite the def of a route with a gap (the one closed by step 4 stays on the disk)', async () => {
  const round = await wholeRound(goodLoad, L4_GAP);
  const endpoint = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: 'rows', extension: '.defs.ts' });
  const closed = round.host.files[endpoint].content;
  assert.match(closed, /MODULE_DEFINITION_MISSING/);
  await asSavedBefore(round);
  useRevisionReader(async () => 'revX');
  try {
    const command = `${round.command} calls=0`;
    await round.agent.beforePromptImplicit!(meta(), context(command), command);
    assert.equal(round.host.files[endpoint].content, closed, 'the def of the route with a gap is the one step 4 closed');
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});


// ---- d1_476 s5: the notes of the round, the names of the L4 and the dry ----

void test('d1_476 s5: the names of the L4 are the ones of the files the inventory reads: a name only in tobe/, or in another module with the same prefix, is missing', async () => {
  const run = await wholeRound(goodLoad, L4_GAP, '', host => {
    seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/tobe`, shortName: 'candidate', extension: '.defs.ts' }, 'export const definition = { "overdue": "a name only in the candidate" } as const;\n');
    seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}Other`, shortName: 'rules', extension: '.defs.ts' }, 'export const definition = { "overdue": "a name of another module" } as const;\n');
    seed(host.files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'improve', extension: '.defs.ts' }, 'export const improve = { "overdue": "a name only in the Improve" } as const;\n');
  });
  const load = (await readState(PROJECT, MODULE))!.routes.find(row => row.routeId.endsWith('.load'))!;
  assert.equal(load.unavailable?.message, 'This route cannot answer: the module definition is missing overdue.');
  void run;
});

void test('d1_476 s5: the notes say what the round could not tell, and what the phase 3 did not look at', async () => {
  const run = await l4Round({
    savedBefore: true,
    copy: false,
    mutate: host => {
      touchNote(host);
      // journeys and module.defs are not read by the phase 3: they changed between the copy and now.
      seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/journeys`, shortName: 'workOnIt', extension: '.defs.ts' }, 'export const definition = { "step": "now" } as const;\n');
    },
  });
  await finishUsecases(run);
  const state = (await readState(PROJECT, MODULE))!;
  assert.match((state.notes ?? []).join('\n'), /no copy of the L4 of rev1 and no slice recorded: 2 routes counted everything as changed/);
  assert.match(reportText(state), /no copy of the L4 of rev1/);
  // With the copy: the files outside the phase 3 that changed are listed, and the ones that did not are not.
  const withCopy = await l4Round({
    savedBefore: true,
    mutate: host => {
      seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pipeline/releases/rev1/l4/journeys`, shortName: 'workOnIt', extension: '.defs.ts' }, 'export const definition = { "step": "before" } as const;\n');
      seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pipeline/releases/rev1/l4/journeys`, shortName: 'same', extension: '.defs.ts' }, 'export const definition = { "step": "same" } as const;\n');
      seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/journeys`, shortName: 'workOnIt', extension: '.defs.ts' }, 'export const definition = { "step": "now" } as const;\n');
      seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/journeys`, shortName: 'same', extension: '.defs.ts' }, 'export const definition = { "step": "same" } as const;\n');
      touchNote(host);
    },
  });
  // Nothing is asked again here: step 4 follows the decision.
  assert.equal(withCopy.next.some(item => isPlan(item, 'fase3-usecase') && (item as { executionMode?: unknown }).executionMode !== undefined), false);
  await withCopy.round.agent.beforePromptStep!(meta(), context(''), parent(), stepOf(withCopy.next, 'fase3-endpoints'), 70);
  const notes = ((await readState(PROJECT, MODULE))!.notes ?? []).join('\n');
  assert.match(notes, /not looked at by the phase 3 \(changed in the L4\): journeys\/workOnIt\.defs\.ts$/m);
  assert.doesNotMatch(notes, /journeys\/same/);
});

void test('d1_476 s5: the dry says what the round would read of the L4: the revision, the copy, the direct slice of each route and what would happen to each use case', async () => {
  const round = await wholeRound();
  seedCopy(round.host, 'rev-test');
  touchKeep(round.host);
  useRevisionReader(async () => 'rev9');
  try {
    const dry = await round.agent.beforePromptImplicit!(meta(), context(`${round.command} dry`), `${round.command} dry`);
    const text = JSON.stringify(dry).replaceAll('\\n', '\n');
    assert.match(text, /L4 revision of now: rev9; the answers kept were given on: rev-test/);
    assert.match(text, /copy of the L4 of rev-test: found/);
    assert.match(text, /direct slice of alpha\.rows\.save: changed \(rule:keep\)/);
    assert.match(text, /use case saveWidget: would be asked again \(extend\): direct slice changed: rule:keep/);
    assert.equal(dry.some(item => item.type === 'prompt_ready'), false);
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});

void test('d1_476 s6b: a round in two parts: the first part reports the notes, and the second keeps them (the revision of before is the one of the first part)', async () => {
  useRevisionReader(async () => 'rev1');
  try {
    const round = await wholeRound();
    seedCopy(round.host, 'rev1');
    seed(round.host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pipeline/releases/rev1/l4/journeys`, shortName: 'workOnIt', extension: '.defs.ts' }, 'export const definition = { "step": "before" } as const;\n');
    seed(round.host.files, { project: PROJECT, level: 4, folder: `${MODULE}/journeys`, shortName: 'workOnIt', extension: '.defs.ts' }, 'export const definition = { "step": "now" } as const;\n');
    touchKeep(round.host);
    useRevisionReader(async () => 'rev2');
    // First part: until=needs. Every route is asked, the report is read, and nothing but step 1 runs.
    const first = `${round.command} until=needs calls=20`;
    const opened = await round.agent.beforePromptImplicit!(meta(), context(first), first);
    const fan = stepOf(opened, 'fase3-route');
    for (const [routeId, needs] of [[`${MODULE}.rows.save`, goodSave], [`${MODULE}.rows.load`, goodLoad]] as const) {
      await round.agent.afterPromptStep!(meta(), context(''), parent(), { ...fan, stepId: 2, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, routeId }), interaction: answer(needs) } as mls.msg.AIAgentStep, 2);
    }
    const joined = await round.agent.beforePromptStep!(meta(), context(''), parent(), stepOf(opened, 'fase3-join'), 3);
    assert.equal(joined.some(item => isPlan(item, 'fase3-decide')), false, 'nothing but step 1');
    const report = (joined.find(item => item.type === 'update-status') as { traceMsg: string }).traceMsg;
    assert.match(report, /not looked at by the phase 3 \(changed in the L4\): journeys\/workOnIt\.defs\.ts/);
    assert.match(report, /new answer entered: same content; direct slice changed: rule:keep/);
    // Second part: the same revision, the routes already answered. The note of the first part is still there at the end.
    const second = `${round.command} calls=20`;
    const resumed = await round.agent.beforePromptImplicit!(meta(), context(second), second);
    const state = (await readState(PROJECT, MODULE))!;
    assert.equal(state.fromL4Revision, 'rev1', 'the revision of before is the one of the first part');
    assert.match((state.notes ?? []).join('\n'), /journeys\/workOnIt/);
    const endpoints = resumed.find(item => isPlan(item, 'fase3-endpoints'));
    // The use cases cite `keep`: they are asked again before step 4; finish them and close the round.
    const fanUse = resumed.find(item => (item as { executionMode?: { args?: string[] } }).executionMode?.args) as { executionMode: { args: string[] }; step: mls.msg.AIAgentStep } | undefined;
    if (fanUse && !endpoints) {
      let id = 80;
      for (const name of fanUse.executionMode.args) {
        await round.agent.beforePromptStep!(meta(), context(''), fanUse.step, { stepId: id } as mls.msg.AIAgentStep, id, name);
        await round.agent.afterPromptStep!(meta(), context(''), parent(), { ...fanUse.step, stepId: id, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT, usecase: name }), interaction: usecaseAnswer(name === 'saveWidget' ? saveBody() : listBody()) } as mls.msg.AIAgentStep, id);
        id += 1;
      }
      const join = resumed.find(item => (item as { step?: { prompt?: string } }).step?.prompt?.includes('"join":"usecases"')) as { step: mls.msg.AIAgentStep };
      const closed = await round.agent.beforePromptStep!(meta(), context(''), parent(), join.step, 90);
      await round.agent.beforePromptStep!(meta(), context(''), parent(), stepOf(closed, 'fase3-endpoints'), 91);
    }
    assert.match(((await readState(PROJECT, MODULE))!.notes ?? []).join('\n'), /not looked at by the phase 3 \(changed in the L4\): journeys\/workOnIt\.defs\.ts/);
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});

void test('d1_476 s6b: a need that changed and got another needId: the decision of the old id goes out when the new one is decided', async () => {
  const run = await l4Round({ mutate: touchNote, load: [{ ...goodLoad[0], needId: 'listTwo', rules: [] }] });
  assert.ok(run.state.decision?.decisions.some(item => item.needId === 'list'), 'the old row is still there before the decision');
  const decide = run.joined.find(item => isPlan(item, 'fase3-decide')) as { step: mls.msg.AIAgentStep };
  await run.round.agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide.step,
    stepId: 9,
    interaction: decisionAnswer([{ endpoint: `${MODULE}.rows.load`, needId: 'listTwo', kind: 'extend', usecase: 'listWidgets' }]),
  } as mls.msg.AIAgentStep, 10);
  const rows = (await readState(PROJECT, MODULE))?.decision?.decisions ?? [];
  assert.deepEqual(rows.map(item => `${item.endpoint.split('.').pop()}#${item.needId}`).sort(), ['load#listTwo', 'save#save']);
});

void test('d1_476 s6b: a use case that came back with the name of one that went out starts from zero, and what was paid for the old one is counted once', async () => {
  const round = await wholeRound();
  // The use case listWidgets went out of the module (no route ready called it): its unit is on the disk, accepted, and the round lists it as removed.
  const state = JSON.parse(round.host.files[stateFileKey].content) as { removed?: Array<{ name: string; cost: number; calls: number }>; usecases?: Array<{ name: string }> };
  state.removed = [{ name: 'listWidgets', cost: 0.15, calls: 1 }];
  round.host.files[stateFileKey].content = `${JSON.stringify(state)}\n`;
  const { decide } = await redecideRound(round);
  await round.agent.beforePromptStep!(meta(), context(''), parent(), decide, 20);
  await round.agent.afterPromptStep!(meta(), context(''), parent(), {
    ...decide,
    stepId: 21,
    interaction: decisionAnswer([
      { endpoint: `${MODULE}.rows.load`, needId: 'list', kind: 'extend', usecase: 'listWidgets' },
      { endpoint: `${MODULE}.rows.save`, needId: 'save', kind: 'reuse', usecase: 'saveWidget' },
    ]),
  } as mls.msg.AIAgentStep, 22);
  const after = (await readState(PROJECT, MODULE))!;
  assert.equal(after.removed?.some(row => row.name === 'listWidgets') ?? false, false, 'it is not removed any more');
  const unit = JSON.parse(round.host.files[unitKey('usecase-listWidgets')].content) as { status: string; cost: number; def?: unknown };
  assert.equal(unit.status, 'pending', 'the old unit is not an answer');
  assert.equal(unit.def, undefined);
  assert.equal(unit.cost, 0.15, 'what was paid for the old one goes with the unit, once');
});

void test('d1_476 s6b: a unit that is reset to be asked keeps the cost already paid for it', async () => {
  const round = await wholeRound();
  const key = unitKey('usecase-listWidgets');
  const unit = JSON.parse(round.host.files[key].content) as { status: string; cost: number; def?: unknown };
  unit.status = 'pending';
  unit.def = undefined;
  unit.cost = 0.15;
  round.host.files[key].content = `${JSON.stringify(unit)}\n`;
  const opened = await round.agent.beforePromptImplicit!(meta(), context(round.command), round.command);
  assert.equal(opened.some(item => (item as { executionMode?: unknown }).executionMode !== undefined), true, 'the use case is asked');
  assert.equal((JSON.parse(round.host.files[key].content) as { cost: number }).cost, 0.15, 'the unit starts again with what was paid');
});

void test('d1_476 s6c: the note of the derived field lists only the use cases that were not asked in this round (not a new one, not an extend)', () => {
  const row = (name: string, reason: string, patch: Record<string, unknown> = {}) => ({ name, reason, status: 'accepted', ...patch });
  const kept = keptUsecases([
    row('MadeNow', 'new'),
    row('ExtendedNow', 'extend'),
    row('AskedAgain', 'new', { redo: 'direct slice changed: entity:X', carried: true }),
    row('KeptFromBefore', 'new', { carried: true }),
    row('ReusedAsIs', 'kept', { status: 'kept' }),
    row('Waiting', 'new', { status: 'pending', carried: true }),
  ]);
  assert.deepEqual(kept.map(item => item.name), ['KeptFromBefore', 'ReusedAsIs']);
});

void test('d1_477 s1c: step 4 writes the assembly def of the module, by pointing, only when its text changes; a module with no adapter def has none', async () => {
  const host = installStudio();
  seedModule(host.files);
  const inventory = await readInventoryFromStor(PROJECT, MODULE);
  const assembly = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external`, shortName: 'assembly', extension: '.defs.ts' });
  await writeAssemblyDef({ project: PROJECT, moduleName: MODULE }, inventory);
  assert.equal(host.files[assembly], undefined, 'no adapter def, no assembly def');
  for (const name of ['WidgetAdapter', 'NoteAdapter']) seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters`, shortName: name, extension: '.defs.ts' }, 'export const definition = {} as const;\n');
  await writeAssemblyDef({ project: PROJECT, moduleName: MODULE }, inventory);
  const written = host.files[assembly]?.content ?? '';
  const def = JSON.parse(written.slice(written.indexOf('= {') + 2, written.lastIndexOf(' as const'))) as Record<string, unknown>;
  assert.equal(def.artifactType, 'l1Assembly');
  assert.deepEqual(def.adapters, [`${MODULE}/layer_1_external/adapters/NoteAdapter.defs.ts`, `${MODULE}/layer_1_external/adapters/WidgetAdapter.defs.ts`]);
  assert.deepEqual(def.grants, [...inventory.grants.map(grant => grant.grantId)].sort());
  assert.equal(def.access, `l4/${MODULE}/access.defs.ts`);
  // a second round changes nothing: the file is not written again
  host.files[assembly]!.status = 'unchanged';
  await writeAssemblyDef({ project: PROJECT, moduleName: MODULE }, inventory);
  assert.equal(host.files[assembly]!.status, 'unchanged');
});

void test('d1_477 s1f: the package shows the default of a field, and the invariants of the platform in its own words only for a module that has a role entity; the default is part of the direct slice', async () => {
  const { renderL4Inventory } = await import('/_102021_/l2/agentDefsL1/steps/routePackage.js');
  const { sliceOf } = await import('/_102021_/l2/agentDefsL1/steps/fase3/l4Slice.js');
  const withDefault = (kind: string, value: string): string => ENTITY.replace('"kind": "record"', `"kind": "${kind}"`).replace('"code": { "type": "string", "required": true }', `"code": { "type": "string", "required": true }, "region": { "type": "string", "required": true, "default": "${value}" }`);
  const inventoryOf = (kind: string, value: string) => inventoryFromFiles([
    { path: `l2/${MODULE}/web/contracts/rows.defs.ts`, text: CONTRACT },
    { path: `l4/${MODULE}/ontology/Widget.defs.ts`, text: withDefault(kind, value) },
    { path: `l4/${MODULE}/rules.defs.ts`, text: 'export const definition = { "rules": [] } as const;\n' },
  ]);
  const role = inventoryOf('role', 'XX');
  assert.equal(role.entities.find(item => item.entityId === 'Widget')?.fields.find(item => item.path === 'region')?.default, 'XX');
  const text = renderL4Inventory(role);
  assert.match(text, /- region: string \(required, default "XX"\)/u);
  assert.match(text, /# Platform invariants\n[\s\S]*- countryCode comes from the organization \(ctx\.organization\.countryCode\), never from UI language/u);
  const record = renderL4Inventory(inventoryOf('record', 'XX'));
  assert.match(record, /- region: string \(required, default "XX"\)/u);
  assert.doesNotMatch(record, /# Platform invariants/u, 'a module with no role entity is not told what the platform says of its master records');
  const input = { entities: new Set(['Widget']), rules: new Set<string>(), grants: new Set<string>(), events: new Set<string>() };
  assert.notEqual(sliceOf(role, input)['entity:Widget'], sliceOf(inventoryOf('role', 'YY'), input)['entity:Widget'], 'another default is another direct slice: the route is asked again');
  assert.equal(sliceOf(role, input)['entity:Widget'], sliceOf(inventoryOf('role', 'XX'), input)['entity:Widget']);
});

void test('d1_477 s1kl: a module with a role entity gets the platform login block, in the catalog\'s own words, beside the invariants; a module without one stays as it is', () => {
  const login = JSON.stringify(mdmPlatformCatalog.identity.login, null, 2);
  const filesOf = (kind: string): DefsFile[] => [
    { path: `l2/${MODULE}/web/contracts/rows.defs.ts`, text: CONTRACT },
    { path: `l4/${MODULE}/ontology/Widget.defs.ts`, text: ENTITY.replace('"kind": "record"', `"kind": "${kind}"`) },
    { path: `l4/${MODULE}/rules.defs.ts`, text: 'export const definition = { "rules": [] } as const;\n' },
  ];
  const role = inventoryFromFiles(filesOf('role'));
  const record = inventoryFromFiles(filesOf('record'));
  const l4Role = renderL4Inventory(role);
  const l4Record = renderL4Inventory(record);
  const invariantsAt = l4Role.indexOf('# Platform invariants');
  const loginAt = l4Role.indexOf('# identity.login');
  const entitiesAt = l4Role.indexOf('# Entities');
  assert.ok(invariantsAt >= 0 && loginAt > invariantsAt && entitiesAt > loginAt, 'login stays between the invariants and the entities');
  assert.ok(l4Role.includes(login), 'the step-1 L4 carries the catalog block unchanged');
  assert.equal(l4Record.includes('# identity.login'), false);
  assert.equal(l4Record.includes(login), false);
  const ports = [{ port: 'WidgetPort', name: 'loadById', input: 'id', output: 'Widget', description: 'load one' }];
  const step1 = renderNeedsPackage(role, `${MODULE}.rows.load`, l4Role, ports, 'hexagonal note');
  const step1Plain = renderNeedsPackage(record, `${MODULE}.rows.load`, l4Record, ports, 'hexagonal note');
  assert.ok(step1.indexOf('# identity.login') > step1.indexOf('# Platform invariants'));
  assert.ok(step1.indexOf('# Session paths') > step1.indexOf('# identity.login'));
  assert.ok(step1.indexOf('# Hexagonal') > step1.indexOf('# Session paths'));
  assert.equal(step1Plain.includes('# identity.login'), false);
  const usecase = renderUsecasePackage('saveWidget', [], l4Role, ports, 'hexagonal note', null);
  const usecasePlain = renderUsecasePackage('saveWidget', [], l4Record, ports, 'hexagonal note', null);
  assert.ok(usecase.includes(login));
  assert.ok(usecase.indexOf('# identity.login') > usecase.indexOf('# Platform invariants'));
  assert.ok(usecase.indexOf('# Port functions') > usecase.indexOf('# identity.login'));
  assert.equal(usecasePlain.includes('# identity.login'), false);
});

function fase3Status(items: mls.msg.AgentIntent[]): { status: string; traceMsg: string } {
  return items.find(item => item.type === 'update-status') as { status: string; traceMsg: string };
}

const L4_GAP_OVERDUE = [{ what: 'the L4 has no overdue field', basedOn: ['overdue'] }];

void test('d1_477 s1h3: an empty L4 revision fails the round that has an l4 gap', async () => {
  useRevisionReader(async () => '  ');
  try {
    const empty = await wholeRound(goodLoad, L4_GAP_OVERDUE);
    const status = fase3Status(empty.step4);
    assert.equal(status.status, 'failed');
    assert.match(status.traceMsg, /the current L4 revision is empty/u);
    assert.match((await readState(PROJECT, MODULE))?.improve?.why ?? '', /the current L4 revision is empty/u);
  } finally {
    useRevisionReader(async () => 'rev-test');
  }
});

void test('d1_477 s1h3: an Improve writer that throws fails the round with the reason', async () => {
  useImproveWriter(async () => { throw new Error('disk full'); });
  try {
    const refused = await wholeRound(goodLoad, L4_GAP_OVERDUE);
    const status = fase3Status(refused.step4);
    assert.equal(status.status, 'failed');
    assert.match(status.traceMsg, /the Improve store refused the write: disk full/u);
  } finally {
    useImproveWriter(async (_project, _module, contributions) => { improveWrites.push([...contributions]); });
  }
});

void test('d1_477 s1h3: noimprove completes even when the round has an l4 gap', async () => {
  const skipped = await wholeRound(goodLoad, L4_GAP_OVERDUE, ' noimprove');
  assert.equal(fase3Status(skipped.step4).status, 'completed');
});

void test('d1_477 s1h3: a round with no l4 gap and no reading completes', async () => {
  const plain = await wholeRound();
  assert.equal(fase3Status(plain.step4).status, 'completed');
  const state = await readState(PROJECT, MODULE);
  assert.equal(state?.improve?.groups.length ?? 0, 0);
  assert.equal(state?.improve?.readings.length ?? 0, 0);
});
