/// <mls fileReference="_102021_/l2/helpers/fieldMark/markedFields.ts" enhancement="_blank"/>

// d1_377 s1: one walk of the ontology fields for both readers (agentDefsL1 and agentMaterializeL1). A field is marked `secret` when `secret` is true, otherwise `onRequest` or `never` when `display` is exactly that. Any other `display` is not a mark.

export type FieldMark = 'secret' | 'onRequest' | 'never';

export interface MarkedField {
  path: string;
  mark: FieldMark;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function markOf(meta: Record<string, unknown>): FieldMark | null {
  if (meta.secret === true) return 'secret';
  if (meta.display === 'onRequest' || meta.display === 'never') return meta.display;
  return null;
}

/** The paths of `fields` (nested through `fields`) that carry `secret`, `onRequest` or `never`. */
export function markedFields(fields: unknown, prefix = ''): MarkedField[] {
  if (!isRecord(fields)) return [];
  const out: MarkedField[] = [];
  for (const [name, meta] of Object.entries(fields)) {
    if (!isRecord(meta)) continue;
    const path = prefix ? `${prefix}.${name}` : name;
    const mark = markOf(meta);
    if (mark) out.push({ path, mark });
    out.push(...markedFields(meta.fields, path));
  }
  return out;
}
