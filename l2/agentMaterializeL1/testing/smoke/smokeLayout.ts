/// <mls fileReference="_102021_/l2/agentMaterializeL1/testing/smoke/smokeLayout.ts" enhancement="_blank"/>

// d1_513 s1b: one place for the paths the smoke reads. A module with `http_controllers` is the hexagonal layout; otherwise the adapters layout, with the same paths as before.

import { existsSync } from 'node:fs';
import path from 'node:path';

export interface SmokeLayout {
  kind: 'hexagonal' | 'legacy';
  controllersDir: string;
  persistenceDir: string;
  /** The file the runner imports (`seeds.ts`). */
  seedsFile: string;
  /** The def the plan reads. Empty when this layout has none. */
  seedsDefFile: string;
  integrationDir: string;
  outboundFile: string;
  workflowDir: string;
  requestsDir: string;
  registerFile: string;
}

const LEGACY: SmokeLayout = {
  kind: 'legacy',
  controllersDir: 'layer_1_external/adapters/http/controllers',
  persistenceDir: 'layer_1_external/adapters/persistence',
  seedsFile: 'layer_1_external/adapters/persistence/seeds.ts',
  seedsDefFile: 'layer_1_external/adapters/persistence/seeds.defs.ts',
  integrationDir: 'layer_1_external/adapters/integration',
  outboundFile: 'layer_1_external/adapters/integration/outbound.ts',
  workflowDir: 'layer_1_external/adapters/workflow',
  requestsDir: 'layer_2_application/requests',
  registerFile: 'layer_1_external/adapters/persistence/registerRepositories.ts',
};

const HEXAGONAL: SmokeLayout = {
  kind: 'hexagonal',
  controllersDir: 'layer_1_external/http_controllers',
  persistenceDir: 'layer_1_external/persistence',
  seedsFile: 'layer_1_external/persistence/seeds.ts',
  seedsDefFile: '',
  integrationDir: 'layer_1_external/integration',
  outboundFile: 'layer_1_external/integration/outbound.ts',
  workflowDir: 'layer_1_external/adapters/workflow',
  requestsDir: 'layer_2_application/requests',
  registerFile: 'layer_1_external/persistence/registerRepositories.ts',
};

/** The paths of `module` in the layout its tree has. The hexagonal folder wins when it is present. */
export function layoutOf(tree: string, module: string): SmokeLayout {
  return existsSync(path.join(tree, 'l1', module, 'layer_1_external', 'http_controllers')) ? HEXAGONAL : LEGACY;
}
