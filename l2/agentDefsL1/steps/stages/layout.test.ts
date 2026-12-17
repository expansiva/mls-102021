/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/layout.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { checkLayerDirection, DEF_FOLDERS, folderFor, isDefFileName } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

void test('d1_480 s1: every folder has a layer and a stage, and the file name has no extra dot', () => {
  const kinds = new Set<string>();
  for (const entry of DEF_FOLDERS) {
    assert.ok(entry.layer === 1 || entry.layer === 2 || entry.layer === 3, entry.folder);
    assert.ok(entry.stage >= 1 && entry.stage <= 7, entry.folder);
    assert.equal(entry.folder.includes('.'), false, entry.folder);
    assert.equal(folderFor(entry.kind), entry);
    kinds.add(entry.kind);
  }
  assert.equal(kinds.size, DEF_FOLDERS.length);
  assert.equal(folderFor('httpController').stage, 3);
  assert.equal(folderFor('auth').stage, 3);
  assert.equal(folderFor('usecase').stage, 4);
  assert.equal(folderFor('workflow').stage, 4);
  assert.equal(isDefFileName('Widget.defs.ts'), true);
  assert.equal(isDefFileName('Widget.extra.defs.ts'), false);
  assert.equal(isDefFileName('widget.defs.ts.bak'), false);
});

void test('d1_480 s1: checkLayerDirection flags outward L1 edges and accepts the inward chain', () => {
  const entity = 'l1/sample/layer_3_domain/entities/Widget.defs.ts';
  const port = 'l1/sample/layer_2_application/ports/WidgetPort.defs.ts';
  const page = 'l1/sample/layer_1_external/http_controllers/page.defs.ts';
  const l4 = '_102099_/l4/sample/ontology/Widget.defs.ts';
  const l2 = '_102099_/l2/sample/web/contracts/page.defs.ts';

  const outward = checkLayerDirection([
    { path: port, dependencies: [page] },
    { path: entity, dependencies: [port] },
  ]);
  assert.deepEqual(outward.map(item => [item.fromLayer, item.toLayer]), [[2, 1], [3, 2]]);

  const inward = checkLayerDirection([
    { path: page, dependencies: [port, l2] },
    { path: port, dependencies: [entity] },
    { path: entity, dependencies: [l4, l2] },
  ]);
  assert.deepEqual(inward, []);

  const usecase = 'l1/sample/layer_2_application/usecases/Book.defs.ts';
  const endpointIn = checkLayerDirection([{ path: page, dependencies: [usecase] }]);
  assert.deepEqual(endpointIn, []);
  const endpointOut = checkLayerDirection([{ path: usecase, dependencies: [page] }]);
  assert.deepEqual(endpointOut.map(item => [item.fromLayer, item.toLayer]), [[2, 1]]);
});
