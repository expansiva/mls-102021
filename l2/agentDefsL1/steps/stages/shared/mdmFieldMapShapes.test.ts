/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/shared/mdmFieldMapShapes.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { mdmFieldMap } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';

test('d1_500 s1: a list, an object, and a platform field each map as one value', () => {
  const mapped = mdmFieldMap('ledger', {
    subtype: 'Company',
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            base: {
              type: 'object',
              fields: {
                contacts: { type: 'object', collection: true, required: true, filledBy: 'platform' },
                relationshipRefs: { type: 'object', required: true, filledBy: 'platform' },
              },
            },
            ledger: {
              type: 'object',
              fields: {
                rates: {
                  type: 'object',
                  collection: true,
                  fields: {
                    itemId: { type: 'record', required: true },
                    amount: { type: 'money', required: true },
                    currency: { type: 'enum', required: true },
                  },
                },
                settings: {
                  fields: {
                    mode: { type: 'string' },
                  },
                },
                note: { type: 'string' },
              },
            },
          },
        },
      },
    },
  });
  assert.deepEqual(mapped.missingFromRuntime, []);
  assert.deepEqual(mapped.fieldMap, [
    { from: 'base.contacts', to: 'contacts', required: true, type: 'list', readOnly: true },
    { from: 'base.relationshipRefs', to: 'relationshipRefs', required: true, type: 'object', readOnly: true },
    { from: 'ledger.rates', to: 'ledger.rates', required: false, type: 'list' },
    { from: 'ledger.settings', to: 'ledger.settings', required: false, type: 'object' },
    { from: 'ledger.note', to: 'ledger.note', required: false, type: 'string' },
  ]);
});
