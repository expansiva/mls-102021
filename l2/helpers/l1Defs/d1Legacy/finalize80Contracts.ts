/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/finalize80Contracts.ts" enhancement="_blank"/>

import type { D1StepId } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.js';
import type { D1EnumOrigin, D1EnumUse } from '/_102021_/l2/helpers/l1Defs/d1Legacy/support70Contracts.js';
import type { D1CallAccount } from '/_102021_/l2/helpers/l1Defs/d1Legacy/usecases50CallLog.js';
import type { PoolTraceLine } from '/_102035_/l2/solution/pool.js';

/**
 * v2: `consumed` means a covered consumer was proved for this entity and path.
 * It no longer means "every literal appeared in the seed set".
 * `origin` separates catalog owner, writer and restriction. `uses` names the consumer.
 */
const D1_REPORT_VERSION = '2026-09-24-d1-report-v3' as const;

/** Recognition by the inventory reader is not a runnable backend. */
const INVENTORY_NOTE = 'Inventory recognition is not certification of an executable backend.' as const;

interface D1FinalizePhase {
  stepId: D1StepId;
  executed: boolean;
  status: 'approved' | 'failed' | 'absent';
  error: string;
}

interface D1FinalizeFinding {
  severity: 'error' | 'review';
  code: string;
  path: string;
  message: string;
  ownerRef: string;
}

interface D1FinalizeFile {
  defPath: string;
  action: 'generated' | 'preserved' | 'removed' | 'notGenerated';
  ownerRefs: string[];
  sourceHash: string;
  phase: string;
}

interface D1FinalizeEnum {
  entityId: string;
  path: string;
  /** Effective values declared by the module. Not the catalog. */
  values: string[];
  /** True when `uses` is non-empty. Not runtime enforcement. */
  consumed: boolean;
  origin: D1EnumOrigin;
  uses: D1EnumUse[];
  limits: string;
}

interface D1FinalizePending {
  defPath: string;
  outputPath: string;
  present: boolean;
}

interface D1FinalizeInventory {
  usecaseIds: string[];
  routes: string[];
  portIds: string[];
  tableIds: string[];
}

interface D1ReportArrival {
  event: string;
  route: string;
  needs: Array<{ field: string; status: string }>;
  usecases: string[];
}

export interface D1FinalizeReport {
  schemaVersion: typeof D1_REPORT_VERSION;
  project: number;
  moduleName: string;
  /**
   * Receipts from the call log. Not a billing total and not a unit count.
   * `finalizeCalledModel` / `finalizeOpenedRepair` describe this step only.
   */
  calls: D1CallAccount;
  executableBackend: false;
  inventoryNote: typeof INVENTORY_NOTE;
  defsStatus: 'complete' | 'incomplete' | 'notRun';
  materialization: 'pending' | 'none';
  outcome: 'complete' | 'held';
  blocking: string;
  phases: D1FinalizePhase[];
  findings: D1FinalizeFinding[];
  /** Steps that declared enum values stay on the domain draft. */
  declaredNotConsumedBy: string[];
  enumerations: { consumed: D1FinalizeEnum[]; notConsumed: D1FinalizeEnum[] };
  files: D1FinalizeFile[];
  sources: Array<{ path: string; sha256: string; state: string }>;
  materializationPending: D1FinalizePending[];
  coverage: { checked: boolean; gaps: string[] };
  inventory: D1FinalizeInventory;
  snapshotHash: string;
  /**
   * d1_415: arrivals whose route was not born. Omitted when there is none, so a report without one stays the same.
   * `event` is `<publisher>.<event>`. A review, not an error: `outcome` does not change.
   */
  pendingArrivals?: D1ReportArrival[];
  /**
   * d1_425: every fixed value of an arrival map that passed the check, whether the route of the arrival was born or held. `consumes` is `<publisher>.<event>`; `field` is the path of the field of the consumer as the L4 map writes it;
   * `value` is text (an enum value, not its title). Omitted when there is none. A row with no accepted answer is not here.
   */
  arrivalValues?: Array<{ consumes: string; field: string; value: string }>;
  /**
   * d1_426: a plugin of the L4 the platform does not implement (`isNs5PluginImplemented`), for diagnosis. `usedBy` is the one of the L4. Omitted when there is none.
   */
  pluginGaps?: Array<{ pluginId: string; code: 'PLUGIN_UNAVAILABLE'; usedBy: string[] }>;
  /**
   * Pool trace of the l1 dispatches this agent consumed (optional transport, d1_38). Written
   * before each delete; absent when no dispatch was ever consumed. Not an authorization.
   */
  pool?: PoolTraceLine[];
}

export function parseFinalizeReport(text: string): D1FinalizeReport | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const report = parsed as D1FinalizeReport;
  if (report.schemaVersion !== D1_REPORT_VERSION) return null;
  if ('llmCalls' in report || 'repairOpened' in report) return null;
  if (report.executableBackend !== false) return null;
  if (!isCallAccount(report.calls)) return null;
  if (report.inventoryNote !== INVENTORY_NOTE) return null;
  if (!Array.isArray(report.phases) || !Array.isArray(report.findings) || !Array.isArray(report.files)) return null;
  if (!isEnumBlock(report.enumerations)) return null;
  if (report.outcome !== 'complete' && report.outcome !== 'held') return null;
  if (report.defsStatus !== 'complete' && report.defsStatus !== 'incomplete' && report.defsStatus !== 'notRun') return null;
  return report;
}

function isCallAccount(value: unknown): value is D1CallAccount {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const calls = value as D1CallAccount;
  if (calls.finalizeCalledModel !== false || calls.finalizeOpenedRepair !== false) return false;
  if (!measuredPair(calls.repliesDelivered, calls.repliesUnknown)) return false;
  if (!measuredPair(calls.invocationReplies, calls.invocationUnknown)) return false;
  const generationKnown = calls.repliesDelivered !== null;
  if (generationKnown) {
    if (!nonNegative(calls.promptsAssembled) || !nonNegative(calls.repairsScheduled)) return false;
  } else if (calls.promptsAssembled !== null || calls.repairsScheduled !== null) {
    return false;
  }
  if (calls.repliesDelivered !== null && calls.invocationReplies !== null && calls.invocationReplies > calls.repliesDelivered) {
    return false;
  }
  return true;
}

function measuredPair(count: number | null, reason: string): boolean {
  if (count === null) return typeof reason === 'string' && reason.length > 0;
  return nonNegative(count) && reason === '';
}

function nonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

const RESTRICTIONS = new Set(['inherited', 'subset', 'own', 'invalid', 'unresolved']);

function isEnumBlock(value: D1FinalizeReport['enumerations'] | undefined): value is D1FinalizeReport['enumerations'] {
  if (!value || !Array.isArray(value.consumed) || !Array.isArray(value.notConsumed)) return false;
  return [...value.consumed, ...value.notConsumed].every(item => isEnumRow(item));
}

function isEnumRow(value: unknown): value is D1FinalizeEnum {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as D1FinalizeEnum;
  return typeof row.entityId === 'string' && typeof row.path === 'string' && Array.isArray(row.values)
    && Array.isArray(row.uses) && typeof row.limits === 'string'
    && !!row.origin && RESTRICTIONS.has(row.origin.restriction);
}
