/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/shared/patternSample.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { draftScenarioRow, type SeedColumn, type SeedTableUnit } from '/_102021_/l2/agentMaterializeL1/hexagonal/shared/seedRowsContext.js';
import { sampleOfPattern } from '/_102021_/l2/agentMaterializeL1/hexagonal/shared/patternSample.js';

const PATTERNS = [
  '^[A-Z]{2}$',
  '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$',
  '^\\d{4}-(0[1-9]|1[0-2])$',
  '^[A-Z]{3}$',
  '^https?://',
  '^\\d{2}\\.?\\d{3}\\.?\\d{3}/?\\d{4}-?\\d{2}$',
  '^[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}$',
  '^\\d{3}\\.?\\d{3}\\.?\\d{3}-?\\d{2}$',
  '^https?://\\S+$',
  '^current$',
];

function column(pattern: string, defaultValue: string | null): SeedColumn {
  return {
    name: 'code', title: '', type: 'string', required: true, indexed: false, enumValues: [],
    pattern, defaultValue, maxLength: null, min: null, max: null, fields: [],
  };
}

function unit(pattern: string, defaultValue: string | null = null): SeedTableUnit {
  return {
    scenarioId: 's1', scenarioIndex: 1, tableId: 'mark', moduleName: 'demo', entityId: 'Mark',
    description: '', createText: '', fieldsText: '',
    columns: [column(pattern, defaultValue)],
    tableColumns: ['code'],
    tableBindings: [{ field: 'code', column: 'code', placement: 'column' }],
    serverAssigned: [],
    uniqueKeys: [], states: [], stateField: '', initialData: '', loadedBySeed: false, constraints: [],
  };
}

void test('d1_375: a scenario draft fills each real pattern with zero gate problems', async () => {
  for (const pattern of PATTERNS) {
    const drafted = await draftScenarioRow(unit(pattern));
    assert.ok('row' in drafted, `${pattern}: ${'problems' in drafted ? drafted.problems.join('; ') : ''}`);
    assert.equal(drafted.row.code, sampleOfPattern(pattern));
  }
});

void test('d1_375: a default that matches the pattern is the draft value', async () => {
  const drafted = await draftScenarioRow(unit('^[A-Z]{2}$', 'US'));
  assert.ok('row' in drafted, 'problems' in drafted ? drafted.problems.join('; ') : '');
  assert.equal(drafted.row.code, 'US');
});

void test('d1_375: a default that misses the pattern falls through to the pattern sample', async () => {
  const pattern = '^[A-Z]{2}$';
  const drafted = await draftScenarioRow(unit(pattern, 'nope'));
  assert.ok('row' in drafted, 'problems' in drafted ? drafted.problems.join('; ') : '');
  assert.equal(drafted.row.code, sampleOfPattern(pattern));
  assert.notEqual(drafted.row.code, 'nope');
});
