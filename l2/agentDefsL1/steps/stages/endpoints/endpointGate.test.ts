/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { inventoryFromFiles, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import type { EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import {
  checkEndpointAnswer,
  endpointFacts,
  endpointSignature,
  parseEndpointAnswer,
  type EndpointAnswer,
} from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';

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

const KEY = 'page.listItems#list:Item';

function prose(partial: Partial<EndpointAnswer> = {}): EndpointAnswer {
  return {
    needs: [
      'From the record identified by input.parentId, I need the id and the label.',
      'For the same record, I need the count given by the rule keepShape.',
    ],
    ...partial,
  };
}

void test('a right answer passes and the form rejects no sentence, an empty sentence and a wrong function', () => {
  const plan = route([need({ needId: KEY })]);
  assert.deepEqual(checkEndpointAnswer(plan, prose(), 'listItems'), []);

  const cases: Array<[string, EndpointAnswer, string | undefined, string]> = [
    ['empty-needs', prose({ needs: [] }), undefined, 'at least one sentence'],
    ['blank-sentence', prose({ needs: ['  '] }), undefined, 'empty sentence'],
    ['wrong-function', prose(), 'list_items', 'function:'],
  ];
  for (const [name, answer, functionName, snippet] of cases) {
    const errors = checkEndpointAnswer(plan, answer, functionName);
    assert.ok(errors.some(error => error.includes(snippet)), `${name}: ${errors.join(' | ')}`);
  }
});

void test('d1_528 s3: stage 3 accepts an answer with only needs, a name the L4 does not have included', () => {
  const plan = route([need({ needId: KEY })]);
  const answer = parseEndpointAnswer({ needs: ['From input.code, I need the tint of the record.'] });
  assert.deepEqual(answer, { needs: ['From input.code, I need the tint of the record.'] });
  assert.deepEqual(checkEndpointAnswer(plan, answer), []);
  assert.throws(() => parseEndpointAnswer({ sentences: [] }), /requires needs/);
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
