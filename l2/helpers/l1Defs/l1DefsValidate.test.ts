/// <mls fileReference="_102021_/l2/helpers/l1Defs/l1DefsValidate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { L1_DEFS_SCHEMA_VERSION, type L1EndpointFile, type L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { legacyDefFiles, validateL1Endpoint, validateL1Usecase } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';

const authority = [{ actor: 'clerk', grant: 'read', entity: 'Item', access: 'read', disclosure: 'open', for: 'list' }];

function endpoint(status: 'needs' | 'ready' | 'unavailable' = 'needs'): L1EndpointFile {
  const ready = status === 'ready';
  return {
    artifactType: 'l1Endpoint',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    page: 'items',
    contract: 'itemsContract',
    routes: [{
      route: 'listItems',
      kind: 'qry',
      status,
      actors: ['clerk'],
      needs: [{
        needId: 'load',
        purpose: 'List the items the actor may see.',
        params: [{ name: 'ownerId', type: 'string', from: 'session.actorId' }],
        wants: ['rows'],
        writes: false,
        rules: ['rule.list'],
        interpretations: [], paging: null,
      }],
      calls: [{
        as: 'list',
        needId: 'load',
        usecase: ready ? { name: 'listItems', file: 'usecases/listItems.defs.ts' } : null,
        args: { ownerId: 'input.ownerId' },
        want: ['rows'],
      }],
      output: ready ? { rows: 'list.rows' } : undefined,
      authority,
      gaps: [],
      unavailable: status === 'unavailable' ? { code: 'MODULE_DEFINITION_MISSING', status: 501, message: 'This route cannot answer: the module definition is missing source.', details: { missing: [{ cause: 'l4Gap.source', what: 'there is no source' }] }, improve: 'l4Gap.source' } : undefined,
    }],
  };
}

function usecase(): L1UsecaseDef {
  return {
    artifactType: 'l1Usecase',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    usecaseId: 'listItems',
    purpose: 'List items for one actor.',
    input: { ownerId: { type: 'string', required: true } },
    output: { rows: { type: 'Item[]' } },
    actor: { id: 'string' },
    reads: [{ as: 'rows', entity: 'Item', store: 'itemStore', capability: 'list', port: 'ItemPort', function: 'locate_byColumn' }],
    checks: [{ grant: 'manage', when: 'the row is missing', error: 404 }],
    computes: [],
    writes: [],
    events: [],
    authority,
    serves: [{ endpoint: 'listItems', needId: 'load', args: { ownerId: 'ownerId' } }],
  };
}

void test('d1_474 s2b: interpretations may be empty and the field is required', () => {
  const empty = endpoint();
  assert.deepEqual(validateL1Endpoint(empty), []);
  const missing = endpoint();
  delete (missing.routes[0].needs[0] as { interpretations?: unknown }).interpretations;
  const missingErrors = validateL1Endpoint(missing);
  assert.ok(missingErrors.some(error => error.includes('interpretations')), missingErrors.join('; '));
  const blank = endpoint();
  blank.routes[0].needs[0].interpretations = [{ reading: '', basedOn: [], cause: '' }];
  const blankErrors = validateL1Endpoint(blank);
  assert.ok(blankErrors.some(error => error.includes('reading')), blankErrors.join('; '));
  assert.ok(blankErrors.some(error => error.includes('basedOn')), blankErrors.join('; '));
});

void test('d1_474 s1: a needs endpoint and a use case of the new shape are valid', () => {
  assert.deepEqual(validateL1Endpoint(endpoint('needs')), []);
  assert.deepEqual(validateL1Endpoint(endpoint('ready')), []);
  assert.deepEqual(validateL1Endpoint(endpoint('unavailable')), []);
  assert.deepEqual(validateL1Usecase(usecase()), []);
});

void test('d1_474 s1: a missing field, a status outside the list, and serves without args are invalid', () => {
  const missing = endpoint();
  delete (missing.routes[0].needs[0] as { purpose?: string }).purpose;
  const missingErrors = validateL1Endpoint(missing);
  assert.ok(missingErrors.some(error => error.includes('purpose')), missingErrors.join('; '));

  const badStatus = endpoint();
  (badStatus.routes[0] as { status: string }).status = 'draft';
  const statusErrors = validateL1Endpoint(badStatus);
  assert.ok(statusErrors.some(error => error.includes('status')), statusErrors.join('; '));

  const badFrom = endpoint();
  badFrom.routes[0].needs[0].params[0].from = 'ownerId';
  assert.ok(validateL1Endpoint(badFrom).some(error => error.includes('from')));

  const bare = usecase();
  delete (bare as { purpose?: string }).purpose;
  assert.ok(validateL1Usecase(bare).some(error => error.includes('purpose')));

  const noArgs = usecase();
  delete (noArgs.serves[0] as { args?: Record<string, string> }).args;
  const serveErrors = validateL1Usecase(noArgs);
  assert.ok(serveErrors.some(error => error.includes('args')), serveErrors.join('; '));
});

void test('d1_474 s1: ready requires a usecase and output; needs may leave the usecase null', () => {
  const ready = endpoint('ready');
  ready.routes[0].calls[0].usecase = null;
  assert.ok(validateL1Endpoint(ready).some(error => error.includes('usecase')));
  const noOutput = endpoint('ready');
  delete noOutput.routes[0].output;
  assert.ok(validateL1Endpoint(noOutput).some(error => error.includes('output')));
  const open = endpoint('unavailable');
  delete open.routes[0].unavailable;
  assert.ok(validateL1Endpoint(open).some(error => error.includes('unavailable')));
});

void test('d1_474 s1: legacyDefFiles lists endpoint and use-case files that lack the new schema or a status', () => {
  const listed = legacyDefFiles([
    { file: 'endpoints/old.defs.ts', def: { artifactType: 'l1Endpoint', schemaVersion: '2026-12-14-d1v2', routes: [{ route: 'listItems' }] } },
    { file: 'usecases/old.defs.ts', def: { artifactType: 'l1Usecase', schemaVersion: '2026-12-14-d1v2', usecaseId: 'listItems' } },
    { file: 'endpoints/half.defs.ts', def: { artifactType: 'l1Endpoint', schemaVersion: L1_DEFS_SCHEMA_VERSION, routes: [{ route: 'listItems' }] } },
    { file: 'endpoints/new.defs.ts', def: endpoint('needs') },
    { file: 'usecases/new.defs.ts', def: usecase() },
    { file: 'ports/item.defs.ts', def: { artifactType: 'l1Port' } },
  ]);
  assert.deepEqual(listed, ['endpoints/old.defs.ts', 'usecases/old.defs.ts', 'endpoints/half.defs.ts']);
});

void test('d1_474 s1b: a gap carries basedOn and the stamped cause; reads and writes name the port function; a write needs a transaction', () => {
  const gapped = endpoint('needs');
  gapped.routes[0].gaps = [{ what: 'The L4 has no owner field.', basedOn: ['Item.owner'], cause: 'l4Gap.Item.owner' }];
  assert.deepEqual(validateL1Endpoint(gapped), []);
  const bare = endpoint('needs');
  (bare.routes[0] as unknown as { gaps: unknown[] }).gaps = [{ what: 'No cause.' }];
  const gapErrors = validateL1Endpoint(bare);
  assert.ok(gapErrors.some(error => error.includes('basedOn')), gapErrors.join('\n'));
  assert.ok(gapErrors.some(error => error.includes('cause')), gapErrors.join('\n'));

  const noPort = usecase();
  (noPort.reads[0] as unknown as Record<string, unknown>).port = '';
  assert.ok(validateL1Usecase(noPort).some(error => error.includes('reads 0 port')));
  const noFunction = usecase();
  delete (noFunction.reads[0] as unknown as Record<string, unknown>).function;
  assert.ok(validateL1Usecase(noFunction).some(error => error.includes('reads 0 function')));

  const writing = usecase();
  writing.writes = [{ entity: 'Item', store: 'itemStore', operation: 'create', fields: ['code'], port: 'ItemPort', function: 'create' }];
  assert.ok(validateL1Usecase(writing).some(error => error.includes('transaction')), 'a write without a transaction is invalid');
  writing.transaction = 'single';
  assert.deepEqual(validateL1Usecase(writing), []);
  const noWriteFunction = usecase();
  noWriteFunction.writes = [{ entity: 'Item', store: 'itemStore', operation: 'create' } as never];
  noWriteFunction.transaction = 'single';
  assert.ok(validateL1Usecase(noWriteFunction).some(error => error.includes('writes 0 port')));
  assert.deepEqual(validateL1Usecase(usecase()), [], 'a read-only use case has no transaction');
});

void test('d1_474 s6b: paging is required on a need, null or with page, pageSize and leaves', () => {
  const base = endpoint('needs');
  const noPaging = endpoint('needs');
  delete (noPaging.routes[0].needs[0] as unknown as Record<string, unknown>).paging;
  assert.ok(validateL1Endpoint(noPaging).some(error => error.includes('paging is required')));
  const paged = endpoint('needs');
  paged.routes[0].needs[0].paging = { page: 'input.page', pageSize: 'input.pageSize', leaves: ['page', 'hasMore'] };
  assert.deepEqual(validateL1Endpoint(paged), []);
  const loose = endpoint('needs');
  loose.routes[0].needs[0].paging = { page: 'session.x', pageSize: 'input.pageSize', leaves: [] };
  const errors = validateL1Endpoint(loose);
  assert.ok(errors.some(error => error.includes('paging page must be input')) && errors.some(error => error.includes('paging leaves must be')), errors.join('\n'));
  assert.deepEqual(validateL1Endpoint(base), []);
});

function proseFile(route: Record<string, unknown> = {}): L1EndpointFile {
  return {
    artifactType: 'l1Endpoint',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    page: 'items',
    contract: 'itemsContract',
    routes: [{
      route: 'shelf.items.list',
      function: 'shelf_items_list',
      contract: 'itemsContract',
      needs: [
        'From the record identified by input.parentId, I need the id and the label.',
        'For the same record, I need the count given by the rule keepShape.',
      ],
      usecases: [],
      ...route,
    } as L1EndpointFile['routes'][number]],
  };
}

void test('d1_490 s1a: a prose endpoint has two needs and an empty usecase list', () => {
  assert.deepEqual(validateL1Endpoint(proseFile()), []);
});

void test('d1_490 s1a r2: a prose endpoint with no sentence, or an empty one, is refused', () => {
  const none = validateL1Endpoint(proseFile({ needs: [] }));
  assert.ok(none.some(error => error.includes('at least one sentence')), none.join('; '));
  const blank = validateL1Endpoint(proseFile({ needs: ['From input.x, I need the id.', '  '] }));
  assert.ok(blank.some(error => error.includes('must be a sentence')), blank.join('; '));
});

void test('d1_490 s1a: a prose endpoint refuses calls, rules, kind and gaps', () => {
  for (const key of ['calls', 'rules', 'kind', 'gaps'] as const) {
    const errors = validateL1Endpoint(proseFile({ [key]: [] }));
    assert.ok(errors.some(error => error.includes(key)), `${key}: ${errors.join('; ')}`);
  }
  const wrong = proseFile({ function: 'shelf.items.list' });
  assert.ok(validateL1Endpoint(wrong).some(error => error.includes('function')), validateL1Endpoint(wrong).join('; '));
});

