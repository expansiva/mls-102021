/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.ts" enhancement="_blank"/>

import type { L1EndpointFile, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { emitEndpoint, endpointTypeReport } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.js';
import { derivedFieldRefs, loadAssemblyInput, parseDefsText, type ModuleReader } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';

export interface EndpointsIo extends ModuleReader {
  write(ref: string, text: string): Promise<void>;
}

export interface EndpointsRun {
  lines: string[];
  failed: boolean;
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});

/** The `.ts` that exists is not made again: the def that changed is a request of its own (d1_477 s4). A file that differs from what the def gives now is said by its name. */
async function place(io: EndpointsIo, ref: string, text: string, force: boolean): Promise<string> {
  const current = await io.read(ref);
  if (current === null || force) {
    await io.write(ref, text);
    return `${ref}: written`;
  }
  return current === text ? `${ref}: kept` : `${ref}: STALE, kept: the def gives another text than the file (ask for it to be redone)`;
}

/**
 * d1_477 s3. The endpoints and the assembly of a module of the hexagonal path, by code, no model. It reads the assembly def (and what it points), the endpoint defs and the use case
 * defs; it stops, naming it, when the assembly def does not close; it writes the `.ts` that is absent and says which one is stale.
 */
export async function runEndpoints(io: EndpointsIo, project: number, moduleName: string, force = false): Promise<EndpointsRun> {
  const lines: string[] = [];
  const loaded = await loadAssemblyInput(io, project, moduleName);
  if (!loaded.input) return { lines: [`assembly: STOPPED, nothing was written`, ...loaded.errors.map(error => `  ${error}`)], failed: true };
  const moduleDef = record(parseDefsText((await io.read(`l4/${moduleName}/module.defs.ts`)) ?? ''));
  const language = typeof moduleDef.userLanguage === 'string' ? moduleDef.userLanguage : undefined;
  const usecases = new Map<string, L1UsecaseDef>();
  for (const ref of (await io.list(`${moduleName}/layer_2_application/usecases`)).filter(item => item.endsWith('.defs.ts'))) {
    const def = parseDefsText((await io.read(ref)) ?? '') as L1UsecaseDef | null;
    if (def?.artifactType === 'l1Usecase') usecases.set(def.usecaseId, def);
  }
  const derived = await derivedFieldRefs(io, moduleName);
  lines.push(await place(io, `${moduleName}/layer_1_external/assembly.ts`, emitAssembly(loaded.input), force));
  let failed = false;
  for (const ref of (await io.list(`${moduleName}/layer_2_application/endpoints`)).filter(item => item.endsWith('.defs.ts'))) {
    const file = parseDefsText((await io.read(ref)) ?? '') as L1EndpointFile | null;
    if (file?.artifactType !== 'l1Endpoint') { lines.push(`${ref}: refused: it is not an l1Endpoint def`); failed = true; continue; }
    const input = { file, moduleName, project, usecases, language, derived };
    try {
      lines.push(await place(io, ref.replace(/\.defs\.ts$/u, '.ts'), emitEndpoint(input), force));
      for (const line of endpointTypeReport(input)) lines.push(`  note: ${line}`);
    } catch (error) {
      lines.push(`${ref}: refused: ${error instanceof Error ? error.message : String(error)}`);
      failed = true;
    }
  }
  return { lines, failed };
}
