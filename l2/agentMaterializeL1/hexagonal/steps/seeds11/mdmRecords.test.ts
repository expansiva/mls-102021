/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { STAGE_MODULE } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { datasetsOf, seedWork, writeMdmSeed } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { detailsFromL4, mdmSeedGapReport, missingRequiredLinks, planMdmSeed, storedDetailsFromL4, useMdmSources } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.js';
import { actorMdmSeedRows, buildMdmSeedRows, mdmStatusDefault, stableActorMdmId } from '/_102021_/l2/agentMaterializeL1/hexagonal/shared/seedRowsContext.js';
import type { StoredFieldMapEntry } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmStoredPath.js';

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

test('d1_500 s5: a collection with fields is one seeded item, and a collection without fields is empty', () => {
  const source = `export const definition = ${JSON.stringify({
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
                settings: { fields: { mode: { type: 'string' } } },
                note: { type: 'string' },
              },
            },
          },
        },
      },
    },
  })} as const;\n`;
  const details = detailsFromL4(source);
  const ledger = details.ledger as Record<string, unknown>;
  assert.deepEqual(ledger.rates, [{ amount: 'sample', currency: 'sample' }]);
  assert.equal('settings' in ledger, false);
  assert.equal('note' in ledger, false);
  assert.deepEqual((details.base as Record<string, unknown>).contacts, []);
});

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
  const status = mdmStatusDefault(readFileSync(fileURLToPath(new URL('../../../../../../mls-102034/l1/mdm/defs/ontology.ts', import.meta.url)), 'utf8'));
  assert.equal(status, 'Active');
  for (const row of index) assert.equal(row.status, status);
});

test('d1_512 g7: a NOT NULL column with no value stays out of both datasets and is named in the report', () => {
  const columns = [
    { name: 'mdmId', nullable: false, postgresType: 'TEXT' },
    { name: 'name', nullable: false, postgresType: 'TEXT' },
    { name: 'label', nullable: false, postgresType: 'TEXT' },
    { name: 'note', nullable: true, postgresType: 'TEXT' },
    { name: 'code', nullable: false, postgresType: 'TEXT', defaultSql: "''" },
  ];
  const dropped = 'dropped-id';
  const kept = 'kept-id';
  const built = buildMdmSeedRows(columns, columns, [
    { mdmId: dropped, subtype: 'Asset', name: 'Dropped', tags: ['a'] },
    { mdmId: kept, subtype: 'Asset', name: 'Kept', tags: ['a'], extra: { label: 'yes' } },
  ], new Map());
  const ids = (seedFor: string) => built.datasets.find(item => item.seedFor === seedFor)?.rows.map(row => row.mdmId) ?? [];
  assert.deepEqual(ids('mdmEntityIndex'), [kept]);
  assert.deepEqual(ids('mdmDocumentCache'), [kept]);
  const row = built.datasets[0].rows[0];
  assert.equal(row.label, 'yes');
  assert.equal(row.note, null);
  assert.equal('code' in row, false);
  assert.equal(built.gaps.length, 2);
  for (const gap of built.gaps) {
    assert.equal(gap.column, 'label');
    assert.equal(gap.mdmId, dropped);
  }
  const report = mdmSeedGapReport(built.gaps.map(gap => ({ ...gap, origin: 'platform' as const })));
  assert.match(report, /mdmEntityIndex label dropped-id/u);
  assert.match(report, /mdmDocumentCache label dropped-id/u);
});

void test('d1_510 s2x: writeMdmSeed marks tables outside the module as test and restores an owned table to initial', async () => {
  const io = memoryIo(stored('Asset', 'Asset'));
  const ref = `${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`;
  io.files[ref] = 'export const seedRows0 = {"seedFor":"ticket","purpose":"test","rows":[{"id":"kept"}]} satisfies TableSeedRows;\n';
  await writeMdmSeed(io, PROJECT, STAGE_MODULE);
  const source = io.files[ref] ?? '';
  assert.match(source, /"seedFor":"ticket","purpose":"initial"/);
  assert.match(source, /"seedFor":"mdmEntityIndex","purpose":"test"/);
  assert.match(source, /"seedFor":"mdmDocumentCache","purpose":"test"/);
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

void test('d1_510 s5: an actor personEntity fills the record link, and each actor is a test Person in both MDM tables', async () => {
  const storedFiles = stored('Asset', 'Asset');
  const ontology = JSON.parse(storedFiles[`l4/${STAGE_MODULE}/ontology/Asset.defs.ts`].replace(/^export const definition = /, '').replace(/ as const;\n$/, ''));
  ontology.record.fields.details.fields.branch = {
    type: 'object',
    fields: {
      driverId: { type: 'record', to: ['Driver'] },
      note: { type: 'string' },
      otherId: { type: 'record', to: ['Stranger'] },
    },
  };
  storedFiles[`l4/${STAGE_MODULE}/ontology/Asset.defs.ts`] = `export const definition = ${JSON.stringify(ontology)} as const;\n`;
  storedFiles[`l4/${STAGE_MODULE}/access.defs.ts`] = `export const access = ${JSON.stringify({
    actors: [
      { actorId: 'driver', title: 'Driver', personEntity: 'Driver' },
      { actorId: 'clerk', title: 'Clerk' },
    ],
  })} as const;\n`;
  storedFiles[`l4/${STAGE_MODULE}/ontology/Driver.defs.ts`] = 'export const driver = { "roleTag": "desk.Driver" } as const;\n';
  const driverId = await stableActorMdmId(STAGE_MODULE, 'driver');
  const io = memoryIo(storedFiles);
  const plan = await planMdmSeed(io, STAGE_MODULE);
  const details = (plan.datasets.find(item => item.tableName === 'mdmDocumentCache')?.rows[0]?.details ?? {}) as Record<string, unknown>;
  const branch = details.branch as Record<string, unknown>;
  assert.equal(branch.driverId, driverId);
  assert.equal('note' in branch, false);
  assert.equal('otherId' in branch, false);
  await writeMdmSeed(io, PROJECT, STAGE_MODULE);
  const source = io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`] ?? '';
  const datasets = datasetsOf(source);
  assert.equal(datasets.length, 2);
  for (const dataset of datasets) assert.match(source, new RegExp(`"seedFor":"${dataset.tableName}","purpose":"test"`));
  const index = datasets.find(dataset => dataset.tableName === 'mdmEntityIndex');
  const documents = datasets.find(dataset => dataset.tableName === 'mdmDocumentCache');
  const persons = (index?.rows ?? []).filter(row => row.subtype === 'Person');
  assert.deepEqual(persons.map(row => row.name), ['Driver', 'Clerk']);
  const personIds = new Set(persons.map(row => row.mdmId));
  const documentPersons = (documents?.rows ?? []).filter(row => personIds.has(row.mdmId));
  assert.equal(documentPersons.length, 2);
  const again = source;
  await writeMdmSeed(io, PROJECT, STAGE_MODULE);
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/persistence/seeds.ts`], again);
});

const REAL = fileURLToPath(new URL('../../../../../../mls-102047', import.meta.url));
/** Frozen copy of one module: the real one is rebuilt at any time. */
const COPY = fileURLToPath(new URL('../../../fixtures/comprasCopy', import.meta.url));

function realText(rel: string): string {
  return readFileSync(`${/^l[14]\/compras\//u.test(rel) ? COPY : REAL}/${rel}`, 'utf8');
}

function fieldMapOf(rel: string): StoredFieldMapEntry[] {
  const text = realText(rel);
  const start = text.indexOf('"fieldMap"');
  const array = text.indexOf('[', start);
  let depth = 0;
  let end = array;
  for (; end < text.length; end += 1) {
    if (text[end] === '[') depth += 1;
    else if (text[end] === ']') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  return JSON.parse(text.slice(array, end + 1)) as StoredFieldMapEntry[];
}

test('d1_513 e4a: a platform leaf is stored flat and a module leaf stays nested', () => {
  const fleet = fieldMapOf('l1/manutencaoFrota/layer_1_external/persistence/VeiculoAdapter.defs.ts');
  const details = storedDetailsFromL4(realText('l4/manutencaoFrota/ontology/Veiculo.defs.ts'), new Map(), fleet);
  assert.equal(details.name, 'sample');
  assert.equal(details.countryCode, 'sample');
  assert.equal(details.plate, 'sample');
  assert.equal(details.model, 'sample');
  assert.equal(details.year, 1);
  assert.equal('identification' in details, false);
  assert.equal('assetVehicle' in details, false);
  assert.equal('manutencaoFrota' in details, false);
  const linked = storedDetailsFromL4(realText('l4/manutencaoFrota/ontology/Veiculo.defs.ts'), new Map([['Motorista', 'person-1']]), fleet);
  assert.equal((linked.manutencaoFrota as Record<string, unknown>).motoristaId, 'person-1');
});

test('d1_513 e4a: a company base leaf is stored flat and the module block stays nested', () => {
  const map = fieldMapOf('l1/compras/layer_1_external/persistence/FornecedorAdapter.defs.ts');
  const details = storedDetailsFromL4(realText('l4/compras/ontology/Fornecedor.defs.ts'), new Map(), map);
  assert.equal(details.name, 'sample');
  assert.equal(details.countryCode, 'sample');
  assert.equal(details.legalName, 'sample');
  assert.deepEqual(details.contacts, []);
  assert.equal('company' in details, false);
  assert.equal('base' in details, false);
  const identification = details.identification as Record<string, unknown> | undefined;
  assert.equal(identification?.name, undefined);
  const block = details.compras as Record<string, unknown>;
  assert.ok(Array.isArray(block.precos));
  assert.equal(details.status, 'Active');
});

test('d1_513 e4a: an unmapped status sits at the top and another unmapped leaf stays under its group', () => {
  const source = `export const definition = ${JSON.stringify({
    record: { fields: { details: { type: 'object', fields: {
      identification: { type: 'object', owner: 'platform', fields: {
        name: { type: 'string', required: true },
        status: { type: 'enum', required: true, values: ['Active'] },
      } },
      desk: { type: 'object', fields: { note: { type: 'string', required: true } } },
    } } } },
  })} as const;\n`;
  const map: StoredFieldMapEntry[] = [{ from: 'identification.name', to: 'name' }];
  const details = storedDetailsFromL4(source, new Map(), map);
  assert.equal(details.name, 'sample');
  assert.equal(details.status, 'Active');
  assert.equal((details.desk as Record<string, unknown>).note, 'sample');
  assert.equal('identification' in details, false);
});

test('d1_513 e4a: no field map keeps the nested L4 tree', () => {
  const source = realText('l4/manutencaoFrota/ontology/Veiculo.defs.ts');
  assert.deepEqual(storedDetailsFromL4(source, new Map(), null), detailsFromL4(source));
  assert.deepEqual(storedDetailsFromL4(source, new Map(), []), detailsFromL4(source));
});

test('d1_513 e4a2: a required scalar link stays empty and is named', () => {
  const source = `export const definition = ${JSON.stringify({
    record: { fields: { details: { type: 'object', fields: {
      identification: { type: 'object', fields: { name: { type: 'string', required: true } } },
      owner: { type: 'object', fields: { ownerId: { type: 'uuid', required: true } } },
    } } } },
  })} as const;\n`;
  const map = [
    { from: 'identification.name', to: 'name', required: true, type: 'string' },
    { from: 'owner.ownerId', to: 'ownerId', required: true, type: 'string' },
    { from: 'owner.links', to: 'links', required: true, type: 'list' },
  ];
  const details = storedDetailsFromL4(source, new Map(), map);
  assert.equal(details.name, 'sample');
  assert.equal('ownerId' in details, false);
  assert.deepEqual(details.links, []);
  assert.deepEqual(missingRequiredLinks(details, map), ['ownerId']);
});

test('d1_513 e4a2: a required object the L4 left empty is stored, and a filled required leaf stays', () => {
  const map = fieldMapOf('l1/compras/layer_1_external/persistence/FornecedorAdapter.defs.ts');
  const details = storedDetailsFromL4(realText('l4/compras/ontology/Fornecedor.defs.ts'), new Map(), map);
  assert.deepEqual(details.relationshipRefs, {});
  assert.deepEqual(details.contacts, []);
  assert.equal(details.legalName, 'sample');
  const kept = storedDetailsFromL4(realText('l4/compras/ontology/Fornecedor.defs.ts'), new Map(), map.map(entry => (
    entry.to === 'legalName' ? { ...entry, type: 'number' } : entry
  )));
  assert.equal(kept.legalName, 'sample');
  const optional = storedDetailsFromL4(realText('l4/compras/ontology/Fornecedor.defs.ts'), new Map(), [
    ...map,
    { from: 'desk.note', to: 'desk.note', required: false, type: 'string' },
  ]);
  assert.equal('desk' in optional, false);
});

test('d1_513 e4a: an actor Person document stays flat', async () => {
  const fixture = fileURLToPath(new URL('../../../emitters/fixture/tarefas/', import.meta.url));
  const rows = await actorMdmSeedRows({
    moduleName: 'tarefas',
    accessSource: readFileSync(`${fixture}access.defs.ts`, 'utf8'),
    roleSource: async () => readFileSync(`${fixture}ontology/MembroEquipe.defs.ts`, 'utf8'),
    tableSource: readFileSync(fileURLToPath(new URL('../../../../../../mls-102034/l1/mdm/persistence.ts', import.meta.url)), 'utf8'),
    ontologySource: readFileSync(fileURLToPath(new URL('../../../../../../mls-102034/l1/mdm/defs/ontology.ts', import.meta.url)), 'utf8'),
  });
  const documents = rows.find(item => item.seedFor === 'mdmDocumentCache');
  assert.ok(documents && documents.rows.length > 0);
  for (const row of documents.rows) {
    const details = row.details as Record<string, unknown>;
    assert.equal(details.mdmId, row.mdmId);
    assert.equal(typeof details.name, 'string');
    assert.equal('identification' in details, false);
    assert.equal('base' in details, false);
  }
});
