/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/mdmPlatformLimits.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { MDM_LIST_USERS_PAGE_SIZE_MAX } from '/_102021_/l2/agentMaterializeL1/helpers/mdmPlatformLimits.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONTRACT = path.resolve(HERE, '../../../../mls-102034/l1/mdm/layer_3_usecases/identityUsersContracts.ts');

test('d1_245: the page cap is the one the MDM contract enforces', () => {
  const found = /const PAGE_SIZE_MAX = (\d+);/u.exec(readFileSync(CONTRACT, 'utf8'));
  assert.ok(found, 'identityUsersContracts.ts must still declare PAGE_SIZE_MAX');
  assert.equal(MDM_LIST_USERS_PAGE_SIZE_MAX, Number(found[1]));
});

