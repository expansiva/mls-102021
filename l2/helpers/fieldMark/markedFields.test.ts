/// <mls fileReference="_102021_/l2/helpers/fieldMark/markedFields.test.ts" enhancement="_blank"/>

// d1_377 s1: the walk reports secret, onRequest and never, and drops a field with no mark or with a display that is neither.

import assert from 'node:assert/strict';
import test from 'node:test';

import { markedFields } from '/_102021_/l2/helpers/fieldMark/markedFields.js';

void test('d1_377 s1: the three marks, a field with none, and an invalid display', () => {
  const fields = {
    password: { type: 'string', secret: true },
    accessKey: { type: 'string', display: 'onRequest' },
    token: { type: 'string', display: 'never' },
    name: { type: 'string' },
    note: { type: 'string', display: 'always' },
    details: { type: 'object', fields: { pin: { type: 'string', display: 'never' }, label: { type: 'string', display: true } } },
  };
  assert.deepEqual(markedFields(fields), [
    { path: 'password', mark: 'secret' },
    { path: 'accessKey', mark: 'onRequest' },
    { path: 'token', mark: 'never' },
    { path: 'details.pin', mark: 'never' },
  ]);
  assert.deepEqual(markedFields(null), []);
});
