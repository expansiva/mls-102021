/// <mls fileReference="_102021_/l2/agentDefsL1/steps/support70/generatedSettings.ts" enhancement="_blank"/>

// d1_355: a setting of an outside system the L4 marks `generated: true` (the platform makes the value, nobody types it) must reach the declaration of the connection, because the
// platform reads the mark there and only there. The resolver that reads `externalSystems` of the L4 lives in 102020 and keeps `id/title/description/secret`; the D1 reads the mark from
// the same L4 object here. A setting without the mark is left exactly as it was (no `generated: false`): the def of a module that has none is byte for byte the same.

import type { DeclaredSystem } from '/_102021_/l2/helpers/connections/catalogResolve.js';

export type D1DeclaredSetting = DeclaredSystem['settings'][number] & { generated?: true };
export type D1DeclaredSystem = Omit<DeclaredSystem, 'settings'> & { settings: D1DeclaredSetting[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The systems with `generated: true` on the settings the L4 marks so; every other setting is the one the resolver gave. */
export function withGeneratedSettings(systems: readonly DeclaredSystem[], integration: unknown): D1DeclaredSystem[] {
  const rows = isRecord(integration) && Array.isArray(integration.externalSystems) ? integration.externalSystems.filter(isRecord) : [];
  return systems.map(system => {
    const row = rows.find(item => item.id === system.id);
    const marked = new Set((row && Array.isArray(row.settings) ? row.settings : []).filter(isRecord).filter(item => item.generated === true).map(item => String(item.id)));
    return { ...system, settings: system.settings.map(setting => (marked.has(setting.id) ? { ...setting, generated: true as const } : setting)) };
  });
}
