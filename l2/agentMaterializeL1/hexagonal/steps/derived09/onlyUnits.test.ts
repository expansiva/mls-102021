/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/onlyUnits.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { derivedFileRef, derivedWork, resetDerivedRound } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.js';
import { resetUsecaseRound, usecaseFileRef, usecaseWork } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';

const MODULE = 'library';

function memoryIo(seed: Record<string, string>): EndpointsIo {
  const files = new Map(Object.entries(seed));
  return {
    read: async (ref) => files.get(ref) ?? null,
    list: async (folder) => [...files.keys()].filter(ref => ref.startsWith(`${folder}/`)),
    write: async (ref, text) => { files.set(ref, text); },
  };
}

const derived = (entity: string) => renderDerivedDef(buildDerivedDef(entity, [
  { field: 'details.total', answer: 'computed', rules: ['sumLines'], from: ['Line.amount'], how: 'Sum the lines.', list: 'One read.', ports: ['LinePort.list'] },
]));
const usecase = (id: string): string => `export const definition = ${JSON.stringify({ artifactType: 'l1Usecase', usecaseId: id })} as const;\n`;

function note(text: string, status: string, attempts: number): string {
  const def = parseDefsText(text);
  return `${JSON.stringify({ defHash: packageHash(JSON.stringify(def)), calls: attempts, attempts, status, problems: [], body: '', helpers: '', unexplained: ['rank'], cost: 0, model: '' }, null, 2)}\n`;
}

void test('d1_477 s7e: onlyUnits reopens the named failed derived and the named stopped use case, and leaves the others', async () => {
  const crate = derived('Crate');
  const bin = derived('Bin');
  const close = usecase('CloseShelf');
  const open = usecase('OpenBin');
  const count = usecase('CountBins');
  const files: Record<string, string> = {
    [`${MODULE}/layer_2_application/derived/CrateDerived.defs.ts`]: crate,
    [`${MODULE}/layer_2_application/derived/BinDerived.defs.ts`]: bin,
    [`${MODULE}/layer_2_application/derived/BinDerived.ts`]: 'export {}\n',
    [`${MODULE}/pipeline/agentMaterializeL1/derived/Crate.json`]: note(crate, 'failed', 2),
    [`${MODULE}/layer_2_application/usecases/CloseShelf.defs.ts`]: close,
    [`${MODULE}/layer_2_application/usecases/OpenBin.defs.ts`]: open,
    [`${MODULE}/layer_2_application/usecases/CountBins.defs.ts`]: count,
    [`${MODULE}/layer_2_application/usecases/CountBins.ts`]: 'export {}\n',
    [`${MODULE}/pipeline/agentMaterializeL1/usecases/CloseShelf.json`]: note(close, 'stopped', 2),
    [`${MODULE}/pipeline/agentMaterializeL1/usecases/OpenBin.json`]: note(open, 'failed', 2),
  };
  const io = memoryIo(files);
  const pick = { onlyUnits: ['Crate', 'CloseShelf'], reopenNamed: true, dry: false };
  const derivedRows = await derivedWork(io, MODULE, false, undefined, pick);
  const usecaseRows = await usecaseWork(io, MODULE, false, undefined, pick);
  assert.deepEqual(derivedRows.find(item => item.name === 'Crate'), { name: 'Crate', pending: true, reason: 'pending' });
  assert.equal(derivedRows.find(item => item.name === 'Bin')?.pending, false);
  assert.match(derivedRows.find(item => item.name === 'Bin')?.reason ?? '', /kept: file exists/u);
  assert.deepEqual(usecaseRows.find(item => item.name === 'CloseShelf'), { name: 'CloseShelf', pending: true, reason: 'pending' });
  assert.match(usecaseRows.find(item => item.name === 'OpenBin')?.reason ?? '', /not asked again/u);
  assert.match(usecaseRows.find(item => item.name === 'CountBins')?.reason ?? '', /kept: file exists/u);
  assert.equal([...derivedRows, ...usecaseRows].filter(item => item.pending).length, 2);
  await resetDerivedRound(io, MODULE, 'Crate', true);
  await resetUsecaseRound(io, MODULE, 'CloseShelf', true);
  const crateNow = JSON.parse((await io.read(`${MODULE}/pipeline/agentMaterializeL1/derived/Crate.json`)) ?? '{}') as { attempts: number };
  const closeNow = JSON.parse((await io.read(`${MODULE}/pipeline/agentMaterializeL1/usecases/CloseShelf.json`)) ?? '{}') as { attempts: number };
  assert.equal(crateNow.attempts, 0);
  assert.equal(closeNow.attempts, 0);
  const dry = await derivedWork(io, MODULE, false, undefined, { onlyUnits: ['Crate'], reopenNamed: true, dry: true });
  assert.deepEqual(dry.find(item => item.name === 'Crate'), { name: 'Crate', pending: true, reason: 'would reopen: named in only' });
});

void test('d1_477 s7e: a named unit that failed again is not reopened on the next wave', async () => {
  const crate = derived('Crate');
  const files: Record<string, string> = {
    [`${MODULE}/layer_2_application/derived/CrateDerived.defs.ts`]: crate,
    [`${MODULE}/pipeline/agentMaterializeL1/derived/Crate.json`]: note(crate, 'failed', 2),
  };
  const io = memoryIo(files);
  assert.equal((await derivedWork(io, MODULE, false, undefined, { onlyUnits: ['Crate'], reopenNamed: true })).find(item => item.name === 'Crate')?.pending, true);
  await resetDerivedRound(io, MODULE, 'Crate', true);
  await io.write(`${MODULE}/pipeline/agentMaterializeL1/derived/Crate.json`, note(crate, 'failed', 1));
  const again = await derivedWork(io, MODULE, false, undefined, { onlyUnits: ['Crate'], reopenNamed: false });
  assert.deepEqual(again, [{ name: 'Crate', pending: false, reason: 'failed: not asked again (force opens it)' }]);
  await resetDerivedRound(io, MODULE, 'Crate', false);
  const kept = JSON.parse((await io.read(`${MODULE}/pipeline/agentMaterializeL1/derived/Crate.json`)) ?? '{}') as { attempts: number };
  assert.equal(kept.attempts, 1);
  assert.equal(derivedFileRef(MODULE, 'Crate').endsWith('CrateDerived.ts'), true);
  assert.equal(usecaseFileRef(MODULE, 'CloseShelf').endsWith('CloseShelf.ts'), true);
});
