/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/aggregateOnlyAuthority.test.ts" enhancement="_blank"/>

/**
 * d1_400 s2: an aggregateOnly grant covers an entity used as a calculation source.
 * The same grant does not cover that entity when the route returns its records or fields.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { applyResolutions } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { buildD1Controllers } from '/_102021_/l2/agentDefsL1/steps/controllers60/gate.js';
import { readContractV2 } from '/_102021_/l2/agentDefsL1/steps/controllers60/requestService.js';
import type { D1ControllerGrant, D1ControllerRequest, D1ServiceRequestSource } from '/_102021_/l2/agentDefsL1/steps/controllers60/contracts.js';

const MOD = 'bin';
const PAGE = 'board';
const SUM = `${MOD}.${PAGE}.sumLedger`;
const LIST = `${MOD}.${PAGE}.listLedger`;

const contract = (grantId: string) => `/// <mls fileReference="_900003_/l2/${MOD}/web/contracts/${PAGE}.defs.ts" enhancement="_blank"/>

export interface LedgerRow {
  id: string;
  label: string;
}

export interface BoardContracts {
  /**
   * Finalidade: Soma o que o livro guarda.
   * Entrada: Nenhuma.
   * Processamento: Conta os registros pela regra sumRule.
   * Saída: O total.
   */
  '${SUM}': {
    kind: 'qry';
    input: {};
    output: { total: number };
    rules: ['sumRule'];
    access: { actors: ['actorA']; grants: ['${grantId}']; scope: 'organization' };
  };
  /**
   * Finalidade: Lista os registros.
   * Entrada: Nenhuma.
   * Processamento: Lê os registros.
   * Saída: Os registros.
   */
  '${LIST}': {
    kind: 'qry';
    input: {};
    output: { rows: LedgerRow[] };
    rules: ['sumRule'];
    access: { actors: ['actorA']; grants: ['${grantId}']; scope: 'organization' };
  };
}
`;

const ENTITIES: Record<string, unknown> = {
  Ledger: {
    entityId: 'Ledger',
    record: { fields: { id: { type: 'uuid', derived: true }, version: { type: 'integer', derived: true }, label: { type: 'string' } } },
  },
};

const grant = (disclosure: D1ControllerGrant['disclosure']): D1ControllerGrant => ({
  grantId: 'actorALedger',
  actorRef: 'actorA',
  entityRefs: ['Ledger'],
  disclosure,
  allowedFields: [],
  anchorEntity: '',
  scopeMode: 'organization',
});

function selected(source: string, route: string): D1ServiceRequestSource {
  const definition = readContractV2(source);
  assert.ok(definition, 'the contract parses');
  const found = definition.routes.find(item => item.route === route);
  assert.ok(found, route);
  const result = applyResolutions({ route: found, definition, entities: ENTITIES }, []);
  return {
    route,
    pageId: PAGE,
    kind: found.kind,
    uses: ['listLedger'],
    outputs: result.outputs,
    params: result.params,
    ...(result.computedBy.length ? { computedBy: result.computedBy } : {}),
    ...(result.unresolved.length ? { unresolved: result.unresolved } : {}),
  };
}

function request(disclosure: D1ControllerGrant['disclosure'] | 'none'): D1ControllerRequest {
  const grantId = disclosure === 'none' ? 'missingGrant' : 'actorALedger';
  const source = contract(grantId);
  return {
    project: 900003,
    moduleName: MOD,
    pages: [{ pageId: PAGE, actors: ['actorA'], defPath: `l1/${MOD}/layer_1_external/adapters/http/controllers/${PAGE}.defs.ts` }],
    usecases: [{ usecaseId: 'listLedger', entity: 'Ledger', operation: 'list', status: 'toCreate', functionName: '', defPath: `l1/${MOD}/layer_2_application/usecases/listLedger.defs.ts` }],
    grants: disclosure === 'none' ? [] : [grant(disclosure)],
    relationships: [],
    contracts: [{ pageId: PAGE, path: `l2/${MOD}/web/contracts/${PAGE}.defs.ts`, source }],
    existing: [],
    enumerations: [],
    accessRead: true,
    actorsRead: true,
    serviceRequests: [SUM, LIST].map(route => selected(source, route)),
    ontology: ENTITIES,
  };
}

const authority = (disclosure: D1ControllerGrant['disclosure'] | 'none', route: string) =>
  buildD1Controllers(request(disclosure)).problems.some(item => item.code === 'AUTHORITY_REQUIRED' && item.path === route);

void test('a source covered only by aggregateOnly has no AUTHORITY_REQUIRED', () => {
  assert.equal(authority('aggregateOnly', SUM), false);
});

void test('the same entity returned by the route stays AUTHORITY_REQUIRED under aggregateOnly', () => {
  assert.equal(authority('aggregateOnly', LIST), true);
});

void test('without aggregateOnly a fullRecord grant covers the source and the returned entity', () => {
  assert.equal(authority('fullRecord', SUM), false);
  assert.equal(authority('fullRecord', LIST), false);
  assert.equal(authority('none', LIST), true);
});
