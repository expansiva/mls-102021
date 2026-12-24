/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/pageEmitter.ts" enhancement="_blank"/>

/** One page of routes. The code writes the file and the authorization; the model writes each function body. */

import { REFUSALS } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import type { RouteDescription } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeDescription.js';
import type { RouteInputSchema } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeInputSchema.js';

export interface RouteAccessLists {
  actors: string[];
  grants: string[];
}

export interface PageRouteEmit {
  route: string;
  /** The function name from the def (`route` with `.` replaced by `_`). */
  functionName: string;
  body: string;
  /** Use case names the body calls, in source order. */
  usecases: string[];
  access: RouteAccessLists;
  /** What the route accepts, checked before the body. */
  input: RouteInputSchema;
  /** What the assistant sees. Without it the route is not offered. */
  describe?: RouteDescription;
}

export interface PageEmitInput {
  project: number;
  moduleName: string;
  page: string;
  /** Import of the L2 contract (`.js`), with the project prefix. */
  contract: string;
  routes: readonly PageRouteEmit[];
}

const camel = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

/** The function name a route uses for a candidate (`ReadTicket` → `readTicket`). */
export function usecaseCallName(name: string): string {
  return camel(name);
}

const pageType = (page: string): string => `${page.charAt(0).toUpperCase()}${page.slice(1)}Contracts`;

function quotedKey(text: string, routeKey: string): number {
  const single = text.indexOf(`'${routeKey}'`);
  const double = text.indexOf(`"${routeKey}"`);
  if (single < 0) return double;
  if (double < 0) return single;
  return Math.min(single, double);
}

function objectAfter(text: string, from: number): string | null {
  const start = text.indexOf('{', from);
  if (start < 0) return null;
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return null;
}

function stringList(block: string, name: string): string[] | null {
  const marker = new RegExp(`["']?${name}["']?\\s*:\\s*\\[`, 'u').exec(block);
  if (!marker) return null;
  const start = marker.index + marker[0].length;
  const end = block.indexOf(']', start);
  if (end < 0) return null;
  return [...block.slice(start, end).matchAll(/['"]([^'"]+)['"]/gu)].map(item => item[1] ?? '');
}

function grantIds(authorityText: string): Set<string> {
  const ids = new Set<string>();
  for (const match of authorityText.matchAll(/["']grantId["']\s*:\s*["']([^"']+)["']/gu)) ids.add(match[1] ?? '');
  return ids;
}

/**
 * Actors and grants of one route, from `access` on that route's key in the L2 contract.
 * A missing `access`, or a grant that is not an `entries[].grantId` of the authority map, stops the route.
 */
export function routeAccess(contractText: string, routeKey: string, authorityText: string): RouteAccessLists {
  const at = quotedKey(contractText, routeKey);
  const block = at < 0 ? null : objectAfter(contractText, at);
  const accessAt = block ? block.search(/["']?access["']?\s*:/u) : -1;
  const access = block && accessAt >= 0 ? objectAfter(block, accessAt) : null;
  const actors = access ? stringList(access, 'actors') : null;
  const grants = access ? stringList(access, 'grants') : null;
  if (!actors || !grants) throw new Error(`the route ${routeKey} has no access in the contract`);
  const known = grantIds(authorityText);
  for (const grant of grants) {
    if (!known.has(grant)) throw new Error(`the grant ${grant} is not in the authority map`);
  }
  return { actors, grants };
}

function indentBody(body: string): string {
  return body.split('\n').map(line => (line.trim() && !line.startsWith(' ') ? `  ${line}` : line)).join('\n');
}

/** `http_controllers/<page>.ts`: the routes of one page, joined by code. */
export function emitPage(input: PageEmitInput): string {
  const { project, moduleName, page, routes } = input;
  const base = `/_${project}_/l1/${moduleName}`;
  const used = [...new Set(routes.flatMap(route => route.usecases))].sort();
  const lines: string[] = [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_1_external/http_controllers/${page}.ts" enhancement="_blank"/>`,
    '',
    `import { AppError, type BffResponse, type ControllerRoute, type IRequestEnvelope } from '/_102034_/l1/server/layer_2_controllers/contracts.js';`,
    `import type { ${pageType(page)} } from '${input.contract}';`,
    `import { actorOf, authorizeRoute, callRead, callWrite, pick, projectOutput } from '${base}/layer_1_external/assembly.js';`,
  ];
  lines.push(`import { checkRouteInput, type RouteInputSchema } from '/_102034_/l1/server/layer_2_controllers/routeInput.js';`);
  for (const name of used) {
    lines.push(`import { ${usecaseCallName(name)} } from '${base}/layer_2_application/usecases/${name}.js';`);
  }
  lines.push(
    '',
    `const STATUS = ${JSON.stringify(REFUSALS)} as const;`,
    '',
  );
  // Outside the functions: the platform keeps the validator by the object.
  for (const route of routes) lines.push(`const ${route.functionName}Input: RouteInputSchema = ${JSON.stringify(route.input)};`);
  if (routes.length) lines.push('');
  lines.push('export const routes: ControllerRoute[] = [');
  for (const route of routes) {
    const describe = route.describe ? `, describe: ${JSON.stringify(route.describe)}` : '';
    lines.push(`  { key: '${route.route}', handler: ${route.functionName}${describe} },`);
  }
  lines.push('];');
  for (const route of routes) {
    const actors = JSON.stringify(route.access.actors);
    const grants = JSON.stringify(route.access.grants);
    lines.push(
      '',
      `export async function ${route.functionName}(input: IRequestEnvelope): Promise<BffResponse> {`,
      `  const roles = authorizeRoute(input, { actors: ${actors}, grants: ${grants} });`,
      '  const actor = actorOf(input.ctx, roles);',
      `  checkRouteInput(input.request.params, ${route.functionName}Input);`,
      indentBody(route.body),
      '}',
    );
  }
  lines.push('');
  return lines.join('\n');
}
