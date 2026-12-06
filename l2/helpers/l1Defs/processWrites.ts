/// <mls fileReference="_102021_/l2/helpers/l1Defs/processWrites.ts" enhancement="_blank"/>

/** A write of one process task. `processId` is empty when the process does not name one. */
export type ProcessTaskWrite =
  | { processId: string; entity: string; operation: 'transition'; transitionRef: string }
  | { processId: string; entity: string; operation: 'create' | 'update' };

function sameWrite(left: ProcessTaskWrite, right: ProcessTaskWrite): boolean {
  if (left.processId !== right.processId || left.entity !== right.entity || left.operation !== right.operation) return false;
  return left.operation !== 'transition' || right.operation !== 'transition' || left.transitionRef === right.transitionRef;
}

/**
 * Writes of process tasks (`mechanical`/`llm`): transition, create and update on `entityRef`,
 * plus create/update in `entityEffects`. One row per process. The plan dedupes by entity and operation.
 */
export function processTaskWrites(workflows: readonly unknown[]): ProcessTaskWrite[] {
  const writes: ProcessTaskWrite[] = [];
  for (const process of workflows) {
    if (!process || typeof process !== 'object') continue;
    const row = process as { processId?: unknown; tasks?: unknown };
    const processId = typeof row.processId === 'string' ? row.processId : '';
    if (!Array.isArray(row.tasks)) continue;
    for (const task of row.tasks) {
      if (!task || typeof task !== 'object') continue;
      const item = task as {
        kind?: unknown;
        effect?: unknown;
        entityRef?: unknown;
        transitionRef?: unknown;
        entityEffects?: unknown;
      };
      if (item.kind !== 'mechanical' && item.kind !== 'llm') continue;
      const push = (write: ProcessTaskWrite) => {
        if (!writes.some(current => sameWrite(current, write))) writes.push(write);
      };
      if (item.effect === 'transition') {
        if (typeof item.entityRef === 'string' && item.entityRef && typeof item.transitionRef === 'string' && item.transitionRef) {
          push({ processId, entity: item.entityRef, operation: 'transition', transitionRef: item.transitionRef });
        }
      } else if ((item.effect === 'create' || item.effect === 'update') && typeof item.entityRef === 'string' && item.entityRef) {
        push({ processId, entity: item.entityRef, operation: item.effect });
      }
      if (!Array.isArray(item.entityEffects)) continue;
      for (const extra of item.entityEffects) {
        if (!extra || typeof extra !== 'object') continue;
        const effectRow = extra as { entityId?: unknown; effects?: unknown };
        if (typeof effectRow.entityId !== 'string' || !effectRow.entityId || !Array.isArray(effectRow.effects)) continue;
        for (const effect of effectRow.effects) {
          if (effect === 'create' || effect === 'update') push({ processId, entity: effectRow.entityId, operation: effect });
        }
      }
    }
  }
  return writes;
}
