/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { buildEndpointRequests, type EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import {
  checkEndpointAnswer,
  endpointFacts,
  endpointSignature,
  parseEndpointAnswer,
  type EndpointAnswer,
  type EndpointFacts,
  type EndpointSliceAnswer,
} from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function need(partial: Partial<L1Need> & Pick<L1Need, 'needId'>): L1Need {
  return {
    purpose: '',
    params: [{ name: 'code', type: 'string', from: 'input.code', dest: 'filter' }],
    wants: ['rows[].label'],
    writes: false,
    rules: [],
    interpretations: [],
    paging: null,
    entity: 'Item',
    candidateRules: ['keepShape'],
    ...partial,
  };
}

function route(requests: L1Need[]): EndpointRoutePlan {
  return { pageId: 'page', routeId: 'listItems', kind: 'qry', actors: ['clerk'], access: { actors: ['clerk'], grants: [], scope: 'organization' }, requests, divergences: [] };
}

function facts(): EndpointFacts {
  return {
    entities: [{
      entityId: 'Item',
      fields: [
        { path: 'label', type: 'string', derived: false },
        { path: 'score', type: 'number', derived: true },
      ],
      ruleIds: ['keepShape'],
      references: [{ field: 'binId', to: 'Bin' }],
    }, {
      entityId: 'Bin',
      fields: [{ path: 'code', type: 'string', derived: false }],
      ruleIds: [],
      references: [],
    }, {
      entityId: 'Other',
      fields: [{ path: 'note', type: 'string', derived: false }],
      ruleIds: [],
      references: [],
    }],
    derivedRules: new Map([['Item.score', ['keepShape']]]),
    portNames: ['ItemPort'],
    portFunctions: ['locate_byName'],
  };
}

function slice(partial: Partial<EndpointSliceAnswer> = {}): EndpointSliceAnswer {
  return {
    key: 'page.listItems#list:Item',
    purpose: 'List the items.',
    filters: [{ param: 'code', fields: ['label'], how: 'the text is contained in the label' }],
    rules: ['keepShape'],
    computed: [],
    interpretations: [],
    gaps: [],
    ...partial,
  };
}

const KEY = 'page.listItems#list:Item';

void test('a right answer passes and each rule rejects its own mistake', () => {
  const plan = route([need({ needId: KEY, wants: ['rows[].label', 'rows[].score'] })]);
  const known = facts();
  assert.deepEqual(checkEndpointAnswer(plan, known, { slices: [slice()] }), []);

  const cases: Array<[string, EndpointAnswer, string]> = [
    ['a-missing', { slices: [] }, 'key: missing'],
    ['a-extra', { slices: [slice(), slice({ key: 'other' })] }, 'key: not a request'],
    ['a-repeat', { slices: [slice(), slice()] }, 'key: repeated'],
    ['b-missing-filter', { slices: [slice({ filters: [] })] }, 'filters: parameter code'],
    ['b-extra-filter', { slices: [slice({ filters: [{ param: 'page', fields: ['label'], how: 'page' }] })] }, 'is not a filter'],
    ['c-unknown-field', { slices: [slice({ filters: [{ param: 'code', fields: ['missing'], how: 'no field' }] })] }, 'filters.fields'],
    ['c-fk-field', { slices: [slice({ filters: [{ param: 'code', fields: ['code'], how: 'the bin code' }] })] }, ''],
    ['d-rule', { slices: [slice({ rules: ['madeUp'] })] }, 'rules:'],
    ['e-leaf', { slices: [slice({ computed: [{ leaf: 'rows[].other', rules: [], from: ['label'], how: 'sum' }] })] }, 'computed.leaf'],
    ['e-derived', { slices: [slice({ computed: [{ leaf: 'rows[].score', rules: [], from: ['label'], how: 'the score' }] })] }, 'derived by an L4 rule'],
    ['e-from', { slices: [slice({ computed: [{ leaf: 'rows[].label', rules: [], from: [], how: 'copy' }] })] }, 'computed.from'],
    ['f-gap', { slices: [slice({ gaps: [{ what: 'no port', basedOn: [] }] })] }, 'gaps.basedOn'],
    ['f-reading', { slices: [slice({ interpretations: [{ reading: 'trim spaces', basedOn: [] }] })] }, 'interpretations.basedOn'],
    ['g-purpose', { slices: [slice({ purpose: 'List the items for the caf\u00e9.' })] }, 'purpose:'],
  ];
  for (const [name, answer, snippet] of cases) {
    const errors = checkEndpointAnswer(plan, known, answer);
    if (snippet === '') assert.deepEqual(errors, [], name);
    else assert.ok(errors.some(error => error.includes(snippet)), `${name}: ${errors.join(' | ')}`);
  }
});

void test('the signature changes when a field of any entity changes', async () => {
  const plan = route([need({ needId: KEY })]);
  const base = inventoryOf('note');
  const changedUnused = inventoryOf('note changed');
  const changedUsed = inventoryOf('note', 'label changed');
  assert.notEqual(await endpointSignature(plan, base), await endpointSignature(plan, changedUnused));
  assert.notEqual(await endpointSignature(plan, base), await endpointSignature(plan, changedUsed));
});

function inventoryOf(otherNote: string, itemLabel = 'string'): ModuleInventory {
  return {
    moduleName: 'shelf',
    routes: [],
    actors: [],
    grants: [],
    rules: [],
    entities: [
      { entityId: 'Item', title: 'Item', description: '', kind: 'record', className: 'Item', roleTag: '', fields: [{ path: 'label', type: itemLabel, required: true, derived: false, description: '' }], capabilities: [], ruleIds: ['keepShape'], events: [], references: [] },
      { entityId: 'Other', title: 'Other', description: '', kind: 'record', className: 'Other', roleTag: '', fields: [{ path: 'note', type: otherNote, required: false, derived: false, description: '' }], capabilities: [], ruleIds: [], events: [], references: [] },
    ],
  };
}

void test('inventory reads enum values and leaves a field without values undefined', () => {
  const contract = `/// <mls fileReference="_1_/l2/shelf/web/contracts/bins.defs.ts" enhancement="_blank"/>

export interface ItemRow { id: string }
export interface ShelfContracts {
  /**
   * Purpose: List items.
   * Input: The page.
   * Processing: Pages the rows.
   * Output: The page.
   */
  'shelf.bins.listItems': {
    kind: 'qry';
    input: { page: number };
    output: { items: ItemRow[] };
    rules: [];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
}
`;
  const entity = {
    entityId: 'Item', title: 'Item', description: '', kind: 'record', class: 'Item', roleTag: '',
    rules: [],
    record: { fields: {
      status: { type: 'enum', required: true, values: [{ value: 'open', title: 'Open' }, { value: 'shut', title: 'Shut' }] },
      label: { type: 'string', required: true },
    } },
    capabilities: {},
  };
  const inventory = inventoryFromFiles([
    { path: 'l2/shelf/web/contracts/bins.defs.ts', text: contract },
    { path: 'l4/shelf/ontology/Item.defs.ts', text: `export const definition = ${JSON.stringify(entity)} as const;\n` },
  ]);
  const fields = inventory.entities.find(item => item.entityId === 'Item')?.fields ?? [];
  assert.deepEqual(fields.find(field => field.path === 'status')?.values, ['open', 'shut']);
  assert.equal(fields.find(field => field.path === 'label')?.values, undefined);
});

void test('parseEndpointAnswer reads the tool payload', () => {
  const parsed = parseEndpointAnswer({ type: 'flexible', result: { toolName: 'writeEndpointNeeds', arguments: { slices: [slice()] } } });
  assert.equal(parsed.slices[0]?.key, KEY);
  assert.throws(() => parseEndpointAnswer({ type: 'flexible', result: { toolName: 'writeNeeds', arguments: { slices: [] } } }), /writeEndpointNeeds/);
});

interface V2Need {
  purpose?: string;
  wants?: string[];
  rules?: string[];
  params?: Array<{ name?: string; purpose?: string }>;
  computed?: Array<{ leaf?: string; rules?: string[]; from?: string[]; how?: string }>;
  interpretations?: Array<{ reading?: string; basedOn?: string[] }>;
}

void test('replay of the previous needs answers is measured, not required to pass', () => {
  const root = path.join(HERE, 'fixtures', 'frota');
  const files = readTree(root).filter(file => !file.path.startsWith('replay/'));
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  const known = endpointFacts(inventory, stage1, stage2);
  const replayDir = path.join(root, 'replay');
  const names = readdirSync(replayDir).filter(name => name.endsWith('.json')).sort((a, b) => a.localeCompare(b, 'en'));
  assert.ok(names.length > 0);
  for (const name of names) {
    const parts = name.replace(/\.json$/u, '').split('--');
    const pageId = parts[1] ?? '';
    const action = parts[2] ?? '';
    const routePlan = plan.routes.find(item => item.pageId === pageId && (item.routeId === action || item.routeId.endsWith(`.${action}`)));
    if (!routePlan) throw new Error(`replay ${name} does not match a route`);
    const raw = JSON.parse(readFileSync(path.join(replayDir, name), 'utf8')) as { needs?: V2Need[] };
    if (!Array.isArray(raw.needs)) throw new Error(`replay ${name} has no needs`);
    const answer = convertNeeds(raw.needs, routePlan);
    const errors = checkEndpointAnswer(routePlan, known, answer);
    console.log(errors.length === 0 ? `${pageId}.${action}: pass` : `${pageId}.${action}: ${errors.join(' | ')}`);
  }
});

/** Test-only map from the previous needs answer onto the closed tool. */
function convertNeeds(needs: readonly V2Need[], routePlan: EndpointRoutePlan): EndpointAnswer {
  const used = new Set<string>();
  const slices = needs.map(needRow => {
    const request = bestRequest(needRow, routePlan, used);
    used.add(request.needId);
    const filterParams = request.params.filter(param => param.dest === 'filter');
    return {
      key: request.needId,
      purpose: needRow.purpose ?? '',
      filters: filterParams.map(param => ({
        param: param.name,
        fields: [],
        how: needRow.params?.find(item => item.name === param.name)?.purpose ?? '',
      })),
      rules: (needRow.rules ?? []).filter((rule): rule is string => typeof rule === 'string'),
      computed: (needRow.computed ?? []).map(row => ({
        leaf: row.leaf ?? '',
        rules: row.rules ?? [],
        from: row.from ?? [],
        how: row.how ?? '',
      })),
      interpretations: (needRow.interpretations ?? []).map(row => ({ reading: row.reading ?? '', basedOn: row.basedOn ?? [] })),
      gaps: [],
    };
  });
  return { slices };
}

function bestRequest(needRow: V2Need, routePlan: EndpointRoutePlan, used: ReadonlySet<string>): L1Need {
  const wants = new Set((needRow.wants ?? []).map(leafName));
  let best: L1Need | undefined;
  let score = -1;
  for (const request of routePlan.requests) {
    if (used.has(request.needId)) continue;
    const overlap = request.wants.filter(leaf => wants.has(leafName(leaf))).length;
    const entityHit = request.entity && (needRow.wants ?? []).some(leaf => leaf.includes(request.entity ?? '')) ? 1 : 0;
    const writeHit = request.slice === 'write' && (needRow.wants ?? []).length === 0 ? 1 : 0;
    const total = overlap * 10 + entityHit + writeHit;
    if (total > score) {
      score = total;
      best = request;
    }
  }
  if (!best) throw new Error(`no slice for ${routePlan.pageId}.${routePlan.routeId}`);
  return best;
}

function leafName(pathName: string): string {
  return pathName.replaceAll('[]', '').split('.').pop() ?? pathName;
}

void test('a gap that cites an entity, a port or a stored field is refused; a derived field, a rule id and an unknown name are accepted', () => {
  const plan = route([need({ needId: KEY })]);
  const known = facts();
  const gap = (basedOn: string[]): EndpointAnswer => ({ slices: [slice({ gaps: [{ what: 'missing', basedOn }] })] });
  const hit = (basedOn: string[]): boolean => checkEndpointAnswer(plan, known, gap(basedOn)).some(error => error.includes('exists in the L4'));
  assert.equal(hit(['Item']), true, 'entity id');
  assert.equal(hit(['Shelf']), false, 'unknown entity');
  assert.equal(hit(['ItemPort']), true, 'port name');
  assert.equal(hit(['locate_byName']), true, 'port function');
  assert.equal(hit(['read_byId']), false, 'unknown function');
  assert.equal(hit(['label']), true, 'stored field');
  assert.equal(hit(['Item.label']), true, 'stored field with the entity prefix');
  assert.equal(hit(['Item.details.label']), false, 'suffix is not the path');
  assert.equal(hit(['score']), false, 'derived field');
  assert.equal(hit(['Item.score']), false, 'derived field with the entity prefix');
  assert.equal(hit(['keepShape']), false, 'rule id alone');
  assert.equal(hit(['missingLeaf']), false, 'name the L4 does not have');
});

interface ReplayGapFile {
  routes: Array<{ name: string; slices: Array<{ key: string; gaps: Array<{ what?: string; basedOn: string[] }> }> }>;
}

void test('replay of the 24 recorded gaps refuses only a name the L4 already has', () => {
  const root = path.join(HERE, 'fixtures', 'frota');
  const files = readTree(root).filter(file => !file.path.startsWith('replay'));
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  const known = endpointFacts(inventory, stage1, stage2);
  const replay = JSON.parse(readFileSync(path.join(root, 'replay784428d5.json'), 'utf8')) as ReplayGapFile;
  let count = 0;
  for (const row of replay.routes) {
    const routePlan = plan.routes.find(item => item.routeId === row.name);
    if (!routePlan) throw new Error(`replay route ${row.name} does not match a route`);
    for (const recorded of row.slices) {
      const request = routePlan.requests.find(item => item.needId === recorded.key);
      if (!request) throw new Error(`replay slice ${recorded.key} is not a request`);
      for (const gap of recorded.gaps) {
        count += 1;
        const answer: EndpointAnswer = {
          slices: routePlan.requests.map(item => slice({
            key: item.needId,
            rules: [],
            filters: item.params.filter(param => param.dest === 'filter').map(param => ({ param: param.name, fields: [], how: 'match' })),
            gaps: item.needId === recorded.key ? [{ what: 'missing name', basedOn: gap.basedOn }] : [],
          })),
        };
        const errors = checkEndpointAnswer(routePlan, known, answer).filter(error => error.includes('exists in the L4'));
        const refused = errors.length > 0;
        console.log(`${refused ? 'refuse' : 'accept'}\t${recorded.key}\t${gap.basedOn.join(', ')}`);
        const expected = REPLAY_REFUSED[count - 1];
        assert.equal(refused, expected, `${recorded.key} ${gap.basedOn.join(', ')}: ${errors.join(' | ')}`);
      }
    }
  }
  assert.equal(count, 24);
});

/** Written verdicts for the 24 recorded gaps, in report order. */
const REPLAY_REFUSED = [
  false, true, true, true, false, true, false, true, true, false,
  false, false, true, false, true, false, true, true, true, true,
  true, true, false, true,
];

function readTree(root: string): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      out.push({ path: path.relative(root, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}
