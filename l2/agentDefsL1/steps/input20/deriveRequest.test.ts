/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/deriveRequest.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseD2ContractV2 } from '/_102020_/l2/helpers/contractV2/render.js';
import type { D2ContractV2Definition, D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';
import { loadD1Artifacts } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import { D1_GAP_NONE, type D1RequestGapAnswer, type D1RequestUnresolved } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { applyResolutions, deriveRequest, type D1DerivedRequest } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';

/**
 * d1_60 oracle. The three fixtures whose contracts still carry `meta`: the derivation never reads it, and this test
 * does, only to compare. What it proves: where the derivation resolves, it agrees with meta; where it does not,
 * the gap is declared in `unresolved` on that path. Filter params are compared too (d1_62 r2b): target and field.
 * Same writes and the same outputs give the same usecase uses (`oneRequest` takes them from those two).
 */
const ORACLE_FIXTURES: ReadonlyArray<[string, string]> = [
  ['controleEstoque-39a5166', 'controleEstoque'],
  ['agendaClinica-53f1f35', 'agendaClinica'],
  ['reembolsoDespesas-71cca1d', 'reembolsoDespesas'],
];

interface OracleRoute {
  route: D2ContractV2Route;
  definition: D2ContractV2Definition;
  entities: Readonly<Record<string, unknown>>;
}

function oracleRoutes(id: string, moduleName: string): OracleRoute[] {
  const artifacts = loadD1Artifacts(id, moduleName);
  const out: OracleRoute[] = [];
  for (const source of Object.values(artifacts.contractTexts || {})) {
    let definition: D2ContractV2Definition;
    try {
      definition = parseD2ContractV2(source);
    } catch {
      continue;
    }
    for (const route of definition.routes) out.push({ route, definition, entities: artifacts.entities });
  }
  return out;
}

/** Violations of "agree where resolved, declare where not". Empty is a pass. */
function oracleViolations(route: D2ContractV2Route, derived: D1DerivedRequest): string[] {
  const violations: string[] = [];
  const declared = (needle: string): boolean => derived.unresolved.some(item => item.path === needle || item.path.split(/[ ,]+/u).includes(needle));
  const lists = Object.entries(route.meta.lists);
  for (const output of derived.outputs) {
    const row = route.meta.output[output.key];
    if (!row) {
      violations.push(`${route.route}: output ${output.key} is not in meta.`);
      continue;
    }
    if (row.entity !== output.entity || row.many !== output.many) {
      violations.push(`${route.route}: output ${output.key} is ${output.entity}/${output.many}, meta says ${row.entity}/${row.many}.`);
    }
    const list = lists.find(([, item]) => item.key === output.key)?.[1];
    if (output.page !== undefined || output.pageSize !== undefined || output.hasMore !== undefined) {
      if (!list || list.page !== output.page || list.pageSize !== output.pageSize || list.hasMore !== output.hasMore) {
        violations.push(`${route.route}: output ${output.key} paging differs from meta.`);
      }
    }
  }
  for (const [key] of Object.entries(route.meta.output)) {
    if (derived.outputs.some(output => output.key === key)) continue;
    if (!declared(`output.${key}`)) violations.push(`${route.route}: meta output ${key} is neither derived nor unresolved.`);
  }
  for (const [, list] of lists) {
    const output = derived.outputs.find(item => item.key === list.key);
    if (output?.page === list.page) continue;
    if (!derived.unresolved.some(item => item.path.includes(list.page))) {
      violations.push(`${route.route}: meta list ${list.key} paging is neither derived nor unresolved.`);
    }
  }
  for (const [name, param] of Object.entries(route.meta.params)) {
    if (!('pages' in param)) continue;
    const found = derived.params.find(item => item.name === name);
    if (!found) {
      if (!declared(`input.${name}`)) violations.push(`${route.route}: page input ${name} is neither derived nor unresolved.`);
      continue;
    }
    if (found.pages !== param.pages || found.target !== route.meta.lists[param.pages]?.key) {
      violations.push(`${route.route}: page input ${name} differs from meta.`);
    }
  }
  for (const [name, param] of Object.entries(route.meta.params)) {
    if (!('filters' in param)) continue;
    const found = derived.params.find(item => item.name === name);
    if (!found?.field) {
      if (!declared(`input.${name}`)) violations.push(`${route.route}: filter input ${name} is neither derived nor unresolved.`);
      continue;
    }
    if (found.target !== param.filters || found.field !== param.field) violations.push(`${route.route}: filter input ${name} differs from meta.`);
  }
  return violations;
}

function reproduced(route: D2ContractV2Route, derived: D1DerivedRequest): boolean {
  return derived.unresolved.length === 0
    && derived.outputs.length === Object.keys(route.meta.output).length
    && oracleViolations(route, derived).length === 0;
}

for (const [id, moduleName] of ORACLE_FIXTURES) {
  void test(`oracle ${id}: the derivation agrees with meta where it resolves and declares every gap`, () => {
    const routes = oracleRoutes(id, moduleName);
    assert.ok(routes.length > 0, `${id} has contract routes`);
    let exact = 0;
    for (const item of routes) {
      const derived = deriveRequest(item.route, item.definition, item.entities);
      assert.deepEqual(oracleViolations(item.route, derived), [], item.route.route);
      if (reproduced(item.route, derived)) exact += 1;
    }
    assert.ok(exact > 0, `${id}: at least one route is reproduced whole`);
  });
}

void test('oracle control: a wrong entity or a dropped unresolved entry is caught', () => {
  const routes = ORACLE_FIXTURES.flatMap(([id, moduleName]) => oracleRoutes(id, moduleName));
  const whole = routes.find(item => reproduced(item.route, deriveRequest(item.route, item.definition, item.entities)));
  assert.ok(whole);
  const swapped = deriveRequest(whole.route, whole.definition, whole.entities);
  swapped.outputs[0] = { ...swapped.outputs[0], entity: `${swapped.outputs[0].entity}X` };
  assert.notDeepEqual(oracleViolations(whole.route, swapped), []);

  const gapped = routes.find(item => deriveRequest(item.route, item.definition, item.entities).unresolved.length > 0);
  assert.ok(gapped);
  const dropped = deriveRequest(gapped.route, gapped.definition, gapped.entities);
  dropped.unresolved = [];
  assert.notDeepEqual(oracleViolations(gapped.route, dropped), []);

  const empty: D1DerivedRequest = { outputs: [], params: [], unresolved: [], computedBy: [] };
  assert.notDeepEqual(oracleViolations(whole.route, empty), []);
});

/**
 * d1_62 oracle. A test resolver answers each gap from `meta` (only this test reads it). The answers of the first
 * derivation are applied once, through `applyResolutions`, and the outputs and page inputs must come out as the
 * input20 selects them from `meta` today, filter inputs included (d1_62 r2b).
 */
function metaAnswer(route: D2ContractV2Route, gap: D1RequestUnresolved): string {
  if (gap.kind === 'entity' && gap.path.startsWith('output.')) return route.meta.output[gap.path.slice('output.'.length)]?.entity ?? D1_GAP_NONE;
  if (gap.kind === 'flatPaging') {
    const names = gap.path.slice('output.'.length).split(', ');
    return Object.values(route.meta.lists).find(list => names.includes(list.page))?.key ?? D1_GAP_NONE;
  }
  if (gap.kind === 'pageParam') {
    const param = route.meta.params[gap.path.slice('input.'.length)];
    return param && 'pages' in param ? route.meta.lists[param.pages]?.key ?? D1_GAP_NONE : D1_GAP_NONE;
  }
  if (gap.kind === 'filterField') {
    const param = route.meta.params[gap.path.slice('input.'.length)];
    return param && 'filters' in param ? `${param.filters}:${param.field}` : D1_GAP_NONE;
  }
  return D1_GAP_NONE;
}

function answersFor(gaps: readonly D1RequestUnresolved[], pick: (gap: D1RequestUnresolved) => string): D1RequestGapAnswer[] {
  return gaps.map(gap => ({ path: gap.path, choice: pick(gap) }));
}

/** Differences between the derived selection and the one the input20 builds from `meta` today. Empty is a pass. */
function selectionDiff(route: D2ContractV2Route, derived: D1DerivedRequest): string[] {
  const lists = Object.values(route.meta.lists);
  const expectedOutputs = Object.entries(route.meta.output).map(([key, row]) => {
    const list = lists.find(item => item.key === key);
    return { key, entity: row.entity, many: row.many, page: list?.page, pageSize: list?.pageSize, hasMore: list?.hasMore };
  }).sort((left, right) => left.key.localeCompare(right.key));
  const derivedOutputs = derived.outputs.map(output => ({
    key: output.key, entity: output.entity, many: output.many, page: output.page, pageSize: output.pageSize, hasMore: output.hasMore,
  })).sort((left, right) => left.key.localeCompare(right.key));
  const expectedParams = Object.entries(route.meta.params)
    .map(([name, row]) => 'pages' in row
      ? { name, target: route.meta.lists[row.pages]?.key ?? '', pages: row.pages, field: undefined }
      : { name, target: row.filters, pages: undefined, field: row.field })
    .sort((left, right) => left.name.localeCompare(right.name));
  const derivedParams = derived.params.map(param => ({ name: param.name, target: param.target, pages: param.pages, field: param.field }))
    .sort((left, right) => left.name.localeCompare(right.name));
  const diff: string[] = [];
  if (JSON.stringify(derivedOutputs) !== JSON.stringify(expectedOutputs)) diff.push(`${route.route}: outputs ${JSON.stringify(derivedOutputs)} != ${JSON.stringify(expectedOutputs)}`);
  if (JSON.stringify(derivedParams) !== JSON.stringify(expectedParams)) diff.push(`${route.route}: inputs ${JSON.stringify(derivedParams)} != ${JSON.stringify(expectedParams)}`);
  if (derived.unresolved.length) diff.push(`${route.route}: still unresolved ${derived.unresolved.map(gap => gap.path).join('; ')}`);
  return diff;
}

const ALL_ROUTES = (): OracleRoute[] => ORACLE_FIXTURES.flatMap(([id, moduleName]) => oracleRoutes(id, moduleName));

for (const [id, moduleName] of ORACLE_FIXTURES) {
  void test(`resolution oracle ${id}: meta answers to the first gaps, applied once, give today's selection`, () => {
    for (const item of oracleRoutes(id, moduleName)) {
      const first = deriveRequest(item.route, item.definition, item.entities);
      for (const gap of first.unresolved) {
        assert.equal(gap.candidates[gap.candidates.length - 1], D1_GAP_NONE, `${item.route.route} ${gap.path}: none is last`);
        assert.ok(gap.candidates.includes(metaAnswer(item.route, gap)), `${item.route.route} ${gap.path}: the meta answer is a candidate`);
      }
      const resolved = applyResolutions(item, answersFor(first.unresolved, gap => metaAnswer(item.route, gap)));
      assert.deepEqual(selectionDiff(item.route, resolved), [], item.route.route);
    }
  });
}

/** d1_91 s2a: `none` on a field no entity owns is a server value; the other fields still match the entity. */
void test('resolution: a field answered none stays out of the match and is a server value', () => {
  const entities = {
    Member: { record: { fields: { name: { type: 'string' }, countryCode: { type: 'string' } } } },
  };
  const definition: D2ContractV2Definition = {
    module: 'onboarding',
    pageId: 'p',
    projections: [{ name: 'MyAccess', entityId: '', requestIds: [], body: '{ name: string; countryCode: string; loginEmail: string }' }],
    routes: [],
  };
  const route: D2ContractV2Route = {
    route: 'onboarding.p.getMyAccess',
    kind: 'qry',
    input: '{}',
    output: '{ access: MyAccess }',
    meta: { output: {}, lists: {}, params: {} },
    rules: [],
    access: { actors: [], grants: [], scope: '' },
  };
  const source = { route, definition, entities };
  const first = deriveRequest(route, definition, entities);
  assert.deepEqual(first.outputs, []);
  assert.ok(first.unresolved.some(gap => gap.path === 'output.access.loginEmail' && gap.kind === 'fieldPath'));

  const resolved = applyResolutions(source, [{ path: 'output.access.loginEmail', choice: D1_GAP_NONE }]);
  assert.deepEqual(resolved.outputs, [{ key: 'access', entity: 'Member', many: false, computed: ['loginEmail'] }]);
  assert.ok(resolved.unresolved.some(gap => gap.path === 'output.access.loginEmail'));
});

void test('resolution: none to every gap leaves the derivation and its gaps as they are', () => {
  let gaps = 0;
  for (const item of ALL_ROUTES()) {
    const first = deriveRequest(item.route, item.definition, item.entities);
    gaps += first.unresolved.length;
    assert.deepEqual(applyResolutions(item, answersFor(first.unresolved, () => D1_GAP_NONE)), first, item.route.route);
  }
  assert.ok(gaps > 0, 'the fixtures have gaps');
});

void test('resolution: an answer outside the gap candidates is ignored and the gap stays', () => {
  const routes = ALL_ROUTES();
  let checked = 0;
  for (const item of routes) {
    const first = deriveRequest(item.route, item.definition, item.entities);
    if (!first.unresolved.length) continue;
    const outside = answersFor(first.unresolved, gap => `${gap.candidates[0]}Outside`);
    assert.deepEqual(applyResolutions(item, outside), first, item.route.route);
    // An answer to a path that is not a gap changes nothing either.
    assert.deepEqual(applyResolutions(item, [{ path: 'output.notAGap', choice: first.unresolved[0].candidates[0] }]), first, item.route.route);
    checked += 1;
  }
  assert.ok(checked > 0);
});

void test('resolution control: a selection that ignores the answers turns the oracle red', () => {
  let red = 0;
  for (const item of ALL_ROUTES()) {
    const first = deriveRequest(item.route, item.definition, item.entities);
    if (!first.unresolved.length) continue;
    const ignoring = (source: typeof item, _answers: readonly D1RequestGapAnswer[]): D1DerivedRequest => deriveRequest(source.route, source.definition, source.entities);
    if (selectionDiff(item.route, ignoring(item, answersFor(first.unresolved, gap => metaAnswer(item.route, gap)))).length) red += 1;
  }
  assert.ok(red > 0, 'ignoring the answers leaves the oracle red');
});

/** The shapes of a contract without meta: flattened ontology paths, a page with an unknown key, a cursor, a readonly aggregate. */
void test('resolution: closed candidates for the shapes without meta, and their answers', () => {
  const entities = {
    Thing: { record: { fields: { id: { type: 'string' }, name: { type: 'string' }, details: { type: 'object', fields: { price: { type: 'number' } } } } } },
  };
  const definition: D2ContractV2Definition = {
    module: 'm',
    pageId: 'p',
    projections: [
      { name: 'Row', entityId: '', requestIds: [], body: '{ id: string; name: string; price: number }' },
      { name: 'RowPage', entityId: '', requestIds: [], body: '{ items: Row[]; page: number; pageSize: number; readonly totalItems: number }' },
      { name: 'Cursor', entityId: '', requestIds: [], body: '{ rows: Row[]; readonly hasMore: boolean }' },
      { name: 'Summary', entityId: '', requestIds: [], body: '{ readonly count: number }' },
    ],
    routes: [],
  };
  const route: D2ContractV2Route = {
    route: 'm.p.load',
    kind: 'qry',
    input: '{ page?: number; rowsPage?: number }',
    output: '{ list: RowPage; cursor: Cursor; summary: Summary }',
    meta: { output: {}, lists: {}, params: {} },
    rules: ['countRule'],
    access: { actors: [], grants: [], scope: '' },
  };
  const source = { route, definition, entities };
  const first = deriveRequest(route, definition, entities);
  const byPath = new Map(first.unresolved.map(gap => [gap.path, gap]));
  assert.deepEqual(byPath.get('output.list.totalItems')?.candidates, ['hasMore', 'page', 'pageSize', 'total', D1_GAP_NONE]);
  assert.deepEqual(byPath.get('output.list.price')?.candidates, ['details.price', D1_GAP_NONE]);
  assert.deepEqual(byPath.get('output.cursor.hasMore')?.candidates, ['hasMore', 'page', 'pageSize', 'total', D1_GAP_NONE]);
  assert.deepEqual(byPath.get('output.summary')?.candidates, ['countRule', D1_GAP_NONE]);
  assert.deepEqual(byPath.get('input.page')?.candidates, ['cursor', 'list', D1_GAP_NONE]);
  assert.deepEqual(byPath.get('input.rowsPage')?.candidates, ['cursor', 'list', D1_GAP_NONE]);
  assert.equal(first.outputs.length, 0);

  const chosen: Record<string, string> = {
    'output.list.totalItems': 'total',
    'output.list.price': 'details.price',
    'output.cursor.price': 'details.price',
    'output.cursor.hasMore': 'hasMore',
    'output.summary': 'countRule',
    'input.page': 'list',
    'input.rowsPage': 'cursor',
  };
  const resolved = applyResolutions(source, answersFor(first.unresolved, gap => chosen[gap.path] ?? D1_GAP_NONE));
  assert.deepEqual(resolved.unresolved, []);
  assert.deepEqual(resolved.outputs.map(output => [output.key, output.entity, output.many, output.total, output.hasMore, output.mapped]), [
    ['list', 'Thing', true, 'totalItems', undefined, [{ field: 'price', path: 'details.price' }]],
    ['cursor', 'Thing', true, undefined, 'hasMore', [{ field: 'price', path: 'details.price' }]],
  ]);
  assert.deepEqual(resolved.computedBy, [{ path: 'summary', rule: 'countRule' }]);
  assert.deepEqual(resolved.params, [{ name: 'page', target: 'list', pages: 'list', optional: true }, { name: 'rowsPage', target: 'cursor', pages: 'cursor', optional: true }]);
});

/** d1_62 r2b: a query input that does not page filters a root output; a command input is the payload. */
void test('resolution: filter inputs take the ontology path with their name, else a text leaf, and none leaves no field', () => {
  const entities = {
    Thing: { record: { fields: { id: { type: 'string' }, name: { type: 'string' }, ownerId: { type: 'string' }, details: { type: 'object', fields: { price: { type: 'number' }, label: { type: 'string' } } } } } },
  };
  const definition: D2ContractV2Definition = {
    module: 'm',
    pageId: 'p',
    projections: [{ name: 'Row', entityId: '', requestIds: [], body: '{ id: string; name: string; ownerId: string }' }],
    routes: [],
  };
  const route: D2ContractV2Route = {
    route: 'm.p.load',
    kind: 'qry',
    input: '{ ownerId?: string; search?: string }',
    output: '{ rows: Row[] }',
    meta: { output: {}, lists: {}, params: {} },
    rules: [],
    access: { actors: [], grants: [], scope: '' },
  };
  const first = deriveRequest(route, definition, entities);
  assert.deepEqual(first.unresolved.map(gap => [gap.path, gap.kind, gap.candidates]), [
    ['input.search', 'filterField', ['rows:details.label', 'rows:id', 'rows:name', 'rows:ownerId', D1_GAP_NONE]],
  ]);
  assert.deepEqual(first.params, [{ name: 'ownerId', target: 'rows', field: 'ownerId', optional: true }, { name: 'search', target: 'rows', optional: true }]);
  const resolved = applyResolutions({ route, definition, entities }, [{ path: 'input.search', choice: 'rows:name' }]);
  assert.deepEqual(resolved.unresolved, []);
  assert.deepEqual(resolved.params[1], { name: 'search', target: 'rows', field: 'name', optional: true });

  const command = deriveRequest({ ...route, kind: 'cmd', input: '{ ownerId: string; search?: string }' }, definition, entities);
  assert.deepEqual(command.params, [{ name: 'search', target: '', optional: true }]);
  assert.deepEqual(command.unresolved, []);
});

const OWNERLESS_ROUTE = 'comandaRestaurante.inicio.carregarResumoOperacional';

/** Nested list, wrapper, named `details`, optional, and `items` as a relation: the five final-contract shapes (t1_13 s0). */
void test('final contract 3f69977: the 19 routes derive uses; nested lists and relation items', () => {
  const artifacts = loadD1Artifacts('comandaRestaurante-3f69977', 'comandaRestaurante');
  const routes: Array<{ route: D2ContractV2Route; definition: D2ContractV2Definition }> = [];
  for (const source of Object.values(artifacts.contractTexts || {})) {
    const definition = parseD2ContractV2(source);
    for (const route of definition.routes) routes.push({ route, definition });
  }
  assert.equal(routes.length, 20, 'five pages, twenty routes');
  const emptyUses: string[] = [];
  const byRoute = new Map<string, D1DerivedRequest>();
  for (const item of routes) {
    const derived = deriveRequest(item.route, item.definition, artifacts.entities);
    byRoute.set(item.route.route, derived);
    const uses = derived.outputs.length > 0 || Boolean(item.route.writes);
    if (!uses) emptyUses.push(item.route.route);
  }
  assert.deepEqual(emptyUses, [OWNERLESS_ROUTE]);
  const locate = byRoute.get('comandaRestaurante.atendimento.atualizarLocalizacaoAtendimento');
  assert.ok(locate);
  const lists = locate.outputs.filter(output => output.many && output.page && output.pageSize && output.hasMore);
  assert.deepEqual(lists.map(output => [output.key, output.entity]).sort(), [
    ['contextoAtendimento.comandasAbertas', 'Comanda'],
    ['contextoAtendimento.itensCardapio', 'ItemCardapio'],
    ['contextoAtendimento.mesasDisponiveis', 'Mesa'],
  ]);
  const fechamento = byRoute.get('comandaRestaurante.fechamento.obterComandaParaFechamento');
  assert.ok(fechamento);
  const items = fechamento.outputs.find(output => output.key === 'comanda.items');
  assert.equal(items?.entity, 'ItemComanda');
  assert.equal(items?.many, true);
  assert.equal(items?.parent, 'comanda');
  assert.equal(items?.relationship, 'itemComandaComanda');
  assert.equal(items?.page, undefined);
});

/** d1_195: the items of a page are a record of entity members; the paging inputs find the list by the page container. */
function itemsRecordContract(containers: ReadonlyArray<{ name: string; item: string }>): string {
  const members = containers.map(({ name, item }) => `${name}: { items: ${item}[]; page: number; pageSize: number; hasMore: boolean }`).join('; ');
  return `/// <mls fileReference="_102099_/l2/hub/web/contracts/studio.defs.ts" enhancement="_blank"/>

export interface AgentCard {
  id: string;
  name: string;
}

export interface DraftCard {
  id: string;
  title: string;
}

export interface RequestCard {
  id: string;
  subject: string;
}

export interface AgentListItem {
  agent?: AgentCard;
  draft?: DraftCard;
}

export interface RequestListItem {
  request?: RequestCard;
}

export interface StudioContracts {
  'hub.studio.load': {
    kind: 'qry';
    input: { page?: number; pageSize?: number };
    output: { ${members} };
    rules: [];
    access: { actors: ['dev']; grants: ['devGrant']; scope: 'organization' };
  };
}
`;
}

const ITEMS_RECORD_ENTITIES: Record<string, unknown> = {
  Agent: { entityId: 'Agent', record: { fields: { id: { type: 'uuid', derived: true }, name: { type: 'string' } } } },
  Draft: { entityId: 'Draft', record: { fields: { id: { type: 'uuid', derived: true }, title: { type: 'string' } } } },
  Request: { entityId: 'Request', record: { fields: { id: { type: 'uuid', derived: true }, subject: { type: 'string' } } } },
};

void test('items of a page that are a record of entity members: one paged container takes page and pageSize', () => {
  const definition = parseD2ContractV2(itemsRecordContract([{ name: 'agents', item: 'AgentListItem' }]));
  const route = definition.routes[0];
  const first = deriveRequest(route, definition, ITEMS_RECORD_ENTITIES);
  assert.deepEqual(first.unresolved, []);
  assert.deepEqual(first.outputs.map(output => [output.key, output.entity]), [['agents.agent', 'Agent'], ['agents.draft', 'Draft']]);
  assert.deepEqual(first.params, [
    { name: 'page', target: 'agents.agent', pages: 'agents', optional: true },
    { name: 'pageSize', target: 'agents.agent', pages: 'agents', optional: true },
  ]);
  const resolved = applyResolutions({ route, definition, entities: ITEMS_RECORD_ENTITIES }, []);
  assert.deepEqual(resolved.params, first.params);
});

void test('items of a page that are a record of entity members: two paged containers sharing page and pageSize leave a pageParam gap', () => {
  const definition = parseD2ContractV2(itemsRecordContract([{ name: 'agents', item: 'AgentListItem' }, { name: 'requests', item: 'RequestListItem' }]));
  const route = definition.routes[0];
  const first = deriveRequest(route, definition, ITEMS_RECORD_ENTITIES);
  assert.deepEqual(first.outputs.map(output => output.key), ['agents.agent', 'agents.draft', 'requests.request']);
  const gaps = first.unresolved.filter(gap => gap.kind === 'pageParam');
  assert.deepEqual(gaps.map(gap => gap.path).sort(), ['input.page', 'input.pageSize']);
  for (const gap of gaps) assert.deepEqual(gap.candidates, ['agents', 'requests', D1_GAP_NONE], gap.path);
  assert.equal(first.params.some(param => param.pages), false, JSON.stringify(first.params));
});

/** d1_263: the output key of a list is a collection field of one entity, with the items' fields as its subfields. */
function collectionContract(): string {
  return `/// <mls fileReference="_102099_/l2/hub/web/contracts/behavior.defs.ts" enhancement="_blank"/>

export interface BehaviorChange {
  changeRef: string;
  summary: string;
  undone: boolean;
}

export interface BehaviorContracts {
  'hub.behavior.listChanges': {
    kind: 'qry';
    input: { page?: number; pageSize?: number };
    output: { changes: { items: BehaviorChange[]; page: number; pageSize: number; hasMore: boolean } };
    rules: [];
    access: { actors: ['dev']; grants: ['devGrant']; scope: 'organization' };
  };
}
`;
}

function collectionEntities(owners: string[]): Record<string, unknown> {
  const fields = { id: { type: 'uuid', derived: true }, changes: { type: 'object', collection: true }, 'changes.changeRef': { type: 'string' }, 'changes.summary': { type: 'string' }, 'changes.undone': { type: 'boolean' } };
  return Object.fromEntries(owners.map(id => [id, { entityId: id, record: { fields } }]));
}

void test('a list whose output key is a collection field of one entity matches the entity by prefix, with no gap (d1_263)', () => {
  const definition = parseD2ContractV2(collectionContract());
  const route = definition.routes[0];
  const derived = deriveRequest(route, definition, collectionEntities(['Behavior']));
  assert.deepEqual(derived.unresolved, []);
  assert.deepEqual(derived.outputs.map(output => [output.key, output.entity, output.many]), [['changes', 'Behavior', true]]);
  assert.deepEqual(derived.outputs[0].mapped?.map(item => item.path).sort(), ['changes.changeRef', 'changes.summary', 'changes.undone']);
  assert.deepEqual(derived.params.filter(param => param.pages).map(param => param.target), ['changes', 'changes']);
});

void test('a collection field two entities share is not matched by prefix (d1_263)', () => {
  const definition = parseD2ContractV2(collectionContract());
  const derived = deriveRequest(definition.routes[0], definition, collectionEntities(['Behavior', 'Other']));
  assert.equal(derived.outputs.some(output => output.key === 'changes' && output.entity === 'Behavior'), false);
  assert.equal(derived.unresolved.length > 0, true);
});

/** d1_354: an interface nested in the output of an entity that is an object field of the entity itself (not only `details`) is that field, by prefix: no relationship to the entity it is already part of. */
function objectFieldContract(): string {
  return `/// <mls fileReference="_102099_/l2/hub/web/contracts/status.defs.ts" enhancement="_blank"/>

export interface DeliveryError {
  message: string;
  occurredAt: string;
}

export interface DeliveryStatusView {
  deliveryAddressRegistered: boolean;
  waitingMessageCount: number;
  lastDeliveryError?: DeliveryError;
}

export interface StatusContracts {
  'hub.status.view': {
    kind: 'qry';
    input: { id: string };
    output: { deliveryStatus: DeliveryStatusView };
    rules: [];
    access: { actors: ['dev']; grants: ['devGrant']; scope: 'organization' };
  };
}
`;
}

const OBJECT_FIELD_ENTITIES: Record<string, unknown> = {
  DeliveryStatus: {
    entityId: 'DeliveryStatus',
    kind: 'external',
    record: { fields: { deliveryAddressRegistered: { type: 'boolean' }, waitingMessageCount: { type: 'integer' }, lastDeliveryError: { type: 'object', fields: { message: { type: 'text' }, occurredAt: { type: 'timestamp' } } }, 'lastDeliveryError.message': { type: 'text' }, 'lastDeliveryError.occurredAt': { type: 'timestamp' } } },
  },
};

/** d1_467: a list item carries `details.<object>` whose fields are paths of the same entity. */
function listItemDetailsContract(): string {
  return `/// <mls fileReference="_102099_/l2/hub/web/contracts/shelf.defs.ts" enhancement="_blank"/>

export interface Label {
  name: string;
}

export interface Row {
  id: string;
  details: { label: Label };
}

export interface ShelfContracts {
  'hub.shelf.list': {
    kind: 'qry';
    input: { page: number; pageSize: number };
    output: { rows: { items: Row[]; page: number; pageSize: number; hasMore: boolean } };
    rules: [];
    access: { actors: ['clerk']; grants: ['seeRows']; scope: 'organization' };
  };
}
`;
}

const LIST_ITEM_DETAILS_ENTITY: Record<string, unknown> = {
  RowRecord: {
    entityId: 'RowRecord',
    record: {
      fields: {
        id: { type: 'uuid' },
        details: { type: 'object', fields: { label: { type: 'object', fields: { name: { type: 'string' } } } } },
      },
    },
  },
};

void test('d1_467: details of a list item are fields of the same entity: mapped by prefix, no relationship gap', () => {
  const definition = parseD2ContractV2(listItemDetailsContract());
  const derived = deriveRequest(definition.routes[0], definition, LIST_ITEM_DETAILS_ENTITY);
  assert.equal(derived.unresolved.some(gap => gap.kind === 'relationship'), false);
  const item = derived.outputs.find(output => output.key === 'rows');
  const label = derived.outputs.find(output => output.key === 'rows.details.label');
  assert.deepEqual(item && { key: item.key, entity: item.entity, many: item.many }, { key: 'rows', entity: 'RowRecord', many: true });
  assert.deepEqual(label && { key: label.key, entity: label.entity, parent: label.parent, relationship: label.relationship, mapped: label.mapped }, {
    key: 'rows.details.label',
    entity: 'RowRecord',
    parent: 'rows',
    relationship: undefined,
    mapped: [{ field: 'name', path: 'details.label.name' }],
  });
});

void test('d1_354: an object field of the entity itself (lastDeliveryError) is that field of the same entity: mapped by prefix, no relationship gap', () => {
  const definition = parseD2ContractV2(objectFieldContract());
  const derived = deriveRequest(definition.routes[0], definition, OBJECT_FIELD_ENTITIES);
  assert.deepEqual(derived.unresolved.filter(gap => gap.path.startsWith('output.')), []);
  assert.deepEqual(derived.outputs.map(output => [output.key, output.entity, output.parent ?? '']), [['deliveryStatus', 'DeliveryStatus', ''], ['deliveryStatus.lastDeliveryError', 'DeliveryStatus', 'deliveryStatus']]);
  assert.deepEqual(derived.outputs[1].mapped, [{ field: 'message', path: 'lastDeliveryError.message' }, { field: 'occurredAt', path: 'lastDeliveryError.occurredAt' }]);
  assert.equal(derived.outputs[1].relationship, undefined);
});

/** d1_384: a route that shows, on request, a field the L4 marks `onRequest`: the output is that field of the entity the module keeps. */
function revealContract(output: string): string {
  return `/// <mls fileReference="_102099_/l2/hub/web/contracts/vault.defs.ts" enhancement="_blank"/>

export interface VaultContracts {
  'hub.vault.reveal': {
    kind: 'qry';
    input: { id: string };
    output: { ${output} };
    rules: [];
    access: { actors: ['dev']; grants: ['devGrant']; scope: 'organization' };
  };
}
`;
}

const markedEntity = (entityId: string, kind: string, mark: Record<string, unknown>): unknown => ({
  entityId,
  kind,
  record: { fields: { id: { type: 'uuid', derived: true }, label: { type: 'string' }, details: { type: 'object', fields: { apiKey: { type: 'string', ...mark } } } } },
});

void test('d1_384: an output that is a value named as the onRequest field of one entity the module keeps is that field of the entity, with no gap', () => {
  const definition = parseD2ContractV2(revealContract('apiKey: string'));
  const derived = deriveRequest(definition.routes[0], definition, { Account: markedEntity('Account', 'core', { display: 'onRequest' }) });
  assert.deepEqual(derived.unresolved, []);
  assert.deepEqual(derived.outputs, [{ key: 'apiKey', entity: 'Account', many: false, mapped: [{ field: 'apiKey', path: 'details.apiKey' }] }]);
});

void test('d1_466: a root value that is one ontology path is that field; two entities still leave the path open', () => {
  const unmarked = parseD2ContractV2(revealContract('apiKey: string'));
  const plain = deriveRequest(unmarked.routes[0], unmarked, { Account: markedEntity('Account', 'core', {}) });
  assert.deepEqual(plain.outputs, [{ key: 'apiKey', entity: 'Account', many: false, mapped: [{ field: 'apiKey', path: 'details.apiKey' }] }]);
  const outside = deriveRequest(unmarked.routes[0], unmarked, { Account: markedEntity('Account', 'external', { display: 'onRequest' }) });
  assert.deepEqual(outside.outputs, [{ key: 'apiKey', entity: 'Account', many: false, mapped: [{ field: 'apiKey', path: 'details.apiKey' }] }]);
  const two = deriveRequest(unmarked.routes[0], unmarked, { Account: markedEntity('Account', 'core', { display: 'onRequest' }), Vault: markedEntity('Vault', 'core', { display: 'onRequest' }) });
  assert.deepEqual(two.outputs, []);
  assert.deepEqual(two.unresolved.filter(gap => gap.path.startsWith('output.')).map(gap => gap.path), ['output.apiKey']);
});

function windowPanelContract(): string {
  return `/// <mls fileReference="_102099_/l2/hub/web/contracts/board.defs.ts" enhancement="_blank"/>

export interface PanelView {
  readonly period: string;
  readonly total: number;
  block: BlockLoose;
}

export interface BlockLoose {
  readonly mark: string;
}

export interface BoardContracts {
  'hub.board.panel': {
    kind: 'qry';
    input: {};
    output: { summary: PanelView };
    rules: [];
    access: { actors: ['clerk']; grants: ['manageBoard']; scope: 'organization' };
  };
}
`;
}

function windowPanelEntity(capabilities: Record<string, string> | undefined): Record<string, unknown> {
  return {
    entityId: 'Panel',
    record: {
      fields: {
        period: { type: 'timestamp', derived: true },
        total: { type: 'integer', derived: true },
      },
    },
    ...(capabilities ? { capabilities } : {}),
  };
}

void test('an entity with only read.window is in ctx.ddm: the readonly window is one list output; aggregate.byWindow stays that; neither stays a gap', () => {
  const definition = parseD2ContractV2(windowPanelContract());
  const route = definition.routes[0];
  const windowRead = deriveRequest(route, definition, { Panel: windowPanelEntity({ 'read.window': 'Resume by window.' }) });
  assert.deepEqual(windowRead.outputs.find(item => item.key === 'summary'), { key: 'summary', entity: 'Panel', many: true });
  assert.equal(windowRead.unresolved.some(item => item.kind === 'computedRule' && item.path.startsWith('output.summary.') && item.path !== 'output.summary.block'), false);
  const byWindow = deriveRequest(route, definition, { Panel: windowPanelEntity({ 'aggregate.byWindow': 'Resume by month.' }) });
  assert.deepEqual(byWindow.outputs.find(item => item.key === 'summary'), { key: 'summary', entity: 'Panel', many: true });
  const plain = deriveRequest(route, definition, { Panel: windowPanelEntity(undefined) });
  assert.equal(plain.outputs.some(item => item.key === 'summary'), false);
  assert.equal(plain.unresolved.some(item => item.kind === 'computedRule' && item.path.startsWith('output.summary.') && item.path !== 'output.summary.block'), true);
});

/** d1_405 A: a flat interface whose members are all readonly. */
function flatReadonlyContract(): string {
  return `/// <mls fileReference="_102099_/l2/hub/web/contracts/gauge.defs.ts" enhancement="_blank"/>

export interface FlatRead {
  readonly span: string;
  readonly amount: number;
}

export interface GaugeContracts {
  'hub.gauge.read': {
    kind: 'qry';
    input: {};
    output: { flat: FlatRead };
    rules: [];
    access: { actors: ['clerk']; grants: ['manageBoard']; scope: 'organization' };
  };
}
`;
}

function gaugeEntity(capabilities: Record<string, string> | undefined): Record<string, unknown> {
  return {
    entityId: 'Gauge',
    record: {
      fields: {
        span: { type: 'timestamp', derived: true },
        amount: { type: 'integer', derived: true },
      },
    },
    ...(capabilities ? { capabilities } : {}),
  };
}

void test('d1_405 A: a flat all-readonly interface whose fields belong to one window entity is a list of that entity, with no computedRule', () => {
  const definition = parseD2ContractV2(flatReadonlyContract());
  const route = definition.routes[0];
  const windowRead = deriveRequest(route, definition, { Gauge: gaugeEntity({ 'read.window': 'Resume by window.' }) });
  assert.deepEqual(windowRead.outputs.find(item => item.key === 'flat'), { key: 'flat', entity: 'Gauge', many: true });
  assert.equal(windowRead.unresolved.some(item => item.kind === 'computedRule'), false);
});

void test('d1_405 A: a flat all-readonly interface that is not a window stays a computedRule, as before', () => {
  const definition = parseD2ContractV2(flatReadonlyContract());
  const route = definition.routes[0];
  const plain = deriveRequest(route, definition, { Gauge: gaugeEntity(undefined) });
  assert.equal(plain.outputs.some(item => item.key === 'flat'), false);
  assert.deepEqual(plain.unresolved.filter(item => item.kind === 'computedRule').map(item => item.path), ['output.flat']);
});

/** d1_405 C: an inline object named as a relationship of the entity that owns the other fields. */
function inlineRelationContract(body: string): D2ContractV2Definition {
  return parseD2ContractV2(`/// <mls fileReference="_102099_/l2/hub/web/contracts/brief.defs.ts" enhancement="_blank"/>

export interface Brief {
  ${body}
}

export interface BriefContracts {
  'hub.brief.load': {
    kind: 'qry';
    input: {};
    output: { brief: Brief };
    rules: [];
    access: { actors: ['clerk']; grants: ['manageBoard']; scope: 'organization' };
  };
}
`);
}

function noteEntity(relationships: Record<string, unknown> | undefined): Record<string, unknown> {
  return {
    entityId: 'Note',
    capabilities: { 'read.window': 'Resume by window.' },
    record: { fields: { code: { type: 'string', derived: true } } },
    ...(relationships ? { relationships } : {}),
  };
}

const holderLink = { relationshipId: 'holderOfNote', to: 'Party', cardinality: 'N:1' };

const partyEntity = {
  entityId: 'Party',
  record: { fields: { details: { type: 'object', fields: { label: { type: 'string' } } } } },
};

void test('d1_405 C: an inline object named as one relationship reads its fields from the other side', () => {
  const definition = inlineRelationContract('readonly code: string;\n  holder: { details: { label: string } };');
  const derived = deriveRequest(definition.routes[0], definition, {
    Note: noteEntity({ holder: holderLink }),
    Party: partyEntity,
  });
  assert.deepEqual(derived.outputs.find(item => item.key === 'brief'), { key: 'brief', entity: 'Note', many: false });
  assert.deepEqual(derived.outputs.find(item => item.key === 'brief.holder'), {
    key: 'brief.holder', entity: 'Party', many: false, parent: 'brief', relationship: 'holderOfNote',
  });
  assert.equal(derived.unresolved.some(item => item.kind === 'fieldPath' || item.kind === 'computedRule'), false);
});

void test('d1_405 C: an inline name that is not a relationship stays a field gap, as before', () => {
  const definition = inlineRelationContract('code: string;\n  extra: { label: string };');
  const derived = deriveRequest(definition.routes[0], definition, { Note: noteEntity(undefined), Party: partyEntity });
  assert.equal(derived.outputs.some(item => item.key === 'brief'), false);
  assert.ok(derived.unresolved.some(item => item.path === 'output.brief.extra.label' && item.kind === 'fieldPath'));
});

void test('d1_405 C: an inline name that matches a relationship of more than one owning entity stays the field gap of before', () => {
  const definition = inlineRelationContract('readonly code: string;\n  holder: { details: { label: string } };');
  const other = { ...holderLink, relationshipId: 'holderOfCopy' };
  const derived = deriveRequest(definition.routes[0], definition, {
    Note: noteEntity({ holder: holderLink }),
    Copy: { ...noteEntity({ holder: other }), entityId: 'Copy' },
    Party: partyEntity,
  });
  assert.equal(derived.outputs.length, 0);
  assert.equal(derived.unresolved.some(item => item.kind === 'relationship'), false);
  assert.ok(derived.unresolved.some(item => item.path === 'output.brief.holder.details.label' && item.kind === 'fieldPath' && item.reason.includes('is not a field of any entity')));
});

void test('d1_405 C: a field the relationship does not have stays the field gap of before', () => {
  const definition = inlineRelationContract('readonly code: string;\n  holder: { missing: string };');
  const derived = deriveRequest(definition.routes[0], definition, {
    Note: noteEntity({ holder: holderLink }),
    Party: partyEntity,
  });
  assert.equal(derived.outputs.length, 0);
  assert.equal(derived.unresolved.some(item => item.kind === 'relationship'), false);
  assert.ok(derived.unresolved.some(item => item.path === 'output.brief.holder.missing' && item.kind === 'fieldPath' && item.reason.includes('is not a field of any entity')));
});

void test('d1_405 C: a relationship whose other side is a role without the field in the plan stays the field gap of before', () => {
  const definition = inlineRelationContract('readonly code: string;\n  holder: { label: string };');
  const derived = deriveRequest(definition.routes[0], definition, {
    Note: noteEntity({ holder: { relationshipId: 'holderOfNote', to: 'Person', cardinality: 'N:1' } }),
    Person: { entityId: 'Person', kind: 'role', record: { fields: {} } },
  });
  assert.equal(derived.outputs.length, 0);
  assert.equal(derived.unresolved.some(item => item.kind === 'relationship'), false);
  const gap = derived.unresolved.find(item => item.kind === 'fieldPath');
  assert.ok(gap);
  assert.equal(gap.path, 'output.brief.holder.label');
  assert.ok(gap.reason.includes('is not a field of any entity'));
});
