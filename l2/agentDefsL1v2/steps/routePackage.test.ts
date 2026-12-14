/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/routePackage.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1v2/steps/inventory.js';
import { buildRoutePackage, renderRoutePackage } from '/_102021_/l2/agentDefsL1v2/steps/routePackage.js';

const INPUT = fileURLToPath(new URL('../fixtures/manutencaoFrota/input/', import.meta.url));

function readTree(dir: string, prefix: string): DefsFile[] {
  const out: DefsFile[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    const rel = `${prefix}${name.name}`;
    if (name.isDirectory()) out.push(...readTree(full, `${rel}/`));
    else if (name.name.endsWith('.defs.ts')) out.push({ path: rel, text: readFileSync(full, 'utf8') });
  }
  return out;
}

void test('d1_468 s2: 15 routes in 8 pages, and the assigned-vehicle load sees the driver, the mileage rule and the fuel-list capability', () => {
  const inventory = inventoryFromFiles(readTree(INPUT, ''));
  assert.equal(inventory.routes.length, 15);
  const pages: string[] = [];
  for (const route of inventory.routes) {
    if (!pages.includes(route.pageId)) pages.push(route.pageId);
  }
  assert.equal(pages.length, 8);
  assert.deepEqual(pages, [...pages].sort((a, b) => a.localeCompare(b, 'en')));

  const pack = buildRoutePackage(inventory, 'veiculo_atribuido.carregarVeiculoAtribuido');
  const text = renderRoutePackage(pack);
  const driver = pack.actors.find(actor => actor.actorId === 'motorista');
  assert.equal(driver?.personEntity, 'Motorista');
  assert.match(text, /personEntity Motorista/);
  assert.match(text, /quilometragemAtualIgualKmPainelAbastecimentoMaisRecente/);
  const fuel = pack.entities.find(entity => entity.entityId === 'Abastecimento');
  assert.ok(fuel?.capabilities.some(item => item.name === 'listByForeignKey'));
  assert.match(text, /listByForeignKey/);
  assert.equal(pack.catalog.length, 0);
});

void test('d1_469 s4: the package lists the available use cases with name, origin and one sentence, before the detail', () => {
  const inventory = inventoryFromFiles(readTree(INPUT, ''));
  const pack = buildRoutePackage(inventory, 'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido', [
    {
      id: 'listarAlgo',
      route: 'manutencaoFrota.pagina.listar',
      purpose: 'Lists the records of the entity. A second sentence with detail that stays under the catalog.',
      input: 'a, b',
      output: 'items[].id',
      reads: 'Entidade.locate.byTag',
      writes: '',
      operation: 'Entidade list',
      required: [],
      rules: [],
      interpretations: [],
    },
  ]);
  const text = renderRoutePackage(pack);
  const available = text.indexOf('# Available use cases');
  assert.ok(available > 0);
  assert.ok(available < text.indexOf('# Access'), 'the list comes before the detail');
  assert.ok(text.indexOf('# Access') < text.indexOf('\n# Catalog\n'));
  assert.match(text, /- listarAlgo \(l1\/manutencaoFrota\/layer_2_application\/usecases\/listarAlgo\.defs\.ts, written by route manutencaoFrota\.pagina\.listar; Entidade list\): Lists the records of the entity\.\n/u);
  const list = text.slice(available, text.indexOf('# Access'));
  assert.equal(list.includes('A second sentence'), false, 'only the first sentence is in the list');
  assert.ok(text.slice(text.indexOf('\n# Catalog\n')).includes('A second sentence'), 'the detail keeps the whole purpose');
  const none = renderRoutePackage(buildRoutePackage(inventory, 'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido'));
  assert.match(none, /# Available use cases\n[^\n]*\n\(none\)\n# Access/u);
});
