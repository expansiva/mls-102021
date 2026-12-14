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
