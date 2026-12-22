/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { interfacesLine, nameMainInterface, readOutputTypes } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.js';

const MODELS = ['Bin', 'Ticket'];

const NESTED = `/** One ticket, with the record it points to. */
export interface TicketRow extends Ticket {
  bin: Bin;
  late?: boolean;
  state: 'open' | 'done' | null;
  code: -1 | 2 | true;
}

export interface TotalRow {
  name: string;
  total: Money;
  count: number;
}

/** What the use case returns. */
export interface listTicketsOutput {
  /** Tickets that match the filters. */
  items: TicketRow[];
  totals: TotalRow[];
  empty: [];
}`;

function errorsOf(text: string): string[] {
  return readOutputTypes(text, 'listTickets', MODELS).errors;
}

function wrapped(field: string): string {
  return `export interface listTicketsOutput {\n  ${field}\n}`;
}

void test('d1_530 s1: a row with its records nested in it is accepted, and the cited models and Money are listed', () => {
  assert.deepEqual(readOutputTypes(NESTED, 'listTickets', MODELS), { errors: [], models: ['Bin', 'Ticket'], money: true });
  assert.deepEqual(readOutputTypes(wrapped('rows: Ticket[];'), 'listTickets', MODELS), { errors: [], models: ['Ticket'], money: false });
});

void test('d1_530 s1: a syntax error is refused', () => {
  assert.ok(errorsOf('export interface listTicketsOutput { rows: Ticket[ }').some(line => line.startsWith('output syntax: ')));
  assert.ok(errorsOf('').includes('output has no interface listTicketsOutput'));
});

void test('d1_530 s1: a declaration that is not an interface is refused', () => {
  for (const other of [
    'export type Row = string;',
    "import type { Ticket } from './Ticket.js';",
    'export const rows = 1;',
    'export default interface Row { a: string; }',
  ]) {
    assert.ok(errorsOf(`${other}\n${wrapped('a: string;')}`).some(line => line.startsWith('output takes only export interface declarations')), other);
  }
});

void test('d1_530 s1: the interface of the use case is required, with a field', () => {
  assert.deepEqual(errorsOf('export interface Row { a: string; }'), ['output has no interface listTicketsOutput']);
  assert.deepEqual(errorsOf('export interface listTicketsOutput {}'), ['output interface listTicketsOutput has no field']);
});

void test('d1_528 s6e: the interface of the use case may be only an `extends`, which returns the model', () => {
  assert.deepEqual(readOutputTypes('export interface listTicketsOutput extends Ticket {}', 'listTickets', MODELS), { errors: [], models: ['Ticket'], money: false });
  assert.deepEqual(errorsOf('export interface listTicketsOutput extends Shelf {}'), ['output listTicketsOutput: Shelf is not a model, an interface of the output or a basic type']);
});

void test('d1_528 s6e: an interface that differs from the use case name only in the first letter takes the name, where declared and where cited', () => {
  const written = `/** ListTicketsOutput of the list. */
export interface Row {
  whole: ListTicketsOutput;
  some: ListTicketsOutput[] | null;
}
export interface Wider extends ListTicketsOutput {
  label: 'ListTicketsOutput';
}
export interface ListTicketsOutput extends Ticket {}`;
  const named = `/** ListTicketsOutput of the list. */
export interface Row {
  whole: listTicketsOutput;
  some: listTicketsOutput[] | null;
}
export interface Wider extends listTicketsOutput {
  label: 'ListTicketsOutput';
}
export interface listTicketsOutput extends Ticket {}`;
  assert.equal(nameMainInterface(written, 'listTickets'), named);
  assert.deepEqual(errorsOf(named), []);
});

void test('d1_528 s6e: nothing is renamed when the interface exists or when no name differs only in the first letter', () => {
  for (const text of [
    'export interface listTicketsOutput { a: ListTicketsOutput; }\nexport interface ListTicketsOutput { b: string; }',
    'export interface ListTicketOutput { a: string; }',
    'export interface Listticketsoutput { a: string; }',
    'export interface Row { a: string; }',
  ]) {
    assert.equal(nameMainInterface(text, 'listTickets'), text, text);
  }
});

void test('d1_530 s1: a type name that is not a model, an interface of the output or a basic type is refused', () => {
  for (const type of ['Shelf', 'any', 'unknown', 'undefined', 'never', 'object', 'Array<Ticket>', 'Record<string, number>', 'Date', 'Ticket.id']) {
    const errors = errorsOf(wrapped(`row: ${type};`));
    assert.ok(errors.some(line => line.startsWith('output listTicketsOutput.row: ') && line.endsWith('is not a model, an interface of the output or a basic type')), `${type}: ${errors.join('; ')}`);
  }
  assert.deepEqual(errorsOf(wrapped('row: { shelf: Shelf };')), ['output listTicketsOutput.row.shelf: Shelf is not a model, an interface of the output or a basic type']);
  assert.ok(errorsOf('export interface listTicketsOutput extends Shelf { a: string; }').some(line => line.includes(': Shelf is not a model')));
  assert.ok(errorsOf(wrapped("row: import('./x.js').Row;")).some(line => line.includes('is not a type the output takes')));
  assert.ok(errorsOf(wrapped('row: typeof other;')).some(line => line.includes('is not a type the output takes')));
  assert.deepEqual(errorsOf(wrapped('row;')), ['output listTicketsOutput.row has no type']);
});

void test('d1_530 s1: an interface with the name of a model or of Money is refused', () => {
  for (const name of ['Ticket', 'Money']) {
    assert.deepEqual(errorsOf(`export interface ${name} { a: string; }\n${wrapped('a: string;')}`), [`output interface ${name} takes the name of a model or of Money`]);
  }
});

void test('d1_530 s1: an HTTP paging field is refused at any depth', () => {
  for (const name of ['page', 'pageSize', 'hasMore', 'offset']) {
    assert.deepEqual(errorsOf(wrapped(`${name}: number;`)), [`output listTicketsOutput.${name} is an HTTP form`]);
    assert.deepEqual(errorsOf(`export interface Row { ${name}?: number; }\n${wrapped('rows: Row[];')}`), [`output Row.${name} is an HTTP form`]);
    assert.deepEqual(errorsOf(wrapped(`meta: { ${name}: number };`)), [`output listTicketsOutput.meta.${name} is an HTTP form`]);
  }
  assert.deepEqual(errorsOf(wrapped('items: Ticket[];')), []);
});

void test('d1_530 s1: `= {` is refused, so the def can be read back', () => {
  const expected = 'output has `= {`, which the def readers take for the start of the definition';
  assert.deepEqual(errorsOf(wrapped('/** shape = { a } */\n  a: string;')), [expected]);
});

void test('d1_530 s1: the interfaces of a def file come in one line, with their comments', () => {
  const file = `/// <mls fileReference="x" enhancement="_blank"/>\n\n/** An amount. */\nexport type Money = string;\n\n/** Returned. */\nexport interface listTicketsOutput {\n  /** Total. */\n  total: Money;\n}\n\nexport const definition = {} as const;\n`;
  assert.equal(interfacesLine(file), '/** Returned. */ export interface listTicketsOutput { /** Total. */ total: Money; }');
});
