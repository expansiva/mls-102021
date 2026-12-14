/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/d1Artifact.ts" enhancement="_blank"/>

export interface D1Field {
  name: string;
  type: string;
  derived?: boolean;
  ref?: string;
  /** Named type of the MDM ontology (`mdm.types`) when `type` is `object`. */
  of?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
