/// <mls fileReference="_102021_/l2/helpers/l1Defs/portSignatures.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { MDM_LIST_USERS_STATUS, MDM_ROLE_TAG_MODE, MDM_USER_STATUS } from '/_102021_/l2/helpers/l1Defs/portSignatures.js';

const CONTRACTS = fileURLToPath(new URL('../../../../mls-102034/l1/mdm/layer_3_usecases/', import.meta.url));

function typeBody(source: string, name: string): string {
  const match = source.match(new RegExp(`export type ${name} = ([^;]+);`));
  assert.ok(match, name);
  return match[1];
}

/** Literals of a union, following one alias (`MdmUserStatus | 'all'`). */
function literals(source: string, name: string): string[] {
  const body = typeBody(source, name);
  const parts = body.split('|').map(part => part.trim());
  const out: string[] = [];
  for (const part of parts) {
    const quoted = part.match(/^'([^']*)'$/u);
    if (quoted) {
      out.push(quoted[1]);
      continue;
    }
    assert.match(part, /^[A-Za-z0-9_]+$/u, part);
    out.push(...literals(source, part));
  }
  return out;
}

function quoted(values: readonly string[]): string {
  return values.map(value => JSON.stringify(value)).join(' | ');
}

test('d1_472 s6d: role tag mode and user status match the runtime contracts', () => {
  const identity = readFileSync(path.join(CONTRACTS, 'identityUsersContracts.ts'), 'utf8');
  assert.equal(MDM_ROLE_TAG_MODE, quoted(literals(identity, 'MdmRoleTagMode')));
  assert.equal(MDM_USER_STATUS, quoted(literals(identity, 'MdmUserStatus')));
  assert.equal(MDM_LIST_USERS_STATUS, quoted(literals(identity, 'MdmListUsersStatusFilter')));

  const named: string[] = [];
  for (const file of readdirSync(CONTRACTS).filter(name => name.endsWith('Contracts.ts'))) {
    const source = readFileSync(path.join(CONTRACTS, file), 'utf8');
    for (const match of source.matchAll(/export type ([A-Za-z0-9_]+) = ([^;]+);/gu)) {
      if (match[2].includes("'")) named.push(`${file}:${match[1]}`);
    }
  }
  assert.deepEqual(named.sort(), [
    'identityUsersContracts.ts:MdmListUsersStatusFilter',
    'identityUsersContracts.ts:MdmRoleTagMode',
    'identityUsersContracts.ts:MdmUserStatus',
    'registrationContracts.ts:AccessRequestDecision',
    'registrationContracts.ts:AccessRequestStatus',
    'registrationContracts.ts:SelfRegistrationStatus',
  ]);
});
