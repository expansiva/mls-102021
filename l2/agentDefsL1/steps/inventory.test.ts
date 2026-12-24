/// <mls fileReference="_102021_/l2/agentDefsL1/steps/inventory.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { inventoryFromFiles, type DefsFile, type InventoryReference } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

interface Relationship {
  to: string;
  mode: 'fk' | 'link';
  via: string;
  required?: boolean;
  direction?: 'to' | 'from';
}

const CONTRACT: DefsFile = {
  path: 'l2/library/web/contracts/loans.defs.ts',
  text: '/// <mls fileReference="_1_/l2/library/web/contracts/loans.defs.ts" enhancement="_blank"/>\n\nexport {};\n',
};

function entity(entityId: string, relationships: Record<string, Relationship>): DefsFile {
  return {
    path: `l4/library/ontology/${entityId}.defs.ts`,
    text: `export const entity = ${JSON.stringify({ entityId, relationships })} as const;\n`,
  };
}

function referencesOf(loan: Record<string, Relationship>, book: Record<string, Relationship> = {}): Record<string, InventoryReference[]> {
  const inventory = inventoryFromFiles([CONTRACT, entity('Loan', loan), entity('Book', book)]);
  return Object.fromEntries(inventory.entities.map(item => [item.entityId, item.references]));
}

const EXPECTED = { Book: [], Loan: [{ field: 'bookId', to: 'Book', required: true }] };
const KEY: Relationship = { to: 'Book', mode: 'fk', via: 'Loan.bookId', required: true };
const INVERSE: Relationship = { to: 'Loan', mode: 'fk', via: 'Loan.bookId', required: true };

test('direction `to` on the inverse side only: the key holder gets the reference', () => {
  assert.deepEqual(referencesOf({ book: KEY }, { loans: { ...INVERSE, direction: 'to' } }), EXPECTED);
});

test('direction `to` on the key side gives the same result', () => {
  assert.deepEqual(referencesOf({ book: { ...KEY, direction: 'to' } }, { loans: INVERSE }), EXPECTED);
});

test('no direction gives the same result', () => {
  assert.deepEqual(referencesOf({ book: KEY }, { loans: INVERSE }), EXPECTED);
});

test('a relationship that is not `fk` gives no reference', () => {
  assert.deepEqual(referencesOf({ book: { ...KEY, mode: 'link', direction: 'to' } }), { Book: [], Loan: [] });
});

test('a key inside a group keeps its whole path', () => {
  const found = referencesOf({ book: { ...KEY, via: 'Loan.details.library.bookId' } });
  assert.deepEqual(found.Loan, [{ field: 'details.library.bookId', to: 'Book', required: true }]);
});

test('a key to the own entity enters once', () => {
  const found = referencesOf({ parent: { to: 'Loan', mode: 'fk', via: 'Loan.parentLoanId', direction: 'to' } });
  assert.deepEqual(found.Loan, [{ field: 'parentLoanId', to: 'Loan', required: false }]);
});
