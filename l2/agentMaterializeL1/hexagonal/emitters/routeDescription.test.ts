/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeDescription.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { emitPage } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/pageEmitter.js';
import { describeRoute, ontologyEntity } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeDescription.js';
import { routeInputSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeInputSchema.js';
import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';

const PROJECT = 102096;
const MODULE = 'shelf';

const CONTRACT = `export type Money = string;
export interface ShelfContracts {
  /**
   * Purpose: Change an item. The price is checked.
   */
  'shelf.desk.change': {
    kind: 'cmd';
    writes: 'Item.update';
    input: { id: string; version: number; owner: { id: string }; details: { price?: Money | null; state?: 'on' | 'off'; note?: string } };
    access: { actors: ['clerk']; grants: ['all']; scope: 'organization' };
  };
  /** Purpose: List the items. */
  'shelf.desk.list': {
    kind: 'qry';
    input: { page: number; pageSize: number };
    access: { actors: ['clerk']; grants: ['all']; scope: 'organization' };
  };
  /** Purpose: Add many. */
  'shelf.desk.addMany': {
    kind: 'cmd';
    writes: 'Item.create';
    input: { names: string[] };
    access: { actors: ['clerk']; grants: ['all']; scope: 'organization' };
  };
}
`;

const ITEM = ontologyEntity({
  entityId: 'Item', title: 'Item of the shelf',
  record: { fields: { details: { type: 'object', fields: { price: { type: 'money' }, note: { type: 'text' }, state: { type: 'enum', title: 'State', values: [{ value: 'on', title: 'On' }, { value: 'off' }] } } } } },
});
const ENTITIES = new Map([['Item', ITEM!]]);

void test('d1_547 s2: the leaves of a command, a paged query and a route with no description', () => {
  const change = describeRoute(CONTRACT, 'shelf.desk.change', ENTITIES, '').describe;
  assert.deepEqual(change, {
    kind: 'cmd', title: 'Change an item.', actors: ['clerk'],
    inputs: [
      { path: 'id', required: true, type: 'uuid', role: 'ref' },
      { path: 'version', required: true, type: 'number', role: 'version' },
      { path: 'owner.id', required: true, type: 'uuid', role: 'ref' },
      { path: 'details.price', type: 'money' },
      { path: 'details.state', type: 'enum', label: 'State', values: [{ value: 'on', label: 'On' }, { value: 'off', label: 'off' }] },
      { path: 'details.note', type: 'text' },
    ],
    action: 'Item.update', purpose: 'Change an item. The price is checked.', subject: 'Item of the shelf',
  });
  assert.deepEqual(describeRoute(CONTRACT, 'shelf.desk.list', ENTITIES, 'Item').describe, { kind: 'qry', title: 'List the items.', actors: ['clerk'], inputs: [], paged: true });
  assert.match(describeRoute(CONTRACT, 'shelf.desk.addMany', ENTITIES, '').reason, /names is a list or an open object/u);
});

void test('d1_547 s2: the contract wins over an L4 type that does not fit, a link is a ref, and an omitted input is named', () => {
  const contract = `export interface C {
  /** Purpose: Find. */
  'shelf.desk.find': {
    kind: 'qry';
    input: { number?: string; boxId?: string; keptIn?: string; state?: 'on' | 'gone'; tags?: string[] };
    access: { actors: ['clerk']; grants: [] };
  };
}
`;
  const item = ontologyEntity({ entityId: 'Item', record: { fields: {
    number: { type: 'integer' }, keptIn: { type: 'record', to: ['Box'] }, state: { type: 'enum', title: 'State', values: [{ value: 'on', title: 'On' }] },
  } } })!;
  const found = describeRoute(contract, 'shelf.desk.find', new Map([['Item', item], ['Box', ontologyEntity({ entityId: 'Box' })!]]), 'Item');
  assert.deepEqual(found.describe?.inputs, [
    { path: 'number', type: 'string' },
    { path: 'boxId', type: 'string', role: 'ref' },
    { path: 'keptIn', type: 'record', role: 'ref' },
    { path: 'state', type: 'enum', label: 'state', values: [{ value: 'on', label: 'on' }, { value: 'gone', label: 'gone' }] },
  ]);
  assert.deepEqual(found.omitted, ['tags']);
});

void test('d1_547 s2: the emitted page and assembly compile against the types of the platform', () => {
  const describe = describeRoute(CONTRACT, 'shelf.desk.change', ENTITIES, '').describe;
  const contract = `/_${PROJECT}_/l2/${MODULE}/web/contracts/desk.js`;
  const input = routeInputSchema(CONTRACT, 'shelf.desk.change', ENTITIES, '');
  const source = emitPage({ project: PROJECT, moduleName: MODULE, page: 'shelf', contract, routes: [{ route: 'shelf.desk.change', functionName: 'change', body: '  void actor;\n  return { ok: true, data: null, error: null };', usecases: [], access: { actors: ['clerk'], grants: [] }, input, describe }] });
  assert.match(source, /^import \{ checkRouteInput, type RouteInputSchema \} from '\/_102034_\/l1\/server\/layer_2_controllers\/routeInput\.js';$/mu);
  assert.match(source, /actorOf\(input\.ctx, roles\);\n  checkRouteInput\(input\.request\.params, changeInput\);\n  void actor;/u);
  assert.equal(source.includes('checkInput'), false);
  const stub = `export function actorOf(..._a: unknown[]): unknown { return null; }
export function authorizeRoute(..._a: unknown[]): string[] { return []; }
export const callRead = 0, callWrite = 0, checkInput = 0, pick = 0, projectOutput = 0;
`;
  assert.equal(compileUsecaseTree({
    project: PROJECT, moduleName: MODULE, usecaseRel: 'layer_1_external/http_controllers/shelf.ts', source,
    siblings: [{ rel: 'layer_1_external/assembly.ts', text: stub }, { rel: `../../l2/${MODULE}/web/contracts/desk.ts`, text: CONTRACT }],
  }), '');
  const assembly = emitAssembly({ moduleName: MODULE, project: PROJECT, title: 'Shelf', entities: [], grants: [] });
  assert.match(assembly, /export const moduleDescription: ModuleDescription = \{"title":"Shelf"\};/u);
  assert.equal(assembly.includes('"publishes"'), false);
});
