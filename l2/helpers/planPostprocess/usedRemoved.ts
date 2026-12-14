/// <mls fileReference="_102021_/l2/helpers/planPostprocess/usedRemoved.ts" enhancement="_blank"/>

// Reads route→usecase the same way input20 does. A contract-only walk misses nested outputs
// (output.tarefa.responsavel reads Participante). The snapshot oracle waits for agentDefsL1.
import type { D1InputArtifacts } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';

/// **collab_i18n_start**
const message_en = {
  backendNewReleaseWaits: 'the backend New Release waits for the phase in which agentDefsL1 generates this',
};
const message_pt = {
  backendNewReleaseWaits: 'o New Release do backend espera a fase em que o agentDefsL1 gera isto',
};
type WaitMessage = typeof message_en;
const waitMessages: { [key: string]: WaitMessage } = { en: message_en, pt: message_pt };
/// **collab_i18n_end**

function waitLanguage(): string {
  const sitesLang = (globalThis as { mls?: { sites?: { getLanguage?: () => string | undefined } } }).mls?.sites?.getLanguage?.();
  const lang = String(sitesLang || '').toLowerCase();
  if (waitMessages[lang]) return lang;
  const short = Object.keys(waitMessages).find(key => lang.slice(0, 2) === key);
  return short || 'en';
}

/** The New Release of the backend does not read the old defs agent. */
export function backendNewReleaseWaits(): never {
  throw new Error(`backendNewReleaseWaits: ${waitMessages[waitLanguage()].backendNewReleaseWaits}`);
}

/** A `toRemove` usecase a contract route still calls, with the entity and operation from the snapshot. */
export interface UsedRemovedUsecase {
  id: string;
  routes: string[];
  entity: string;
  operation: string;
  /**
   * d1_234: a usecase of an external entity (it names its call, d1_195) that the plan has no row of: the defs generator makes it from the L4
   * calls, as it does for a clean plan, so it only leaves `removed`. A row put back as well was the same usecase twice (the split made it
   * again) and left the planned id of the call without a step.
   */
  derived?: boolean;
}

/**
 * Drop usecase rows from `removed`, then a removed id that shows up in `selection.requests[].uses`
 * is still required. `entity` and `operation` come from `selection.usecases`.
 */
export function usedRemovedUsecases(
  identity: { project: number; moduleName: string },
  artifacts: D1InputArtifacts,
): UsedRemovedUsecase[] {
  void identity;
  void artifacts;
  backendNewReleaseWaits();
}

/** The ids of the usecase rows the plan (backend or effort) lists. */
function plannedUsecaseIds(artifacts: D1InputArtifacts): Set<string> {
  const ids = new Set<string>();
  for (const doc of [artifacts.backend, artifacts.effort]) {
    if (!isRecord(doc) || !Array.isArray(doc.usecases)) continue;
    for (const row of doc.usecases) if (isRecord(row) && typeof row.usecaseId === 'string' && row.usecaseId) ids.add(row.usecaseId);
  }
  return ids;
}

function usecaseRemovedIds(artifacts: D1InputArtifacts): Set<string> {
  const ids = new Set<string>();
  for (const doc of [artifacts.backend, artifacts.effort]) {
    if (!isRecord(doc) || !Array.isArray(doc.removed)) continue;
    for (const row of doc.removed) {
      if (!isRecord(row) || row.kind !== 'usecase') continue;
      if (typeof row.id === 'string' && row.id) ids.add(row.id);
    }
  }
  return ids;
}

function withoutUsecaseRemoved(artifacts: D1InputArtifacts): D1InputArtifacts {
  return {
    ...artifacts,
    backend: stripUsecaseRemoved(artifacts.backend),
    effort: stripUsecaseRemoved(artifacts.effort),
  };
}

function stripUsecaseRemoved(doc: unknown): unknown {
  if (!isRecord(doc) || !Array.isArray(doc.removed)) return doc;
  return {
    ...doc,
    removed: doc.removed.filter(row => !isRecord(row) || row.kind !== 'usecase'),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
