/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.ts" enhancement="_blank"/>

/**
 * d1_495 s3. One model call per route. The code joins the functions into the page file.
 * Two tsc refusals select `reasoning`. The 4th tsc refusal writes the declared error and a note.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import type { L1EndpointProse } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { compileUsecaseTree, type UsecaseTreeInput } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { emitPage, routeAccess, type PageRouteEmit } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/pageEmitter.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { calledUsecases, checkRouteAnswer, kindOfDef, readRouteAnswer, routePackage, type RouteAnswer, type RouteKind } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/package.js';

export const MAX_PARALLEL = 10;
/** tsc refusals on one route. The 3rd call uses `reasoning`; the 4th refusal is `notGenerated`. */
export const COMPILE_STOP = 4;
export const COMPILE_REASONING_AFTER = 2;

const PROMPT = readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8');

export function promptFor(alias: 'code' | 'reasoning'): string {
  if (alias === 'code') return PROMPT;
  return PROMPT.replace('<!-- modelType: code -->', '<!-- modelType: reasoning -->');
}

type Compiler = (input: UsecaseTreeInput) => string;
let compiler: Compiler = compileUsecaseTree;
export function useRouteCompiler(fn: Compiler): void { compiler = fn; }
export function useRealRouteCompiler(): void { compiler = compileUsecaseTree; }

export interface RouteUnit {
  defHash: string;
  calls: number;
  attempts: number;
  status: 'pending' | 'repair' | 'accepted' | 'failed';
  problems: string[];
  body: string;
  note: string;
  compileAttempts?: number;
  reportNote?: string;
}

export interface RouteWork {
  name: string;
  pending: boolean;
  reason: string;
}

interface LoadedRoute {
  page: string;
  route: L1EndpointProse;
  hash: string;
}

const unitRef = (moduleName: string, name: string): string => `${moduleName}/pipeline/agentMaterializeL1/routes/${name}.json`;
const pageRef = (moduleName: string, page: string): string => `${moduleName}/layer_1_external/http_controllers/${page}.ts`;
const declarationRef = (moduleName: string, name: string): string => `${moduleName}/pipeline/agentMaterializeL1/declarations/${name}.d.ts`;

async function readJson<T>(io: EndpointsIo, ref: string): Promise<T | null> {
  const text = await io.read(ref);
  if (text === null) return null;
  try { return JSON.parse(text) as T; } catch { return null; }
}
const writeJson = (io: EndpointsIo, ref: string, value: unknown): Promise<void> => io.write(ref, `${JSON.stringify(value, null, 2)}\n`);

function proseRoute(value: unknown): L1EndpointProse | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.route !== 'string' || typeof row.function !== 'string' || typeof row.contract !== 'string') return null;
  if (!Array.isArray(row.needs) || !row.needs.every(item => typeof item === 'string')) return null;
  if (!Array.isArray(row.usecases) || !row.usecases.every(item => typeof item === 'string')) return null;
  return { route: row.route, function: row.function, contract: row.contract, needs: row.needs as string[], usecases: row.usecases as string[] };
}

/** One key per route. The page file is shared, so the key is the page plus the function. */
export function routeKey(page: string, functionName: string): string {
  return `${page}.${functionName}`;
}

export async function loadRoutes(io: EndpointsIo, moduleName: string): Promise<Map<string, LoadedRoute>> {
  const found = new Map<string, LoadedRoute>();
  const folder = `${moduleName}/layer_1_external/http_controllers`;
  for (const ref of await io.list(folder)) {
    const parsed = parseDefsText((await io.read(ref)) ?? '') as { page?: unknown; routes?: unknown } | null;
    if (!parsed || typeof parsed.page !== 'string' || !Array.isArray(parsed.routes)) continue;
    for (const item of parsed.routes) {
      const route = proseRoute(item);
      if (!route) continue;
      found.set(routeKey(parsed.page, route.function), { page: parsed.page, route, hash: packageHash(JSON.stringify(route)) });
    }
  }
  return found;
}

async function readUnit(io: EndpointsIo, moduleName: string, name: string, hash: string): Promise<RouteUnit> {
  const saved = await readJson<RouteUnit>(io, unitRef(moduleName, name));
  if (saved && saved.defHash === hash) return saved;
  return { defHash: hash, calls: 0, attempts: 0, status: 'pending', problems: [], body: '', note: '' };
}

/** What the round asks. A route whose function is already in the page file, and whose record is accepted, is kept. */
export async function routeWork(io: EndpointsIo, moduleName: string): Promise<RouteWork[]> {
  const routes = await loadRoutes(io, moduleName);
  const rows: RouteWork[] = [];
  for (const [name, loaded] of [...routes].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const unit = await readUnit(io, moduleName, name, loaded.hash);
    const page = (await io.read(pageRef(moduleName, loaded.page))) ?? '';
    const present = page.includes(`function ${loaded.route.function}(`);
    if (present && unit.status === 'accepted') rows.push({ name, pending: false, reason: 'kept: file exists' });
    else if (unit.status === 'failed') rows.push({ name, pending: false, reason: 'failed: not asked again' });
    else rows.push({ name, pending: true, reason: 'pending' });
  }
  return rows;
}

export async function promptAlias(io: EndpointsIo, moduleName: string, name: string): Promise<'code' | 'reasoning'> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return 'code';
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  return (unit.compileAttempts ?? 0) >= COMPILE_REASONING_AFTER ? 'reasoning' : 'code';
}

async function errorCodes(io: EndpointsIo, moduleName: string): Promise<string[]> {
  const parsed = parseDefsText((await io.read(`${moduleName}/layer_3_domain/errors.defs.ts`)) ?? '') as { data?: { errors?: Array<{ code?: unknown }> } } | null;
  return (parsed?.data?.errors ?? []).map(item => item.code).filter((code): code is string => typeof code === 'string');
}

async function kindsOf(io: EndpointsIo, moduleName: string, names: readonly string[]): Promise<Record<string, RouteKind>> {
  const kinds: Record<string, RouteKind> = {};
  for (const name of names) {
    const parsed = parseDefsText((await io.read(`${moduleName}/layer_2_application/usecases/${name}.defs.ts`)) ?? '');
    kinds[name] = kindOfDef(parsed);
  }
  return kinds;
}

function contractImport(project: number, contract: string): string {
  const file = contract.replace(/\.defs\.ts$/u, '.defs.js').replace(/\.ts$/u, '.js');
  if (file.startsWith('/_')) return file;
  return `/_${project}_/${file.replace(/^\//u, '')}`;
}

async function packageOf(io: EndpointsIo, moduleName: string, loaded: LoadedRoute): Promise<string> {
  const declarations: Record<string, string> = {};
  for (const name of loaded.route.usecases) declarations[name] = (await io.read(declarationRef(moduleName, name))) ?? '';
  const contract = await io.read(loaded.route.contract.replace(/^\/?_?\d+_\/l2\//u, '').replace(/^\//u, ''));
  const authority = (await io.read(`${moduleName}/layer_1_external/auth/authorityMap.defs.ts`)) ?? '';
  return routePackage({
    route: loaded.route,
    page: loaded.page,
    contractText: contract ?? '',
    declarations,
    kinds: await kindsOf(io, moduleName, loaded.route.usecases),
    authorityText: authority,
    errorCodes: await errorCodes(io, moduleName),
  });
}

export async function routePackageText(io: EndpointsIo, moduleName: string, name: string): Promise<string> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) throw new Error(`${name} is not a route of ${moduleName}`);
  return packageOf(io, moduleName, loaded);
}

async function pageSource(io: EndpointsIo, project: number, moduleName: string, page: string, extra: PageRouteEmit | null): Promise<string> {
  const routes = await loadRoutes(io, moduleName);
  const bodies: PageRouteEmit[] = [];
  let contract = '';
  for (const [name, loaded] of [...routes].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    if (loaded.page !== page) continue;
    if (!contract) contract = contractImport(project, loaded.route.contract);
    const authority = (await io.read(`${moduleName}/layer_1_external/auth/authorityMap.defs.ts`)) ?? '';
    const contractText = (await io.read(loaded.route.contract.replace(/^\/?_?\d+_\/l2\//u, '').replace(/^\//u, ''))) ?? '';
    const access = routeAccess(contractText, loaded.route.route, authority);
    if (extra && loaded.route.function === extra.functionName) {
      bodies.push({ ...extra, access });
      continue;
    }
    const unit = await readUnit(io, moduleName, name, loaded.hash);
    if (unit.status !== 'accepted' || !unit.body.trim()) continue;
    bodies.push({
      route: loaded.route.route,
      functionName: loaded.route.function,
      body: unit.body,
      usecases: calledUsecases(unit.body, loaded.route.usecases),
      access,
    });
  }
  return emitPage({ project, moduleName, page, contract, routes: bodies });
}

function declaredBody(code: string, reason: string): string {
  return `  throw new AppError(${JSON.stringify(code)}, ${JSON.stringify(reason)}, STATUS.unavailable);`;
}

export interface AcceptResult {
  outcome: 'accepted' | 'repair' | 'failed';
  problems: string[];
}

/** The answer of one route. The page file is rewritten with every accepted route of that page. */
export async function acceptRoute(io: EndpointsIo, project: number, moduleName: string, name: string, payload: unknown): Promise<AcceptResult> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return { outcome: 'failed', problems: [`${name} is not a route of ${moduleName}`] };
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  const base: RouteUnit = { ...unit, attempts: unit.attempts + 1 };
  const refuse = async (problems: string[], answer?: RouteAnswer): Promise<AcceptResult> => {
    const failed = base.attempts >= 2 && (base.compileAttempts ?? 0) === (unit.compileAttempts ?? 0);
    await writeJson(io, unitRef(moduleName, name), { ...base, status: failed ? 'failed' : 'repair', problems, ...(answer ? { body: answer.body, note: answer.note } : {}) });
    return { outcome: failed ? 'failed' : 'repair', problems };
  };
  let answer: RouteAnswer;
  try { answer = readRouteAnswer(payload); } catch (error) { return refuse([`no usable answer: ${error instanceof Error ? error.message : String(error)}`]); }
  const codes = await errorCodes(io, moduleName);
  const kinds = await kindsOf(io, moduleName, loaded.route.usecases);
  const conferred = checkRouteAnswer(loaded.route, answer, codes, kinds);
  if (conferred.length) return refuse(conferred, answer);
  const emit: PageRouteEmit = {
    route: loaded.route.route,
    functionName: loaded.route.function,
    body: answer.body,
    usecases: calledUsecases(answer.body, loaded.route.usecases),
    access: { actors: [], grants: [] },
  };
  const source = await pageSource(io, project, moduleName, loaded.page, emit);
  const errors = compiler({ project, moduleName, usecaseRel: `layer_1_external/http_controllers/${loaded.page}.ts`, source, siblings: await siblingFiles(io, moduleName) });
  if (errors) {
    const compileAttempts = (base.compileAttempts ?? 0) + 1;
    const problems = errors.split('\n').filter(Boolean);
    if (compileAttempts >= COMPILE_STOP) {
      const reason = problems.join(' ');
      const code = codes[0] ?? 'ROUTE_NOT_DEFINED';
      const reportNote = `notGenerated: ${name}: ${reason}`;
      const fallback: PageRouteEmit = { ...emit, body: declaredBody(code, reason), usecases: [] };
      await io.write(pageRef(moduleName, loaded.page), await pageSource(io, project, moduleName, loaded.page, fallback));
      await writeJson(io, unitRef(moduleName, name), { ...base, status: 'accepted', problems: [], compileAttempts, reportNote, body: fallback.body, note: reportNote });
      return { outcome: 'accepted', problems: [reportNote] };
    }
    await writeJson(io, unitRef(moduleName, name), { ...base, status: 'repair', problems, compileAttempts, body: answer.body, note: answer.note });
    return { outcome: 'repair', problems };
  }
  await io.write(pageRef(moduleName, loaded.page), source);
  const reportNote = answer.note.trim() ? answer.note.trim() : undefined;
  await writeJson(io, unitRef(moduleName, name), { ...base, status: 'accepted', problems: [], body: answer.body, note: answer.note, reportNote, compileAttempts: base.compileAttempts ?? 0 });
  return { outcome: 'accepted', problems: reportNote ? [reportNote] : [] };
}

async function siblingFiles(io: EndpointsIo, moduleName: string): Promise<Array<{ rel: string; text: string }>> {
  const files: Array<{ rel: string; text: string }> = [];
  const folders = [
    `${moduleName}/layer_2_application/usecases`,
    `${moduleName}/layer_2_application/ports`,
    `${moduleName}/layer_3_domain/entities`,
  ];
  for (const folder of folders) {
    for (const ref of await io.list(folder)) {
      if (!ref.endsWith('.defs.ts')) continue;
      const ts = ref.replace(/\.defs\.ts$/u, '.ts');
      const text = await io.read(ts);
      if (text !== null) files.push({ rel: ts.slice(`${moduleName}/`.length), text });
    }
  }
  for (const rel of ['layer_2_application/ports/Ports.ts', 'layer_3_domain/errors.ts', 'layer_1_external/assembly.ts']) {
    const text = await io.read(`${moduleName}/${rel}`);
    if (text !== null && !files.some(file => file.rel === rel)) files.push({ rel, text });
  }
  const routes = await loadRoutes(io, moduleName);
  const seen = new Set<string>();
  for (const loaded of routes.values()) {
    const clean = loaded.route.contract.replace(/^\/?_?\d+_\/l2\//u, '').replace(/^\//u, '');
    if (seen.has(clean)) continue;
    seen.add(clean);
    const text = await io.read(clean);
    if (text === null) continue;
    files.push({ rel: `../../${clean}`, text });
  }
  return files;
}

export { PROMPT as promptText };
