/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/taskWork.ts" enhancement="_blank"/>

/**
 * What a New Release redoes in a module with `backend.json`: the tasks of `tobe_backend.json` choose the routes and the
 * use cases. `tobe_backend.json` and the Improve of the L4 are only read; nothing of the L1 writes in them.
 */

import { readBackendPlan, readTobeBackendPlan } from '/_102035_/l2/solution/plan/files.js';
import { planOperationItem, type PlanOperation } from '/_102035_/l2/solution/plan/types.js';
import { improveSelectedIds } from '/_102035_/l2/solution/improve/model.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import { readDiffBaseId, readInventoryFromStor, readOutboundEvent, type InventoryRoute } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { routeHit, type Stage4Report, type Touch } from '/_102021_/l2/agentDefsL1/steps/stages/newRelease.js';

const EVENT = 'event.';
/** Operations with no screen: their routes do not exist. */
const NO_SCREEN = /^(event|arrival|process)\./u;

export type RouteRule = 'same name' | 'writes the action' | 'same kind' | 'whole screen' | 'no route';

export interface OperationRoutes {
  rule: RouteRule;
  routes: string[];
}

/** `name` and `on` as a body def keeps a notice. No `on` when no outbound row has the id of the task. */
interface Notice {
  name: string;
  on?: string;
}

interface OperationTask extends OperationRoutes {
  item: string;
}

export interface TaskWork {
  operations: OperationTask[];
  /** Each form a body def may keep of the notice of a task: the one of the L4 of now and the one of the L4 the diff starts from. */
  notices: Array<{ item: string; rows: Notice[] }>;
  /** `where` of the layer 1 origins of the selected suggestions. */
  origins: string[];
  /** Routes of the operations with a task. */
  routes: string[];
  /** The same tasks, origins and diff give the same key. */
  key: string;
  /** One trace line per operation task: the rule that found its routes. */
  lines: string[];
}

/** The routes of a screen operation `<frontend>.<page>.<action>`, by the first rule that finds one. */
export function routesOfOperation(operation: Pick<PlanOperation, 'operationId' | 'kind' | 'writes'>, routes: readonly InventoryRoute[]): OperationRoutes {
  const [, pageId = '', ...rest] = operation.operationId.split('.');
  const action = rest.join('.');
  const screen = routes.filter(item => item.pageId === pageId);
  const written = entities(operation.writes);
  const rules: Array<[RouteRule, (item: InventoryRoute) => boolean]> = [
    ['same name', item => item.routeId.split('.').pop() === action],
    ['writes the action', item => parts(item.route.writes).some(part => part.endsWith(`+${action}`))],
    ['same kind', item => item.route.kind === (operation.kind === 'see' ? 'qry' : 'cmd')
      && (operation.kind === 'see' || entities(parts(item.route.writes)).some(entity => written.includes(entity)))],
    ['whole screen', () => true],
  ];
  for (const [rule, match] of rules) {
    const found = screen.filter(match).map(item => item.routeId).sort((a, b) => a.localeCompare(b, 'en'));
    if (found.length > 0) return { rule, routes: found };
  }
  return { rule: 'no route', routes: [] };
}

/** Null for a module with no `backend.json`: the diff chooses, as before. A removal chooses no route: there is nothing to write again. */
export async function readTaskWork(project: number, moduleName: string, diff: readonly L4DiffItem[]): Promise<TaskWork | null> {
  const backend = await readBackendPlan(moduleName);
  if (!backend) return null;
  const tobe = await readTobeBackendPlan(moduleName);
  if (!tobe) throw new Error(`tobe_backend.json is missing for ${moduleName}, which has backend.json. Nothing was run.`);
  const inventory = await readInventoryFromStor(project, moduleName);
  const prefix = planOperationItem('');
  const operations: OperationTask[] = [];
  const notices: TaskWork['notices'] = [];
  for (const task of tobe.tasks) {
    if (!task.item.startsWith(prefix)) continue;
    const id = task.item.slice(prefix.length);
    // A notice that left still takes the bodies that publish it: they are written again without it.
    if (id.startsWith(EVENT)) notices.push({ item: task.item, rows: await noticesOf(project, moduleName, id.slice(EVENT.length)) });
    if (NO_SCREEN.test(id) || task.do === 'remove') continue;
    const operation = backend.operations.find(item => item.operationId === id);
    if (!operation) throw new Error(`tobe_backend.json of ${moduleName} has the task ${task.item} and backend.json has no such operation. Nothing was run.`);
    operations.push({ item: task.item, ...routesOfOperation(operation, inventory.routes) });
  }
  const origins = await selectedOrigins(project, moduleName);
  return {
    operations,
    notices,
    origins,
    routes: [...new Set(operations.flatMap(item => item.routes))].sort((a, b) => a.localeCompare(b, 'en')),
    key: JSON.stringify({ tasks: tobe.tasks.map(task => [task.item, task.do, task.why]), origins, diff }),
    lines: operations.map(item => `${item.item}: ${item.rule}${item.routes.length ? ` -> ${item.routes.join(', ')}` : ''}.`),
  };
}

/** The task names the outbound `id`; a body keeps its `event` and `on`, which may still be the ones from before a rename. */
async function noticesOf(project: number, moduleName: string, outboundId: string): Promise<Notice[]> {
  const now = await readOutboundEvent(project, moduleName, outboundId);
  const baseId = await readDiffBaseId(project, moduleName);
  const before = baseId ? await readOutboundEvent(project, moduleName, outboundId, baseId) : null;
  const rows = [now, before].flatMap(row => row ? [{ name: row.event, on: row.on }] : []);
  return rows.length ? rows : [{ name: outboundId }];
}

/** A suggestion with no `origins`, or not selected, chooses nothing. */
async function selectedOrigins(project: number, moduleName: string): Promise<string[]> {
  const artifact = await readImproveStore(project, moduleName);
  const selected = new Set(improveSelectedIds(artifact));
  const found = artifact.suggestions
    .filter(suggestion => selected.has(suggestion.id))
    .flatMap(suggestion => suggestion.origins ?? [])
    .filter(origin => origin.layer === 1)
    .map(origin => origin.where);
  return [...new Set(found)].sort((a, b) => a.localeCompare(b, 'en'));
}

/**
 * The listed use cases to redo, one entry per cause: the candidates of the routes of each operation, of any other route
 * that went to the model (it had no prose), the publishers of each notice, the cases of the origins and the listed cases
 * that have no def yet (a new route asked for them).
 */
export function unitsOfTasks(
  work: TaskWork,
  asked: readonly string[],
  bodies: ReadonlyMap<string, Record<string, unknown>>,
  report: Stage4Report | undefined,
): Touch[] {
  const listed = new Set((report?.list?.create ?? []).flatMap(item => typeof item.name === 'string' ? [item.name] : []));
  const ordered = (names: readonly string[]): string[] => [...new Set(names.filter(name => listed.has(name)))].sort((a, b) => a.localeCompare(b, 'en'));
  const candidates = (routes: readonly string[]): string[] => ordered((report?.list?.candidates ?? [])
    .flatMap(row => typeof row.route === 'string' && routeHit(row.route, new Set(routes)) ? row.usecases ?? [] : []));
  const unwritten = ordered([...listed].filter(name => !bodies.has(name)));
  return [
    ...(unwritten.length ? [{ item: 'new case', units: unwritten }] : []),
    ...work.operations.map(item => ({ item: item.item, units: candidates(item.routes) })),
    ...asked.filter(route => !work.routes.includes(route)).map(route => ({ item: `route:${route}`, units: candidates([route]) })),
    ...work.notices.map(notice => ({
      item: notice.item,
      units: ordered([...bodies].filter(([, body]) => notice.rows.some(row => publishes(body, row))).map(([name]) => name)),
    })),
    ...work.origins.map(where => ({ item: `origin:${where}`, units: ordered([where]) })),
  ];
}

function publishes(body: Record<string, unknown>, notice: Notice): boolean {
  return Array.isArray(body.events) && body.events.some((event: unknown) => {
    if (!event || typeof event !== 'object') return false;
    const { name, on } = event as { name?: unknown; on?: unknown };
    return name === notice.name && (notice.on === undefined || on === notice.on);
  });
}

function parts(writes: string | undefined): string[] {
  return (writes ?? '').split(',').map(part => part.trim()).filter(Boolean);
}

/** `Entity` of `Entity` or `Entity.capability`. */
function entities(writes: readonly string[]): string[] {
  return writes.map(write => write.split(/[.+]/u)[0] ?? '').filter(Boolean);
}
