/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.ts" enhancement="_blank"/>

import type { L1DerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

export interface DerivedPortCall {
  /** As the def writes it: `<Entity>Port.<function>`. */
  cited: string;
  entityId: string;
  fn: string;
  /** `ports.<entity>.<function>`. */
  call: string;
}

/** The port functions a computed field cites. A text that is not `<Entity>Port.<function>` stops, with the text. */
export function portCallsOf(def: L1DerivedDef): DerivedPortCall[] {
  const seen = new Map<string, DerivedPortCall>();
  for (const field of def.fields) {
    if (field.answer !== 'computed') continue;
    for (const cited of field.ports ?? []) {
      const match = /^([A-Za-z_]\w*)Port\.([A-Za-z_]\w*)$/u.exec(cited);
      if (!match) throw new Error(`the port ${cited} of ${def.entityId}.${field.field} is not <Entity>Port.<function>`);
      const entityId = match[1] as string;
      const fn = match[2] as string;
      const call = `${lowerFirst(entityId)}.${fn}`;
      if (!seen.has(call)) seen.set(call, { cited, entityId, fn, call });
    }
  }
  return [...seen.values()].sort((left, right) => left.call.localeCompare(right.call, 'en'));
}

export function derivedFunctionName(entityId: string): string {
  return `fill${entityId}Derived`;
}

export interface DerivedParts {
  body: string;
  helpers: string;
}

/**
 * d1_477 s2ca. The head of `<entity>Derived.ts`: the type imports of the record and of the ports the def cites, and
 * `fill<Entity>Derived(records, ports)`. The code copies the records (`structuredClone`) and returns that copy.
 * The body and the helpers are the model's; the body only writes on `next`.
 */
export function emitDerivedFile(def: L1DerivedDef, parts: DerivedParts, project: number, moduleName: string, domain = false): string {
  const entityId = def.entityId;
  const calls = portCallsOf(def);
  const portEntities = [...new Set(calls.map(call => call.entityId))].sort();
  const row = domain ? entityId : `${entityId}Record`;
  const base = `/_${project}_/l1/${moduleName}`;
  const imports = [
    domain
      ? `import type { ${entityId} } from '${base}/layer_3_domain/entities/${entityId}.js';`
      : `import type { ${entityId}Record } from '${base}/layer_2_application/ports/${entityId}Port.js';`,
  ];
  for (const portEntity of portEntities) {
    if (portEntity === entityId) continue;
    imports.push(`import type { ${portEntity}Port } from '${base}/layer_2_application/ports/${portEntity}Port.js';`);
  }
  if (portEntities.includes(entityId)) {
    imports[0] = domain
      ? `import type { ${entityId} } from '${base}/layer_3_domain/entities/${entityId}.js';\nimport type { ${entityId}Port } from '${base}/layer_2_application/ports/${entityId}Port.js';`
      : `import type { ${entityId}Record, ${entityId}Port } from '${base}/layer_2_application/ports/${entityId}Port.js';`;
  }
  const fields = portEntities.map(portEntity => `${lowerFirst(portEntity)}: ${portEntity}Port;`);
  const portsType = fields.length ? `{ ${fields.join(' ')} }` : 'Record<string, never>';
  const indent = (text: string): string => text.trim().split('\n').map(line => (line.trim() ? `  ${line}` : '')).join('\n');
  const out = [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/layer_2_application/derived/${entityId}Derived.ts" enhancement="_blank"/>`,
    '',
    ...imports,
    '',
    `export async function ${derivedFunctionName(entityId)}(records: readonly ${row}[], ports: ${portsType}): Promise<${row}[]> {`,
    `  const next = structuredClone(records) as ${row}[];`,
    indent(parts.body),
    '  return next;',
    '}',
  ];
  if (parts.helpers.trim()) out.push('', parts.helpers.trim());
  return `${out.join('\n')}\n`;
}
