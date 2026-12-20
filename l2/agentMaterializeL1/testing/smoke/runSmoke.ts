/// <mls fileReference="_102021_/l2/agentMaterializeL1/testing/smoke/runSmoke.ts" enhancement="_blank"/>

// d1_321 (parte B, tempo 1): runs the plan of the smoke in a child process, on a copy of the module (a `git archive` of it), with the memory runtime of the platform,
// the real controllers, requests, usecases and adapters, and every connection gateway answered by a stub made from the catalog types. Then checks each answer against the
// type of the contract. REPORT ONLY: nothing here enters `complete` or the checks of the materialization, and nothing is written outside `workDir`.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { installConnectionShim, installMemoryPort } from '/_102021_/l2/agentMaterializeL1/testing/smoke/smokePort.js';
import { declaredGapOf, seedEntitiesOf, withDeclaredGap } from '/_102021_/l2/agentMaterializeL1/helpers/m12Smoke.js';
import { layoutOf } from '/_102021_/l2/agentMaterializeL1/testing/smoke/smokeLayout.js';
import { planSmoke, seedDeclarationOf, type SmokePlan } from '/_102021_/l2/agentMaterializeL1/testing/smoke/smokePlan.js';
import { conformsTo, typeNodeOf, typeTableOf } from '/_102021_/l2/agentMaterializeL1/testing/smoke/typeModel.js';

export interface SmokeCaseResult {
  route: string;
  pass: 'happy' | 'failure';
  kind: string;
  /** d1_330: which way an arrival with a union input was called ('' or absent when one). */
  variant?: string;
  /** `ok`: the route answered; `refused`: a 4xx the route chose; `error`: an exception that is not an AppError; `failed`: a 5xx or a 501; `skipped`: the case could not be built (a gateway answer of an unresolved type), or it is a 5xx that depends on a gap the seeds declare (`gap`). */
  verdict: 'ok' | 'refused' | 'error' | 'failed' | 'skipped';
  status: number | null;
  code: string | null;
  message: string | null;
  /** Problems of the output against the contract type (empty for a refusal). */
  conforms: string[];
  /** d1_396: the gap the seeds declare that this case depends on; the case is `skipped` with it instead of `failed`. */
  gap?: { code: string; owner: string };
  output: unknown;
  /** d1_336: the stack of an exception or of a 5xx. */
  stack?: string | null;
  /** d1_336, arrivals: the same message delivered a second time on the same store (a retry of the sender). */
  second?: { verdict: string; status: number | null; code: string | null; message: string | null; stack?: string | null } | null;
  /** d1_336, arrivals: calls made to each gateway method, after the first and after the second delivery. */
  calls?: Record<string, number[]>;
  /** d1_336, arrivals: what the occurrence port was asked, and the rows of each repository of the module before, after the first and after the second delivery. */
  port?: string[];
  rows?: Record<string, number[]>;
  /** d1_336: the last row written to each repository that changed (what the process left). */
  written?: Record<string, unknown[]>;
  /** d1_336, scenarios: the steps that left the store in the state, and what each answered. */
  setup?: Array<{ route: string; verdict: string; status: number | null; code: string | null; message: string }>;
  /** d1_336: what the adapter or the engine threw below the gateway (the platform caller turns it into `unavailable`), with the stack. */
  thrown?: Array<{ connection: string; operation: string; stack: string }>;
}

export interface SmokeReport {
  module: string;
  routes: number;
  executed: number;
  results: SmokeCaseResult[];
  raw: string;
  seconds: number;
  /** d1_336: the processes of the module ran on the occurrence port in memory (the engine of the copy was replaced). */
  memoryPort?: boolean;
  /** d1_336: the gateways of the systems the module declares ran through its real adapter (failure pass). */
  connectionShim?: boolean;
}

const REGISTER = `import { readdirSync, statSync, existsSync } from 'node:fs';
import Module, { register } from 'node:module';
import path from 'node:path';
const root = process.env.SMOKE_BASE;
const prefixes = {};
for (const entry of readdirSync(root)) {
  if (!entry.startsWith('mls-') || !statSync(path.join(root, entry)).isDirectory()) continue;
  prefixes['/_' + entry.slice(4) + '_'] = path.join(root, entry);
}
prefixes['/_' + process.env.SMOKE_PROJECT + '_'] = process.env.SMOKE_TREE;
function candidates(base, rel) {
  const full = path.join(base, rel);
  const out = new Set([full]);
  if (rel.endsWith('.js')) out.add(path.join(base, rel.replace(/\\.js$/, '.ts')));
  if (!path.extname(rel)) { out.add(full + '.ts'); out.add(full + '.js'); out.add(path.join(full, 'index.ts')); }
  return [...out];
}
const original = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  for (const [prefix, base] of Object.entries(prefixes)) {
    if (!request.startsWith(prefix + '/')) continue;
    for (const candidate of candidates(base, request.slice(prefix.length + 1))) if (existsSync(candidate)) return candidate;
  }
  return original.call(this, request, parent, isMain, options);
};
register(new URL('./hooks.mjs', import.meta.url), import.meta.url);
`;

const HOOKS = `import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.env.SMOKE_BASE;
const prefixes = {};
for (const entry of readdirSync(root)) {
  if (!entry.startsWith('mls-') || !statSync(path.join(root, entry)).isDirectory()) continue;
  prefixes['/_' + entry.slice(4) + '_'] = path.join(root, entry);
}
prefixes['/_' + process.env.SMOKE_PROJECT + '_'] = process.env.SMOKE_TREE;
function candidates(base, rel) {
  const full = path.join(base, rel);
  const out = new Set([full]);
  if (rel.endsWith('.js')) out.add(path.join(base, rel.replace(/\\.js$/, '.ts')));
  if (!path.extname(rel)) { out.add(full + '.ts'); out.add(full + '.js'); out.add(path.join(full, 'index.ts')); }
  return [...out];
}
export async function resolve(specifier, context, nextResolve) {
  for (const [prefix, base] of Object.entries(prefixes)) {
    if (!specifier.startsWith(prefix + '/')) continue;
    for (const candidate of candidates(base, specifier.slice(prefix.length + 1))) if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
  }
  return nextResolve(specifier, context);
}
`;

export function runnerSource(project: number, module: string, controllers: readonly string[], parts: { register: boolean; seeds: boolean; outbound: boolean; controllersDir?: string; seedsImport?: string; registerImport?: string; outboundImport?: string; requireSeed?: boolean }): string {
  const controllersDir = parts.controllersDir ?? 'layer_1_external/adapters/http/controllers';
  const seedsImport = parts.seedsImport ?? 'layer_1_external/adapters/persistence/seeds.js';
  const registerImport = parts.registerImport ?? 'layer_1_external/adapters/persistence/registerRepositories.js';
  const outboundImport = parts.outboundImport ?? 'layer_1_external/adapters/integration/outbound.js';
  const imports = controllers.map((name, index) => `import { routes as routes${index} } from '/_${project}_/l1/${module}/${controllersDir}/${name}.js';`).join('\n');
  const seedGuard = parts.requireSeed ? `
function seedMiss(value, datasets, at) {
  const specs = [];
  const walk = item => {
    if (typeof item === 'string') { const found = /^<seed:(.+)>$/.exec(item); if (found) specs.push(found[1]); return; }
    if (Array.isArray(item)) { item.forEach(walk); return; }
    if (item && typeof item === 'object') Object.values(item).forEach(walk);
  };
  walk(value);
  const missing = [];
  for (const spec of specs) {
    const field = spec.split('.')[1];
    const rows = setOf(spec, datasets)?.rows ?? [];
    const row = rows.length ? rows[Math.min(at, Math.max(rows.length - 1, 0))] : undefined;
    if (!row || row[field] === undefined) missing.push(spec.split('.')[0]);
  }
  return [...new Set(missing)];
}
` : '';
  const seedCheck = parts.requireSeed ? `
    const missed = seedMiss(item.input, datasets, at).concat(item.hookSeed ? seedMiss('<seed:' + item.hookSeed + '>', datasets, at) : []);
    if (missed.length) return { verdict: 'skipped', status: null, code: 'NO_SEED', message: 'no seed row for ' + missed.join(', '), stack: null, output: null, gap: { code: 'NO_SEED', owner: ${JSON.stringify(module)} } };
` : '';
  return `import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
${parts.outbound ? `import * as outbound from '/_${project}_/l1/${module}/${outboundImport}';` : 'const outbound = {};'}
import { createRequestContext } from '/_102034_/l1/server/layer_2_controllers/execBff.js';
import { createMemoryDataRuntime } from '/_102034_/l1/mdm/layer_1_external/data/memory/MdmDataRuntimeMemory.js';
import { registerRepository, resolveRepository } from '/_102034_/l1/server/layer_2_application/repositoryRegistry.js';
import { runAsCallerModule } from '/_102034_/l1/server/layer_1_external/connections/callerModule.js';
import { resetOnceMemory } from '/_102034_/l1/server/layer_1_external/connections/cm/once.js';
import { getSharedDataRuntime, resetSharedDataRuntime } from '/_102034_/l1/mdm/layer_1_external/data/runtimeFactory.js';
${parts.register ? `import '/_${project}_/l1/${module}/${registerImport}';` : ''}
${imports}
${parts.seeds ? `import * as seeds from '/_${project}_/l1/${module}/${seedsImport}';` : 'const seeds = {};'}
import { readFileSync } from 'node:fs';

const ROUTES = [${controllers.map((_, index) => `...routes${index}`).join(', ')}];

function seedRows() {
  const datasets = [];
  for (const value of Object.values(seeds)) if (value && typeof value === 'object' && typeof value.seedFor === 'string' && Array.isArray(value.rows)) datasets.push(value);
  return datasets;
}

// d1_366: the seed of a table of the module is addressed by its repository name (d1_365: the module in front, unless the table id already starts with it): the same rule as emitPersistence.repositoryNameOf.
function repositoryNameOf(moduleName, tableId) {
  if (!moduleName || !tableId) return tableId;
  const own = tableId.startsWith(moduleName) && (tableId.length === moduleName.length || /[A-Z0-9]/u.test(tableId.charAt(moduleName.length)));
  return own ? tableId : moduleName + tableId.charAt(0).toUpperCase() + tableId.slice(1);
}

function setOf(spec, datasets) {
  const [entity] = spec.split('.');
  const wanted = entity.charAt(0).toLowerCase() + entity.slice(1);
  const named = repositoryNameOf(${JSON.stringify(module)}, wanted);
  return datasets.find(item => item.seedFor === wanted) ?? datasets.find(item => item.seedFor === named) ?? datasets.find(item => item.seedFor.toLowerCase() === entity.toLowerCase());
}

function resolveSeed(spec, datasets, at = 0) {
  const field = spec.split('.')[1];
  const rows = setOf(spec, datasets)?.rows ?? [];
  const row = rows[Math.min(at, rows.length - 1)];
  return row && row[field] !== undefined ? row[field] : 'sample';
}

function bind(value, datasets, at = 0) {
  if (typeof value === 'string') { const m = /^<seed:(.+)>$/.exec(value); return m ? resolveSeed(m[1], datasets, at) : value; }
  if (Array.isArray(value)) return value.map(item => bind(item, datasets, at));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, bind(item, datasets, at)]));
  return value;
}
${seedGuard}
const calls = {};
function stubFor(gateway, pass) {
  const stub = {};
  for (const method of gateway.methods) {
    stub[method.name] = async () => {
      calls[gateway.name + '.' + method.name] = (calls[gateway.name + '.' + method.name] ?? 0) + 1;
      if (method.unresolved) { const skip = new Error('smoke: the output type of ' + method.name + ' is not declared in the catalog files'); skip.name = 'SmokeUnresolved'; throw skip; }
      if (pass === 'failure') {
        if (method.failure === null) throw new AppError('unavailable', 'smoke: the outside system is unavailable', 503);
        return JSON.parse(JSON.stringify(method.failure));
      }
      return JSON.parse(JSON.stringify(method.success));
    };
  }
  return stub;
}

// A gateway of a system the module declares runs for real (its gateway, the connection shim and its adapter, on an HTTP 401 with a body) in the failure pass; every other is a stub.
function useGateways(plan, pass) {
  const own = () => {
    for (const gateway of plan.gateways) {
      // d1_347 s2: with the cm of the script the bridge of the module to the cm is the module's own ('createCmGateway', registered by its composition root): 'callConnection' reaches the script.
      if (globalThis.__cmBench && gateway.name === 'CmGateway') continue;
      const factory = gateway.real && pass === 'failure' ? outbound['create' + gateway.name] : undefined;
      registerRepository(gateway.name, factory ? ctx => factory(ctx) : () => stubFor(gateway, pass), { module: plan.module });
    }
  };
  // d1_341: the registry of the platform is global by name, the last registration wins. The other modules of the app register their bridges too (stubs with the methods of THEIR catalog), before or after this one.
  const others = () => {
    for (const neighbour of plan.neighbours ?? []) for (const gateway of neighbour.gateways) if (!(globalThis.__cmBench && gateway.name === 'CmGateway')) registerRepository(gateway.name, () => stubFor(gateway, pass), { module: neighbour.module });
  };
  if (plan.neighboursFirst) { others(); own(); } else { own(); others(); }
}

// The memory store does not check what the database checks. A column of the table that is not nullable and has no default refuses a row that has no value for it (an absent key or a null):
// the check is made here, on every insert, upsert and update, with the definition of the table of the module (listTables). The platform does not change.
function withNotNull(runtime) {
  const moduleData = runtime.moduleData;
  const original = moduleData.getTable.bind(moduleData);
  let tables;
  moduleData.getTable = async name => {
    const repository = await original(name);
    tables = tables ?? await moduleData.listTables();
    const definition = tables.find(item => item.repositoryName === name || item.tableName === name);
    if (!definition) return repository;
    // The type of the column too (d1_340): a time that is not a date, a number that is not one, a boolean that is not one, a uuid that is not one: the database refuses them ("invalid input syntax").
    const badType = (column, value) => {
      const type = String(column.postgresType ?? '').toLowerCase();
      if (/timestamp|date/.test(type)) return value instanceof Date || (typeof value === 'string' && value !== '' && !Number.isNaN(Date.parse(value))) ? '' : 'timestamp with time zone';
      if (/int|numeric|decimal|real|double|float/.test(type)) return typeof value === 'number' || (typeof value === 'string' && /^-?\\d+(\\.\\d+)?$/.test(value)) ? '' : type;
      if (type === 'boolean') return typeof value === 'boolean' ? '' : 'boolean';
      if (type === 'uuid') return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(value) ? '' : 'uuid';
      return '';
    };
    const refuse = (record, mode) => {
      for (const column of definition.columns) {
        if (mode === 'patch' && !(column.name in record)) continue;
        const value = record[column.name];
        if (value !== undefined && value !== null) {
          const wrong = badType(column, value);
          if (wrong) throw Object.assign(new Error('invalid input syntax for type ' + wrong + ': ' + JSON.stringify(String(value))), { code: wrong === 'timestamp with time zone' ? '22007' : '22P02' });
        }
        if (column.nullable || column.defaultSql !== undefined) continue;
        if (record[column.name] === undefined || record[column.name] === null) throw Object.assign(new Error('null value in column "' + column.name + '" of relation "' + definition.tableName + '" violates not-null constraint'), { code: '23502' });
      }
    };
    return new Proxy(repository, {
      get(target, property) {
        const value = target[property];
        if (typeof value !== 'function') return value;
        if (property === 'insert' || property === 'upsert') return async input => { refuse(input.record, 'row'); return value.call(target, input); };
        if (property === 'update') return async input => { refuse(input.patch ?? {}, 'patch'); return value.call(target, input); };
        return value.bind(target);
      },
    });
  };
  return runtime;
}

function resetShim() {
  for (const key of Object.keys(globalThis.__smokeHttp ?? {})) delete globalThis.__smokeHttp[key];
  if (globalThis.__smokeThrown) globalThis.__smokeThrown.length = 0;
}

// d1_347 s2: with the cm of the script, the data of a case is the shared runtime of the platform (what 'connectionServe' runs on), one per case; the same checks of the memory store apply on top.
function newRuntime() {
  // d1_347 s7: once keeps its answers in memory when there is no Postgres, and the memory outlives the case: the answer of an earlier case (same scope and key) would come back for the next one.
  if (globalThis.__cmBench) { resetSharedDataRuntime(); resetOnceMemory(); return withNotNull(getSharedDataRuntime()); }
  return withNotNull(createMemoryDataRuntime({ sandbox: true }));
}

// The cm of the script answers what the catalog says for the operations the module calls (the same answers the stub gave): success in the happy pass, the failure member (or 'unavailable') in the failure pass.
function cmScript(plan) {
  const script = {};
  const gateway = plan.gateways.find(item => item.name === 'CmGateway');
  for (const method of gateway?.methods ?? []) {
    script[method.name] = async () => {
      calls['CmGateway.' + method.name] = (calls['CmGateway.' + method.name] ?? 0) + 1;
      if (method.unresolved) { globalThis.__smokeUnresolved = method.name; return { ok: false, code: 'unavailable', message: 'smoke: the output type of ' + method.name + ' is not declared in the catalog files' }; }
      if (globalThis.__smokePass === 'failure') return method.failure === null ? { ok: false, code: 'unavailable', message: 'smoke: the outside system is unavailable' } : JSON.parse(JSON.stringify(method.failure));
      return { ok: true, output: JSON.parse(JSON.stringify(method.success)) };
    };
  }
  return script;
}

// An arrival of the cm reaches the route the way the cm reaches it: 'bench.serve' -> the real 'connectionServe' (index of the release, authorize, serveCm, transaction).
// 'connectionServe' answers a refusal with its code, and EVERY failure of the route as 'unavailable'; the cause only reaches the log (the line of the connection, and the line of the monitor with the stack
// and the same request id). The smoke reads that log while the route runs, so an exception stays an 'error' with its stack, a 5xx a 'failed' with its cause, and a type the catalog does not declare 'skipped'.
async function serveFromCm(item, ctx, datasets, at) {
  const connection = ctx.requestMeta?.connection ?? {};
  const lines = [];
  const original = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const level of Object.keys(original)) console[level] = (...args) => { lines.push(args.map(part => (typeof part === 'string' ? part : String(part?.stack ?? part))).join(' ')); };
  globalThis.__smokeUnresolved = false;
  let answered;
  try {
    answered = await globalThis.__cmBench.serve(item.operation, bind(item.input, datasets, at), { organizationId: 'org-bench', ...(connection.context ?? {}) }, { idempotencyKey: connection.idempotencyKey });
  } finally {
    for (const [level, fn] of Object.entries(original)) console[level] = fn;
  }
  if (answered.ok) return { verdict: 'ok', status: 200, code: null, message: null, stack: null, output: answered.output ?? null };
  if (answered.code !== 'unavailable') return { verdict: 'refused', status: 422, code: answered.code, message: String(answered.message ?? '').slice(0, 300), stack: null, output: null };
  if (globalThis.__smokeUnresolved) return { verdict: 'skipped', status: null, code: 'ERROR', message: 'smoke: the output type of ' + globalThis.__smokeUnresolved + ' is not declared in the catalog files', stack: null, output: null };
  const log = lines.join('\\n');
  const threw = /exec threw requestId=\\S+: ([\\s\\S]*)/u.exec(log);
  const status = /status=(\\d{3})\\s+error=(\\S+)\\s+(?:requestId=\\S+\\s+)?message=("(?:[^"\\\\]|\\\\.)*")/u.exec(log);
  if (threw) return { verdict: 'error', status: null, code: 'ERROR', message: String(threw[1]).split('\\n')[0].slice(0, 300), stack: String(threw[1]).slice(0, 4000), output: null };
  if (status) {
    const code = status[2];
    const cause = JSON.parse(status[3]);
    // An exception that is not an AppError reaches the border as INTERNAL_ERROR (execBff): that is an exception, an 'error'; its stack is not in the log of the border, so the call is repeated on the route itself, once, only to read it.
    // An AppError 5xx the route chose has its own code: that one is 'failed' with its cause.
    return code === 'INTERNAL_ERROR'
      ? { verdict: 'error', status: Number(status[1]), code, message: String(cause).slice(0, 300), stack: log.slice(0, 4000), output: null }
      : { verdict: 'failed', status: Number(status[1]), code, message: String(cause).slice(0, 300), stack: null, output: null };
  }
  return { verdict: 'failed', status: 503, code: 'unavailable', message: String(answered.message ?? '').slice(0, 300), stack: log ? log.slice(0, 4000) : null, output: null };
}

// The people the smoke puts, each linked to a user of the cm so a call that names one of them is not 'unlinked': the person of the session, the people of the seeds, the text the catalog samples use for a user of the cm
// ('sample'), and any MDM id a route meets (linked when first asked, so the way back works for it too).
function peopleOfSmoke(datasets) {
  // The first person of the seeds is the one the catalog samples name ('sample'): an answer of the cm that carries it reaches the module as a person the MDM has. The person of the session is another one.
  const known = {};
  const seeded = [];
  for (const set of datasets) if (set.seedFor === 'mdmEntityIndex') for (const row of set.rows) if (typeof row.mdmId === 'string' && row.subtype === 'Person') seeded.push(row.mdmId);
  if (seeded.length > 0) known[seeded[0]] = 'sample';
  known['00000000-0000-4000-8000-000000000001'] = 'cm-user-smoke';
  known.sample = 'sample';
  let n = 0;
  for (const set of datasets) if (set.seedFor === 'mdmEntityIndex') for (const row of set.rows) if (typeof row.mdmId === 'string' && !(row.mdmId in known)) { n += 1; known[row.mdmId] = 'cm-user-' + n; }
  return new Proxy(known, {
    get(target, key) {
      if (typeof key === 'string' && !(key in target) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(key)) target[key] = 'cm-' + key;
      return target[key];
    },
  });
}

let counter = 0;

function describe(error) {
  // d1_383: the AppError of the platform keeps its HTTP status in statusCode; status stays for an error that carries only it.
  const status = typeof error?.statusCode === 'number' ? error.statusCode : typeof error?.status === 'number' ? error.status : null;
  const skippedCase = error?.name === 'SmokeUnresolved' || String(error?.cause?.name ?? '') === 'SmokeUnresolved';
  // A database error (SQLSTATE, five digits) is not a decision of the route: it is an exception, with its stack.
  const isApp = error instanceof AppError || (typeof error?.code === 'string' && !/^[0-9][0-9A-Z]{4}$/.test(error.code));
  const verdict = skippedCase ? 'skipped' : isApp ? (status !== null && status >= 500 ? 'failed' : 'refused') : 'error';
  return { verdict, status, code: error?.code ?? 'ERROR', message: String(error?.message ?? error).slice(0, 300), stack: verdict === 'refused' || verdict === 'skipped' ? null : String(error?.stack ?? error).slice(0, 4000) };
}

async function call(route, item, ctx, datasets, session, at) {
  globalThis.__smokeUnresolved = false;
${seedCheck}  try {
    if (globalThis.__cmBench && item.arrival && item.connection === 'cm' && item.operation) {
      const out = await serveFromCm(item, ctx, datasets, at);
      if (out.verdict === 'error' && route) {
        try { await runAsCallerModule(globalThis.__smokeModule, () => route.handler({ request: { routine: item.route, params: bind(item.input, datasets, at), meta: { source: 'test', session } }, ctx })); }
        catch (thrown) { if (!(thrown instanceof AppError) && thrown?.stack) out.stack = String(thrown.stack).slice(0, 4000); }
      }
      return out;
    }
    // d1_341: as the platform runs a route (execBff): the code of the module that owns it, so a port registered by the module resolves to the module's own.
    const response = await runAsCallerModule(globalThis.__smokeModule, () => route.handler({ request: { routine: item.route, params: bind(item.input, datasets, at), meta: { source: 'test', session } }, ctx }));
    return { verdict: response && response.ok === false ? 'refused' : 'ok', status: response?.status ?? 200, code: null, message: null, stack: null, output: response && response.ok === false ? null : response?.data ?? null };
  } catch (error) {
    if (globalThis.__smokeUnresolved) { const method = globalThis.__smokeUnresolved; globalThis.__smokeUnresolved = false; return { verdict: 'skipped', status: null, code: 'ERROR', message: 'smoke: the output type of ' + method + ' is not declared in the catalog files', stack: null, output: null }; }
    const described = describe(error);
    // d1_383: in the failure pass the outside system is down on purpose, and a route that passes on a 5xx after it called that system does what the rule asks (the error of the outside goes to the route as it reports). A 5xx with no call to the system is the route's own: it stays failed.
    if (described.verdict === 'failed' && globalThis.__smokePass === 'failure' && Object.keys(calls).length > 0) return { ...described, verdict: 'refused', stack: null, output: null };
    return { ...described, output: null };
  }
}

let lastRows = {};
async function rowCounts(plan, ctx) {
  const out = {};
  lastRows = {};
  for (const name of plan.repositories ?? []) {
    try { const rows = await runAsCallerModule(globalThis.__smokeModule, () => resolveRepository(ctx, name).list({})); out[name] = Array.isArray(rows) ? rows.length : -1; if (Array.isArray(rows)) lastRows[name] = rows.slice(-2); } catch { out[name] = -1; }
  }
  return out;
}

async function main() {
  const plan = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  globalThis.__smokeModule = plan.module;
  const datasets = seedRows();
  if (plan.cmEdge) {
    const { installCmBench } = await import('/_102034_/l1/server/layer_1_external/connections/cm/cmBench.js');
    globalThis.__cmBench = installCmBench(String(process.env.SMOKE_PROJECT), cmScript(plan), { projectRoot: process.env.SMOKE_TREE, people: peopleOfSmoke(datasets) });
  }
  // An arrival is run once per stored row of the entity it points at (an open conversation and a blocked one answer differently); the other cases on the first row.
  const rowsOf = item => {
    if (!item.arrival) return 1;
    const specs = [...JSON.stringify(item.input).matchAll(/<seed:([^>]+)>/g)].map(match => match[1]).concat(item.hookSeed ? [item.hookSeed] : []);
    return Math.min(4, Math.max(1, ...specs.map(spec => setOf(spec, datasets)?.rows?.length ?? 1)));
  };
  for (const pass of ['happy', 'failure']) {
    globalThis.__smokePass = pass;
    for (const base of plan.routes) {
      const route = ROUTES.find(candidate => candidate.key === base.route);
      if (!route) { process.stdout.write('RESULT ' + JSON.stringify({ route: base.route, pass, kind: base.kind, variant: base.variant ?? null, verdict: 'error', status: null, code: 'NO_HANDLER', message: 'no controller route', output: null }) + '\\n'); continue; }
      const rows = rowsOf(base);
      for (let at = 0; at < rows; at += 1) {
        const item = rows > 1 ? { ...base, variant: (base.variant ? base.variant + ' ' : '') + '@row' + at } : base;
        useGateways(plan, pass);
        for (const key of Object.keys(calls)) delete calls[key];
        resetShim();
        globalThis.__smokePort?.reset();
        const scope = item.actor ? [plan.module + ':' + item.actor] : [];
        const person = { mdmId: '00000000-0000-4000-8000-000000000001', name: 'Smoke Person' };
        const session = { actorId: item.actor || undefined, actorScope: scope, actorSession: { actorId: item.actor || undefined, scope }, person, organizationId: '00000000-0000-4000-8000-0000000000aa', activeCompanyId: '00000000-0000-4000-8000-0000000000bb' };
        const ctx = createRequestContext(newRuntime(), { sandbox: true, sessionContext: session, moduleId: plan.module });
        // An arrival comes through the message path: the process reads the identity of the arrival, and the parameter of the delivery address, from the meta of the request.
        if (item.arrival) {
          counter += 1;
          const context = item.hookSeed ? { hookParams: { smoke: bind('<seed:' + item.hookSeed + '>', datasets, at) } } : {};
          ctx.requestMeta = { requestId: 'smoke-' + counter, source: 'message', connection: { idempotencyKey: 'smoke-' + counter, context } };
        }
        const before = item.arrival ? await rowCounts(plan, ctx) : null;
        const first = await call(route, item, ctx, datasets, session, at);
        let line = { route: item.route, pass, kind: item.kind, variant: item.variant ?? null, ...first };
        if (item.arrival) {
          const afterFirst = { ...calls, ...Object.fromEntries(Object.entries(globalThis.__smokeHttp ?? {}).map(([name, count]) => ['http.' + name, count])) };
          const rowsFirst = await rowCounts(plan, ctx);
          // The sender retries the same message (same idempotency key) on the same store: what the process does the second time.
          const second = await call(route, item, ctx, datasets, session, at);
          const rowsSecond = await rowCounts(plan, ctx);
          const callsNow = { ...calls, ...Object.fromEntries(Object.entries(globalThis.__smokeHttp ?? {}).map(([name, count]) => ['http.' + name, count])) };
          const names = [...new Set([...Object.keys(afterFirst), ...Object.keys(callsNow)])];
          line = { ...line, second: { verdict: second.verdict, status: second.status, code: second.code, message: second.message, stack: second.stack }, calls: Object.fromEntries(names.map(name => [name, [afterFirst[name] ?? 0, callsNow[name] ?? 0]])), thrown: [...(globalThis.__smokeThrown ?? [])], port: globalThis.__smokePort?.log() ?? [], rows: Object.fromEntries(Object.keys(rowsSecond).map(name => [name, [before?.[name] ?? 0, rowsFirst[name], rowsSecond[name]]])), written: Object.fromEntries(Object.entries(lastRows).filter(([name]) => rowsSecond[name] !== (before?.[name] ?? 0)).map(([name, rows]) => [name, JSON.parse(JSON.stringify(rows)).slice(-1)])) };
        }
        process.stdout.write('RESULT ' + JSON.stringify(line) + '\\n');
      }
    }
  }
  // Scenarios (d1_336): steps by the routes of the module that leave the store in a state, then the arrival, twice, as above.
  for (const pass of ['happy', 'failure']) {
    globalThis.__smokePass = pass;
    for (const scenario of plan.scenarios ?? []) {
      const base = plan.routes.find(item => item.arrival && item.route === scenario.arrival.route && (!scenario.arrival.variant || (item.variant ?? '') === scenario.arrival.variant) && (!scenario.arrival.variantIncludes || (item.variant ?? '').includes(scenario.arrival.variantIncludes)));
      const route = base && ROUTES.find(candidate => candidate.key === base.route);
      const label = (base?.variant ? base.variant + ' ' : '') + '[scenario:' + scenario.id + ']';
      if (!base || !route) { process.stdout.write('RESULT ' + JSON.stringify({ route: scenario.arrival.route, pass, kind: 'arrival', variant: label, verdict: 'error', status: null, code: 'SCENARIO_NOT_PLANNED', message: 'the arrival of the scenario is not in the plan', output: null }) + '\\n'); continue; }
      const at = scenario.row ?? 0;
      useGateways(plan, pass);
      for (const key of Object.keys(calls)) delete calls[key];
      resetShim();
      globalThis.__smokePort?.reset();
      const person = { mdmId: '00000000-0000-4000-8000-000000000001', name: 'Smoke Person' };
      const sessionOf = actor => { const scope = actor ? [plan.module + ':' + actor] : []; return { actorId: actor || undefined, actorScope: scope, actorSession: { actorId: actor || undefined, scope }, person, organizationId: '00000000-0000-4000-8000-0000000000aa', activeCompanyId: '00000000-0000-4000-8000-0000000000bb' }; };
      const runtime = newRuntime();
      const ctx = createRequestContext(runtime, { sandbox: true, sessionContext: sessionOf(''), moduleId: plan.module });
      const setup = [];
      for (const step of scenario.steps ?? []) {
        const stepRoute = ROUTES.find(candidate => candidate.key === step.route);
        const planned = plan.routes.find(item => item.route === step.route);
        const stepCtx = createRequestContext(runtime, { sandbox: true, sessionContext: sessionOf(planned?.actor ?? ''), moduleId: plan.module });
        const outcome = stepRoute ? await call(stepRoute, { route: step.route, input: step.input }, stepCtx, datasets, sessionOf(planned?.actor ?? ''), at) : { verdict: 'error', code: 'NO_HANDLER', message: 'no controller route', stack: null };
        setup.push({ route: step.route, verdict: outcome.verdict, status: outcome.status ?? null, code: outcome.code ?? null, message: (outcome.message ?? '').slice(0, 160) });
      }
      counter += 1;
      const context = base.hookSeed ? { hookParams: { smoke: bind('<seed:' + base.hookSeed + '>', datasets, at) } } : {};
      ctx.requestMeta = { requestId: 'smoke-' + counter, source: 'message', connection: { idempotencyKey: 'smoke-' + counter, context } };
      const session = sessionOf('');
      const before = await rowCounts(plan, ctx);
      const first = await call(route, base, ctx, datasets, session, at);
      const afterFirst = { ...calls, ...Object.fromEntries(Object.entries(globalThis.__smokeHttp ?? {}).map(([name, count]) => ['http.' + name, count])) };
      const rowsFirst = await rowCounts(plan, ctx);
      const second = await call(route, base, ctx, datasets, session, at);
      const rowsSecond = await rowCounts(plan, ctx);
      const callsNow = { ...calls, ...Object.fromEntries(Object.entries(globalThis.__smokeHttp ?? {}).map(([name, count]) => ['http.' + name, count])) };
      const names = [...new Set([...Object.keys(afterFirst), ...Object.keys(callsNow)])];
      process.stdout.write('RESULT ' + JSON.stringify({ route: base.route, pass, kind: 'arrival', variant: label, ...first, setup, second: { verdict: second.verdict, status: second.status, code: second.code, message: second.message, stack: second.stack }, calls: Object.fromEntries(names.map(name => [name, [afterFirst[name] ?? 0, callsNow[name] ?? 0]])), thrown: [...(globalThis.__smokeThrown ?? [])], port: globalThis.__smokePort?.log() ?? [], rows: Object.fromEntries(Object.keys(rowsSecond).map(name => [name, [before[name] ?? 0, rowsFirst[name], rowsSecond[name]]])), written: Object.fromEntries(Object.entries(lastRows).filter(([name]) => rowsSecond[name] !== (before[name] ?? 0)).map(([name, rows]) => [name, JSON.parse(JSON.stringify(rows)).slice(-1)])) }) + '\\n');
    }
  }
}
main().then(() => { globalThis.__cmBench?.restore(); process.exit(0); }).catch(error => { globalThis.__cmBench?.restore(); process.stdout.write('MAINFAIL ' + String(error?.stack ?? error) + '\\n'); process.exit(1); });
`;
}

/**
 * Compiles the smoke tree's `l4` into `<projects>/dist/local/_<id>_/l4` before the child opens the runtime.
 * The event index caches an empty map for the process when that folder is missing (`moduleEventsIndex`).
 * The build's `emitL4Defs` does the transpile; this process stays synchronous by spawning it.
 */
export function compileSmokeL4(workDir: string, tree: string, base: string, project: number, projects: string): void {
  const script = path.join(workDir, 'emitL4.mjs');
  const dest = path.join(projects, 'dist', 'local');
  const build = pathToFileURL(path.join(base, 'scripts', 'build.mjs')).href;
  writeFileSync(script, `import { emitL4Defs, setProjectRoot } from ${JSON.stringify(build)};\nsetProjectRoot(${JSON.stringify(String(project))}, ${JSON.stringify(tree)});\nconst emitted = await emitL4Defs([${JSON.stringify(String(project))}], ${JSON.stringify(dest)});\nif (typeof emitted !== 'number') throw new Error('emitL4Defs returned nothing');\n`);
  const run = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 120000 });
  if (run.status !== 0) {
    const detail = `${run.stderr ?? ''}\n${run.stdout ?? ''}`.trim();
    throw new Error(`emitL4Defs failed (${run.status ?? 'no status'}): ${detail}`);
  }
}

/** The projects directory the runtime reads: the config of the tree with the module's persistence registered, `mls-<id>` linked to the base, the module's project the tree. */
function projectsDir(workDir: string, tree: string, base: string, project: number, module: string, tableDefsDir: string): string {
  const dir = path.join(workDir, 'projects');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const configFile = path.join(tree, 'l5', 'config.json');
  if (existsSync(configFile)) {
    const config = JSON.parse(readFileSync(configFile, 'utf8')) as { projects: Record<string, { persistenceModules?: Array<{ moduleId: string; tableDefsDir?: string }> }> };
    const entry = config.projects[String(project)];
    if (entry) {
      // Only this module's tables and the platform's: the tree holds one module, and a table dir of another one would not be there.
      const modules = (entry.persistenceModules ?? []).filter(item => !item.tableDefsDir || item.moduleId === module || existsSync(path.join(tree, item.tableDefsDir.replace(/^\.\/_\d+_\//u, ''))));
      if (!modules.some(item => item.moduleId === module)) modules.push({ moduleId: module, tableDefsDir });
      entry.persistenceModules = modules;
    }
    writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
  }
  for (const name of readdirSync(base)) {
    if (!name.startsWith('mls-') || name === `mls-${project}` || !statSync(path.join(base, name)).isDirectory()) continue;
    symlinkSync(path.join(base, name), path.join(dir, name));
  }
  symlinkSync(tree, path.join(dir, `mls-${project}`));
  return dir;
}

/** The scenarios declared for a module (`testing/smoke/scenarios/<module>.json`), or none. */
function scenariosOf(module: string): unknown[] {
  const file = path.join(path.dirname(new URL(import.meta.url).pathname), 'scenarios', `${module}.json`);
  try { return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { scenarios?: unknown[] }).scenarios ?? [] : []; } catch { return []; }
}

/** Runs the smoke of `module` on `tree`. `base` is the mls-base root (the platform and the libraries). */
export function runSmoke(input: { tree: string; project: number; module: string; base: string; workDir: string; timeoutMs?: number; /** d1_341: other modules of the app (in the tree) whose bridges are registered too; `neighboursFirst`: before this module's. */ neighbours?: string[]; neighboursFirst?: boolean }): SmokeReport {
  const started = Date.now();
  const plan: SmokePlan = planSmoke(input.tree, input.project, input.module, input.base);
  mkdirSync(input.workDir, { recursive: true });
  // The copy of the tree gets the occurrence port in memory in the place of the production one (d1_336); the repository is not touched.
  const layout = layoutOf(input.tree, input.module);
  const memoryPort = installMemoryPort(input.tree, input.project, input.module);
  const connectionShim = installConnectionShim(input.tree, input.project, input.module);
  const controllersDir = path.join(input.tree, 'l1', input.module, layout.controllersDir);
  const controllers = existsSync(controllersDir) ? readdirSync(controllersDir).filter(name => name.endsWith('.ts') && !name.endsWith('.defs.ts') && !name.endsWith('.test.ts')).map(name => name.replace(/\.ts$/u, '')).sort() : [];
  writeFileSync(path.join(input.workDir, 'register.mjs'), REGISTER);
  writeFileSync(path.join(input.workDir, 'hooks.mjs'), HOOKS);
  const moduleRoot = path.join(input.tree, 'l1', input.module);
  writeFileSync(path.join(input.workDir, 'run.ts'), runnerSource(input.project, input.module, controllers, {
    outbound: existsSync(path.join(moduleRoot, layout.outboundFile)),
    register: existsSync(path.join(moduleRoot, layout.registerFile)),
    seeds: existsSync(path.join(moduleRoot, layout.seedsFile)),
    controllersDir: layout.controllersDir,
    seedsImport: layout.seedsFile.replace(/\.ts$/u, '.js'),
    registerImport: layout.registerFile.replace(/\.ts$/u, '.js'),
    outboundImport: layout.outboundFile.replace(/\.ts$/u, '.js'),
    requireSeed: layout.kind === 'hexagonal',
  }));
  writeFileSync(path.join(input.workDir, 'plan.json'), JSON.stringify({ module: plan.module, cmEdge: plan.cmEdge, routes: plan.routes, gateways: plan.gateways, repositories: plan.repositories, scenarios: scenariosOf(input.module), neighbours: (input.neighbours ?? []).map(module => ({ module, gateways: planSmoke(input.tree, input.project, module, input.base).gateways })), neighboursFirst: input.neighboursFirst === true }));
  if (controllers.length === 0 || plan.routes.length === 0) return { module: input.module, routes: plan.routes.length, executed: 0, results: [], raw: controllers.length === 0 ? 'no controllers in the module' : 'no routes in the contracts', seconds: Math.round((Date.now() - started) / 100) / 10 };
  const projects = projectsDir(input.workDir, input.tree, input.base, input.project, input.module, `./_${input.project}_/l1/${input.module}/${layout.persistenceDir}`);
  compileSmokeL4(input.workDir, input.tree, input.base, input.project, projects);
  const run = spawnSync(path.join(input.base, 'node_modules/.bin/tsx'), ['--import', path.join(input.workDir, 'register.mjs'), '--import', path.join(input.base, 'test/setup-l2.ts'), path.join(input.workDir, 'run.ts'), path.join(input.workDir, 'plan.json')], {
    cwd: projects,
    env: { ...process.env, SMOKE_BASE: input.base, SMOKE_TREE: input.tree, SMOKE_PROJECT: String(input.project), ...(plan.cmEdge ? { PROJECT_ID: String(input.project) } : {}) },
    encoding: 'utf8',
    timeout: input.timeoutMs ?? 300000,
    maxBuffer: 64 * 1024 * 1024,
  });
  const raw = `${run.stdout}\n${run.stderr}`;
  const seeds = seedDeclarationOf(input.tree, input.module);
  const lines = `${run.stdout}`.split('\n').filter(line => line.startsWith('RESULT ')).map(line => JSON.parse(line.slice('RESULT '.length)) as Omit<SmokeCaseResult, 'conforms'>);
  const results = lines.map(line => {
    const route = plan.routes.find(item => item.route === line.route && (item.variant ?? null) === (String(line.variant ?? '').replace(/ ?(@row\d+|\[scenario:[^\]]+\])$/u, '').trim() || null));
    let conforms: string[] = [];
    if (route && line.verdict === 'ok') {
      const table = typeTableOf([plan.typeSources[route.page] ?? '']);
      conforms = conformsTo(line.output, typeNodeOf(route.outputType), table).slice(0, 8);
    }
    const failed = line.verdict === 'failed' || line.status === 501 || line.code === 'NOT_IMPLEMENTED';
    // d1_396: a 5xx of a case that depends on a gap the seeds declare (a gap with an owner) is skipped with that gap; one with no gap declared stays failed.
    const gap = route ? declaredGapOf(seedEntitiesOf(route.input, route.hookSeed), seeds) : null;
    return withDeclaredGap({ ...line, verdict: failed ? 'failed' as const : line.verdict, conforms }, gap);
  });
  return { module: input.module, routes: plan.routes.length, executed: results.length, results, raw: raw.slice(0, 20000), seconds: Math.round((Date.now() - started) / 100) / 10, memoryPort, connectionShim };
}
