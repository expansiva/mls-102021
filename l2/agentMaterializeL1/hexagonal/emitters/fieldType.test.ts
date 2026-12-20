/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/fieldType.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import type { AdapterFunction, L1AdapterDef, L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { parseDefObject, type DomainEntityData } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { emitAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.js';
import { emitDomainEntity } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { fieldsFromDomainText } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';

const ONTOLOGY = `export const ticket = ${JSON.stringify({
  entityId: 'Ticket',
  kind: 'entity',
  record: {
    fields: {
      id: { type: 'uuid', required: true },
      version: { type: 'integer', required: true },
      qty: { type: 'number', required: true },
      status: { type: 'enum', required: true, values: ['open', 'closed'] },
    },
  },
})} as const;\n`;

const ENTITY = `export const definition = ${JSON.stringify({
  dependencies: ['_9002_/l4/desk/ontology/Ticket.defs.ts'],
  data: {
    fields: [
      { path: 'id' },
      { path: 'version' },
      { path: 'qty' },
      { path: 'status' },
    ],
  },
})} as const;\n`;

test('d1_497 s3: a tdm test for a number and an enum compiles against the domain type', () => {
  const fields = fieldsFromDomainText(ENTITY, ONTOLOGY);
  assert.equal(fields.find(field => field.name === 'qty')?.type, 'number');
  assert.equal(fields.find(field => field.name === 'status')?.type, '"open" | "closed"');
  assert.deepEqual(fields.find(field => field.name === 'status')?.enum, ['open', 'closed']);
  const source = emitAdapterTest({
    adapter: {
      artifactId: 'TicketAdapter',
      moduleName: 'desk',
      data: {
        entityId: 'Ticket',
        family: 'tdm',
        binding: { kind: 'table', artifactId: 'TicketTable' },
        functions: [
          { function: 'read_byId', capability: 'read.byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null' } as AdapterFunction,
          { function: 'list_byStatus', capability: 'listByForeignKey', params: [{ name: 'field', type: '"status"' }, { name: 'value', type: 'string' }], returns: 'Row[]' } as AdapterFunction,
        ],
      },
    } as L1AdapterDef,
    table: { artifactId: 'TicketTable', data: { columns: [{ name: 'id' }, { name: 'qty' }, { name: 'status' }] } } as L1TableDef,
    fields,
    project: 9002,
    domainType: true,
  });
  assert.equal(source.includes('as string'), false);
  assert.match(source, /"qty":50\.5/u);
  assert.match(source, /"status":"open"/u);
  const domain = emitDomainEntity({
    project: 9002,
    moduleName: 'desk',
    artifactId: 'Ticket',
    data: { storage: 'table', fields: [] } as DomainEntityData,
    ontology: parseDefObject(ONTOLOGY, 'Ticket.defs.ts'),
  });
  const rows = [...source.matchAll(/const (input|seeded) = (.+) as Ticket(\[\])?;/gu)].map(match => `const ${match[1]} = ${match[2]} as Ticket${match[3] ?? ''};`);
  assert.equal(rows.length, 2);
  const check = [
    "import type { Ticket } from './Ticket.js';",
    ...rows,
    'const qty: number = input.qty;',
    'const status: "open" | "closed" = input.status;',
    'const listed: "open" | "closed" = seeded[0]!.status;',
    '',
  ].join('\n');
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-field-type-'));
  try {
    writeFileSync(path.join(dir, 'Ticket.ts'), domain);
    writeFileSync(path.join(dir, 'check.ts'), check);
    assert.equal(typecheckStrict(dir), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
