/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/l4Slice.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { inventoryFromFiles, readInventoryFromRelease, type DefsFile, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { routeSliceInput, sliceChanges, sliceOf, usecaseSliceInput } from '/_102021_/l2/agentDefsL1/steps/fase3/l4Slice.js';
import type { L1Gap, L1Need, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const MODULE = 'alpha';
const ROUTE = `${MODULE}.rows.save`;

const CONTRACT = `/// <mls fileReference="_1_/l2/${MODULE}/web/contracts/rows.defs.ts" enhancement="_blank"/>

export interface WidgetRow {
  id: string;
}

export interface RowsContracts {
  /**
   * Purpose: Save a widget.
   * Input: The code.
   * Processing: Refuses an empty code.
   * Output: The widget.
   */
  '${ROUTE}': {
    kind: 'cmd';
    writes: 'Widget.create';
    input: { code: string };
    output: { widget: WidgetRow };
    rules: ['keep'];
    access: { actors: ['clerk']; grants: ['manage']; scope: 'organization' };
  };
}
`;

interface L4Shape {
  widgetFields?: Record<string, unknown>;
  widgetRules?: string[];
  keepText?: string;
  otherText?: string;
  manageScope?: string;
  extraGrant?: string;
  eventText?: string;
  noteFields?: Record<string, unknown>;
}

const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value, null, 2)} as const;\n`;

function l4Files(shape: L4Shape = {}): DefsFile[] {
  const widget = {
    entityId: 'Widget', title: 'Widget', description: 'A widget', kind: 'record', class: 'Widget', roleTag: `${MODULE}.Widget`,
    rules: shape.widgetRules ?? ['keep'],
    record: { fields: shape.widgetFields ?? { id: { type: 'string', required: true }, code: { type: 'string', required: true } } },
    capabilities: {},
  };
  const note = {
    entityId: 'Note', title: 'Note', description: 'Another entity', kind: 'record', class: 'Note', roleTag: `${MODULE}.Note`, rules: [],
    record: { fields: shape.noteFields ?? { text: { type: 'string', required: true } } }, capabilities: {},
  };
  return [
    { path: `l2/${MODULE}/web/contracts/rows.defs.ts`, text: CONTRACT },
    { path: `l4/${MODULE}/ontology/Widget.defs.ts`, text: defs(widget) },
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: defs(note) },
    { path: `l4/${MODULE}/rules.defs.ts`, text: defs({ rules: { keep: shape.keepText ?? 'Keep the code.', other: shape.otherText ?? 'Another rule that nobody cites.', extra: 'A rule that the use case cites.' } }) },
    {
      path: `l4/${MODULE}/access.defs.ts`,
      text: defs({
        actors: [{ actorId: 'clerk', kind: 'internal', origin: 'named', title: 'Clerk', description: 'A clerk', personEntity: '' }],
        grants: [
          { grantId: 'manage', actorRef: 'clerk', title: 'Manage', description: 'Manage', entityRefs: ['Widget'], dataScope: { mode: 'organization', description: shape.manageScope ?? 'All.' }, disclosure: { mode: 'fullRecord', description: 'All fields.' } },
          { grantId: 'audit', actorRef: 'clerk', title: 'Audit', description: shape.extraGrant ?? 'Audit', entityRefs: ['Note'], dataScope: { mode: 'organization', description: 'All.' }, disclosure: { mode: 'fullRecord', description: 'All fields.' } },
        ],
      }),
    },
    { path: `l4/${MODULE}/integration.defs.ts`, text: defs({ inbound: [], outbound: [{ id: 'widgetSaved', kind: 'event', event: 'widgetSaved', on: 'Widget.create', description: shape.eventText ?? 'A widget was saved.', entityRefs: ['Widget'] }], plugins: [] }) },
  ];
}

const inv = (shape: L4Shape = {}): ModuleInventory => inventoryFromFiles(l4Files(shape));

const need = (patch: Partial<L1Need> = {}): L1Need => ({
  needId: 'save', purpose: 'Save', params: [{ name: 'code', type: 'string', from: 'input.code' }], wants: ['widget.id'], writes: true, rules: ['keep'], interpretations: [], paging: null, ...patch,
});

function usecase(patch: Partial<L1UsecaseDef> = {}): L1UsecaseDef {
  return {
    artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId: 'saveWidget', purpose: 'Save', input: {}, output: {}, actor: {},
    reads: [], checks: [], computes: [], writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'create' }], events: [], authority: [], serves: [], ...patch,
  } as unknown as L1UsecaseDef;
}

const routeSlice = (shape: L4Shape, needs: L1Need[] = [need()], gaps: L1Gap[] = [], usecases: L1UsecaseDef[] = [usecase()]) => {
  const inventory = inv(shape);
  return sliceOf(inventory, routeSliceInput(inventory, ROUTE, needs, gaps, usecases));
};
const useSlice = (shape: L4Shape, def = usecase()) => {
  const inventory = inv(shape);
  return sliceOf(inventory, usecaseSliceInput(inventory, def));
};

void test('d1_476 s1: a field of an entity the route uses reaches it; a field of an entity nobody uses does not', () => {
  const before = routeSlice({});
  assert.deepEqual(sliceChanges(before, routeSlice({ widgetFields: { id: { type: 'string', required: true }, code: { type: 'string', required: true }, size: { type: 'integer' } } })), ['entity:Widget']);
  assert.deepEqual(sliceChanges(before, routeSlice({ noteFields: { text: { type: 'string' }, extra: { type: 'string' } } })), []);
});

void test('d1_476 s1: a new rule in an entity the route uses reaches it (the list changes); the text of a rule nobody cites does not', () => {
  const before = routeSlice({});
  assert.deepEqual(sliceChanges(before, routeSlice({ widgetRules: ['keep', 'other'] })), ['entity:Widget']);
  assert.deepEqual(sliceChanges(before, routeSlice({ otherText: 'The text of a rule that nobody cites changed.' })), []);
});

void test('d1_476 s1: the text of a cited rule reaches the route (need, readings and gaps by basedOn) and the use case (checks, computes)', () => {
  const changed = { keepText: 'Keep the code, and trim it.' };
  assert.deepEqual(sliceChanges(routeSlice({}), routeSlice(changed)), ['rule:keep']);
  // cited by the need only through the rule list: the owner entity does not change, the rule text does
  const gapOnly = [need({ rules: [] })];
  const gap: L1Gap[] = [{ what: 'x', basedOn: ['keep'], cause: 'l4Gap.keep' }];
  assert.deepEqual(sliceChanges(routeSlice({}, gapOnly, gap), routeSlice(changed, gapOnly, gap)), ['rule:keep']);
  const reading = [need({ rules: [], interpretations: [{ reading: 'r', basedOn: ['SomePort.read', 'keep'], cause: 'ambiguity.keep' }] })];
  assert.deepEqual(sliceChanges(routeSlice({}, reading), routeSlice(changed, reading)), ['rule:keep']);
  const checked = usecase({ checks: [{ rule: 'extra', when: 'always', error: 403 }] as never });
  assert.deepEqual(sliceChanges(useSlice({}, checked), useSlice({ keepText: 'Another text of keep.' }, checked)), [], 'a rule the use case does not cite does not reach it');
  const inventory = inv({});
  assert.ok('rule:extra' in sliceOf(inventory, usecaseSliceInput(inventory, checked)));
  const computed = usecase({ computes: [{ field: 'total', formula: 'Apply the rule keep to the code.' }] as never });
  assert.deepEqual(sliceChanges(useSlice({}, computed), useSlice({ keepText: 'Keep, differently.' }, computed)), ['rule:keep']);
});

void test('d1_476 s1: a grant of the contract or of the authority of the use case reaches it', () => {
  assert.deepEqual(sliceChanges(routeSlice({}), routeSlice({ manageScope: 'Only mine.' })), ['grant:manage']);
  const audited = usecase({ authority: [{ actor: 'clerk', grant: 'audit', entity: 'Note', access: 'read', disclosure: 'fullRecord', for: 'row' }] as never });
  assert.deepEqual(sliceChanges(useSlice({}, audited), useSlice({ extraGrant: 'Audit, changed.' }, audited)), ['grant:audit']);
  assert.deepEqual(sliceChanges(useSlice({}), useSlice({ extraGrant: 'Audit, changed.' })), [], 'a grant the use case does not use does not reach it');
});

void test('d1_476 s1: an event the use case declares reaches it; an event nobody declares does not', () => {
  const declares = usecase({ events: [{ eventId: 'widgetSaved' }] as never });
  assert.deepEqual(sliceChanges(useSlice({}, declares), useSlice({ eventText: 'A widget was saved, with its code.' }, declares)), ['event:widgetSaved']);
  assert.deepEqual(sliceChanges(useSlice({}), useSlice({ eventText: 'A widget was saved, with its code.' })), []);
});

void test('d1_476 s1: without a slice of before everything counts as changed; a name that left or came counts too', () => {
  assert.deepEqual(sliceChanges(null, routeSlice({})), ['(no slice of the L4 of before)']);
  assert.deepEqual(sliceChanges({ 'rule:gone': 'x', ...routeSlice({}) }, routeSlice({})), ['rule:gone']);
});

// --- the copy of the New Release: one set at a time ---

interface FakeFile { project: number; level: number; folder: string; shortName: string; extension: string; status: string; content: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> }

function installStor(sets: Array<{ folder: string; files: DefsFile[] }>): void {
  const files: Record<string, FakeFile> = {};
  for (const set of sets) {
    for (const file of set.files) {
      const parts = file.path.split('/');
      const level = Number(parts[0]?.slice(1));
      const shortName = (parts.at(-1) ?? '').replace('.defs.ts', '');
      const rest = parts.slice(2, -1).join('/');
      const folder = level === 2 ? `${MODULE}/${rest}` : set.folder === '' ? [MODULE, rest].filter(Boolean).join('/') : [set.folder, rest].filter(Boolean).join('/');
      const stored: FakeFile = { project: 1, level, folder, shortName, extension: '.defs.ts', status: 'changed', content: file.text, getValueInfo: async () => ({ content: stored.content }), getContent: async () => stored.content };
      files[`${level}_${folder}/${shortName}`] = stored;
    }
  }
  (globalThis as { mls: unknown }).mls = { stor: { files, getKeyToFile: (info: { level: number; folder: string; shortName: string }) => `${info.level}_${info.folder}/${info.shortName}` } };
}

void test('d1_476 s1: the inventory of a revision is read from the copy of the New Release, not mixed with the L4 of now', async () => {
  const revision = 'base-aaaa1111';
  const before = l4Files({ keepText: 'Keep the code (before).', widgetFields: { id: { type: 'string', required: true }, code: { type: 'string', required: true }, legacy: { type: 'string' } } });
  const now = l4Files({});
  // The copy lives in `<module>/pipeline/releases/<revision>/l4`; the L4 of now in the root of the module. Both are in the stor.
  installStor([{ folder: `${MODULE}/pipeline/releases/${revision}/l4`, files: before.filter(file => file.path.startsWith('l4/')) }, { folder: '', files: now }]);
  const copy = await readInventoryFromRelease(1, MODULE, revision);
  assert.ok(copy);
  assert.equal(copy.entities.find(entity => entity.entityId === 'Widget')?.fields.some(field => field.path === 'legacy'), true, 'the entity is the one of the copy');
  assert.equal(copy.rules.find(rule => rule.ruleId === 'keep')?.text, 'Keep the code (before).');
  assert.equal(copy.entities.length, 2, 'the entities are not doubled by the L4 of now');
  assert.equal(copy.routes.length, 1, 'the contracts are the ones of now');
  // The slice of the copy against the slice of now: the field and the rule text changed.
  const nowInventory = inventoryFromFiles(now);
  const route = (inventory: ModuleInventory) => sliceOf(inventory, routeSliceInput(inventory, ROUTE, [need()], [], [usecase()]));
  assert.deepEqual(sliceChanges(route(copy), route(nowInventory)), ['entity:Widget', 'rule:keep']);
  // No copy of that revision in the stor: null, and the caller treats everything as changed.
  assert.equal(await readInventoryFromRelease(1, MODULE, 'base-bbbb2222'), null);
  await assert.rejects(readInventoryFromRelease(1, MODULE, '../x'), /Invalid revision/);
});
