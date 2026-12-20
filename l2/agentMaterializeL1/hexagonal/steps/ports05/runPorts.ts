/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/ports05/runPorts.ts" enhancement="_blank"/>

import type { L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { STAGE_PORT_SCHEMA, type StagePortDefinition, type StagePortsIndex } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { emitPort, emitStagePort, emitStagePortsIndex } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { emitTable, placeByCode } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import type { M12RunArgs } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { readOptional, writeText, writeUnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { layerUnits, type M12Context } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { fileRef, type M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { loadRun, runDeterministicLayer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { moduleDefEntries, orderWithinLayer, storEntries, type M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { parseDefinitionSource } from '/_102021_/l2/helpers/l1Defs/definition.js';

/** Without `refresh`, the port layer is the one that keeps an existing `.ts`. With `refresh`, a port or a table is rewritten only when the text emitted now differs. */
export async function runPortLayer(run: M12RunArgs): Promise<string[]> {
  const lines = await emitStagePortFiles(run);
  if (!run.refresh) {
    lines.push(...await runDeterministicLayer(run, 'ports'));
    return lines.length ? lines : ['No ports unit selected.'];
  }
  const { ctx, selected } = await loadRun(run);
  for (const unit of orderWithinLayer(layerUnits(selected, 'ports'))) lines.push(await onePort(ctx, unit, run.dry === true));
  for (const unit of selected) {
    if (unit.definition.artifactType !== 'l1Table') continue;
    lines.push(await oneTable(ctx, unit, run.dry === true));
  }
  return lines.length ? lines : ['No ports unit selected.'];
}

/** Stage ports are not units. One defs file writes one ts file. An existing file stays unless `refresh`. */
async function emitStagePortFiles(run: M12RunArgs): Promise<string[]> {
  const lines: string[] = [];
  for (const entry of moduleDefEntries(run.project, run.module, storEntries())) {
    if (!entry.folder.endsWith('/layer_2_application/ports')) continue;
    const info: M12FileInfo = { project: run.project, level: 1, folder: entry.folder, shortName: entry.shortName, extension: '.defs.ts' };
    if (run.target && fileRef(info) !== run.target) continue;
    const text = await readOptional(info);
    if (text === null) continue;
    const parsed = parseDefinitionSource(text);
    if (!('definition' in parsed)) continue;
    const definition = parsed.definition as { schemaVersion?: string; artifactType?: string; artifactId?: string };
    if (definition.schemaVersion !== STAGE_PORT_SCHEMA) continue;
    try {
      const output: M12FileInfo = { project: run.project, level: 1, folder: entry.folder, shortName: entry.shortName, extension: '.ts' };
      if (definition.artifactType === 'l1Port') {
        lines.push(await placeFile(run, output, emitStagePort(parsed.definition as StagePortDefinition, run.project)));
      } else if (definition.artifactType === 'l1Ports') {
        lines.push(await placeFile(run, output, emitStagePortsIndex(parsed.definition as StagePortsIndex, run.project)));
      }
    } catch (error) {
      lines.push(`${entry.shortName}: failed, ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return lines;
}

async function placeFile(run: M12RunArgs, output: M12FileInfo, source: string): Promise<string> {
  const text = source.endsWith('\n') ? source : `${source}\n`;
  const decision = placeByCode(await readOptional(output), text, fileRef(output), { refresh: run.refresh === true, dry: run.dry === true });
  if (decision.write) await writeText(output, text);
  return decision.line;
}

function asPort(unit: M12Unit): L1PortDef | null {
  const data = unit.definition.data;
  if (unit.definition.artifactType !== 'l1Port' || !data || typeof data !== 'object' || Array.isArray(data)) return null;
  return unit.definition as unknown as L1PortDef;
}

async function onePort(ctx: M12Context, unit: M12Unit, dry: boolean): Promise<string> {
  const port = asPort(unit);
  if (!port) return `${unit.unitId}: failed, PORT_SHAPE`;
  const source = emitPort(port, ctx.run.project);
  return apply(ctx, unit, source.endsWith('\n') ? source : `${source}\n`, dry);
}

async function oneTable(ctx: M12Context, unit: M12Unit, dry: boolean): Promise<string> {
  try {
    return await apply(ctx, unit, emitTable(unit.definition as unknown as L1TableDef, ctx.run.project).source, dry);
  } catch (error) {
    return `${unit.unitId}: failed, ${error instanceof Error ? error.message : String(error)}`;
  }
}

async function apply(ctx: M12Context, unit: M12Unit, source: string, dry: boolean): Promise<string> {
  const decision = placeByCode(await readOptional(unit.output), source, unit.outputRef, { refresh: true, dry });
  if (decision.write) {
    const hash = await writeText(unit.output, source);
    await writeUnitStatus(ctx.run.project, ctx.run.module, {
      layer: unit.layer, unitId: unit.unitId, defRef: unit.defRef, status: 'done', code: '', attempt: 0, diagnostic: '', inputHash: '',
      outputs: { [fileRef(unit.output)]: hash },
    });
  }
  return decision.line;
}
