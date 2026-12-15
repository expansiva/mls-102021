/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.ts" enhancement="_blank"/>

import type { L1Call, L1EndpointDef, L1EndpointFile, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { frameLanguage, unavailableMessage } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/unavailableMessage.js';
import { parseType, unknownTypes, usecaseFunctionNameOf, type LeafSpec } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.js';

/**
 * d1_477 s1. The `.ts` of an endpoint def (one page, several routes), written by code. It checks the shape of the input and the actor and the grants of the route (what
 * does not depend on data), builds the actor of the session, calls the use cases of the def with their `args` and builds the output from the `output` of the def.
 * It holds no business rule and no port. A route that is `unavailable` only answers the error of its def.
 */
/** A derived field the record does not carry (`computed` of an `l1Derived`). A platform field is not here: the adapter already brings it. */
export interface DerivedFieldRef {
  entityId: string;
  field: string;
}

export interface EndpointEmitInput {
  file: L1EndpointFile;
  moduleName: string;
  project: number;
  /** The use cases the routes call, by name: the endpoint needs to know which ones write and which inputs they require. */
  usecases: ReadonlyMap<string, L1UsecaseDef>;
  /** `userLanguage` of the module (`pt-BR`): the language of the message of a route that cannot answer. */
  language: string | undefined;
  /** The computed derived fields of the module. Absent means the endpoint does not pass `fills` (the assembly fills nothing). */
  derived?: readonly DerivedFieldRef[];
}

const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const literal = (value: unknown): string => JSON.stringify(value);

export const usecaseFunctionName = usecaseFunctionNameOf;

/** `a.b.c` → `a`, `rows[].id` stays whole: the first segment of a dotted source, which names the call whose result it reads. */
function headOf(source: string): string {
  const dot = source.indexOf('.');
  return dot < 0 ? source : source.slice(0, dot);
}

function argExpression(source: string, calls: readonly L1Call[]): string {
  if (source === 'session.actor') return 'actor';
  if (source.startsWith('input.')) return `pick(params, ${literal(source.slice('input.'.length))})`;
  if (source.startsWith('session.')) return `sessionValue(input.ctx, ${literal(source)})`;
  const head = headOf(source);
  const call = calls.find(item => item.as === head || item.needId === head);
  if (!call) throw new Error(`the source ${source} names no earlier call`);
  return `pick(results[${literal(call.as)}], ${literal(source.slice(head.length + 1))})`;
}

function inputShape(route: L1EndpointDef, usecases: ReadonlyMap<string, L1UsecaseDef>): { allowed: string[]; required: string[]; types: Record<string, LeafSpec>; nullable: string[]; unchecked: Array<{ path: string; type: string }> } {
  const allowed = new Set<string>();
  const required = new Set<string>();
  const nullable = new Set<string>();
  const types: Record<string, LeafSpec> = {};
  const unchecked: Array<{ path: string; type: string }> = [];
  for (const need of route.needs) for (const param of need.params) if (param.from.startsWith('input.')) allowed.add(param.from.slice('input.'.length));
  for (const call of route.calls) {
    const def = call.usecase ? usecases.get(call.usecase.name) : undefined;
    for (const [inputName, source] of Object.entries(call.args)) {
      if (!source.startsWith('input.')) continue;
      const path = source.slice('input.'.length);
      allowed.add(path);
      const field = def?.input[inputName];
      if (field?.required) required.add(path);
      if (!field) continue;
      const parsed = parseType(field.type);
      if (parsed.nullable) nullable.add(path);
      if (parsed.known && parsed.spec) types[path] ??= parsed.spec;
      else if (!unchecked.some(item => item.path === path)) unchecked.push({ path, type: field.type });
    }
  }
  return { allowed: [...allowed].sort(), required: [...required].sort(), types, nullable: [...nullable].sort(), unchecked };
}

/** Where a use case cites a field: the keys of the output, a compute (its field, its formula, its `from`) and the `when` of a check. */
export function citedTexts(def: L1UsecaseDef): string[] {
  const texts = Object.keys(def.output);
  for (const compute of def.computes) {
    if (compute.field) texts.push(compute.field);
    if (compute.formula) texts.push(compute.formula);
    const from = (compute as { from?: readonly string[] }).from;
    if (from) texts.push(...from);
  }
  for (const check of def.checks) if (check.when) texts.push(check.when);
  return texts;
}

export function mentionsField(text: string, field: string): boolean {
  const escaped = field.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return new RegExp(`(?:^|[^A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`, 'u').test(text);
}

function citesField(texts: readonly string[], field: string): boolean {
  return texts.some(text => mentionsField(text, field));
}

/** The entities whose derived a use case cites. The endpoint passes them as `fills`, so only those ports come back already filled. */
export function fillsOf(def: L1UsecaseDef, derived: readonly DerivedFieldRef[] | undefined): string[] {
  if (!derived?.length) return [];
  const texts = citedTexts(def);
  return [...new Set(derived.filter(item => citesField(texts, item.field)).map(item => item.entityId))].sort();
}

/** What the endpoint of a page does not check of the shape of the input (a type the code does not know), by route and path: for the report of the step. */
export function endpointTypeReport(input: EndpointEmitInput): string[] {
  const lines: string[] = [];
  for (const route of input.file.routes) {
    if (route.status !== 'ready') continue;
    for (const item of inputShape(route, input.usecases).unchecked) lines.push(`${route.route}: input ${item.path} has the type "${item.type}", which the code does not know: only its presence is checked`);
  }
  for (const def of input.usecases.values()) for (const item of unknownTypes(def.input)) lines.push(`${def.usecaseId}: input ${item.path} has the type "${item.type}", emitted as unknown`);
  return lines;
}

function handlerOf(route: L1EndpointDef, input: EndpointEmitInput, handlerName: string, contractsType: string): { code: string; usecases: string[] } {
  const key = literal(route.route);
  const outputType = `${contractsType}[${key}]['output']`;
  if (route.status === 'unavailable' && route.unavailable) {
    const language = frameLanguage(input.language);
    const message = unavailableMessage(language, route.unavailable);
    const code = [
      `async function ${handlerName}(): Promise<BffResponse<${outputType}>> {`,
      `  throw new AppError(${literal(route.unavailable.code)}, ${literal(message)}, ${route.unavailable.status}, ${literal(route.unavailable.details)});`,
      '}',
    ].join('\n');
    return { code, usecases: [] };
  }
  if (route.status !== 'ready') throw new Error(`the route ${route.route} is ${route.status}: only a ready or an unavailable route has a .ts`);
  const shape = inputShape(route, input.usecases);
  const grants = [...new Set(route.authority.map(item => item.grant))].sort();
  const lines: string[] = [
    `async function ${handlerName}(input: IRequestEnvelope): Promise<BffResponse<${outputType}>> {`,
    `  const roles = authorizeRoute(input, { actors: ${literal([...route.actors].sort())}, grants: ${literal(grants)} });`,
    `  const params = checkInput(input.request.params, { allowed: ${literal(shape.allowed)}, required: ${literal(shape.required)}, types: ${literal(shape.types)}, nullable: ${literal(shape.nullable)} });`,
    '  const actor = actorOf(input.ctx, roles);',
    '  const results: Record<string, unknown> = {};',
  ];
  const used: string[] = [];
  route.calls.forEach((call, index) => {
    if (!call.usecase) throw new Error(`the call ${call.as} of ${route.route} has no use case`);
    const def = input.usecases.get(call.usecase.name);
    if (!def) throw new Error(`the use case ${call.usecase.name} of ${route.route} has no def`);
    used.push(call.usecase.name);
    const args = Object.entries(call.args).map(([name, source]) => `${literal(name)}: ${argExpression(source, route.calls.slice(0, index))}`);
    const runner = def.writes.length > 0 ? 'callWrite' : 'callRead';
    const fn = usecaseFunctionName(call.usecase.name);
    const fills = fillsOf(def, input.derived);
    const fillArg = fills.length ? `, ${literal(fills)}` : '';
    lines.push(`  results[${literal(call.as)}] = await ${runner}(input.ctx, ${fn}, { ${args.join(', ')} } as Parameters<typeof ${fn}>[0]${fillArg});`);
  });
  lines.push(`  const data = projectOutput(results, ${literal(route.output ?? {})}) as unknown as ${outputType};`);
  lines.push('  return { ok: true, data, error: null };', '}');
  return { code: lines.join('\n'), usecases: used };
}

export function emitEndpoint(input: EndpointEmitInput): string {
  const { file, moduleName, project } = input;
  const contractsType = `${upperFirst(file.page)}Contracts`;
  const contractPath = `/${file.contract.replace(/\.defs\.ts$/u, '.defs.js')}`;
  const handlers: Array<{ route: L1EndpointDef; name: string }> = file.routes.map(route => ({ route, name: `handle${upperFirst(route.route.split('.').pop() ?? route.route)}` }));
  const bodies = handlers.map(item => handlerOf(item.route, input, item.name, contractsType));
  const used = [...new Set(bodies.flatMap(item => item.usecases))].sort();
  const anyReady = file.routes.some(route => route.status === 'ready');
  const base = `/_${project}_/l1/${moduleName}`;
  const lines: string[] = [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_2_application/endpoints/${file.page}.ts" enhancement="_blank"/>`,
    '',
    `import { AppError, type BffResponse, type ControllerRoute${anyReady ? ', type IRequestEnvelope' : ''} } from '/_102034_/l1/server/layer_2_controllers/contracts.js';`,
    `import type { ${contractsType} } from '${contractPath}';`,
  ];
  if (anyReady) lines.push(`import { actorOf, authorizeRoute, callRead, callWrite, checkInput, pick, projectOutput, sessionValue } from '${base}/layer_1_external/assembly.js';`);
  for (const name of used) lines.push(`import { ${usecaseFunctionName(name)} } from '${base}/layer_2_application/usecases/${name}.js';`);
  lines.push('', 'export const routes: ControllerRoute[] = [');
  for (const item of handlers) lines.push(`  { key: '${item.route.route}', handler: ${item.name} as never },`);
  lines.push('];');
  for (const body of bodies) lines.push('', body.code);
  return `${lines.join('\n')}\n`;
}
