/// <mls fileReference="_102021_/l2/helpers/l1Defs/assemblyDef.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAssemblyDef, checkAssemblyDef, renderAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';

// A library: books and loans.
const FACTS = {
  adapterDefs: ['library/layer_1_external/adapters/LoanAdapter.defs.ts', 'library/layer_1_external/adapters/BookAdapter.defs.ts'],
  grantIds: ['lendBooks', 'browseBooks'],
  eventIds: ['bookLent'], derivedDefs: [],
};

void test('d1_477 s1c: the assembly def points: the adapter defs, the ids of the grants and of the events, and the L4 files that hold them; it repeats nothing of them', () => {
  const def = buildAssemblyDef('library', FACTS);
  assert.deepEqual(def.adapters, ['library/layer_1_external/adapters/BookAdapter.defs.ts', 'library/layer_1_external/adapters/LoanAdapter.defs.ts']);
  assert.deepEqual(def.grants, ['browseBooks', 'lendBooks']);
  assert.deepEqual(def.events, ['bookLent']);
  assert.equal(def.access, 'l4/library/access.defs.ts');
  assert.equal(def.integration, 'l4/library/integration.defs.ts');
  // nothing of what the pointed defs say is copied: no family, no table, no actor, no scope, no entity of the event
  assert.deepEqual(Object.keys(def).sort(), ['access', 'adapters', 'artifactType', 'derived', 'events', 'generatedBy', 'grants', 'integration', 'moduleName', 'schemaVersion']);
  assert.equal(renderAssemblyDef(102099, def), renderAssemblyDef(102099, buildAssemblyDef('library', { ...FACTS, adapterDefs: [...FACTS.adapterDefs].reverse() })), 'the text does not depend on the order the module was read');
  assert.deepEqual(checkAssemblyDef(def, 'library', FACTS), []);
});

void test('d1_477 s1c: a reference that does not exist stops, with its name', () => {
  const def = buildAssemblyDef('library', { ...FACTS, adapterDefs: [...FACTS.adapterDefs, 'library/layer_1_external/adapters/GhostAdapter.defs.ts'], grantIds: [...FACTS.grantIds, 'ghostGrant'], eventIds: [...FACTS.eventIds, 'ghostEvent'] });
  const errors = checkAssemblyDef(def, 'library', FACTS).join('\n');
  assert.match(errors, /adapter def library\/layer_1_external\/adapters\/GhostAdapter\.defs\.ts is pointed by the assembly and the module has none/u);
  assert.match(errors, /grant ghostGrant is pointed by the assembly and the module has none/u);
  assert.match(errors, /event ghostEvent is pointed by the assembly and the module has none/u);
});

void test('d1_477 s1c: an item of the module that the def does not point stops, with its name', () => {
  const def = buildAssemblyDef('library', { adapterDefs: [FACTS.adapterDefs[0] as string], grantIds: ['lendBooks'], eventIds: [], derivedDefs: [] });
  const errors = checkAssemblyDef(def, 'library', FACTS).join('\n');
  assert.match(errors, /adapter def library\/layer_1_external\/adapters\/BookAdapter\.defs\.ts is in the module and the assembly does not point it/u);
  assert.match(errors, /grant browseBooks is in the module and the assembly does not point it/u);
  assert.match(errors, /event bookLent is in the module and the assembly does not point it/u);
});

void test('d1_477 s1c: a def that is not of this shape stops', () => {
  assert.match(checkAssemblyDef(null, 'library', FACTS).join(), /not an object/u);
  assert.match(checkAssemblyDef({ ...buildAssemblyDef('library', FACTS), artifactType: 'other' }, 'library', FACTS).join(), /artifactType must be l1Assembly/u);
  assert.match(checkAssemblyDef({ ...buildAssemblyDef('library', FACTS), moduleName: 'other' }, 'library', FACTS).join(), /moduleName must be library/u);
  assert.match(checkAssemblyDef({ ...buildAssemblyDef('library', FACTS), grants: 'x' }, 'library', FACTS).join(), /grants must be a list/u);
});

void test('d1_493 s4: the rendered file names the project and the module, and exports the definition', () => {
  const def = buildAssemblyDef('library', FACTS);
  const text = renderAssemblyDef(102099, def);
  assert.equal(text.startsWith('/// <mls fileReference="_102099_/l1/library/layer_1_external/assembly.defs.ts" enhancement="_blank"/>\n'), true);
  assert.equal(text.endsWith('export default definition;\n'), true);
  assert.deepEqual(checkAssemblyDef(def, 'library', FACTS), []);
});

void test('d1_477 s1e: the assembly def points the derived defs of the module, in both directions', () => {
  const facts = { ...FACTS, derivedDefs: ['library/layer_2_application/derived/BookDerived.defs.ts'] };
  const def = buildAssemblyDef('library', facts);
  assert.deepEqual(def.derived, ['library/layer_2_application/derived/BookDerived.defs.ts']);
  assert.deepEqual(checkAssemblyDef(def, 'library', facts), []);
  assert.match(checkAssemblyDef(def, 'library', { ...FACTS, derivedDefs: [] }).join('\n'), /derived def library\/layer_2_application\/derived\/BookDerived\.defs\.ts is pointed by the assembly and the module has none/u);
  assert.match(checkAssemblyDef(buildAssemblyDef('library', FACTS), 'library', facts).join('\n'), /derived def library\/layer_2_application\/derived\/BookDerived\.defs\.ts is in the module and the assembly does not point it/u);
  assert.match(checkAssemblyDef({ ...def, derived: 'x' }, 'library', facts).join(), /derived must be a list/u);
});
