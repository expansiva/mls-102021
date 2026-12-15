/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/report.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { derivedWarnings, settleLines, type SettleView } from '/_102021_/l2/agentDefsL1/steps/fase3/report.js';
import { describeChange } from '/_102021_/l2/agentDefsL1/steps/fase3/settle.js';
import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { L1Need, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const view = (patch: Partial<SettleView> = {}): SettleView => ({ keep: 'prior', contentSame: true, hadGap: false, directChanges: [], withoutDirectCause: false, changedNeeds: [], before: 'copy', ...patch });

void test('d1_476 s5: the line of a route says kept, new with its cause, changed without direct cause, the contract and the missing record', () => {
  assert.match(settleLines(view()).join('\n'), /earlier answer kept: same content, no gap, same direct slice of the L4 \(before: copy\)/);
  assert.match(settleLines(view({ keep: 'new', directChanges: ['rule:keep'] })).join('\n'), /new answer entered: same content; direct slice changed: rule:keep/);
  const unexplained = settleLines(view({ keep: 'new', contentSame: false, changedNeeds: ['list'], withoutDirectCause: true, diff: ['need list: wants -rows[].plate'] })).join('\n');
  assert.match(unexplained, /CHANGED WITHOUT DIRECT CAUSE/);
  assert.match(unexplained, /keep=<route> gives the earlier answer back/);
  assert.match(unexplained, /need list: wants -rows\[\]\.plate/);
  assert.match(settleLines(view({ contract: 'changed', keep: 'new', directChanges: ['contract:shape'] })).join('\n'), /form of the contract changed/);
  assert.match(settleLines(view({ contractText: true })).join('\n'), /text of the contract changed \(not direct/);
  assert.match(settleLines(view({ before: 'missing', keep: 'new', directChanges: ['(no slice of the L4 of before)'] })).join('\n'), /no record of the L4 of before: everything counted as changed/);
  assert.match(settleLines(view({ explicit: true })).join('\n'), /given back by keep=/);
  assert.match(settleLines(view({ keep: 'new', hadGap: true, contentSame: false, changedNeeds: ['a'] })).join('\n'), /a route with a gap always receives the new answer/);
});

const need = (patch: Partial<L1Need> = {}): L1Need => ({ needId: 'list', purpose: 'List', params: [{ name: 'q', type: 'string', from: 'input.q' }], wants: ['rows[].id', 'rows[].plate'], writes: false, rules: ['keep'], interpretations: [], paging: null, ...patch });

void test('d1_476 s5: what moved in the answer, by need', () => {
  assert.deepEqual(describeChange([need()], [need({ wants: ['rows[].id', 'rows[].km'], rules: [] })]), ['need list: wants +rows[].km -rows[].plate; rules -keep']);
  assert.deepEqual(describeChange([need()], [need(), need({ needId: 'extra', wants: ['rows[].id'] })]), ['need extra is new (wants rows[].id)']);
  assert.deepEqual(describeChange([need(), need({ needId: 'other', wants: ['rows[].id'] })], [need()]), ['need other is gone']);
  assert.deepEqual(describeChange([need()], [need({ writes: true })]), ['need list: writes false -> true']);
});

const inventory = {
  entities: [
    { entityId: 'Vehicle', fields: [{ path: 'details.km', derived: true }], references: [] },
    { entityId: 'Fueling', fields: [{ path: 'km', derived: false }], references: [{ field: 'vehicleId', to: 'Vehicle', required: true }] },
    { entityId: 'Note', fields: [], references: [] },
  ],
} as unknown as ModuleInventory;
const usecase = (name: string, entity: string): { name: string; def: L1UsecaseDef } => ({ name, def: { reads: [{ entity }], writes: [] } as unknown as L1UsecaseDef });

void test('d1_476 s5: one warning line per entity that changed, with the kept use cases that return a derived field of an entity linked to it', () => {
  const kept = [usecase('listVehicles', 'Vehicle'), usecase('listNotes', 'Note')];
  assert.deepEqual(derivedWarnings(inventory, ['Fueling', 'Fueling'], kept), ['kept: returns a derived field, and Fueling changed: listVehicles']);
  assert.deepEqual(derivedWarnings(inventory, ['Note'], kept), [], 'an entity that is not linked does not warn');
  assert.deepEqual(derivedWarnings(inventory, ['Vehicle'], kept), [], 'the owner itself is a direct change, not a warning');
});
