/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/requests50/aggregateRead.test.ts" enhancement="_blank"/>

/**
 * d1_400 s3: a route whose source is covered only by aggregateOnly tells the model
 * the actor reads those entities to calculate and never returns their records or fields.
 * Without such a source the rendered access text stays the text of today.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { accessSection, aggregateReadLines } from '/_102021_/l2/agentMaterializeL1/steps/requests50/context.js';

const NOTES = "export const contract = { 'GET /notes': { access: { grants: ['reader'] } } };";
const NOTES_GRANT = [{ grantId: 'reader', actorRef: 'actorA', scopeMode: 'organization' }];
const HEAD_ACCESS = [
  'The controller lets a caller in when they hold ONE grant of the route (the role of the grant is among',
  '`ctx.sessionContext.actorScope`: an item equal to the actor, or ending with `:<actor>`). The caller is',
  '`ctx.sessionContext.actorId`.',
  '- Own scope: when the caller holds only own grants for the route, the records of an entity listed under "own records"',
  '  are theirs when that column equals `ctx.sessionContext.actorId`; an entity "own by join" is theirs when the chain',
  '  reaches the caller (list the records of the first entity that are theirs, keep the ones the chain points to).',
  '  Apply it where the JSDoc says the route works on the caller\'s records; a route whose JSDoc lists public records',
  '  (published events, a catalog) lists them as the JSDoc says. An entity a broader grant the caller also holds',
  '  covers (organization, related) is not narrowed by an own grant.',
  '- A rule that only says who may use a screen is applied by the controller\'s grant: name it in a comment where the route starts;',
  '  do not check `actorScope`, `activeCompanyId` or the session again for it.',
  '',
  '- GET /notes:',
  '  - reader: actor `actorA`, scope organization',
].join('\n');

const SUM = 'mod.page.sum';
const LIST = 'mod.page.list';
const CONTRACT = `export const contract = { '${SUM}': { access: { actors: ['actorA']; grants: ['reader'] } }, '${LIST}': { access: { actors: ['actorA']; grants: ['reader'] } } };`;
const USES = [{ id: 'listLedger', entityId: 'Ledger' }];

const grant = (disclosure: string, entityRefs: string[] = ['Ledger']) => ({
  grantId: 'reader',
  actorRef: 'actorA',
  scopeMode: 'organization',
  disclosure,
  entityRefs,
});

void test('without an aggregateOnly source the rendered access text is the text of today', () => {
  assert.equal(accessSection([{ route: 'GET /notes' } as never], NOTES, NOTES_GRANT), HEAD_ACCESS);
  assert.equal(aggregateReadLines(CONTRACT, [{ route: SUM, uses: ['listLedger'], output: [{ entity: 'Item', field: 'label', path: 'label' }] }], [{ id: 'listLedger', entityId: 'Item' }], [grant('fullRecord', ['Item'])]), '');
});

void test('a source covered only by aggregateOnly is read only to calculate', () => {
  const text = aggregateReadLines(CONTRACT, [
    { route: SUM, uses: ['listLedger'], output: [{ field: 'total', path: 'total' }] },
    { route: LIST, uses: ['listLedger'], output: [{ entity: 'Ledger', field: 'label', path: 'label' }] },
  ], USES, [grant('aggregateOnly')]);
  assert.match(text, /The actor reads these entities only to calculate \(a total, a count, or a situation\)\./u);
  assert.match(text, /The response never carries records or fields of them\./u);
  assert.match(text, new RegExp(`- ${SUM}: Ledger`));
  assert.doesNotMatch(text, new RegExp(LIST));
});

void test('a fullRecord grant beside aggregateOnly is not calculation-only', () => {
  assert.equal(aggregateReadLines(CONTRACT, [
    { route: SUM, uses: ['listLedger'], output: [{ field: 'total', path: 'total' }] },
  ], USES, [grant('aggregateOnly'), { ...grant('fullRecord'), grantId: 'wider' }]), '');
});
