/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/childRecordOperation.test.ts" enhancement="_blank"/>

// d1_413 s6b: the s6 rule (refuse `.create(` on update or transition, and do not require the port) is only for the child the parent owns. A record the operation adds (`affects`, `owned` not set) still requires `create` on every operation. The s6 tests named ContratoItem without `owned`; that child is owned, so the flag is set here.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { childRecordProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';

const records = [{ entityId: 'ContratoItem', port: 'ContratoItemRepository', owned: true }];
const added = [{ entityId: 'ConductChange', port: 'ConductChangeRepository', owned: false }];

const withoutCreate = `const itemRepository = resolveRepository<ContratoItemRepository>(bound, 'ContratoItemRepository');
await itemRepository.list({});
`;
const withCreate = `${withoutCreate}await itemRepository.create(item);
`;
const parentOnly = `const repository = resolveRepository<ContratoLocacaoRepository>(bound, 'ContratoLocacaoRepository');
await repository.create(contract);
`;

void test('d1_413 s6b: an owned child is created on create and refused on update; a record the operation adds is created on every operation', () => {
  assert.match(childRecordProblems(withoutCreate, records, [], 'create')[0], /^CHILD_RECORD_MISSING/u);
  assert.deepEqual(childRecordProblems(withCreate, records, [], 'create'), []);
  assert.deepEqual(childRecordProblems(withoutCreate, records, [], 'transition'), []);
  assert.deepEqual(childRecordProblems(withoutCreate, records, [], 'update'), []);
  assert.deepEqual(childRecordProblems(parentOnly, records, [], 'transition'), []);
  assert.match(childRecordProblems(withCreate, records, [], 'transition')[0], /^CHILD_CREATED_ON_UPDATE: ContratoItem is created only by the usecase that creates its parent/u);
  const reading = `${withoutCreate}await itemRepository.update(item);\n`;
  assert.deepEqual(childRecordProblems(reading, records, [], 'transition'), []);
  const addedCreate = `const changeRepository = resolveRepository<ConductChangeRepository>(bound, 'ConductChangeRepository');
await changeRepository.create(change);
`;
  assert.match(childRecordProblems(parentOnly, added, [], 'update')[0], /^CHILD_RECORD_MISSING/u);
  assert.deepEqual(childRecordProblems(addedCreate, added, [], 'update'), []);
  assert.deepEqual(childRecordProblems(addedCreate, added, [], 'transition'), []);
  assert.match(childRecordProblems(parentOnly, added, ['notify'], 'update')[0], /^CHILD_RECORD_MISSING/u);
  assert.deepEqual(childRecordProblems(`await gateway.notify();\n${addedCreate}`, added, ['notify'], 'update'), []);
  assert.match(childRecordProblems(`${addedCreate}await gateway.notify();\n`, added, ['notify'], 'update')[0], /^CHILD_RECORD_BEFORE_CALL/u);
});

void test('d1_413 s6: the old devolver creates an item; createContratoLocacao on create still records one per item', () => {
  // Pinned to the commit of the first locacao L1 (d497f496), whose devolver creates a false item on the return. The live module moves (the regenerated one does not create it).
  const devolver = execFileSync('git', ['-C', '/Volumes/WagnerSSD1/collab/mls-base/mls-102047', 'show', 'd497f496:l1/locacaoEquipamentos/layer_2_application/usecases/devolver.ts'], { encoding: 'utf8' });
  const created = execFileSync('git', ['-C', '/Volumes/WagnerSSD1/collab/mls-base/mls-102047', 'show', '46bce7a4:l1/locacaoEquipamentos/layer_2_application/usecases/createContratoLocacao.ts'], { encoding: 'utf8' });
  assert.match(childRecordProblems(devolver, records, [], 'transition').join('\n'), /^CHILD_CREATED_ON_UPDATE: ContratoItem /u);
  assert.deepEqual(childRecordProblems(created, records, [], 'create'), []);
});
