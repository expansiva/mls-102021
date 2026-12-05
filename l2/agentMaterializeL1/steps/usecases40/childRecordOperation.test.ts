/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/childRecordOperation.test.ts" enhancement="_blank"/>

// d1_413 s5: the child gate asks for `.create(` only on create. An update or a transition resolves the port and does not create an item.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { childRecordProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';

const records = [{ entityId: 'ContratoItem', port: 'ContratoItemRepository' }];
const DISK = '/Volumes/WagnerSSD1/collab/mls-base/mls-102047/l1/locacaoEquipamentos/layer_2_application/usecases';

const withoutCreate = `const itemRepository = resolveRepository<ContratoItemRepository>(bound, 'ContratoItemRepository');
await itemRepository.list({});
`;
const withCreate = `${withoutCreate}await itemRepository.create(item);
`;
const parentOnly = `const repository = resolveRepository<ContratoLocacaoRepository>(bound, 'ContratoLocacaoRepository');
await repository.create(contract);
`;

void test('d1_413 s5: create still requires the child create; a transition resolves the port and does not create', () => {
  assert.match(childRecordProblems(withoutCreate, records, [], 'create')[0], /^CHILD_RECORD_MISSING/u);
  assert.deepEqual(childRecordProblems(withCreate, records, [], 'create'), []);
  assert.deepEqual(childRecordProblems(withoutCreate, records, [], 'transition'), []);
  assert.deepEqual(childRecordProblems(withoutCreate, records, [], 'update'), []);
  assert.match(childRecordProblems(withCreate, records, [], 'transition')[0], /^CHILD_CREATED_ON_UPDATE: ContratoItem is created only by the usecase that creates its parent/u);
  assert.match(childRecordProblems(parentOnly, records, [], 'transition')[0], /^CHILD_PORT_UNUSED: the usecase must resolve the port of ContratoItem /u);
  // A read or an update through the port is not a create.
  const reading = `${withoutCreate}await itemRepository.update(item);\n`;
  assert.deepEqual(childRecordProblems(reading, records, [], 'transition'), []);
});

void test('d1_413 s5: the locacao files on disk — devolver creates an item, createContratoLocacao records one per item', () => {
  const devolver = readFileSync(`${DISK}/devolver.ts`, 'utf8');
  const created = readFileSync(`${DISK}/createContratoLocacao.ts`, 'utf8');
  assert.match(childRecordProblems(devolver, records, [], 'transition').join('\n'), /^CHILD_CREATED_ON_UPDATE: ContratoItem /u);
  assert.deepEqual(childRecordProblems(created, records, [], 'create'), []);
});
