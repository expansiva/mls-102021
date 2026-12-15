/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/settle.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { gapKey, matchNeeds, needContent, settleAnswer } from '/_102021_/l2/agentDefsL1/steps/fase3/settle.js';
import type { L1Gap, L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const need = (patch: Partial<L1Need> = {}): L1Need => ({
  needId: 'list', purpose: 'List the vehicles', params: [{ name: 'q', type: 'string', from: 'input.q' }], wants: ['rows[].id', 'rows[].plate'], writes: false, rules: ['keep'], interpretations: [], paging: null, ...patch,
});
const gap = (basedOn: string[], what = 'text', cause = `l4Gap.${basedOn[0]}`): L1Gap => ({ what, basedOn, cause });

void test('d1_476 s2: the content of a need ignores the purpose, the name of a parameter, the readings and the needId', () => {
  const base = needContent(need());
  assert.equal(needContent(need({ needId: 'other', purpose: 'Another words', params: [{ name: 'search', type: 'string', from: 'input.q' }], interpretations: [{ reading: 'r', basedOn: ['x'], cause: 'ambiguity.x' }] })), base);
  assert.equal(needContent(need({ wants: ['rows[].plate', 'rows[].id'] })), base, 'the order of the fields is not content');
  assert.notEqual(needContent(need({ wants: ['rows[].id'] })), base);
  assert.notEqual(needContent(need({ rules: ['keep', 'more'] })), base);
  assert.notEqual(needContent(need({ writes: true })), base);
  assert.notEqual(needContent(need({ params: [{ name: 'q', type: 'string', from: 'input.page' }] })), base);
});

void test('d1_476 s2: a gap is its family and the names it cites, never its text', () => {
  assert.equal(gapKey(gap(['a', 'b'], 'one text')), gapKey(gap(['b', 'a'], 'another text')));
  assert.notEqual(gapKey(gap(['a'])), gapKey(gap(['a'], 'text', 'l2Contract.a')));
  assert.notEqual(gapKey(gap(['a'])), gapKey(gap(['a', 'c'])));
});

void test('d1_476 s2: needs match by content, and the new need takes the old needId where the content is the same', () => {
  const match = matchNeeds([need({ needId: 'listaVeiculos' })], [need({ needId: 'selecaoFrota', purpose: 'Other words' })]);
  assert.equal(match.sameContent, true);
  assert.equal(match.needs[0].needId, 'listaVeiculos');
  const changed = matchNeeds([need({ needId: 'listaVeiculos' })], [need({ needId: 'selecaoFrota', wants: ['rows[].id'] })]);
  assert.equal(changed.sameContent, false);
  assert.deepEqual(changed.changed, ['selecaoFrota']);
  assert.equal(changed.needs[0].needId, 'selecaoFrota', 'a need that matched nothing keeps its own id');
  // ... unless an old need that matched another content already holds that id.
  const clash = matchNeeds([need({ needId: 'a' })], [need({ needId: 'b' }), need({ needId: 'a', wants: ['rows[].id'] })]);
  assert.deepEqual(clash.needs.map(item => item.needId), ['a', 'a2']);
  // A parameter that comes from another need follows the new id of that need.
  const chained = matchNeeds([need({ needId: 'a' }), need({ needId: 'b', wants: ['rows[].id'], params: [{ name: 'x', type: 'string', from: 'a.rows[].id' }] })], [need({ needId: 'first' }), need({ needId: 'second', wants: ['rows[].id'], params: [{ name: 'x', type: 'string', from: 'first.rows[].id' }] })]);
  assert.equal(chained.sameContent, true);
  assert.equal(chained.needs[1].params[0].from, 'a.rows[].id');
});

void test('d1_476 s2: the old answer stays, whole, when the content is the same, no gap and the direct slice did not change', () => {
  const old = [need({ needId: 'listaVeiculos' })];
  const fresh = [need({ needId: 'selecaoFrota', purpose: 'Other words' })];
  const kept = settleAnswer({ oldNeeds: old, oldGaps: [], newNeeds: fresh, newGaps: [], directChanges: [] });
  assert.equal(kept.keep, 'prior');
  assert.deepEqual(kept.needs, old, 'byte for byte the old answer, with its purpose and its needId');
  // Only the needId changed: the old one stays.
  assert.equal(settleAnswer({ oldNeeds: old, oldGaps: [], newNeeds: [need({ needId: 'x' })], newGaps: [], directChanges: [] }).needs[0].needId, 'listaVeiculos');
});

void test('d1_476 s2: the new answer enters when the direct slice changed, when the content changed, or when either answer has a gap', () => {
  const old = [need({ needId: 'a' })];
  // Same content, the direct slice changed: the new answer enters, with the old needId.
  const direct = settleAnswer({ oldNeeds: old, oldGaps: [], newNeeds: [need({ needId: 'b', purpose: 'New words' })], newGaps: [], directChanges: ['rule:keep'] });
  assert.equal(direct.keep, 'new');
  assert.equal(direct.needs[0].needId, 'a');
  assert.equal(direct.needs[0].purpose, 'New words');
  assert.equal(direct.withoutDirectCause, false);
  // The content changed with nothing direct: the new answer enters and the route is flagged for reading.
  const moved = settleAnswer({ oldNeeds: old, oldGaps: [], newNeeds: [need({ wants: ['rows[].id'] })], newGaps: [], directChanges: [] });
  assert.equal(moved.keep, 'new');
  assert.equal(moved.withoutDirectCause, true);
  // A gap in the old answer, or in the new one: always the new answer, even with the same content.
  const withGap = [gap(['overdue'])];
  assert.equal(settleAnswer({ oldNeeds: old, oldGaps: withGap, newNeeds: old, newGaps: withGap, directChanges: [] }).keep, 'new');
  assert.equal(settleAnswer({ oldNeeds: old, oldGaps: [], newNeeds: old, newGaps: withGap, directChanges: [] }).keep, 'new');
  assert.equal(settleAnswer({ oldNeeds: old, oldGaps: withGap, newNeeds: old, newGaps: [], directChanges: [] }).keep, 'new');
});
