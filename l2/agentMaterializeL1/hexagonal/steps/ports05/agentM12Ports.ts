/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/ports05/agentM12Ports.ts" enhancement="_blank"/>

import type { IAgentAsync } from '/_102027_/l2/aiAgentBase.js';
import { M12_PORTS_AGENT_NAME } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { deterministicPhaseAgent } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';

export function createAgent(): IAgentAsync {
  return deterministicPhaseAgent(M12_PORTS_AGENT_NAME, 'hexagonal/steps/ports05', 'Materialize l1 port interfaces from the def, without an LLM', 'ports');
}
