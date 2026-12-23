/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/answer.ts" enhancement="_blank"/>

/**
 * The answer of the model to the actions of a call: the tool and its reading. Pure.
 * The check of an answer against the L4 lives in mls-102035; here is only its type.
 */

import type { PlanAnswer, PlanAnswerBase, PlanOffer, PlanRefusal, PlanWarning } from '/_102035_/l2/solution/plan/types.js';
import type { P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

export const P1_ANSWERS_TOOL_NAME = 'submitP1Answers';

/** An action left with no answer, and why. */
export interface P1Unanswered {
  answerId: string;
  reason: string;
}

/** Each issue names its answer in `where`, as `answers[<answerId>]`. */
export type P1AnswerCheck = (answers: PlanAnswer[]) => PlanWarning[];

export interface P1ReadAnswers {
  /** One for each asked action that came whole. */
  answers: PlanAnswer[];
  /** Asked actions with no usable answer. */
  refused: P1Unanswered[];
  /** Answers with an incomplete offer, which is left out of them. */
  badOffers: P1Unanswered[];
  /** `answerId` that came and was not asked. */
  notAsked: string[];
}

const OWNERS = ['backend', 'screen', 'l4', 'platform'] as const;
const PLACES = ['l4', 'platform'] as const;
/** An action with one of these prefixes has no screen: its answer is a `do`. */
const NO_SCREEN = /^(event|arrival|process)\./u;

/** Without `offers` the tool has no such property: they are asked on the first round only. */
export function buildP1AnswersTool(offers = true): mls.msg.LLMTool {
  const text = { type: 'string', minLength: 1 };
  const texts = { type: 'array', items: text };
  const object = (properties: Record<string, unknown>, optional: readonly string[] = []) => ({
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties).filter(key => !optional.includes(key)),
    properties,
  });
  const answer = (value: PlanAnswer['answer'], extra: Record<string, unknown>) => object({
    answerId: text,
    answer: { type: 'string', const: value },
    basis: texts,
    does: value === 'cannot' ? { type: 'string' } : text,
    ...extra,
    refuses: { type: 'array', items: object({ when: text, says: text }) },
    reads: texts,
    writes: texts,
    ...(offers ? { offers: { type: 'array', items: object({ text, basis: { type: 'array', minItems: 1, items: text } }) } } : {}),
  }, ['offers']);
  const answers = {
    type: 'array',
    items: {
      anyOf: [
        answer('can', {}),
        answer('canIf', { condition: object({ owner: { type: 'string', enum: [...OWNERS] }, text }) }),
        answer('cannot', {
          missing: object({ what: text, where: { type: 'string', enum: [...PLACES] }, nearest: text, whyNot: text }),
        }),
      ],
    },
  };
  return {
    type: 'function',
    function: {
      name: P1_ANSWERS_TOOL_NAME,
      description: 'Submit one answer for each action of the list.',
      parameters: object({ type: { type: 'string', const: 'flexible' }, result: object({ answers }) }),
    },
  } as mls.msg.LLMTool;
}

/**
 * `payload` is the unwrapped tool arguments. `kind` comes from the action, never from the model. Without
 * `takeOffers`, an offer that comes anyway is left out without a word.
 */
export function readP1Answers(payload: unknown, asked: readonly P1Action[], takeOffers = true): P1ReadAnswers {
  const rows = list(record(payload).answers).map(record);
  const ids = new Set(asked.map(action => action.answerId));
  const out: P1ReadAnswers = {
    answers: [],
    refused: [],
    badOffers: [],
    notAsked: [...new Set(rows.map(row => string(row.answerId)).filter(id => !ids.has(id)))],
  };
  for (const action of asked) {
    const answerId = action.answerId;
    const own = rows.filter(row => string(row.answerId) === answerId);
    if (own.length !== 1) {
      const reason = own.length ? 'it was answered more than once' : 'no answer came for this action';
      out.refused.push({ answerId, reason });
      continue;
    }
    const read = readAnswer(takeOffers ? own[0] : { ...own[0], offers: undefined }, action);
    if ('reason' in read) {
      out.refused.push({ answerId, reason: read.reason });
      continue;
    }
    out.answers.push(read.answer);
    if (read.offerIssues.length) out.badOffers.push({ answerId, reason: read.offerIssues.join('; ') });
  }
  return out;
}

/**
 * An incomplete row is refused whole: nothing is completed or dropped in silence. An incomplete offer,
 * which is optional, is left out of the answer and named apart.
 */
function readAnswer(
  row: Record<string, unknown>,
  action: P1Action,
): { answer: PlanAnswer; offerIssues: string[] } | { reason: string } {
  const issues: string[] = [];
  const need = (value: unknown, name: string): string => {
    const out = string(value);
    if (!out) issues.push(`${name} is empty`);
    return out;
  };
  const strings = (value: unknown, name: string): string[] => {
    if (Array.isArray(value) && value.every(item => !!string(item))) return value.map(string);
    issues.push(`${name} must be a list of texts`);
    return [];
  };
  const objects = (value: unknown, name: string): Record<string, unknown>[] => {
    if (Array.isArray(value)) return value.map(record);
    issues.push(`${name} must be a list`);
    return [];
  };

  const value = string(row.answer);
  const base: PlanAnswerBase = {
    answerId: action.answerId,
    kind: NO_SCREEN.test(action.answerId) ? 'do' : action.kind,
    basis: strings(row.basis, 'basis').map(planPlace),
    does: value === 'cannot' ? string(row.does) : need(row.does, 'does'),
    refuses: objects(row.refuses, 'refuses').map((item): PlanRefusal => ({
      when: need(item.when, 'refuses.when'),
      says: need(item.says, 'refuses.says'),
    })),
    reads: strings(row.reads, 'reads'),
    writes: strings(row.writes, 'writes'),
  };
  // Absent and empty are the same: most actions have nothing to offer.
  const beforeOffers = issues.length;
  const offers = row.offers === undefined || row.offers === null ? [] : objects(row.offers, 'offers').flatMap((item): PlanOffer[] => {
    const before = issues.length;
    const basis = strings(item.basis, 'offers.basis').map(planPlace);
    if (!basis.length) issues.push('offers.basis is empty');
    const offer = { text: need(item.text, 'offers.text'), basis };
    return issues.length > before ? [] : [offer];
  });
  const offerIssues = issues.splice(beforeOffers);
  if (offers.length) base.offers = offers;

  let answer: PlanAnswer | null = null;
  if (value === 'can') {
    answer = { ...base, answer: 'can' };
  } else if (value === 'canIf') {
    const condition = record(row.condition);
    const owner = OWNERS.find(item => item === condition.owner);
    if (!owner) issues.push(`condition.owner must be one of ${OWNERS.join(', ')}`);
    else answer = { ...base, answer: 'canIf', condition: { owner, text: need(condition.text, 'condition.text') } };
  } else if (value === 'cannot') {
    const missing = record(row.missing);
    const where = PLACES.find(item => item === missing.where);
    if (!where) issues.push(`missing.where must be one of ${PLACES.join(', ')}`);
    else {
      answer = {
        ...base,
        answer: 'cannot',
        missing: {
          what: need(missing.what, 'missing.what'),
          where,
          nearest: need(missing.nearest, 'missing.nearest'),
          whyNot: need(missing.whyNot, 'missing.whyNot'),
        },
      };
    }
  } else {
    issues.push('answer must be can, canIf or cannot');
  }
  return answer && !issues.length ? { answer, offerIssues } : { reason: [...issues, ...offerIssues].join('; ') };
}

/**
 * The address of the plan, `ontology.<Entity>.<a>.<b>`, from one written with the containers of the ontology
 * file: the `record` after the entity and each `fields` with a name after it, in any mix. The name after a
 * `fields` stays, so a field called `fields` does too. Only the form is read: the check refuses what does not exist.
 */
function planPlace(place: string): string {
  const [root, entity, ...path] = place.split('.');
  if (root !== 'ontology' || !path.length) return place;
  const names: string[] = [];
  for (let index = path[0] === 'record' && path.length > 1 ? 1 : 0; index < path.length; index += 1) {
    if (path[index] === 'fields' && index + 1 < path.length) index += 1;
    names.push(path[index]);
  }
  return [root, entity, ...names].join('.');
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function string(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
