/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/derivedHow.test.ts" enhancement="_blank"/>

// d1_424 s3: the context of a panel usecase shows, from the def, how each measure is computed, the window and its unit and the groups, and tells the model it does not choose them.
// A gap the def names is cited by its code. A def written before (no `measuresOf`) gives the section it gave.

import assert from 'node:assert/strict';
import test from 'node:test';

import { derivedHowLines, derivedReadSection, derivedReadValue } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';

const LISTS = [{ entityId: 'Titulo', importPath: '/_1_/l1/m/layer_2_application/usecases/listTitulo.js', signatures: 'export async function listTitulo' }];

const OLD = { mode: 'onRead', sources: ['Titulo'], windowField: 'periodo', groupBy: ['origem'], measures: ['details.valorTotal', 'details.quantidadeVencidos'] };

const HOW = {
  ...OLD,
  measuresOf: [
    { measure: 'details.valorTotal', op: 'sum', source: 'Titulo', field: 'details.valor' },
    { measure: 'details.quantidadeVencidos', op: 'count', source: 'Titulo', where: { source: 'Titulo', field: 'details.vencido', value: 'true' } },
  ],
  window: { source: 'Titulo', field: 'vencimento' },
  groups: [{ field: 'origem', source: 'Titulo', sourceField: 'origem' }],
  gaps: ['DDM_GRAIN_UNSTATED'],
};

const section = (derivedRead: unknown): string => derivedReadSection(derivedReadValue({ derivedRead })!, LISTS);

void test('the section shows, per measure, the account, the source, the field and the filter, and the window and the group', () => {
  const text = section(HOW);
  assert.match(text, /- `details\.valorTotal`: sum of `details\.valor` of the records of `Titulo`\./u);
  assert.match(text, /- `details\.quantidadeVencidos`: count of the records of `Titulo` where `details\.vencido` of `Titulo` is `true`\./u);
  assert.match(text, /Window: the row starts at `vencimento` of `Titulo`; the length of one window is not stated\./u);
  assert.match(text, /- `origem`: `origem` of `Titulo`\./u);
});

void test('it says the model does not choose them, and what stays with the model', () => {
  const text = section(HOW);
  assert.match(text, /do not choose the operation, the source, the field, the condition, the date or the unit of the window/u);
  assert.match(text, /What stays with you: a field of a source that its list does not return/u);
  assert.match(text, /calculated by you from the L4 prose of that field/u);
});

void test('a unit the def gives is shown; a gap the def names is cited by its code, with the sketch asked', () => {
  const withUnit = section({ ...HOW, window: { source: 'Titulo', field: 'vencimento', grain: 'month' }, gaps: [] });
  assert.match(withUnit, /one window is one `month`\./u);
  assert.doesNotMatch(withUnit, /The def names what the L4 does not say/u);
  const gap = section(HOW);
  assert.match(gap, /The def names what the L4 does not say: `DDM_GRAIN_UNSTATED`\. Do not guess it\. Write the sketch that cites each code/u);
});

void test('a part the def does not state is said so, not left out', () => {
  const text = section({ ...OLD, measuresOf: [], window: undefined, groups: [], gaps: ['DDM_WINDOW_UNSTATED', 'DDM_GRAIN_UNSTATED', 'DDM_GROUP_UNSTATED:origem'] });
  assert.match(text, /Measures: none of them is stated\./u);
  assert.match(text, /Window: the date it starts at is not stated; the length of one window is not stated\./u);
  assert.match(text, /Groups: none of them is stated\./u);
  assert.match(text, /`DDM_WINDOW_UNSTATED`, `DDM_GRAIN_UNSTATED`, `DDM_GROUP_UNSTATED:origem`/u);
});

void test('the text is generated from the def: no name of a module or an entity is fixed in it', () => {
  const other = section({ ...HOW, sources: ['Zebra'], measuresOf: [{ measure: 'details.m', op: 'count', source: 'Zebra' }], window: { source: 'Zebra', field: 'quando' }, groups: [{ field: 'g', source: 'Zebra', sourceField: 'k' }] });
  assert.doesNotMatch(derivedHowLines(derivedReadValue({ derivedRead: HOW })!).join('\n').replace(/`Titulo`|`details\.[A-Za-z]+`|`vencimento`|`origem`/gu, ''), /Titulo|Compra|Recebiveis|financeiro/u);
  assert.match(other, /count of the records of `Zebra`/u);
});

void test('a def with no measuresOf (written before) gives the section it gave, byte for byte', () => {
  const old = section(OLD);
  const expected = [
    '## Derived read',
    '',
    'The summary is calculated on read. Nobody writes this table in alpha.',
    '',
    'Window field: `periodo`. Group by: `origem`.',
    '',
    'Measures: `details.valorTotal`, `details.quantidadeVencidos`.',
    '',
    'Do not read or write the table of this summary. Do not call `resolveRepository` for this entity.',
    '',
    'Calculate it from the list usecases of the sources, by that window and those groups:',
    '',
    '### Titulo',
    '',
    'Import from `/_1_/l1/m/layer_2_application/usecases/listTitulo.js`.',
    '',
    'export async function listTitulo',
    '',
  ].join('\n');
  assert.equal(old, expected);
  assert.deepEqual(derivedHowLines(derivedReadValue({ derivedRead: OLD })!), []);
  assert.equal(derivedReadValue({ derivedRead: OLD })!.measuresOf, undefined);
});
