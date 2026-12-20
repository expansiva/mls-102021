/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/runDerived.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { useRevisionReader } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { needsFacts } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
import { readInventoryFromStor } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

// A restaurant: a tab has a total that nobody writes (derived) and items.
const PROJECT = 102097;
const MODULE = 'restaurant';
interface Stored { project: number; level: number; folder: string; shortName: string; extension: string; status: string; content: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> }
const keyOf = (info: { project: number; level: number; folder: string; shortName: string; extension: string }) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(): Record<string, Stored> {
  const files: Record<string, Stored> = {};
  const blank = (info: Omit<Stored, 'status' | 'content' | 'getValueInfo' | 'getContent'>): Stored => { const file: Stored = { ...info, status: 'new', content: '', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content }; return file; };
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, events: { fireFileAction() {} }, stor: { files, getKeyToFile: keyOf, addOrUpdateFile: async (info: Stored) => { const file = blank(info); files[keyOf(file)] = file; return file; }, localStor: { setContent: async (file: Stored, value: { content?: string | null }) => { file.content = value.content || ''; return true; } } } };
  const seed = (level: number, folder: string, shortName: string, extension: string, content: string): void => { const file = blank({ project: PROJECT, level, folder, shortName, extension }); file.content = content; file.status = 'changed'; files[keyOf(file)] = file; };
  const entity = (id: string, fields: Record<string, unknown>) => `export const definition = ${JSON.stringify({ entityId: id, title: id, description: `A ${id}`, kind: 'record', class: id, roleTag: `${MODULE}.${id}`, rules: id === 'Tab' ? ['totalIsSum'] : [], record: { fields }, capabilities: {} })} as const;\n`;
  seed(4, `${MODULE}/ontology`, 'Tab', '.defs.ts', entity('Tab', { id: { type: 'string', required: true }, total: { type: 'money', derived: true, description: 'What the table owes.' } }));
  seed(4, `${MODULE}/ontology`, 'TabItem', '.defs.ts', entity('TabItem', { id: { type: 'string', required: true }, tabId: { type: 'string' }, price: { type: 'money' } }));
  seed(4, MODULE, 'rules', '.defs.ts', 'export const definition = { "rules": { "totalIsSum": "The total of a tab is the sum of its items." } } as const;\n');
  seed(2, `${MODULE}/web/contracts`, 'tabs', '.defs.ts', `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/tabs.defs.ts" enhancement="_blank"/>\n\nexport interface TabRow {\n  id: string;\n}\n\nexport interface TabsContracts {\n  /**\n   * Purpose: Load a tab.\n   * Input: The id.\n   * Processing: Read it.\n   * Output: The tab.\n   */\n  '${MODULE}.tabs.load': {\n    kind: 'qry';\n    input: { id: string };\n    output: { tab: TabRow };\n    rules: ['totalIsSum'];\n    access: { actors: ['waiter']; grants: ['serve']; scope: 'organization' };\n  };\n}\n`);
  const port = (name: string, fn: string) => `export const definition = ${JSON.stringify({ artifactType: 'l1Port', data: { functions: [{ function: fn, capability: 'read.byId', description: 'reads', params: [{ name: 'id', type: 'string' }], returns: `${name} | null` }] } })} as const;\n`;
  seed(1, `${MODULE}/layer_2_application/ports`, 'TabPort', '.defs.ts', port('Tab', 'read_byId'));
  seed(1, `${MODULE}/layer_2_application/ports`, 'TabItemPort', '.defs.ts', port('TabItem', 'listByForeignKey'));
  useRevisionReader(async () => 'rev-1');
  for (const name of ['prompt', 'promptDecide', 'promptUsecase', 'hexagonal']) seed(2, 'agentDefsL1/steps/fase3', name, '.md', '');
  const prompt = blank({ project: 102021, level: 2, folder: 'agentDefsL1/steps/derived', shortName: 'prompt', extension: '.md' });
  prompt.content = readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8');
  prompt.status = 'changed';
  files[keyOf(prompt)] = prompt;
  return files;
}

const meta = () => ({ agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: '', visibility: 'public' }) as never;
const context = (content: string) => ({ message: { orderAt: 'm1', threadId: 't1', content }, task: { PK: 'task-1' } }) as never;
const agent = () => createAgent();
const command = (text: string) => agent().beforePromptImplicit!(meta(), context(text), text) as Promise<Array<Record<string, any>>>;
const DEF_KEY = keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/derived`, shortName: 'TabDerived', extension: '.defs.ts' });

const answer = (rows: unknown[], unexplained: string[] = []) => ({ interaction: { payload: [{ type: 'flexible', result: { toolName: 'writeDerived', arguments: JSON.stringify({ fields: rows, unexplained }) } }], trace: ['provider: x model: m1 inputTokens: 1 outputTokens: 1 cost:$0.0100 llmTime: 0:0:1'] } });
const row = (patch: Record<string, unknown>) => ({ field: 'total', answer: 'computed', rules: ['totalIsSum'], from: ['price'], how: 'Sum the price of the items.', list: 'One read of the items of each tab.', ports: ['TabItemPort.listByForeignKey'], portFunction: '', basis: '', gapWhat: '', gapBasedOn: [], ...patch });

async function ask(files: Record<string, Stored>, text: string): Promise<{ fan: Record<string, any>; join: Record<string, any> }> {
  const intents = await command(text);
  const steps = intents.filter(item => item.type === 'add-step');
  const fan = steps.find(item => item.step.planning.planId.startsWith('derived-entity'))!;
  const join = steps.find(item => item.step.planning.planId.startsWith('derived-join'))!;
  assert.ok(fan && join, JSON.stringify(intents).slice(0, 300));
  void files;
  return { fan, join };
}

async function child(fan: Record<string, any>, entityId: string, reply?: Record<string, unknown>, stepId = 5): Promise<Array<Record<string, any>>> {
  const step = { ...fan.step, stepId };
  const before = await agent().beforePromptStep!(meta(), context(''), step, { ...step, stepId } as never, stepId, entityId) as Array<Record<string, any>>;
  if (!reply || before[0]?.type !== 'prompt_ready') return before;
  return agent().afterPromptStep!(meta(), context(''), step, { ...step, stepId, prompt: entityId, ...reply } as never, stepId + 1) as Promise<Array<Record<string, any>>>;
}

void test('d1_477 s1d: the phase 3 does not start for a module whose record lacks a derived field that nobody explains, and says which', async () => {
  install();
  const refused = JSON.stringify(await command(`${MODULE} /fase3`));
  assert.match(refused, /has derived fields that the record does not carry and nobody explains: Tab \(total\)/u);
  assert.match(refused, /Run @@agentDefsL1 restaurant \/derived first\./u);
});

void test('d1_477 s1d: /derived asks one call for the entity, with a package that says what the record lacks; dry and calls=0 send nothing', async () => {
  const files = install();
  assert.match(JSON.stringify(await command(`${MODULE} /derived dry`)), /dry: 1 call\(s\), nothing sent[\s\S]*Tab: asks the model: total/u);
  assert.match(JSON.stringify(await command(`${MODULE} /derived calls=0`)), /call cap reached \(cap 0, round needs 1\)/u);
  const { fan } = await ask(files, `${MODULE} /derived`);
  assert.deepEqual(fan.executionMode.args, ['Tab']);
  const [ready] = await child(fan, 'Tab');
  assert.equal(ready?.type, 'prompt_ready');
  assert.match(ready?.humanPrompt, /# Derived fields the record does NOT carry[\s\S]*- total \(money\): What the table owes\./u);
  assert.match(ready?.humanPrompt, /TabItemPort\.listByForeignKey/u);
  assert.match(ready?.humanPrompt, /- totalIsSum: The total of a tab is the sum of its items\./u);
  assert.equal(ready?.toolChoice.function.name, 'writeDerived');
});

void test('d1_477 s1d: an accepted answer writes the derived def (one def, a named file) and then the phase 3 starts', async () => {
  const files = install();
  const { fan } = await ask(files, `${MODULE} /derived`);
  const out = await child(fan, 'Tab', answer([row({})]));
  assert.match(out.map(item => item.traceMsg ?? '').join(), /Tab accepted/u);
  const text = files[DEF_KEY]?.content ?? '';
  assert.match(text, /"artifactType": "l1Derived"/u);
  assert.match(text, /"entityId": "Tab"/u);
  assert.match(text, /"field": "total"/u);
  assert.doesNotMatch(JSON.stringify(await command(`${MODULE} /fase3 dry`)), /nobody explains/u);
  // the round is kept the next time: the def answers exactly what the record lacks
  assert.match(JSON.stringify(await command(`${MODULE} /derived`)), /Tab: kept \(the def answers the fields the record lacks and the L4 under it is the same\)/u);
});

void test('d1_477 s1d: the answer that says "platform" for a field the adapter does not fill is refused and the repair asks for the account; a second refusal fails the unit', async () => {
  const files = install();
  files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters`, shortName: 'TabAdapter', extension: '.ts' })] = { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters`, shortName: 'TabAdapter', extension: '.ts', status: 'changed', content: 'export class TabAdapter { async read_byId(id: string) { return { id }; } }', getValueInfo: async () => ({ content: 'export class TabAdapter { async read_byId(id: string) { return { id }; } }' }), getContent: async () => '' };
  const { fan, join } = await ask(files, `${MODULE} /derived`);
  const lie = answer([row({ answer: 'platform', rules: [], from: [], how: '', list: '', ports: [], portFunction: 'read_byId', basis: 'The platform keeps it.' })]);
  const first = await child(fan, 'Tab', lie);
  assert.match(first.map(item => item.traceMsg ?? '').join(), /Tab repair: .*the adapter does not fill total from a platform call in read_byId.*explain the account/u);
  assert.equal(files[DEF_KEY], undefined, 'a refused answer writes no def');
  // the join opens a repair wave for it, and the new prompt carries the exact errors
  const wave = await agent().beforePromptStep!(meta(), context(''), join.step, { ...join.step, stepId: 9 } as never, 9) as Array<Record<string, any>>;
  const repairFan = wave.find(item => item.type === 'add-step' && item.step.planning.planId === 'derived-entity-2');
  assert.deepEqual(repairFan?.executionMode.args, ['Tab']);
  const [again] = await child(repairFan!, 'Tab', undefined, 12);
  assert.match(again?.humanPrompt, /# Repair\. The previous answer was refused:[\s\S]*the adapter does not fill total/u);
  const repairStep = { ...repairFan!.step, stepId: 12 };
  const second = await agent().afterPromptStep!(meta(), context(''), repairStep, { ...repairStep, stepId: 12, prompt: 'Tab', ...lie } as never, 13) as Array<Record<string, any>>;
  assert.match(second.map(item => item.traceMsg ?? '').join(), /Tab failed:/u);
});

void test('d1_477 s1d: a gap writes the def, and the field is no longer a name a route may use; a field recorded at a moment stops the unit', async () => {
  const files = install();
  const { fan } = await ask(files, `${MODULE} /derived`);
  const gap = row({ answer: 'gap', rules: [], from: [], how: '', list: '', ports: [], gapWhat: 'The discount of a tab is not in the L4.', gapBasedOn: ['discount'] });
  await child(fan, 'Tab', answer([gap]));
  const inventory = await readInventoryFromStor(PROJECT, MODULE);
  assert.deepEqual(inventory.derivedGaps, [{ entityId: 'Tab', field: 'total' }]);
  const route = { routeId: `${MODULE}.tabs.x`, route: { input: '{}', output: '{ total: number }' }, projections: [] } as never;
  assert.equal(needsFacts(inventory, route, []).known.includes('total'), false);
  assert.equal(needsFacts({ ...inventory, derivedGaps: [] }, route, []).known.includes('total'), true);
  // stopped
  const other = install();
  const round = await ask(other, `${MODULE} /derived`);
  const stopped = await child(round.fan, 'Tab', answer([], ['total']));
  assert.match(stopped.map(item => item.traceMsg ?? '').join(), /Tab stopped: STOPPED Tab: total is recorded by the system at a moment/u);
});

void test('d1_477 s1e: the def records what it rests on: a rule or a datum that changes in the L4 asks the model again; the same L4 keeps it', async () => {
  const files = install();
  const { fan } = await ask(files, `${MODULE} /derived`);
  await child(fan, 'Tab', answer([row({})]));
  assert.match(files[DEF_KEY]?.content ?? '', /"slice": \{[\s\S]*"rule:totalIsSum"/u);
  // the rule of the L4 changes: the names of the fields are the same, the def is asked again
  const rules = Object.values(files).find(file => file.shortName === 'rules')!;
  rules.content = rules.content.replace('The total of a tab is the sum of its items.', 'The total of a tab is the sum of its items, less the discount.');
  const again = JSON.stringify(await command(`${MODULE} /derived dry`));
  assert.match(again, /Tab: asks the model: total \(the L4 changed under it: rule:totalIsSum\)/u);
  assert.match(JSON.stringify(await command(`${MODULE} /fase3 dry`)), /nobody explains[\s\S]*the L4 changed under it: rule:totalIsSum/u);
});

void test('d1_477 s1e: a derived def that does not read stops with the name of the file, in the inventory and in the round state', async () => {
  const files = install();
  const { fan } = await ask(files, `${MODULE} /derived`);
  await child(fan, 'Tab', answer([row({})]));
  files[DEF_KEY]!.content = 'export const definition = { not json } as const;\n';
  await assert.rejects(() => readInventoryFromStor(PROJECT, MODULE), /restaurant\/layer_2_application\/derived\/TabDerived\.defs\.ts could not be read/u);
  await assert.rejects(() => command(`${MODULE} /derived dry`), /could not be read/u);
});

void test('d1_477 s1h: a revision reader that throws shows the reason and writes no def and no Improve on an empty revision', async () => {
  const { reportReadCapacity, useImproveWriter, useRevisionReader } = await import('/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js');
  const written: unknown[] = [];
  useImproveWriter(async (_project, _module, contributions) => { written.push(contributions); });
  try {
    const files = install();
    useRevisionReader(async () => { throw new Error('no snapshot'); });
    const stopped = JSON.stringify(await command(`${MODULE} /derived`));
    assert.match(stopped, /stopped: the current L4 revision could not be read: no snapshot/u);
    assert.doesNotMatch(stopped, /"type":"parallel"/u);
    assert.equal(files[DEF_KEY], undefined);
    const thrown = await reportReadCapacity({ project: PROJECT, moduleName: MODULE, entities: ['Tab'], seenAt: '2026-12-15T00:00:00.000Z' });
    assert.equal(thrown.written, false);
    assert.match(thrown.why ?? '', /could not be read: no snapshot/u);
    useRevisionReader(async () => '   ');
    const empty = await reportReadCapacity({ project: PROJECT, moduleName: MODULE, entities: ['Tab'], seenAt: '2026-12-15T00:00:00.000Z' });
    assert.equal(empty.written, false);
    assert.equal(empty.why, 'the current L4 revision is empty');
    assert.equal(empty.outside, undefined);
    assert.equal(thrown.outside, undefined);
    assert.equal(written.length, 0);
  } finally {
    useImproveWriter(null);
    useRevisionReader(async () => 'rev-1');
  }
});

void test('d1_510 s3: a capacity write names the Improve file; a thrown writer and an empty entity list do not', async () => {
  const { reportReadCapacity, useImproveWriter, useRevisionReader } = await import('/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js');
  useRevisionReader(async () => 'rev-1');
  useImproveWriter(async () => undefined);
  try {
    const written = await reportReadCapacity({ project: PROJECT, moduleName: MODULE, entities: ['Tab'], seenAt: '2026-12-15T00:00:00.000Z' });
    assert.equal(written.written, true);
    assert.deepEqual(written.outside, [`l4/${MODULE}/improve.defs.ts`]);
    const none = await reportReadCapacity({ project: PROJECT, moduleName: MODULE, entities: [], seenAt: '2026-12-15T00:00:00.000Z' });
    assert.equal(none.outside, undefined);
    useImproveWriter(async () => { throw new Error('disk full'); });
    const refused = await reportReadCapacity({ project: PROJECT, moduleName: MODULE, entities: ['Tab'], seenAt: '2026-12-15T00:00:00.000Z' });
    assert.equal(refused.written, false);
    assert.equal(refused.outside, undefined);
  } finally {
    useImproveWriter(null);
    useRevisionReader(async () => 'rev-1');
  }
});

void test('d1_477 s1h r2: an empty L4 revision ends the step as failed, with the reason in the title, and a round with nothing to ask stays kept', async () => {
  const files = install();
  useRevisionReader(async () => '   ');
  try {
    const intents = await command(`${MODULE} /derived`);
    const stop = intents.find(item => item.type === 'add-step');
    assert.equal(stop?.step.status, 'failed');
    assert.match(stop?.step.stepTitle ?? '', /the current L4 revision is empty/u);
    assert.match(JSON.stringify(intents), /stopped: the current L4 revision is empty/u);
    assert.equal(intents.some(item => item.type === 'parallel' || item.executionMode?.type === 'parallel'), false);
    assert.equal(files[DEF_KEY], undefined);
    assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'derived', extension: '.json' })], undefined);
    useRevisionReader(async () => 'rev-1');
    const { fan } = await ask(files, `${MODULE} /derived`);
    await child(fan, 'Tab', answer([row({})]));
    const kept = await command(`${MODULE} /derived`);
    const keptStep = kept.find(item => item.type === 'add-step');
    assert.equal(keptStep?.step.status, 'waiting_human_input');
    assert.equal(keptStep?.step.stepTitle, 'derived kept');
  } finally {
    useRevisionReader(async () => 'rev-1');
  }
});

void test('d1_477 s1h r1: an empty L4 revision stops /derived before any model call, and a read that comes back empty fails the entity instead of sending it again', async () => {
  const files = install();
  useRevisionReader(async () => '   ');
  try {
    const stopped = JSON.stringify(await command(`${MODULE} /derived`));
    assert.match(stopped, /stopped: the current L4 revision is empty/u);
    assert.doesNotMatch(stopped, /"type":"parallel"/u);
    assert.equal(files[DEF_KEY], undefined);
    assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'derived', extension: '.json' })], undefined);
    useRevisionReader(async () => 'rev-1');
    const { fan, join } = await ask(files, `${MODULE} /derived`);
    useRevisionReader(async () => '');
    const out = await child(fan, 'Tab', answer([row({})]));
    assert.match(out.map(item => item.traceMsg ?? '').join(), /Tab failed: the current L4 revision is empty/u);
    assert.equal(files[DEF_KEY], undefined);
    const wave = await agent().beforePromptStep!(meta(), context(''), join.step, { ...join.step, stepId: 9 } as never, 9) as Array<Record<string, any>>;
    assert.equal(wave.some(item => item.type === 'add-step' && String(item.step?.planning?.planId ?? '').startsWith('derived-entity')), false);
  } finally {
    useRevisionReader(async () => 'rev-1');
  }
});

const STATE_KEY = keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'derived', extension: '.json' });

function seedEntity(files: Record<string, Stored>, id: string, field: string, description: string): void {
  const content = `export const definition = ${JSON.stringify({ entityId: id, title: id, description: `A ${id}`, kind: 'record', class: id, roleTag: `${MODULE}.${id}`, rules: [], record: { fields: { id: { type: 'string', required: true }, [field]: { type: 'money', derived: true, description } } }, capabilities: {} })} as const;\n`;
  const file: Stored = { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: id, extension: '.defs.ts', status: 'changed', content, getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
  files[keyOf(file)] = file;
}

function putDerivedDef(files: Record<string, Stored>, entityId: string): void {
  const content = `export const definition = ${JSON.stringify({ fields: [{ answer: 'computed', ports: ['TabItemPort.listByForeignKey'] }] })} as const\n`;
  const file: Stored = { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/derived`, shortName: `${entityId}Derived`, extension: '.defs.ts', status: 'changed', content, getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
  files[keyOf(file)] = file;
}

void test('d1_477 s1kbb: a join named derived-join-2 or derived-join-3 closes the round and writes the capacity note', async () => {
  const { useImproveWriter } = await import('/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js');
  const written: unknown[] = [];
  useImproveWriter(async (_project, _module, contributions) => { written.push(contributions); });
  try {
    for (const planId of ['derived-join-2', 'derived-join-3']) {
      written.length = 0;
      const files = install();
      putDerivedDef(files, 'Tab');
      putDerivedDef(files, 'Bill');
      const state = {
        project: PROJECT, moduleName: MODULE, taskId: 'task-1', active: true, limit: 4, calls: 2,
        entities: {
          Tab: { calls: 1, attempts: 1, status: 'accepted', problems: [], pending: [], cost: 0 },
          Bill: { calls: 1, attempts: 1, status: 'accepted', problems: [], pending: [], cost: 0 },
        },
      };
      const stored: Stored = { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'derived', extension: '.json', status: 'changed', content: `${JSON.stringify(state, null, 2)}\n`, getValueInfo: async () => ({ content: stored.content }), getContent: async () => stored.content };
      files[keyOf(stored)] = stored;
      const step = { stepId: 20, prompt: JSON.stringify({ moduleName: MODULE, project: PROJECT }), planning: { planId } };
      const out = await agent().beforePromptStep!(meta(), context(''), step, step as never, 20) as Array<Record<string, any>>;
      const trace = JSON.stringify(out);
      assert.doesNotMatch(trace, /No call for/u);
      assert.match(trace, /Improve \(should\): read by several ids/u);
      assert.equal(JSON.parse(files[STATE_KEY]!.content).active, false);
      assert.equal(written.length, 1);
    }
  } finally {
    useImproveWriter(null);
  }
});

void test('d1_477 s1kbb: the join that waits and the last child agree in both host orders, and two late answers schedule one join', async () => {
  const { useImproveWriter } = await import('/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js');
  const written: unknown[][] = [];
  useImproveWriter(async (_project, _module, contributions) => { written.push(contributions as never); });
  try {
    const files = install();
    seedEntity(files, 'Bill', 'due', 'What is due.');
    const due = row({ field: 'due', how: 'The amount due.' });
    const { fan, join } = await ask(files, `${MODULE} /derived`);
    assert.deepEqual([...(fan.executionMode.args as string[])].sort(), ['Bill', 'Tab']);
    await child(fan, 'Tab', answer([row({})]));
    await child(fan, 'Bill', answer([due]));
    const normal = await agent().beforePromptStep!(meta(), context(''), join.step, { ...join.step, stepId: 9 } as never, 9) as Array<Record<string, any>>;
    assert.equal(normal.some(item => item.type === 'add-step'), false);
    const normalState = JSON.parse(files[STATE_KEY]!.content);
    assert.equal(normalState.active, false);
    assert.equal(normalState.waves?.joinWaited, undefined);
    assert.equal(written.length, 1);

    written.length = 0;
    const lateFiles = install();
    seedEntity(lateFiles, 'Bill', 'due', 'What is due.');
    const late = await ask(lateFiles, `${MODULE} /derived`);
    const send = (entityId: string, stepId: number) => agent().beforePromptStep!(meta(), context(''), late.fan.step, { ...late.fan.step, stepId } as never, stepId, entityId);
    await send('Tab', 5);
    await send('Bill', 6);
    const early = await agent().beforePromptStep!(meta(), context(''), late.join.step, { ...late.join.step, stepId: 8 } as never, 8) as Array<Record<string, any>>;
    assert.match(JSON.stringify(early), /waiting for the answer of:/u);
    assert.equal(early.some(item => item.type === 'add-step'), false);
    assert.equal(JSON.parse(lateFiles[STATE_KEY]!.content).waves.joinWaited, 1);
    const read = async (entityId: string, stepId: number, rows: unknown[]) => {
      const step = { ...late.fan.step, stepId, prompt: entityId, ...answer(rows) };
      return agent().afterPromptStep!(meta(), context(''), late.fan.step, step as never, stepId) as Promise<Array<Record<string, any>>>;
    };
    const first = await read('Tab', 5, [row({})]);
    assert.equal(first.filter(item => item.type === 'add-step').length, 0);
    assert.equal(JSON.parse(lateFiles[STATE_KEY]!.content).waves.joinWaited, 1);
    const second = await read('Bill', 6, [due]);
    const scheduled = second.filter(item => item.type === 'add-step');
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0]?.step.planning.planId, 'derived-join-again');
    assert.equal(JSON.parse(lateFiles[STATE_KEY]!.content).waves?.joinWaited, undefined);
    const again = await agent().beforePromptStep!(meta(), context(''), scheduled[0]!.step, { ...scheduled[0]!.step, stepId: 11 } as never, 11) as Array<Record<string, any>>;
    assert.equal(again.some(item => item.type === 'add-step'), false);
    const lateState = JSON.parse(lateFiles[STATE_KEY]!.content);
    assert.equal(lateState.active, false);
    assert.equal(lateState.entities.Tab.status, normalState.entities.Tab.status);
    assert.equal(lateState.entities.Bill.status, normalState.entities.Bill.status);
    assert.equal(written.length, 1);
  } finally {
    useImproveWriter(null);
  }
});

void test('d1_477 s1kbb: a round left active with nothing to ask closes and writes the capacity note once', async () => {
  const { useImproveWriter } = await import('/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js');
  const written: unknown[] = [];
  useImproveWriter(async (_project, _module, contributions) => { written.push(contributions); });
  try {
    const files = install();
    const { fan } = await ask(files, `${MODULE} /derived`);
    await child(fan, 'Tab', answer([row({})]));
    assert.equal(JSON.parse(files[STATE_KEY]!.content).active, true);
    const first = await command(`${MODULE} /derived`);
    assert.equal(first.some(item => item.executionMode?.type === 'parallel'), false);
    assert.match(JSON.stringify(first), /nothing to ask[\s\S]*Tab: kept/u);
    assert.match(JSON.stringify(first), /Improve \(should\): read by several ids/u);
    assert.equal(JSON.parse(files[STATE_KEY]!.content).active, false);
    assert.equal(written.length, 1);
    await command(`${MODULE} /derived`);
    assert.equal(written.length, 1);
    assert.equal(JSON.parse(files[STATE_KEY]!.content).active, false);
  } finally {
    useImproveWriter(null);
  }
});

void test('d1_477 s1kbb: a refusal stays in the state after the next answer is accepted, and the join report shows it', async () => {
  const files = install();
  files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters`, shortName: 'TabAdapter', extension: '.ts' })] = { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters`, shortName: 'TabAdapter', extension: '.ts', status: 'changed', content: 'export class TabAdapter { async read_byId(id: string) { return { id }; } }', getValueInfo: async () => ({ content: '' }), getContent: async () => '' };
  const { fan, join } = await ask(files, `${MODULE} /derived`);
  const lie = answer([row({ answer: 'platform', rules: [], from: [], how: '', list: '', ports: [], portFunction: 'read_byId', basis: 'The platform keeps it.' })]);
  await child(fan, 'Tab', lie);
  const wave = await agent().beforePromptStep!(meta(), context(''), join.step, { ...join.step, stepId: 9 } as never, 9) as Array<Record<string, any>>;
  const repairFan = wave.find(item => item.type === 'add-step' && item.step.planning.planId === 'derived-entity-2');
  await child(repairFan!, 'Tab', answer([row({})]), 12);
  const state = JSON.parse(files[STATE_KEY]!.content);
  assert.equal(state.entities.Tab.status, 'accepted');
  assert.equal(state.entities.Tab.attempts, 2);
  assert.equal(state.entities.Tab.refusals.length, 1);
  assert.equal(state.entities.Tab.refusals[0].attempt, 1);
  assert.match(state.entities.Tab.refusals[0].problems.join('\n'), /the adapter does not fill total/u);
  const repairJoin = wave.find(item => item.type === 'add-step' && item.step.planning.planId === 'derived-join-2');
  const report = JSON.stringify(await agent().beforePromptStep!(meta(), context(''), repairJoin!.step, { ...repairJoin!.step, stepId: 14 } as never, 14));
  assert.match(report, /attempt 1: .*the adapter does not fill total/u);
  assert.equal(JSON.parse(files[STATE_KEY]!.content).active, false);
});

void test('d1_477 s1e: the round that settles reports the missing capacity (read several ids) to the Improve as `should`, once, with the entities that read by a port', async () => {
  const { useImproveWriter, useRevisionReader } = await import('/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js');
  const written: Array<Array<Record<string, unknown>>> = [];
  useImproveWriter(async (_project, _module, contributions) => { written.push(contributions as never); });
  useRevisionReader(async () => 'rev-1');
  try {
    const files = install();
    const { fan, join } = await ask(files, `${MODULE} /derived`);
    await child(fan, 'Tab', answer([row({})]));
    const out = await agent().beforePromptStep!(meta(), context(''), join.step, { ...join.step, stepId: 9 } as never, 9) as Array<Record<string, any>>;
    void out;
    assert.equal(written.length, 1);
    assert.equal(written[0]?.[0]?.priority, 'should');
    assert.equal(written[0]?.[0]?.cause, 'capacity.readByManyIds');
    assert.deepEqual((written[0]?.[0]?.source as { evidenceRefs: string[] }).evidenceRefs, ['Tab']);
  } finally {
    useImproveWriter(null);
    useRevisionReader(async () => 'rev-1');
  }
});
