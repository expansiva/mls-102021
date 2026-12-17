/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { STAGE_MODULE } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { seedWork, writeMdmSeed } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { planMdmSeed, useMdmSources } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.js';

const PROJECT = 102096;

// The Studio reads the MDM table and ontology from the stor; the test reads the same two files from the disk.
useMdmSources(async () => ({
  table: readFileSync(fileURLToPath(new URL('../../../../../../mls-102034/l1/mdm/persistence.ts', import.meta.url)), 'utf8'),
  ontology: readFileSync(fileURLToPath(new URL('../../../../../../mls-102034/l1/mdm/defs/ontology.ts', import.meta.url)), 'utf8'),
}));

function stored(entityId: string, subtype: string): Record<string, string> {
  const column = subtype === 'Person' ? 'personId' : 'assetId';
  const table = {
    data: {
      entityId: 'Ticket',
      tableName: 'ticket',
      columns: [
        { name: 'id', type: 'uuid', required: true },
        { name: column, type: 'uuid', required: true },
      ],
      foreignKeys: [{ column, to: entityId }],
    },
  };
  const adapter = { data: { family: 'mdm', entityId, roleTag: subtype === 'Person' ? 'person' : 'asset', subtype } };
  const ontology = {
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            label: { type: 'string', required: true },
            kind: { type: 'enum', required: true, values: ['box', 'bag'] },
            aside: { type: 'string' },
            ownerId: { type: 'uuid', required: true },
          },
        },
      },
    },
  };
  return {
    [`${STAGE_MODULE}/layer_1_external/persistence/TicketTable.defs.ts`]: `export const definition = ${JSON.stringify(table)} as const;\n`,
    [`${STAGE_MODULE}/layer_1_external/persistence/${entityId}Adapter.defs.ts`]: `export const definition = ${JSON.stringify(adapter)} as const;\n`,
    [`l4/${STAGE_MODULE}/ontology/${entityId}.defs.ts`]: `export const definition = ${JSON.stringify(ontology)} as const;\n`,
  };
}

void test('d1_495 s5c: an Asset pointed at by a required column gets three stable rows in both MDM tables', async () => {
  const io = memoryIo(stored('Asset', 'Asset'));
  const first = await planMdmSeed(io, STAGE_MODULE);
  const second = await planMdmSeed(io, STAGE_MODULE);
  const ids = (target: typeof first) => (target.rowsByTarget.get('Asset') ?? []).map(row => row.mdmId);
  assert.deepEqual(ids(first), ids(second));
  assert.equal(ids(first).length, 3);
  await writeMdmSeed(io, PROJECT, STAGE_MODULE);
  const source = io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`] ?? '';
  assert.match(source, /"seedFor":"mdmEntityIndex"/);
  assert.match(source, /"seedFor":"mdmDocumentCache"/);
  const again = source;
  await writeMdmSeed(io, PROJECT, STAGE_MODULE);
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`], again);
  const documents = first.datasets.find(item => item.tableName === 'mdmDocumentCache');
  assert.equal(documents?.rows.length, 3);
  for (const row of documents?.rows ?? []) {
    const details = row.details as Record<string, unknown>;
    assert.equal(details.label, 'sample');
    assert.equal(details.kind, 'box');
    assert.equal('aside' in details, false);
    assert.equal('ownerId' in details, false);
  }
  const index = first.rowsByTarget.get('Asset') ?? [];
  assert.equal(index[0]?.name, 'Asset 1');
  assert.equal(index[0]?.subtype, 'Asset');
  assert.deepEqual(index[0]?.tags, ['asset', STAGE_MODULE]);
});

void test('d1_495 s5c: a required column that points at Person stays named and gets no MDM rows', async () => {
  const io = memoryIo(stored('Person', 'Person'));
  const plan = await planMdmSeed(io, STAGE_MODULE);
  assert.deepEqual(plan.datasets, []);
  await writeMdmSeed(io, PROJECT, STAGE_MODULE);
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`], undefined);
  const work = await seedWork(io, STAGE_MODULE);
  const ticket = work.find(row => row.tableId === 'TicketTable');
  assert.equal(ticket?.pending, false);
  assert.match(ticket?.reason ?? '', /^notGenerated: TicketTable: the required column personId points at Person,/u);
});
