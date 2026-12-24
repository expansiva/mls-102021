/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.ts" enhancement="_blank"/>

/** d1_477 s1. The assembly of a module (`layer_1_external/assembly.ts`), written by code, the same text for every module apart from its facts. No model writes it. */

import { derivedFunctionName } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.js';
import { REFUSALS } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { adapterRelFolder } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';

export interface AssemblyEntity {
  entityId: string;
  family: 'tdm' | 'ddm' | 'mdm';
  /** Stage port: the row type is the domain entity, not `<Entity>Record` on the port. */
  domainType?: boolean;
  /** Folder of the adapter `.defs.ts` under the module. Absent only when the caller has no def. */
  folder?: string;
}

export interface AssemblyGrant {
  grantId: string;
  actorRef: string;
  /** `own` is the scope of the person herself; any other value (organization, custom) does not need a person in the session. */
  scopeMode: string;
}

/** A function of the port, as the port def writes it. `Row` in `returns` and in the types is this entity's record. */
export interface AssemblyPortFn {
  name: string;
  params: ReadonlyArray<{ name: string; type: string; optional?: boolean }>;
  returns: string;
  /** `one` is the record, `list` is the records, `page` is an object whose `items` is the list, `none` does not give the record back. */
  shape: 'none' | 'one' | 'list' | 'page';
  nullable: boolean;
}

/**
 * d1_477 s2cca. One entity whose derived the record does not carry. The assembly fills the record a port returns, by `fill<Entity>Derived`,
 * and only for the entities a use case cites (`fills`). The fill reads the ports without that wrap.
 */
export interface AssemblyDerived {
  entityId: string;
  /** The computed fields. A def with none is not filled. */
  fields: readonly string[];
  functions: readonly AssemblyPortFn[];
  /** The entities `fill<Entity>Derived` receives, in the order of its port object. */
  portEntities: readonly string[];
}

/** An error the module declares: in the errors of a use case def or in the errors of the domain. */
export interface AssemblyError {
  code: string;
  category: string;
  i18nKey: string;
}

export interface AssemblyInput {
  moduleName: string;
  project: number;
  entities: readonly AssemblyEntity[];
  grants: readonly AssemblyGrant[];
  /** The events the module publishes (`outbound` of the integration of the L4, kind event): one publisher each, handed to the use case as a port. */
  events?: ReadonlyArray<{ eventId: string; entityId: string; to?: string }>;
  /** `title` of the `module.defs.ts` of the L4. Absent: the module name. */
  title?: string;
  /** Present only when the module has a derived def with a computed field. Without it the assembly text is the one from before this step. */
  derived?: readonly AssemblyDerived[];
  /** The errors the module declares, one entry per code. The use cases throw an error with one of these codes; the assembly gives it the status of its category. */
  errors?: readonly AssemblyError[];
  /** d1_547 s4. The module has `layer_1_external/refusalMessages.ts`: a refusal goes out with its sentence. Absent, the text is the one from before. */
  refusalTexts?: boolean;
}

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

export function portKeyOf(entityId: string): string {
  return lowerFirst(entityId);
}

const RUNTIME = String.raw`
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

/** HTTP status of each category of error. */
const REFUSAL_STATUS = __REFUSAL_STATUS__ as const;

interface DeclaredError {
  category: keyof typeof REFUSAL_STATUS;
  i18nKey: string;
}

/**
 * The refusal of a use case, as the error the controller answers with. The use case throws an error with the code it declares; the category of that code gives the status.
 * An AppError, an error with no code and a code that no def declares go out as they are (500).
 */
function refusalOf(error: unknown): unknown {
  if (error instanceof AppError) return error;
  const refusal = (error ?? {}) as { code?: unknown; message?: unknown };
  if (typeof refusal.code !== 'string' || !Object.prototype.hasOwnProperty.call(DECLARED_ERRORS, refusal.code)) return error;
  const declared = DECLARED_ERRORS[refusal.code] as DeclaredError;
  return new AppError(refusal.code, typeof refusal.message === 'string' ? refusal.message : refusal.code, REFUSAL_STATUS[declared.category], { i18nKey: declared.i18nKey });
}

/** A use case that only reads: the ports of the request. fills names the entities whose record the port gives back already filled; without it nothing is filled. */
export async function callRead<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput, fills?: readonly string[]): Promise<TOutput> {
  try {
    return await run(input, await portsOf(ctx, fills));
  } catch (error) {
    throw refusalOf(error);
  }
}

/**
 * A use case that writes: everything it writes, in the tables of the module and in the MDM, and the events it publishes, go in ONE transaction. The context is
 * made again over the transaction (the data, the MDM facade, a private cache), the way the platform does it for a keyed transaction; the ports come from that context.
 */
export async function callWrite<TInput, TOutput>(ctx: RequestContext, run: (input: TInput, ports: Ports) => Promise<TOutput>, input: TInput, fills?: readonly string[]): Promise<TOutput> {
  try {
    return await ctx.data.runInTransaction(async data => {
      const tx: RequestContext = { ...ctx, data, cache: new CacheRuntimeMemory() };
      openTx.add(tx);
      tx.mdm = createMdmFacade(tx);
      return run(input, await portsOf(tx, fills));
    });
  } catch (error) {
    throw refusalOf(error);
  }
}
`;

const RUNTIME_TEXT = RUNTIME.replace('__REFUSAL_STATUS__', JSON.stringify(REFUSALS));

/** The runtime of a module with sentences: the use case, by the name of its function, chooses the sentence; code, status and i18nKey stay. */
function runtimeWithTexts(): string {
  const changes: ReadonlyArray<readonly [string, string]> = [
    ['function refusalOf(error: unknown): unknown {', 'function refusalOf(error: unknown, useCase: string): unknown {'],
    ["typeof refusal.message === 'string' ? refusal.message : refusal.code", "refusalText(useCase, refusal.code) ?? (typeof refusal.message === 'string' ? refusal.message : refusal.code)"],
    ['throw refusalOf(error);', 'throw refusalOf(error, run.name);'],
  ];
  return changes.reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error(`the runtime of the assembly has no ${from}`);
    return text.replaceAll(from, to);
  }, RUNTIME_TEXT);
}

const IDENT = /^[A-Za-z_$][\w$]*$/u;

/** A derived that reads the derived of another entity cannot be filled: the fill reads the ports without the wrap, so that value would be empty. Stops with both names. */
export function derivedDependencyStop(derived: readonly AssemblyDerived[]): string | null {
  const computed = new Set(derived.filter(item => item.fields.length > 0).map(item => item.entityId));
  for (const item of derived) {
    if (!item.fields.length) continue;
    for (const other of item.portEntities) {
      if (other !== item.entityId && computed.has(other)) return `${item.entityId} depends on the derived of ${other}`;
    }
  }
  return null;
}

function rowType(entityId: string, domain: boolean): string {
  return domain ? entityId : `${entityId}Record`;
}

function fnSignature(fn: AssemblyPortFn, entityId: string, domain: boolean): string {
  const type = rowType(entityId, domain);
  const params = fn.params.map(param => {
    const name = IDENT.test(param.name) ? param.name : 'arg';
    return `${name}${param.optional ? '?' : ''}: ${param.type.replace(/\bRow\b/gu, type)}`;
  }).join(', ');
  return `(${params}): Promise<${fn.returns.replace(/\bRow\b/gu, type)}>`;
}

function fnArgs(fn: AssemblyPortFn): string {
  return fn.params.map(param => (IDENT.test(param.name) ? param.name : 'arg')).join(', ');
}

/** The port with the functions that give the record back passing through the fill. The fill receives the bare ports, so a fill never fills again. */
function emitWrap(item: AssemblyDerived, domain: boolean): string[] {
  const key = portKeyOf(item.entityId);
  const record = rowType(item.entityId, domain);
  const ports = item.portEntities.map(entityId => `${portKeyOf(entityId)}: bare.${portKeyOf(entityId)}`).join(', ');
  const lines = [
    `function wrap${item.entityId}(bare: Ports): ${item.entityId}Port {`,
    `  const port = bare.${key};`,
    `  const fill = (rows: ${record}[]): Promise<${record}[]> => ${derivedFunctionName(item.entityId)}(rows, { ${ports} });`,
    '  return {',
  ];
  for (const fn of item.functions) {
    const head = `    ${fn.name}: async ${fnSignature(fn, item.entityId, domain)} =>`;
    const args = fnArgs(fn);
    if (fn.shape === 'list') lines.push(`${head} fill(await port.${fn.name}(${args})),`);
    else if (fn.shape === 'page') lines.push(`${head} { const page = await port.${fn.name}(${args}); return { ...page, items: await fill(page.items) }; },`);
    else if (fn.shape === 'one' && fn.nullable) lines.push(`${head} { const row = await port.${fn.name}(${args}); if (row == null) return row; const [one] = await fill([row]); return one ?? null; },`);
    else if (fn.shape === 'one') lines.push(`${head} { const [one] = await fill([await port.${fn.name}(${args})]); return one as ${record}; },`);
    else lines.push(`${head} port.${fn.name}(${args}),`);
  }
  lines.push('  };', '}', '');
  return lines;
}

/** The assembly of a module. Everything the endpoints and the use cases share and no model writes. */
export function emitAssembly(input: AssemblyInput): string {
  const entities = [...input.entities].sort((left, right) => left.entityId.localeCompare(right.entityId, 'en'));
  const grants = [...input.grants].sort((left, right) => left.grantId.localeCompare(right.grantId, 'en'));
  const events = [...(input.events ?? [])].sort((left, right) => left.eventId.localeCompare(right.eventId, 'en'));
  const derived = [...(input.derived ?? [])].filter(item => item.fields.length > 0).sort((left, right) => left.entityId.localeCompare(right.entityId, 'en'));
  const stop = derivedDependencyStop(derived);
  if (stop) throw new Error(stop);
  const base = `/_${input.project}_/l1/${input.moduleName}`;
  const lines: string[] = [
    `/// <mls fileReference="_${input.project}_/l1/${input.moduleName}/layer_1_external/assembly.ts" enhancement="_blank"/>`,
    '',
    "import { AppError, type IRequestEnvelope, type ModuleDescription, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';",
    "import { createMdmFacade } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';",
    `import type { Ports, SessionActor } from '${base}/layer_2_application/ports/Ports.js';`,
    "import { CacheRuntimeMemory } from '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js';",
    ...(input.refusalTexts ? [`import { refusalText } from '${base}/layer_1_external/refusalMessages.js';`] : []),
    ...(events.length ? ["import { publishModuleEvent } from '/_102034_/l1/server/layer_1_external/events/publishModuleEvent.js';"] : []),
  ];
  const runtime = input.refusalTexts ? runtimeWithTexts() : RUNTIME_TEXT;
  const domainOf = (entityId: string): boolean => entities.some(entity => entity.entityId === entityId && entity.domainType === true);
  for (const entity of entities) {
    const port = `${base}/layer_2_application/ports/${entity.entityId}Port.js`;
    lines.push(entity.domainType
      ? `import type { ${entity.entityId}Port } from '${port}';`
      : `import type { ${entity.entityId}Port, ${entity.entityId}Record } from '${port}';`);
    if (entity.domainType) lines.push(`import type { ${entity.entityId} } from '${base}/layer_3_domain/entities/${entity.entityId}.js';`);
    const folder = adapterRelFolder(input.moduleName, entity.folder);
    lines.push(`import { ${entity.entityId}Adapter } from '${base}/${folder}/${entity.entityId}Adapter.js';`);
    if (entity.family === 'tdm') lines.push(`import { tableDefinition as ${portKeyOf(entity.entityId)}Table } from '${base}/layer_1_external/persistence/${entity.entityId}Table.js';`);
  }
  for (const item of derived) {
    lines.push(`import { ${derivedFunctionName(item.entityId)} } from '${base}/layer_2_application/derived/${item.entityId}Derived.js';`);
  }
  lines.push('', 'export type { Ports, SessionActor };', '', `export const MODULE = ${JSON.stringify(input.moduleName)};`, '');
  const publishes = events.map(event => ({ eventId: event.eventId, ...(event.to ? { to: event.to } : {}) }));
  lines.push('/** What the module says about itself; the server reads it at run time. */');
  lines.push(`export const moduleDescription: ModuleDescription = ${JSON.stringify({ title: input.title || input.moduleName, ...(publishes.length ? { publishes } : {}) })};`, '');
  lines.push('/** The grants of the access of the module, one list: the actor that holds each and the scope of its data. The platform reads `entries` (grantId, actorRef) to give the actors of the module to who is logged in (alpha). */');
  lines.push('export const entries: Array<{ grantId: string; actorRef: string; scope: string }> = [');
  for (const grant of grants) lines.push(`  { grantId: ${JSON.stringify(grant.grantId)}, actorRef: ${JSON.stringify(grant.actorRef)}, scope: ${JSON.stringify(grant.scopeMode)} },`);
  lines.push('];', '');
  lines.push('export const GRANTS: Readonly<Record<string, { actor: string; scope: string }>> = Object.fromEntries(entries.map(item => [item.grantId, { actor: item.actorRef, scope: item.scope }]));', '');
  lines.push('/** One publisher for each event the module publishes. It queues the event in the transaction of the use case that calls it; a refusal of the platform is thrown, so the transaction rolls back. */');
  if (events.length) {
    lines.push('export interface Events {');
    for (const event of events) lines.push(`  ${event.eventId}(payload: ${rowType(event.entityId, domainOf(event.entityId))}): Promise<{ eventId: string }>;`);
    lines.push('}', '');
    lines.push('function eventsOf(ctx: RequestContext): Events {');
    lines.push('  const publish = async (eventId: string, payload: object): Promise<{ eventId: string }> => {');
    lines.push('    const result = await publishModuleEvent({ module: MODULE, eventId }, payload, ctx);');
    lines.push("    if (!result.ok) throw new AppError(result.code, result.message, 500, { eventId });");
    lines.push('    return result.output;');
    lines.push('  };');
    lines.push('  return {');
    for (const event of events) lines.push(`    ${event.eventId}: payload => publish(${JSON.stringify(event.eventId)}, payload),`);
    lines.push('  };', '}', '');
  } else {
    lines.push('export type Events = Record<string, never>;', '', 'function eventsOf(): Events {', '  return {};', '}', '');
  }
  lines.push('/** Contexts whose `data` is already the runtime of an open transaction. A nested `ports.transaction` joins that one. */');
  lines.push('const openTx = new WeakSet<RequestContext>();', '');
  const declared = [...(input.errors ?? [])].sort((left, right) => left.code.localeCompare(right.code, 'en'));
  lines.push('/** The errors the module declares, by code: the category says the status of the refusal. */');
  lines.push(declared.length
    ? `const DECLARED_ERRORS: Readonly<Record<string, DeclaredError>> = {\n${declared.map(item => `  ${JSON.stringify(item.code)}: { category: ${JSON.stringify(item.category)}, i18nKey: ${JSON.stringify(item.i18nKey)} },`).join('\n')}\n};`
    : 'const DECLARED_ERRORS: Readonly<Record<string, DeclaredError>> = {};', '');
  const adapterLine = (entity: AssemblyEntity, key: string): string => (entity.family === 'tdm'
    ? `    ${key}: new ${entity.entityId}Adapter(await ctx.data.moduleData.getTable<${rowType(entity.entityId, entity.domainType === true)}>(${key}Table.repositoryName), ctx),`
    : `    ${key}: new ${entity.entityId}Adapter(ctx),`);
  const facadeLines = [
    '  let face: Ports;',
    '  const transaction = async <T>(cb: (ports: Ports) => Promise<T>): Promise<T> => {',
    '    if (openTx.has(ctx)) return cb(face);',
    '    return ctx.data.runInTransaction(async (rt) => {',
    '      const txCtx: RequestContext = { ...ctx, data: rt, cache: new CacheRuntimeMemory() };',
    '      openTx.add(txCtx);',
    '      txCtx.mdm = createMdmFacade(txCtx);',
    '      return cb(await portsOf(txCtx, fills));',
    '    });',
    '  };',
    '  const bare: Ports = {',
  ];
  const eventsLine = `    events: eventsOf(${events.length ? 'ctx' : ''}),`;
  if (derived.length === 0) {
    lines.push('async function portsOf(ctx: RequestContext, fills?: readonly string[]): Promise<Ports> {');
    lines.push('  void fills;');
    lines.push(...facadeLines);
    for (const entity of entities) lines.push(adapterLine(entity, portKeyOf(entity.entityId)));
    lines.push(eventsLine, '    transaction,', '  };', '  face = bare;', '  return face;', '}');
    return `${lines.join('\n')}\n${runtime}`;
  }
  for (const item of derived) lines.push(...emitWrap(item, domainOf(item.entityId)));
  lines.push('async function portsOf(ctx: RequestContext, fills?: readonly string[]): Promise<Ports> {');
  lines.push(...facadeLines);
  for (const entity of entities) lines.push(adapterLine(entity, portKeyOf(entity.entityId)));
  lines.push(eventsLine, '    transaction,', '  };');
  lines.push('  face = {');
  for (const entity of entities) {
    const key = portKeyOf(entity.entityId);
    const wrapped = derived.some(item => item.entityId === entity.entityId);
    lines.push(wrapped
      ? `    ${key}: fills?.includes(${JSON.stringify(entity.entityId)}) ? wrap${entity.entityId}(bare) : bare.${key},`
      : `    ${key}: bare.${key},`);
  }
  lines.push('    events: bare.events,', '    transaction: bare.transaction,', '  };', '  return face;', '}');
  return `${lines.join('\n')}\n${runtime}`;
}
