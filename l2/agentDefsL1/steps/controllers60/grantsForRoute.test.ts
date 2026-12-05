/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/grantsForRoute.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { applyResolutions } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { buildD1Controllers, grantsForRoute } from '/_102021_/l2/agentDefsL1/steps/controllers60/gate.js';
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
