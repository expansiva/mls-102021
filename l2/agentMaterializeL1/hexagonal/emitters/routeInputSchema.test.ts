/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeInputSchema.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { checkRouteInput } from '/_102034_/l1/server/layer_2_controllers/routeInput.js';
import { ontologyEntity } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeDescription.js';
import { routeInputSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeInputSchema.js';

const CONTRACT = `export type Money = string;
export interface Line { itemId: string; quantity: number; unitPrice?: Money; }
export interface Extra extends Line { note: string }
export interface ShelfContracts {
  'shelf.desk.change': {
    kind: 'cmd';
    writes: 'Item.update';
    input: {
      id: string;
      version: number;
      boxId: string;
      pieces: number;
      weight?: number;
      active: boolean;
      owner?: { id: string; nick?: string };
      details: { price?: Money | null; state: 'on' | 'off' | null; mode?: 'a' | 'b'; note?: string | null };
      lines: Line[];
    };
  };
  'shelf.desk.list': { kind: 'qry'; input: { page: number; pageSize: number } };
  'shelf.desk.none': { kind: 'qry'; input: Record<string, never> };
  'shelf.desk.open': { kind: 'cmd'; input: { extra: Record<string, string> } };
  'shelf.desk.either': { kind: 'cmd'; input: { target: { a: string } | { b: string } } };
  'shelf.desk.extended': { kind: 'cmd'; input: { rows: Array<Extra> } };
}
`;

const ITEM = ontologyEntity({ entityId: 'Item', record: { fields: { pieces: { type: 'integer' }, lines: { type: 'list', fields: { quantity: { type: 'integer' } } } } } })!;
const ENTITIES = new Map([['Item', ITEM], ['Box', ontologyEntity({ entityId: 'Box' })!]]);
const schemaOf = (route: string) => routeInputSchema(CONTRACT, route, ENTITIES, 'Item');

const refused = (params: unknown, route: string): string => {
  try { checkRouteInput(params, schemaOf(route)); } catch (error) { return (error as Error).message; }
  return '';
};

void test('d1_548 s1: the schema of a command, a page and an empty input', () => {
  const change = schemaOf('shelf.desk.change');
  assert.deepEqual(change.required, ['id', 'version', 'boxId', 'pieces', 'active', 'details', 'lines']);
  assert.deepEqual(change.properties.id, { type: 'string', minLength: 1 });
  assert.deepEqual(change.properties.boxId, { type: 'string', minLength: 1 });
  assert.deepEqual(change.properties.version, { type: 'integer' });
  assert.deepEqual(change.properties.pieces, { type: 'integer' });
  assert.deepEqual(change.properties.weight, { type: 'number' });
  assert.deepEqual(change.properties.details, { type: 'object', additionalProperties: false, required: ['state'], properties: {
    price: { type: 'string', pattern: '^-?[0-9]+(\\.[0-9]+)?$', nullable: true },
    state: { type: 'string', enum: ['on', 'off', null], nullable: true },
    mode: { type: 'string', enum: ['a', 'b'] },
    note: { type: 'string', nullable: true },
  } });
  assert.deepEqual(change.properties.lines, { type: 'array', items: { type: 'object', additionalProperties: false, required: ['itemId', 'quantity'], properties: {
    itemId: { type: 'string', minLength: 1 }, quantity: { type: 'integer' }, unitPrice: { type: 'string', pattern: '^-?[0-9]+(\\.[0-9]+)?$' },
  } } });
  assert.deepEqual(schemaOf('shelf.desk.list').properties, { page: { type: 'integer', minimum: 1 }, pageSize: { type: 'integer', minimum: 1 } });
  assert.deepEqual(schemaOf('shelf.desk.none'), { type: 'object', properties: {}, additionalProperties: false });
});

void test('d1_548 s1: checkRouteInput takes the right input unchanged and refuses the wrong one', () => {
  const least = { id: 'i1', version: 1, boxId: 'b1', pieces: 0, active: false, details: { state: null }, lines: [] as unknown[] };
  const full = { ...least, weight: 1.5, owner: { id: 'o1', nick: '' }, details: { price: '-1.999', state: 'on', mode: 'b', note: null }, lines: [{ itemId: 'x', quantity: 2, unitPrice: '3' }] };
  for (const params of [least, full]) {
    const before = JSON.stringify(params);
    assert.equal(refused(params, 'shelf.desk.change'), '');
    assert.equal(JSON.stringify(params), before);
  }
  const wrong: Array<[unknown, RegExp]> = [
    [{}, /id is required/u],
    [{ ...least, id: undefined }, /id/u],
    [{ ...least, id: null }, /id must be a string/u],
    [{ ...least, id: '' }, /id must not be empty/u],
    [{ ...least, boxId: '' }, /boxId must not be empty/u],
    [{ ...least, version: 1.5 }, /version must be an integer/u],
    [{ ...least, pieces: '1' }, /pieces must be an integer/u],
    [{ ...least, owner: {} }, /owner\.id is required/u],
    [{ ...least, owner: null }, /owner must be an object/u],
    [{ ...least, details: { state: 'gone' } }, /details\.state is not an allowed option/u],
    [{ ...least, details: { state: null, price: 'ten' } }, /details\.price has an invalid format/u],
    [{ ...least, lines: [{ itemId: 'x', quantity: 1.5 }] }, /lines\[0\]\.quantity must be an integer/u],
    [{ ...least, lines: [{ quantity: 1 }] }, /lines\[0\]\.itemId is required/u],
    [{ ...least, more: 1 }, /more is not allowed/u],
  ];
  for (const [params, message] of wrong) assert.match(refused(params, 'shelf.desk.change'), message);
  assert.match(refused({ page: 0, pageSize: 10 }, 'shelf.desk.list'), /page is below the minimum/u);
  assert.match(refused({ pageSize: 10 }, 'shelf.desk.list'), /page is required/u);
  assert.equal(refused({ page: 1, pageSize: 10 }, 'shelf.desk.list'), '');
  assert.equal(refused({}, 'shelf.desk.none'), '');
  assert.match(refused({ a: 1 }, 'shelf.desk.none'), /a is not allowed/u);
});

void test('d1_548 s1: a shape the schema cannot say stops with the route and the path', () => {
  assert.throws(() => schemaOf('shelf.desk.open'), /route shelf\.desk\.open .*: extra is the type Record/u);
  assert.throws(() => schemaOf('shelf.desk.either'), /route shelf\.desk\.either .*: target is a union of objects/u);
  assert.throws(() => schemaOf('shelf.desk.extended'), /route shelf\.desk\.extended .*: rows is the type Extra/u);
  assert.throws(() => schemaOf('shelf.desk.absent'), /route shelf\.desk\.absent has no type/u);
});
