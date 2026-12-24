/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmStoredPath.ts" enhancement="_blank"/>

// Where one L4 leaf lives in the MDM document. The adapter emitters and the MDM seed both call this.

export interface StoredFieldMapEntry {
  from: string;
  to: string;
}

/** `subtype`, `status` and `identification.tags` with no map entry sit at the top of the document. Any other unmapped leaf stays under its group. */
export type StoredLeafKind = 'subtype' | 'status' | 'field';

export function storedPathOf(fieldMap: readonly StoredFieldMapEntry[], from: string, leafKind: StoredLeafKind): string[] {
  const entry = fieldMap.find(item => item.from === from);
  if (entry) return entry.to.split('.').filter(part => part.length > 0);
  const dot = from.lastIndexOf('.');
  const group = dot >= 0 ? from.slice(0, dot) : '';
  const leaf = dot >= 0 ? from.slice(dot + 1) : from;
  if (leafKind === 'subtype' || leafKind === 'status' || from === 'identification.tags') return [leaf];
  return group ? [group, leaf] : [leaf];
}
