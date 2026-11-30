/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/moneyContext.ts" enhancement="_blank"/>

// d1_373: an amount (the `money` of the L4) is an exact decimal text; the platform has the functions that add, multiply, compare and round it (`/_102034_/l2/shared/money.js`, rt347). The steps that write
// code tell the model so, but only when the unit touches a field of that type: the paths come from the L4 ontology of the entities the context shows, read as the other contexts read it. No module and
// no field is named here.

import { isRecord } from '/_102021_/l2/helpers/l1Defs/definition.js';

export const MONEY_IMPORT = '/_102034_/l2/shared/money.js';
/** The source of the platform money functions, read for their signatures (the model cannot use a function it is not shown). */
export const MONEY_SOURCE_REF = '_102034_/l2/shared/money.ts';

/** The paths (`details.price`) of the fields of type `money` in the `record.fields` of an ontology source (`export const x = {…} as const;`); empty when there is none or it does not parse. */
export function moneyPathsOf(ontologySource: string | null): string[] {
  const text = ontologySource ? /=\s*(\{[\s\S]*\})\s*as const/u.exec(ontologySource)?.[1] : undefined;
  if (!text) return [];
  let root: unknown;
  try { root = JSON.parse(text); } catch { return []; }
  const out: string[] = [];
  const walk = (fields: unknown, prefix: string): void => {
    if (!isRecord(fields)) return;
    for (const [name, meta] of Object.entries(fields)) {
      if (!isRecord(meta)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      if (meta.type === 'money') out.push(path);
      walk(meta.fields, path);
    }
  };
  walk(isRecord(root) && isRecord(root.record) ? root.record.fields : null, '');
  return out;
}

/** The section: which fields are amounts, what an amount is, and the signatures of the platform functions (`signatures`, the exports of `MONEY_SOURCE_REF`). '' when no entity has one. */
export function moneySection(entries: ReadonlyArray<{ entityId: string; paths: readonly string[] }>, signatures = ''): string {
  const lines = entries.filter(item => item.paths.length).map(item => `- ${item.entityId}: ${item.paths.map(path => `\`${path}\``).join(', ')}`);
  if (!lines.length) return '';
  return [
    '## Money fields',
    '',
    ...lines,
    `A value of type money is a decimal string; arithmetic and comparison on it use the platform money functions (\`${MONEY_IMPORT}\`), never \`Number\`, \`parseFloat\` or \`toFixed\`.`,
    ...(signatures.trim() ? ['', '```ts', signatures.trim(), '```'] : []),
    '',
  ].join('\n');
}
