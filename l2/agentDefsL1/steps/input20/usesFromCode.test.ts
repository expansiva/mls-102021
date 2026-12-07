/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/usesFromCode.test.ts" enhancement="_blank"/>

// d1_428: the usecases the code called beyond the plan go back to the `uses` of the request, last and in order; one the plan dropped is named, not added; no record, nothing changes.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1SelectedRequest } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { applyAccumulatedUses, usesAccumulatedOf } from '/_102021_/l2/agentDefsL1/steps/input20/usesFromCode.js';

const request = (route: string, uses: string[]): D1SelectedRequest => ({ route, pageId: route.split('.')[1], kind: 'qry', writes: '', outputs: [], params: [], uses });
const USECASES = ['listA', 'listB', 'listC', 'getD'].map(usecaseId => ({ usecaseId }));

void test('the record is read by route, in order, without repeats; what is not a list of ids is left out', () => {
  assert.deepEqual(usesAccumulatedOf({ accumulated: [
    { pageId: 'p', route: 'm.p.a', uses: ['listB', 'listC', 'listB'] },
    { pageId: 'p', route: 'm.p.b', uses: [] },
    { pageId: 'p', route: 'm.p.c', uses: [1, null, 'getD'] },
    { pageId: 'p', uses: ['x'] },
  ] }), { 'm.p.a': ['listB', 'listC'], 'm.p.c': ['getD'] });
  assert.deepEqual(usesAccumulatedOf(null), {});
  assert.deepEqual(usesAccumulatedOf({ additions: [] }), {});
});

void test('the usecases come back last, in the order of the record, and are told apart from the plan', () => {
  const requests = [request('m.p.a', ['listA']), request('m.p.b', ['listA'])];
  const dropped = applyAccumulatedUses(requests, USECASES, { 'm.p.a': ['listC', 'listB'] });
  assert.deepEqual(dropped, []);
  assert.deepEqual(requests[0].uses, ['listA', 'listC', 'listB']);
  assert.deepEqual(requests[0].fromCode, ['listC', 'listB']);
  assert.deepEqual(requests[1].uses, ['listA']);
  assert.equal(requests[1].fromCode, undefined, 'a route with no record is as before');
});

void test('a usecase the plan already has stays where the plan put it and is not marked as from the code', () => {
  const requests = [request('m.p.a', ['listB', 'listA'])];
  applyAccumulatedUses(requests, USECASES, { 'm.p.a': ['listA', 'listC'] });
  assert.deepEqual(requests[0].uses, ['listB', 'listA', 'listC']);
  assert.deepEqual(requests[0].fromCode, ['listC']);
});

void test('a usecase the plan no longer has is not added and is named; no record changes nothing', () => {
  const requests = [request('m.p.a', ['listA'])];
  assert.deepEqual(applyAccumulatedUses(requests, USECASES, { 'm.p.a': ['gone', 'listB'] }), [{ route: 'm.p.a', usecaseId: 'gone' }]);
  assert.deepEqual(requests[0].uses, ['listA', 'listB']);
  const untouched = [request('m.p.a', ['listA'])];
  assert.deepEqual(applyAccumulatedUses(untouched, USECASES, undefined), []);
  assert.deepEqual(applyAccumulatedUses(untouched, USECASES, {}), []);
  assert.deepEqual(untouched, [request('m.p.a', ['listA'])]);
});

void test('the record is read from the module, and from its _old when the New Release moved it; the module wins; none or a broken one reads as no record', async () => {
  const { installStudio, seed } = await import('/_102021_/l2/agentDefsL1/helpers/d1TestHost.js');
  const { readUsesAccumulated } = await import('/_102021_/l2/agentDefsL1/steps/input20/io.js');
  const host = installStudio(900428);
  const put = (module: string, text: string): void => { seed(host, { project: 900428, level: 1, folder: `${module}/pipeline/agentMaterializeL1`, shortName: 'usesFromCode', extension: '.json' }, text); };
  const report = (uses: string[]): string => JSON.stringify({ additions: [], accumulated: [{ pageId: 'p', route: 'm.p.a', uses }] });
  assert.equal(await readUsesAccumulated(900428, 'm'), undefined, 'no file');
  put('m_old', report(['listB']));
  assert.deepEqual(await readUsesAccumulated(900428, 'm'), { 'm.p.a': ['listB'] }, 'only the _old has it (the New Release moved the module)');
  put('m', report(['listC']));
  assert.deepEqual(await readUsesAccumulated(900428, 'm'), { 'm.p.a': ['listC'] }, 'the module wins over its _old');
  put('m', JSON.stringify({ additions: [] }));
  assert.equal(await readUsesAccumulated(900428, 'm'), undefined, 'a report with nothing accumulated: no record');
  put('m', '{ not json');
  assert.equal(await readUsesAccumulated(900428, 'm'), undefined, 'a broken file: no record');
});
