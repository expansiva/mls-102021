/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/arrivalRoleKey.test.ts" enhancement="_blank"/>

// d1_446 s1c: arrivalRoleKey counts only the routes that became requests. A held route stays on the usecase and is absent from requests.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1InputSnapshot } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { arrivalRoleKeyOf } from '/_102021_/l2/agentDefsL1/steps/usecases50/io.js';

type Request = D1InputSnapshot['selection']['requests'][number];

const KEY = 'Titulo.pagadorId';

function arrival(route: string, keyFrom: string = KEY): Request {
  return {
    route,
    pageId: 'mensalidades',
    kind: 'cmd',
    writes: 'Pagador.create',
    outputs: [],
    params: [],
    uses: ['createPagador'],
    consumes: `mensalidades.${route}`,
    upserts: [{ entityId: 'Pagador', key: ['mdmId'], keyKind: 'mdmId', keyFrom }],
  };
}

function screen(route: string): Request {
  return {
    route,
    pageId: 'pagadores',
    kind: 'cmd',
    writes: 'Pagador.create',
    outputs: [],
    params: [],
    uses: ['createPagador'],
  };
}

const usecase = (routes: string[]) => ({ entity: 'Pagador', routes });

void test('one released arrival and two held routes turn the key on', () => {
  const found = arrivalRoleKeyOf(
    usecase(['financeiro.mensalidades.gerada', 'financeiro.orden.entregada', 'financeiro.comanda.fechada']),
    [arrival('financeiro.mensalidades.gerada')],
  );
  assert.deepEqual(found, { arrivalRoleKey: KEY });
});

void test('a screen route on the same usecase turns the key off', () => {
  const found = arrivalRoleKeyOf(
    usecase(['financeiro.mensalidades.gerada', 'financeiro.orden.entregada', 'pagadores.criar']),
    [arrival('financeiro.mensalidades.gerada'), screen('pagadores.criar')],
  );
  assert.deepEqual(found, {});
});

void test('a usecase whose routes are all held has no key', () => {
  const found = arrivalRoleKeyOf(
    usecase(['financeiro.orden.entregada', 'financeiro.comanda.fechada']),
    [],
  );
  assert.deepEqual(found, {});
});
