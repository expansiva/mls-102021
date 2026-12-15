/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAssemblyDef, renderAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import { loadAssemblyInput, type ModuleReader } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';

// A library: books (in a table) and members (in the MDM), loans publish an event.
const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
const ADAPTERS = ['library/layer_1_external/adapters/BookAdapter.defs.ts', 'library/layer_1_external/adapters/MemberAdapter.defs.ts'];
const ACCESS = defs({ grants: [
  { grantId: 'browse', actorRef: 'reader', dataScope: { mode: 'organization' } },
  { grantId: 'myLoans', actorRef: 'member', dataScope: { mode: 'own' } },
] });
const INTEGRATION = defs({ outbound: [{ id: 'bookLent', kind: 'event', event: 'bookLent', on: 'Book.update' }, { id: 'tick', kind: 'schedule' }] });

function reader(patch: Record<string, string | null> = {}, list: string[] = ADAPTERS): ModuleReader {
  const files: Record<string, string | null> = {
    'library/layer_1_external/assembly.defs.ts': renderAssemblyDef(buildAssemblyDef('library', { adapterDefs: ADAPTERS, grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [] })),
    'l4/library/access.defs.ts': ACCESS,
    'l4/library/integration.defs.ts': INTEGRATION,
    [ADAPTERS[0] as string]: defs({ data: { entityId: 'Book', family: 'tdm' } }),
    [ADAPTERS[1] as string]: defs({ data: { entityId: 'Member', family: 'mdm' } }),
    ...patch,
  };
  return { read: async ref => files[ref] ?? null, list: async () => list };
}

void test('d1_477 s1c: the materialization reads the assembly def and follows what it points: family and entity from the adapter def, actor and scope from the access, the entity of the event from the integration', async () => {
  const { input, errors } = await loadAssemblyInput(reader(), 9002, 'library');
  assert.deepEqual(errors, []);
  assert.deepEqual(input?.entities, [{ entityId: 'Book', family: 'tdm' }, { entityId: 'Member', family: 'mdm' }]);
  assert.deepEqual(input?.grants, [{ grantId: 'browse', actorRef: 'reader', scopeMode: 'organization' }, { grantId: 'myLoans', actorRef: 'member', scopeMode: 'own' }]);
  assert.deepEqual(input?.events, [{ eventId: 'bookLent', entityId: 'Book' }]);
});

void test('d1_477 s1c: without the def, or with a def that points what does not exist, or that leaves out an item of the module, it stops and names it', async () => {
  assert.match((await loadAssemblyInput(reader({ 'library/layer_1_external/assembly.defs.ts': null }), 9002, 'library')).errors.join(), /assembly\.defs\.ts is absent/u);
  const ghost = renderAssemblyDef(buildAssemblyDef('library', { adapterDefs: [...ADAPTERS, 'library/layer_1_external/adapters/GhostAdapter.defs.ts'], grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [] }));
  assert.match((await loadAssemblyInput(reader({ 'library/layer_1_external/assembly.defs.ts': ghost }), 9002, 'library')).errors.join('\n'), /GhostAdapter\.defs\.ts is pointed by the assembly and the module has none/u);
  const short = renderAssemblyDef(buildAssemblyDef('library', { adapterDefs: ADAPTERS, grantIds: ['browse'], eventIds: [], derivedDefs: [] }));
  const errors = (await loadAssemblyInput(reader({ 'library/layer_1_external/assembly.defs.ts': short }), 9002, 'library')).errors.join('\n');
  assert.match(errors, /grant myLoans is in the module and the assembly does not point it/u);
  assert.match(errors, /event bookLent is in the module and the assembly does not point it/u);
  assert.match((await loadAssemblyInput(reader({}, [ADAPTERS[0] as string]), 9002, 'library')).errors.join('\n'), /MemberAdapter\.defs\.ts is pointed by the assembly and the module has none/u);
});

void test('d1_477 s1c: an event bound to an entity that has no adapter def, and a pointed file that is gone, stop', async () => {
  const lost = defs({ outbound: [{ id: 'bookLent', kind: 'event', event: 'bookLent', on: 'Loan.create' }] });
  assert.match((await loadAssemblyInput(reader({ 'l4/library/integration.defs.ts': lost }), 9002, 'library')).errors.join(), /event bookLent is bound to Loan, which has no adapter def/u);
  assert.match((await loadAssemblyInput(reader({ 'l4/library/access.defs.ts': null }), 9002, 'library')).errors.join('\n'), /access l4\/library\/access\.defs\.ts does not exist/u);
});
