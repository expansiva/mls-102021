/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/d1_414_s2d.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { mdmContextSection } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';

const FACADE = readFileSync(
  '/Volumes/WagnerSSD1/collab/mls-base/mls-102034/l1/mdm/layer_3_usecases/mdmFacade.ts',
  'utf8',
);

const PLAN = {
  mdm: {
    calls: [
      {
        id: 'findContact',
        target: 'entity',
        method: 'findByContact',
        when: [],
        arguments: [
          { name: 'contactType', value: 'Email', origin: { kind: 'literal' } },
          { name: 'value', path: 'email', origin: { kind: 'contract', path: 'email' } },
        ],
      },
      {
        id: 'createPerson',
        target: 'entity',
        method: 'create',
        when: [{ kind: 'prior', call: 'findContact', path: 'mdmId', present: false }],
        arguments: [
          { name: 'subtype', value: 'Person', origin: { kind: 'literal' } },
          { name: 'name', path: 'name', origin: { kind: 'contract', path: 'name' } },
        ],
      },
      {
        id: 'createContact',
        target: 'entity',
        method: 'create',
        when: [{ kind: 'prior', call: 'createPerson', path: 'mdmId', present: true }],
        arguments: [
          { name: 'subtype', value: 'ContactChannel', origin: { kind: 'literal' } },
        ],
      },
      {
        id: 'linkContact',
        target: 'entity',
        method: 'link',
        when: [{ kind: 'prior', call: 'createPerson', path: 'mdmId', present: true }],
        arguments: [
          { name: 'fromId', origin: { kind: 'prior', path: 'mdmId', calls: ['createPerson'] } },
          { name: 'type', value: 'HasContact', origin: { kind: 'literal' } },
        ],
      },
      {
        id: 'attachRole',
        target: 'entity',
        method: 'attachRole',
        when: [],
        arguments: [
          { name: 'role', value: 'mod.Person', origin: { kind: 'literal' } },
        ],
      },
    ],
  },
};

void test('d1_414 s2d: a contact plan lists each call with its arguments and the facade signature', () => {
  const text = mdmContextSection('mod', null, FACADE, [], null, '', PLAN.mdm.calls as never);
  for (const id of ['findContact', 'createPerson', 'createContact', 'linkContact', 'attachRole']) {
    assert.match(text, new RegExp(id));
  }
  assert.match(text, /findByContact/);
  assert.match(text, /literal `Email`/);
  assert.match(text, /findContact` did not produce `mdmId`/);
  assert.match(text, /createPerson` produced `mdmId`/);
  assert.match(text, /literal `Person`/);
  assert.match(text, /`fromId` from `createPerson.mdmId`/);
  assert.match(text, /literal `HasContact`/);
  assert.match(text, /public async findByContact/);
  assert.match(text, /public async link/);
  const order = ['findContact', 'createPerson', 'createContact', 'linkContact', 'attachRole'].map(id => text.indexOf(id));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(order.every(index => index >= 0));
});

void test('d1_414 s2d: one create and attachRole keep the short method lines', () => {
  const calls = [
    { target: 'entity', method: 'create', alternative: false },
    { target: 'entity', method: 'attachRole', alternative: false },
  ];
  const text = mdmContextSection('mod', null, FACADE, [], null, '', calls);
  assert.match(text, /entity\.create` takes flat details/);
  assert.equal(text.includes('Arguments:'), false);
  assert.equal(text.includes('findByContact'), false);
});
