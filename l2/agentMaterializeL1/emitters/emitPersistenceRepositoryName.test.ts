/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/emitPersistenceRepositoryName.test.ts" enhancement="_blank"/>

// d1_365: the repository name of a table leads with the module (the platform refuses one name used by two tables of the app); the physical table name does not change.

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildLocalTable, emitPersistence, repositoryNameOf } from '/_102021_/l2/agentMaterializeL1/emitters/emitPersistence.js';
import { M1_DEFINITION_SCHEMA, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';

function entity(moduleName: string, entityId: string): M1Definition {
  return { schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'domainEntity', artifactId: entityId, moduleName, status: 'pending', dependencies: [], data: { entityId, storageTarget: 'moduleDatabase', fields: [{ name: 'id', type: 'uuid', indexed: true }, { name: 'text', type: 'string' }], lifecycle: [], invariants: [], imports: [] } };
}

function table(moduleName: string, tableId: string): M1Definition {
  return { schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'table', artifactId: tableId, moduleName, status: 'pending', dependencies: [], data: { tableId, entityId: tableId, physicalName: `${moduleName}_${tableId.toLowerCase()}`, primaryKey: ['id'], uniqueKeys: [], indexes: [] } };
}

void test('d1_365: the name leads with the module unless the table id already starts with it', () => {
  assert.equal(repositoryNameOf('slack', 'messageAudit'), 'slackMessageAudit');
  assert.equal(repositoryNameOf('telegram', 'messageAudit'), 'telegramMessageAudit');
  assert.equal(repositoryNameOf('slack', 'slackBot'), 'slackBot');
  assert.equal(repositoryNameOf('telegram', 'telegramConversation'), 'telegramConversation');
  assert.equal(repositoryNameOf('slack', 'slack'), 'slack');
  assert.equal(repositoryNameOf('order', 'orderly'), 'orderOrderly', 'a prefix that is not a word of its own is not the module');
  assert.equal(repositoryNameOf('tarefa', 'tarefa2'), 'tarefa2');
});

void test('d1_365: two modules with the same entity emit different repository names and the same physical table rule (the adapter and the table file take the one name: see the replay test)', async () => {
  const names = new Set<string>();
  for (const moduleName of ['slack', 'telegram']) {
    const built = buildLocalTable(table(moduleName, 'messageAudit'), entity(moduleName, 'messageAudit'));
    assert.equal('code' in built, false);
    if ('code' in built) return;
    assert.equal(built.definition.repositoryName, `${moduleName}MessageAudit`);
    assert.equal(built.definition.tableName, `${moduleName}_messageaudit`, 'the physical table name does not change');
    names.add(built.definition.repositoryName as string);
  }
  assert.equal(names.size, 2);
});

void test('d1_365: a seed of a table of the module is addressed by the repository name; another target (the MDM tables) keeps its name', async () => {
  const seeds = { schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'persistenceSeeds', artifactId: 'seeds', moduleName: 'slack', status: 'pending', dependencies: [], data: { seedId: 'seeds', phase: 'plan', scenarios: [{ scenarioId: 's', tableId: 'messageAudit', states: [] }], datasets: [{ seedFor: 'messageAudit', rows: [{ id: 'a' }] }, { seedFor: 'mdmEntityIndex', tableId: 'messageAudit', rows: [{ id: 'b' }] }] } } as M1Definition;
  const emitted = await emitPersistence('persistence.persistenceSeeds', seeds, '_102047_/l1/slack/layer_1_external/adapters/persistence/seeds.ts', async () => null, [table('slack', 'messageAudit')]);
  assert.equal('code' in emitted, false);
  if ('code' in emitted) return;
  assert.match(emitted.source, /"seedFor":"slackMessageAudit","purpose":"test"/u);
  assert.equal(emitted.source.includes('"seedFor":"messageAudit"'), false);
});
