/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/requests50/accessSection.test.ts" enhancement="_blank"/>

// d1_368: a rule that only says who may use a screen is the grant the controller already applies: the section of access says to name it and not to check the session again.

import assert from 'node:assert/strict';
import test from 'node:test';

import { accessSection } from '/_102021_/l2/agentMaterializeL1/steps/requests50/context.js';

const CONTRACT = "export const contract = { 'GET /notes': { access: { grants: ['reader'] } } };";
const GRANTS = [{ grantId: 'reader', actorRef: 'editor', scopeMode: 'organization' }];

void test('d1_368: the section of access tells the route to name an access-only rule in a comment and not to check the session again', () => {
  const text = accessSection([{ route: 'GET /notes' } as never], CONTRACT, GRANTS);
  assert.match(text, /A rule that only says who may use a screen is applied by the controller's grant: name it in a comment where the route starts;/u);
  assert.match(text, /do not check `actorScope`, `activeCompanyId` or the session again for it\./u);
  assert.equal(accessSection([{ route: 'GET /notes' } as never], CONTRACT, []), '', 'no grant, no section');
});
