/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/emitPersistenceMoney.test.ts" enhancement="_blank"/>

// d1_373: a money field that gets a column of its own (indexed or promoted) is NUMERIC; one inside `details` is not a column, so the table does not change.

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildLocalTable } from '/_102021_/l2/agentMaterializeL1/emitters/emitPersistence.js';
import { M1_DEFINITION_SCHEMA, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';

const entity = (fields: Array<Record<string, unknown>>): M1Definition => ({ schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'domainEntity', artifactId: 'Invoice', moduleName: 'billing', status: 'pending', dependencies: [], data: { entityId: 'Invoice', storageTarget: 'moduleDatabase', fields, lifecycle: [], invariants: [], imports: [] } });
const table = (): M1Definition => ({ schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'table', artifactId: 'invoice', moduleName: 'billing', status: 'pending', dependencies: [], data: { tableId: 'invoice', entityId: 'Invoice', physicalName: 'billing_invoice', primaryKey: ['id'], uniqueKeys: [], indexes: [] } });

void test('d1_373: a money field with a column of its own is NUMERIC, and an amount inside details adds no column', () => {
  const own = buildLocalTable(table(), entity([{ name: 'id', type: 'uuid', indexed: true }, { name: 'total', type: 'money', indexed: true }]));
  assert.equal('code' in own, false);
  if ('code' in own) return;
  assert.equal(own.definition.columns.find(column => column.name === 'total')?.postgresType, 'NUMERIC');
  const nested = buildLocalTable(table(), entity([{ name: 'id', type: 'uuid', indexed: true }, { name: 'details.tax', type: 'money' }]));
  assert.equal('code' in nested, false);
  if ('code' in nested) return;
  assert.equal(nested.definition.columns.some(column => column.name.includes('tax')), false, 'no column for an amount inside details');
});
