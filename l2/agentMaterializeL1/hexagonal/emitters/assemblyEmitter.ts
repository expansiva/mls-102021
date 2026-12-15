/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.ts" enhancement="_blank"/>

/** d1_477 s1. The assembly of a module (`layer_1_external/assembly.ts`), written by code, the same text for every module apart from its facts. No model writes it. */

export interface AssemblyEntity {
  entityId: string;
  family: 'tdm' | 'ddm' | 'mdm';
}

export interface AssemblyGrant {
  grantId: string;
  actorRef: string;
  /** `own` is the scope of the person herself; any other value (organization, custom) does not need a person in the session. */
  scopeMode: string;
}

export interface AssemblyInput {
  moduleName: string;
  project: number;
  entities: readonly AssemblyEntity[];
  grants: readonly AssemblyGrant[];
}

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

export function portKeyOf(entityId: string): string {
  return lowerFirst(entityId);
}

const RUNTIME = String.raw`
export interface SessionActor {
  /** The person of the session; empty when the session has none (a grant of the organization does not need one). */
  mdmId: string;
  /** The company the session acts for. */
  organization: string;
  /** The actors of the module the caller holds, from the verified authorities of the request. Never from the mark of the person in the MDM. */
  roles: string[];
}

export interface RouteAccess {
  actors: readonly string[];
  grants: readonly string[];
}

/** A 403 for each cause, so the one who reads the log knows which: no authority came, none of the actors of the route is held, the person is missing. */
export function authorizeRoute(input: IRequestEnvelope, route: RouteAccess): string[] {
  const meta = input.request.meta;
  const source = meta?.source ?? 'http';
  const authorities = meta?.verifiedAuthorities?.length ? meta.verifiedAuthorities : (input.ctx.sessionContext.actorScope ?? []);
  if (source === 'http' && authorities.length === 0) {
    throw new AppError('NO_AUTHORITIES', 'No verified authority came with the request.', 403, { module: MODULE });
  }
  const roles = route.actors.filter(actor => authorities.some(item => item === MODULE + ':' + actor || item.endsWith(':' + actor)));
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
    mdmId: ctx.sessionContext.person?.mdmId ?? '',
    organization: ctx.sessionContext.activeCompanyId ?? ctx.sessionContext.businessContext.activeCompanyId ?? '',
    roles: [...roles],
  };
}

/** A path of the session (session.person.mdmId) read from the session of the request. */
export function sessionValue(ctx: RequestContext, path: string): unknown {
  let value: unknown = ctx.sessionContext;
  for (const part of path.replace(/^session\./u, '').split('.')) {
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

export interface InputShape {
  /** Every leaf path the route accepts. */
  allowed: readonly string[];
  /** The leaves a use case asks for as required. */
  required: readonly string[];
}

/** 400 for a body that is not an object, a member the route does not accept, or a required member that is absent. */
export function checkInput(params: unknown, shape: InputShape): Record<string, unknown> {
  if (!params || typeof params !== 'object' || Array.isArray(params)) throw new AppError('VALIDATION_ERROR', 'Request body must be an object.', 400);
  const walk = (value: unknown, prefix: string): void => {
    if (Array.isArray(value)) { for (const item of value) walk(item, prefix); return; }
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const path = prefix ? prefix + '.' + key : key;
      if (!shape.allowed.some(leaf => leaf === path || leaf.startsWith(path + '.'))) throw new AppError('VALIDATION_ERROR', path + ' is not permitted.', 400);
      walk(child, path);
    }
  };
  walk(params, '');
  for (const path of shape.required) {
    if (pick(params, path) === undefined) throw new AppError('VALIDATION_ERROR', path + ' is required.', 400);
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
    const value = pick(from, source.replaceAll('[]', ''));
    if (value !== undefined) place(out, target.replaceAll('[]', ''), value);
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

/** A use case that only reads: the ports of the request. */
export async function callRead<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput): Promise<TOutput> {
  return run(input, await portsOf(ctx));
}

/**
 * A use case that writes: everything it writes, in the tables of the module and in the MDM, and the events it publishes, go in ONE transaction. The context is
 * made again over the transaction (the data, the MDM facade, a private cache), the way the platform does it for a keyed transaction; the ports come from that context.
 */
export async function callWrite<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput): Promise<TOutput> {
  return ctx.data.runInTransaction(async data => {
    const tx: RequestContext = { ...ctx, data, cache: new CacheRuntimeMemory() };
    tx.mdm = createMdmFacade(tx);
    return run(input, await portsOf(tx));
  });
}
`;

/** The assembly of a module. Everything the endpoints and the use cases share and no model writes. */
export function emitAssembly(input: AssemblyInput): string {
  const entities = [...input.entities].sort((left, right) => left.entityId.localeCompare(right.entityId, 'en'));
  const grants = [...input.grants].sort((left, right) => left.grantId.localeCompare(right.grantId, 'en'));
  const base = `/_${input.project}_/l1/${input.moduleName}`;
  const lines: string[] = [
    `/// <mls fileReference="_${input.project}_/l1/${input.moduleName}/layer_1_external/assembly.ts" enhancement="_blank"/>`,
    '',
    "import { AppError, type IRequestEnvelope, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';",
    "import { createMdmFacade } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';",
    "import { CacheRuntimeMemory } from '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js';",
  ];
  for (const entity of entities) {
    lines.push(`import type { ${entity.entityId}Port${entity.family === 'tdm' ? `, ${entity.entityId}Record` : ''} } from '${base}/layer_2_application/ports/${entity.entityId}Port.js';`);
    lines.push(`import { ${entity.entityId}Adapter } from '${base}/layer_1_external/adapters/${entity.entityId}Adapter.js';`);
    if (entity.family === 'tdm') lines.push(`import { tableDefinition as ${portKeyOf(entity.entityId)}Table } from '${base}/layer_1_external/persistence/${entity.entityId}Table.js';`);
  }
  lines.push('', `export const MODULE = ${JSON.stringify(input.moduleName)};`, '');
  lines.push('/** Grant of the access of the module: the actor that holds it and the scope of its data. */');
  lines.push('export const GRANTS: Readonly<Record<string, { actor: string; scope: string }>> = {');
  for (const grant of grants) lines.push(`  ${JSON.stringify(grant.grantId)}: { actor: ${JSON.stringify(grant.actorRef)}, scope: ${JSON.stringify(grant.scopeMode)} },`);
  lines.push('};', '');
  lines.push('/** What a use case receives: one port for each entity of the module. Never a repository, never a context. */');
  lines.push('export interface Ports {');
  for (const entity of entities) lines.push(`  ${portKeyOf(entity.entityId)}: ${entity.entityId}Port;`);
  lines.push('}', '');
  lines.push('async function portsOf(ctx: RequestContext): Promise<Ports> {');
  lines.push('  return {');
  for (const entity of entities) {
    const key = portKeyOf(entity.entityId);
    lines.push(entity.family === 'tdm'
      ? `    ${key}: new ${entity.entityId}Adapter(await ctx.data.moduleData.getTable<${entity.entityId}Record>(${key}Table.repositoryName), ctx),`
      : `    ${key}: new ${entity.entityId}Adapter(ctx),`);
  }
  lines.push('  };', '}');
  return `${lines.join('\n')}\n${RUNTIME}`;
}
