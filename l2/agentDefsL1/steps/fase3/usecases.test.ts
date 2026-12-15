/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/usecases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { DecisionNeed } from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';
import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { WRITE_USECASE_PARAMETERS, checkUsecase, outputCollections, outputKeyFor, outputMiss, outputRoots, renderUsecasePackage, reviewUsecase, usecaseFacts, type UsecaseFacts } from '/_102021_/l2/agentDefsL1/steps/fase3/usecases.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { acceptUsecase, useRealUsecaseCompiler, useUsecaseCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const need: DecisionNeed = {
  endpoint: 'rows.save',
  needId: 'save',
  purpose: 'Save the code',
  params: [{ name: 'code', type: 'string', from: 'input.code' }],
  wants: ['widget'],
  writes: true,
  rules: ['keep'],
  held: [],
  heldLeaves: [],
};

function facts(prior: UsecaseFacts['priorServes'] = []): UsecaseFacts {
  return {
    ports: [{ port: 'WidgetPort', function: 'loadById' }],
    derived: ['total'],
    derivedByEntity: { Widget: ['total'] },
    rules: ['keep'],
    grants: [{ grantId: 'manage', entities: ['Widget'] }],
    explained: [],
    needs: [need],
    priorServes: prior,
  };
}

function withoutTransaction(): Record<string, unknown> {
  const raw = body();
  delete raw.transaction;
  return raw;
}

function body(patch: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    usecaseId: 'saveWidget',
    purpose: 'Save the code',
    input: { code: { type: 'string', required: true } },
    output: { widget: { type: 'object' } },
    actor: { id: 'string' },
    reads: [{ as: 'row', entity: 'Widget', store: 'table', capability: 'load', port: 'WidgetPort', function: 'loadById' }],
    checks: [{ grant: 'manage', when: 'the record is not visible to the actor argument', error: 404 }],
    computes: [],
    writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code'], port: 'WidgetPort', function: 'loadById' }],
    events: [],
    transaction: 'one',
    authority: [],
    serves: [{ endpoint: 'rows.save', needId: 'save', args: { code: 'code' } }],
    ...patch,
  };
}

void test('fase3 use case accepts a closed def and refuses each rule', () => {
  const accepted = reviewUsecase('saveWidget', facts(), body());
  assert.deepEqual(accepted.errors, []);
  assert.equal(accepted.def?.artifactType, 'l1Usecase');
  assert.equal(accepted.def?.generatedBy, 'agentDefsL1');

  const broken: Array<[Record<string, unknown>, RegExp]> = [
    [body({ reads: [{ as: 'row', entity: 'Widget', store: 'table', capability: 'load', port: 'WidgetPort', function: 'missing' }] }), /read WidgetPort.missing/],
    [body({ writes: [{ entity: 'Widget', store: 'table', operation: 'update', fields: ['total'], port: 'WidgetPort', function: 'loadById' }] }), /derived total/],
    [body({ checks: [{ rule: 'missing', when: 'now', error: 403 }] }), /rule missing/],
    [body({ serves: [{ endpoint: 'rows.save', needId: 'save', args: {} }] }), /param code/],
    [body({ output: { other: { type: 'object' } } }), /want widget/],
    [withoutTransaction(), /transaction/],
    [body({ checks: [{ rule: 'keep', when: 'session.actor is missing', error: 403 }] }), /session/],
  ];
  for (const [raw, pattern] of broken) {
    assert.match(reviewUsecase('saveWidget', facts(), raw).errors.join('\n'), pattern);
  }
  const prior = [{ endpoint: 'rows.load', needId: 'list', args: { actor: 'actor' } }];
  assert.match(checkUsecase(facts(prior), reviewUsecase('saveWidget', facts(), body()).def as L1UsecaseDef).join('\n'), /dropped serves rows.load list/);
});

void test('fase3 use case package groups the needs and includes the current def on extend', () => {
  const text = renderUsecasePackage('saveWidget', [need, { ...need, endpoint: 'rows.load', needId: 'list', params: [], wants: ['widgets'], writes: false }], 'entity total derived', [{ port: 'WidgetPort', name: 'loadById', input: 'id', output: 'Widget', description: 'load one' }], '## Use cases in the hexagonal architecture', null);
  assert.match(text, /rows.save/);
  assert.match(text, /rows.load/);
  assert.match(text, /total derived/);
  assert.match(text, /loadById/);
  assert.doesNotMatch(text, /Current def/);
  const current = reviewUsecase('saveWidget', facts(), body()).def as L1UsecaseDef;
  assert.match(renderUsecasePackage('saveWidget', [need], 'l4', [], 'hexagonal architecture', current), /Current def/);
});

void test('d1_474 s1c: a derived field is refused by the L4 attribute, not by the name of the operation', () => {
  const named = reviewUsecase('saveWidget', facts(), body({ writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: ['code', 'total'], port: 'WidgetPort', function: 'loadById' }] }));
  assert.ok(named.errors.some(error => /derived total of Widget is written/.test(error)), named.errors.join('\n'));
  // The same field name on another entity is not derived there.
  const other = reviewUsecase('saveWidget', facts(), body({ writes: [{ entity: 'Note', store: 'table', operation: 'create', fields: ['total'], port: 'WidgetPort', function: 'loadById' }] }));
  assert.equal(other.errors.some(error => /derived/.test(error)), false, other.errors.join('\n'));
  // An operation that happens to be called like the derived field is not a derived write.
  const operation = reviewUsecase('saveWidget', facts(), body({ writes: [{ entity: 'Widget', store: 'table', operation: 'total', fields: ['code'], port: 'WidgetPort', function: 'loadById' }] }));
  assert.equal(operation.errors.some(error => /derived/.test(error)), false, operation.errors.join('\n'));
  // A write without fields is not a valid write.
  const none = reviewUsecase('saveWidget', facts(), body({ writes: [{ entity: 'Widget', store: 'table', operation: 'create', fields: [], port: 'WidgetPort', function: 'loadById' }] }));
  assert.ok(none.errors.some(error => error.includes('fields')), none.errors.join('\n'));
});

void test('d1_474 s6f: a leaf a gap holds is neither returned nor computed', () => {
  const heldNeed: DecisionNeed = { ...need, held: [{ what: 'No next km in the L4.', basedOn: ['widget.overdue'] }], heldLeaves: ['widget.overdue'] };
  const withHeld = { ...facts(), needs: [heldNeed] };
  // The held leaf is not a want; asking for the whole record and the code is fine.
  assert.deepEqual(reviewUsecase('saveWidget', withHeld, body()).errors, []);
  const nested = reviewUsecase('saveWidget', withHeld, body({ output: { widget: { type: 'object' }, 'widget.overdue': { type: 'boolean' } } }));
  assert.ok(nested.errors.some(error => /output widget.overdue is held by a gap of rows.save/.test(error)), nested.errors.join('\n'));
  const bare = reviewUsecase('saveWidget', withHeld, body({ output: { widget: { type: 'object' }, overdue: { type: 'boolean' } } }));
  assert.ok(bare.errors.some(error => /output overdue is held/.test(error)), bare.errors.join('\n'));
  const computed = reviewUsecase('saveWidget', withHeld, body({ computes: [{ field: 'widget.overdue', formula: 'km > next' }] }));
  assert.ok(computed.errors.some(error => /computes widget.overdue is held/.test(error)), computed.errors.join('\n'));
  // A name that is only a prefix of the held leaf is not held.
  const root = reviewUsecase('saveWidget', withHeld, body({ computes: [{ field: 'widget', formula: 'the record' }] }));
  assert.equal(root.errors.some(error => /held/.test(error)), false, root.errors.join('\n'));
});

void test('d1_474 s6f: the held gaps of the need reach the use case package', () => {
  const held = [{ what: 'No next km in the L4.', basedOn: ['widget.overdue'] }];
  const text = renderUsecasePackage('saveWidget', [{ ...need, held }], 'l4', [], 'hexagonal architecture', null);
  assert.match(text, /"held":\[\{"what":"No next km in the L4\."/);
});

void test('d1_474 s6g: a leaf one need holds is not held when another need served by the same use case asks for it', () => {
  const holder: DecisionNeed = { ...need, held: [{ what: 'No paging in the contract.', basedOn: ['items', 'page', 'overdue'] }], heldLeaves: ['items', 'page', 'overdue'] };
  const asker: DecisionNeed = { ...need, endpoint: 'rows.pick', needId: 'pick', wants: ['items.items[].id', 'items.page'], held: [], heldLeaves: [] };
  const both = { ...facts(), needs: [holder, asker] };
  const raw = body({
    output: { widget: { type: 'object' }, 'items.items[].id': { type: 'string' }, 'items.page': { type: 'number' }, page: { type: 'number' } },
    serves: [{ endpoint: 'rows.save', needId: 'save', args: { code: 'code' } }, { endpoint: 'rows.pick', needId: 'pick', args: { code: 'code' } }],
  });
  assert.deepEqual(reviewUsecase('saveWidget', both, raw).errors, []);
  // Alone, the same output names a held leaf.
  assert.ok(reviewUsecase('saveWidget', { ...facts(), needs: [holder] }, body({ output: { widget: { type: 'object' }, items: { type: 'array' } } })).errors.some(error => /output items is held/.test(error)));
  // A leaf nobody asks for stays held.
  const still = reviewUsecase('saveWidget', both, body({ output: { widget: { type: 'object' }, 'items.items[].id': { type: 'string' }, overdue: { type: 'boolean' } }, serves: raw.serves }));
  assert.ok(still.errors.some(error => /output overdue is held/.test(error)), still.errors.join('\n'));
});

void test('d1_474 s6i: the actor is the code\'s, a parameter is never mapped to it, and a check may be 422', () => {
  // A def without an actor gets the code's: the input and the def's own field.
  const plain = reviewUsecase('saveWidget', facts(), body());
  assert.deepEqual(plain.errors, []);
  assert.deepEqual(plain.def?.input.actor, { type: 'SessionActor', required: true });
  assert.deepEqual(plain.def?.actor, { from: 'input.actor' });
  // What the model writes under `actor` is replaced, in the input and in the def.
  const written = reviewUsecase('saveWidget', facts(), body({ input: { code: { type: 'string', required: true }, actor: { type: 'string', required: false } }, actor: { name: 'clerk', personEntity: 'Clerk' } }));
  assert.deepEqual(written.def?.input.actor, { type: 'SessionActor', required: true });
  assert.deepEqual(written.def?.actor, { from: 'input.actor' });
  // A parameter mapped to `actor` is refused.
  const mapped = reviewUsecase('saveWidget', facts(), body({ serves: [{ endpoint: 'rows.save', needId: 'save', args: { code: 'actor' } }] }));
  assert.ok(mapped.errors.some(error => /serves code of save is mapped to actor/.test(error)), mapped.errors.join('\n'));
  // 422 is a check error; a check that reads the actor from the session is still refused.
  const value = reviewUsecase('saveWidget', facts(), body({ checks: [{ rule: 'keep', when: 'the value is not positive', error: 422 }] }));
  assert.deepEqual(value.errors, []);
  assert.equal(value.def?.checks[0].error, 422);
  const session = reviewUsecase('saveWidget', facts(), body({ checks: [{ rule: 'keep', when: 'session.actor is not the owner', error: 422 }] }));
  assert.ok(session.errors.some(error => /from the session/.test(error)), session.errors.join('\n'));
});

void test('d1_474 s6j: a 404 cites a grant of the access, a 403 or a 422 a rule, and a read by id needs the 404 of its entity', () => {
  const byId = { as: 'row', entity: 'Widget', store: 'table', capability: 'read.byId', port: 'WidgetPort', function: 'loadById' };
  const errors = (patch: Record<string, unknown>): string => reviewUsecase('saveWidget', facts(), body(patch)).errors.join('\n');
  assert.equal(errors({ reads: [byId] }), '');
  assert.match(errors({ reads: [byId], checks: [] }), /read.byId of Widget has no 404 check citing a grant of Widget/);
  assert.match(errors({ reads: [byId], checks: [{ rule: 'keep', when: 'not visible', error: 404 }] }), /404 and cites rule keep: a 404 cites a grant/);
  assert.match(errors({ reads: [byId], checks: [{ rule: 'keep', when: 'not visible', error: 404 }] }), /404 without a grant/);
  assert.match(errors({ reads: [byId], checks: [{ grant: 'other', when: 'not visible', error: 404 }] }), /grant other is not in the access/);
  assert.match(errors({ checks: [{ when: 'the value is wrong', error: 422 }] }), /without a rule of the L4/);
  // A grant of another entity does not cover this read.
  const other = reviewUsecase('saveWidget', { ...facts(), grants: [{ grantId: 'manage', entities: ['Note'] }] }, body({ reads: [byId] }));
  assert.match(other.errors.join('\n'), /read.byId of Widget has no 404 check/);
  // A list is a filter, not a 404: no byId, no 404 needed.
  assert.equal(errors({ checks: [] }), '');
});

void test('d1_474 s6j: a parameter from the session person is the actor and the model neither sees nor maps it', () => {
  const owner: DecisionNeed = { ...need, params: [{ name: 'code', type: 'string', from: 'input.code' }, { name: 'ownerId', type: 'string', from: 'session.person.mdmId' }] };
  const text = renderUsecasePackage('saveWidget', [owner], 'l4', [], 'hexagonal', null);
  assert.doesNotMatch(text, /ownerId/);
  assert.doesNotMatch(text, /session\.person/);
  const f = { ...facts(), needs: [owner] };
  assert.equal(reviewUsecase('saveWidget', f, body()).errors.join('\n'), '');
  const mapped = reviewUsecase('saveWidget', f, body({ serves: [{ endpoint: 'rows.save', needId: 'save', args: { code: 'code', ownerId: 'code' } }] }));
  assert.match(mapped.errors.join('\n'), /serves ownerId of save is the actor/);
});

void test('d1_474 s6j: the output is named by the domain: a want is fed by its tail, two collections need a map, a record is not a collection', () => {
  const rows = { 'rows[].id': {}, 'rows[].details.name': {} };
  // The endpoint calls its collection `options`; the use case calls it `rows`.
  assert.equal(outputKeyFor(rows, 'options[].id'), 'rows[].id');
  assert.equal(outputKeyFor(rows, 'options[].details.name'), 'rows[].details.name');
  assert.equal(outputKeyFor(rows, 'rows[].id'), 'rows[].id');
  // A flat want is the last name of a key, when that name is the only one.
  assert.equal(outputKeyFor({ id: {}, 'details.oficina': {} }, 'oficina'), 'details.oficina');
  assert.equal(outputKeyFor({ 'a.oficina': {}, 'b.oficina': {} }, 'oficina'), '');
  // A record want and a collection key differ in cardinality: fed in step 3, refused in step 4.
  assert.equal(outputKeyFor(rows, 'veiculos.id'), 'rows[].id');
  assert.equal(outputKeyFor(rows, 'veiculos.id', {}, true), '');
  assert.match(outputMiss(rows, 'veiculos.id', 'ListRows'), /one record and ListRows returns a collection/);
  // Two collections: the tail `id` is ambiguous, the map says which one.
  const two = { 'cars[].id': { type: 'string' }, 'people[].id': { type: 'string' } };
  assert.deepEqual(outputCollections(two), ['cars[]', 'people[]']);
  assert.equal(outputKeyFor(two, 'options[].id'), '');
  assert.equal(outputKeyFor(two, 'options[].id', { 'options[]': 'cars[]' }), 'cars[].id');
  const withTwo = reviewUsecase('saveWidget', { ...facts(), needs: [{ ...need, wants: ['options[].id'] }] }, body({ output: two, serves: [{ endpoint: 'rows.save', needId: 'save', args: { code: 'code' } }] }));
  assert.match(withTwo.errors.join('\n'), /output has two collections \(cars\[\], people\[\]\): serves rows.save save must map options\[\]/);
  const mappedTwo = reviewUsecase('saveWidget', { ...facts(), needs: [{ ...need, wants: ['options[].id'] }] }, body({ output: two, serves: [{ endpoint: 'rows.save', needId: 'save', args: { code: 'code' }, output: { 'options[]': 'cars[]' } }] }));
  assert.deepEqual(mappedTwo.errors, []);
});

void test('d1_474 s6j: an output that names one root per endpoint is refused, a record that holds its collection is one root', () => {
  const asOne = (output: Record<string, unknown>, wants: string[]) => reviewUsecase('saveWidget', { ...facts(), needs: [{ ...need, wants }] }, body({ output })).errors.join('\n');
  const text = { type: 'string' };
  // One record that holds a collection: one root.
  assert.equal(asOne({ 'ficha.id': text, 'ficha.rows[].id': text }, ['ficha.id']), '');
  // The paging envelope of one endpoint and the record of another: three roots.
  assert.match(asOne({ 'items.page': text, 'items.items[].id': text, 'veiculos.id': text }, ['veiculos.id']), /output names 2 roots \(items.items\[\], veiculos\)/);
});

void test('d1_474 s6k: a paged use case names its collection by the domain and keeps the envelope as flat fields', () => {
  const text = { type: 'string' };
  const paged = { 'rows[].id': text, 'rows[].details.name': text, page: { type: 'number' }, pageSize: { type: 'number' }, hasMore: { type: 'boolean' } };
  const wants = ['items.items[].id', 'items.items[].details.name', 'items.page', 'items.pageSize', 'items.hasMore'];
  const asked = reviewUsecase('saveWidget', { ...facts(), needs: [{ ...need, wants }] }, body({ output: paged }));
  assert.deepEqual(asked.errors, []);
  // The envelope is no root: one collection, flat fields.
  assert.deepEqual(outputRoots(paged), ['rows[]']);
  assert.equal(outputKeyFor(paged, 'items.page', {}, true), 'page');
  assert.equal(outputKeyFor(paged, 'items.items[].id', {}, true), 'rows[].id');
  // Step 4 asks for the same cardinality: the record contract is not fed by the collection.
  assert.equal(outputKeyFor(paged, 'rows.id', {}, true), '');
});

void test('d1_474 s6l: a flat want is the last name of a field of the record, not of the collections it holds', () => {
  const text = { type: 'string' };
  const ficha = { 'veiculo.id': text, 'veiculo.plate': text, 'planos[].id': text, 'ordens[].id': text };
  assert.equal(outputKeyFor(ficha, 'id', {}, true), 'veiculo.id');
  assert.equal(outputKeyFor(ficha, 'plate', {}, true), 'veiculo.plate');
  // Two fields of records with that name stay ambiguous.
  assert.equal(outputKeyFor({ 'a.id': text, 'b.id': text }, 'id', {}, true), '');
});

void test('d1_474 s6m: the access of an authority is read or write, never the scope of the grant', () => {
  const authority = (access: string) => [{ actor: 'clerk', grant: 'manage', entity: 'Widget', access, disclosure: 'fullRecord', for: 'Widget' }];
  assert.deepEqual(reviewUsecase('saveWidget', facts(), body({ authority: authority('write') })).errors, []);
  assert.deepEqual(reviewUsecase('saveWidget', facts(), body({ authority: authority('read') })).errors, []);
  assert.match(reviewUsecase('saveWidget', facts(), body({ authority: authority('organization') })).errors.join('\n'), /authority 0 access must be read or write/);
  const schema = WRITE_USECASE_PARAMETERS.properties.authority.items.properties.access;
  assert.deepEqual(schema.enum, ['read', 'write']);
});

const versioned: DecisionNeed = { ...need, endpoint: 'rows.change', needId: 'change', params: [{ name: 'code', type: 'string', from: 'input.code' }, { name: 'version', type: 'integer', from: 'input.version' }] };
const versionedFacts = (): UsecaseFacts => ({ ...facts(), needs: [versioned] });
const versionedBody = (patch: Record<string, unknown> = {}): Record<string, unknown> => body({
  input: { code: { type: 'string', required: true }, version: { type: 'integer', required: true } },
  serves: [{ endpoint: 'rows.change', needId: 'change', args: { code: 'code', version: 'version' } }],
  checks: [{ grant: 'manage', when: 'the record is not visible to the actor argument', error: 404 }, { when: 'the version read is not the version received', error: 409 }],
  ...patch,
});

void test('d1_477 s1kfa: a check cites a rule of the module, a 409 needs the version, and a derived field is only projected', () => {
  const platform = 'rule-foreign-namespace-refused';
  const refusedRule = reviewUsecase('saveWidget', facts(), body({ checks: [{ rule: platform, when: 'the namespace is foreign', error: 422 }] }));
  assert.match(refusedRule.errors.join('\n'), /check 1: the rule rule-foreign-namespace-refused is not a source of this check; cite a rule of the module, or the L4 field whose description states the requirement \(`<Entity>\.<path>`\); a platform rule is applied by the platform/u);
  assert.deepEqual(reviewUsecase('saveWidget', facts(), body({ checks: [{ rule: 'keep', when: 'the value is not positive', error: 422 }] })).errors, []);

  const conflict = [{ when: 'the version read is not the version received', error: 409 }];
  const createNeed: DecisionNeed = { ...need, endpoint: 'rows.create', needId: 'create', params: [{ name: 'code', type: 'string', from: 'input.code' }] };
  const createBody = body({
    serves: [{ endpoint: 'rows.create', needId: 'create', args: { code: 'code' } }],
    checks: [{ grant: 'manage', when: 'the record is not visible to the actor argument', error: 404 }, ...conflict],
  });
  assert.match(reviewUsecase('saveWidget', { ...facts(), needs: [createNeed] }, createBody).errors.join('\n'), /a 409 is a version conflict and needs the version of the record in the input of the need; without it, drop the 409/u);
  assert.deepEqual(reviewUsecase('saveWidget', versionedFacts(), versionedBody()).errors, []);

  const explained = { ...facts(), explained: ['widget.score'] };
  const offOutput = reviewUsecase('saveWidget', explained, body({ computes: [{ field: 'widget.score', formula: 'the count of the rows' }] }));
  assert.match(offOutput.errors.join('\n'), /widget\.score is already computed by its derived def; drop the compute \(if it is an output, only project it\)/u);
  const projected = reviewUsecase('saveWidget', explained, body({
    output: { widget: { type: 'object' }, 'widget.score': { type: 'number' } },
    computes: [{ field: 'widget.score', formula: 'the count of the rows' }],
  }));
  assert.equal(projected.errors.some(error => /already computed/.test(error)), false, projected.errors.join('\n'));
  const other = reviewUsecase('saveWidget', explained, body({ computes: [{ field: 'widget.code', rule: 'keep', formula: 'the code of the record' }] }));
  assert.equal(other.errors.some(error => /already computed/.test(error)), false, other.errors.join('\n'));
});

void test('d1_477 s1kfb: a check may cite an L4 field whose description states the requirement', () => {
  const sentence = /cite a rule of the module, or the L4 field whose description states the requirement \(`<Entity>\.<path>`\); a platform rule is applied by the platform/u;
  const withField = { ...facts(), fields: ['Widget.details.status'] };
  const cited = reviewUsecase('saveWidget', withField, body({ checks: [{ rule: 'Widget.details.status', when: 'the member is not active', error: 403 }] }));
  assert.deepEqual(cited.errors, []);
  const missing = reviewUsecase('saveWidget', withField, body({ checks: [{ rule: 'Widget.missing', when: 'no such field', error: 422 }] }));
  assert.match(missing.errors.join('\n'), sentence);
  const platform = reviewUsecase('saveWidget', withField, body({ checks: [{ rule: 'rule-identity-never-in-namespace', when: 'the platform owns this', error: 422 }] }));
  assert.match(platform.errors.join('\n'), sentence);
  assert.deepEqual(reviewUsecase('saveWidget', withField, body({ checks: [{ rule: 'keep', when: 'the value is not positive', error: 422 }] })).errors, []);
});

void test('d1_477 s1kfc: a rule the entity lists with no text in rules.defs is not a rule of the module', () => {
  const sentence = /cite a rule of the module, or the L4 field whose description states the requirement \(`<Entity>\.<path>`\); a platform rule is applied by the platform/u;
  const shelf: ModuleInventory = {
    moduleName: 'shelves',
    routes: [],
    actors: [],
    grants: [],
    rules: [
      { ruleId: 'keep', text: 'Keep the code.', entities: ['Shelf'] },
      { ruleId: 'rule-listed-without-text', text: '', entities: ['Shelf'] },
    ],
    entities: [{
      entityId: 'Shelf',
      title: 'Shelf',
      description: '',
      kind: 'record',
      className: 'Shelf',
      roleTag: '',
      fields: [{ path: 'details.status', type: 'string', required: true, derived: false, description: 'Only an active shelf is used.' }],
      capabilities: [],
      ruleIds: ['keep', 'rule-listed-without-text'],
      events: [],
      references: [],
    }],
  };
  const built = usecaseFacts(shelf, []);
  assert.deepEqual(built.moduleRules, ['keep']);
  assert.deepEqual([...built.rules].sort(), ['keep', 'rule-listed-without-text']);
  const shelfFacts: UsecaseFacts = { ...facts(), rules: built.rules, moduleRules: built.moduleRules, fields: built.fields };
  const cited = (rule: string) => reviewUsecase('saveWidget', shelfFacts, body({ checks: [{ rule, when: 'the requirement fails', error: 422 }] }));
  assert.match(cited('rule-listed-without-text').errors.join('\n'), sentence);
  assert.deepEqual(cited('keep').errors, []);
  assert.deepEqual(cited('Shelf.details.status').errors, []);
});

void test('d1_477 s1f: a write that receives the version of the record needs a 409 with no rule and no grant, and the read of the record', () => {
  assert.deepEqual(reviewUsecase('saveWidget', versionedFacts(), versionedBody()).errors, []);
  const none = versionedBody({ checks: [{ grant: 'manage', when: 'the record is not visible to the actor argument', error: 404 }] });
  assert.match(reviewUsecase('saveWidget', versionedFacts(), none).errors.join('\n'), /need rows\.change change writes and receives the version of the record: the use case needs a check with error 409/u);
  const withRule = versionedBody({ checks: [{ grant: 'manage', when: 'x', error: 404 }, { rule: 'keep', when: 'the version read is not the version received', error: 409 }] });
  assert.match(reviewUsecase('saveWidget', versionedFacts(), withRule).errors.join('\n'), /check 2 is a 409 and cites rule keep: a version conflict cites no rule and no grant/u);
  const withGrant = versionedBody({ checks: [{ grant: 'manage', when: 'x', error: 404 }, { grant: 'manage', when: 'the version read is not the version received', error: 409 }] });
  assert.match(reviewUsecase('saveWidget', versionedFacts(), withGrant).errors.join('\n'), /check 2 is a 409 and cites grant manage/u);
  const noRead = versionedBody({ reads: [] });
  assert.match(reviewUsecase('saveWidget', versionedFacts(), noRead).errors.join('\n'), /the 409 of saveWidget compares the version of Widget: it needs a read of Widget/u);
  // the same use case with no version in the need is not asked for a 409, and a read-only need is not either
  assert.deepEqual(reviewUsecase('saveWidget', facts(), body()).errors, []);
  const expected: DecisionNeed = { ...versioned, params: [{ name: 'expectedVersion', type: 'integer', from: 'input.expectedVersion' }, { name: 'code', type: 'string', from: 'input.code' }] };
  const viaExpected = versionedBody({ input: { code: { type: 'string', required: true }, expectedVersion: { type: 'integer', required: true } }, serves: [{ endpoint: 'rows.change', needId: 'change', args: { code: 'code', expectedVersion: 'expectedVersion' } }], checks: [{ grant: 'manage', when: 'x', error: 404 }] });
  assert.match(reviewUsecase('saveWidget', { ...facts(), needs: [expected] }, viaExpected).errors.join('\n'), /needs a check with error 409/u);
});

const clearable: DecisionNeed = {
  ...need,
  endpoint: 'rows.change',
  needId: 'change',
  params: [{ name: 'code', type: 'string', from: 'input.code' }, { name: 'x', type: 'string | null', from: 'input.x' }],
};
const clearableBody = (input: Record<string, unknown>): Record<string, unknown> => body({
  input,
  serves: [{ endpoint: 'rows.change', needId: 'change', args: { code: 'code', x: 'x' } }],
});

void test('d1_477 s1j: an optional update leaf whose contract type is T | null stays T | null; dropping it is refused', () => {
  const kept = clearableBody({ code: { type: 'string', required: true }, x: { type: 'string | null' } });
  assert.deepEqual(reviewUsecase('saveWidget', { ...facts(), needs: [clearable] }, kept).errors, []);
  assert.equal(reviewUsecase('saveWidget', { ...facts(), needs: [clearable] }, kept).def?.input.x?.type, 'string | null');
  const dropped = clearableBody({ code: { type: 'string', required: true }, x: { type: 'string' } });
  assert.match(reviewUsecase('saveWidget', { ...facts(), needs: [clearable] }, dropped).errors.join('\n'), /input x of change drops \| null: the contract type is string \| null; the endpoint would refuse null with 400/u);
  const required = clearableBody({ code: { type: 'string', required: true }, x: { type: 'string | null', required: true } });
  assert.match(reviewUsecase('saveWidget', { ...facts(), needs: [clearable] }, required).errors.join('\n'), /drops \| null/u);
  // a read does not clear a stored value: | null is not required of its input
  const read: DecisionNeed = { ...clearable, writes: false };
  assert.deepEqual(reviewUsecase('saveWidget', { ...facts(), needs: [read] }, dropped).errors, []);
});

void test('d1_477 s1j: the emitted use case passes null to the port and omits an absent leaf', async () => {
  const moduleName = 'shelves';
  const kept = clearableBody({ code: { type: 'string', required: true }, x: { type: 'string | null' } });
  const def = reviewUsecase('saveWidget', { ...facts(), needs: [clearable] }, kept).def as L1UsecaseDef;
  const renamed = { ...def, usecaseId: 'ChangeShelf' };
  const bodyText = [
    'const row = await ports.widget.loadById(input.code);',
    'if (!row) refuseManage();',
    'const patch = {};',
    'if (input.x !== undefined) patch.x = input.x;',
    'await ports.widget.loadById(patch);',
    'return { widget: { id: row.id } };',
  ].join('\n');
  const files: Record<string, string> = {
    [`${moduleName}/layer_2_application/usecases/ChangeShelf.defs.ts`]: `export const definition = ${JSON.stringify(renamed, null, 2)} as const;\n`,
    [`${moduleName}/layer_1_external/assembly.ts`]: 'export {};\n',
  };
  const io = memoryIo(files);
  const payload = [{ type: 'flexible', result: { toolName: 'writeUsecase', arguments: JSON.stringify({ body: bodyText, helpers: '', unexplained: [] }) } }];
  useUsecaseCompiler(() => '');
  try {
    const accepted = await acceptUsecase(io, 9004, moduleName, 'ChangeShelf', payload, []);
    assert.equal(accepted.outcome, 'accepted', accepted.problems.join('\n'));
  } finally {
    useRealUsecaseCompiler();
  }
  const written = files[`${moduleName}/layer_2_application/usecases/ChangeShelf.ts`] ?? '';
  assert.match(written, /x\?: string \| null;/u);
  assert.match(written, /if \(input\.x !== undefined\) patch\.x = input\.x;/u);
  const calls: unknown[] = [];
  const port = {
    widget: {
      loadById: async (arg: unknown) => {
        calls.push(arg);
        return { id: typeof arg === 'string' ? arg : 'row-1' };
      },
    },
  };
  const run = new Function('input', 'ports', 'refuseManage', `return (async () => {\n${bodyText}\n})();`) as (
    input: { code: string; x?: string | null },
    ports: typeof port,
    refuseManage: () => never,
  ) => Promise<unknown>;
  const refuse = (): never => { throw new Error('refused'); };
  await run({ code: 'a', x: null }, port, refuse);
  await run({ code: 'a' }, port, refuse);
  assert.deepEqual(calls[1], { x: null });
  assert.deepEqual(calls[3], {});
  assert.equal(Object.prototype.hasOwnProperty.call(calls[3], 'x'), false);
});
