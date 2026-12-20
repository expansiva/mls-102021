/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/refresh.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { parseM12MessageInvocation, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { emitPort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { emitTable, placeTableText } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import { MODULE, PROJECT, libraryFiles, memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { runEndpoints } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';

const LOANS = `${MODULE}/layer_2_application/endpoints/loans.defs.ts`;
const HOLDS = `${MODULE}/layer_2_application/endpoints/holds.defs.ts`;
const LOANS_TS = `${MODULE}/layer_2_application/endpoints/loans.ts`;
const HOLDS_TS = `${MODULE}/layer_2_application/endpoints/holds.ts`;
const ASSEMBLY = `${MODULE}/layer_1_external/assembly.ts`;
const PORT_TS = `${MODULE}/layer_2_application/ports/ShelfPort.ts`;
const TABLE_TS = `${MODULE}/layer_1_external/persistence/ShelfTable.ts`;

void test('d1_477 s4a: refresh rewrites the one endpoint whose def moved; dry lists; a run without it keeps the file', async () => {
  const files = libraryFiles();
  files[HOLDS] = (files[LOANS] as string)
    .replaceAll('library.loans.', 'library.holds.')
    .replace('"page": "loans"', '"page": "holds"')
    .replace('contracts/loans.defs.ts', 'contracts/holds.defs.ts');
  let writes = 0;
  const io = memoryIo(files);
  const write = io.write.bind(io);
  io.write = async (ref, text) => { writes += 1; await write(ref, text); };

  const port = emitPort(shelfPort(), PROJECT);
  const table = emitTable(shelfTable(), PROJECT).source;
  const bag = new Map<string, string>();
  assert.match(placeTableText(bag, PORT_TS, port), /: written$/u);
  assert.match(placeTableText(bag, TABLE_TS, table), /: written$/u);

  const first = await runEndpoints(io, PROJECT, MODULE);
  assert.equal(first.failed, false, first.lines.join('\n'));
  assert.equal(writes, 3);
  const loans = io.files[LOANS_TS];
  const assembly = io.files[ASSEMBLY];
  const portBytes = bag.get(PORT_TS);
  const tableBytes = bag.get(TABLE_TS);

  files[HOLDS] = (files[HOLDS] as string).replace('library.holds.lend', 'library.holds.lendNow');
  writes = 0;
  const dry = await runEndpoints(io, PROJECT, MODULE, false, { refresh: true, dry: true });
  assert.match(dry.lines.join('\n'), new RegExp(`${HOLDS_TS.replaceAll('/', '\\/')}: would redo: the def moved`, 'u'));
  assert.match(dry.lines.join('\n'), new RegExp(`${LOANS_TS.replaceAll('/', '\\/')}: kept`, 'u'));
  assert.match(dry.lines.join('\n'), new RegExp(`${ASSEMBLY.replaceAll('/', '\\/')}: kept`, 'u'));
  assert.equal(writes, 0);
  assert.equal(io.files[HOLDS_TS]?.includes('library.holds.lendNow'), false);
  assert.match(placeTableText(bag, PORT_TS, port, { refresh: true, dry: true }), /: kept$/u);
  assert.match(placeTableText(bag, TABLE_TS, table, { refresh: true, dry: true }), /: kept$/u);
  assert.equal(bag.get(PORT_TS), portBytes);
  assert.equal(bag.get(TABLE_TS), tableBytes);

  const refreshed = await runEndpoints(io, PROJECT, MODULE, false, { refresh: true });
  assert.equal(writes, 1);
  assert.match(io.files[HOLDS_TS] ?? '', /library\.holds\.lendNow/u);
  assert.equal(io.files[LOANS_TS], loans);
  assert.equal(io.files[ASSEMBLY], assembly);
  assert.match(refreshed.lines.join('\n'), new RegExp(`${LOANS_TS.replaceAll('/', '\\/')}: kept`, 'u'));
  assert.match(placeTableText(bag, PORT_TS, port, { refresh: true }), /: kept$/u);
  assert.match(placeTableText(bag, TABLE_TS, table, { refresh: true }), /: kept$/u);

  files[HOLDS] = (files[HOLDS] as string).replace('library.holds.lendNow', 'library.holds.lendLater');
  writes = 0;
  const kept = await runEndpoints(io, PROJECT, MODULE);
  assert.equal(writes, 0);
  assert.match(kept.lines.join('\n'), new RegExp(`${HOLDS_TS.replaceAll('/', '\\/')}: STALE, kept`, 'u'));
  assert.match(io.files[HOLDS_TS] ?? '', /library\.holds\.lendNow/u);
  assert.equal(io.files[LOANS_TS], loans);
  assert.equal(io.files[ASSEMBLY], assembly);
});

void test('d1_477 s4a: refresh is a scope flag and is refused with a target or with force', () => {
  const run = parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"library","refresh":true}', PROJECT);
  assert.equal(run.kind, 'run');
  if (run.kind === 'run') assert.equal(run.refresh, true);
  const dry = parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"library","refresh":true,"dry":true}', PROJECT);
  assert.equal(dry.kind, 'pending');
  if (dry.kind === 'pending') {
    assert.equal(dry.refresh, true);
    assert.equal(dry.dry, true);
  }
  for (const message of [
    '{"scope":"library","refresh":true,"target":"library/ShelfPort.defs.ts"}',
    '{"target":"library/ShelfPort.defs.ts","refresh":true}',
    '{"scope":"library","refresh":true,"force":true}',
  ]) {
    const refused = parseM12MessageInvocation(`@@agentMaterializeL1 ${message}`, PROJECT);
    assert.equal(refused.kind, 'refusal');
    if (refused.kind === 'refusal') assert.match(refused.diagnostic, /"refresh"/u);
  }
  const step = parseM12StepInvocation(JSON.stringify({ project: PROJECT, module: 'library', scope: 'library', target: '', force: false, refresh: true, dry: true }), PROJECT);
  assert.equal(step.kind, 'run');
  if (step.kind === 'run') {
    assert.equal(step.refresh, true);
    assert.equal(step.dry, true);
  }
  const stepRefused = parseM12StepInvocation(JSON.stringify({ project: PROJECT, module: 'library', scope: '', target: 'x', force: false, refresh: true }), PROJECT);
  assert.equal(stepRefused.kind, 'refusal');
});

function shelfPort(): L1PortDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Port',
    artifactId: 'ShelfPort',
    moduleName: MODULE,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Shelf',
      family: 'tdm',
      entityType: 'tdm',
      source: `l4/${MODULE}/ontology/Shelf.defs.ts`,
      record: { fields: [{ name: 'id', type: 'string', required: true }] },
      functions: [{
        capability: 'read',
        function: 'read_shelf',
        description: 'Reads one shelf',
        platform: { catalog: 'tdm', promise: 'one', how: 'two', calls: [] },
        params: ['id'],
        returns: 'Row',
      }],
      notImplemented: [],
    },
  } as unknown as L1PortDef;
}

function shelfTable(): L1TableDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Table',
    artifactId: 'ShelfTable',
    moduleName: MODULE,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Shelf',
      source: `l4/${MODULE}/ontology/Shelf.defs.ts`,
      tableName: 'shelf',
      columns: [{ name: 'id', type: 'string', required: true }],
      primaryKey: ['id'],
      foreignKeys: [],
      indexes: [],
      uniqueKeys: [],
    },
  };
}
