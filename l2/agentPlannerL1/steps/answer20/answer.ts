/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/answer.ts" enhancement="_blank"/>

/**
 * The answer of the model to the actions of a call: the tool and its reading. Pure.
 * The check of an answer against the L4 lives in mls-102035; here is only its type.
 */

import type { ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';
import type { PlanAnswer, PlanAnswerBase, PlanOffer, PlanRefusal, PlanUnanswered, PlanWarning } from '/_102035_/l2/solution/plan/types.js';
import type { P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

export const P1_ANSWERS_TOOL_NAME = 'submitP1Answers';

/** What was wrong with the offers of an answer. */
export interface P1BadOffer {
  answerId: string;
  reason: string;
}

/** Each issue names its answer in `where`, as `answers[<answerId>]`. */
export type P1AnswerCheck = (answers: PlanAnswer[]) => PlanWarning[];

export interface P1ReadAnswers {
  /** One for each asked action that came whole. */
  answers: PlanAnswer[];
  /** Asked actions with no usable answer. */
  refused: PlanUnanswered[];
  /** Answers with an incomplete offer, which is left out of them. */
  badOffers: P1BadOffer[];
  /** `answerId` that came and was not asked. */
  notAsked: string[];
}

const PLACES = ['l4', 'platform'] as const;
const IMPORTANCES: readonly ImproveNoteDraft['importance'][] = ['must', 'should', 'could', 'none'];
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
  const note = {
    type: 'object',
    additionalProperties: false,
    required: ['subject', 'l4Names', 'l4Says', 'decided', 'ifWrong', 'importance', 'l4ShouldSay'],
    properties: {
      subject: { type: 'string', description: 'Short camelCase English name of the matter. One item for each matter.' },
      l4Names: { type: 'array', description: 'L4 entities, fields, rules or journeys the note is about. [] when there is none.', items: { type: 'string' } },
      l4Says: { type: 'string', description: 'What the L4 says about it and where, in its own words, or that it says nothing. What a screen asks is not the L4.' },
      decided: { type: 'string', description: 'What this action does about it, clear enough for the next action to do the same. When it could not be done, say so.' },
      ifWrong: { type: 'string', description: 'What happens to the person using the module if this is not what they wanted, and whether they would notice.' },
      importance: { type: 'string', enum: [...IMPORTANCES], description: 'How much the L4 needs to change, judged against what the user asked for in the `sourcePrompt` of the module and not against every module that could exist. must: something the user asked for does not work, or gives a wrong result. should: it works, and the user will probably ask to change it. could: everything the user asked for works and is right, even if a stored value could be better; the change only helps a case the user did not ask for. none: noted only to keep the actions equal.' },
      l4ShouldSay: { type: 'string', description: 'One sentence with what the L4 should say. Empty when importance is none.' },
    },
  };
  const answer = (value: PlanAnswer['answer'], extra: Record<string, unknown>) => object({
    answerId: text,
    answer: { type: 'string', const: value },
    basis: texts,
    does: { type: 'string' },
    ...extra,
    refuses: { type: 'array', items: object({ when: text, says: text }) },
    reads: texts,
    writes: texts,
    notes: { type: 'array', items: note },
    ...(offers ? { offers: { type: 'array', items: object({ text, basis: { type: 'array', minItems: 1, items: text } }) } } : {}),
  }, ['offers']);
  const answers = {
    type: 'array',
    items: {
      anyOf: [
        answer('can', {}),
        answer('canIf', { condition: object({ text }) }),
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
      out.refused.push(own.length
        ? { answerId, cause: 'repeated', reason: 'it was answered more than once' }
        : { answerId, cause: 'noAnswer', reason: 'no answer came for this action' });
      continue;
    }
    const read = readAnswer(takeOffers ? own[0] : { ...own[0], offers: undefined }, action);
    if ('reason' in read) {
      out.refused.push({ answerId, cause: 'refused', reason: read.reason });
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
    does: string(row.does),
    refuses: objects(row.refuses, 'refuses').map((item): PlanRefusal => ({
      when: need(item.when, 'refuses.when'),
      says: need(item.says, 'refuses.says'),
    })),
    reads: strings(row.reads, 'reads'),
    writes: strings(row.writes, 'writes'),
  };
  const notes = readNotes(row.notes, issues);
  if (notes?.length) base.notes = notes;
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
    answer = { ...base, answer: 'canIf', condition: { owner: 'screen', text: need(condition.text, 'condition.text') } };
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

/** An empty list is not written. An incomplete item refuses the whole answer. */
function readNotes(value: unknown, issues: string[]): ImproveNoteDraft[] | undefined {
  if (!Array.isArray(value)) {
    issues.push('notes must be a list');
    return undefined;
  }
  return value.map((item): ImproveNoteDraft => {
    const note = record(item);
    const importance = IMPORTANCES.find(one => one === note.importance);
    if (!importance) issues.push(`notes.importance must be one of ${IMPORTANCES.join(', ')}`);
    const names = Array.isArray(note.l4Names) && note.l4Names.every(name => !!string(name))
      ? note.l4Names.map(name => string(name))
      : [];
    if (!Array.isArray(note.l4Names) || note.l4Names.some(name => !string(name))) issues.push('notes.l4Names must be a list of texts');
    const said = string(note.l4ShouldSay);
    if (typeof note.l4ShouldSay !== 'string') issues.push('notes.l4ShouldSay is empty');
    return {
      subject: needText(note.subject, 'notes.subject', issues),
      l4Names: names,
      l4Says: needText(note.l4Says, 'notes.l4Says', issues),
      decided: needText(note.decided, 'notes.decided', issues),
      ifWrong: needText(note.ifWrong, 'notes.ifWrong', issues),
      l4ShouldSay: said,
      importance: importance ?? 'none',
    };
  });
}

function needText(value: unknown, name: string, issues: string[]): string {
  const out = string(value);
  if (!out) issues.push(`${name} is empty`);
  return out;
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
