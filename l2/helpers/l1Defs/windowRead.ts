/// <mls fileReference="_102021_/l2/helpers/l1Defs/windowRead.ts" enhancement="_blank"/>

/** Capability that makes an entity a `ddm`: a summary computed over a window. */
export const BY_WINDOW = 'aggregate.byWindow';
/** Ontology `read.window`: the same window-read summary, without a table aggregate. */
export const READ_WINDOW = 'read.window';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function capabilityMap(source: unknown): Record<string, unknown> | null {
  if (!isRecord(source)) return null;
  return isRecord(source.capabilities) ? source.capabilities : source;
}

/**
 * True when the ontology body, a capabilities object, or a list of capability names
 * declares a window-read summary (`read.window` or `aggregate.byWindow`).
 * On a body or map, the capability value must be a string (the same shape the ontology stores).
 */
export function hasWindowRead(source: unknown): boolean {
  if (Array.isArray(source)) {
    return source.some(name => name === BY_WINDOW || name === READ_WINDOW);
  }
  const caps = capabilityMap(source);
  if (!caps) return false;
  return typeof caps[BY_WINDOW] === 'string' || typeof caps[READ_WINDOW] === 'string';
}
