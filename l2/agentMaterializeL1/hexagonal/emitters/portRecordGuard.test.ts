/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/portRecordGuard.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdapterFunction, L1AdapterDef, L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { emitAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.js';
import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { emitDerivedFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.js';
import { emitMdmAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmAdapterTestEmitter.js';
import { fieldsFromDomainText } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import type { L1DerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';

const PORT_RECORD = /import\s+(?:type\s+)?\{[^}]*\b[A-Z][A-Za-z0-9]*Record\b[^}]*\}\s+from\s+'[^']*Port\.js'/u;

const adapter = {
  artifactId: 'TicketAdapter',
  moduleName: 'desk',
  data: {
    entityId: 'Ticket',
    family: 'tdm',
    binding: { kind: 'table', artifactId: 'TicketTable' },
    functions: [{ function: 'read_byId', capability: 'read.byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null' } as AdapterFunction],
  },
} as L1AdapterDef;

const table = {
  artifactId: 'TicketTable',
  data: { columns: [{ name: 'id' }, { name: 'title' }] },
} as L1TableDef;

test('d1_495 s8: a stage port does not emit <Entity>Record from the port', () => {
  const assembly = emitAssembly({
    moduleName: 'desk',
    project: 9002,
    entities: [{ entityId: 'Ticket', family: 'tdm', domainType: true }],
    grants: [],
    events: [{ eventId: 'ticketOpened', entityId: 'Ticket' }],
  });
  const derived = emitDerivedFile({
    entityId: 'Ticket',
    fields: [{ field: 'details.total', answer: 'computed', ports: ['NotePort.listByTicket'] }],
  } as L1DerivedDef, { body: 'void ports;', helpers: '' }, 9002, 'desk', true);
  const testSource = emitAdapterTest({
    adapter,
    table,
    fields: [{ name: 'title', type: 'string', required: true }],
    project: 9002,
    domainType: true,
  });
  const mdm = emitMdmAdapterTest({
    adapter: { ...adapter, data: { ...adapter.data, family: 'mdm', functions: adapter.data.functions } },
    fields: [{ name: 'details.note', type: 'string', required: true }],
    project: 9002,
  }).source;
  for (const source of [assembly, derived, testSource, mdm]) assert.equal(PORT_RECORD.test(source), false);
  assert.match(assembly, /import type \{ Ticket \} from '\/_9002_\/l1\/desk\/layer_3_domain\/entities\/Ticket\.js'/u);
  assert.match(assembly, /getTable<Ticket>/u);
  assert.match(assembly, /ticketOpened\(payload: Ticket\)/u);
  assert.match(derived, /readonly Ticket\[\]/u);
  assert.match(testSource, /layer_3_domain\/entities\/Ticket\.js/u);
  assert.equal(testSource.includes('TicketRecord'), false);
});

test('d1_495 s8: entity def paths become the record fields', () => {
  const text = `export const definition = { "data": { "fields": [ { "path": "id", "writtenBy": "system" }, { "path": "details.note", "derived": true } ] } } as const;\n`;
  assert.deepEqual(fieldsFromDomainText(text), [
    { name: 'id', type: 'string', required: true },
    { name: 'details.note', type: 'string', required: false, derived: true },
  ]);
});
