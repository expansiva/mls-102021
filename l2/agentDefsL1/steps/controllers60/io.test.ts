/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/io.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { accessGrantsOf } from '/_102021_/l2/agentDefsL1/steps/controllers60/io.js';

const summary = {
  grants: [{
    grantId: 'pessoaVeEmpresa',
    actorRef: 'pessoa',
    entityRefs: ['Empresa'],
    disclosure: { mode: 'summaryOnly', allowedFields: ['Empresa.nome', 'Empresa.documento'] },
    dataScope: { anchorEntity: 'Empresa', mode: 'own' },
  }],
};

void test('summaryOnly is read as fieldsOnly with the same allowed fields', () => {
  const read = accessGrantsOf(summary, {});
  assert.deepEqual(read.problems, []);
  assert.equal(read.grants.length, 1);
  assert.equal(read.grants[0].disclosure, 'fieldsOnly');
  assert.deepEqual(read.grants[0].allowedFields, ['Empresa.nome', 'Empresa.documento']);
});

void test('a disclosure mode outside fullRecord, fieldsOnly and summaryOnly is an error on the grant', () => {
  const read = accessGrantsOf({
    grants: [{
      grantId: 'pessoaVeEmpresa',
      actorRef: 'pessoa',
      entityRefs: ['Empresa'],
      disclosure: { mode: 'hidden', allowedFields: ['Empresa.nome'] },
    }],
  }, {});
  assert.deepEqual(read.grants, []);
  assert.equal(read.problems.length, 1);
  assert.equal(read.problems[0].severity, 'error');
  assert.equal(read.problems[0].path, 'pessoaVeEmpresa');
  assert.match(read.problems[0].message, /pessoaVeEmpresa/);
});

void test('serve requests add one connection grant beside the L4 grants', () => {
  const read = accessGrantsOf(summary, {}, [
    { serves: 'cm.record' },
    { serves: 'cm.describe' },
  ]);
  assert.deepEqual(read.problems, []);
  assert.deepEqual(read.grants.map(grant => grant.grantId), ['pessoaVeEmpresa', 'connection_cm']);
  assert.equal(read.grants[1]?.actorRef, 'connection:cm');
  assert.deepEqual(read.grants[1]?.entityRefs, []);
  const alone = accessGrantsOf(null, {}, [{ serves: 'cm.record' }]);
  assert.deepEqual(alone.grants.map(grant => grant.grantId), ['connection_cm']);
});

import { relationshipsOf as supportRelationshipsOf } from '/_102021_/l2/agentDefsL1/steps/support70/io.js';
import { relationshipsOf as controllersRelationshipsOf } from '/_102021_/l2/agentDefsL1/steps/controllers60/io.js';

const relationshipIndex = {
  relationships: [
    // declared by the parent: the column belongs to the child
    { relationshipId: 'parentChildren', from: 'Parent', to: 'Child', type: 'oneToMany', required: true, field: 'Child.parentId' },
    // declared by the child: already in the form of the column
    { relationshipId: 'childParent', from: 'Child', to: 'Parent', type: 'manyToOne', required: false, field: 'Child.parentId' },
    // no entity before the field, or no field: nothing says which side owns the column
    { relationshipId: 'bare', from: 'Parent', to: 'Child', field: 'parentId' },
    { relationshipId: 'noField', from: 'Parent', to: 'Other', type: 'manyToMany' },
    // a field of an entity that is neither side stays as declared
    { relationshipId: 'stranger', from: 'Parent', to: 'Child', field: 'Third.parentId' },
  ],
};

void test('a relationship declared by the parent with the field of the child is the column of the child, in both readers', () => {
  const expected = [
    { relationshipId: 'parentChildren', from: 'Child', to: 'Parent', field: 'Child.parentId', required: true },
    { relationshipId: 'childParent', from: 'Child', to: 'Parent', field: 'Child.parentId', required: false },
    { relationshipId: 'bare', from: 'Parent', to: 'Child', field: 'parentId', required: false },
    { relationshipId: 'noField', from: 'Parent', to: 'Other', field: '', required: false },
    { relationshipId: 'stranger', from: 'Parent', to: 'Child', field: 'Third.parentId', required: false },
  ];
  assert.deepEqual(supportRelationshipsOf(relationshipIndex), expected);
  assert.deepEqual(controllersRelationshipsOf(relationshipIndex), expected);
});
