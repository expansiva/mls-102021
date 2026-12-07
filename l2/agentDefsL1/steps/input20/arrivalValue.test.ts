/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/arrivalValue.test.ts" enhancement="_blank"/>

// d1_425 s1 and s2: the empty rows of an arrival map that are an enum or text field ask for a fixed value (the prose of the event says it); the answer is checked by code; a value that passes closes the row
// (no open need) and goes to the map as `{ field, value }` and to the report as `arrivalValues`. The fixtures are the L4 of the financeiro and of the controleEstoque, copied as text.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import type { D1InputProblem, D1PendingArrival } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { ARRIVAL_VALUE_PATH, arrivalValueConforms, arrivalValueGaps, arrivalValueRoute, arrivalValuesOf } from '/_102021_/l2/agentDefsL1/steps/input20/arrivalValue.js';
import { consumeLinesOf, deriveConsumeRequests } from '/_102021_/l2/agentDefsL1/steps/input20/deriveConsume.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { arrivalValueUnits, buildResolveReceipt, checkResolveReply, isArrivalValueUnit } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { resolveTool, resolveCallHumanPrompt } from '/_102021_/l2/agentDefsL1/steps/resolve25/worker.js';
import { D1_RESOLVE_VERSION, type D1ResolveWork } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';

function fixture(name: string): unknown {
  return parseD1Source(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'), 'defs');
}

function gapsOf() {
  const financeiro = fixture('arrivalValue/financeiro.integration.defs.txt') as Record<string, unknown>;
  const estoque = fixture('arrivalValue/controleEstoque.integration.defs.txt') as Record<string, unknown>;
  const titulo = fixture('painelFinanceiro/Titulo.defs.txt');
  const pagador = fixture('painelFinanceiro/Pagador.defs.txt');
  const movement = fixture('arrivalValue/StockMovement.defs.txt');
  return {
    financeiro: arrivalValueGaps({ lines: consumeLinesOf(financeiro), entities: { Titulo: titulo, Pagador: pagador } }),
    estoque: arrivalValueGaps({ lines: consumeLinesOf(estoque), entities: { StockMovement: movement } }),
  };
}

void test('the four empty rows that are text or enum ask; the record and date rows do not', () => {
  const { financeiro, estoque } = gapsOf();
  assert.deepEqual(financeiro.map(gap => [gap.consumes, gap.field, gap.kind]), [
    ['comandaRestaurante.comandaFechada', 'Titulo.origem', 'text'],
    ['mensalidadesAcademia.mensalidadeGerada', 'Titulo.origem', 'text'],
    ['ordenServicio.ordenEntregada', 'Titulo.origem', 'text'],
  ]);
  assert.deepEqual(estoque.map(gap => [gap.consumes, gap.field, gap.kind, gap.candidates]), [['compras.entradaEstoqueRegistrada', 'StockMovement.movementType', 'enum', ['entry', 'exit']]]);
  const asked = [...financeiro, ...estoque].map(gap => gap.field);
  assert.equal(asked.some(field => /pagadorId|vencimento|productId/u.test(field)), false);
});

void test('a held arrival asks too, and the question carries the event, the field and the values with their titles', () => {
  const { financeiro, estoque } = gapsOf();
  const academia = financeiro.find(gap => gap.consumes === 'mensalidadesAcademia.mensalidadeGerada')!;
  assert.ok(academia.reason.includes('A mensalidade gerada na academia chega como um título a receber'), 'the description of the event');
  assert.ok(academia.reason.includes('restaurante, academia, assistência técnica'), 'the description of the field');
  assert.equal(academia.verbatim.includes('restaurante, academia, assistência técnica'), true);
  assert.ok(estoque[0].reason.includes('- entry (Entrada)'), estoque[0].reason);
  assert.ok(estoque[0].reason.includes('- exit (Saída)'));
});

void test('the check: text must be written as the description of the field has it; an enum value must be one of the values', () => {
  const { financeiro, estoque } = gapsOf();
  const text = financeiro[0];
  assert.equal(arrivalValueConforms(text, 'restaurante'), 'restaurante');
  assert.equal(arrivalValueConforms(text, 'academia'), 'academia');
  assert.equal(arrivalValueConforms(text, 'assistência técnica'), 'assistência técnica');
  assert.equal(arrivalValueConforms(text, 'Restaurante'), '', 'capital');
  assert.equal(arrivalValueConforms(text, 'restaurante.'), '', 'punctuation that the description does not have');
  assert.equal(arrivalValueConforms(text, 'assistencia tecnica'), '', 'accents');
  assert.equal(arrivalValueConforms(text, 'restaur'), '', 'a piece of a word');
  assert.equal(arrivalValueConforms(text, ' academia'), '', 'spaces around');
  assert.equal(arrivalValueConforms(text, 'none'), '');
  assert.equal(arrivalValueConforms(text, ''), '');
  assert.equal(arrivalValueConforms(estoque[0], 'entry'), 'entry');
  assert.equal(arrivalValueConforms(estoque[0], 'entrada'), '', 'the title is not the value');
  assert.equal(arrivalValueConforms(estoque[0], 'none'), '');
});

void test('the unit of resolve25: free text for a text field, closed candidates for an enum, none last, and the tool takes the free string', () => {
  const { financeiro, estoque } = gapsOf();
  const [text] = arrivalValueUnits([financeiro[0]]).map(unit => ({ unitId: 'r0', ...unit }));
  const [enumUnit] = arrivalValueUnits(estoque).map(unit => ({ unitId: 'r1', ...unit }));
  assert.equal(isArrivalValueUnit(text), true);
  assert.equal(text.route, arrivalValueRoute('comandaRestaurante.comandaFechada', 'Titulo.origem'));
  assert.deepEqual([text.gaps[0].path, text.gaps[0].kind, text.gaps[0].candidates, text.gaps[0].free], [ARRIVAL_VALUE_PATH, 'arrivalValue', ['none'], true]);
  assert.deepEqual([enumUnit.gaps[0].candidates, enumUnit.gaps[0].free], [['entry', 'exit', 'none'], undefined]);
  const textTool = resolveTool(text).function.parameters as { properties: { answers: { properties: { g0: Record<string, unknown> } } } };
  assert.equal(textTool.properties.answers.properties.g0.enum, undefined, 'free text has no enum');
  const enumTool = resolveTool(enumUnit).function.parameters as { properties: { answers: { properties: { g0: Record<string, unknown> } } } };
  assert.deepEqual(enumTool.properties.answers.properties.g0.enum, ['entry', 'exit', 'none']);
  assert.match(resolveCallHumanPrompt({ unit: text }), /^The fixed value of comandaRestaurante\.comandaFechada:Titulo\.origem\./u);
  assert.match(resolveCallHumanPrompt({ unit: text }), /Answer: the text itself, or none\./u, 'a free gap does not list candidates');
  assert.match(resolveCallHumanPrompt({ unit: enumUnit }), /Candidates: entry, exit, none\./u);
});

void test('a free answer that fails the check is none, with no problem and no repair; one that passes is kept; the receipt keeps both', () => {
  const { financeiro } = gapsOf();
  const [unit] = arrivalValueUnits([financeiro[0]]).map(item => ({ unitId: 'r0', ...item }));
  const good = checkResolveReply(unit, { answers: { g0: 'restaurante' } });
  assert.deepEqual([good.answers.g0, good.problems], ['restaurante', []]);
  const bad = checkResolveReply(unit, { answers: { g0: 'Restaurante' } });
  assert.deepEqual([bad.answers.g0, bad.problems], ['none', []]);
  const work: D1ResolveWork = { schemaVersion: D1_RESOLVE_VERSION, project: 1, moduleName: 'm', sourceKey: 's', units: [unit], repairs: 0 };
  const receipt = buildResolveReceipt(work, [{ unitId: 'r0', status: 'parsed', trace: '', unitAttempts: 1, planId: 'p', calls: 1, answers: good.answers }]);
  assert.deepEqual(receipt.routes[0].answers.map(answer => [answer.path, answer.choice, answer.call]), [[ARRIVAL_VALUE_PATH, 'restaurante', 'p']]);
});

void test('the values that passed come back from the answers; a row with no accepted answer is absent', () => {
  const { financeiro, estoque } = gapsOf();
  const answers = new Map([
    [arrivalValueRoute('comandaRestaurante.comandaFechada', 'Titulo.origem'), [{ path: ARRIVAL_VALUE_PATH, choice: 'restaurante' }]],
    [arrivalValueRoute('mensalidadesAcademia.mensalidadeGerada', 'Titulo.origem'), [{ path: ARRIVAL_VALUE_PATH, choice: 'Academia' }]],
    [arrivalValueRoute('compras.entradaEstoqueRegistrada', 'StockMovement.movementType'), [{ path: ARRIVAL_VALUE_PATH, choice: 'entry' }]],
  ]);
  assert.deepEqual(arrivalValuesOf([...financeiro, ...estoque], answers), [
    { consumes: 'comandaRestaurante.comandaFechada', field: 'Titulo.origem', value: 'restaurante' },
    { consumes: 'compras.entradaEstoqueRegistrada', field: 'StockMovement.movementType', value: 'entry' },
  ]);
});

// s2: the def gets the value.

const ONTOLOGY = '2026-09-17-ns5-ontology-v3.1';
const entity = (entityId: string, fields: Record<string, unknown>) => ({ schemaVersion: ONTOLOGY, entityId, kind: 'entity', record: { fields } });
const ITEM = entity('Item', { qty: { type: 'number', required: true, description: 'n' }, channel: { type: 'string', required: true, description: 'Channel of the sale: shop, online or phone.' } });
const SELLER = { integration: { outbound: [{ id: 'arrived', kind: 'event', event: 'arrived', on: 'Lot.qty' }] }, entities: [entity('Lot', { qty: { type: 'number', required: true, description: 'n' } })] };

function arrival(maps: unknown[], values: Array<{ consumes: string; field: string; value: string }> = [], body: unknown = ITEM) {
  const problems: D1InputProblem[] = [];
  const pending: D1PendingArrival[] = [];
  const lines = consumeLinesOf({ inbound: [{ id: 'arrived', kind: 'event', from: 'seller', event: 'arrived', description: 'A sale made online arrives.', entityEffects: [{ entityId: 'Item', effects: ['create'] }], maps }] });
  const requests = deriveConsumeRequests({ moduleName: 'stock', lines, usecases: [], problems, entities: { Item: body }, plannedIds: new Map(), removedIds: new Set(), takenPages: new Set(), arrivalSiblings: { seller: SELLER }, pendingArrivals: pending, arrivalValues: values });
  return { lines, requests, pending, problems };
}

void test('s2: a row with a value that passed is no open need; the map gets { field, value } in the order of the maps, next to the copy rows', () => {
  const value = { consumes: 'seller.arrived', field: 'Item.channel', value: 'online' };
  const { requests, pending } = arrival([{ field: 'Item.qty', from: 'Lot.qty' }, { field: 'Item.channel', from: '' }], [value]);
  assert.deepEqual(pending, []);
  assert.deepEqual(requests[0]?.inboundMaps, [{ field: 'Item.qty', from: 'Lot.qty' }, { field: 'Item.channel', value: 'online' }]);
});

void test('s2: the arrival stays held while another need is open, and the value is still there for the report', () => {
  const value = { consumes: 'seller.arrived', field: 'Item.channel', value: 'online' };
  const held = arrival([{ field: 'Item.qty', from: '' }, { field: 'Item.channel', from: '' }], [value]);
  assert.deepEqual(held.requests, []);
  assert.deepEqual(held.pending.map(row => row.needs.map(need => need.field)), [['Item.qty']], 'only the row with no value is open');
  const gaps = arrivalValueGaps({ lines: held.lines, entities: { Item: ITEM } });
  assert.deepEqual(gaps.map(gap => gap.field), ['Item.channel'], 'the held arrival asks for the text row; the number row has no question');
});

void test('s2: with no value the arrival is what it was, byte for byte', () => {
  const only = entity('Item', { qty: { type: 'number', required: true, description: 'n' } });
  const plain = arrival([{ field: 'Item.qty', from: 'Lot.qty' }], undefined, only);
  const withEmpty = arrival([{ field: 'Item.qty', from: 'Lot.qty' }], [], only);
  assert.equal(JSON.stringify(plain.requests), JSON.stringify(withEmpty.requests));
  assert.deepEqual(plain.requests[0]?.inboundMaps, [{ field: 'Item.qty', from: 'Lot.qty' }]);
});
