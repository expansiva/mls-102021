/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/improveGroups.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import { L1_DEFS_SCHEMA_VERSION, type L1Gap } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { generationUnfinishedOf, groupGaps, groupOf, isContractName, missingDefinitionOf, proposedChangeOf, readingCauseOf } from '/_102021_/l2/agentDefsL1/steps/fase3/improveGroups.js';
import { contributionsOf } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { l4NamesFrom } from '/_102021_/l2/agentDefsL1/steps/publish/runPublish.js';
import { stampGapCause } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';

const kinds = { names: new Set(['ruleA', 'fieldB', 'Plan.interval']), rules: new Set(['ruleA']), fields: new Set(['fieldB', 'Plan.interval', 'Veiculo.details.plate', 'details.plate']), grants: new Set(['grantX']) };
const gap = (what: string, basedOn: string[], cause = `l4Gap.${basedOn[0]}`): L1Gap => ({ what, basedOn, cause });

void test('d1_475 s5: gaps that cite a common name are one group, and the name is the one most gaps cite', () => {
  const groups = groupGaps([
    { route: 'm.a.one', gap: gap('one needs a km', ['ruleA', 'Plan.interval']) },
    { route: 'm.a.two', gap: gap('two needs a km', ['ruleA']) },
    { route: 'm.b.three', gap: gap('three needs a mark', ['kmMark', 'Plan.interval']) },
    { route: 'm.c.four', gap: gap('four needs a color', ['color']) },
  ], kinds);
  assert.deepEqual(groups.map(group => [group.cause, group.routes]), [
    ['l4Gap.color', ['m.c.four']],
    ['l4Gap.ruleA', ['m.a.one', 'm.a.two', 'm.b.three']],
  ]);
  assert.deepEqual(groups[1].whats, ['one needs a km', 'two needs a km', 'three needs a mark']);
});

void test('d1_475 s5: a tie goes to a rule of the L4, then to a field, then to the alphabet; the gaps of the contract are a group of their own', () => {
  const tie = groupGaps([{ route: 'm.a.one', gap: gap('x', ['zeta', 'fieldB', 'ruleA', 'alpha']) }], kinds);
  assert.equal(tie[0].name, 'ruleA');
  const field = groupGaps([{ route: 'm.a.one', gap: gap('x', ['zeta', 'fieldB', 'alpha']) }], kinds);
  assert.equal(field[0].name, 'fieldB');
  const alpha = groupGaps([{ route: 'm.a.one', gap: gap('x', ['zeta', 'alpha']) }], kinds);
  assert.equal(alpha[0].name, 'alpha');
  const mixed = groupGaps([
    { route: 'm.a.one', gap: gap('l4', ['ruleA']) },
    { route: 'm.a.one', gap: gap('contract', ['ruleA'], 'l2Contract.ruleA') },
  ], kinds);
  assert.deepEqual(mixed.map(group => group.cause), ['l2Contract.ruleA', 'l4Gap.ruleA']);
  assert.equal(groupOf(mixed, 'm.a.one', mixed[1].items[0].gap)?.family, mixed[1].family);
});

void test('d1_475 s5: the request is a change asked for, in one line, with each text once; the framing follows the L4', () => {
  const groups = groupGaps([
    { route: 'm.a.one', gap: gap('First text.\nsecond   line', ['ruleA']) },
    { route: 'm.a.two', gap: gap('First text. second line', ['ruleA']) },
    { route: 'm.a.three', gap: gap('Another text.', ['ruleA']) },
  ], kinds);
  assert.equal(proposedChangeOf(groups[0], kinds.names), 'Change the module definition so that it states everything ruleA needs to be applied. What is missing today: First text. second line Another text.');
  const absent = groupGaps([{ route: 'm.a.one', gap: gap('Needs it.', ['newThing']) }], kinds);
  assert.equal(proposedChangeOf(absent[0], kinds.names), 'Change the module definition so that it defines newThing. What is missing today: Needs it.');
  assert.doesNotMatch(proposedChangeOf(absent[0], kinds.names), /\n/);
});

void test('d1_475 s6: the error of a route with a gap names the missing thing by the L4, in both wordings, and lists the contract gap too', () => {
  const groups = groupGaps([
    { route: 'm.a.one', gap: gap('lacks the km', ['ruleA']) },
    { route: 'm.a.one', gap: gap('lacks a mark', ['newMark']) },
    { route: 'm.a.one', gap: gap('the contract asks one record and the module answers a list', ['veiculos'], 'l2Contract.veiculos') },
  ], kinds);
  const items = (route: string, list: L1Gap[]) => list.flatMap(one => { const group = groupOf(groups, route, one); return group ? [{ gap: one, group }] : []; });
  const present = groups.find(group => group.name === 'ruleA')!.items[0].gap;
  const absent = groups.find(group => group.name === 'newMark')!.items[0].gap;
  const contract = groups.find(group => group.family === 'l2Contract')!.items[0].gap;
  assert.equal(missingDefinitionOf(items('m.a.one', [present]), kinds.names).message, 'This route cannot answer: the module definition is incomplete for ruleA.');
  assert.equal(missingDefinitionOf(items('m.a.one', [absent]), kinds.names).message, 'This route cannot answer: the module definition is missing newMark.');
  const both = missingDefinitionOf(items('m.a.one', [present, absent, contract]), kinds.names);
  assert.equal(both.message, 'This route cannot answer: the module definition is incomplete for ruleA and is missing newMark.');
  assert.equal(both.code, 'MODULE_DEFINITION_MISSING');
  assert.equal(both.status, 501);
  assert.equal(both.improve, 'l4Gap.ruleA');
  assert.deepEqual(both.details.missing.map(item => item.cause), ['l4Gap.ruleA', 'l4Gap.newMark', 'l2Contract.veiculos']);
  // A route with only a contract gap says that the contract and the definition disagree.
  assert.match(missingDefinitionOf(items('m.a.one', [contract]), kinds.names).message, /the contract of the route does not match the module definition \(veiculos\)/);
});

void test('d1_475 s6: a route the generator could not close answers ROUTE_UNAVAILABLE, never MODULE_DEFINITION_MISSING', () => {
  const error = generationUnfinishedOf('FASE3_CALL_LIMIT: stopped after 2 calls');
  assert.equal(error.code, 'ROUTE_UNAVAILABLE');
  assert.equal(error.status, 501);
  assert.equal(error.message, 'This route cannot answer: its generation did not finish.');
  assert.deepEqual(error.details, { missing: [], generator: 'FASE3_CALL_LIMIT: stopped after 2 calls' });
  const def = { route: 'm.a.one', kind: 'qry', status: 'unavailable', actors: [], needs: [], calls: [], authority: [], gaps: [], unavailable: error };
  assert.deepEqual(validateL1Endpoint({ artifactType: 'l1Endpoint', schemaVersion: L1_DEFS_SCHEMA_VERSION, generatedBy: 'agentDefsL1', page: 'a', contract: 'c', routes: [def] } as never), []);
  const old = { ...def, unavailable: { code: 'ROUTE_UNAVAILABLE', status: 422, missing: 'x', improve: 'l4Gap.x' } };
  assert.notDeepEqual(validateL1Endpoint({ artifactType: 'l1Endpoint', schemaVersion: L1_DEFS_SCHEMA_VERSION, generatedBy: 'agentDefsL1', page: 'a', contract: 'c', routes: [old] } as never), []);
});

void test('d1_475 s6b: l2Contract only when every name is of the paging envelope or the root of the output and one is of the envelope; in doubt it is the L4', () => {
  const leaves = ['veiculos[].id', 'veiculos[].preventivaVencida'];
  // The gap of the cadastro today: the root, the input of the envelope and the envelope.
  assert.equal(stampGapCause({ what: 'x', basedOn: ['veiculos', 'input.page', 'input.pageSize', 'items', 'page', 'pageSize', 'hasMore'] }, leaves).cause, 'l2Contract.veiculos');
  // A field the contract asks for and the L4 lacks: the leaf alone is a gap of the L4.
  assert.equal(stampGapCause({ what: 'x', basedOn: ['veiculos[].preventivaVencida'] }, leaves).cause, 'l4Gap.veiculos[].preventivaVencida');
  assert.equal(stampGapCause({ what: 'x', basedOn: ['veiculos.preventivaVencida'] }, leaves).cause, 'l4Gap.veiculos.preventivaVencida');
  // A leaf together with the envelope is still the L4; so is a parameter that is not of the envelope.
  assert.equal(stampGapCause({ what: 'x', basedOn: ['veiculos[].preventivaVencida', 'hasMore'] }, leaves).cause, 'l4Gap.veiculos[].preventivaVencida');
  assert.equal(stampGapCause({ what: 'x', basedOn: ['input.search', 'hasMore'] }, leaves).cause, 'l4Gap.input.search');
  // The root alone has no envelope name: the L4. A name of the L4 with the envelope: the L4.
  assert.equal(stampGapCause({ what: 'x', basedOn: ['veiculos'] }, leaves).cause, 'l4Gap.veiculos');
  assert.equal(stampGapCause({ what: 'x', basedOn: ['veiculoAlemKmProximaPreventiva', 'page'] }, leaves).cause, 'l4Gap.veiculoAlemKmProximaPreventiva');
  assert.equal(stampGapCause({ what: 'x', basedOn: ['veiculos', 'page'] }).cause, 'l4Gap.veiculos', 'with no output leaf the root is not known');
  assert.equal(isContractName('input.page', []), true);
});

void test('d1_475 s5: the suggestions are one per group of the L4 with priority must, one per reading, none for the contract', () => {
  const groups = groupGaps([
    { route: 'm.a.one', gap: gap('lacks the km', ['ruleA']) },
    { route: 'm.a.one', gap: gap('contract', ['veiculos'], 'l2Contract.veiculos') },
  ], kinds);
  const list = contributionsOf('m', groups, [
    { route: 'm.a.one', needs: [{ interpretations: [{ reading: 'latest wins', basedOn: ['SomePort.read', 'ruleA'], cause: 'ambiguity.SomePort.read' }] }] },
    { route: 'm.b.two', needs: [{ interpretations: [{ reading: 'latest wins', basedOn: ['ruleA'], cause: 'ambiguity.ruleA' }, { reading: 'a port only', basedOn: ['SomePort.read'], cause: 'ambiguity.SomePort.read' }] }] },
  ], kinds, 'rev-1', '2026-12-15T00:00:00.000Z');
  assert.deepEqual(list.map(item => [item.cause, item.priority ?? '-', item.classification, item.baseRevision]), [
    ['l4Gap.ruleA', 'must', 'moduleGap', 'rev-1'],
    ['ambiguity.ruleA', '-', 'unclassified', 'rev-1'],
  ]);
  assert.deepEqual(list[1].source?.evidenceRefs, ['m.a.one', 'm.b.two']);
  assert.equal(list[1].motivation, 'latest wins');
  assert.equal(list.length, 2, 'the reading that cites only a port goes to no suggestion');
});

void test('d1_475 s6b: the cause of a reading in the Improve is the first name of its basedOn that the L4 has', () => {
  // A port and then a field: the field. With or without the name of the entity.
  assert.equal(readingCauseOf(['VeiculoPort.read_byId', 'details.plate'], kinds), 'ambiguity.details.plate');
  assert.equal(readingCauseOf(['VeiculoPort.read_byId', 'Veiculo.details.plate'], kinds), 'ambiguity.Veiculo.details.plate');
  // A session path and then a rule: the rule. The order is the one the model wrote.
  assert.equal(readingCauseOf(['session.person.mdmId', 'ruleA', 'fieldB'], kinds), 'ambiguity.ruleA');
  assert.equal(readingCauseOf(['fieldB', 'ruleA'], kinds), 'ambiguity.fieldB');
  // A grant of the access is a name of the L4.
  assert.equal(readingCauseOf(['MotoristaPort.locate_users', 'grantX'], kinds), 'ambiguity.grantX');
  // Only a port, or only a session path: no cause, the reading stays in the report of the round.
  assert.equal(readingCauseOf(['VeiculoPort.locate_byRole'], kinds), null);
  assert.equal(readingCauseOf(['session.person.mdmId'], kinds), null);
  assert.equal(readingCauseOf([], kinds), null);
});

void test('d1_475 s6b: the names of the L4 include the grants of the access', () => {
  const names = l4NamesFrom(['export const definition = { "grants": [ { "grantId": "grantX", "actor": "a" } ] } as const;']);
  assert.equal(names.has('grantX'), true);
});
