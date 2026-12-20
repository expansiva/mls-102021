/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAssemblyDef, renderAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { declaredErrors, derivedFieldRefs, loadAssemblyInput, type ModuleReader } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';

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
    'library/layer_1_external/assembly.defs.ts': renderAssemblyDef(9002, buildAssemblyDef('library', { adapterDefs: ADAPTERS, grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [] })),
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
  assert.deepEqual(input?.entities, [
    { entityId: 'Book', family: 'tdm', folder: 'layer_1_external/adapters' },
    { entityId: 'Member', family: 'mdm', folder: 'layer_1_external/adapters' },
  ]);
  assert.deepEqual(input?.grants, [{ grantId: 'browse', actorRef: 'reader', scopeMode: 'organization' }, { grantId: 'myLoans', actorRef: 'member', scopeMode: 'own' }]);
  assert.deepEqual(input?.events, [{ eventId: 'bookLent', entityId: 'Book' }]);
});

void test('d1_477 s1c: without the def, or with a def that points what does not exist, or that leaves out an item of the module, it stops and names it', async () => {
  assert.match((await loadAssemblyInput(reader({ 'library/layer_1_external/assembly.defs.ts': null }), 9002, 'library')).errors.join(), /assembly\.defs\.ts is absent/u);
  const ghost = renderAssemblyDef(9002, buildAssemblyDef('library', { adapterDefs: [...ADAPTERS, 'library/layer_1_external/adapters/GhostAdapter.defs.ts'], grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [] }));
  assert.match((await loadAssemblyInput(reader({ 'library/layer_1_external/assembly.defs.ts': ghost }), 9002, 'library')).errors.join('\n'), /GhostAdapter\.defs\.ts is pointed by the assembly and the module has none/u);
  const short = renderAssemblyDef(9002, buildAssemblyDef('library', { adapterDefs: ADAPTERS, grantIds: ['browse'], eventIds: [], derivedDefs: [] }));
  const errors = (await loadAssemblyInput(reader({ 'library/layer_1_external/assembly.defs.ts': short }), 9002, 'library')).errors.join('\n');
  assert.match(errors, /grant myLoans is in the module and the assembly does not point it/u);
  assert.match(errors, /event bookLent is in the module and the assembly does not point it/u);
  assert.match((await loadAssemblyInput(reader({}, [ADAPTERS[0] as string]), 9002, 'library')).errors.join('\n'), /MemberAdapter\.defs\.ts is pointed by the assembly and the module has none/u);
});

void test('d1_477 s2cca: the assembly input carries the computed fields and the port functions that give the record back', async () => {
  const derivedRef = 'library/layer_2_application/derived/BookDerived.defs.ts';
  const book = renderDerivedDef(buildDerivedDef('Book', [{
    field: 'details.total', answer: 'computed', rules: [], from: ['Copy.amount'], how: 'the sum of the amounts of the copies', list: 'one read of the copies of every book', ports: ['CopyPort.listByBook'],
  }]));
  const copyPort = defs({ data: { entityId: 'Copy', functions: [{ function: 'listByBook', params: [{ name: 'bookId', type: 'string' }], returns: 'Row[]' }] } });
  const bookPort = defs({ data: { entityId: 'Book', functions: [
    { function: 'read_byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null' },
    { function: 'count', params: [{ name: 'where', type: 'Where' }], returns: 'number' },
  ] } });
  const adapters = [...ADAPTERS, 'library/layer_1_external/adapters/CopyAdapter.defs.ts'];
  const files: Record<string, string | null> = {
    'library/layer_1_external/assembly.defs.ts': renderAssemblyDef(9002, buildAssemblyDef('library', { adapterDefs: adapters, grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [derivedRef] })),
    'l4/library/access.defs.ts': ACCESS,
    'l4/library/integration.defs.ts': INTEGRATION,
    [ADAPTERS[0] as string]: defs({ data: { entityId: 'Book', family: 'tdm' } }),
    [ADAPTERS[1] as string]: defs({ data: { entityId: 'Member', family: 'mdm' } }),
    [adapters[2] as string]: defs({ data: { entityId: 'Copy', family: 'tdm' } }),
    [derivedRef]: book,
    'library/layer_2_application/ports/BookPort.defs.ts': bookPort,
    'library/layer_2_application/ports/CopyPort.defs.ts': copyPort,
  };
  const reading: ModuleReader = {
    read: async ref => files[ref] ?? null,
    list: async folder => folder.endsWith('/derived') ? [derivedRef] : folder.endsWith('/adapters') ? adapters : [],
  };
  const { input, errors } = await loadAssemblyInput(reading, 9002, 'library');
  assert.deepEqual(errors, []);
  assert.deepEqual(input?.derived?.map(item => item.entityId), ['Book']);
  assert.deepEqual(input?.derived?.[0]?.fields, ['details.total']);
  assert.deepEqual(input?.derived?.[0]?.portEntities, ['Copy']);
  assert.deepEqual(input?.derived?.[0]?.functions.map(item => [item.name, item.shape, item.nullable]), [['read_byId', 'one', true], ['count', 'none', false]]);
});

void test('d1_477 s2cca: a derived that reads the derived of another entity stops, and names both', async () => {
  const bookRef = 'library/layer_2_application/derived/BookDerived.defs.ts';
  const copyRef = 'library/layer_2_application/derived/CopyDerived.defs.ts';
  const computed = (entityId: string, ports: string[], field: string) => renderDerivedDef(buildDerivedDef(entityId, [{
    field, answer: 'computed', rules: [], from: ['Copy.amount'], how: 'the sum', list: 'one read', ports,
  }]));
  const adapters = [...ADAPTERS, 'library/layer_1_external/adapters/CopyAdapter.defs.ts'];
  const files: Record<string, string | null> = {
    'library/layer_1_external/assembly.defs.ts': renderAssemblyDef(9002, buildAssemblyDef('library', { adapterDefs: adapters, grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [bookRef, copyRef] })),
    'l4/library/access.defs.ts': ACCESS,
    'l4/library/integration.defs.ts': INTEGRATION,
    [ADAPTERS[0] as string]: defs({ data: { entityId: 'Book', family: 'tdm' } }),
    [ADAPTERS[1] as string]: defs({ data: { entityId: 'Member', family: 'mdm' } }),
    [adapters[2] as string]: defs({ data: { entityId: 'Copy', family: 'tdm' } }),
    [bookRef]: computed('Book', ['CopyPort.listByBook'], 'details.total'),
    [copyRef]: computed('Copy', ['BookPort.read_byId'], 'details.share'),
    'library/layer_2_application/ports/BookPort.defs.ts': defs({ data: { functions: [{ function: 'read_byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null' }] } }),
    'library/layer_2_application/ports/CopyPort.defs.ts': defs({ data: { functions: [{ function: 'listByBook', params: [{ name: 'bookId', type: 'string' }], returns: 'Row[]' }] } }),
  };
  const reading: ModuleReader = {
    read: async ref => files[ref] ?? null,
    list: async folder => folder.endsWith('/derived') ? [bookRef, copyRef] : folder.endsWith('/adapters') ? adapters : [],
  };
  assert.match((await loadAssemblyInput(reading, 9002, 'library')).errors.join('\n'), /Book depends on the derived of Copy/u);
});

void test('d1_477 s2cca r1: a return that holds the record and is not in the closed list stops, and names the function; the four closed returns are wrapped', async () => {
  const derivedRef = 'library/layer_2_application/derived/BookDerived.defs.ts';
  const book = renderDerivedDef(buildDerivedDef('Book', [{
    field: 'details.total', answer: 'computed', rules: [], from: ['Copy.amount'], how: 'the sum of the amounts of the copies', list: 'one read of the copies of every book', ports: ['CopyPort.listByBook'],
  }]));
  const closed = defs({ data: { entityId: 'Book', functions: [
    { function: 'readOne', params: [{ name: 'id', type: 'string' }], returns: 'Row' },
    { function: 'readMaybe', params: [{ name: 'id', type: 'string' }], returns: 'Row | null' },
    { function: 'listOpen', params: [], returns: 'Row[]' },
    { function: 'locate', params: [], returns: '{ items: Row[]; pageSize: number }' },
    { function: 'count', params: [], returns: 'number' },
  ] } });
  const refused = (name: string, returns: string) => defs({ data: { entityId: 'Book', functions: [{ function: name, params: [], returns }] } });
  const load = async (bookPort: string) => {
    const adapters = [...ADAPTERS, 'library/layer_1_external/adapters/CopyAdapter.defs.ts'];
    const files: Record<string, string | null> = {
      'library/layer_1_external/assembly.defs.ts': renderAssemblyDef(9002, buildAssemblyDef('library', { adapterDefs: adapters, grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [derivedRef] })),
      'l4/library/access.defs.ts': ACCESS,
      'l4/library/integration.defs.ts': INTEGRATION,
      [ADAPTERS[0] as string]: defs({ data: { entityId: 'Book', family: 'tdm' } }),
      [ADAPTERS[1] as string]: defs({ data: { entityId: 'Member', family: 'mdm' } }),
      [adapters[2] as string]: defs({ data: { entityId: 'Copy', family: 'tdm' } }),
      [derivedRef]: book,
      'library/layer_2_application/ports/BookPort.defs.ts': bookPort,
      'library/layer_2_application/ports/CopyPort.defs.ts': defs({ data: { entityId: 'Copy', functions: [{ function: 'listByBook', params: [{ name: 'bookId', type: 'string' }], returns: 'Row[]' }] } }),
    };
    const reading: ModuleReader = {
      read: async ref => files[ref] ?? null,
      list: async folder => folder.endsWith('/derived') ? [derivedRef] : folder.endsWith('/adapters') ? adapters : [],
    };
    return loadAssemblyInput(reading, 9002, 'library');
  };
  const accepted = await load(closed);
  assert.deepEqual(accepted.errors, []);
  assert.deepEqual(accepted.input?.derived?.[0]?.functions.map(item => [item.name, item.shape, item.nullable]), [
    ['readOne', 'one', false], ['readMaybe', 'one', true], ['listOpen', 'list', false], ['locate', 'page', false], ['count', 'none', false],
  ]);
  for (const [name, returns] of [['openAsRow', '{ row: Row }'], ['readMaybeUndef', 'Row | undefined'], ['indexById', 'Map<string, Row>'], ['pageRows', '{ rows: Row[] }']] as const) {
    const stopped = await load(refused(name, returns));
    assert.equal(stopped.input, null);
    assert.match(stopped.errors.join('\n'), new RegExp(`function ${name}\\b`, 'u'));
  }
});

void test('d1_477 s1c: an event bound to an entity that has no adapter def, and a pointed file that is gone, stop', async () => {
  const lost = defs({ outbound: [{ id: 'bookLent', kind: 'event', event: 'bookLent', on: 'Loan.create' }] });
  assert.match((await loadAssemblyInput(reader({ 'l4/library/integration.defs.ts': lost }), 9002, 'library')).errors.join(), /event bookLent is bound to Loan, which has no adapter def/u);
  assert.match((await loadAssemblyInput(reader({ 'l4/library/access.defs.ts': null }), 9002, 'library')).errors.join('\n'), /access l4\/library\/access\.defs\.ts does not exist/u);
});

void test('d1_477 s2ccb r2: an unreadable l1Derived stops with the file name; a readable one is kept; a module with none gives nothing', async () => {
  const folder = 'shelf/layer_2_application/derived';
  const ref = `${folder}/OrderDerived.defs.ts`;
  const reading = (text: string | null): ModuleReader => ({
    read: async name => (name === ref ? text : null),
    list: async name => (name === folder ? [ref] : []),
  });
  const readable = renderDerivedDef(buildDerivedDef('Order', [
    { field: 'details.total', answer: 'computed', rules: [], from: ['Line.amount'], how: 'the sum of the lines', list: 'one read', ports: ['LinePort.listByOrder'] },
    { field: 'ownerName', answer: 'platform', portFunction: 'ownerOf', basis: 'the owner' },
  ]));
  assert.deepEqual(await derivedFieldRefs(reading(readable), 'shelf'), [{ entityId: 'Order', field: 'details.total' }]);
  for (const text of ['not a def', readable.replace('"artifactType": "l1Derived"', '"artifactType": "l1Usecase"'), readable.replace('"entityId": "Order"', '"entityId": ""')]) {
    await assert.rejects(() => derivedFieldRefs(reading(text), 'shelf'), new RegExp(ref.replaceAll('/', '\\/'), 'u'));
  }
  const empty: ModuleReader = { read: async () => null, list: async () => [] };
  assert.deepEqual(await derivedFieldRefs(empty, 'shelf'), []);
});

void test('d1_495 s6: the adapter defs of the stage format are read from persistence, and the old folder still counts', async () => {
  const stage = ADAPTERS.map(ref => ref.replace('/adapters/', '/persistence/'));
  const base = reader();
  const read = async (ref: string): Promise<string | null> => base.read(ref.replace('/persistence/', '/adapters/'));
  const assembly = renderAssemblyDef(9002, buildAssemblyDef('library', { adapterDefs: stage, grantIds: ['browse', 'myLoans'], eventIds: ['bookLent'], derivedDefs: [] }));
  const moved: ModuleReader = {
    read: async ref => ref === 'library/layer_1_external/assembly.defs.ts' ? assembly : read(ref),
    list: async folder => folder.endsWith('/persistence') ? stage : [],
  };
  const { input, errors } = await loadAssemblyInput(moved, 9002, 'library');
  assert.deepEqual(errors, []);
  assert.deepEqual(input?.entities.map(item => item.entityId), ['Book', 'Member']);
});

void test('d1_520 g1: the errors of the module come from the domain errors and from the errors of every use case def, one entry per code', async () => {
  const usecase = (id: string, errors: unknown[]): string => defs({ artifactType: 'l1Usecase', usecaseId: id, errors });
  const files: Record<string, string> = {
    'library/layer_3_domain/errors.defs.ts': defs({ data: { errors: [{ code: 'NOT_FOUND', category: 'notFound', i18nKey: 'library.errors.NOT_FOUND' }] } }),
    'library/layer_2_application/usecases/lendBook.defs.ts': usecase('lendBook', [
      { code: 'alreadyLent', category: 'conflict', i18nKey: 'library.errors.alreadyLent' },
      { code: 'NOT_FOUND', category: 'notFound' },
      { code: 'noPrice', category: 'unavailable' },
    ]),
    'library/layer_2_application/usecases/returnBook.defs.ts': usecase('returnBook', [{ code: 'alreadyLent', category: 'conflict', i18nKey: 'library.errors.alreadyLent' }]),
    'library/layer_2_application/usecases/Other.defs.ts': defs({ artifactType: 'l1Other', errors: [{ code: 'ignored', category: 'conflict' }] }),
  };
  const io: ModuleReader = { read: async ref => files[ref] ?? null, list: async folder => Object.keys(files).filter(ref => ref.startsWith(`${folder}/`)) };
  const found = await declaredErrors(io, 'library');
  assert.deepEqual(found.problems, []);
  assert.deepEqual(found.errors, [
    { code: 'alreadyLent', category: 'conflict', i18nKey: 'library.errors.alreadyLent' },
    { code: 'noPrice', category: 'unavailable', i18nKey: 'library.errors.noPrice' },
    { code: 'NOT_FOUND', category: 'notFound', i18nKey: 'library.errors.NOT_FOUND' },
  ]);
});

void test('d1_520 g1: the same code with two categories, or a category that has no status, stops the assembly and names the code and the defs', async () => {
  const usecase = (id: string, errors: unknown[]): string => defs({ artifactType: 'l1Usecase', usecaseId: id, errors });
  const files: Record<string, string> = {
    'library/layer_2_application/usecases/lendBook.defs.ts': usecase('lendBook', [{ code: 'tooLate', category: 'ruleViolation' }, { code: 'odd', category: 'teapot' }]),
    'library/layer_2_application/usecases/returnBook.defs.ts': usecase('returnBook', [{ code: 'tooLate', category: 'conflict' }]),
  };
  const io: ModuleReader = { read: async ref => files[ref] ?? null, list: async folder => Object.keys(files).filter(ref => ref.startsWith(`${folder}/`)) };
  const { problems } = await declaredErrors(io, 'library');
  assert.equal(problems.length, 2);
  assert.match(problems.join('\n'), /error tooLate has category ruleViolation in library\/layer_2_application\/usecases\/lendBook\.defs\.ts and conflict in library\/layer_2_application\/usecases\/returnBook\.defs\.ts/u);
  assert.match(problems.join('\n'), /lendBook\.defs\.ts: error odd has category teapot/u);
  const base = reader({ ...files });
  const loaded = await loadAssemblyInput({ read: base.read, list: async folder => (folder.endsWith('/usecases') ? Object.keys(files) : base.list(folder)) }, 9002, 'library');
  assert.equal(loaded.input, null);
  assert.match(loaded.errors.join('\n'), /error tooLate has category/u);
});
