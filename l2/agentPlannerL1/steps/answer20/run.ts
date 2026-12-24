/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/run.ts" enhancement="_blank"/>

/**
 * One round of answer20: the call for the open actions, up to two corrections of what is refused, and a
 * second question for each `cannot`, one call at a time. An offer that stays wrong is dropped, and the
 * answer stands. The state between calls is
 * `pool/l1/answer20-draft.json`. Who counts the rounds is the caller; loading and delivering are its ports.
 * A first round that received a `file` is a revision: only what the change of the L4 reaches is asked again.
 */

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import { readJson, writeJson } from '/_102035_/l2/solution/fs.js';
import { canonicalPlanJson } from '/_102035_/l2/solution/plan/marks.js';
import type {
  PlanAnswer,
  PlanDoubt,
  PlanRemoved,
  PlanReply,
  PlanStepArgs,
  PlanUnanswered,
  PlanWarning,
} from '/_102035_/l2/solution/plan/types.js';
import { applyP1CandidateRoot, p1DraftFile, readP1AgentText } from '/_102021_/l2/agentPlannerL1/helpers/p1Core.js';
import { P1_STEP_HOOKS, updateStatus } from '/_102021_/l2/agentPlannerL1/helpers/p1Dispatch.js';
import { requireP1SystemPrompt } from '/_102021_/l2/agentPlannerL1/helpers/p1Alias.js';
import {
  buildP1AnswersTool,
  readP1Answers,
  type P1AnswerCheck,
} from '/_102021_/l2/agentPlannerL1/steps/answer20/answer.js';
import {
  buildP1Package,
  p1Actions,
  p1CapabilitySentence,
  type P1Action,
  type P1PackageSources,
} from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';
import { unwrapP1ArtifactPayload } from '/_102021_/l2/agentPlannerL1/steps/plan20/contracts.js';

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;
/** A place of the L4, in the form of `basis`. */
const L4_PLACE = /^(journeys|ontology|rules|access|workflows|integration)\.\S+$/u;
/** The reason of a removal nobody gave one for. */
const ANSWER_GONE = 'No action of the plan asks for this answer any more.';

export interface P1AnswerInput {
  sources: P1PackageSources;
  /** Screen actions of the whole plan, the ready pages included. */
  screens: P1Action[];
  /** Answers of the round before; none on the first one. */
  previous: PlanAnswer[];
  /** `answerId` of the new or changed actions (second round on). */
  changed: string[];
  /** What the screen side said about the open answers (second round on). */
  replies: PlanReply[];
  /** The check of `mls-102035` over the pages and the L4 of this module. */
  check: P1AnswerCheck;
  /** Only on a first round that revises the plan of before. */
  revision?: P1Revision;
  /** Why an answer left the plan; undefined when nobody said. */
  whyRemoved?: (answerId: string) => string | undefined;
}

export interface P1Revision {
  /** What changed in the L4. */
  items: L4DiffItem[];
  /** Why the change reaches the answer of before to this action; null when it does not. */
  touched: (answer: PlanAnswer, action: P1Action) => string | null;
  /** `answerId` left open by the conversation before, with what `failed` says of it. */
  open: ReadonlyMap<string, string>;
}

export interface P1RoundResult {
  round: number;
  /** Every answer of the plan, the ones kept from before included. */
  answers: PlanAnswer[];
  /** Answered in this round. */
  answered: string[];
  /** Kept answers whose action is no longer in the plan. */
  removed: PlanRemoved[];
  unanswered: PlanUnanswered[];
  doubts: PlanDoubt[];
  warnings: PlanWarning[];
}

export interface P1AnswerPorts {
  load(args: PlanStepArgs): Promise<P1AnswerInput>;
  /** Writes what the round decided and returns the paths written. */
  deliver(args: PlanStepArgs, result: P1RoundResult): Promise<string[]>;
}

interface P1Call {
  planId: string;
  /** The round, or the second question, this call and its corrections belong to. */
  base: string;
  ids: string[];
  /** The `cannot` this call asks again; empty on the call of the round. */
  recheck: string;
  attempt: number;
  transport: number;
  /** Why each of `ids` was refused in the call before; empty on a first call. */
  refused: P1Refused[];
}

interface P1Refused extends PlanUnanswered {
  /** The rows the model answered the action with, as they came; absent when none came. */
  given?: Record<string, unknown>[];
}

interface P1Draft {
  round: number;
  call: P1Call;
  /** Answers of this round. */
  accepted: PlanAnswer[];
  /** Answers refused only for an offer, already without it: used when no better one comes. */
  spares: Spare[];
  /** `cannot` still waiting for its second question. */
  toRecheck: string[];
  rechecks: number;
  unanswered: PlanUnanswered[];
  doubts: PlanDoubt[];
  warnings: PlanWarning[];
}

interface Spare {
  answer: PlanAnswer;
  /** Why the offers left out of it were refused. */
  reason: string;
}

interface FollowUp {
  answerId: string;
  previous: PlanAnswer;
  reply: string;
}

interface Asked {
  /** Every action of the plan, with and without screen. */
  actions: P1Action[];
  /** Asked in this round. */
  ids: string[];
  /** The ones of `ids` that go with the previous answer and the reply. */
  followUps: FollowUp[];
  /** On a revision, the ones of `ids` that go with the previous answer. */
  before: AnsweredBefore[];
}

interface AnsweredBefore {
  answerId: string;
  previous: PlanAnswer;
  /** What `failed` says of it, when the conversation before left it open. */
  open?: string;
}

/**
 * Offers are asked and written on the first round of a plan from scratch only: nothing reads the ones of a
 * later round, and a revision asked for one change. It holds for the call of the round, its corrections and
 * its second questions.
 */
function takesOffers(round: number, input: P1AnswerInput): boolean {
  return round === 1 && !input.revision;
}

export function p1RoundPlanId(round: number): string {
  return round > 1 ? `answer20-${round}` : 'answer20';
}

/** Puts answer20 on the dispatch table. */
export function registerP1AnswerStep(ports: P1AnswerPorts): void {
  P1_STEP_HOOKS.answer20 = {
    beforePromptStep: async (_agent: IAgentMeta, context, parentStep, step, hookSequential, args) => {
      try {
        const round = parseArgs(args || step.prompt);
        const input = await ports.load(round);
        const asked = askedOf(input, round.round);
        let draft: P1Draft;
        if ((step.planning?.planId || '') === p1RoundPlanId(round.round)) {
          draft = startDraft(round.round, asked, input.changed);
          await writeDraft(round.moduleName, draft);
          if (!asked.ids.length) return await finish(ports, context, parentStep, step, hookSequential, round, input, asked, draft);
        } else {
          draft = await readDraft(round, step);
        }
        return [await promptReady(context, parentStep, hookSequential, args || String(step.prompt || ''), input, asked, draft)];
      } catch (error) {
        return [updateStatus(context, parentStep, step, hookSequential, 'failed', errorMessage(error))];
      }
    },
    afterPromptStep: async (_agent: IAgentMeta, context, parentStep, step, hookSequential) => {
      try {
        const round = parseArgs(step.prompt);
        const draft = await readDraft(round, step);
        const input = await ports.load(round);
        const asked = askedOf(input, round.round);
        const { retry, trace } = settleCall(draft, input, asked, step);
        const next = nextCall(draft, retry);
        if (!next) {
          await writeDraft(round.moduleName, draft);
          return await finish(ports, context, parentStep, step, hookSequential, round, input, asked, draft);
        }
        draft.call = next;
        await writeDraft(round.moduleName, draft);
        const parent = mutableParent(context, parentStep);
        return [
          addStep(context, parent, callStep(round, next.planId)),
          updateStatus(context, parent, step, hookSequential, 'completed', `${trace}; next ${next.planId}`),
        ];
      } catch (error) {
        return [updateStatus(context, parentStep, step, hookSequential, 'failed', errorMessage(error))];
      }
    },
  };
}

/**
 * Round one asks everything, unless it is a revision (`askedOfRevision`). Later ones ask what changed, what
 * was replied while open and what has no answer.
 */
function askedOf(input: P1AnswerInput, round: number): Asked {
  const actions = p1Actions(input.sources.files, input.screens);
  if (input.revision) return askedOfRevision(input, input.revision, actions);
  if (round === 1) return { actions, ids: actions.map(action => action.answerId), followUps: [], before: [] };
  const previous = new Map(input.previous.map(answer => [answer.answerId, answer]));
  const changed = new Set(input.changed);
  const replies = new Map(input.replies.map(item => [item.answerId, item.reply]));
  const followUps: FollowUp[] = [];
  const ids: string[] = [];
  for (const { answerId } of actions) {
    const prior = previous.get(answerId);
    const reply = replies.get(answerId);
    if (changed.has(answerId) || !prior) {
      ids.push(answerId);
    } else if (reply !== undefined && isOpen(prior)) {
      ids.push(answerId);
      followUps.push({ answerId, previous: prior, reply });
    }
  }
  return { actions, ids, followUps, before: [] };
}

/**
 * The changed actions and the ones with no answer go as new; the open ones and the ones the change reaches
 * go with the previous answer. The others are not asked.
 */
function askedOfRevision(input: P1AnswerInput, revision: P1Revision, actions: P1Action[]): Asked {
  const previous = new Map(input.previous.map(answer => [answer.answerId, answer]));
  const changed = new Set(input.changed);
  const ids: string[] = [];
  const before: AnsweredBefore[] = [];
  for (const action of actions) {
    const { answerId } = action;
    const prior = previous.get(answerId);
    if (changed.has(answerId) || !prior) {
      ids.push(answerId);
    } else {
      const open = revision.open.get(answerId);
      if (open === undefined && revision.touched(prior, action) === null) continue;
      ids.push(answerId);
      before.push({ answerId, previous: prior, ...(open === undefined ? {} : { open }) });
    }
  }
  return { actions, ids, followUps: [], before };
}

/** A doubt is kept as `cannot`, so it is open too. */
function isOpen(answer: PlanAnswer): boolean {
  return answer.answer === 'cannot' || answer.answer === 'canIf';
}

function startDraft(round: number, asked: Asked, changed: readonly string[]): P1Draft {
  const planId = p1RoundPlanId(round);
  const known = new Set(asked.actions.map(action => action.answerId));
  const warnings = changed
    .filter(id => !known.has(id))
    .map(id => warning('P1_UNKNOWN_CHANGED', id, 'listed as changed and it is not an action of the plan'));
  return {
    round,
    call: { planId, base: planId, ids: asked.ids, recheck: '', attempt: 0, transport: 0, refused: [] },
    accepted: [],
    spares: [],
    toRecheck: [],
    rechecks: 0,
    unanswered: [],
    doubts: [],
    warnings,
  };
}

/**
 * Takes the answer of the current call into the draft; what is refused stays in `draft.call.refused`.
 * `retry` says the call did not come back and is to be made again.
 */
function settleCall(
  draft: P1Draft,
  input: P1AnswerInput,
  asked: Asked,
  step: mls.msg.AIAgentStep,
): { retry: boolean; trace: string } {
  const call = draft.call;
  const raw = step.interaction?.payload?.[0];
  const payload = unwrapP1ArtifactPayload(raw);
  if (!isRecord(payload) || !Array.isArray(payload.answers)) {
    const failure = promptFailure(raw);
    if (call.transport < MAX_TRANSPORT_RETRIES) return { retry: true, trace: `${call.planId} failed: ${failure}` };
    call.refused = call.ids.map(answerId => ({ answerId, cause: 'callFailed', reason: `the call failed: ${failure}` }));
    giveUp(draft);
    return { retry: false, trace: `${call.planId} failed for good: ${failure}` };
  }

  const byId = new Map(asked.actions.map(action => [action.answerId, action]));
  const read = readP1Answers(payload, call.ids.map(id => required(byId, id)), takesOffers(draft.round, input));
  const inCall = new Set(call.ids);
  const inRound = new Set(asked.ids);
  const settled = [
    ...input.previous.filter(answer => !inRound.has(answer.answerId) && byId.has(answer.answerId)),
    ...draft.accepted.filter(answer => !inCall.has(answer.answerId)),
  ];
  const issues = input.check([...settled, ...read.answers]);
  // The reading comes first: an answer it refused never reached the check, which would only call it missing.
  const reasons = new Map(read.refused.map(({ answerId, reason }): [string, string[]] => [answerId, [reason]]));
  const causes = new Map(read.refused.map(({ answerId, cause }) => [answerId, cause]));
  const codes = new Map<string, Set<string>>();
  const offerReasons = new Map(read.badOffers.map(({ answerId, reason }): [string, string[]] => [answerId, [reason]]));
  const unread = new Set(reasons.keys());
  for (const issue of issues) {
    const id = /^answers\[([^\]]+)\]/u.exec(issue.where)?.[1] ?? '';
    if (unread.has(id)) continue;
    if (inCall.has(id)) {
      const own = issue.where === offersWhere(id) ? offerReasons : reasons;
      own.set(id, [...own.get(id) ?? [], `${issue.code}: ${issue.message}`]);
      codes.set(id, (codes.get(id) ?? new Set<string>()).add(issue.code));
    } else if (!draft.unanswered.some(item => item.answerId === id)) addWarning(draft, issue);
  }
  for (const id of read.notAsked) {
    addWarning(draft, warning('P1_NOT_ASKED', id, `answered in ${call.planId} and not asked; ignored`));
  }

  const rows = payload.answers.filter(isRecord);
  call.refused = call.ids.flatMap((answerId): P1Refused[] => {
    const own = [...reasons.get(answerId) ?? [], ...offerReasons.get(answerId) ?? []];
    if (!own.length) return [];
    const given = rows.filter(row => typeof row.answerId === 'string' && row.answerId.trim() === answerId);
    const cause = causes.get(answerId) ?? 'refused';
    const found = codes.get(answerId);
    return [{ answerId, cause, ...(found ? { codes: [...found] } : {}), reason: own.join(' '), ...(given.length ? { given } : {}) }];
  });
  for (const answer of read.answers) {
    const answerId = answer.answerId;
    if (reasons.has(answerId)) continue;
    const offerReason = offerReasons.get(answerId);
    if (!offerReason) {
      accept(draft, answer);
      continue;
    }
    draft.spares = [
      ...draft.spares.filter(spare => spare.answer.answerId !== answerId),
      { answer: withoutBadOffers(input, settled, answer), reason: offerReason.join(' ') },
    ];
  }
  const trace = `${call.planId} read: ${call.ids.length - call.refused.length} of ${call.ids.length} accepted`
    + (read.notAsked.length ? `, not asked: ${read.notAsked.join(', ')}` : '');
  if (call.refused.length && call.attempt >= MAX_REPAIRS) giveUp(draft);
  return { retry: false, trace };
}

/** The answer goes into the round; the one of a second question is only compared with the first. */
function accept(draft: P1Draft, answer: PlanAnswer): void {
  if (draft.call.recheck) {
    compare(draft, answer);
    return;
  }
  draft.accepted.push(answer);
  if (answer.answer === 'cannot') draft.toRecheck.push(answer.answerId);
}

/** The check names the offers of an answer apart from the rest of it. */
function offersWhere(answerId: string): string {
  return `answers[${answerId}].offers`;
}

/** The check does not say which offer is wrong, so each one goes through it alone. */
function withoutBadOffers(input: P1AnswerInput, settled: readonly PlanAnswer[], answer: PlanAnswer): PlanAnswer {
  const { offers = [], ...rest } = answer;
  const good = offers.filter(offer => !input.check([...settled, { ...rest, offers: [offer] } as PlanAnswer])
    .some(issue => issue.where === offersWhere(answer.answerId)));
  return (good.length ? { ...rest, offers: good } : rest) as PlanAnswer;
}

/**
 * The refused actions of the call will not be asked again. One that had an answer wrong only in its
 * offers takes it: an optional field does not take the action down.
 */
function giveUp(draft: P1Draft): void {
  const call = draft.call;
  for (const { given: _given, ...failure } of call.refused) {
    const { answerId, reason } = failure;
    const spare = draft.spares.find(item => item.answer.answerId === answerId);
    if (spare) {
      addWarning(draft, warning('P1_OFFER_DROPPED', answerId, `an offer was left out of the answer: ${spare.reason}`));
      accept(draft, spare.answer);
    } else if (call.recheck) {
      addWarning(draft, warning('P1_RECHECK_FAILED', answerId, `the \`cannot\` was not asked twice: ${reason}`));
    } else {
      draft.unanswered.push(failure);
    }
  }
  call.refused = [];
}

/** Both `cannot`: it stands. Different: a doubt, kept as `cannot` with the two reasons. */
function compare(draft: P1Draft, second: PlanAnswer): void {
  const at = draft.accepted.findIndex(answer => answer.answerId === second.answerId);
  const first = draft.accepted[at];
  if (!first || first.answer !== 'cannot' || second.answer === 'cannot') return;
  draft.doubts.push({ answerId: first.answerId, first, second });
  const reason = second.answer === 'canIf' ? second.condition.text : second.does;
  const whyNot = [first.missing.whyNot, reason].filter(Boolean).join(' / ');
  draft.accepted[at] = { ...first, missing: { ...first.missing, whyNot } };
}

/** The same call again, or a correction of what was refused, or the next second question. */
function nextCall(draft: P1Draft, retry: boolean): P1Call | null {
  const call = draft.call;
  const corrected = (attempt: number): string => attempt ? `${call.base}-repair-${attempt}` : call.base;
  if (retry) {
    const transport = call.transport + 1;
    return { ...call, planId: `${corrected(call.attempt)}-transport-${transport}`, transport };
  }
  if (call.refused.length) {
    const attempt = call.attempt + 1;
    return { ...call, planId: corrected(attempt), ids: call.refused.map(item => item.answerId), attempt, transport: 0 };
  }
  const [recheck, ...rest] = draft.toRecheck;
  if (!recheck) return null;
  draft.toRecheck = rest;
  // A second question is a fresh one: it never takes an answer of the calls before it.
  draft.spares = [];
  draft.rechecks += 1;
  const base = `${p1RoundPlanId(draft.round)}-recheck-${draft.rechecks}`;
  return { planId: base, base, ids: [recheck], recheck, attempt: 0, transport: 0, refused: [] };
}

async function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hookSequential: number,
  args: string,
  input: P1AnswerInput,
  asked: Asked,
  draft: P1Draft,
): Promise<mls.msg.AgentIntentPromptReady> {
  const prompt = await readStepText('prompt');
  const systemPrompt = input.revision ? `${prompt.trimEnd()}\n\n${await readStepText('revise')}` : prompt;
  requireP1SystemPrompt(parentStep.agentName || 'agentPlannerL1', systemPrompt);
  const tool = buildP1AnswersTool(takesOffers(draft.round, input));
  return {
    type: 'prompt_ready',
    args,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt,
    humanPrompt: humanPrompt(input, asked, draft),
    tools: [tool],
    toolChoice: { type: 'function', function: { name: tool.function.name } },
  };
}

/** A text of the step, without the header of the file. */
async function readStepText(shortName: string): Promise<string> {
  const text = await readP1AgentText('steps/answer20', shortName, '.md');
  return text.replace(/^<!-- mls [^>]*-->\s*/u, '');
}

/** The package for the actions of the call, then what this kind of call adds. */
function humanPrompt(input: P1AnswerInput, asked: Asked, draft: P1Draft): string {
  const call = draft.call;
  const byId = new Map(asked.actions.map(action => [action.answerId, action]));
  const offers = takesOffers(draft.round, input);
  const sections = [buildP1Package({ ...input.sources, actions: call.ids.map(id => required(byId, id)), offers })];
  if (call.recheck) {
    const closest = closestText(input, draft.accepted.find(answer => answer.answerId === call.recheck));
    if (closest) sections.push(`## closest\n\n${closest}\n`);
  } else {
    const followUps = asked.followUps.filter(item => call.ids.includes(item.answerId));
    const sent = offers ? followUps : followUps.map(item => ({ ...item, previous: withoutOffers(item.previous) }));
    if (sent.length) sections.push(`## previous\n\n${JSON.stringify(sent, null, 2)}\n`);
    const before = asked.before
      .filter(item => call.ids.includes(item.answerId))
      .map(item => ({ ...item, previous: withoutOffers(item.previous) }));
    if (before.length) sections.push(`## answered before\n\n${JSON.stringify(before, null, 2)}\n`);
  }
  if (input.revision?.items.length) {
    sections.push(`## what changed in the L4\n\n${JSON.stringify(input.revision.items, null, 2)}\n`);
  }
  const refused = offers ? call.refused : call.refused.map(({ given, ...item }) => ({ ...item, given: given?.map(withoutOffers) }));
  if (refused.length) sections.push(`## refused\n\n${refused.map(refusedText).join('\n')}\n`);
  return sections.join('\n');
}

function withoutOffers<T extends object>(answer: T): T {
  const { offers: _offers, ...rest } = answer as T & { offers?: unknown };
  return rest as T;
}

/** The reason, then each answer given to the action, one JSON per line. */
function refusedText({ answerId, reason, given = [] }: P1Refused): string {
  return [`- ${answerId}: ${reason}`, ...given.map(row => `  ${JSON.stringify(row)}`)].join('\n');
}

/**
 * The nearest thing the first `cannot` named, with its whole platform sentence. Only the place goes,
 * never a word of that answer: the second question has to be a fresh one.
 */
function closestText(input: P1AnswerInput, first: PlanAnswer | undefined): string {
  if (first?.answer !== 'cannot') return '';
  const place = (first.missing.nearest.split(/\s/u)[0] ?? '').replace(/[,;:.]+$/u, '');
  const sentence = p1CapabilitySentence(input.sources.files, place);
  if (!sentence && !L4_PLACE.test(place)) return '';
  return `- \`${place}\`${sentence ? `: ${sentence}` : ''}`;
}

/** Ends the round: every answer of the plan goes to the port, then the done anchor. */
async function finish(
  ports: P1AnswerPorts,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  round: PlanStepArgs,
  input: P1AnswerInput,
  asked: Asked,
  draft: P1Draft,
): Promise<mls.msg.AgentIntent[]> {
  const result = roundResult(input, asked, draft);
  const artifactPaths = await ports.deliver(round, result);
  const parent = mutableParent(context, parentStep);
  const trace = `${p1RoundPlanId(round.round)} done: ${result.answered.length} answered, `
    + `${result.unanswered.length} without answer, ${result.doubts.length} in doubt`
    // `pool/` goes away at the end of the conversation: the detail of each failure stays here too.
    + draft.unanswered.map(({ answerId, cause, codes, reason }) =>
      `; ${answerId} (${cause}${codes ? `: ${codes.join(', ')}` : ''}): ${reason}`).join('');
  return [
    addStep(context, parent, {
      type: 'result',
      stepId: 0,
      interaction: null,
      stepTitle: 'Answer done',
      status: 'completed',
      nextSteps: [],
      result: JSON.stringify({ moduleName: round.moduleName, round: round.round, artifactPaths, completedStep: 'answer20' }),
      planning: { planId: `${p1RoundPlanId(round.round)}-done`, dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
    } as mls.msg.AIResultStep),
    updateStatus(context, parent, step, hookSequential, 'completed', trace),
  ];
}

/**
 * Kept answers stay as they are, in place; one whose action left the plan leaves. An action is in `answers`
 * or in `unanswered`, never in both: one that failed when asked as new (changed, or without answer) loses
 * the answer given to the old one, so the next round asks it again. A failed follow-up is the same action:
 * its previous answer stays and only the warning says it failed. On a revision there is no follow-up, so a
 * failed one is unanswered and who closes the plan keeps its operation open; and an answer that came back
 * with the same content stays the previous object, out of `answered`.
 */
function roundResult(input: P1AnswerInput, asked: Asked, draft: P1Draft): P1RoundResult {
  const ids = new Set(asked.actions.map(action => action.answerId));
  const fresh = new Map(draft.accepted.map(answer => [answer.answerId, answer]));
  if (input.revision) {
    for (const prior of input.previous) {
      const next = fresh.get(prior.answerId);
      if (next && sameContent(prior, next)) fresh.delete(prior.answerId);
    }
  }
  const replied = new Set(asked.followUps.map(item => item.answerId));
  const unanswered = draft.unanswered.filter(item => !replied.has(item.answerId));
  const failed = new Set(unanswered.map(item => item.answerId));
  const kept = input.previous.filter(answer => ids.has(answer.answerId) && !failed.has(answer.answerId));
  const had = new Set(kept.map(answer => answer.answerId));
  const answers = [
    ...kept.map(answer => fresh.get(answer.answerId) ?? answer),
    ...asked.actions.flatMap(({ answerId }) => {
      const answer = had.has(answerId) ? undefined : fresh.get(answerId);
      return answer ? [answer] : [];
    }),
  ];
  return {
    round: draft.round,
    answers,
    answered: answers.filter(answer => fresh.has(answer.answerId)).map(answer => answer.answerId),
    removed: input.previous
      .filter(answer => !ids.has(answer.answerId))
      .map(({ answerId }) => ({ id: answerId, why: input.whyRemoved?.(answerId) || ANSWER_GONE })),
    unanswered,
    doubts: draft.doubts,
    warnings: [
      ...draft.warnings,
      ...draft.unanswered.map(({ answerId, reason }) => warning(
        'P1_UNANSWERED',
        answerId,
        replied.has(answerId) ? `${reason} The previous answer stays.` : reason,
      )),
    ],
  };
}

/** Offers apart: they are not part of what the action does. */
function sameContent(a: PlanAnswer, b: PlanAnswer): boolean {
  return canonicalPlanJson(withoutOffers(a)) === canonicalPlanJson(withoutOffers(b));
}

function parseArgs(value: unknown): PlanStepArgs {
  const raw: unknown = JSON.parse(String(value || '{}'));
  const moduleName = isRecord(raw) && typeof raw.moduleName === 'string' ? raw.moduleName.trim() : '';
  const round = isRecord(raw) && typeof raw.round === 'number' && Number.isInteger(raw.round) ? raw.round : 0;
  if (!isRecord(raw) || raw.l4Files !== true || !moduleName || round < 1) {
    throw new Error('answer20 only runs for agentPlannerL4 /l4files: the step needs { moduleName, l4Files: true, round, file }.');
  }
  // Without `candidate`, the canonical root: the one of an earlier task does not receive the draft.
  const candidate = typeof raw.candidate === 'string' ? raw.candidate.trim() : '';
  const refusal = applyP1CandidateRoot(moduleName, candidate);
  if (refusal) throw new Error(refusal);
  const file = typeof raw.file === 'string' ? raw.file : '';
  return { moduleName, l4Files: true, round, ...(file ? { file } : {}), ...(candidate ? { candidate } : {}) };
}

async function writeDraft(moduleName: string, draft: P1Draft): Promise<void> {
  await writeJson(p1DraftFile(moduleName, 'answer20'), draft);
}

async function readDraft(args: PlanStepArgs, step: mls.msg.AIAgentStep): Promise<P1Draft> {
  const draft = await readJson<P1Draft>(p1DraftFile(args.moduleName, 'answer20'));
  const planId = step.planning?.planId || '';
  if (!draft || draft.round !== args.round || draft.call.planId !== planId) {
    throw new Error(`answer20-draft.json of ${args.moduleName} is not the one of ${planId}.`);
  }
  return draft;
}

/** A follow-up call of the same round. It waits for prompt_ready. */
function callStep(args: PlanStepArgs, planId: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: `Answer · ${planId}`,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentPlannerL1',
    prompt: JSON.stringify({ ...args, planId }),
    rags: [],
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

function addStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIPayload,
): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    step,
  };
}

/** The parent while it is open, else the root of the task. */
function mutableParent(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep): mls.msg.AIAgentStep {
  const root = context.task?.iaCompressed?.nextSteps?.[0];
  const find = (steps: mls.msg.AIPayload[]): mls.msg.AIPayload | undefined => {
    for (const step of steps) {
      if (step.stepId === parentStep.stepId) return step;
      const inner = find(step.nextSteps || []);
      if (inner) return inner;
    }
    return undefined;
  };
  const current = root ? find([root]) : undefined;
  if (current?.type === 'agent' && current.status !== 'completed' && current.status !== 'failed') return current;
  return root?.type === 'agent' ? root : parentStep;
}

function addWarning(draft: P1Draft, item: PlanWarning): void {
  const known = draft.warnings.some(row => row.code === item.code && row.where === item.where && row.message === item.message);
  if (!known) draft.warnings.push({ code: item.code, where: item.where, message: item.message });
}

function warning(code: string, answerId: string, message: string): PlanWarning {
  return { code, where: `answers[${answerId}]`, message };
}

function promptFailure(raw: unknown): string {
  if (isRecord(raw) && typeof raw.result === 'string' && raw.result.trim()) return raw.result.trim();
  return 'the model returned no usable answer';
}

function required<T>(map: ReadonlyMap<string, T>, id: string): T {
  const value = map.get(id);
  if (value === undefined) throw new Error(`answer20 has no '${id}' in the plan.`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
