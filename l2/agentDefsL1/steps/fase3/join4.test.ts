/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/join4.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { L1Need, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { closeRoute, unavailableOf } from '/_102021_/l2/agentDefsL1/steps/fase3/join4.js';

const need = (patch: Partial<L1Need> = {}): L1Need => ({
  needId: 'save',
  purpose: 'Save the code',
  params: [{ name: 'code', type: 'string', from: 'input.code' }],
  wants: ['widget'],
  writes: true,
  rules: ['keep'],
  interpretations: [],
  paging: null,
  ...patch,
});

function usecase(name: string, patch: Partial<L1UsecaseDef> = {}): L1UsecaseDef {
  return {
    artifactType: 'l1Usecase',
    schemaVersion: '2026-12-15-d1v3',
    generatedBy: 'agentDefsL1',
    usecaseId: name,
    purpose: 'Save the code',
    input: { code: { type: 'string', required: true } },
    output: { widget: { type: 'object' } },
    actor: { id: 'string' },
    reads: [{ as: 'row', entity: 'Widget', store: 'table', capability: 'load', port: 'WidgetPort', function: 'loadById' }],
    checks: [],
    computes: [],
    writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }],
    events: [],
    transaction: 'single',
    authority: [{ actor: 'clerk', grant: 'manage', entity: 'Widget', access: 'write', disclosure: 'fullRecord', for: 'Widget' }],
    serves: [{ endpoint: 'alpha.rows.save', needId: 'save', args: { code: 'code' } }],
    ...patch,
  };
}

function close(patch: Partial<Parameters<typeof closeRoute>[0]> = {}) {
  return closeRoute({
    routeId: 'alpha.rows.save',
    kind: 'cmd',
    actors: ['clerk'],
    needs: [need()],
    gaps: [],
    outputLeaves: ['widget'],
    derived: ['total'],
    derivedByEntity: { Widget: ['total'] },
    moduleName: 'alpha',
    decided: new Map([['alpha.rows.save\nsave', 'saveWidget']]),
    usecases: [usecase('saveWidget')],
    ...patch,
  });
}

void test('fase3 step 4 fills the call from serves and closes ready', () => {
  const reviewed = close();
  assert.deepEqual(reviewed.errors, []);
  const call = reviewed.def?.calls[0];
  assert.deepEqual(call?.usecase, { name: 'saveWidget', file: 'alpha/layer_2_application/usecases/saveWidget.defs.ts' });
  assert.deepEqual(call?.args, { code: 'input.code' });
  assert.deepEqual(call?.want, ['widget']);
  assert.equal(reviewed.def?.output?.widget, 'save.widget');
  assert.equal(reviewed.def?.status, 'ready');
  assert.equal(reviewed.def?.authority.length, 1);
  assert.equal(unavailableOf('missing port').improve, 'l4Gap.unplaced');
  assert.equal(unavailableOf('missing port', 'l4Gap.total').status, 422);
});

void test('fase3 step 4 refuses a missing argument, a second writer, a derived write and a leaf without origin', () => {
  assert.match(close({ usecases: [usecase('saveWidget', { input: { code: { type: 'string', required: true }, extra: { type: 'string', required: true } } })] }).errors.join('\n'), /input extra has no argument/);
  assert.match(close({ usecases: [usecase('saveWidget', { output: { other: { type: 'object' } } })] }).errors.join('\n'), /want widget/);
  const second = usecase('otherWrite', { serves: [{ endpoint: 'alpha.rows.save', needId: 'other', args: {} }], input: {}, writes: [{ entity: 'Note', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }] });
  const two = close({
    needs: [need(), need({ needId: 'other', writes: true, wants: ['widget'] })],
    decided: new Map([['alpha.rows.save\nsave', 'saveWidget'], ['alpha.rows.save\nother', 'otherWrite']]),
    usecases: [usecase('saveWidget'), second],
  });
  assert.match(two.errors.join('\n'), /more than one use case that writes/);
  assert.match(close({ usecases: [usecase('saveWidget', { writes: [{ entity: 'Widget', store: 'table', operation: 'update', fields: ['total'], port: 'WidgetPort', function: 'loadById' }] })] }).errors.join('\n'), /derived total of Widget is written/);
  assert.match(close({ outputLeaves: ['missing'] }).errors.join('\n'), /output missing has no origin/);
  const query = close({ kind: 'qry', needs: [need({ writes: false })] });
  assert.equal(query.def?.authority.length, 0);
});

void test('fase3 step 4 leaves a leaf held by a gap without origin and does not ask the use case for it (convention 37)', () => {
  const held = close({
    needs: [need({ wants: ['widget', 'overdue'] })],
    gaps: [{ what: 'the L4 has no overdue field', basedOn: ['overdue'], cause: 'l4Gap.overdue' }],
    outputLeaves: ['widget', 'overdue'],
  });
  assert.deepEqual(held.errors, []);
  assert.deepEqual(held.def?.calls[0]?.want, ['widget']);
  assert.equal(held.def?.output?.widget, 'save.widget');
  assert.equal(held.def?.output?.overdue, undefined);
  // A leaf no gap holds still needs an origin.
  assert.match(close({ outputLeaves: ['widget', 'other'] }).errors.join('\n'), /output other has no origin/);
});


void test('d1_474 s6i: step 4 gives every call the session actor, and refuses a parameter mapped to actor', () => {
  const withActor = usecase('saveWidget', { input: { code: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } } });
  const closed = close({ usecases: [withActor] });
  assert.deepEqual(closed.errors, []);
  assert.equal(closed.def?.calls[0].args.actor, 'session.actor');
  assert.equal(closed.def?.calls[0].args.code, 'input.code');
  // A use case without an actor input gets no actor argument.
  assert.equal(close().def?.calls[0].args.actor, undefined);
  // A parameter mapped to the actor input is refused: the model never feeds it.
  const mapped = close({ usecases: [usecase('saveWidget', { input: { code: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, serves: [{ endpoint: 'alpha.rows.save', needId: 'save', args: { code: 'actor' } }] })] });
  assert.match(mapped.errors.join('\n'), /serves code is mapped to actor/);
});

void test('d1_474 s6o: a cardinality difference is unfixable by step 1, any other step 4 failure is not', () => {
  const withActor = (output: Record<string, { type: string }>) => usecase('saveWidget', { input: { code: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, output });
  // The route wants one record, the use case returns a collection: step 1 cannot change that.
  const record = close({ needs: [need({ wants: ['widget.id'] })], outputLeaves: ['widget.id'], usecases: [withActor({ 'rows[].id': { type: 'string' } })] });
  assert.match(record.errors.join('\n'), /want widget.id is one record and saveWidget returns a collection: the cardinality differs/);
  assert.equal(record.unfixable, true);
  // The inverse.
  const list = close({ needs: [need({ wants: ['rows[].id'] })], outputLeaves: ['rows[].id'], usecases: [withActor({ 'widget.id': { type: 'string' } })] });
  assert.equal(list.unfixable, true);
  // A want the use case does not return at all is for step 1 to ask again.
  const missing = close({ needs: [need({ wants: ['widget.id'] })], outputLeaves: ['widget.id'], usecases: [withActor({ other: { type: 'string' } })] });
  assert.match(missing.errors.join('\n'), /want widget.id is not in the output of saveWidget/);
  assert.equal(missing.unfixable, undefined);
  // A cardinality difference together with another error is still a return.
  const both = close({ needs: [need({ wants: ['widget.id', 'widget.name'] })], outputLeaves: ['widget.id', 'widget.name'], usecases: [withActor({ 'rows[].id': { type: 'string' } })] });
  assert.equal(both.unfixable, undefined);
  assert.equal(unavailableOf('x', 'l2Contract.cardinality').improve, 'l2Contract.cardinality');
});

void test('d1_474 s6p: a leaf of a collection is fed by the collection, never by the field of the record with the same last name', () => {
  // The shape of the Ficha: a record with an id and two collections with an id, and the map of serves.
  const text = { type: 'string' };
  const output = { 'ficha.id': text, 'ficha.plate': text, 'ficha.planos[].id': text, 'ficha.ordens[].id': text };
  const wants = ['id', 'plate', 'planos[].id', 'ordens[].id'];
  const ficha = usecase('saveWidget', {
    input: { code: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } },
    output,
    serves: [{ endpoint: 'alpha.rows.save', needId: 'save', args: { code: 'code' }, output: { 'planos[]': 'ficha.planos[]', 'ordens[]': 'ficha.ordens[]' } }],
  });
  const closed = close({ needs: [need({ wants })], outputLeaves: wants, usecases: [ficha] });
  assert.deepEqual(closed.errors, []);
  assert.equal(closed.def?.output['id'], 'save.ficha.id');
  assert.equal(closed.def?.output['plate'], 'save.ficha.plate');
  assert.equal(closed.def?.output['planos[].id'], 'save.ficha.planos[].id');
  assert.equal(closed.def?.output['ordens[].id'], 'save.ficha.ordens[].id');
  // A collection leaf whose only origin is a field of the record is refused, with the exact error.
  const lone = close({ needs: [need({ wants: ['id'] })], outputLeaves: ['planos[].id'], usecases: [usecase('saveWidget', { input: { code: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, output: { 'ficha.id': text } })] });
  assert.match(lone.errors.join('\n'), /output planos\[\]\.id has no origin/);
});
