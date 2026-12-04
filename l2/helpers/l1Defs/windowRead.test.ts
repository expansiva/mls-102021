/// <mls fileReference="_102021_/l2/helpers/l1Defs/windowRead.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { BY_WINDOW, READ_WINDOW, hasWindowRead } from '/_102021_/l2/helpers/l1Defs/windowRead.js';

void test('a body with read.window or aggregate.byWindow as a string is a window read; neither is not', () => {
  assert.equal(hasWindowRead({ capabilities: { [READ_WINDOW]: 'Resume by window.' } }), true);
  assert.equal(hasWindowRead({ capabilities: { [BY_WINDOW]: 'Resume by month.' } }), true);
  assert.equal(hasWindowRead({ capabilities: { [READ_WINDOW]: 'Resume by window.', [BY_WINDOW]: 'Resume by month.' } }), true);
  assert.equal(hasWindowRead({ capabilities: {} }), false);
  assert.equal(hasWindowRead({ record: { fields: {} } }), false);
  assert.equal(hasWindowRead({ capabilities: { [BY_WINDOW]: true } }), false, 'non-string value is not a declaration');
  assert.equal(hasWindowRead({ capabilities: { 'read.mdmRecord': 'Master record.' } }), false);
});

void test('a capability name list is a window read when it names either capability', () => {
  assert.equal(hasWindowRead([READ_WINDOW]), true);
  assert.equal(hasWindowRead([BY_WINDOW]), true);
  assert.equal(hasWindowRead(['read.mdmRecord']), false);
  assert.equal(hasWindowRead([]), false);
});
