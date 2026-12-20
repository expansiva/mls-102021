/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterFolder.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { L1AdapterDef, L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { joinAdapter } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { emitAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.js';
import { emitMdmAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmAdapterTestEmitter.js';
import { adapterRelFolder } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import { adapterDefRefs } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { moduleFacts } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';

const MODULE = 'depot';

function adapter(): L1AdapterDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'BinAdapter',
    moduleName: MODULE,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Bin',
      family: 'tdm',
      source: 'l4/depot/ontology/Bin.defs.ts',
      binding: { kind: 'table', artifactId: 'BinTable' },
      functions: [{
        capability: 'read.byId',
        function: 'read_byId',
        params: [{ name: 'id', type: 'string' }],
        returns: 'BinRecord',
        catalog: 'read the bin',
      }],
    },
  };
}

const table = {
  artifactId: 'BinTable',
  data: { columns: [{ name: 'id', type: 'uuid', required: true }] },
} as L1TableDef;

const body = 'async read_byId(id: string): Promise<BinRecord | null> { void id; return null; }';

function places(folder: string): { header: string; compileRel: string; testRef: string; testImport: string; assembly: string } {
  const joined = joinAdapter(adapter(), new Map([['read_byId', body]]), 102099, new Map(), new Map(), `${MODULE}/${folder}`);
  if (!('source' in joined)) throw new Error('missing body');
  const emitted = emitAdapterTest({
    adapter: adapter(),
    table,
    fields: [{ name: 'id', type: 'string', required: true }],
    project: 102099,
    folder: `${MODULE}/${folder}`,
  });
  const assembly = emitAssembly({
    moduleName: MODULE,
    project: 102099,
    entities: [{ entityId: 'Bin', family: 'tdm', folder }],
    grants: [],
  });
  return {
    header: joined.source.split('\n')[0] ?? '',
    compileRel: `${adapterRelFolder(MODULE, `${MODULE}/${folder}`)}/BinAdapter.ts`,
    testRef: emitted.split('\n')[0] ?? '',
    testImport: emitted.split('\n').find(line => line.includes('BinAdapter.js')) ?? '',
    assembly,
  };
}

for (const folder of ['layer_1_external/persistence', 'layer_1_external/adapters']) {
  test(`d1_497 s2: a def in ${folder} points the header, the compile path, the test and the assembly there`, () => {
    const got = places(folder);
    assert.match(got.header, new RegExp(`l1/${MODULE}/${folder}/BinAdapter.ts`));
    assert.equal(got.compileRel, `${folder}/BinAdapter.ts`);
    assert.match(got.testRef, new RegExp(`${folder}/BinAdapter.test.ts`));
    assert.match(got.testImport, new RegExp(`${folder}/BinAdapter.js`));
    assert.match(got.assembly, new RegExp(`${folder}/BinAdapter.js`));
    const mdm = emitMdmAdapterTest({
      adapter: { ...adapter(), data: { ...adapter().data, family: 'mdm', binding: { kind: 'mdm' }, roleTag: 'depot.Bin', subtype: 'AssetGeneric' } },
      fields: [{ name: 'id', type: 'string', required: true }],
      project: 102099,
      folder,
    }).source;
    assert.match(mdm, new RegExp(`${folder}/BinAdapter.test.ts`));
  });
}

test('d1_497 s2: a test emitted next to a def in persistence reads the tables in the same folder', () => {
  const source = emitAdapterTest({
    adapter: adapter(),
    table,
    fields: [{ name: 'id', type: 'string', required: true }],
    project: 102099,
    folder: `${MODULE}/layer_1_external/persistence`,
  });
  assert.match(source, /import\.meta\.url\)\), '\.'\)/u);
  assert.equal(source.includes("'..', 'persistence'"), false);
});

test('d1_497 s2: the use case tree and the seed list follow the def, in either folder', async () => {
  const files: Record<string, string> = {
    [`${MODULE}/layer_1_external/persistence/BinAdapter.defs.ts`]: 'export const definition = {} as const;\n',
    [`${MODULE}/layer_1_external/persistence/BinAdapter.ts`]: 'export class BinAdapter {}\n',
    [`${MODULE}/layer_1_external/adapters/ShelfAdapter.defs.ts`]: 'export const definition = {} as const;\n',
    [`${MODULE}/layer_1_external/adapters/ShelfAdapter.ts`]: 'export class ShelfAdapter {}\n',
  };
  const io = memoryIo(files);
  assert.deepEqual(await adapterDefRefs(io, MODULE), [
    `${MODULE}/layer_1_external/adapters/ShelfAdapter.defs.ts`,
    `${MODULE}/layer_1_external/persistence/BinAdapter.defs.ts`,
  ]);
  const facts = await moduleFacts(io, 102099, MODULE);
  const rels = facts.siblings.map(item => item.rel).sort();
  assert.deepEqual(rels, [
    'layer_1_external/adapters/ShelfAdapter.ts',
    'layer_1_external/persistence/BinAdapter.ts',
  ]);
});
