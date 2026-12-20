/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12Pending.ts" enhancement="_blank"/>

// d1_343: what a scope or target run would send to the model, said BEFORE it runs (and alone, with `dry`). A scope run reuses what has its file, but a unit with no file
// is generated, with the model, even when nobody asked for that unit (a tests page that was skipped by a rule that no longer holds, a unit never written).

import type { M12Request } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { requestModules, storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { pendingAdapterArgs } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';

export interface M12PendingWork {
  module: string;
  /** From scratch: no file, or `force`. A call to the model each. */
  generate: string[];
  /** `target` on a unit that has its file: kept when it compiles against what moved, repaired (a call) when it does not. */
  keepOrRepair: string[];
  /** d1_349 s2, d1_347 s7: units kept as they are (compile and pass the gate against what the run moves): no call. */
  kept: string[];
  /** Pages that serve a connection and have no page test: skipped, nothing generated. */
  skipped: string[];
}

export async function pendingModelWork(project: number, moduleName: string, request: M12Request): Promise<M12PendingWork> {
  const { selected } = await loadRun({ project, module: moduleName, scope: request.scope, target: request.target, force: request.force, ...(request.scratch === undefined ? {} : { scratch: request.scratch }) });
  const work: M12PendingWork = { module: moduleName, generate: [], keepOrRepair: [], kept: [], skipped: [] };
  for (const arg of await pendingAdapterArgs(project, moduleName, selected, request.onlyFunction)) work.generate.push(`l1adapters/${arg}`);
  return work;
}

export function pendingText(works: readonly M12PendingWork[]): string[] {
  const lines: string[] = [];
  const adapterCalls = works.reduce((sum, work) => sum + work.generate.filter(item => item.startsWith('l1adapters/')).length, 0);
  lines.push(`Adapter function calls: ${adapterCalls}.`);
  for (const work of works) {
    lines.push(`- ${work.module}: model units this run will generate ${work.generate.length}${work.generate.length ? ` (${work.generate.join(', ')})` : ''}; keep-or-repair ${work.keepOrRepair.length}${work.keepOrRepair.length ? ` (${work.keepOrRepair.join(', ')})` : ''}${work.kept.length ? `; kept (compiles and passes the gate as it is) ${work.kept.length} (${work.kept.join(', ')})` : ''}; serve pages without a test, skipped ${work.skipped.length}`);
  }
  const total = works.reduce((sum, work) => sum + work.generate.length, 0);
  const repair = works.reduce((sum, work) => sum + work.keepOrRepair.length, 0);
  lines.push(`Model calls: ${total} unit(s) from scratch${repair ? `, up to ${repair} more if the kept ones do not compile` : ''}.${total === 0 && repair === 0 ? ' This run calls no model.' : ''}`);
  return lines;
}

export async function pendingScope(project: number, request: M12Request): Promise<string> {
  const found = requestModules(project, request, storEntries());
  if (found.refusal) return found.refusal;
  const works: M12PendingWork[] = [];
  for (const moduleName of found.modules) works.push(await pendingModelWork(project, moduleName, request));
  return [`dry — ${request.target || request.scope || 'whole project'}: nothing is generated`, ...pendingText(works)].join('\n');
}
