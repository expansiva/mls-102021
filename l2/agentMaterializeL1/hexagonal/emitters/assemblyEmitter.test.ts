/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

import { emitAssembly, type AssemblyDerived, type AssemblyInput } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';

// A diner: the total of a bill is the sum of its items. Another domain than the one the generator was first used on.
const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));
const PROJECT = 9002;
const MODULE = 'diner';

const fn = (name: string, returns: string, params: AssemblyDerived['functions'][number]['params'] = [], shape: AssemblyDerived['functions'][number]['shape'] = 'none', nullable = false): AssemblyDerived['functions'][number] => ({ name, params, returns, shape, nullable });

const bill = (portEntities: readonly string[]): AssemblyDerived => ({
  entityId: 'Bill',
  fields: ['details.total'],
  portEntities,
  functions: [
    fn('read_byId', 'Row | null', [{ name: 'id', type: 'string' }], 'one', true),
    fn('listOpen', 'Row[]', [], 'list'),
    fn('countOpen', 'number'),
  ],
});

const item = (): AssemblyDerived => ({
  entityId: 'BillItem',
  fields: ['details.share'],
  portEntities: ['Bill'],
  functions: [fn('listByBill', 'Row[]', [{ name: 'billId', type: 'string' }], 'list')],
});

const input = (derived?: readonly AssemblyDerived[]): AssemblyInput => ({
  moduleName: MODULE, project: PROJECT,
  entities: [{ entityId: 'Bill', family: 'tdm' }, { entityId: 'BillItem', family: 'tdm' }],
  grants: [{ grantId: 'seeBills', actorRef: 'server', scopeMode: 'organization' }],
  derived,
});

const plain = emitAssembly(input());

void test('d1_477 s2cca: a module without a derived def emits the assembly text from before this step', () => {
  assert.equal(emitAssembly(input()), plain);
  assert.match(plain, /async function portsOf\(ctx: RequestContext, fills\?: readonly string\[\]\): Promise<Ports> \{\n  void fills;\n  let face: Ports;/u);
  assert.match(plain, /import type \{ Ports, SessionActor \} from '\/_9002_\/l1\/diner\/layer_2_application\/ports\/Ports\.js';/u);
  assert.doesNotMatch(plain, /export interface Ports/u);
  assert.doesNotMatch(plain, /export interface SessionActor/u);
  assert.match(plain, /return await run\(input, await portsOf\(ctx, fills\)\);/u);
  assert.match(plain, /return run\(input, await portsOf\(tx, fills\)\);/u);
  assert.doesNotMatch(plain, /Derived|wrapBill|fills\?\.includes/u);
});

void test('d1_477 s2cca r1: the four closed returns are wrapped', () => {
  const closed: AssemblyDerived = {
    entityId: 'Bill',
    fields: ['details.total'],
    portEntities: ['BillItem'],
    functions: [
      fn('readOne', 'Row', [{ name: 'id', type: 'string' }], 'one'),
      fn('readMaybe', 'Row | null', [{ name: 'id', type: 'string' }], 'one', true),
      fn('listOpen', 'Row[]', [], 'list'),
      fn('locate', '{ items: Row[]; pageSize: number }', [], 'page'),
      fn('countOpen', 'number'),
    ],
  };
  const text = emitAssembly(input([closed]));
  assert.match(text, /readOne: async \(id: string\): Promise<BillRecord> => \{ const \[one\] = await fill\(\[await port\.readOne\(id\)\]\); return one as BillRecord; \}/u);
  assert.match(text, /readMaybe: async \(id: string\): Promise<BillRecord \| null> => \{ const row = await port\.readMaybe\(id\); if \(row == null\) return row; const \[one\] = await fill\(\[row\]\); return one \?\? null; \}/u);
  assert.match(text, /listOpen: async \(\): Promise<BillRecord\[\]> => fill\(await port\.listOpen\(\)\)/u);
  assert.match(text, /locate: async \(\): Promise<\{ items: BillRecord\[\]; pageSize: number \}> => \{ const page = await port\.locate\(\); return \{ \.\.\.page, items: await fill\(page\.items\) \}; \}/u);
  assert.match(text, /countOpen: async \(\): Promise<number> => port\.countOpen\(\)/u);
});

void test('d1_477 s2cca: a derived that reads the derived of another entity stops, and names both', () => {
  assert.throws(() => emitAssembly(input([bill(['BillItem']), item()])), /Bill depends on the derived of BillItem/u);
});

void test('d1_477 s2cca: the emitted assembly compiles in place and fills only the route that cites the derived', async () => {
  const text = emitAssembly(input([bill(['BillItem'])]));
  assert.match(text, /import \{ fillBillDerived \}/u);
  assert.match(text, /fills\?\.includes\("Bill"\) \? wrapBill\(bare\) : bare\.bill/u);
  assert.match(text, /fillBillDerived\(rows, \{ billItem: bare\.billItem \}\)/u);
  assert.match(text, /return await run\(input, await portsOf\(ctx, fills\)\);/u);

  const root = mkdtempSync(path.join(tmpdir(), 'l1-assembly-'));
  const base = `/_${PROJECT}_/l1/${MODULE}`;
  const calls: string[] = [];
  try {
    const write = (relative: string, body: string): void => { mkdirSync(path.dirname(path.join(root, relative)), { recursive: true }); writeFileSync(path.join(root, relative), body); };
    write(`l1/${MODULE}/layer_1_external/assembly.ts`, text);
    write(`l1/${MODULE}/layer_2_application/ports/Ports.ts`, "import type { BillPort } from './BillPort.js';\nimport type { BillItemPort } from './BillItemPort.js';\nexport interface SessionActor { mdmId: string | null; organization: string; roles: string[] }\nexport interface Ports { bill: BillPort; billItem: BillItemPort; events: Record<string, never>; transaction<T>(cb: (ports: Ports) => Promise<T>): Promise<T>; }\n");
    write(`l1/${MODULE}/layer_2_application/ports/BillPort.ts`, 'export interface BillRecord { id: string; details: { total?: number } }\nexport interface BillPort { read_byId(id: string): Promise<BillRecord | null>; listOpen(): Promise<BillRecord[]>; countOpen(): Promise<number>; }\n');
    write(`l1/${MODULE}/layer_2_application/ports/BillItemPort.ts`, 'export interface BillItemRecord { id: string; billId: string; amount: number }\nexport interface BillItemPort { listByBill(billId: string): Promise<BillItemRecord[]>; }\n');
    write(`l1/${MODULE}/layer_2_application/derived/BillDerived.ts`, [
      "import type { BillRecord } from '../ports/BillPort.js';",
      "import type { BillItemPort } from '../ports/BillItemPort.js';",
      'export async function fillBillDerived(records: readonly BillRecord[], ports: { billItem: BillItemPort }): Promise<BillRecord[]> {',
      '  const items = await ports.billItem.listByBill(records.map(record => record.id).join(","));',
      '  const total = items.reduce((sum, row) => sum + row.amount, 0);',
      '  return records.map(record => ({ ...record, details: { total } }));',
      '}',
    ].join('\n'));
    write(`l1/${MODULE}/layer_1_external/adapters/BillAdapter.ts`, "import type { BillPort, BillRecord } from '../../layer_2_application/ports/BillPort.js';\nexport class BillAdapter implements BillPort { constructor(private readonly repo: unknown, private readonly ctx: unknown) {} async read_byId(id: string): Promise<BillRecord | null> { void this.repo; void this.ctx; return { id, details: {} }; } async listOpen(): Promise<BillRecord[]> { return [{ id: 'b1', details: {} }]; } async countOpen(): Promise<number> { return 1; } }\n");
    write(`l1/${MODULE}/layer_1_external/adapters/BillItemAdapter.ts`, "import type { BillItemPort, BillItemRecord } from '../../layer_2_application/ports/BillItemPort.js';\nexport class BillItemAdapter implements BillItemPort { constructor(private readonly repo: unknown, private readonly ctx: unknown) {} async listByBill(): Promise<BillItemRecord[]> { void this.repo; void this.ctx; return [{ id: 'i1', billId: 'b1', amount: 3 }, { id: 'i2', billId: 'b1', amount: 1 }]; } }\n");
    write(`l1/${MODULE}/layer_1_external/persistence/BillTable.ts`, "export const tableDefinition = { repositoryName: 'bill' } as const;\n");
    write(`l1/${MODULE}/layer_1_external/persistence/BillItemTable.ts`, "export const tableDefinition = { repositoryName: 'billItem' } as const;\n");
    const config = {
      compilerOptions: {
        strict: true, noEmit: true, target: 'ES2022', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, esModuleInterop: true, baseUrl: MLS,
        paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'], '/_102036_/*': ['mls-102036/*'], '/_102027_/*': ['mls-102027/*'], [`/_${PROJECT}_/*`]: [`${root}/*`] },
        typeRoots: [path.join(MLS, 'node_modules/@types')], types: ['node'],
      },
      include: [path.join(root, 'l1', MODULE, '**/*.ts')],
    };
    writeFileSync(path.join(root, 'tsconfig.json'), JSON.stringify(config));
    let errors = '';
    try { execFileSync(process.execPath, [path.join(MLS, 'node_modules/typescript/bin/tsc'), '-p', path.join(root, 'tsconfig.json'), '--pretty', 'false'], { stdio: 'pipe' }); } catch (error) {
      const failed = error as { stdout?: Buffer; stderr?: Buffer };
      errors = `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
    }
    assert.equal(errors, '', errors.slice(0, 3000));

    const { AppError } = await import('/_102034_/l1/server/layer_2_controllers/contracts.js');
    const modules: Record<string, Record<string, unknown>> = {
      '/_102034_/l1/server/layer_2_controllers/contracts.js': { AppError },
      '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js': { createMdmFacade: () => ({}) },
      '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js': { CacheRuntimeMemory: class {} },
      [`${base}/layer_1_external/persistence/BillTable.js`]: { tableDefinition: { repositoryName: 'bill' } },
      [`${base}/layer_1_external/persistence/BillItemTable.js`]: { tableDefinition: { repositoryName: 'billItem' } },
      [`${base}/layer_1_external/adapters/BillAdapter.js`]: { BillAdapter: class { constructor(public repo: unknown, public ctx: unknown) {} async read_byId(id: string) { return { id, details: {} }; } async listOpen() { return [{ id: 'b1', details: {} }]; } async countOpen() { return 1; } } },
      [`${base}/layer_1_external/adapters/BillItemAdapter.js`]: { BillItemAdapter: class { constructor(public repo: unknown, public ctx: unknown) {} async listByBill(ids: string) { calls.push(ids); return [{ id: 'i1', billId: 'b1', amount: 3 }, { id: 'i2', billId: 'b1', amount: 1 }]; } } },
      [`${base}/layer_2_application/derived/BillDerived.js`]: { fillBillDerived: async (records: Array<{ id: string; details: { total?: number } }>, ports: { billItem: { listByBill(ids: string): Promise<Array<{ amount: number }>> } }) => { const items = await ports.billItem.listByBill(records.map(record => record.id).join(',')); const total = items.reduce((sum, row) => sum + row.amount, 0); return records.map(record => ({ ...record, details: { total } })); } },
    };
    const js = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const exports: Record<string, unknown> = {};
    const require = (id: string): Record<string, unknown> => { const found = modules[id]; if (!found) throw new Error(`no stub for ${id}`); return found; };
    new Function('exports', 'require', js)(exports, require);
    const callRead = exports.callRead as (ctx: unknown, run: (input: unknown, ports: { bill: { read_byId(id: string): Promise<{ details: { total?: number } }> } }) => Promise<unknown>, input: unknown, fills?: readonly string[]) => Promise<unknown>;
    const ctx = { sessionContext: { person: { mdmId: 'p-1' }, activeCompanyId: 'c-1', actorScope: ['server'] }, data: { moduleData: { getTable: async () => ({}) } } };
    const cited = await callRead(ctx, async (_input, ports) => ports.bill.read_byId('b1'), {}, ['Bill']) as { details: { total?: number } };
    assert.equal(cited.details.total, 4);
    assert.deepEqual(calls, ['b1']);
    calls.length = 0;
    const plainRead = await callRead(ctx, async (_input, ports) => ports.bill.read_byId('b1'), {}) as { details: { total?: number } };
    assert.equal(plainRead.details.total, undefined);
    assert.deepEqual(calls, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/** Compiles the emitted assembly and loads it, the way a route calls projectOutput. */
async function loadProjectOutput(): Promise<(results: Record<string, unknown>, map: Readonly<Record<string, string>>) => Record<string, unknown>> {
  const text = emitAssembly(input());
  const root = mkdtempSync(path.join(tmpdir(), 'l1-assembly-fill-'));
  const base = `/_${PROJECT}_/l1/${MODULE}`;
  try {
    const write = (relative: string, body: string): void => { mkdirSync(path.dirname(path.join(root, relative)), { recursive: true }); writeFileSync(path.join(root, relative), body); };
    write(`l1/${MODULE}/layer_1_external/assembly.ts`, text);
    write(`l1/${MODULE}/layer_2_application/ports/Ports.ts`, "import type { BillPort } from './BillPort.js';\nimport type { BillItemPort } from './BillItemPort.js';\nexport interface SessionActor { mdmId: string | null; organization: string; roles: string[] }\nexport interface Ports { bill: BillPort; billItem: BillItemPort; events: Record<string, never>; transaction<T>(cb: (ports: Ports) => Promise<T>): Promise<T>; }\n");
    write(`l1/${MODULE}/layer_2_application/ports/BillPort.ts`, 'export interface BillRecord { id: string }\nexport interface BillPort { read_byId(id: string): Promise<BillRecord | null> }\n');
    write(`l1/${MODULE}/layer_2_application/ports/BillItemPort.ts`, 'export interface BillItemRecord { id: string }\nexport interface BillItemPort { listByBill(billId: string): Promise<BillItemRecord[]> }\n');
    write(`l1/${MODULE}/layer_1_external/adapters/BillAdapter.ts`, "import type { BillPort, BillRecord } from '../../layer_2_application/ports/BillPort.js';\nexport class BillAdapter implements BillPort { constructor(private readonly repo: unknown, private readonly ctx: unknown) {} async read_byId(id: string): Promise<BillRecord | null> { void this.repo; void this.ctx; return { id }; } }\n");
    write(`l1/${MODULE}/layer_1_external/adapters/BillItemAdapter.ts`, "import type { BillItemPort, BillItemRecord } from '../../layer_2_application/ports/BillItemPort.js';\nexport class BillItemAdapter implements BillItemPort { constructor(private readonly repo: unknown, private readonly ctx: unknown) {} async listByBill(): Promise<BillItemRecord[]> { void this.repo; void this.ctx; return []; } }\n");
    write(`l1/${MODULE}/layer_1_external/persistence/BillTable.ts`, "export const tableDefinition = { repositoryName: 'bill' } as const;\n");
    write(`l1/${MODULE}/layer_1_external/persistence/BillItemTable.ts`, "export const tableDefinition = { repositoryName: 'billItem' } as const;\n");
    const config = {
      compilerOptions: {
        strict: true, noEmit: true, target: 'ES2022', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, esModuleInterop: true, baseUrl: MLS,
        paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'], '/_102036_/*': ['mls-102036/*'], '/_102027_/*': ['mls-102027/*'], [`/_${PROJECT}_/*`]: [`${root}/*`] },
        typeRoots: [path.join(MLS, 'node_modules/@types')], types: ['node'],
      },
      include: [path.join(root, 'l1', MODULE, '**/*.ts')],
    };
    writeFileSync(path.join(root, 'tsconfig.json'), JSON.stringify(config));
    let errors = '';
    try { execFileSync(process.execPath, [path.join(MLS, 'node_modules/typescript/bin/tsc'), '-p', path.join(root, 'tsconfig.json'), '--pretty', 'false'], { stdio: 'pipe' }); } catch (error) {
      const failed = error as { stdout?: Buffer; stderr?: Buffer };
      errors = `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
    }
    assert.equal(errors, '', errors.slice(0, 3000));
    const { AppError } = await import('/_102034_/l1/server/layer_2_controllers/contracts.js');
    const modules: Record<string, Record<string, unknown>> = {
      '/_102034_/l1/server/layer_2_controllers/contracts.js': { AppError },
      '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js': { createMdmFacade: () => ({}) },
      '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js': { CacheRuntimeMemory: class {} },
      [`${base}/layer_1_external/persistence/BillTable.js`]: { tableDefinition: { repositoryName: 'bill' } },
      [`${base}/layer_1_external/persistence/BillItemTable.js`]: { tableDefinition: { repositoryName: 'billItem' } },
      [`${base}/layer_1_external/adapters/BillAdapter.js`]: { BillAdapter: class {} },
      [`${base}/layer_1_external/adapters/BillItemAdapter.js`]: { BillItemAdapter: class {} },
    };
    const js = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const exports: Record<string, unknown> = {};
    const require = (id: string): Record<string, unknown> => { const found = modules[id]; if (!found) throw new Error(`no stub for ${id}`); return found; };
    new Function('exports', 'require', js)(exports, require);
    return exports.projectOutput as (results: Record<string, unknown>, map: Readonly<Record<string, string>>) => Record<string, unknown>;
  } finally { rmSync(root, { recursive: true, force: true }); }
}

void test('d1_479 s10: an undefined leaf whose parent is {} on the source keeps that parent on the target', async () => {
  const projectOutput = await loadProjectOutput();
  const out = projectOutput(
    { read: { details: { group: {} } } },
    { 'details.group.leaf': 'read.details.group.leaf' },
  );
  assert.deepEqual(out, { details: { group: {} } });
});

void test('d1_479 s10: a missing parent stays off the target, and a list item keeps the parent of a missing leaf', async () => {
  const projectOutput = await loadProjectOutput();
  const absent = projectOutput(
    { read: { details: {} } },
    { 'details.group.leaf': 'read.details.group.leaf' },
  );
  assert.deepEqual(absent, {});
  const listed = projectOutput(
    { rows: [{ details: { group: {} } }] },
    { 'items[].details.group.leaf': 'rows[].details.group.leaf' },
  );
  assert.deepEqual(listed, { items: [{ details: { group: {} } }] });
});

void test('d1_497 s11c: transaction joins a context that is already open and otherwise opens one', async () => {
  const text = emitAssembly(input());
  assert.match(text, /export function actorOf\(ctx: RequestContext, roles: readonly string\[\]\): SessionActor/u);
  assert.doesNotMatch(text, /sessionActor:/u);
  assert.match(text, /openTx\.has\(ctx\)\) return cb\(face\)/u);
  assert.match(text, /txCtx\.mdm = createMdmFacade\(txCtx\)/u);
  const opens: string[] = [];
  const facades: string[] = [];
  const modules: Record<string, Record<string, unknown>> = {
    '/_102034_/l1/server/layer_2_controllers/contracts.js': { AppError: class AppError extends Error {} },
    '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js': { createMdmFacade: (ctx: { data: { tag: string } }) => { facades.push(ctx.data.tag); return { tag: ctx.data.tag }; } },
    '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js': { CacheRuntimeMemory: class {} },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/persistence/BillTable.js`]: { tableDefinition: { repositoryName: 'bill' } },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/persistence/BillItemTable.js`]: { tableDefinition: { repositoryName: 'billItem' } },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/BillAdapter.js`]: { BillAdapter: class { constructor(public repo: unknown) {} } },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/BillItemAdapter.js`]: { BillItemAdapter: class { constructor(public repo: unknown) {} } },
  };
  const js = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, unknown> = {};
  const require = (id: string): Record<string, unknown> => { const found = modules[id]; if (!found) throw new Error(`no stub for ${id}`); return found; };
  new Function('exports', 'require', js)(exports, require);
  interface Face { bill: { repo: unknown }; transaction<T>(cb: (ports: Face) => Promise<T>): Promise<T> }
  const callRead = exports.callRead as (ctx: unknown, run: (input: unknown, ports: Face) => Promise<unknown>, input: unknown) => Promise<unknown>;
  const sessionContext = { person: { mdmId: 'p-1' }, activeCompanyId: 'c-1', actorScope: ['server'] };
  const data = {
    tag: 'outer',
    moduleData: { getTable: async () => ({ marker: 'repo' }) },
    runInTransaction: async (callback: (runtime: { tag: string; moduleData: { getTable(): Promise<unknown> } }) => Promise<unknown>) => {
      opens.push('open');
      return callback({ tag: 'inner', moduleData: { getTable: async () => ({ marker: 'tx-repo' }) } });
    },
  };
  const seen = await callRead({ sessionContext, data }, async (_input, ports) => ports.transaction(async (inner) => {
    const again = await inner.transaction(async (same) => same.bill.repo);
    return { first: inner.bill.repo, again };
  }), {}) as { first: { marker: string }; again: { marker: string } };
  assert.deepEqual(opens, ['open']);
  assert.deepEqual(facades, ['inner']);
  assert.deepEqual(seen.first, { marker: 'tx-repo' });
  assert.deepEqual(seen.again, { marker: 'tx-repo' });
});

void test('d1_520 g1: a declared code leaves callRead and callWrite as the AppError of its category; the rest is untouched', async () => {
  const text = emitAssembly({
    ...input(),
    errors: [
      { code: 'versionMismatch', category: 'conflict', i18nKey: `${MODULE}.errors.versionMismatch` },
      { code: 'FORBIDDEN_ACTOR', category: 'forbidden', i18nKey: `${MODULE}.errors.FORBIDDEN_ACTOR` },
      { code: 'NOT_FOUND', category: 'notFound', i18nKey: `${MODULE}.errors.NOT_FOUND` },
      { code: 'INVALID_PERIODICITY', category: 'ruleViolation', i18nKey: `${MODULE}.errors.INVALID_PERIODICITY` },
      { code: 'l4Gap.price', category: 'unavailable', i18nKey: `${MODULE}.errors.l4Gap.price` },
    ],
  });
  assert.match(text, /const REFUSAL_STATUS = \{"notFound":404,"conflict":409,"forbidden":403,"ruleViolation":422,"unavailable":501\} as const;/u);
  const table = text.slice(text.indexOf('const DECLARED_ERRORS'), text.indexOf('};', text.indexOf('const DECLARED_ERRORS')));
  assert.deepEqual([...table.matchAll(/^  "([^"]+)":/gmu)].map(match => match[1]), ['FORBIDDEN_ACTOR', 'INVALID_PERIODICITY', 'l4Gap.price', 'NOT_FOUND', 'versionMismatch']);
  class AppError extends Error {
    constructor(public code: string, message: string, public status: number, public details?: unknown) { super(message); }
  }
  const modules: Record<string, Record<string, unknown>> = {
    '/_102034_/l1/server/layer_2_controllers/contracts.js': { AppError },
    '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js': { createMdmFacade: () => ({}) },
    '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js': { CacheRuntimeMemory: class {} },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/persistence/BillTable.js`]: { tableDefinition: { repositoryName: 'bill' } },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/persistence/BillItemTable.js`]: { tableDefinition: { repositoryName: 'billItem' } },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/BillAdapter.js`]: { BillAdapter: class {} },
    [`/_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/BillItemAdapter.js`]: { BillItemAdapter: class {} },
  };
  const js = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, unknown> = {};
  const require = (id: string): Record<string, unknown> => { const found = modules[id]; if (!found) throw new Error(`no stub for ${id}`); return found; };
  new Function('exports', 'require', js)(exports, require);
  type Run = (input: unknown, ports: unknown) => Promise<unknown>;
  const callRead = exports.callRead as (ctx: unknown, run: Run, input: unknown) => Promise<unknown>;
  const callWrite = exports.callWrite as (ctx: unknown, run: Run, input: unknown) => Promise<unknown>;
  const sessionContext = { person: { mdmId: 'p-1' }, activeCompanyId: 'c-1', actorScope: ['server'] };
  const events: string[] = [];
  const data = {
    tag: 'outer',
    moduleData: { getTable: async () => ({}) },
    runInTransaction: async (callback: (runtime: unknown) => Promise<unknown>) => {
      events.push('open');
      try { return await callback({ tag: 'inner', moduleData: { getTable: async () => ({}) } }); } catch (error) { events.push('rollback'); throw error; }
    },
  };
  const ctx = { sessionContext, data };
  const refuse = (code: unknown, message = 'Some message'): Run => async () => { throw Object.assign(new Error(message), { code }); };
  const caught = (promise: Promise<unknown>): Promise<unknown> => promise.then(() => null, (thrown: unknown) => thrown);

  for (const [code, status] of [['FORBIDDEN_ACTOR', 403], ['versionMismatch', 409], ['NOT_FOUND', 404], ['INVALID_PERIODICITY', 422], ['l4Gap.price', 501]] as const) {
    const error = await caught(callRead(ctx, refuse(code), {})) as AppError;
    assert.ok(error instanceof AppError, code);
    assert.deepEqual([error.status, error.code, error.message, error.details], [status, code, 'Some message', { i18nKey: `${MODULE}.errors.${code}` }]);
  }

  const own = new AppError('OWN', 'own', 400);
  assert.equal(await caught(callRead(ctx, async () => { throw own; }, {})), own);
  const undeclared = Object.assign(new Error('odd'), { code: 'NOT_DECLARED' });
  assert.equal(await caught(callRead(ctx, async () => { throw undeclared; }, {})), undeclared);
  const inherited = Object.assign(new Error('odd'), { code: 'toString' });
  assert.equal(await caught(callRead(ctx, async () => { throw inherited; }, {})), inherited);
  const noCode = new Error('plain');
  assert.equal(await caught(callRead(ctx, async () => { throw noCode; }, {})), noCode);

  events.length = 0;
  const written = await caught(callWrite(ctx, refuse('versionMismatch', 'Stale version'), {})) as AppError;
  assert.deepEqual(events, ['open', 'rollback']);
  assert.ok(written instanceof AppError);
  assert.deepEqual([written.status, written.code, written.message], [409, 'versionMismatch', 'Stale version']);

  assert.equal(await callRead(ctx, async () => 'ok', {}), 'ok');
  assert.equal(await callWrite(ctx, async () => 'done', {}), 'done');
});

void test('d1_520 g1: a module that declares no error emits an empty table and every error stays as it is', () => {
  assert.match(emitAssembly(input()), /const DECLARED_ERRORS: Readonly<Record<string, DeclaredError>> = \{\};/u);
});
