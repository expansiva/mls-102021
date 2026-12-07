/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/grantsForRoute.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { applyResolutions } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { buildD1Controllers, grantsForRoute, uncoveredEntities, writtenEntities } from '/_102021_/l2/agentDefsL1/steps/controllers60/gate.js';
import { readContractV2 } from '/_102021_/l2/agentDefsL1/steps/controllers60/requestService.js';
import type { D1ControllerGrant, D1ControllerRequest, D1ServiceRequestSource } from '/_102021_/l2/agentDefsL1/steps/controllers60/contracts.js';

const PAGE = 'page';
const ROUTE = 'mod.page.load';
const ENTITY = 'EntA';

const contract = `/// <mls fileReference="_900001_/l2/mod/web/contracts/page.defs.ts" enhancement="_blank"/>

export interface Row { id: string; }
export interface PageContracts {
  /**
   * Finalidade: Lê a linha.
   * Entrada: Nenhuma.
   * Processamento: Lê pela regra readRule.
   * Saída: A linha.
   */
  '${ROUTE}': {
    kind: 'qry';
    input: {};
    output: { row: Row };
    rules: ['readRule'];
    access: { actors: ['actorA']; grants: ['readRow']; scope: 'organization' };
  };
}
`;

const ENTITIES: Record<string, unknown> = {
  [ENTITY]: { entityId: ENTITY, record: { fields: { id: { type: 'string' } } } },
};

const grant: D1ControllerGrant = {
  grantId: 'readRow',
  actorRef: 'actorA',
  entityRefs: [ENTITY],
  disclosure: 'fullRecord',
  allowedFields: [],
  anchorEntity: '',
  scopeMode: 'organization',
};

function selected(): D1ServiceRequestSource {
  const definition = readContractV2(contract);
  assert.ok(definition);
  const found = definition.routes.find(item => item.route === ROUTE);
  assert.ok(found);
  const result = applyResolutions({ route: found, definition, entities: ENTITIES }, []);
  return { route: ROUTE, pageId: PAGE, kind: found.kind, uses: ['readEntA'], outputs: result.outputs, params: result.params };
}

void test('aggregateOnly covers a source and not an entity the route returns', () => {
  const grants = [{ ...grant, disclosure: 'aggregateOnly' as const }];
  assert.deepEqual(grantsForRoute({ actors: ['actorA'], entities: [ENTITY], returned: [], grants }).map(item => item.grantId), ['readRow']);
  assert.deepEqual(grantsForRoute({ actors: ['actorA'], entities: [ENTITY], returned: [ENTITY], grants }), []);
  assert.deepEqual(grantsForRoute({ actors: ['actorB'], entities: [ENTITY], returned: [], grants }), []);
});

void test('sealRoute keeps the handler grants the exported rule returns', () => {
  const request: D1ControllerRequest = {
    project: 900001,
    moduleName: 'mod',
    pages: [{ pageId: PAGE, actors: ['actorA'], defPath: `l1/mod/layer_1_external/adapters/http/controllers/${PAGE}.defs.ts` }],
    usecases: [{ usecaseId: 'readEntA', entity: ENTITY, operation: 'read', status: 'toCreate', functionName: '', defPath: `l1/mod/layer_2_application/usecases/readEntA.defs.ts` }],
    grants: [grant],
    relationships: [],
    contracts: [{ pageId: PAGE, path: `l2/mod/web/contracts/${PAGE}.defs.ts`, source: contract }],
    existing: [],
    enumerations: [],
    accessRead: true,
    actorsRead: true,
    serviceRequests: [selected()],
    ontology: ENTITIES,
  };
  const first = JSON.stringify(buildD1Controllers(request));
  const second = JSON.stringify(buildD1Controllers(request));
  assert.equal(first, second);
  const build = buildD1Controllers(request);
  const handler = build.controllers.flatMap(item => {
    const data = item.definition?.data as { handlers?: Array<{ route?: string; grantIds?: string[] }> } | undefined;
    return data?.handlers || [];
  }).find(item => item.route === ROUTE);
  assert.deepEqual(handler?.grantIds, grantsForRoute({
    actors: ['actorA'],
    entities: [ENTITY],
    returned: [ENTITY],
    grants: [grant],
  }).map(item => item.grantId));
});

// d1_422 (decision 118): a route asks only for the grant of what it shows or writes.
const SHOWN = 'EntA';
const SOURCE = 'EntB';
const ACTOR = ['actorA'];
const showGrant: D1ControllerGrant = { ...grant, grantId: 'readA', entityRefs: [SHOWN] };
const sourceGrant: D1ControllerGrant = { ...grant, grantId: 'readB', entityRefs: [SOURCE] };
const ids = (list: readonly D1ControllerGrant[]) => list.map(item => item.grantId);

void test('a source the route only reads gives no full-record grant, only the one it shows', () => {
  const grants = [showGrant, sourceGrant];
  assert.deepEqual(ids(grantsForRoute({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [SHOWN], grants })), ['readA']);
});

void test('a command that writes A and only reads B for a check asks for A, not for B', () => {
  const grants = [showGrant, sourceGrant];
  const usecases = [
    { usecaseId: 'updateA', entity: SHOWN, operation: 'update' },
    { usecaseId: 'listB', entity: SOURCE, operation: 'list' },
  ];
  const written = writtenEntities(['updateA', 'listB'], usecases);
  assert.deepEqual([...written], [SHOWN]);
  assert.deepEqual(ids(grantsForRoute({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [], written, grants })), ['readA']);
});

void test('a summary that returns no entity and writes none shows what it reads: the grants of A and B', () => {
  const grants = [showGrant, sourceGrant];
  assert.deepEqual(ids(grantsForRoute({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [], written: [], grants })), ['readA', 'readB']);
  assert.deepEqual(uncoveredEntities({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [], written: [], grants: [showGrant] }), [SOURCE], 'a read it shows with no grant is not covered');
  assert.deepEqual(ids(grantsForRoute({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [SHOWN], written: [], grants })), ['readA'], 'one entity returned: the source stays out');
});

void test('a written entity keeps its grants, and a custom operation counts as a write', () => {
  const usecases = [{ usecaseId: 'doIt', entity: SOURCE, operation: 'custom' }, { usecaseId: 'getA', entity: SHOWN, operation: 'get' }];
  assert.deepEqual([...writtenEntities(['doIt', 'getA'], usecases)], [SOURCE]);
});

void test('coverage looks at what is shown or written, and at an aggregate source', () => {
  const grants = [showGrant];
  assert.deepEqual(uncoveredEntities({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [SHOWN], grants }), [], 'a read-only source with no grant is not asked for');
  assert.deepEqual(uncoveredEntities({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [SOURCE], grants }), [SOURCE], 'a shown entity with no grant is');
  assert.deepEqual(uncoveredEntities({ actors: ACTOR, entities: [SOURCE], returned: [], written: [SOURCE], grants }), [SOURCE], 'a written one too');
  const aggregate = { ...sourceGrant, disclosure: 'aggregateOnly' as const };
  assert.deepEqual(ids(grantsForRoute({ actors: ACTOR, entities: [SHOWN, SOURCE], returned: [SHOWN], grants: [showGrant, aggregate] })), ['readA', 'readB'], 'the aggregate grant of a source still holds');
});
