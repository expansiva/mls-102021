/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/adapter17/agentM12AdapterUnit.ts" enhancement="_blank"/>

import type { IAgentAsync } from '/_102027_/l2/aiAgentBase.js';
import { M12_ADAPTER_UNIT_AGENT_NAME } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { modelWorkerAgent, type M12ModelLayerSpec } from '/_102021_/l2/agentMaterializeL1/helpers/m12ModelUnits.js';
import { readOptional } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { declarationOperationsKept, externalFacts } from '/_102021_/l2/agentMaterializeL1/steps/external15/declaration.js';
import { M12_ADAPTER_TOOL, M12_ADAPTER_TOOL_DESCRIPTION, adapterAnswerProblems, loadAdapterContext } from '/_102021_/l2/agentMaterializeL1/steps/adapter17/context.js';

export const ADAPTER_SPEC: M12ModelLayerSpec = {
  layer: 'adapter',
  workerAgentName: M12_ADAPTER_UNIT_AGENT_NAME,
  folder: 'steps/adapter17',
  toolName: M12_ADAPTER_TOOL,
  toolDescription: M12_ADAPTER_TOOL_DESCRIPTION,
  context: loadAdapterContext,
  gate: adapterAnswerProblems,
  // d1_356: the effort's run moves the module aside: the adapter comes back from `_old` and is compiled against the declaration of now (kept, or repaired from the file).
  restoreFromOld: true,
  // d1_356: the def of the connection moved without taking an operation out or changing one (the declaration it was made against, in `_old`, says it): the adapter has nothing to rewrite; the compiler decides.
  repairFromFile: async (ctx, unit) => {
    const declaration = ctx.units.find(item => item.layer === 'external' && item.defRef === unit.defRef);
    const folder = declaration && declaration.output.folder.startsWith(`${ctx.run.module}/`) ? `${ctx.run.module}_old${declaration.output.folder.slice(ctx.run.module.length)}` : '';
    const old = declaration && folder ? await readOptional({ ...declaration.output, folder }) : null;
    return old !== null && declarationOperationsKept(old, externalFacts(unit.definition.data));
  },
};

export function createAgent(): IAgentAsync {
  return modelWorkerAgent('Write the adapter of one system outside the app from its declaration', ADAPTER_SPEC);
}
