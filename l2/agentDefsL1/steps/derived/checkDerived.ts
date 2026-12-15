/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/checkDerived.ts" enhancement="_blank"/>

import { adapterFilledLeaves } from '/_102021_/l2/helpers/l1Defs/derivedFill.js';
import { checkDerivedShape, type L1DerivedField } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { EntityDerived } from '/_102021_/l2/agentDefsL1/steps/derived/derivedFacts.js';

export interface DerivedFacts {
  entity: EntityDerived;
  /** The names of the L4 (fields with and without the entity, entities) that a calculation may use. Never a rule id. */
  data: ReadonlySet<string>;
  rules: ReadonlySet<string>;
  /** `<Port>.<function>` of every port of the module, and the functions of the port of this entity. */
  portFunctions: ReadonlySet<string>;
  ownFunctions: ReadonlySet<string>;
  /** The `.ts` of the adapter of the entity, when it exists. */
  adapterSource: string | null;
}

export interface DerivedAnswer {
  fields: L1DerivedField[];
  /** Fields the system stamps at a moment: none of the three answers fits; the unit stops with the name. */
  unexplained: string[];
}

export interface DerivedCheck {
  errors: string[];
  /** A `platform` answer that waits for the `.ts` of the adapter: the materialization stops if the adapter does not fill it. */
  pending: string[];
}

const tail = (path: string): string => path.split('.').pop() ?? path;
const known = (names: ReadonlySet<string>, name: string): boolean => {
  const parts = name.replaceAll('[]', '').split('.');
  return parts.some((_, index) => names.has(parts.slice(index).join('.')));
};

/**
 * d1_477 s1d. The conference of the answer of the model for ONE entity: each derived field the record does not carry has ONE of three answers. `computed` is checked as the d1_476 s7
 * does (the rules and the data exist, a rule is no datum). `platform` is checked in the adapter: it must fill the field from a platform call, in the function it names; a false
 * "platform" (the adapter fills nothing, as for a sum of the module) is refused with the message that asks for the account. `gap` says what is missing.
 */
export function checkDerivedAnswer(facts: DerivedFacts, answer: DerivedAnswer): DerivedCheck {
  const errors: string[] = [];
  const pending: string[] = [];
  if (answer.unexplained.length) errors.push(`STOPPED ${facts.entity.entityId}: ${answer.unexplained.join(', ')} is recorded by the system at a moment: no calculation, no platform call and no gap explain it`);
  const wanted = new Set(facts.entity.notCarried);
  const seen = new Set<string>();
  for (const item of answer.fields) {
    if (!wanted.has(item.field)) errors.push(`${item.field} is not a derived field that the record of ${facts.entity.entityId} lacks`);
    if (seen.has(item.field)) errors.push(`${item.field} is answered twice`);
    seen.add(item.field);
  }
  for (const field of wanted) if (!seen.has(field) && !answer.unexplained.includes(field)) errors.push(`${field} has no answer: computed, platform or gap`);
  for (const message of checkDerivedShape({ artifactType: 'l1Derived', entityId: facts.entity.entityId, fields: answer.fields })) errors.push(message);
  for (const item of answer.fields) {
    const leaf = tail(item.field);
    if (item.answer === 'computed') {
      for (const rule of item.rules ?? []) {
        if (!facts.rules.has(rule)) errors.push(`${item.field}: ${rule} is not a rule of the L4`);
      }
      for (const name of item.from ?? []) {
        if (facts.rules.has(name)) errors.push(`${item.field}: ${name} is a rule, not a datum: name the data the rule uses`);
        else if (tail(name) === leaf || name === item.field) errors.push(`${item.field}: from ${name} is the value itself`);
        else if (!known(facts.data, name)) errors.push(`${item.field}: ${name} is not in the L4: the value cannot be computed, declare the gap`);
      }
      for (const port of item.ports ?? []) if (!facts.portFunctions.has(port)) errors.push(`${item.field}: ${port} is not a function of a port of the module (write <Port>.<function>)`);
    } else if (item.answer === 'platform') {
      const name = item.portFunction ?? '';
      if (!facts.ownFunctions.has(name)) errors.push(`${item.field}: ${name || '(none)'} is not a function of the port of ${facts.entity.entityId}`);
      else if (facts.adapterSource === null) pending.push(`${item.field} (${name}): the adapter of ${facts.entity.entityId} is not written yet; the materialization stops if it does not fill the field from a platform call`);
      else if (!(adapterFilledLeaves(facts.adapterSource, [leaf])[name] ?? []).includes(leaf)) {
        errors.push(`${item.field}: the adapter does not fill ${leaf} from a platform call in ${name}: the platform does not give it; explain the account (computed, with the rule and the data) or declare the gap`);
      }
    }
  }
  return { errors: [...new Set(errors)], pending };
}
