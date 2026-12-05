/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/d1_414_s2g2.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { mdmContactChannelProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { mdmContextSection } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';

const FACADE = readFileSync(
  '/Volumes/WagnerSSD1/collab/mls-base/mls-102034/l1/mdm/layer_3_usecases/mdmFacade.ts',
  'utf8',
);

const CONTACT = {
  mdm: {
    calls: [
      {
        id: 'findContact',
        target: 'entity',
        method: 'findByContact',
        when: [],
        result: ['mdmId', 'owners', 'owner'],
        refusals: [{
          code: 'CONTACT_OWNED_BY_MANY_PERSONS',
          status: 409,
          message: 'The contact belongs to more than one person.',
          when: [{ kind: 'prior', call: 'findContact', path: 'owners', count: 'many', present: true }],
        }],
        arguments: [
          { name: 'contactType', value: 'Email', origin: { kind: 'literal' } },
          { name: 'value', path: 'email', origin: { kind: 'contract', path: 'email' } },
        ],
      },
      {
        id: 'createPerson',
        target: 'entity',
        method: 'create',
        when: [
          { kind: 'prior', call: 'findContact', path: 'owner', present: false },
          { kind: 'prior', call: 'findContact', path: 'owners', count: 'many', present: false },
        ],
        arguments: [{ name: 'subtype', value: 'Person', origin: { kind: 'literal' } }],
      },
      {
        id: 'createContact',
        target: 'entity',
        method: 'create',
        when: [{ kind: 'prior', call: 'findContact', path: 'mdmId', present: false }],
        arguments: [{ name: 'subtype', value: 'ContactChannel', origin: { kind: 'literal' } }],
      },
      {
        id: 'linkContact',
        target: 'entity',
        method: 'link',
        when: [{ kind: 'prior', call: 'createPerson', path: 'mdmId', present: true }],
        arguments: [
          { name: 'fromId', origin: { kind: 'prior', path: 'mdmId', calls: ['createPerson'] } },
          {
            name: 'toId',
            origin: {
              kind: 'prior',
              sources: [
                { call: 'findContact', path: 'mdmId' },
                { call: 'createContact', path: 'mdmId' },
              ],
            },
          },
        ],
      },
      {
        id: 'attachRole',
        target: 'entity',
        method: 'attachRole',
        when: [],
        arguments: [{
          name: 'mdmId',
          origin: {
            kind: 'prior',
            sources: [
              { call: 'findContact', path: 'owner' },
              { call: 'createPerson', path: 'mdmId' },
            ],
          },
        }],
      },
    ],
  },
};

const DOCUMENT = {
  mdm: {
    calls: [
      {
        id: 'findDocument',
        target: 'entity',
        method: 'findByDocument',
        when: [],
        arguments: [
          { name: 'docType', value: 'CPF', origin: { kind: 'literal' } },
          { name: 'docId', path: 'docId', origin: { kind: 'contract', path: 'docId' } },
        ],
      },
      {
        id: 'createPerson',
        target: 'entity',
        method: 'create',
        when: [{ kind: 'prior', call: 'findDocument', path: 'mdmId', present: false }],
        arguments: [{ name: 'name', path: 'name', origin: { kind: 'contract', path: 'name' } }],
      },
      {
        id: 'attachRole',
        target: 'entity',
        method: 'attachRole',
        when: [],
        arguments: [{
          name: 'mdmId',
          origin: { kind: 'prior', path: 'mdmId', calls: ['findDocument', 'createPerson'] },
        }],
      },
    ],
  },
};

void test('d1_414 s2g2: a contact plan teaches owners, the count and the refusal', () => {
  const text = mdmContextSection('mod', null, FACADE, [], null, '', CONTACT.mdm.calls as never);
  assert.match(text, /`mdmId` from `findContact\.owner` or `createPerson\.mdmId`/);
  assert.match(text, /`toId` from `findContact\.mdmId` or `createContact\.mdmId`/);
  assert.match(text, /did not produce `the single owner`/);
  assert.match(text, /did not produce more than one `owners`/);
  assert.match(text, /when `findContact\.owners` has more than one id throw `new AppError\('CONTACT_OWNED_BY_MANY_PERSONS', 'The contact belongs to more than one person\.', 409\)` before any write/);
  assert.match(text, /returns the \*\*ContactChannel\*\* record, not the person/);
  assert.match(text, /contactOwners/);
  assert.match(text, /does not create another channel/);
  assert.match(text, /createContact` `ctx\.mdm\.entity\.create` only when `findContact` did not produce `mdmId`/);
});

void test('d1_414 s2g2: a findByDocument plan does not grow the contact sentences', () => {
  const text = mdmContextSection('mod', null, FACADE, [], null, '', DOCUMENT.mdm.calls as never);
  assert.equal(text.includes('ContactChannel'), false);
  assert.equal(text.includes('contactOwners'), false);
  assert.equal(text.includes('CONTACT_OWNED_BY_MANY_PERSONS'), false);
  assert.equal(text.includes('more than one'), false);
  assert.match(text, /entity\.findByDocument` returns the read result/);
  assert.match(text, /entity\.create` takes flat details/);
  assert.equal(text.includes('Arguments:'), false);
});

const CALLS = [{ target: 'entity', method: 'findByContact' }, { target: 'entity', method: 'attachRole' }];

void test('d1_414 s2g2: the gate refuses the channel id and accepts the owner', () => {
  const bad = readFileSync(
    '/Volumes/WagnerSSD1/collab/todo/projetos/rebuildAll/evidencias/how_d1_414_inscricao/createRegistration.ts.gerado',
    'utf8',
  );
  const refused = mdmContactChannelProblems(bad, CALLS);
  assert.ok(refused.some(item => item.startsWith('MDM_CONTACT_OWNERS_UNREAD')), refused.join('\n'));
  assert.ok(refused.some(item => item.startsWith('MDM_CONTACT_CHANNEL_AS_PERSON')), refused.join('\n'));

  const good = `
    const channel = await ctx.mdm.entity.findByContact('Email', input.email);
    const owners = channel?.details?.relationshipRefs?.contactOwners ?? [];
    if (owners.length > 1) throw new AppError('CONTACT_OWNED_BY_MANY_PERSONS', 'The contact belongs to more than one person.', 409);
    let personId: string;
    if (owners.length === 1) personId = owners[0];
    else {
      const person = await ctx.mdm.entity.create({ details: { subtype: 'Person', name: input.name } });
      personId = person.mdmId;
      const channelId = channel?.mdmId ?? (await ctx.mdm.entity.create({ details: { subtype: 'ContactChannel' } })).mdmId;
      await ctx.mdm.entity.link({ fromId: personId, toId: channelId, type: 'HasContact' });
    }
    await ctx.mdm.entity.attachRole(personId, 'mod.Person');
  `;
  assert.deepEqual(mdmContactChannelProblems(good, CALLS), []);
  assert.deepEqual(mdmContactChannelProblems(bad, [{ target: 'entity', method: 'findByDocument' }]), []);
});
