/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/mdmArguments.test.ts" enhancement="_blank"/>

// d1_414 s2a: the closed question for which route input feeds an MDM resolve.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1RequestGapAnswer } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { mdmArgumentGaps, mdmArgumentKey, mdmArgumentRoute, readMdmArguments } from '/_102021_/l2/agentDefsL1/steps/input20/mdmArguments.js';

function role(entityId: string, capabilities: Record<string, string>, docTypes: string[] = []): Record<string, unknown> {
  return {
    entityId,
    kind: 'role',
    subtype: 'Person',
    capabilities,
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            identification: {
              type: 'object',
              fields: {
                name: { type: 'string' },
                ...(docTypes.length ? { docType: { type: 'enum', values: docTypes.map(value => ({ value })) } } : {}),
              },
            },
          },
        },
      },
    },
  };
}

const person = role('Member', { 'register.createOrAttach': 'Attach.', 'read.byId': 'Read.' });
const contacted = role('Member', {
  'register.createOrAttach': 'Attach.',
  'read.byId': 'Read.',
  'locate.byContact': 'By contact.',
  'link.contact': 'Link the contact.',
});
const documented = role('Member', {
  'register.createOrAttach': 'Attach.',
  'locate.byDocument': 'By document.',
}, ['CPF', 'Passport']);

function item(target: Record<string, unknown>): Record<string, unknown> {
  return {
    Item: {
      entityId: 'Item',
      record: { fields: { memberId: { type: 'record', to: ['Member'] }, note: { type: 'string' } } },
    },
    Member: target,
  };
}

const usecases = [
  { usecaseId: 'createItem', entity: 'Item', operation: 'create' },
  { usecaseId: 'listItem', entity: 'Item', operation: 'list' },
];

const requests = [
  { route: 'desk.save', uses: ['createItem'] },
  { route: 'desk.list', uses: ['listItem'] },
];

const routes = [{
  route: 'desk.save',
  input: '{ event: { id: string }; name: string; email: string; count: number }',
  description: 'name is the person name and email is the mail.',
}];

const origins = { 'Item.memberId': 'resolve:register.createOrAttach', 'Item.note': 'input' };

void test('d1_448: a create route that names the person at the root asks no mdmArgument', () => {
  const named = [{
    route: 'desk.save',
    input: '{ name: string; docType?: string; docId?: string; countryCode: string; contacts?: { contactType: string; value: string }[] }',
    description: 'The order opens the client.',
  }];
  const gaps = mdmArgumentGaps({ entities: item(person), usecases, requests, routes: named, origins });
  assert.deepEqual(gaps, []);
  const withFk = [{
    route: 'desk.save',
    input: '{ memberId: { id: string }; name: string; countryCode: string }',
    description: 'The client is already chosen.',
  }];
  const kept = mdmArgumentGaps({ entities: item(person), usecases, requests, routes: withFk, origins });
  assert.ok(kept.some(gap => gap.field === 'name'));
});

void test('a gap is born only for a create route of an entity a resolve answer names', () => {
  const gaps = mdmArgumentGaps({ entities: item(person), usecases, requests, routes, origins });
  assert.deepEqual(gaps.map(gap => gap.field), ['count', 'email', 'event.id', 'name']);
  assert.equal(gaps.some(gap => gap.route === 'desk.list'), false);
  for (const gap of gaps) {
    if (gap.field === 'count') assert.deepEqual(gap.candidates, ['none']);
    else assert.deepEqual(gap.candidates, ['name', 'none']);
  }
  assert.match(gaps.find(gap => gap.field === 'email')?.description ?? '', /email is the mail/);
  const quiet = mdmArgumentGaps({
    entities: item(person),
    usecases,
    requests,
    routes,
    origins: { 'Item.memberId': 'input' },
  });
  assert.deepEqual(quiet, []);
});

void test('contact candidates need locate.byContact or link.contact; document candidates need locate.byDocument', () => {
  const linked = mdmArgumentGaps({ entities: item(contacted), usecases, requests, routes, origins });
  const email = linked.find(gap => gap.field === 'email');
  assert.ok(email);
  assert.deepEqual(email.candidates, ['contact:email', 'contact:phone', 'contact:whatsapp', 'name', 'none']);
  const onlyLink = role('Member', { 'link.contact': 'Link.' });
  const fromLink = mdmArgumentGaps({ entities: item(onlyLink), usecases, requests, routes, origins });
  assert.ok(fromLink[0]?.candidates.includes('contact:email'));
  const docs = mdmArgumentGaps({ entities: item(documented), usecases, requests, routes, origins });
  const named = docs.find(gap => gap.field === 'name');
  assert.ok(named);
  assert.deepEqual(named.candidates, ['document:CPF', 'document:Passport', 'name', 'none']);
  assert.equal(named.candidates.some(item => item.startsWith('contact:')), false);
});

void test('a choice outside the candidates is refused; a stored choice is kept; a missing route stays pending', () => {
  const gaps = mdmArgumentGaps({ entities: item(contacted), usecases, requests, routes, origins });
  const route = mdmArgumentRoute('desk.save', 'email');
  const key = mdmArgumentKey('desk.save', 'email');
  const bad = new Map<string, D1RequestGapAnswer[]>([[route, [{ path: key, choice: 'session' }]]]);
  const refused = readMdmArguments(gaps, bad);
  assert.equal(refused.arguments[key], undefined);
  assert.equal(refused.invalid[0]?.choice, 'session');
  assert.ok(refused.invalid[0]?.candidates.includes('contact:email'));
  const empty = new Map<string, D1RequestGapAnswer[]>([[route, [{ path: key, choice: '' }]]]);
  assert.equal(readMdmArguments(gaps, empty).invalid.length, 1);
  const pending = readMdmArguments(gaps, new Map());
  assert.deepEqual(pending.arguments, {});
  assert.deepEqual(pending.invalid, []);
  const ok = new Map<string, D1RequestGapAnswer[]>([[route, [{ path: key, choice: 'contact:email' }]]]);
  assert.equal(readMdmArguments(gaps, ok).arguments[key], 'contact:email');
  const again = readMdmArguments(gaps, ok);
  assert.equal(again.arguments[key], 'contact:email');
  assert.deepEqual(again.invalid, []);
});
