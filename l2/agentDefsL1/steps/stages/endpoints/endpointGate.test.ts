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

const KEY = 'page.listItems#list:Item';

function prose(partial: Partial<EndpointAnswer> = {}): EndpointAnswer {
  return {
    needs: [
      'From the record identified by input.parentId, I need the id and the label.',
      'For the same record, I need the count given by the rule keepShape.',
    ],
    gaps: [],
    ...partial,
  };
}

void test('a right answer passes and the form rejects an empty sentence, a wrong function and a name the L4 already has', () => {
  const plan = route([need({ needId: KEY })]);
  const known = facts();
  assert.deepEqual(checkEndpointAnswer(plan, known, prose(), 'listItems'), []);

  const pending = 'The L4 does not define tint (pending in Improve).';
  const withGap = prose({ needs: [pending], gaps: [{ what: 'no tint', basedOn: ['tint'] }] });
  assert.deepEqual(checkEndpointAnswer(plan, known, withGap, 'listItems'), []);

  const uncited = prose({ gaps: [{ what: 'no tint', basedOn: ['tint'] }] });
  assert.deepEqual(checkEndpointAnswer(plan, known, uncited, 'listItems'), [], 'gap-not-cited');

  const cases: Array<[string, EndpointAnswer, string | undefined, string]> = [
    ['empty-needs', prose({ needs: [] }), undefined, 'at least one sentence'],
    ['blank-sentence', prose({ needs: ['  '] }), undefined, 'empty sentence'],
    ['wrong-function', prose(), 'list_items', 'function:'],
    ['gap-in-l4', prose({ needs: ['Item is missing (pending in Improve).'], gaps: [{ what: 'the record', basedOn: ['Item'] }] }), undefined, 'exists in the L4'],
  ];
  for (const [name, answer, functionName, snippet] of cases) {
    const errors = checkEndpointAnswer(plan, known, answer, functionName);
    assert.ok(errors.some(error => error.includes(snippet)), `${name}: ${errors.join(' | ')}`);
  }
});

void test('d1_514 g2: with the entities a route uses, the signature moves only with those entities', async () => {
  const plan = route([need({ needId: KEY })]);
  const base = inventoryOf('note');
  const changedUnused = inventoryOf('note changed');
  const changedUsed = inventoryOf('note', 'label changed');
  const scope = ['Item'];
  assert.equal(await endpointSignature(plan, base, undefined, scope), await endpointSignature(plan, changedUnused, undefined, scope), 'a field of an entity the route does not use');
  assert.notEqual(await endpointSignature(plan, base, undefined, scope), await endpointSignature(plan, changedUsed, undefined, scope), 'a field of an entity the route uses');
  assert.notEqual(await endpointSignature(plan, base), await endpointSignature(plan, changedUnused), 'no scope: every entity counts, as before');
});

void test('the signature changes when a field of any entity changes', async () => {
  const plan = route([need({ needId: KEY })]);
  const base = inventoryOf('note');
  const changedUnused = inventoryOf('note changed');
  const changedUsed = inventoryOf('note', 'label changed');
  assert.notEqual(await endpointSignature(plan, base), await endpointSignature(plan, changedUnused));
  assert.notEqual(await endpointSignature(plan, base), await endpointSignature(plan, changedUsed));
  assert.notEqual(await endpointSignature(plan, base), await endpointSignature(plan, base, 'needs-objects'), 'a row of another answer format is not reused');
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

void test('d1_501: endpoint facts keep collection only on the L4 list, and an entity without a list stays unchanged', () => {
  const withList = `export const definition = ${JSON.stringify({
    entityId: 'Ledger', title: 'Ledger', description: '', kind: 'record', class: 'Ledger', roleTag: '',
    rules: [],
    record: { fields: {
      details: { type: 'object', fields: {
        ledger: { type: 'object', fields: {
          rates: { type: 'object', collection: true, fields: {
            itemId: { type: 'string', required: true },
            amount: { type: 'number', required: true },
          } },
          note: { type: 'string' },
        } },
      } },
    } },
    capabilities: {},
  })} as const;\n`;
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
  const listed = endpointFacts(inventoryFromFiles([
    { path: 'l2/shelf/web/contracts/bins.defs.ts', text: contract },
    { path: 'l4/shelf/ontology/Ledger.defs.ts', text: withList },
  ]));
  const rates = listed.entities[0]?.fields ?? [];
  const byPath = Object.fromEntries(rates.map(field => [field.path, field]));
  assert.equal(byPath['details.ledger.rates']?.collection, true);
  assert.equal('collection' in (byPath['details.ledger.note'] ?? {}), false);
  assert.equal('collection' in (byPath['details.ledger.rates.itemId'] ?? {}), false);
  assert.equal('collection' in (byPath['details.ledger.rates.amount'] ?? {}), false);

  const plain = endpointFacts(inventoryFromFiles([
    { path: 'l2/shelf/web/contracts/bins.defs.ts', text: contract },
    { path: 'l4/shelf/ontology/Item.defs.ts', text: `export const definition = ${JSON.stringify({
      entityId: 'Item', title: 'Item', description: '', kind: 'record', class: 'Item', roleTag: '',
      rules: ['keepShape'],
      record: { fields: { label: { type: 'string', required: true } } },
      capabilities: {},
    })} as const;\n` },
  ]));
  assert.deepEqual(plain.entities, [{
    entityId: 'Item',
    fields: [{ path: 'label', type: 'string', derived: false }],
    ruleIds: ['keepShape'],
    references: [],
  }]);
});

void test('parseEndpointAnswer reads the tool payload', () => {
  const parsed = parseEndpointAnswer({ type: 'flexible', result: { toolName: 'writeEndpointNeeds', arguments: prose() } });
  assert.equal(parsed.needs.length, 2);
  assert.throws(() => parseEndpointAnswer({ type: 'flexible', result: { toolName: 'writeNeeds', arguments: prose() } }), /writeEndpointNeeds/);
});

void test('a gap whose name is absent from needs, and is not an L2 name, a port or L4 data, is accepted', () => {
  const plan = route([need({ needId: KEY })]);
  const known = facts();
  const answer: EndpointAnswer = {
    needs: ['From the record identified by input.parentId, I need the id and the label.'],
    gaps: [{ what: 'no shade', basedOn: ['shade'] }],
  };
  assert.deepEqual(checkEndpointAnswer(plan, known, answer, 'listItems'), []);
});

void test('a port function is not a gap; missing L4 data is, and an answer with no gap stays accepted', () => {
  const plan = route([need({ needId: KEY, wants: ['rows[].label'], entity: 'Ticket' })]);
  const known = facts();
  known.portNames = ['TicketPort'];
  const pending = (name: string): EndpointAnswer => ({
    needs: [`The L4 does not define ${name} (pending in Improve).`],
    gaps: [{ what: 'missing', basedOn: [name] }],
  });
  const refused = checkEndpointAnswer(plan, known, pending('TicketPort.update'));
  assert.ok(refused.some(error => error.includes('gaps 0 basedOn: TicketPort.update is a port of the L1, not L4 data; use the port functions listed')), refused.join(' | '));
  assert.deepEqual(checkEndpointAnswer(plan, known, pending('dueDate')), []);
  assert.deepEqual(checkEndpointAnswer(plan, known, {
    needs: ['I need the label from the record.'],
    gaps: [],
  }), []);
});

void test('a contract output leaf is not a gap; missing L4 data is, and a rule citation needs no gap', () => {
  const plan = route([need({ needId: KEY, wants: ['rows[].overdueFlag'], entity: 'Ticket', candidateRules: ['ticketOverdue'], rules: ['ticketOverdue'] })]);
  const known = facts();
  const pending = (name: string): EndpointAnswer => ({
    needs: [`The L4 does not define ${name} (pending in Improve).`],
    gaps: [{ what: 'missing', basedOn: [name] }],
  });
  const refused = checkEndpointAnswer(plan, known, pending('overdueFlag'));
  assert.ok(refused.some(error => error.includes('gaps 0 basedOn: overdueFlag is a name the L2 contract asks for, not L4 data; name the L4 data that is missing')), refused.join(' | '));
  assert.deepEqual(checkEndpointAnswer(plan, known, pending('dueDate')), []);
  assert.deepEqual(checkEndpointAnswer(plan, known, {
    needs: ['I need overdueFlag by the rule ticketOverdue.'],
    gaps: [],
  }), []);
});

void test('a gap that cites an entity, a port or a stored field is refused; a derived field, a rule id and an unknown name are accepted', () => {
  const plan = route([need({ needId: KEY, wants: ['rows[].title'] })]);
  const known = facts();
  const gap = (basedOn: string[]): EndpointAnswer => ({
    needs: basedOn.map(name => `The L4 does not define ${name} (pending in Improve).`),
    gaps: [{ what: 'missing', basedOn }],
  });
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
          needs: gap.basedOn.map(name => `The L4 does not define ${name} (pending in Improve).`),
          gaps: [{ what: 'missing name', basedOn: gap.basedOn }],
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
