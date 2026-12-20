/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/domain10/runDomain.ts" enhancement="_blank"/>

// d1_494 s2. The domain step writes the stage files by code, then keeps the old domain layer.

import type { L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { parseDefObject, type DomainEntityData, type DomainError } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { emitDomainEntity, emitDomainErrors, emitDomainTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { placeByCode } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import type { M12RunArgs } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { createReader, readOptional, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { fileRef, type M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { runDeterministicLayer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { moduleDefEntries, storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { parseDefinitionSource } from '/_102021_/l2/helpers/l1Defs/definition.js';

/** The stage defs read here: the common envelope. */
interface StageDef { artifactType: string; artifactId: string; moduleName: string; dependencies: string[]; data: unknown }

export async function runDomainLayer(run: M12RunArgs): Promise<string[]> {
  const lines = await emitStageDomain(run);
  lines.push(...await runDeterministicLayer(run, 'domain'));
  return lines;
}

async function emitStageDomain(run: M12RunArgs): Promise<string[]> {
  const lines: string[] = [];
  const read = createReader(run.project);
  for (const entry of moduleDefEntries(run.project, run.module, storEntries())) {
    const info: M12FileInfo = { project: run.project, level: 1, folder: entry.folder, shortName: entry.shortName, extension: '.defs.ts' };
    if (run.target && fileRef(info) !== run.target) continue;
    const text = await readOptional(info);
    if (text === null) continue;
    const parsed = parseDefinitionSource(text);
    if (!('definition' in parsed)) continue;
    const definition = parsed.definition as unknown as StageDef;
    try {
      if (definition.artifactType === 'l1DomainEntity') lines.push(await placeEntity(run, definition, read));
      else if (definition.artifactType === 'l1DomainErrors') lines.push(await placeErrors(run, definition));
      else if (definition.artifactType === 'l1Table') lines.push(await placeTable(run, definition));
    } catch (error) {
      lines.push(`${entry.shortName}: failed, ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return lines;
}

async function placeEntity(run: M12RunArgs, definition: { artifactId: string; moduleName: string; dependencies: string[]; data: unknown }, read: (ref: string) => Promise<string | null>): Promise<string> {
  const data = definition.data as DomainEntityData;
  const ref = l4Ref(run, definition);
  const text = await read(ref);
  if (text === null) return `${definition.artifactId}: failed, L4 ontology was not read at ${ref}`;
  const source = emitDomainEntity({
    project: run.project,
    moduleName: definition.moduleName,
    artifactId: definition.artifactId,
    data,
    ontology: parseDefObject(text, ref),
  });
  const output: M12FileInfo = { project: run.project, level: 1, folder: `${run.module}/layer_3_domain/entities`, shortName: definition.artifactId, extension: '.ts' };
  return place(run, output, source);
}

async function placeErrors(run: M12RunArgs, definition: { moduleName: string; data: unknown }): Promise<string> {
  const data = definition.data as { errors?: DomainError[] };
  const source = emitDomainErrors(run.project, definition.moduleName, data.errors ?? []);
  const output: M12FileInfo = { project: run.project, level: 1, folder: `${run.module}/layer_3_domain`, shortName: 'errors', extension: '.ts' };
  return place(run, output, source);
}

async function placeTable(run: M12RunArgs, definition: { artifactId: string }): Promise<string> {
  const source = emitDomainTable(definition as unknown as L1TableDef, run.project);
  const output: M12FileInfo = { project: run.project, level: 1, folder: `${run.module}/layer_1_external/persistence`, shortName: definition.artifactId, extension: '.ts' };
  return place(run, output, source);
}

/** The ontology of this entity in the module. The platform ontology (`_<project>_/l4/ontology/<family>.defs.ts`) is also a dependency and is not it. */
function l4Ref(run: M12RunArgs, definition: { artifactId: string; dependencies: string[] }): string {
  const own = `/l4/${run.module}/ontology/${definition.artifactId}.defs.ts`;
  const named = definition.dependencies.find(item => item.endsWith(own));
  return named ?? `_${run.project}_${own}`;
}

async function place(run: M12RunArgs, output: M12FileInfo, source: string): Promise<string> {
  const decision = placeByCode(await readOptional(output), source, fileRef(output), { refresh: run.refresh === true, dry: run.dry === true });
  if (decision.write) await writeText(output, source);
  return decision.line;
}
