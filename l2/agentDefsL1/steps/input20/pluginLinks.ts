/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/pluginLinks.ts" enhancement="_blank"/>

// d1_426: a plugin of the L4 is used by the steps of the journeys (`usedBy`: `<journey>.<step>`). A step of kind `act` leads to the usecase of its entity and effect, by structure (no text is matched). A plugin the platform
// does not implement (`isNs5PluginImplemented`, the one list, kept by the L4 side) marks the usecases it leads to: the usecase refuses the part of the operation that needs it, with a reason, before it writes.

import { usecasesOfJourneySteps } from '/_102021_/l2/agentDefsL1/steps/input20/externalCalls.js';
import type { D1PluginGap, D1PluginUnavailable, D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { isNs5PluginImplemented } from '/_102035_/l2/solution/gates/integration70/contracts.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];
}

export interface PluginLink {
  pluginId: string;
  usedBy: string[];
  /** The step → usecase pairs the structure gives. */
  linked: Array<{ ref: string; usecaseId: string }>;
  /** The `usedBy` that lead to no usecase: the link failed (it is not the platform that lacks the plugin). */
  unlinked: string[];
  implemented: boolean;
}

/** One entry per plugin row of the L4 integration, in the order of the L4. */
export function pluginLinksOf(input: { plugins: unknown; journeys: Record<string, unknown>; usecases: readonly D1SelectedUsecase[]; isImplemented?: (pluginId: string) => boolean }): PluginLink[] {
  const out: PluginLink[] = [];
  for (const row of Array.isArray(input.plugins) ? input.plugins : []) {
    if (!isRecord(row) || typeof row.pluginId !== 'string' || !row.pluginId) continue;
    const usedBy = strings(row.usedBy);
    const linked = usecasesOfJourneySteps(usedBy, input.journeys, input.usecases);
    out.push({
      pluginId: row.pluginId,
      usedBy,
      linked,
      unlinked: usedBy.filter(ref => !linked.some(item => item.ref === ref)),
      implemented: (input.isImplemented ?? isNs5PluginImplemented)(row.pluginId),
    });
  }
  return out;
}

/** The marks the usecases get: `pluginsUnavailable` for each plugin the platform lacks that the usecase is led to, with the steps that lead to it. Sorted. */
export function pluginMarksOf(links: readonly PluginLink[]): Map<string, D1PluginUnavailable[]> {
  const marks = new Map<string, D1PluginUnavailable[]>();
  for (const link of links.filter(item => !item.implemented)) {
    for (const usecaseId of [...new Set(link.linked.map(item => item.usecaseId))].sort()) {
      const steps = link.linked.filter(item => item.usecaseId === usecaseId).map(item => item.ref).sort();
      marks.set(usecaseId, [...(marks.get(usecaseId) ?? []), { pluginId: link.pluginId, steps }].sort((left, right) => left.pluginId.localeCompare(right.pluginId)));
    }
  }
  return marks;
}

/** What the report says of a plugin the platform lacks (for diagnosis; the tab of the L4 reads the L4 and the list, not this): `usedBy` as the L4 has it. */
export function pluginGapsOf(links: readonly PluginLink[]): D1PluginGap[] {
  return links.filter(link => !link.implemented).map(link => ({ pluginId: link.pluginId, code: 'PLUGIN_UNAVAILABLE' as const, usedBy: [...link.usedBy] }));
}
