/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/domain30Gate.ts" enhancement="_blank"/>

import type { D1Field } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Artifact.js';

/**
 * A timestamp the server fills (`filledBy: system`) is never an input.
 * A reference is not: its origin comes from a later question.
 * `targetStoredInPlatform` stays so callers that still pass it compile; it no longer changes the answer.
 * `readDerived`, the New Release compare and `systemFieldsOf` all call this.
 */
export function serverFillsField(field: { type?: string; ref?: string }, targetStoredInPlatform: boolean): boolean {
  void targetStoredInPlatform;
  return field.type === 'timestamp';
}

function field(name: string, type: string, derived?: boolean, ref?: string, of?: string): D1Field {
  const out: D1Field = { name, type };
  if (derived) out.derived = true;
  if (ref) out.ref = ref;
  if (of) out.of = of;
  return out;
}
