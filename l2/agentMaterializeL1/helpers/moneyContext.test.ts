/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/moneyContext.test.ts" enhancement="_blank"/>

// d1_373: the steps that write code tell the model what an amount is, only when the entities they show have a field of type money.

import assert from 'node:assert/strict';
import test from 'node:test';

import { MONEY_IMPORT, MONEY_SOURCE_REF, moneyPathsOf, moneySection } from '/_102021_/l2/agentMaterializeL1/helpers/moneyContext.js';

const ontology = (fields: unknown) => `export const definition = ${JSON.stringify({ entityId: 'Invoice', record: { fields } })} as const;\n`;

void test('d1_373: the money fields of an ontology are found at any depth, and nothing else', () => {
  const source = ontology({ id: { type: 'uuid' }, total: { type: 'money' }, details: { type: 'object', fields: { tax: { type: 'money' }, note: { type: 'string' }, lines: { type: 'object', fields: { unitPrice: { type: 'money' } } } } }, qty: { type: 'number' } });
  assert.deepEqual(moneyPathsOf(source), ['total', 'details.tax', 'details.lines.unitPrice']);
  assert.deepEqual(moneyPathsOf(ontology({ qty: { type: 'number' } })), []);
  assert.deepEqual(moneyPathsOf('not an ontology'), []);
  assert.deepEqual(moneyPathsOf(null), []);
});

void test('d1_373: the section names the fields and says what an amount is, in general terms; no field, no section', () => {
  const text = moneySection([{ entityId: 'Invoice', paths: ['total', 'details.tax'] }, { entityId: 'Note', paths: [] }]);
  assert.match(text, /^## Money fields\n\n- Invoice: `total`, `details\.tax`\nA value of type money is a decimal string; arithmetic and comparison on it use the platform money functions \(`\/_102034_\/l2\/shared\/money\.js`\), never `Number`, `parseFloat` or `toFixed`\.\n$/u);
  assert.equal(MONEY_IMPORT, '/_102034_/l2/shared/money.js');
  assert.equal(moneySection([{ entityId: 'Note', paths: [] }]), '');
  assert.equal(moneySection([]), '');
});

void test('d1_373: the section shows the signatures it is given, so the model can use the functions', () => {
  const text = moneySection([{ entityId: 'Invoice', paths: ['total'] }], 'export function moneyAdd(a: string, b: string, scale: number): string { … }');
  assert.match(text, /\n```ts\nexport function moneyAdd\(a: string, b: string, scale: number\): string \{ … \}\n```\n$/u);
  assert.equal(MONEY_SOURCE_REF, '_102034_/l2/shared/money.ts');
  assert.equal(moneySection([{ entityId: 'Invoice', paths: [] }], 'export function x(): void { … }'), '', 'no money field, no signatures');
});

void test('d1_373: the usecase gate allows the import of the platform money functions and still refuses another platform file outside /l1/', async () => {
  const { usecaseGate } = await import('/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js');
  const input = { header: '/// h', functionName: 'doIt', moduleName: 'desk', project: 102099, siblingImports: [], ruleIds: [] } as never;
  const code = (specifier: string) => `/// h\nimport { moneyAdd } from '${specifier}';\nexport async function doIt(input: unknown, ctx: unknown) { return moneyAdd('1', '2', 2); }\n`;
  assert.equal(usecaseGate(code(MONEY_IMPORT), input).some(item => item.includes('is outside the platform')), false);
  assert.equal(usecaseGate(code('/_102034_/l2/shared/other.js'), input).some(item => item.includes('is outside the platform')), true);
});
