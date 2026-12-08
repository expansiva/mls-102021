/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/usecaseIntentPort.test.ts" enhancement="_blank"/>

// d1_433: the scaffold of a usecase takes the port of the entity of the usecase, not the first port among its dependencies (the others are what it also records or reads).

import assert from 'node:assert/strict';
import test from 'node:test';

import type { M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { usecasePlan } from '/_102021_/l2/agentMaterializeL1/emitters/usecaseIntent.js';

const def = (artifactType: string, artifactId: string, data: Record<string, unknown>, dependencies: string[] = []) => ({ schemaVersion: '2026-09-24-d1-definition-v2', artifactType, artifactId, moduleName: 'm', status: 'planned', dependencies, data }) as unknown as M1Definition;
const source = (value: M1Definition) => `export const definition = ${JSON.stringify(value)} as const;`;

void test('the scaffold of createMonthlyFee names the port of MonthlyFee even when the port of Enrollment comes first among the dependencies', async () => {
  const files: Record<string, string> = {
    '_1_/l1/m/layer_3_domain/entities/monthlyFee.defs.ts': source(def('domainEntity', 'MonthlyFee', { entityId: 'MonthlyFee', storageTarget: 'moduleDatabase', fields: [{ name: 'id', type: 'uuid', derived: true }, { name: 'value', type: 'number' }] })),
    '_1_/l1/m/layer_2_application/ports/enrollmentRepository.defs.ts': source(def('repositoryPort', 'EnrollmentRepository', { entityId: 'Enrollment', interfaceName: 'EnrollmentRepository', methods: ['list'] })),
    '_1_/l1/m/layer_2_application/ports/monthlyFeeRepository.defs.ts': source(def('repositoryPort', 'MonthlyFeeRepository', { entityId: 'MonthlyFee', interfaceName: 'MonthlyFeeRepository', methods: ['create'] })),
  };
  const usecase = def('usecase', 'createMonthlyFee', { usecaseId: 'createMonthlyFee', entityId: 'MonthlyFee', operation: 'create', rulesApplied: [], effects: [] }, [
    '_1_/l1/m/layer_3_domain/entities/monthlyFee.defs.ts',
    '_1_/l1/m/layer_2_application/ports/enrollmentRepository.defs.ts',
    '_1_/l1/m/layer_2_application/ports/monthlyFeeRepository.defs.ts',
  ]);
  const planned = await usecasePlan(usecase, async ref => files[ref] ?? null);
  assert.equal(planned.detail, '');
  assert.deepEqual((planned.definition.data as { ports: string[] }).ports, ['MonthlyFeeRepository']);
});
