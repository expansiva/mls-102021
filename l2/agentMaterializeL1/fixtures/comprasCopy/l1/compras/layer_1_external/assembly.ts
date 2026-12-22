/// <mls fileReference="_102047_/l1/compras/layer_1_external/assembly.ts" enhancement="_blank"/>

import { AppError, type IRequestEnvelope, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { createMdmFacade } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';
import type { Ports, SessionActor } from '/_102047_/l1/compras/layer_2_application/ports/Ports.js';
import { CacheRuntimeMemory } from '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js';
import { publishModuleEvent } from '/_102034_/l1/server/layer_1_external/events/publishModuleEvent.js';
import type { FornecedorPort } from '/_102047_/l1/compras/layer_2_application/ports/FornecedorPort.js';
import type { Fornecedor } from '/_102047_/l1/compras/layer_3_domain/entities/Fornecedor.js';
import { FornecedorAdapter } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/FornecedorAdapter.js';
import type { OpcaoFornecedorPort } from '/_102047_/l1/compras/layer_2_application/ports/OpcaoFornecedorPort.js';
import type { OpcaoFornecedor } from '/_102047_/l1/compras/layer_3_domain/entities/OpcaoFornecedor.js';
import { OpcaoFornecedorAdapter } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/OpcaoFornecedorAdapter.js';
import { tableDefinition as opcaoFornecedorTable } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/OpcaoFornecedorTable.js';
import type { PedidoCompraPort } from '/_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.js';
import type { PedidoCompra } from '/_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.js';
import { PedidoCompraAdapter } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/PedidoCompraAdapter.js';
import { tableDefinition as pedidoCompraTable } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/PedidoCompraTable.js';
import type { ProdutoPort } from '/_102047_/l1/compras/layer_2_application/ports/ProdutoPort.js';
import type { Produto } from '/_102047_/l1/compras/layer_3_domain/entities/Produto.js';
import { ProdutoAdapter } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/ProdutoAdapter.js';
import type { RecebimentoPort } from '/_102047_/l1/compras/layer_2_application/ports/RecebimentoPort.js';
import type { Recebimento } from '/_102047_/l1/compras/layer_3_domain/entities/Recebimento.js';
import { RecebimentoAdapter } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/RecebimentoAdapter.js';
import { tableDefinition as recebimentoTable } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/RecebimentoTable.js';
import type { SolicitacaoCompraPort } from '/_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.js';
import type { SolicitacaoCompra } from '/_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.js';
import { SolicitacaoCompraAdapter } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/SolicitacaoCompraAdapter.js';
import { tableDefinition as solicitacaoCompraTable } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/SolicitacaoCompraTable.js';

export type { Ports, SessionActor };

export const MODULE = "compras";

/** The grants of the access of the module, one list: the actor that holds each and the scope of its data. The platform reads `entries` (grantId, actorRef) to give the actors of the module to who is logged in (alpha). */
export const entries: Array<{ grantId: string; actorRef: string; scope: string }> = [
  { grantId: "acompanharPainelCompras", actorRef: "gerenteCompras", scope: "organization" },
  { grantId: "autorizarSolicitacoes", actorRef: "gerenteCompras", scope: "organization" },
  { grantId: "cadastrarFornecedores", actorRef: "comprador", scope: "organization" },
  { grantId: "compradorEstatisticaRecebimento", actorRef: "comprador", scope: "organization" },
  { grantId: "gerenteComprasEstatisticaRecebimento", actorRef: "gerenteCompras", scope: "organization" },
  { grantId: "gerirSolicitacoesComprador", actorRef: "comprador", scope: "organization" },
  { grantId: "registrarRecebimento", actorRef: "almoxarife", scope: "organization" },
];

export const GRANTS: Readonly<Record<string, { actor: string; scope: string }>> = Object.fromEntries(entries.map(item => [item.grantId, { actor: item.actorRef, scope: item.scope }]));

/** One publisher for each event the module publishes. It queues the event in the transaction of the use case that calls it; a refusal of the platform is thrown, so the transaction rolls back. */
export interface Events {
  recebimentoRegistrado(payload: Recebimento): Promise<{ eventId: string }>;
}

function eventsOf(ctx: RequestContext): Events {
  const publish = async (eventId: string, payload: object): Promise<{ eventId: string }> => {
    const result = await publishModuleEvent({ module: MODULE, eventId }, payload, ctx);
    if (!result.ok) throw new AppError(result.code, result.message, 500, { eventId });
    return result.output;
  };
  return {
    recebimentoRegistrado: payload => publish("recebimentoRegistrado", payload),
  };
}

/** Contexts whose `data` is already the runtime of an open transaction. A nested `ports.transaction` joins that one. */
const openTx = new WeakSet<RequestContext>();

async function portsOf(ctx: RequestContext, fills?: readonly string[]): Promise<Ports> {
  void fills;
  let face: Ports;
  const transaction = async <T>(cb: (ports: Ports) => Promise<T>): Promise<T> => {
    if (openTx.has(ctx)) return cb(face);
    return ctx.data.runInTransaction(async (rt) => {
      const txCtx: RequestContext = { ...ctx, data: rt, cache: new CacheRuntimeMemory() };
      openTx.add(txCtx);
      txCtx.mdm = createMdmFacade(txCtx);
      return cb(await portsOf(txCtx, fills));
    });
  };
  const bare: Ports = {
    fornecedor: new FornecedorAdapter(ctx),
    opcaoFornecedor: new OpcaoFornecedorAdapter(await ctx.data.moduleData.getTable<OpcaoFornecedor>(opcaoFornecedorTable.repositoryName), ctx),
    pedidoCompra: new PedidoCompraAdapter(await ctx.data.moduleData.getTable<PedidoCompra>(pedidoCompraTable.repositoryName), ctx),
    produto: new ProdutoAdapter(ctx),
    recebimento: new RecebimentoAdapter(await ctx.data.moduleData.getTable<Recebimento>(recebimentoTable.repositoryName), ctx),
    solicitacaoCompra: new SolicitacaoCompraAdapter(await ctx.data.moduleData.getTable<SolicitacaoCompra>(solicitacaoCompraTable.repositoryName), ctx),
    events: eventsOf(ctx),
    transaction,
  };
  face = bare;
  return face;
}

export interface RouteAccess {
  actors: readonly string[];
  grants: readonly string[];
}

/** A 403 for each cause, so the one who reads the log knows which: no authority came, none of the actors of the route is held, the person is missing. */
export function authorizeRoute(input: IRequestEnvelope, route: RouteAccess): string[] {
  const meta = input.request.meta;
  const source = meta?.source ?? 'http';
  // Over http only what the transport verified counts: the scope of the session is filled with a default of the server. The other origins (a test runner, a message) may bring it in the session.
  const authorities = source === 'http' ? (meta?.verifiedAuthorities ?? []) : (meta?.verifiedAuthorities?.length ? meta.verifiedAuthorities : (input.ctx.sessionContext.actorScope ?? []));
  if (source === 'http' && authorities.length === 0) {
    throw new AppError('NO_AUTHORITIES', 'No verified authority came with the request.', 403, { module: MODULE });
  }
  const roles = route.actors.filter(actor => authorities.some(item => item === MODULE + ':' + actor));
  if (roles.length === 0) {
    throw new AppError('ACTOR_NOT_ALLOWED', 'None of the actors allowed on this route is among the authorities of the caller.', 403, { allowed: [...route.actors] });
  }
  const person = input.ctx.sessionContext.person?.mdmId;
  for (const grantId of route.grants) {
    const grant = GRANTS[grantId];
    if (!grant || !roles.includes(grant.actor)) continue;
    if (grant.scope === 'own' && !person) {
      throw new AppError('PERSON_REQUIRED', 'This grant is the scope of the person herself and the session has no person.', 403, { grant: grantId });
    }
  }
  return roles;
}

export function actorOf(ctx: RequestContext, roles: readonly string[]): SessionActor {
  return {
    mdmId: ctx.sessionContext.person?.mdmId ?? null,
    organization: ctx.sessionContext.activeCompanyId ?? ctx.sessionContext.businessContext.activeCompanyId ?? '',
    roles: [...roles],
  };
}

/** A path of the session (session.person.mdmId) read from the session of the request; a path under session.organization is read from the organization of the context (the locale of the installation), not from the session. */
export function sessionValue(ctx: RequestContext, path: string): unknown {
  const organization = path.startsWith('session.organization.');
  let value: unknown = organization ? ctx.organization : ctx.sessionContext;
  for (const part of path.replace(organization ? /^session\.organization\./u : /^session\./u, '').split('.')) {
    if (value === null || typeof value !== 'object') return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

export function pick(value: unknown, path: string): unknown {
  let current: unknown = value;
  for (const part of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/** What the code checks of a leaf of the input: a primitive, a list of a spec, a closed union of literals or a whole object (its members are accepted). */
export type LeafSpec = 'string' | 'number' | 'integer' | 'decimal' | 'boolean' | 'object' | { list: LeafSpec } | { union: string[] };

export interface InputShape {
  /** Every leaf path the route accepts. */
  allowed: readonly string[];
  /** The leaves a use case asks for as required. */
  required: readonly string[];
  /** The type of a leaf, where the code knows it; a leaf not here is checked for presence only. */
  types: Readonly<Record<string, LeafSpec>>;
  /** The leaves whose type allows null. */
  nullable: readonly string[];
}

function matches(value: unknown, spec: LeafSpec): boolean {
  if (spec === 'string') return typeof value === 'string';
  if (spec === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (spec === 'integer') return typeof value === 'number' && Number.isInteger(value);
  if (spec === 'decimal') return typeof value === 'string' && /^-?[0-9]+(\.[0-9]+)?$/u.test(value);
  if (spec === 'boolean') return typeof value === 'boolean';
  if (spec === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if ('list' in spec) return Array.isArray(value) && value.every(item => matches(item, spec.list));
  return typeof value === 'string' && spec.union.includes(value);
}

/**
 * 400 for a body that is not an object, a member the route does not accept, a member of the wrong type, a null where the type has no null, or a required member
 * that is absent (null counts as absent). A leaf the contract declares as a whole object accepts its members.
 */
export function checkInput(params: unknown, shape: InputShape): Record<string, unknown> {
  if (!params || typeof params !== 'object' || Array.isArray(params)) throw new AppError('VALIDATION_ERROR', 'Request body must be an object.', 400);
  const whole = Object.entries(shape.types).filter(([, spec]) => spec === 'object').map(([path]) => path);
  const walk = (value: unknown, prefix: string): void => {
    if (Array.isArray(value)) { for (const item of value) walk(item, prefix); return; }
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const path = prefix ? prefix + '.' + key : key;
      if (whole.some(root => path.startsWith(root + '.'))) continue;
      if (!shape.allowed.some(leaf => leaf === path || leaf.startsWith(path + '.'))) throw new AppError('VALIDATION_ERROR', path + ' is not permitted.', 400);
      const spec = shape.types[path];
      if (child === null) {
        if (!shape.nullable.includes(path) && !shape.required.includes(path)) throw new AppError('VALIDATION_ERROR', path + ' must not be null.', 400);
        continue;
      }
      if (spec !== undefined && !matches(child, spec)) throw new AppError('VALIDATION_ERROR', path + ' has the wrong type.', 400);
      if (spec === undefined || spec === 'object') walk(child, path);
    }
  };
  walk(params, '');
  for (const path of shape.required) {
    const value = pick(params, path);
    if (value === undefined || value === null) throw new AppError('VALIDATION_ERROR', path + ' is required.', 400);
  }
  return params as Record<string, unknown>;
}

/** The output of the route from the results of its calls: each leaf of the output is the leaf of a result; a list goes with its items. */
export function projectOutput(results: Record<string, unknown>, map: Readonly<Record<string, string>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [target, source] of Object.entries(map)) fill(out, target, results, source);
  return out;
}

function fill(out: Record<string, unknown>, target: string, from: unknown, source: string): void {
  const t = target.indexOf('[]');
  const s = source.indexOf('[]');
  if (t < 0 || s < 0) {
    const cleanSource = source.replaceAll('[]', '');
    const cleanTarget = target.replaceAll('[]', '');
    const value = pick(from, cleanSource);
    if (value !== undefined) {
      place(out, cleanTarget, value);
      return;
    }
    // A required group the use case returned as {} has no leaf values. Keep that parent on the target. A missing parent stays missing.
    const dot = cleanSource.lastIndexOf('.');
    const targetDot = cleanTarget.lastIndexOf('.');
    if (dot < 0 || targetDot < 0) return;
    const parent = pick(from, cleanSource.slice(0, dot));
    if (parent === null || typeof parent !== 'object' || Array.isArray(parent)) return;
    const targetParent = cleanTarget.slice(0, targetDot);
    if (pick(out, targetParent) === undefined) place(out, targetParent, {});
    return;
  }
  const items = pick(from, source.slice(0, s)) as unknown[] | undefined;
  if (!Array.isArray(items)) return;
  const base = target.slice(0, t);
  const targetRest = target.slice(t + 2).replace(/^\./u, '');
  const sourceRest = source.slice(s + 2).replace(/^\./u, '');
  const list = ((pick(out, base) as Record<string, unknown>[] | undefined) ?? []);
  items.forEach((item, index) => {
    const slot = list[index] ?? {};
    list[index] = slot;
    if (targetRest) fill(slot, targetRest, { item }, 'item' + (sourceRest ? '.' + sourceRest : ''));
  });
  place(out, base, list);
}

function place(out: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let node = out;
  for (const part of parts.slice(0, -1)) {
    const next = node[part];
    node = next && typeof next === 'object' ? next as Record<string, unknown> : (node[part] = {}) as Record<string, unknown>;
  }
  node[parts[parts.length - 1] as string] = value;
}

/** A use case that only reads: the ports of the request. fills names the entities whose record the port gives back already filled; without it nothing is filled. */
export async function callRead<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput, fills?: readonly string[]): Promise<TOutput> {
  return run(input, await portsOf(ctx, fills));
}

/**
 * A use case that writes: everything it writes, in the tables of the module and in the MDM, and the events it publishes, go in ONE transaction. The context is
 * made again over the transaction (the data, the MDM facade, a private cache), the way the platform does it for a keyed transaction; the ports come from that context.
 */
export async function callWrite<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput, fills?: readonly string[]): Promise<TOutput> {
  return ctx.data.runInTransaction(async data => {
    const tx: RequestContext = { ...ctx, data, cache: new CacheRuntimeMemory() };
    openTx.add(tx);
    tx.mdm = createMdmFacade(tx);
    return run(input, await portsOf(tx, fills));
  });
}
