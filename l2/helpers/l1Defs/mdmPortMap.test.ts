/// <mls fileReference="_102021_/l2/helpers/l1Defs/mdmPortMap.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';

import { mdmPortMap } from '/_102021_/l2/helpers/l1Defs/mdmPortMap.js';

test('every MDM port-map key is a capability id of the mdm catalog', () => {
  const ids = Object.keys(mdm.capabilities);
  for (const id of Object.keys(mdmPortMap)) {
    assert.equal(ids.includes(id), true, id);
  }
});
