/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.ts" enhancement="_blank"/>

/**
 * d1_495 s3. One model call per route. The code joins the functions into the page file.
 * Two tsc refusals select `reasoning`. The 4th tsc refusal writes the declared error and a note.
 */

import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { stepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { m12AgentInteraction } from '/_102021_/l2/agentMaterializeL1/helpers/m12Alias.js';
import type { L1EndpointProse } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { ATTEMPTS_PER_UNIT, askUnit, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';
import { compileUsecaseTree, type UsecaseTreeInput } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { emitUsecaseDeclarations, type UsecaseDeclarationsInput, type UsecaseDeclaration } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseDeclarations.js';
import { emitPage, routeAccess, type PageRouteEmit } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/pageEmitter.js';
import { routeInputSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeInputSchema.js';
import { placeByCode } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import { describeRoute, ontologyEntity, type DescribedRoute, type OntologyEntityFacts } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeDescription.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { assemblyHelpers, calledUsecases, checkRouteAnswer, entityNamesIn, entityTypeText, entityTypesSection, kindOfDef, ontologyDescriptionLines, outputListPaths, readRouteAnswer, routePackage, type RouteAnswer, type RouteKind } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/package.js';

export const MAX_PARALLEL = 10;
/** Four waves so the 4th tsc refusal of a route still runs. */
export const MAX_WAVES = 4;
/** tsc refusals on one route. The 3rd call uses `reasoning`; the 4th refusal is `notGenerated`. */
export const COMPILE_STOP = 4;
export const COMPILE_REASONING_AFTER = 2;
export const DEFAULT_MAX_COST = 3;
export const PROGRESS_TITLE = '{{completed}}/{{total}} routes, failed {{failed}}';

const PROMPT_FOLDER = 'routes10';

export function promptFor(alias: 'code' | 'reasoning'): string {
  const prompt = stepPrompt(PROMPT_FOLDER);
  if (alias === 'code') return prompt;
  return prompt.replace('<!-- modelType: code -->', '<!-- modelType: reasoning -->');
}

export function promptText(): string {
  return stepPrompt(PROMPT_FOLDER);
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
  /** The task that last asked or closed this record. A failure note of another task is work again. */
  runTask?: string;
  /** The failure note is kept while the route is asked again, until an answer closes it. */
  retrying?: boolean;
}

export interface RouteWork {
  name: string;
  pending: boolean;
  reason: string;
  /** Asked only because its page is joined again and no stored body holds this route. */
  rewrite?: boolean;
}

/** `onlyUnits` reopens the named routes on the first wave (`reopenNamed`). A later wave leaves them closed. */
export interface NamedUnits {
  onlyUnits?: readonly string[];
  reopenNamed?: boolean;
  dry?: boolean;
  taskId?: string;
}

const failureNoted = (unit: RouteUnit | null): boolean => unit?.reportNote?.startsWith('notGenerated:') === true;

function namedOpen(name: string, pick?: NamedUnits): boolean {
  return pick?.reopenNamed === true && (pick.onlyUnits ?? []).includes(name);
}

interface LoadedRoute {
  page: string;
  route: L1EndpointProse;
  hash: string;
}

/** The route key is `page.function`. A stor short name cannot contain a dot. */
const unitRef = (moduleName: string, name: string): string => `${moduleName}/pipeline/agentMaterializeL1/routes/${name.replaceAll('.', '--')}.json`;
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

/**
 * What the round asks. A route whose `function <name>(` is in the page is kept, with or without a record. The exception is a
 * failure record (`notGenerated:`) of another task: it is work again. The body text is never read for this.
 * A page that is joined again also asks every route on it that no stored body holds.
 */
export async function routeWork(io: EndpointsIo, moduleName: string, pick?: NamedUnits): Promise<RouteWork[]> {
  const routes = await loadRoutes(io, moduleName);
  const taskId = pick?.taskId ?? '';
  const rows: RouteWork[] = [];
  const onPage: Array<{ row: RouteWork; page: string; stored: boolean }> = [];
  for (const [name, loaded] of [...routes].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const unit = await readUnit(io, moduleName, name, loaded.hash);
    const saved = await readJson<RouteUnit>(io, unitRef(moduleName, name));
    const page = (await io.read(pageRef(moduleName, loaded.page))) ?? '';
    const present = page.includes(`function ${loaded.route.function}(`);
    const noted = failureNoted(saved);
    const closedHere = noted && saved?.retrying !== true && (saved?.runTask ?? '') === taskId;
    const underWay = (unit.runTask ?? '') === taskId && (unit.status === 'repair' || (unit.status === 'pending' && unit.calls > 0));
    const open = namedOpen(name, pick);
    const dryNamed = pick?.dry === true && (pick.onlyUnits ?? []).includes(name);
    let row: RouteWork;
    if (open) row = { name, pending: true, reason: dryNamed ? 'would reopen: named in only' : 'pending' };
    else if (present && closedHere) row = { name, pending: false, reason: saved?.reportNote ?? '' };
    else if (present && !noted && !underWay) row = { name, pending: false, reason: 'kept: file exists' };
    else if (unit.status === 'failed' && !noted) row = { name, pending: false, reason: 'failed: not asked again' };
    else row = { name, pending: true, reason: 'pending' };
    rows.push(row);
    if (present) onPage.push({ row, page: loaded.page, stored: storedBody(unit) });
  }
  const joined = new Map<string, string>();
  for (const row of rows) {
    const page = routes.get(row.name)?.page;
    if (row.pending && page && !joined.has(page)) joined.set(page, row.name);
  }
  for (const { row, page, stored } of onPage) {
    const cause = joined.get(page);
    if (row.pending || stored || !cause) continue;
    Object.assign(row, { pending: true, rewrite: true, reason: `pending: the page is joined again (${cause}) and no stored body holds this route` });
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

function descriptionOf(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  const description = (value as Record<string, unknown>).description;
  return typeof description === 'string' ? description.trim() : '';
}

/** The rows of one list of a def, each written by `line`. A row without the text is left out. */
function defLines(value: unknown, key: string, line: (row: Record<string, unknown>) => string): string[] {
  const rows = value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : null;
  return Array.isArray(rows) ? rows.filter(row => !!row && typeof row === 'object').map(line).filter(Boolean) : [];
}

async function factsOf(io: EndpointsIo, moduleName: string, names: readonly string[]): Promise<{ kinds: Record<string, RouteKind>; descriptions: Record<string, string>; rules: Record<string, string[]>; refusals: Record<string, string[]> }> {
  const kinds: Record<string, RouteKind> = {};
  const descriptions: Record<string, string> = {};
  const rules: Record<string, string[]> = {};
  const refusals: Record<string, string[]> = {};
  for (const name of names) {
    const parsed = parseDefsText((await io.read(`${moduleName}/layer_2_application/usecases/${name}.defs.ts`)) ?? '');
    kinds[name] = kindOfDef(parsed);
    const description = descriptionOf(parsed);
    if (description) descriptions[name] = description;
    rules[name] = defLines(parsed, 'rules', row => row.rule && row.how ? `${String(row.rule)}: ${String(row.how)}` : '');
    refusals[name] = defLines(parsed, 'errors', row => row.code && row.defaultTextEn ? `${String(row.code)} (${String(row.category)}): ${String(row.defaultTextEn)}` : '');
  }
  return { kinds, descriptions, rules, refusals };
}

async function kindsOf(io: EndpointsIo, moduleName: string, names: readonly string[]): Promise<Record<string, RouteKind>> {
  return (await factsOf(io, moduleName, names)).kinds;
}

/** The stor ref of a contract. `_N_/l2/…` and `/_N_/l2/…` are read as `l2/…`. */
export function contractReadRef(contract: string): string {
  return contract.replace(/^\/?_\d+_\/(?=l2\/)/u, '').replace(/^\//u, '');
}

async function readContractText(io: EndpointsIo, contract: string): Promise<string> {
  const ref = contractReadRef(contract);
  const text = await io.read(ref);
  if (!text) throw new Error(`the contract ${ref} is absent`);
  return text;
}

/** Import path of a contract. `_N_/…` gains one leading `/`; `/_…` stays; a ref without `_N_` gains `/_<project>_/`. */
export function contractImport(project: number, contract: string): string {
  const file = contract.replace(/\.defs\.ts$/u, '.defs.js').replace(/\.ts$/u, '.js');
  if (file.startsWith('/_')) return file;
  if (/^_\d+_\//u.test(file)) return `/${file}`;
  return `/_${project}_/${file.replace(/^\//u, '')}`;
}

/** Entity types cited by the candidate declarations, plus the entities those types import. A name without `export type` is listed as missing. */
export async function entityTypeFacts(io: EndpointsIo, moduleName: string, declarations: Readonly<Record<string, string>>): Promise<{ text: string; missing: string[] }> {
  const pending = Object.values(declarations).flatMap(text => entityNamesIn(text));
  const seen = new Set<string>();
  const blocks: Array<{ name: string; typeText: string; descriptions: string }> = [];
  const missing: string[] = [];
  while (pending.length > 0) {
    const name = pending.shift() ?? '';
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const source = await io.read(`${moduleName}/layer_3_domain/entities/${name}.ts`);
    const typeText = source ? entityTypeText(source) : '';
    if (source) for (const next of entityNamesIn(source)) if (!seen.has(next)) pending.push(next);
    if (!typeText) {
      missing.push(name);
      continue;
    }
    const ontology = (await io.read(`l4/${moduleName}/ontology/${name}.defs.ts`)) ?? '';
    blocks.push({ name, typeText, descriptions: ontologyDescriptionLines(ontology) });
  }
  missing.sort((left, right) => left.localeCompare(right, 'en'));
  return { text: entityTypesSection(blocks, missing), missing };
}

async function packageOf(io: EndpointsIo, moduleName: string, loaded: LoadedRoute): Promise<string> {
  const declarations: Record<string, string> = {};
  for (const name of loaded.route.usecases) declarations[name] = (await io.read(declarationRef(moduleName, name))) ?? '';
  const contract = await readContractText(io, loaded.route.contract);
  const authority = (await io.read(`${moduleName}/layer_1_external/auth/authorityMap.defs.ts`)) ?? '';
  const assembly = (await io.read(`${moduleName}/layer_1_external/assembly.ts`)) ?? '';
  return routePackage({
    route: loaded.route,
    page: loaded.page,
    contractText: contract,
    declarations,
    authorityText: authority,
    errorCodes: await errorCodes(io, moduleName),
    helpers: assemblyHelpers(assembly),
    entityTypes: (await entityTypeFacts(io, moduleName, declarations)).text,
    ...(await factsOf(io, moduleName, loaded.route.usecases)),
  });
}

export async function routePackageText(io: EndpointsIo, moduleName: string, name: string): Promise<string> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) throw new Error(`${name} is not a route of ${moduleName}`);
  return packageOf(io, moduleName, loaded);
}

/** The L4 entities of the module and the one the route reads. */
async function entitiesFor(io: EndpointsIo, moduleName: string, route: L1EndpointProse): Promise<{ entities: Map<string, OntologyEntityFacts>; readEntity: string }> {
  let readEntity = '';
  for (const name of route.usecases) {
    const def = parseDefsText((await io.read(`${moduleName}/layer_2_application/usecases/${name}.defs.ts`)) ?? '') as { reads?: Array<{ port?: unknown; entity?: unknown }> } | null;
    const first = def?.reads?.[0];
    readEntity = typeof first?.entity === 'string' ? first.entity : typeof first?.port === 'string' ? first.port.replace(/Port$/u, '') : '';
    if (readEntity) break;
  }
  const entities = new Map<string, OntologyEntityFacts>();
  for (const ref of await io.list(`l4/${moduleName}/ontology`)) {
    const found = ontologyEntity(parseDefsText((await io.read(ref)) ?? ''));
    if (found) entities.set(found.entityId, found);
  }
  return { entities, readEntity };
}

/** d1_547. The description of one route, from its contract and the L4 entity: the written one of a command, the first one read of a query. */
async function descriptionFor(io: EndpointsIo, moduleName: string, route: L1EndpointProse, contractText: string): Promise<DescribedRoute> {
  const { entities, readEntity } = await entitiesFor(io, moduleName, route);
  return describeRoute(contractText, route.route, entities, readEntity);
}

/** What the report says about the descriptions: the routes without one, repeated titles, and what the L4 asks that no description says. */
async function descriptionReport(io: EndpointsIo, moduleName: string): Promise<string[]> {
  const lines: string[] = [];
  const titles = new Map<string, string[]>();
  for (const [name, loaded] of [...await loadRoutes(io, moduleName)].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const contract = await io.read(contractReadRef(loaded.route.contract));
    if (!contract) continue;
    const described = await descriptionFor(io, moduleName, loaded.route, contract);
    if (!described.describe) lines.push(`${name}: no description: ${described.reason}`);
    else titles.set(described.describe.title, [...(titles.get(described.describe.title) ?? []), name]);
    for (const path of described.omitted ?? []) lines.push(`${name}: not in the description: the optional input ${path} is a list or an open object`);
  }
  for (const [title, names] of titles) if (names.length > 1) lines.push(`same title "${title}": ${names.join(', ')}`);
  const integration = (parseDefsText((await io.read(`l4/${moduleName}/integration.defs.ts`)) ?? '') ?? {}) as Record<string, unknown>;
  for (const key of ['inbound', 'outbound', 'plugins', 'connections']) {
    const items = Array.isArray(integration[key]) ? integration[key] as Array<Record<string, unknown>> : [];
    for (const item of items) {
      if (key === 'outbound' && item.kind === 'event') continue;
      lines.push(`not in the description (serves, consumes, outside systems): ${key} ${String(item.id ?? item.pluginId ?? item.connectionId ?? '')}`);
    }
  }
  return lines;
}

/** A function the join writes. The input check comes from the contract, in `pageSource`. */
type RouteBody = Omit<PageRouteEmit, 'input'>;

/** A stored body the page takes: accepted, or the declared error (kept while a retry has no answer yet). */
function storedBody(unit: RouteUnit): boolean {
  const declared = failureNoted(unit) && (unit.retrying !== true || unit.status === 'pending');
  return unit.body.trim() !== '' && (unit.status === 'accepted' || declared);
}

async function pageSource(io: EndpointsIo, project: number, moduleName: string, page: string, extras: ReadonlyMap<string, RouteBody> | null): Promise<string> {
  const routes = await loadRoutes(io, moduleName);
  const bodies: PageRouteEmit[] = [];
  let contract = '';
  for (const [name, loaded] of [...routes].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    if (loaded.page !== page) continue;
    if (!contract) contract = contractImport(project, loaded.route.contract);
    const authority = (await io.read(`${moduleName}/layer_1_external/auth/authorityMap.defs.ts`)) ?? '';
    const contractText = await readContractText(io, loaded.route.contract);
    const access = routeAccess(contractText, loaded.route.route, authority);
    const { entities, readEntity } = await entitiesFor(io, moduleName, loaded.route);
    const { describe } = describeRoute(contractText, loaded.route.route, entities, readEntity);
    const extra = extras?.get(loaded.route.function);
    if (extra) {
      bodies.push({ ...extra, access, input: routeInputSchema(contractText, loaded.route.route, entities, readEntity), ...(describe ? { describe } : {}) });
      continue;
    }
    const unit = await readUnit(io, moduleName, name, loaded.hash);
    if (!storedBody(unit)) continue;
    bodies.push({
      input: routeInputSchema(contractText, loaded.route.route, entities, readEntity),
      route: loaded.route.route,
      functionName: loaded.route.function,
      body: unit.body,
      usecases: calledUsecases(unit.body, loaded.route.usecases),
      access,
      ...(describe ? { describe } : {}),
    });
  }
  return emitPage({ project, moduleName, page, contract, routes: bodies });
}

/**
 * d1_548 s3. `refresh`: each page is joined again from the stored bodies, with no model call. A page with a route that has no
 * stored body for its def as it is now is not touched: joining it would drop that route from the file.
 */
export async function refreshPages(io: EndpointsIo, project: number, moduleName: string, dry = false): Promise<string[]> {
  const pages = new Map<string, string[]>();
  for (const [name, loaded] of [...await loadRoutes(io, moduleName)].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const missing = pages.get(loaded.page) ?? [];
    if (!storedBody(await readUnit(io, moduleName, name, loaded.hash))) missing.push(name);
    pages.set(loaded.page, missing);
  }
  const lines: string[] = [];
  for (const [page, missing] of pages) {
    const ref = pageRef(moduleName, page);
    if (missing.length) {
      lines.push(`${ref}: not touched: no stored body for ${missing.join(', ')}`);
      continue;
    }
    const source = await pageSource(io, project, moduleName, page, null);
    const decision = placeByCode(await io.read(ref), source, ref, { refresh: true, dry });
    if (decision.write) await io.write(ref, source);
    lines.push(decision.line);
  }
  return lines;
}

function declaredBody(code: string, reason: string): string {
  return `  throw new AppError(${JSON.stringify(code)}, ${JSON.stringify(reason)}, STATUS.unavailable);`;
}

export interface AcceptResult {
  outcome: 'accepted' | 'repair' | 'failed';
  problems: string[];
}

/** The cost line the host writes in the trace of an answered step. */
const TRACE_LINE = /provider:\s*\S+\s+model:\s*(\S+)[\s\S]*?cost:\$(\d+(?:\.\d+)?)/u;
export function traceCost(trace: readonly string[]): { model: string; cost: number } {
  let found = { model: '', cost: 0 };
  for (const line of trace) {
    const match = TRACE_LINE.exec(line);
    if (match && !/ERROR\(/u.test(line)) found = { model: match[1] ?? '', cost: Number(match[2]) };
  }
  return found;
}

/** Adds one paid answer to `routes/_run.json`. At `maxCost` the round stops and the next call does not leave. */
export async function addCost(io: EndpointsIo, moduleName: string, cost: number): Promise<void> {
  if (!Number.isFinite(cost) || cost <= 0) return;
  const run = await readJson<RunFile>(io, runRef(moduleName));
  if (!run) return;
  const next = { ...run, cost: run.cost + cost };
  if (next.cost >= next.maxCost) {
    next.active = false;
    next.stoppedBy = 'cost';
  }
  await writeJson(io, runRef(moduleName), next);
}

/** The answer of one route. The page file is rewritten with every accepted route of that page. */
export async function acceptRoute(io: EndpointsIo, project: number, moduleName: string, name: string, payload: unknown, trace: readonly string[] = []): Promise<AcceptResult> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return { outcome: 'failed', problems: [`${name} is not a route of ${moduleName}`] };
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  const paid = traceCost(trace);
  await addCost(io, moduleName, paid.cost);
  const base: RouteUnit = { ...unit, attempts: unit.attempts + 1 };
  const closed: RouteUnit = { ...base, retrying: undefined };
  const refuse = async (problems: string[], answer?: RouteAnswer, declare = false): Promise<AcceptResult> => {
    const failed = base.attempts >= 2 && (base.compileAttempts ?? 0) === (unit.compileAttempts ?? 0);
    if (failed && declare) {
      const code = (await errorCodes(io, moduleName))[0] ?? 'ROUTE_NOT_DEFINED';
      const phrase = `route ${loaded.route.function} was not generated`;
      const reportNote = `notGenerated: ${name}: ${problems.join(' ')}`;
      const fallback: RouteBody = {
        route: loaded.route.route,
        functionName: loaded.route.function,
        body: declaredBody(code, phrase),
        usecases: [],
        access: { actors: [], grants: [] },
      };
      await io.write(pageRef(moduleName, loaded.page), await pageSource(io, project, moduleName, loaded.page, new Map([[fallback.functionName, fallback]])));
      await writeJson(io, unitRef(moduleName, name), { ...closed, status: 'accepted', problems, reportNote, body: fallback.body, note: reportNote });
      return { outcome: 'accepted', problems: [reportNote] };
    }
    await writeJson(io, unitRef(moduleName, name), { ...base, status: failed ? 'failed' : 'repair', problems, ...(answer ? { body: answer.body, note: answer.note } : {}) });
    return { outcome: failed ? 'failed' : 'repair', problems };
  };
  let answer: RouteAnswer;
  try { answer = readRouteAnswer(payload); } catch (error) { return refuse([`no usable answer: ${error instanceof Error ? error.message : String(error)}`]); }
  const codes = await errorCodes(io, moduleName);
  const kinds = await kindsOf(io, moduleName, loaded.route.usecases);
  const contractText = await readContractText(io, loaded.route.contract);
  const conferred = checkRouteAnswer(loaded.route, answer, codes, kinds, outputListPaths(contractText, loaded.route.route));
  if (conferred.length) return refuse(conferred, answer, true);
  const emit: RouteBody = {
    route: loaded.route.route,
    functionName: loaded.route.function,
    body: answer.body,
    usecases: calledUsecases(answer.body, loaded.route.usecases),
    access: { actors: [], grants: [] },
  };
  const source = await pageSource(io, project, moduleName, loaded.page, new Map([[emit.functionName, emit]]));
  const errors = compiler({ project, moduleName, usecaseRel: `layer_1_external/http_controllers/${loaded.page}.ts`, source, siblings: await siblingFiles(io, moduleName) });
  if (errors) {
    const compileAttempts = (base.compileAttempts ?? 0) + 1;
    const problems = errors.split('\n').filter(Boolean);
    if (compileAttempts >= COMPILE_STOP) {
      const code = codes[0] ?? 'ROUTE_NOT_DEFINED';
      const phrase = `route ${loaded.route.function} was not generated`;
      const reportNote = `notGenerated: ${name}: ${problems.join(' ')}`;
      const fallback: RouteBody = { ...emit, body: declaredBody(code, phrase), usecases: [] };
      await io.write(pageRef(moduleName, loaded.page), await pageSource(io, project, moduleName, loaded.page, new Map([[fallback.functionName, fallback]])));
      await writeJson(io, unitRef(moduleName, name), { ...closed, status: 'accepted', problems, compileAttempts, reportNote, body: fallback.body, note: reportNote });
      return { outcome: 'accepted', problems: [reportNote] };
    }
    await writeJson(io, unitRef(moduleName, name), { ...base, status: 'repair', problems, compileAttempts, body: answer.body, note: answer.note });
    return { outcome: 'repair', problems };
  }
  await io.write(pageRef(moduleName, loaded.page), source);
  const reportNote = answer.note.trim() ? answer.note.trim() : undefined;
  await writeJson(io, unitRef(moduleName, name), { ...closed, status: 'accepted', problems: [], body: answer.body, note: answer.note, reportNote, compileAttempts: base.compileAttempts ?? 0 });
  return { outcome: 'accepted', problems: reportNote ? [reportNote] : [] };
}

/**
 * A round that will not ask again writes the declared error for every route still `repair` or `failed`.
 * `attempts === 0` stays absent. `status` stays, so a later named reopen can ask again.
 */
export async function declareOpenRoutes(io: EndpointsIo, project: number, moduleName: string): Promise<void> {
  const routes = await loadRoutes(io, moduleName);
  const pages = new Set<string>();
  const code = (await errorCodes(io, moduleName))[0] ?? 'ROUTE_NOT_DEFINED';
  for (const [name, loaded] of routes) {
    const unit = await readUnit(io, moduleName, name, loaded.hash);
    if (unit.attempts < 1) continue;
    if (unit.status !== 'repair' && unit.status !== 'failed') continue;
    if (failureNoted(unit) && unit.retrying !== true) continue;
    const phrase = `route ${loaded.route.function} was not generated`;
    const reportNote = `notGenerated: ${name}: ${unit.problems.join(' ')}`;
    const body = declaredBody(code, phrase);
    await writeJson(io, unitRef(moduleName, name), { ...unit, reportNote, body, note: reportNote, retrying: undefined });
    pages.add(loaded.page);
  }
  for (const page of pages) {
    await io.write(pageRef(moduleName, page), await pageSource(io, project, moduleName, page, null));
  }
}

/** An exception outside the answer (a missing contract, a missing page) stops the unit. Calls stay; the attempt counts. */
export async function failRoute(io: EndpointsIo, moduleName: string, name: string, message: string): Promise<void> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return;
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  await writeJson(io, unitRef(moduleName, name), { ...unit, status: 'failed', problems: [message], attempts: unit.attempts + 1 });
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
  for (const rel of ['layer_2_application/ports/Ports.ts', 'layer_3_domain/errors.ts', 'layer_1_external/assembly.ts', 'layer_1_external/refusalMessages.ts']) {
    const text = await io.read(`${moduleName}/${rel}`);
    if (text !== null && !files.some(file => file.rel === rel)) files.push({ rel, text });
  }
  const routes = await loadRoutes(io, moduleName);
  const seen = new Set<string>();
  for (const loaded of routes.values()) {
    const clean = contractReadRef(loaded.route.contract);
    if (seen.has(clean)) continue;
    seen.add(clean);
    const text = await io.read(clean);
    if (text === null) continue;
    files.push({ rel: `../../${clean}`, text });
  }
  return files;
}



const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/routes/_run.json`;

interface RunFile {
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  cost: number;
  maxCost: number;
  stoppedBy: string;
}

type DeclarationBuilder = (input: UsecaseDeclarationsInput) => UsecaseDeclaration[];
let declarationBuilder: DeclarationBuilder = emitUsecaseDeclarations;
export function useDeclarationBuilder(fn: DeclarationBuilder): void { declarationBuilder = fn; }
export function useRealDeclarationBuilder(): void { declarationBuilder = emitUsecaseDeclarations; }

export function waveUnit(name: string, unit: RouteUnit): WaveUnit {
  return { name, status: unit.status, calls: unit.calls, attempts: unit.attempts };
}

export async function openRun(io: EndpointsIo, moduleName: string, taskId: string, limit: number, maxCost: number): Promise<void> {
  await writeJson(io, runRef(moduleName), { taskId, active: true, limit, calls: 0, cost: 0, maxCost, stoppedBy: '' } satisfies RunFile);
}

export async function readRun(io: EndpointsIo, moduleName: string): Promise<RunFile | null> {
  return readJson<RunFile>(io, runRef(moduleName));
}

/** `calls > attempts` is in flight only while this task's `_run.json` is active. Any other run counts as `calls === attempts` (d1_508 s2). */
export function callsForDecision(calls: number, attempts: number, run: RunFile | null, taskId: string): number {
  if (calls <= attempts) return calls;
  if (run?.active === true && run.taskId !== '' && run.taskId === taskId) return calls;
  return attempts;
}

/** Writes that decision onto the record, so the next run does not see a call that already ended. */
export async function releaseLostCall(io: EndpointsIo, moduleName: string, name: string, taskId: string): Promise<void> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return;
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  const seen = callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId);
  if (seen === unit.calls) return;
  await writeJson(io, unitRef(moduleName, name), { ...unit, calls: seen });
}

export async function roundRoom(io: EndpointsIo, moduleName: string): Promise<number> {
  const run = await readJson<RunFile>(io, runRef(moduleName));
  return run ? run.limit - run.calls : Number.MAX_SAFE_INTEGER;
}

export type CallGate = 'call' | 'limit' | 'cost' | 'idle';

export async function gateCall(io: EndpointsIo, moduleName: string, taskId: string): Promise<CallGate> {
  const read = await readJson<RunFile>(io, runRef(moduleName));
  if (!read || !read.active) return read?.stoppedBy === 'cost' ? 'cost' : read?.stoppedBy === 'callLimit' ? 'limit' : 'idle';
  if (read.taskId && taskId && read.taskId !== taskId) return 'idle';
  const run = read.taskId || !taskId ? read : { ...read, taskId };
  if (run.cost >= run.maxCost) { await writeJson(io, runRef(moduleName), { ...run, active: false, stoppedBy: 'cost' }); return 'cost'; }
  if (run.calls >= run.limit) { await writeJson(io, runRef(moduleName), { ...run, active: false, stoppedBy: 'callLimit' }); return 'limit'; }
  await writeJson(io, runRef(moduleName), { ...run, calls: run.calls + 1 });
  return 'call';
}

export async function unitCounts(io: EndpointsIo, moduleName: string, name: string): Promise<WaveUnit | null> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  return loaded ? waveUnit(name, await readUnit(io, moduleName, name, loaded.hash)) : null;
}

export async function askRoute(io: EndpointsIo, moduleName: string, name: string): Promise<'ask' | 'waiting' | 'exhausted'> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return 'ask';
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  const cap = (unit.compileAttempts ?? 0) > 0 ? COMPILE_STOP : ATTEMPTS_PER_UNIT;
  const verdict = askUnit(waveUnit(name, unit), cap);
  return verdict.ask ? 'ask' : verdict.why;
}

export async function countRouteCall(io: EndpointsIo, moduleName: string, name: string, taskId = ''): Promise<void> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return;
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  await writeJson(io, unitRef(moduleName, name), { ...unit, calls: unit.calls + 1, runTask: taskId });
}

/**
 * A route asked on purpose, failed in an earlier run, or whose accepted record has no function on the page starts from zero.
 * A repair keeps its history. A call still in flight is not reset. The failure note stays until an answer closes it.
 */
export async function resetRouteRound(io: EndpointsIo, moduleName: string, name: string, reopen: boolean, taskId = ''): Promise<void> {
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return;
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  const saved = await readJson<RouteUnit>(io, unitRef(moduleName, name));
  const noted = failureNoted(saved);
  if (!reopen && !noted && unit.status !== 'accepted') return;
  if (callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId) > unit.attempts) return;
  const retry = noted && saved ? { reportNote: saved.reportNote, retrying: true, body: saved.body } : {};
  await writeJson(io, unitRef(moduleName, name), { defHash: loaded.hash, calls: 0, attempts: 0, status: 'pending', problems: [], body: '', note: '', runTask: taskId, ...retry } satisfies RouteUnit);
}

export const REPAIR_HEAD = 'Repair. The previous answer was refused:';

/** The package, and on a repair the exact errors and the body that earned them. */
export async function humanFor(io: EndpointsIo, moduleName: string, name: string): Promise<string> {
  const text = await routePackageText(io, moduleName, name);
  const loaded = (await loadRoutes(io, moduleName)).get(name);
  if (!loaded) return text;
  const unit = await readUnit(io, moduleName, name, loaded.hash);
  if (unit.status !== 'repair' || !unit.problems.length) return text;
  return `${text}\n\n# ${REPAIR_HEAD}\n${unit.problems.join('\n')}\n\n# The previous body\n\`\`\`ts\n${unit.body}\n\`\`\``;
}

/** Routes the round asks again, and the report (including `notGenerated` and a note that the candidates were not enough). */
export async function repairList(io: EndpointsIo, moduleName: string): Promise<{ repair: string[]; report: string }> {
  const routes = await loadRoutes(io, moduleName);
  const lines: string[] = [];
  const repair: string[] = [];
  for (const [name, loaded] of [...routes].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const unit = await readUnit(io, moduleName, name, loaded.hash);
    const cap = (unit.compileAttempts ?? 0) > 0 ? COMPILE_STOP : ATTEMPTS_PER_UNIT;
    const note = unit.reportNote ? `\n    ${unit.reportNote}` : '';
    const declarations: Record<string, string> = {};
    for (const usecase of loaded.route.usecases) declarations[usecase] = (await io.read(declarationRef(moduleName, usecase))) ?? '';
    const gaps = (await entityTypeFacts(io, moduleName, declarations)).missing.map(entity => `\nEntity types: ${entity} missing`).join('');
    lines.push(`${name}: ${unit.status} (calls ${unit.calls}, answers ${unit.attempts})${unit.problems.length && unit.status !== 'accepted' ? `\n    ${unit.problems.join('\n    ')}` : ''}${note}${gaps}`);
    // d1_547 s5: a body that calls nothing and only answers unavailable is named. Nothing stops.
    if (unit.body.includes('STATUS.unavailable') && !calledUsecases(unit.body, loaded.route.usecases).length) lines.push(`${name}: the body only throws unavailable`);
    if (unit.status === 'repair' && unit.attempts < cap && !(failureNoted(unit) && unit.retrying !== true)) repair.push(name);
  }
  lines.push(...await descriptionReport(io, moduleName));
  return { repair, report: lines.join('\n') };
}

async function usecaseGap(io: EndpointsIo, moduleName: string, name: string): Promise<string> {
  const raw = await io.read(`${moduleName}/pipeline/agentMaterializeL1/usecases/${name}.json`);
  const unit = raw ? JSON.parse(raw) as { status?: string; problems?: string[]; reportNote?: string } : null;
  if (unit?.status === 'stopped') return unit.problems?.filter(Boolean).join(' ') || `use case ${name} not generated`;
  if (unit?.reportNote) return unit.reportNote;
  return `use case ${name} not generated`;
}

/** Candidate `.d.ts`, once, before the first wave. A stopped or missing use case is reported; the others still emit. */
export async function prepareDeclarations(io: EndpointsIo, project: number, moduleName: string, taskId = ''): Promise<string> {
  // The page imports the helpers of the assembly. Without that file the compiler refuses every route for a reason that is not the answer.
  if ((await io.read(`${moduleName}/layer_1_external/assembly.ts`)) === null) throw new Error(`${moduleName}/layer_1_external/assembly.ts is absent: the endpoints step writes it before the routes`);
  const names = new Set<string>();
  for (const loaded of (await loadRoutes(io, moduleName)).values()) {
    for (const name of loaded.route.usecases) names.add(name);
  }
  const missing = new Map<string, string>();
  const usecases: Array<{ rel: string; text: string }> = [];
  for (const name of [...names].sort()) {
    const rel = `layer_2_application/usecases/${name}.ts`;
    const text = await io.read(`${moduleName}/${rel}`);
    if (text === null) missing.set(name, await usecaseGap(io, moduleName, name));
    else usecases.push({ rel, text });
  }
  const routes = await loadRoutes(io, moduleName);
  const declared: Array<{ page: string; emit: RouteBody }> = [];
  const code = (await errorCodes(io, moduleName))[0] ?? 'ROUTE_NOT_DEFINED';
  for (const [routeName, loaded] of routes) {
    const absent = loaded.route.usecases.filter(name => missing.has(name));
    if (!absent.length) continue;
    const reason = absent.map(name => `use case ${name} not generated`).join('; ');
    const phrase = `route ${loaded.route.function} was not generated`;
    const reportNote = `notGenerated: ${routeName}: ${reason}`;
    const body = declaredBody(code, phrase);
    const unit = await readUnit(io, moduleName, routeName, loaded.hash);
    await writeJson(io, unitRef(moduleName, routeName), { ...unit, status: 'accepted', problems: [reason], reportNote, body, note: reportNote, runTask: taskId, retrying: undefined });
    declared.push({
      page: loaded.page,
      emit: {
        route: loaded.route.route,
        functionName: loaded.route.function,
        body,
        usecases: [],
        access: { actors: [], grants: [] },
      },
    });
  }
  const byPage = new Map<string, Map<string, RouteBody>>();
  for (const item of declared) {
    const extras = byPage.get(item.page) ?? new Map<string, RouteBody>();
    extras.set(item.emit.functionName, item.emit);
    byPage.set(item.page, extras);
  }
  for (const [page, extras] of byPage) {
    await io.write(pageRef(moduleName, page), await pageSource(io, project, moduleName, page, extras));
  }
  if (usecases.length) {
    const siblings = (await siblingFiles(io, moduleName)).filter(file => !file.rel.startsWith('.'));
    const built = declarationBuilder({ project, moduleName, usecases, siblings });
    if (built.length !== usecases.length) throw new Error('declaration emit did not return every candidate use case');
    for (const item of built) {
      const base = item.rel.split('/').pop()?.replace(/\.d\.ts$/u, '').replace(/\.ts$/u, '');
      if (!base) throw new Error(`declaration rel has no name: ${item.rel}`);
      await io.write(declarationRef(moduleName, base), item.dts);
    }
  }
  return [...missing].map(([name, reason]) => `${name}: ${reason}`).join('\n');
}

export function fanoutStep(agentName: string, planId: string, prompt: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0,
    interaction: m12AgentInteraction([`queued ${total} routes with maxParallel=${MAX_PARALLEL}`]),
    stepTitle: PROGRESS_TITLE, status: 'in_progress', nextSteps: [], agentName, prompt, rags: [], onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: PROGRESS_TITLE },
    planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

export function joinStep(agentName: string, planId: string, dependsOn: string, prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0, interaction: null, stepTitle: 'Join the routes', status: 'waiting_dependency', nextSteps: [], agentName, prompt, rags: [],
    planning: { planId, dependsOn: [dependsOn], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}
