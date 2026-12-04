/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/aggregateOnlyGrants.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { accessGrantsOf } from '/_102021_/l2/agentDefsL1/steps/controllers60/io.js';

void test('aggregateOnly is kept when the entity is not an aggregate', () => {
  const read = accessGrantsOf({
    grants: [{
      grantId: 'grantA',
      actorRef: 'actorA',
      entityRefs: ['Item'],
      disclosure: { mode: 'aggregateOnly' },
      dataScope: { mode: 'organization' },
    }],
  }, { Item: { capabilities: { 'storage.row': true } } });
  assert.deepEqual(read.problems, []);
  assert.equal(read.grants.length, 1);
  assert.equal(read.grants[0]?.disclosure, 'aggregateOnly');
});

void test('aggregateOnly with data scope own is an error that says the mode is not covered', () => {
  const read = accessGrantsOf({
    grants: [{
      grantId: 'grantA',
      actorRef: 'actorA',
      entityRefs: ['Ledger'],
      disclosure: { mode: 'aggregateOnly' },
      dataScope: { mode: 'own' },
    }],
  }, {});
  assert.deepEqual(read.grants, []);
  assert.equal(read.problems.length, 1);
  assert.equal(read.problems[0]?.severity, 'error');
  assert.equal(read.problems[0]?.code, 'DISCLOSURE_MODE');
  assert.match(read.problems[0]?.message ?? '', /aggregateOnly/);
  assert.match(read.problems[0]?.message ?? '', /own/);
  assert.match(read.problems[0]?.message ?? '', /not covered/);
});

void test('aggregateOnly on an entity the ontology marks as an aggregate is fullRecord', () => {
  const read = accessGrantsOf({
    grants: [{
      grantId: 'grantA',
      actorRef: 'actorA',
      entityRefs: ['Summary'],
      disclosure: { mode: 'aggregateOnly' },
      dataScope: { mode: 'organization' },
    }],
  }, { Summary: { capabilities: { 'aggregate.byWindow': true } } });
  assert.deepEqual(read.problems, []);
  assert.equal(read.grants[0]?.disclosure, 'fullRecord');
});

void test('a disclosure mode outside fullRecord, fieldsOnly, summaryOnly and aggregateOnly is an error on the grant', () => {
  const read = accessGrantsOf({
    grants: [{
      grantId: 'grantA',
      actorRef: 'actorA',
      entityRefs: ['Item'],
      disclosure: { mode: 'hidden' },
    }],
  }, {});
  assert.deepEqual(read.grants, []);
  assert.equal(read.problems.length, 1);
  assert.equal(read.problems[0]?.severity, 'error');
  assert.match(read.problems[0]?.message ?? '', /aggregateOnly/);
});
