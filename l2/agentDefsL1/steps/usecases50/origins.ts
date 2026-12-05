/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/origins.ts" enhancement="_blank"/>

// d1_413 s3: a write usecase def records the closed answer for each system-filled field,
// and a 1:N child the parent writes is a list (`cardinality: 'many'`).

const WRITE = new Set(['create', 'update', 'transition']);

export interface D1FieldOrigin {
  field: string;
  kind: 'input' | 'session' | 'computed' | 'fromRelated' | 'resolve';
  relationship?: string;
  source?: string;
  capability?: string;
}

export interface D1WrittenChild {
  childId: string;
  relationshipId: string;
  cardinality: 'many';
}

export interface D1OriginRelationship {
  id: string;
  to: string;
  cardinality: string;
}

export function l4Relationships(body: unknown): D1OriginRelationship[] {
  if (!isRecord(body) || !isRecord(body.relationships)) return [];
  const out: D1OriginRelationship[] = [];
  for (const [key, value] of Object.entries(body.relationships)) {
    if (!isRecord(value) || typeof value.to !== 'string' || !value.to) continue;
    const id = typeof value.relationshipId === 'string' && value.relationshipId ? value.relationshipId : key;
    out.push({ id, to: value.to, cardinality: typeof value.cardinality === 'string' ? value.cardinality : '' });
  }
  return out.sort((left, right) => left.id.localeCompare(right.id));
}

/** Scalar ref path → target entity ids. An object is not a field. */
export function l4FieldRefs(body: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const root = isRecord(body) && isRecord(body.record) ? body.record : body;
  const walk = (fields: unknown, prefix: string): void => {
    if (!isRecord(fields)) return;
    for (const [name, value] of Object.entries(fields)) {
      if (!isRecord(value)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      if (value.type === 'object') {
        walk(value.fields, path);
        continue;
      }
      const to = targetsOf(value.to);
      if (to.length) out[path] = to;
    }
  };
  walk(isRecord(root) ? root.fields : null, '');
  return out;
}

export function originsFor(
  entityId: string,
  choices: Readonly<Record<string, string>> | undefined,
  relationships: readonly D1OriginRelationship[],
): D1FieldOrigin[] {
  if (!choices) return [];
  const prefix = `${entityId}.`;
  const out: D1FieldOrigin[] = [];
  for (const key of Object.keys(choices).sort()) {
    if (!key.startsWith(prefix)) continue;
    const parsed = parseChoice(key.slice(prefix.length), choices[key], relationships);
    if (parsed) out.push(parsed);
  }
  return out;
}

/** 1:N children this write records. Absent relationship or any other cardinality stays out. */
export function childrenFor(
  entityId: string,
  operation: string,
  writers: readonly { childId: string; parentId: string; relationshipId: string }[] | undefined,
  relationships: readonly D1OriginRelationship[],
): D1WrittenChild[] {
  if (!WRITE.has(operation)) return [];
  const out: D1WrittenChild[] = [];
  for (const child of writers ?? []) {
    if (child.parentId !== entityId || !child.relationshipId) continue;
    const rel = relationships.find(item => item.id === child.relationshipId);
    if (!rel || rel.cardinality !== '1:N') continue;
    out.push({ childId: child.childId, relationshipId: child.relationshipId, cardinality: 'many' });
  }
  return out.sort((left, right) => left.childId.localeCompare(right.childId) || left.relationshipId.localeCompare(right.relationshipId));
}

function parseChoice(
  field: string,
  choice: string,
  relationships: readonly D1OriginRelationship[],
): D1FieldOrigin | null {
  if (!field || !choice) return null;
  if (choice === 'input' || choice === 'session' || choice === 'computed') return { field, kind: choice };
  if (choice.startsWith('resolve:')) {
    const capability = choice.slice('resolve:'.length);
    if (!capability) return null;
    return { field, kind: 'resolve', capability };
  }
  if (choice.startsWith('fromRelated:')) {
    const rest = choice.slice('fromRelated:'.length);
    const rel = [...relationships].sort((left, right) => right.id.length - left.id.length).find(item => rest.startsWith(`${item.id}.`));
    if (!rel) return null;
    const source = rest.slice(rel.id.length + 1);
    if (!source) return null;
    return { field, kind: 'fromRelated', relationship: rel.id, source };
  }
  return null;
}

function targetsOf(to: unknown): string[] {
  if (typeof to === 'string' && to) return [to];
  if (!Array.isArray(to)) return [];
  return to.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
