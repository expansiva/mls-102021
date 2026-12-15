/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/derivedPackage.ts" enhancement="_blank"/>

import type { InventoryEntity, ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { L1DerivedField } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { EntityDerived } from '/_102021_/l2/agentDefsL1/steps/derived/derivedFacts.js';
import type { DerivedAnswer } from '/_102021_/l2/agentDefsL1/steps/derived/checkDerived.js';

export const DERIVED_TOOL = 'writeDerived';

const stringList = { type: 'array', items: { type: 'string' } };
export const DERIVED_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['fields', 'unexplained'],
  properties: {
    fields: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field', 'answer', 'rules', 'from', 'how', 'list', 'ports', 'portFunction', 'basis', 'gapWhat', 'gapBasedOn'],
        properties: {
          field: { type: 'string' },
          answer: { type: 'string', enum: ['computed', 'platform', 'gap'] },
          rules: stringList,
          from: stringList,
          how: { type: 'string' },
          list: { type: 'string' },
          ports: stringList,
          portFunction: { type: 'string' },
          basis: { type: 'string' },
          gapWhat: { type: 'string' },
          gapBasedOn: stringList,
        },
      },
    },
    unexplained: stringList,
  },
} as const;

/** The answer of the tool, kept as the def keeps it: each answer carries only what it needs. */
export function readDerivedAnswer(payload: unknown): DerivedAnswer {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (!Array.isArray(row.fields) || !Array.isArray(row.unexplained)) throw new Error('the answer needs fields and unexplained');
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  const names = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  const fields: L1DerivedField[] = row.fields.map(item => {
    const f = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const answer = text(f.answer) as L1DerivedField['answer'];
    if (answer === 'computed') return { field: text(f.field), answer, rules: names(f.rules), from: names(f.from), how: text(f.how), list: text(f.list), ports: names(f.ports) };
    if (answer === 'platform') return { field: text(f.field), answer, portFunction: text(f.portFunction), basis: text(f.basis) };
    return { field: text(f.field), answer, gap: { what: text(f.gapWhat), basedOn: names(f.gapBasedOn) } };
  });
  return { fields, unexplained: names(row.unexplained) };
}

export interface DerivedPackageInput {
  inventory: ModuleInventory;
  entity: InventoryEntity;
  derived: EntityDerived;
  /** The functions of the ports of the module, as the port defs say them: `<Port>.<function> (input) -> output: description`. */
  portLines: readonly string[];
  /** The `.ts` of the adapter of the entity, when it exists. */
  adapterSource: string | null;
}

const section = (title: string, body: string): string => `# ${title}\n${body.trim()}`;

/**
 * What the model receives for ONE entity: the field it has to explain (with the words of the L4), the fields of the other entities it may read from, the rules of the module with
 * their text, the functions of the ports, and the adapter when it exists (so that "platform" is said only for what the adapter fills).
 */
export function derivedPackage(input: DerivedPackageInput): string {
  const { entity, derived, inventory } = input;
  const lacking = entity.fields.filter(field => derived.notCarried.includes(field.path));
  const rules = inventory.rules.filter(rule => entity.ruleIds.includes(rule.ruleId) || rule.entities.includes(entity.entityId) || inventory.rules.length <= 40);
  const otherFields = inventory.entities.filter(item => item.entityId !== entity.entityId)
    .map(item => `- ${item.entityId} (${item.kind}): ${item.fields.filter(field => !field.derived).map(field => field.path).join(', ')}`).join('\n');
  return [
    section('Entity', `${entity.entityId} (${entity.kind}): ${entity.description}`),
    section('Derived fields the record does NOT carry (each needs ONE answer)', lacking.map(field => `- ${field.path} (${field.type}): ${field.description}`).join('\n')),
    section('Derived fields the record carries (nothing to answer)', derived.carried.length ? derived.carried.map(path => `- ${path}`).join('\n') : '(none)'),
    section('Fields of the entity', entity.fields.map(field => `- ${field.path}: ${field.type}${field.derived ? ' (derived)' : ''}`).join('\n')),
    section('Fields of the other entities (the data a calculation may use)', otherFields || '(none)'),
    section('Rules of the module', rules.map(rule => `- ${rule.ruleId}: ${rule.text}`).join('\n') || '(none)'),
    section('Functions of the ports (the only reads a calculation may name, as <Port>.<function>)', input.portLines.join('\n') || '(none)'),
    section('Adapter of the entity', input.adapterSource ? `\`\`\`ts\n${input.adapterSource.trim()}\n\`\`\`` : '(not written yet)'),
    section('What you return', 'The tool `writeDerived`: one row in `fields` for each derived field of the first list, and `unexplained` (the fields that the system records at a moment).'),
  ].join('\n\n');
}
