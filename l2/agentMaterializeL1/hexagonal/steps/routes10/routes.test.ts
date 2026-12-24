/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/routes.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { DomainEntityData, DomainError } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { StagePortDefinition, StagePortsIndex } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { emitDomainEntity, emitDomainErrors } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { emitStagePort, emitStagePortsIndex } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { routeAccess } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/pageEmitter.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { infoOfModuleRef } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';
import { acceptRoute, contractImport, countRouteCall, declareOpenRoutes, gateCall, openRun, prepareDeclarations, promptAlias, promptFor, repairList, resetRouteRound, routePackageText, routeWork, useDeclarationBuilder, useRealDeclarationBuilder, useRealRouteCompiler, useRouteCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';
import { routeKeysOf } from '/_102021_/l2/agentMaterializeL1/helpers/reconcileL5.js';
import { hexCoverage } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('routes10', readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'prompt.md'), 'utf8'));
import { PLATFORM_GUARANTEE, assemblyHelpers, checkRouteAnswer, outputListPaths, routePackage, type RouteAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/package.js';
import type { L1EndpointProse } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const PROJECT = 102096;
const here = dirname(fileURLToPath(import.meta.url));

const ONTOLOGY = `export const ticketDeskEntityTicket = {
  "entityId": "Ticket",
  "record": { "fields": {
    "id": { "type": "uuid", "required": true, "description": "Identifier." },
    "version": { "type": "integer", "required": true, "description": "Version." },
    "title": { "type": "string", "required": true, "description": "Title." }
  } }
} as const;
`;

const CONTRACT = `export const deskContracts = {
  'desk.readTicket': {
    access: { actors: ['clerk'], grants: ['readTickets'], scope: 'organization' }
  },
  'desk.saveTicket': {
    access: { actors: ['clerk'], grants: ['saveTickets'], scope: 'organization' }
  }
} as const;
export type DeskContracts = typeof deskContracts;
export interface DeskRoutes {
  'desk.readTicket': { input: { id: string } };
  'desk.saveTicket': { input: Record<string, never> };
}
`;

const AUTHORITY = `export const entries = [
  { "grantId": "readTickets", "actorRef": "clerk" },
  { "grantId": "saveTickets", "actorRef": "clerk" }
] as const;
`;

const ASSEMBLY = `import type { IRequestEnvelope, RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { Ports } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_2_application/ports/Ports.js';

export interface SessionActor {
  mdmId: string | null;
  organization: string;
  roles: string[];
}
export interface RouteAccess {
  actors: readonly string[];
  grants: readonly string[];
}
export type LeafSpec = 'string' | 'number' | 'integer' | 'decimal' | 'boolean' | 'object' | { list: LeafSpec } | { union: string[] };
export interface InputShape {
  allowed: readonly string[];
  required: readonly string[];
  types: Readonly<Record<string, LeafSpec>>;
  nullable: readonly string[];
}

export function authorizeRoute(input: IRequestEnvelope, route: RouteAccess): string[] {
  void input;
  return [...route.actors];
}
export function actorOf(ctx: RequestContext, roles: readonly string[]): SessionActor {
  void ctx;
  return { mdmId: null, organization: '', roles: [...roles] };
}
export function pick(value: unknown, path: string): unknown {
  void path;
  return value;
}
export function checkInput(params: unknown, shape: InputShape): Record<string, unknown> {
  void shape;
  return params as Record<string, unknown>;
}
export function projectOutput(results: Record<string, unknown>, map: Readonly<Record<string, string>>): Record<string, unknown> {
  void map;
  return results;
}
export async function callRead<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput, fills?: readonly string[]): Promise<TOutput> {
  void ctx;
  void fills;
  return run(input, {} as Ports);
}
export async function callWrite<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput, fills?: readonly string[]): Promise<TOutput> {
  void ctx;
  void fills;
  return run(input, {} as Ports);
}
`;

function parse(content: string): Record<string, unknown> {
  const start = content.indexOf('= {');
  const end = content.lastIndexOf(' as const');
  return JSON.parse(content.slice(start + 2, end)) as Record<string, unknown>;
}

const route = (functionName: string, usecases: string[], routeName = functionName): L1EndpointProse => ({
  route: routeName,
  function: functionName,
  contract: `l2/${STAGE_MODULE}/web/contracts/desk.ts`,
  needs: [`The page asks for ${functionName}.`],
  usecases,
});

const READ_BODY = `const id = pick(input.request.params, 'id') as string;
const data = await callRead(input.ctx, readTicket, { id });
return { ok: true, data, error: null };`;

const SAVE_BODY = `const data = await callWrite(input.ctx, saveTicket, { id: '', version: 1, title: '' });
return { ok: true, data, error: null };`;

const READ_KINDS = { ReadTicket: 'read' as const };
const SAVE_KINDS = { SaveTicket: 'write' as const };

const answer = (body: string, note = ''): RouteAnswer => ({ body, note });

function files(): Record<string, string> {
  const stored: Record<string, string> = {};
  for (const file of ticketDeskFiles(PROJECT)) stored[`${file.folder}/${file.shortName}.defs.ts`] = file.content;
  const entity = parse(stored[`${STAGE_MODULE}/layer_3_domain/entities/Ticket.defs.ts`] ?? '') as { moduleName: string; artifactId: string; data: DomainEntityData };
  const port = parse(stored[`${STAGE_MODULE}/layer_2_application/ports/TicketPort.defs.ts`] ?? '') as unknown as StagePortDefinition;
  const index = parse(stored[`${STAGE_MODULE}/layer_2_application/ports/Ports.defs.ts`] ?? '') as unknown as StagePortsIndex;
  const errors = parse(stored[`${STAGE_MODULE}/layer_3_domain/errors.defs.ts`] ?? '') as { data: { errors: DomainError[] } };
  stored[`${STAGE_MODULE}/layer_3_domain/entities/Ticket.ts`] = emitDomainEntity({
    project: PROJECT, moduleName: entity.moduleName, artifactId: entity.artifactId, data: entity.data, ontology: parse(ONTOLOGY),
  });
  stored[`${STAGE_MODULE}/layer_3_domain/errors.ts`] = emitDomainErrors(PROJECT, STAGE_MODULE, errors.data.errors);
  stored[`${STAGE_MODULE}/layer_2_application/ports/TicketPort.ts`] = emitStagePort(port, PROJECT);
  stored[`${STAGE_MODULE}/layer_2_application/ports/Ports.ts`] = emitStagePortsIndex(index, PROJECT);
  const usecase = (call: string, input: string) => `import type { Ports } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_2_application/ports/Ports.js';
export async function ${call}(input: ${input}, ports: Ports): Promise<{ id: string }> {
  void input;
  void ports;
  return { id: '' };
}
`;
  stored[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.defs.ts`] = 'export const definition = { "schemaVersion": "2026-12-17-l1-usecase-v2", "artifactType": "l1Usecase", "name": "ReadTicket", "transaction": false } as const;\n';
  stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.defs.ts`] = 'export const definition = { "schemaVersion": "2026-12-17-l1-usecase-v2", "artifactType": "l1Usecase", "name": "SaveTicket", "transaction": true } as const;\n';
  stored[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.ts`] = usecase('readTicket', '{ id: string }');
  stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`] = usecase('saveTicket', '{ id: string; version: number; title: string }');
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/ReadTicket.d.ts`] = '/** Reads one ticket. */\nexport function readTicket(input: { id: string }, ports: unknown): Promise<{ id: string }>;\n';
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/SaveTicket.d.ts`] = '/** Saves one ticket. */\nexport function saveTicket(input: { id: string; version: number; title: string }, ports: unknown): Promise<{ id: string }>;\n';
  stored[`l2/${STAGE_MODULE}/web/contracts/desk.ts`] = CONTRACT;
  stored[`${STAGE_MODULE}/layer_1_external/auth/authorityMap.defs.ts`] = AUTHORITY;
  stored[`${STAGE_MODULE}/layer_1_external/assembly.ts`] = ASSEMBLY;
  const page = {
    artifactType: 'l1Endpoint',
    page: 'desk',
    routes: [route('desk_readTicket', ['ReadTicket'], 'desk.readTicket'), route('desk_saveTicket', ['SaveTicket'], 'desk.saveTicket')],
  };
  stored[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.defs.ts`] = `export const definition = ${JSON.stringify(page)} as const;\n`;
  return stored;
}

void test('d1_547 s2: two routes with the same title stay in the report, with no refusal', async () => {
  const stored = files();
  stored[`l2/${STAGE_MODULE}/web/contracts/desk.ts`] = `export interface DeskContracts {
  /** Purpose: Same. */
  'desk.readTicket': { kind: 'qry'; input: { id: string }; access: { actors: ['clerk']; grants: ['readTickets'] } };
  /** Purpose: Same. */
  'desk.saveTicket': { kind: 'qry'; input: { id: string }; access: { actors: ['clerk']; grants: ['readTickets'] } };
}
`;
  const { report } = await repairList(memoryIo(stored), STAGE_MODULE);
  assert.match(report, /same title "Same\.": desk\.desk_readTicket, desk\.desk_saveTicket/u);
});

void test('d1_495 s3: the prompt header is code, in English, and names no module', () => {
  const prompt = readFileSync(join(here, 'prompt.md'), 'utf8');
  const header = prompt.split('\n').slice(0, 3).join('\n');
  assert.match(header, /<!-- modelType: code -->/);
  assert.equal(/ticketDesk|manutencao|frota/iu.test(prompt), false);
  assert.match(promptFor('code'), /<!-- modelType: code -->/);
  assert.match(promptFor('reasoning'), /<!-- modelType: reasoning -->/);
});

void test('d1_495 s3 r1: the page calls authorizeRoute with the contract access, then the model body', async () => {
  useRealRouteCompiler();
  const io = memoryIo(files());
  const list = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY));
  assert.deepEqual(list.problems, [], list.problems.join('\n'));
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /authorizeRoute\(input, \{ actors: \["clerk"\], grants: \["readTickets"\] \}\)/);
  assert.match(page, /const actor = actorOf\(input\.ctx, roles\)/);
  const authAt = page.indexOf('authorizeRoute');
  const bodyAt = page.indexOf('callRead');
  assert.ok(authAt >= 0 && bodyAt > authAt);
  const pack = await routePackageText(io, STAGE_MODULE, 'desk.desk_readTicket');
  assert.match(pack, /kind: read/);
  const savePack = await routePackageText(io, STAGE_MODULE, 'desk.desk_saveTicket');
  assert.match(savePack, /kind: write/);
});

void test('d1_495 s3 r1: two routes join in the page file and compile, and the next round asks nothing', async () => {
  useRealRouteCompiler();
  const io = memoryIo(files());
  const list = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY));
  assert.deepEqual(list.problems, [], list.problems.join('\n'));
  const save = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_saveTicket', answer(SAVE_BODY));
  assert.deepEqual(save.problems, [], save.problems.join('\n'));
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /function desk_readTicket/);
  assert.match(page, /function desk_saveTicket/);
  assert.match(page, /layer_1_external\/assembly\.js/);
  assert.equal(page.includes('callUsecase'), false);
  const again = await routeWork(io, STAGE_MODULE);
  assert.equal(again.filter(row => row.pending).length, 0);
});

void test('d1_497 s9: for, push, map, filter and as pass; a port, authorizeRoute and a direct use case call do not', () => {
  const listed = route('desk_readTicket', ['ReadTicket'], 'desk.readTicket');
  const body = `const rows: string[] = [];
for (const item of ['a']) rows.push(item);
const mapped = rows.map(item => item);
const kept = mapped.filter(item => item.length > 0);
const id = pick(input.request.params, 'id') as string;
const data = await callRead(input.ctx, readTicket, { id });
return { ok: true, data, error: null };`;
  assert.deepEqual(checkRouteAnswer(listed, answer(body), ['NOT_FOUND'], READ_KINDS), []);
  const port = checkRouteAnswer(listed, answer(`${body}\nvoid ports.ticket;`), ['NOT_FOUND'], READ_KINDS);
  assert.ok(port.some(line => /does not use a port/u.test(line)));
  const auth = checkRouteAnswer(listed, answer(`${body}\nauthorizeRoute(input, { actors: [], grants: [] });`), ['NOT_FOUND'], READ_KINDS);
  assert.ok(auth.some(line => /authorization is written by the code/u.test(line)));
  const direct = checkRouteAnswer(listed, answer(`const data = await readTicket({ id: '' });\nreturn { ok: true, data, error: null };`), ['NOT_FOUND'], READ_KINDS);
  assert.ok(direct.some(line => /readTicket is called without callRead or callWrite/u.test(line)));
});

const LIST_BODY = (map: string): string => `const data = projectOutput({ vehicles }, { ${map} });\nreturn { ok: true, data, error: null };`;
const ITEM_LISTS = ['items.items'];

void test('d1_513 r1a: a projectOutput target inside a contract list needs [] on the target and the source', () => {
  const listed = route('desk_readTicket', ['ReadTicket'], 'desk.readTicket');
  const inside = checkRouteAnswer(listed, answer(LIST_BODY(`'items.items.id': 'vehicles.id'`)), ['NOT_FOUND'], READ_KINDS, ITEM_LISTS);
  assert.deepEqual(inside, ['output items.items.id is inside the list items.items of the contract: write the target as items.items[].id and the source as vehicles[].id']);
  assert.deepEqual(checkRouteAnswer(listed, answer(LIST_BODY(`'items.items[].id': 'vehicles[].id'`)), ['NOT_FOUND'], READ_KINDS, ITEM_LISTS), []);
  const targetOnly = checkRouteAnswer(listed, answer(LIST_BODY(`'items.items[].id': 'vehicles.id'`)), ['NOT_FOUND'], READ_KINDS, ITEM_LISTS);
  assert.equal(targetOnly.length, 1);
  const sourceOnly = checkRouteAnswer(listed, answer(LIST_BODY(`'items.items.id': 'vehicles[].id'`)), ['NOT_FOUND'], READ_KINDS, ITEM_LISTS);
  assert.equal(sourceOnly.length, 1);
  assert.deepEqual(checkRouteAnswer(listed, answer(LIST_BODY(`'items.items': 'vehicles'`)), ['NOT_FOUND'], READ_KINDS, ITEM_LISTS), []);
  assert.deepEqual(checkRouteAnswer(listed, answer(LIST_BODY(`'items.items.id': 'vehicles.id'`)), ['NOT_FOUND'], READ_KINDS, []), []);
  assert.deepEqual(checkRouteAnswer(listed, answer(LIST_BODY(`'items.items.id': 'vehicles.id'`)), ['NOT_FOUND'], READ_KINDS), []);
  const contract = `export interface Row { id: string; tags: string[] }\nexport interface Desk {\n  'desk.readTicket': { output: { items: { items: Row[] } } };\n}\n`;
  assert.deepEqual(outputListPaths(contract, 'desk.readTicket'), ['items.items', 'items.items.tags']);
});

void test('d1_495 s3 r1: authorizeRoute, roles, a port, and callRead on a write are refused', () => {
  const listed = route('desk_readTicket', ['ReadTicket'], 'desk.readTicket');
  const saving = route('desk_saveTicket', ['SaveTicket'], 'desk.saveTicket');
  const auth = checkRouteAnswer(listed, answer(`${READ_BODY}\nauthorizeRoute(input, { actors: [], grants: [] });`), ['NOT_FOUND'], READ_KINDS);
  assert.ok(auth.some(line => /authorization is written by the code/u.test(line)));
  const roles = checkRouteAnswer(listed, answer(`const roles = ['clerk'];\n${READ_BODY}`), ['NOT_FOUND'], READ_KINDS);
  assert.ok(roles.some(line => /authorization is written by the code/u.test(line)));
  const port = checkRouteAnswer(listed, answer(`${READ_BODY}\nvoid ports;`), ['NOT_FOUND'], READ_KINDS);
  assert.ok(port.some(line => /does not use a port/u.test(line)));
  const wrong = checkRouteAnswer(saving, answer(SAVE_BODY.replace('callWrite', 'callRead')), ['NOT_FOUND'], SAVE_KINDS);
  assert.ok(wrong.some(line => /callRead is for a use case that only reads/u.test(line)));
  const outside = checkRouteAnswer(listed, answer(READ_BODY.replace('readTicket', 'inventTicket')), ['NOT_FOUND'], READ_KINDS);
  assert.ok(outside.some(line => /inventTicket is not a candidate/u.test(line)));
});

void test('d1_495 s3 r1: a route without access, and a grant outside the authority map, throw', () => {
  assert.throws(() => routeAccess('export const desk = { "desk.other": { input: {} } } as const;\n', 'desk.other', AUTHORITY), /has no access in the contract/u);
  const contract = CONTRACT.replace("grants: ['readTickets']", "grants: ['missingGrant']");
  assert.throws(() => routeAccess(contract, 'desk.readTicket', AUTHORITY), /missingGrant is not in the authority map/u);
});

void test('d1_495 s3: a route that cannot be calculated is written with the declared error and a note', async () => {
  useRealRouteCompiler();
  const stored = files();
  const def = parse(stored[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.defs.ts`] ?? '') as { routes: L1EndpointProse[] };
  def.routes.push(route('countOpen', ['ReadTicket'], 'desk.countOpen'));
  stored[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.defs.ts`] = `export const definition = ${JSON.stringify(def)} as const;\n`;
  stored[`l2/${STAGE_MODULE}/web/contracts/desk.ts`] = `${CONTRACT}\nexport const extra = { 'desk.countOpen': { access: { actors: ['clerk'], grants: ['readTickets'], scope: 'organization' } } };\nexport interface MoreRoutes { 'desk.countOpen': { input: Record<string, never> } }\n`;
  const io = memoryIo(stored);
  const note = 'the candidates do not say how to count open tickets';
  const body = `throw new AppError('NOT_FOUND', 'The candidates do not say how to count open tickets.', STATUS.unavailable);`;
  const gap = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.countOpen', answer(body, note));
  assert.equal(gap.outcome, 'accepted');
  assert.ok(gap.problems.includes(note));
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /NOT_FOUND/);
  const again = await routeWork(io, STAGE_MODULE);
  assert.equal(again.find(row => row.name === 'desk.countOpen')?.pending, false);
});

void test('d1_495 s3 + d1_497 s8b: the fourth tsc refusal writes a declared phrase, and the tsc stays on the unit', async () => {
  useRouteCompiler(() => 'http_controllers/desk.ts(1,1): error TS2322: Type number is not assignable to type string.');
  const io = memoryIo(files());
  const aliases: Array<'code' | 'reasoning'> = [];
  for (let call = 0; call < 4; call += 1) {
    aliases.push(await promptAlias(io, STAGE_MODULE, 'desk.desk_readTicket'));
    await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY));
  }
  assert.deepEqual(aliases, ['code', 'code', 'reasoning', 'reasoning']);
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /NOT_FOUND/);
  assert.match(page, /route desk_readTicket was not generated/);
  assert.equal(/error TS/u.test(page), false);
  assert.equal(/\.ts\(/u.test(page), false);
  const unit = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_readTicket.json`] ?? '{}') as { problems: string[]; reportNote: string };
  assert.match(unit.problems.join('\n'), /error TS2322/u);
  assert.match(unit.problems.join('\n'), /http_controllers\/desk\.ts/u);
  assert.match(unit.reportNote, /error TS2322/u);
  const again = await routeWork(io, STAGE_MODULE);
  assert.equal(again.find(row => row.name === 'desk.desk_readTicket')?.pending, false);
  useRealRouteCompiler();
});

void test('d1_497 s8c: two conference refusals write the declared body, and the unit keeps notGenerated', async () => {
  useRealRouteCompiler();
  const io = memoryIo(files());
  const refused = `${READ_BODY}\nvoid ports;`;
  const first = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(refused));
  assert.equal(first.outcome, 'repair');
  const second = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(refused));
  assert.equal(second.outcome, 'accepted');
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /function desk_readTicket/);
  assert.match(page, /NOT_FOUND/);
  assert.match(page, /route desk_readTicket was not generated/);
  assert.equal(/void ports/u.test(page), false);
  const unit = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_readTicket.json`] ?? '{}') as { status: string; reportNote: string };
  assert.equal(unit.status, 'accepted');
  assert.match(unit.reportNote, /^notGenerated: desk\.desk_readTicket: /u);
  assert.match(unit.reportNote, /does not use a port/u);
  const again = await routeWork(io, STAGE_MODULE);
  assert.equal(again.find(row => row.name === 'desk.desk_readTicket')?.pending, false);
});

const FLEET = 'manutencaoFrota';
const FLEET_FIXTURE = join(here, '../../emitters/fixtures/d1497s4');
const FLEET_ROUTE = 'inicio_motorista.manutencaoFrota_inicio_motorista_listarVeiculosAtribuidos';
const FLEET_CONTRACT = `l2/${FLEET}/web/contracts/inicio_motorista.defs.ts`;

function fleetRouteFiles(withContract: boolean): Record<string, string> {
  const stored: Record<string, string> = {
    [`${FLEET}/layer_1_external/http_controllers/inicio_motorista.defs.ts`]: readFileSync(join(FLEET_FIXTURE, `l1/${FLEET}/layer_1_external/http_controllers/inicio_motorista.defs.ts`), 'utf8'),
    [`${FLEET}/layer_1_external/auth/authorityMap.defs.ts`]: readFileSync(join(FLEET_FIXTURE, `l1/${FLEET}/layer_1_external/auth/authorityMap.defs.ts`), 'utf8'),
  };
  if (withContract) stored[FLEET_CONTRACT] = readFileSync(join(FLEET_FIXTURE, FLEET_CONTRACT), 'utf8');
  return stored;
}

void test('d1_497 s7a: l2/ is level 2 and l2abc/ stays on level 1', () => {
  const contract = infoOfModuleRef(102047, 'l2/x/a.defs.ts');
  assert.equal(contract.level, 2);
  assert.equal(contract.folder, 'x');
  assert.equal(contract.shortName, 'a');
  const moduleFolder = infoOfModuleRef(102047, 'l2abc/x/a.defs.ts');
  assert.equal(moduleFolder.level, 1);
  assert.equal(moduleFolder.folder, 'l2abc/x');
});

void test('d1_497 s7a: a real route package contains the level-2 contract and routeAccess accepts it', async () => {
  const stored = fleetRouteFiles(true);
  const io = memoryIo(stored);
  const pack = await routePackageText(io, FLEET, FLEET_ROUTE);
  assert.match(pack, /VeiculoAtribuido/);
  assert.doesNotThrow(() => routeAccess(stored[FLEET_CONTRACT] ?? '', 'manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos', stored[`${FLEET}/layer_1_external/auth/authorityMap.defs.ts`] ?? ''));
});

void test('d1_497 s7a: a missing contract is a declared error', async () => {
  const io = memoryIo(fleetRouteFiles(false));
  await assert.rejects(() => routePackageText(io, FLEET, FLEET_ROUTE), /the contract l2\/manutencaoFrota\/web\/contracts\/inicio_motorista\.defs\.ts is absent/u);
  await assert.rejects(() => acceptRoute(io, 102047, FLEET, FLEET_ROUTE, answer('return { ok: true, data: null, error: null };')), /the contract l2\/manutencaoFrota\/web\/contracts\/inicio_motorista\.defs\.ts is absent/u);
});

void test('d1_497 s7d: two paid answers of 0.01 and 0.02 under a ceiling of 0.02 stop the next call', async () => {
  useRouteCompiler(() => '');
  const io = memoryIo(files());
  await openRun(io, STAGE_MODULE, 'task-cost', 10, 0.02);
  const first = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY), ['provider: openai model:m cost:$0.01 llmTime: 00:00:01']);
  assert.equal(first.outcome, 'accepted');
  const second = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_saveTicket', answer(SAVE_BODY), ['provider: openai model:m cost:$0.02 llmTime: 00:00:01']);
  assert.equal(second.outcome, 'accepted');
  const run = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/_run.json`] ?? '{}') as { cost: number; active: boolean; stoppedBy: string };
  assert.equal(Number(run.cost.toFixed(4)), 0.03);
  assert.equal(run.active, false);
  assert.equal(run.stoppedBy, 'cost');
  assert.equal(await gateCall(io, STAGE_MODULE, 'task-cost'), 'cost');
  useRealRouteCompiler();
});

void test('d1_506 s3: a route whose use case has no .ts is written with the declared body', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: 'export {};\n' })));
  const stored = files();
  delete stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`];
  const io = memoryIo(stored);
  await prepareDeclarations(io, PROJECT, STAGE_MODULE);
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /function desk_saveTicket\(/);
  assert.match(page, /throw new AppError\(/);
  assert.match(page, /route desk_saveTicket was not generated/);
  const unit = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_saveTicket.json`] ?? '{}') as { status: string; body: string; reportNote: string };
  assert.equal(unit.status, 'accepted');
  assert.equal(unit.body, '  throw new AppError("NOT_FOUND", "route desk_saveTicket was not generated", STATUS.unavailable);');
  assert.match(unit.reportNote, /^notGenerated: desk\.desk_saveTicket: use case SaveTicket not generated/u);
  const work = await routeWork(io, STAGE_MODULE);
  assert.equal(work.find(row => row.name === 'desk.desk_saveTicket')?.pending, false);
  useRealDeclarationBuilder();
});

void test('d1_506 s3: a notGenerated record whose function is absent returns to pending', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: 'export {};\n' })));
  const stored = files();
  delete stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`];
  const io = memoryIo(stored);
  await prepareDeclarations(io, PROJECT, STAGE_MODULE);
  delete io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`];
  const work = await routeWork(io, STAGE_MODULE);
  assert.equal(work.find(row => row.name === 'desk.desk_saveTicket')?.pending, true);
  assert.equal(work.find(row => row.name === 'desk.desk_saveTicket')?.reason, 'pending');
  useRealDeclarationBuilder();
});

void test('d1_506 s3: an accepted route whose function is on the page stays kept', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: 'export {};\n' })));
  useRealRouteCompiler();
  const stored = files();
  delete stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`];
  const io = memoryIo(stored);
  await prepareDeclarations(io, PROJECT, STAGE_MODULE);
  const list = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY));
  assert.equal(list.outcome, 'accepted');
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /function desk_readTicket\(/);
  assert.match(page, /function desk_saveTicket\(/);
  const work = await routeWork(io, STAGE_MODULE);
  const kept = work.find(item => item.name === 'desk.desk_readTicket');
  assert.equal(kept?.pending, false);
  assert.equal(kept?.reason, 'kept: file exists');
  assert.equal(work.find(item => item.name === 'desk.desk_saveTicket')?.pending, false);
  useRealDeclarationBuilder();
});

void test('d1_508 s6a: a named accepted route is pending and reopened', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: 'export {};\n' })));
  useRealRouteCompiler();
  const io = memoryIo(files());
  const list = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY));
  assert.equal(list.outcome, 'accepted');
  await countRouteCall(io, STAGE_MODULE, 'desk.desk_readTicket');
  const pick = { onlyUnits: ['desk.desk_readTicket'], reopenNamed: true, dry: false };
  const work = await routeWork(io, STAGE_MODULE, pick);
  const named = work.find(item => item.name === 'desk.desk_readTicket');
  assert.equal(named?.pending, true);
  assert.equal(named?.reason, 'pending');
  await resetRouteRound(io, STAGE_MODULE, 'desk.desk_readTicket', pick.onlyUnits.includes('desk.desk_readTicket'));
  const unit = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_readTicket.json`] ?? '{}') as { status: string; calls: number };
  assert.equal(unit.status, 'pending');
  assert.equal(unit.calls, 0);
  useRealDeclarationBuilder();
});

void test('d1_508 s6a: a named notGenerated route is pending', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: 'export {};\n' })));
  const stored = files();
  delete stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.ts`];
  const io = memoryIo(stored);
  await prepareDeclarations(io, PROJECT, STAGE_MODULE);
  const work = await routeWork(io, STAGE_MODULE, { onlyUnits: ['desk.desk_saveTicket'], reopenNamed: true });
  const named = work.find(row => row.name === 'desk.desk_saveTicket');
  assert.equal(named?.pending, true);
  assert.equal(named?.reason, 'pending');
  useRealDeclarationBuilder();
});

void test('d1_508 s6a: an accepted route outside onlyUnits stays kept', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: 'export {};\n' })));
  useRealRouteCompiler();
  const io = memoryIo(files());
  const list = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY));
  assert.equal(list.outcome, 'accepted');
  const work = await routeWork(io, STAGE_MODULE, { onlyUnits: ['desk.desk_saveTicket'], reopenNamed: true });
  const kept = work.find(item => item.name === 'desk.desk_readTicket');
  assert.equal(kept?.pending, false);
  assert.equal(kept?.reason, 'kept: file exists');
  useRealDeclarationBuilder();
});

void test('d1_508 s6a: onlyUnits accepts a route key and refuses a space or a slash', () => {
  const base = { project: PROJECT, module: STAGE_MODULE, scope: STAGE_MODULE, target: '', force: false };
  const ok = parseM12StepInvocation(JSON.stringify({ ...base, onlyUnits: ['page.fn_com_underscore'] }), PROJECT);
  assert.equal(ok.kind, 'run');
  if (ok.kind === 'run') assert.deepEqual(ok.onlyUnits, ['page.fn_com_underscore']);
  const space = parseM12StepInvocation(JSON.stringify({ ...base, onlyUnits: ['page.fn com'] }), PROJECT);
  assert.equal(space.kind, 'refusal');
  if (space.kind === 'refusal') assert.equal(space.diagnostic, 'M12_ARGS_ONLY');
  const slash = parseM12StepInvocation(JSON.stringify({ ...base, onlyUnits: ['page/fn'] }), PROJECT);
  assert.equal(slash.kind, 'refusal');
  if (slash.kind === 'refusal') assert.equal(slash.diagnostic, 'M12_ARGS_ONLY');
});

void test('d1_508 s6a: dry names the reopen without asking the other route', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: 'export {};\n' })));
  useRealRouteCompiler();
  const io = memoryIo(files());
  await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY));
  const work = await routeWork(io, STAGE_MODULE, { onlyUnits: ['desk.desk_readTicket'], reopenNamed: true, dry: true });
  assert.equal(work.find(item => item.name === 'desk.desk_readTicket')?.reason, 'would reopen: named in only');
  useRealDeclarationBuilder();
});

function withSkipRoute(stored: Record<string, string>): void {
  const contract = stored[`l2/${STAGE_MODULE}/web/contracts/desk.ts`] ?? '';
  stored[`l2/${STAGE_MODULE}/web/contracts/desk.ts`] = contract.replace(
    "  'desk.saveTicket': {\n    access: { actors: ['clerk'], grants: ['saveTickets'], scope: 'organization' }\n  }",
    "  'desk.saveTicket': {\n    access: { actors: ['clerk'], grants: ['saveTickets'], scope: 'organization' }\n  },\n  'desk.skipTicket': {\n    access: { actors: ['clerk'], grants: ['readTickets'], scope: 'organization' }\n  }",
  );
  const ref = `${STAGE_MODULE}/layer_1_external/http_controllers/desk.defs.ts`;
  const start = (stored[ref] ?? '').indexOf('{');
  const end = (stored[ref] ?? '').lastIndexOf('}');
  const page = JSON.parse((stored[ref] ?? '').slice(start, end + 1)) as { routes: L1EndpointProse[] };
  page.routes.push(route('desk_skipTicket', ['ReadTicket'], 'desk.skipTicket'));
  stored[ref] = `export const definition = ${JSON.stringify(page)} as const;\n`;
}

void test('d1_511 s4b: a named repair stays on the page as a declared error, and a route never asked stays absent', async () => {
  useRealRouteCompiler();
  const stored = files();
  withSkipRoute(stored);
  const io = memoryIo(stored);
  assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY))).outcome, 'accepted');
  assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_saveTicket', answer(SAVE_BODY))).outcome, 'accepted');
  await resetRouteRound(io, STAGE_MODULE, 'desk.desk_saveTicket', true);
  useRouteCompiler(() => 'error TS2345: string[] is not a record');
  const refused = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_saveTicket', answer('const bad: number = "x";'));
  assert.equal(refused.outcome, 'repair');
  const raw = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_saveTicket.json`] ?? '{}') as { compileAttempts?: number };
  assert.equal(raw.compileAttempts, 1);
  await declareOpenRoutes(io, PROJECT, STAGE_MODULE);
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /function desk_readTicket\(/);
  assert.match(page, /function desk_saveTicket\(/);
  assert.match(page, /route desk_saveTicket was not generated/);
  assert.equal(page.includes('const bad'), false);
  assert.equal(page.includes('function desk_skipTicket('), false);
  assert.deepEqual(routeKeysOf(page).sort(), ['desk.readTicket', 'desk.saveTicket']);
  const coverage = await hexCoverage(io, STAGE_MODULE);
  assert.equal(coverage.routes.notGenerated, 1);
  assert.deepEqual(coverage.routes.absent, ['desk.desk_skipTicket']);
  const unit = JSON.parse(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_saveTicket.json`] ?? '{}') as { status: string; reportNote: string; body: string };
  assert.equal(unit.status, 'repair');
  assert.match(unit.reportNote, /^notGenerated: desk\.desk_saveTicket: /u);
  assert.match(unit.body, /route desk_saveTicket was not generated/);
  assert.equal((await repairList(io, STAGE_MODULE)).repair.includes('desk.desk_saveTicket'), false);
  const snapshot = page;
  const record = io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_saveTicket.json`];
  await declareOpenRoutes(io, PROJECT, STAGE_MODULE);
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`], snapshot);
  assert.equal(io.files[`${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_saveTicket.json`], record);
  useRealRouteCompiler();
});

void test('d1_511 s4b: a page whose only route is in repair is rewritten with the declared error', async () => {
  useRealRouteCompiler();
  const stored = files();
  const ref = `${STAGE_MODULE}/layer_1_external/http_controllers/desk.defs.ts`;
  const start = (stored[ref] ?? '').indexOf('{');
  const end = (stored[ref] ?? '').lastIndexOf('}');
  const pageDef = JSON.parse((stored[ref] ?? '').slice(start, end + 1)) as { routes: L1EndpointProse[] };
  pageDef.routes = pageDef.routes.filter(item => item.function === 'desk_readTicket');
  stored[ref] = `export const definition = ${JSON.stringify(pageDef)} as const;\n`;
  const io = memoryIo(stored);
  assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY))).outcome, 'accepted');
  const oldPage = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  await resetRouteRound(io, STAGE_MODULE, 'desk.desk_readTicket', true);
  useRouteCompiler(() => 'error TS2345: string[] is not a record');
  const refused = await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer('const bad: number = "x";'));
  assert.equal(refused.outcome, 'repair');
  assert.equal(io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`], oldPage);
  await declareOpenRoutes(io, PROJECT, STAGE_MODULE);
  const page = io.files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] ?? '';
  assert.match(page, /function desk_readTicket\(/);
  assert.match(page, /route desk_readTicket was not generated/);
  assert.equal(page.includes('pick(input.request.params'), false);
  assert.deepEqual(routeKeysOf(page), ['desk.readTicket']);
  const coverage = await hexCoverage(io, STAGE_MODULE);
  assert.equal(coverage.routes.notGenerated, 1);
  assert.deepEqual(coverage.routes.absent, []);
  useRealRouteCompiler();
});

const HELPER_SOURCE = `export const MODULE = 'desk';
export const entries = [] as const;

/** A 403 when the caller has none of the actors. */
export function authorizeRoute(input: { ctx: unknown }, route: { actors: readonly string[] }): string[] {
  return [...route.actors];
}
export function actorOf(ctx: { id: string }, roles: readonly string[]): { roles: string[] } {
  return { roles: [...roles] };
}

/** The output of the route from the results of its calls. */
export function projectOutput(results: Record<string, unknown>, map: Readonly<Record<string, string>>): Record<string, unknown> {
  return { stamped: true, results, map };
}
export function pick(value: unknown, path: string): unknown {
  return value ?? path;
}
export function checkInput(params: unknown): unknown {
  return params;
}
`;

void test('d1_511 s4c: assembly helpers keep the signature and the JSDoc, and drop the code-written calls', () => {
  const text = assemblyHelpers(HELPER_SOURCE);
  assert.match(text, /\/\*\* The output of the route from the results of its calls\. \*\//);
  assert.match(text, /export function projectOutput\(results: Record<string, unknown>, map: Readonly<Record<string, string>>\): Record<string, unknown>/);
  assert.match(text, /export function pick\(value: unknown, path: string\): unknown/);
  assert.equal(text.includes('authorizeRoute'), false);
  assert.equal(text.includes('actorOf'), false);
  assert.equal(text.includes('checkInput'), false);
  assert.equal(text.includes('stamped'), false);
  assert.equal(text.includes('MODULE'), false);
  const pack = routePackage({
    route: route('desk_readTicket', ['ReadTicket'], 'desk.readTicket'),
    page: 'desk',
    contractText: '',
    declarations: {},
    kinds: {},
    authorityText: '',
    errorCodes: [],
    helpers: text,
  });
  const section = pack.indexOf('## Helpers of the page');
  const next = pack.indexOf('## Error category to status');
  assert.ok(section >= 0 && next > section);
  assert.match(pack.slice(section, next), /projectOutput\(results: Record<string, unknown>, map: Readonly<Record<string, string>>\)/);
  assert.equal(pack.includes('checkInput'), false);
  const empty = routePackage({
    route: route('desk_readTicket', ['ReadTicket'], 'desk.readTicket'),
    page: 'desk',
    contractText: '',
    declarations: {},
    kinds: {},
    authorityText: '',
    errorCodes: [],
    helpers: assemblyHelpers(''),
  });
  assert.match(empty, /## Helpers of the page\n\(none\)/);
});

void test('d1_512 g4: the package states the platform guarantee and each candidate description', async () => {
  const pack = routePackage({
    route: route('desk_readTicket', ['ReadTicket', 'Bare'], 'desk.readTicket'),
    page: 'desk',
    contractText: '',
    declarations: { ReadTicket: 'export function readTicket(): void;', Bare: '' },
    kinds: { ReadTicket: 'read', Bare: 'write' },
    authorityText: '',
    errorCodes: [],
    helpers: '',
    descriptions: { ReadTicket: 'List the tickets.' },
  });
  const helpers = pack.indexOf('## Helpers of the page');
  const guarantees = pack.indexOf('## Platform guarantees');
  const errors = pack.indexOf('## Error category to status');
  assert.ok(helpers >= 0 && guarantees > helpers && errors > guarantees);
  assert.match(pack, new RegExp(PLATFORM_GUARANTEE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(pack, /### ReadTicket\nkind: read\ndescription: List the tickets\.\n```ts/);
  assert.match(pack, /### Bare\nkind: write\n```ts\n\(declaration missing\)/);
  assert.equal(pack.includes('### Bare\nkind: write\ndescription:'), false);
  const stored = files();
  stored[`${STAGE_MODULE}/layer_2_application/usecases/ReadTicket.defs.ts`] = 'export const definition = { "schemaVersion": "2026-12-17-l1-usecase-v2", "artifactType": "l1Usecase", "name": "ReadTicket", "description": "Read one ticket.", "transaction": false } as const;\n';
  const live = await routePackageText(memoryIo(stored), STAGE_MODULE, 'desk.desk_readTicket');
  assert.match(live, /kind: read\ndescription: Read one ticket\./);
  const save = await routePackageText(memoryIo(stored), STAGE_MODULE, 'desk.desk_saveTicket');
  assert.equal(save.includes('description:'), false);
});

const ITEM_TYPE = `/// <mls fileReference="item"/>
import type { Part } from '/_1_/l1/desk/layer_3_domain/entities/Part.js';
export const storage = "tdm" as const;
export type Item = {
  /** writtenBy: module */
  holder: Part;
};
`;
const PART_TYPE = `export const storage = "tdm" as const;
export type Part = {
  /** derived */
  leafName?: string;
  title: string;
};
`;
const ITEM_ONTOLOGY = `export const item = {
  "record": { "fields": {
    "holder": { "type": "record", "description": "The part this item holds." },
    "note": { "type": "string" }
  } }
} as const;
`;

void test('d1_512 g8: the package closes the entity types the candidates cite', async () => {
  const stored = files();
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/ReadTicket.d.ts`] = `import type { Item } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_3_domain/entities/Item.js';\nexport function readTicket(input: { holder: Item }): Promise<{ holder: Item }>;\n`;
  stored[`${STAGE_MODULE}/layer_3_domain/entities/Item.ts`] = ITEM_TYPE;
  stored[`${STAGE_MODULE}/layer_3_domain/entities/Part.ts`] = PART_TYPE;
  stored[`l4/${STAGE_MODULE}/ontology/Item.defs.ts`] = ITEM_ONTOLOGY;
  const pack = await routePackageText(memoryIo(stored), STAGE_MODULE, 'desk.desk_readTicket');
  const section = pack.slice(pack.indexOf('## Entity types'), pack.indexOf('## Helpers of the page'));
  const itemAt = section.indexOf('### Item');
  const partAt = section.indexOf('### Part');
  assert.ok(itemAt >= 0 && partAt > itemAt);
  assert.equal(section.split('### Part').length, 2);
  assert.equal(section.split('### Item').length, 2);
  assert.match(section, /\/\*\* derived \*\/\n  leafName\?: string;/);
  assert.match(section, /- holder: The part this item holds\./);
  assert.equal(section.includes('- note:'), false);
  assert.equal(section.includes('export const storage'), false);
  assert.equal(section.includes('import type'), false);
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/ReadTicket.d.ts`] = `import type { Gone } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_3_domain/entities/Gone.js';\nexport function readTicket(): void;\n`;
  const skipped = await routePackageText(memoryIo(stored), STAGE_MODULE, 'desk.desk_readTicket');
  assert.match(skipped, /## Entity types\nEntity types: Gone missing/);
  assert.equal(skipped.slice(skipped.indexOf('## Entity types'), skipped.indexOf('## Helpers of the page')).includes('(none)'), false);
  const bare = routePackage({
    route: route('desk_readTicket', [], 'desk.readTicket'),
    page: 'desk',
    contractText: '',
    declarations: {},
    kinds: {},
    authorityText: '',
    errorCodes: [],
    helpers: '',
  });
  assert.match(bare, /## Entity types\n\(none\)/);
});

void test('d1_512 g8b: a cited entity without a type is named, not skipped', async () => {
  const cited = (name: string) => `import type { ${name} } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_3_domain/entities/${name}.js';\nexport function readTicket(): void;\n`;
  const sectionOf = (pack: string): string => pack.slice(pack.indexOf('## Entity types'), pack.indexOf('## Helpers of the page'));
  const stored = files();
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/ReadTicket.d.ts`] = cited('Gone');
  const onlyMissing = sectionOf(await routePackageText(memoryIo(stored), STAGE_MODULE, 'desk.desk_readTicket'));
  assert.match(onlyMissing, /Entity types: Gone missing/);
  assert.equal(onlyMissing.includes('(none)'), false);
  stored[`${STAGE_MODULE}/layer_3_domain/entities/Item.ts`] = ITEM_TYPE;
  stored[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/ReadTicket.d.ts`] = `import type { Item } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_3_domain/entities/Item.js';\nimport type { Gone } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_3_domain/entities/Gone.js';\nexport function readTicket(): void;\n`;
  delete stored[`${STAGE_MODULE}/layer_3_domain/entities/Part.ts`];
  const mixed = sectionOf(await routePackageText(memoryIo(stored), STAGE_MODULE, 'desk.desk_readTicket'));
  const itemAt = mixed.indexOf('### Item');
  const goneAt = mixed.indexOf('Entity types: Gone missing');
  const partAt = mixed.indexOf('Entity types: Part missing');
  assert.ok(itemAt >= 0 && goneAt > itemAt && partAt > goneAt);
  assert.equal(mixed.includes('(none)'), false);
  const bare = routePackage({
    route: route('desk_readTicket', [], 'desk.readTicket'),
    page: 'desk',
    contractText: '',
    declarations: {},
    kinds: {},
    authorityText: '',
    errorCodes: [],
    helpers: '',
  });
  assert.match(bare, /## Entity types\n\(none\)/);
  const present = files();
  present[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/ReadTicket.d.ts`] = cited('Item');
  present[`${STAGE_MODULE}/layer_3_domain/entities/Item.ts`] = ITEM_TYPE;
  present[`${STAGE_MODULE}/layer_3_domain/entities/Part.ts`] = PART_TYPE;
  const complete = await repairList(memoryIo(present), STAGE_MODULE);
  assert.equal(complete.report.includes('Entity types:'), false);
  const gap = files();
  gap[`${STAGE_MODULE}/pipeline/agentMaterializeL1/declarations/ReadTicket.d.ts`] = cited('Gone');
  const listed = await repairList(memoryIo(gap), STAGE_MODULE);
  assert.match(listed.report, /desk\.desk_readTicket:[\s\S]*\nEntity types: Gone missing/);
  assert.equal(listed.report.includes('desk.desk_saveTicket') && listed.report.split('desk.desk_saveTicket')[1]?.includes('Entity types:'), false);
  const shell = `import type { Other } from '/_${PROJECT}_/l1/${STAGE_MODULE}/layer_3_domain/entities/Other.js';\nexport const storage = "tdm" as const;\n`;
  gap[`${STAGE_MODULE}/layer_3_domain/entities/Gone.ts`] = shell;
  const noType = sectionOf(await routePackageText(memoryIo(gap), STAGE_MODULE, 'desk.desk_readTicket'));
  assert.match(noType, /Entity types: Gone missing/);
  assert.match(noType, /Entity types: Other missing/);
});

void test('d1_511 s4c: a route package without assembly.ts says the helpers are none', async () => {
  const stored = files();
  delete stored[`${STAGE_MODULE}/layer_1_external/assembly.ts`];
  const pack = await routePackageText(memoryIo(stored), STAGE_MODULE, 'desk.desk_readTicket');
  assert.match(pack, /## Helpers of the page\n\(none\)/);
});

void test('d1_497 s7a: contractImport does not duplicate the project prefix', () => {
  const page = 'l2/desk/web/contracts/desk.defs.ts';
  assert.equal(contractImport(102047, `_102047_/${page}`), `/_102047_/${page.replace(/\.defs\.ts$/u, '.defs.js')}`);
  assert.equal(contractImport(102047, `/_102047_/${page}`), `/_102047_/${page.replace(/\.defs\.ts$/u, '.defs.js')}`);
  assert.equal(contractImport(102047, page), `/_102047_/${page.replace(/\.defs\.ts$/u, '.defs.js')}`);
  for (const value of [`/_102047_/${page}`, `_102047_/${page}`, page]) {
    assert.equal(contractImport(102047, value).includes('/_102047_/_102047_/'), false);
  }
});

void test('d1_547 s5: the package of a route carries the rules and the refusals of each candidate, and a body that only answers unavailable is named', async () => {
  const stored = files();
  stored[`${STAGE_MODULE}/layer_2_application/usecases/SaveTicket.defs.ts`] = 'export const definition = { "schemaVersion": "2026-12-17-l1-usecase-v2", "artifactType": "l1Usecase", "name": "SaveTicket", "transaction": true, "rules": [{ "rule": "oneTitle", "how": "Refuse with titleTaken." }], "errors": [{ "code": "titleTaken", "category": "conflict", "defaultTextEn": "The title is taken." }] } as const;\n';
  const io = memoryIo(stored);
  const pack = await routePackageText(io, STAGE_MODULE, 'desk.desk_saveTicket');
  assert.match(pack, /Rules:\n- oneTitle: Refuse with titleTaken\./u);
  assert.match(pack, /Refusals:\n- titleTaken \(conflict\): The title is taken\./u);
  assert.doesNotMatch(await routePackageText(io, STAGE_MODULE, 'desk.desk_readTicket'), /Rules:|Refusals:/u);
  useRealRouteCompiler();
  const stub = `throw new AppError('NOT_DEFINED', 'no', STATUS.unavailable);`;
  await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(stub, 'no candidate'));
  assert.match((await repairList(io, STAGE_MODULE)).report, /desk\.desk_readTicket: the body only throws unavailable/u);
});

const DESK_PAGE = `${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`;
const DESK_RECORD = `${STAGE_MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_readTicket.json`;

async function deskWithPage(): Promise<ReturnType<typeof memoryIo>> {
  useRealRouteCompiler();
  const io = memoryIo(files());
  assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(READ_BODY))).outcome, 'accepted');
  assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_saveTicket', answer(SAVE_BODY))).outcome, 'accepted');
  return io;
}

const dropRecords = (io: ReturnType<typeof memoryIo>): void => {
  for (const ref of Object.keys(io.files)) if (ref.includes('/pipeline/agentMaterializeL1/routes/')) delete io.files[ref];
};
const askedOf = async (io: ReturnType<typeof memoryIo>, taskId: string): Promise<string[]> => (await routeWork(io, STAGE_MODULE, { taskId })).filter(row => row.pending).map(row => row.name);

void test('d1_552 s1: with no record and the page on disk, no route is asked', async () => {
  const io = await deskWithPage();
  for (const ref of Object.keys(io.files)) if (ref.includes('/pipeline/')) delete io.files[ref];
  const work = await routeWork(io, STAGE_MODULE, { taskId: 'task-b' });
  assert.deepEqual(work.map(row => [row.pending, row.reason]), [[false, 'kept: file exists'], [false, 'kept: file exists']]);
});

void test('d1_552 s1: a ready route whose body only throws, with no record, is not asked', async () => {
  useRealRouteCompiler();
  const io = memoryIo(files());
  const stub = `throw new AppError('NOT_FOUND', 'no candidate', STATUS.unavailable);`;
  await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_readTicket', answer(stub, 'no candidate'));
  await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_saveTicket', answer(SAVE_BODY));
  dropRecords(io);
  assert.deepEqual(await askedOf(io, 'task-b'), []);
});

void test('d1_552 s1: a failure record is work in the next run and not in the same one, and it stays until an answer closes it', async () => {
  const io = await deskWithPage();
  const name = 'desk.desk_readTicket';
  await resetRouteRound(io, STAGE_MODULE, name, true, 'task-a');
  const refused = `${READ_BODY}\nvoid ports;`;
  for (let call = 0; call < 2; call += 1) {
    await countRouteCall(io, STAGE_MODULE, name, 'task-a');
    await acceptRoute(io, PROJECT, STAGE_MODULE, name, answer(refused));
  }
  assert.deepEqual(await askedOf(io, 'task-a'), []);
  assert.deepEqual(await askedOf(io, 'task-b'), [name]);
  await resetRouteRound(io, STAGE_MODULE, name, false, 'task-b');
  // Opened and never asked: the next run still sees the failure, and the page keeps the declared route.
  assert.deepEqual(await askedOf(io, 'task-c'), [name]);
  await acceptRoute(io, PROJECT, STAGE_MODULE, 'desk.desk_saveTicket', answer(SAVE_BODY));
  assert.match(io.files[DESK_PAGE] ?? '', /route desk_readTicket was not generated/u);
  await resetRouteRound(io, STAGE_MODULE, name, false, 'task-c');
  await countRouteCall(io, STAGE_MODULE, name, 'task-c');
  assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, name, answer(refused))).outcome, 'repair');
  assert.deepEqual(await askedOf(io, 'task-c'), [name]);
  assert.deepEqual((await repairList(io, STAGE_MODULE)).repair, [name]);
  await countRouteCall(io, STAGE_MODULE, name, 'task-c');
  assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, name, answer(READ_BODY))).outcome, 'accepted');
  const record = JSON.parse(io.files[DESK_RECORD] ?? '{}') as { reportNote?: string; retrying?: boolean };
  assert.deepEqual([record.reportNote, record.retrying], [undefined, undefined]);
  assert.deepEqual(await askedOf(io, 'task-d'), []);
});

void test('d1_552 s1: a page with one route to redo and no records comes out with every route', async () => {
  const io = await deskWithPage();
  dropRecords(io);
  const stored: Record<string, string> = { ...io.files };
  withSkipRoute(stored);
  const contractRef = `l2/${STAGE_MODULE}/web/contracts/desk.ts`;
  stored[contractRef] = `${stored[contractRef]}\nexport interface SkipRoutes { 'desk.skipTicket': { input: { id: string } } }\n`;
  Object.assign(io.files, stored);
  const work = await routeWork(io, STAGE_MODULE, { taskId: 'task-b' });
  assert.deepEqual(work.map(row => [row.name, row.pending, row.rewrite === true]), [
    ['desk.desk_readTicket', true, true],
    ['desk.desk_saveTicket', true, true],
    ['desk.desk_skipTicket', true, false],
  ]);
  assert.match(work[0]?.reason ?? '', /joined again \(desk\.desk_skipTicket\)/u);
  for (const row of work) await resetRouteRound(io, STAGE_MODULE, row.name, row.rewrite === true, 'task-b');
  const bodies: Record<string, string> = { 'desk.desk_readTicket': READ_BODY, 'desk.desk_saveTicket': SAVE_BODY, 'desk.desk_skipTicket': READ_BODY };
  for (const row of work) {
    await countRouteCall(io, STAGE_MODULE, row.name, 'task-b');
    assert.equal((await acceptRoute(io, PROJECT, STAGE_MODULE, row.name, answer(bodies[row.name] ?? ''))).outcome, 'accepted');
  }
  const page = io.files[DESK_PAGE] ?? '';
  for (const fn of ['desk_readTicket', 'desk_saveTicket', 'desk_skipTicket']) assert.match(page, new RegExp(`function ${fn}\\(`, 'u'));
  assert.deepEqual(await askedOf(io, 'task-c'), []);
});
