/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/layout.ts" enhancement="_blank"/>

/**
 * Single map of L1 def folders. Later stages read `DEF_FOLDERS` and `checkLayerDirection`.
 * Folders match the target tree: domain, application (including workflows), and external.
 */

export type DefKind =
  | 'entity'
  | 'errors'
  | 'port'
  | 'usecase'
  | 'workflow'
  | 'httpController'
  | 'auth'
  | 'persistence'
  | 'integration'
  | 'assembly';

export type LayerNumber = 1 | 2 | 3;

export type StageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface DefFolder {
  kind: DefKind;
  /** Directory under `l1/<module>/`, with no leading slash. */
  folder: string;
  layer: LayerNumber;
  stage: StageNumber;
}

export const DEF_FOLDERS: readonly DefFolder[] = [
  { kind: 'entity', folder: 'layer_3_domain/entities', layer: 3, stage: 1 },
  { kind: 'errors', folder: 'layer_3_domain', layer: 3, stage: 1 },
  { kind: 'port', folder: 'layer_2_application/ports', layer: 2, stage: 2 },
  { kind: 'usecase', folder: 'layer_2_application/usecases', layer: 2, stage: 3 },
  // The target has no separate stage number for workflows. They live in the application layer with usecases.
  { kind: 'workflow', folder: 'layer_2_application/workflows', layer: 2, stage: 3 },
  { kind: 'httpController', folder: 'layer_1_external/http_controllers', layer: 1, stage: 4 },
  { kind: 'auth', folder: 'layer_1_external/auth', layer: 1, stage: 4 },
  { kind: 'persistence', folder: 'layer_1_external/persistence', layer: 1, stage: 5 },
  { kind: 'integration', folder: 'layer_1_external/integration', layer: 1, stage: 5 },
  { kind: 'assembly', folder: 'layer_1_external', layer: 1, stage: 6 },
];

const FOLDER_BY_KIND = new Map(DEF_FOLDERS.map(entry => [entry.kind, entry]));

/** Folder of one def kind. Read by the stage runners. */
export function folderFor(kind: DefKind): DefFolder {
  const entry = FOLDER_BY_KIND.get(kind);
  if (!entry) throw new Error(`unknown def kind: ${kind}`);
  return entry;
}

/** A def file name is `<stem>.defs.ts`. The stem has no dot. */
export function isDefFileName(fileName: string): boolean {
  return /^[A-Za-z0-9_]+\.defs\.ts$/u.test(fileName);
}

export interface LayerDefRef {
  path: string;
  dependencies: readonly string[];
}

export interface LayerViolation {
  path: string;
  dependency: string;
  fromLayer: LayerNumber;
  toLayer: LayerNumber;
}

/**
 * Direction is inward only: layer 1 may use layer 2 and layer 3, layer 2 may use layer 3.
 * Layer 3 may not depend on any L1 def. Layer 2 may not depend on layer 1.
 * Paths that are not L1 (L4, L2, and anything else) are ignored.
 */
export function checkLayerDirection(defs: readonly LayerDefRef[]): LayerViolation[] {
  const violations: LayerViolation[] = [];
  for (const def of defs) {
    const fromLayer = layerOfPath(def.path);
    if (fromLayer === undefined) continue;
    for (const dependency of def.dependencies) {
      const toLayer = layerOfPath(dependency);
      if (toLayer === undefined) continue;
      const outward = fromLayer === 3 || (fromLayer === 2 && toLayer === 1);
      if (outward) violations.push({ path: def.path, dependency, fromLayer, toLayer });
    }
  }
  return violations;
}

/** Layer of an L1 path. Undefined when the path is not an L1 def (L4 and L2 stay out). */
export function layerOfPath(path: string): LayerNumber | undefined {
  if (path.includes('layer_3_domain')) return 3;
  if (path.includes('layer_2_application')) return 2;
  if (path.includes('layer_1_external')) return 1;
  return undefined;
}
