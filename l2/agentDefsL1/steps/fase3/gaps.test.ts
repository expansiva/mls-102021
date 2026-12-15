/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/gaps.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { checkGapGroups, decisionParameters, gapCauses, gapName, parseWriteDecision, type DecisionGap } from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';
import { checkNeeds, heldNames, isHeldLeaf, unavailableNames, type NeedsFacts, type PortFunction } from '/_102021_/l2/agentDefsL1/steps/fase3/needs.js';
import type { L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const facts = (patch: Partial<NeedsFacts> = {}): NeedsFacts => ({
  inputLeaves: ['id'],
  outputLeaves: ['km', 'late'],
  derived: ['details.km'],
  known: ['Vehicle', 'details.km', 'km', 'locate_byName', 'locate_byTag', 'Vehicle.rule'],
  rules: ['Vehicle.rule'],
  unavailable: ['locate_byTag', 'VehiclePort.locate_byTag'],
  ...patch,
});

const need = (patch: Partial<L1Need> = {}): L1Need => ({
  needId: 'look',
  purpose: 'Look',
  params: [{ name: 'id', type: 'string', from: 'input.id' }],
  wants: ['km', 'late'],
  writes: false,
  rules: [],
  interpretations: [],
  paging: null,
  ...patch,
});

void test('fase3 conference: a gap cites something that is missing', () => {
  const asks = [need()];
  // The leaf `late` has no L4 field: a gap that names it passes.
  assert.deepEqual(checkNeeds(facts(), asks, [{ basedOn: ['late'] }]), []);
  // A port function the package marks UNAVAILABLE passes too.
  assert.deepEqual(checkNeeds(facts({ outputLeaves: ['km'] }), [need({ wants: ['km'] })], [{ basedOn: ['VehiclePort.locate_byTag'] }]), []);
  // A gap that cites only L4 names and working ports is no gap: it is a reading, or the Row already carries it.
  const refused = checkNeeds(facts({ outputLeaves: ['km'] }), [need({ wants: ['km'] })], [{ basedOn: ['Vehicle.details.km', 'locate_byName'] }]);
  assert.match(refused.join('\n'), /gap 1 cites nothing that is missing/);
  assert.match(refused.join('\n'), /interpretations/);
  assert.match(checkNeeds(facts({ outputLeaves: ['km'] }), [need({ wants: ['km'] })], [{ basedOn: [] }]).join('\n'), /gap 1 cites nothing that is missing/);
});

void test('fase3 unavailableNames reads the mark of the port note, the function and what the def says is missing', () => {
  const ports: PortFunction[] = [
    { port: 'VehiclePort', name: 'locate_byTag', input: 'tag: string', output: 'Row[]', description: '[locate.byTag] finds | UNAVAILABLE: always throws AppError X 501' },
    { port: 'DriverPort', name: 'edit', input: 'id: string', output: 'Row', description: '[edit] edits | PARTLY UNAVAILABLE: throws AppError Y 501 for what is missing (missing: removeRole, other)' },
    { port: 'DriverPort', name: 'read_byId', input: 'id: string', output: 'Row', description: '[read.byId] reads' },
  ];
  assert.deepEqual(unavailableNames(ports).sort(), ['DriverPort.edit', 'VehiclePort.locate_byTag', 'edit', 'locate_byTag', 'other', 'removeRole']);
});

void test('fase3 a leaf the gap names is held: it goes to no decision', () => {
  assert.equal(isHeldLeaf('veiculo.preventivaVencida', [{ basedOn: ['veiculo.preventivaVencida', 'someRule'] }]), true);
  assert.equal(isHeldLeaf('rows[].avisoPreventiva', [{ basedOn: ['avisoPreventiva'] }]), true);
  assert.equal(isHeldLeaf('rows[].plate', [{ basedOn: ['avisoPreventiva'] }]), false);
});

const gaps: DecisionGap[] = [
  { endpoint: 'a.p.one', what: 'no tag lookup', basedOn: ['VehiclePort.locate_byTag', 'locate_byName'] },
  { endpoint: 'a.p.two', what: 'cannot list', basedOn: ['locate_byTag'] },
  { endpoint: 'a.p.two', what: 'cannot find all', basedOn: ['VehiclePort.locate_byTag', 'other'] },
];

void test('fase3 gap groups: each gap falls in exactly one group, and two names for one missing thing share a group', () => {
  assert.deepEqual(gapCauses(gaps), ['VehiclePort.locate_byTag', 'locate_byName', 'locate_byTag', 'other'].sort((a, b) => a.localeCompare(b, 'en')));
  assert.deepEqual([0, 1, 2].map(index => gapName(gaps, index)), ['a.p.one#1', 'a.p.two#1', 'a.p.two#2']);
  const good = [
    { cause: 'VehiclePort.locate_byTag', routes: ['a.p.one', 'a.p.two'], what: 'no tag lookup' },
    { cause: 'locate_byTag', routes: ['a.p.two'], what: 'same, other name' },
  ];
  // Two gaps with names that differ can share one group; here gap two#2 cites VehiclePort.locate_byTag and gap two#1 locate_byTag, in different groups.
  assert.deepEqual(checkGapGroups(gaps, good), []);
  // A gap in no group.
  assert.match(checkGapGroups(gaps, [good[0]!]).join('\n'), /gap a\.p\.two#1 is in no group/);
  // A gap in two groups: one#1 cites two names and both groups name its route.
  const twice = [...good, { cause: 'locate_byName', routes: ['a.p.one'], what: 'x' }];
  assert.match(checkGapGroups(gaps, twice).join('\n'), /gap a\.p\.one#1 is in more than one group/);
  // A cause outside the closed list, a route without gap, a group with no gap.
  const bad = [...good, { cause: 'invented', routes: ['a.p.nowhere'], what: 'x' }];
  const text = checkGapGroups(gaps, bad).join('\n');
  assert.match(text, /cause invented is not a name the gaps cite/);
  assert.match(text, /names a\.p\.nowhere, which has no gap/);
});

void test('fase3 decision tool: cause and routes are closed enums built from the gaps, and there is no group without gaps', () => {
  const parameters = decisionParameters(gaps) as unknown as { required: string[]; properties: { gapGroups: { items: { properties: { cause: { enum: string[] }; routes: { items: { enum: string[] } } } } } } };
  assert.deepEqual(parameters.required, ['decisions', 'samePurposePairs', 'gapGroups']);
  assert.deepEqual(parameters.properties.gapGroups.items.properties.cause.enum, gapCauses(gaps));
  assert.deepEqual(parameters.properties.gapGroups.items.properties.routes.items.enum, ['a.p.one', 'a.p.two']);
  assert.equal((decisionParameters([]) as unknown as { properties: { gapGroups: { maxItems: number } } }).properties.gapGroups.maxItems, 0);
  const parsed = parseWriteDecision([{ type: 'flexible', result: { toolName: 'writeDecision', arguments: { decisions: [], samePurposePairs: [], gapGroups: [{ cause: 'x', routes: ['r'], what: 'w' }] } } }]);
  assert.deepEqual(parsed.gapGroups, [{ cause: 'x', routes: ['r'], what: 'w' }]);
  assert.throws(() => parseWriteDecision([{ type: 'flexible', result: { toolName: 'writeDecision', arguments: { decisions: [], samePurposePairs: [] } } }]), /gapGroups/);
});

void test('d1_474 s6f: the held names are what the gaps cite and the need does not ask for', () => {
  const gaps = [
    { basedOn: ['vehicles', 'input.page', 'items', 'hasMore'] },
    { basedOn: ['vehicles.overdue', 'nextKm', 'a rule id'] },
  ];
  // `vehicles` is given by the L4 (the need wants `vehicles.id`); an input is not held.
  assert.deepEqual(heldNames(['vehicles.id', 'vehicles[].km'], gaps), ['items', 'hasMore', 'vehicles.overdue', 'nextKm', 'a rule id']);
  assert.deepEqual(heldNames(['vehicles.id'], []), []);
});
