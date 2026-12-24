/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/run.test.ts" enhancement="_blank"/>

/** Rounds of answer20 with recorded answers, driven through the dispatch of the agent. No model. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import type { PlanAnswer, PlanReply, PlanWarning } from '/_102035_/l2/solution/plan/types.js';
import { createAgent } from '/_102021_/l2/agentPlannerL1/agentPlannerL1.js';
import { buildP1PlannedSteps, ownerStepId } from '/_102021_/l2/agentPlannerL1/helpers/p1Core.js';
import { P1_STEP_HOOKS, hooksFor } from '/_102021_/l2/agentPlannerL1/helpers/p1Dispatch.js';
import { buildP1AnswersTool } from '/_102021_/l2/agentPlannerL1/steps/answer20/answer.js';
import type { P1Action, P1PackageSources } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';
import {
  p1RoundPlanId,
  registerP1AnswerStep,
  type P1RoundResult,
} from '/_102021_/l2/agentPlannerL1/steps/answer20/run.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = 109999;
const MODULE = 'cityLibrary';
const DRAFT = `${PROJECT}_4_${MODULE}/pool/l1/answer20-draft.json`;

function defs(value: unknown): string {
  return `export const artifact = ${JSON.stringify(value, null, 2)} as const;\n`;
}

const SOURCES: P1PackageSources = {
  project: PROJECT,
  moduleName: MODULE,
  frontend: '',
  siblings: {},
  files: [
    {
      path: 'ontology/Loan.defs.ts',
      text: defs({
        entityId: 'Loan',
        kind: 'entity',
        record: {
          fields: {
            id: { type: 'uuid', required: true, filledBy: 'system' },
            dueDate: { type: 'date', required: true, indexed: true },
          },
        },
        capabilities: { 'create': 'Lends a book.', 'locate.byColumn': 'Lists loans.' },
      }),
    },
    { path: 'integration.defs.ts', text: defs({ outbound: [{ id: 'loanOpened', description: 'Publishes the loan.' }] }) },
  ],
};

function screen(actionId: string, kind: P1Action['kind']): P1Action {
  return {
    answerId: `web.loans.${actionId}`, kind, actors: ['librarian'], act: `${actionId} a loan`,
    from: [], steps: [], informs: [], order: [],
  };
}

const LEND = 'web.loans.lend';
const LIST = 'web.loans.list';
const RENEW = 'web.loans.renew';
const EVENT = 'event.loanOpened';
const gone = { id: 'web.loans.gone', why: 'No action of the plan asks for this answer any more.' };
const NEAREST = 'ontology.Loan.capabilities.locate.byColumn';

function can(answerId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    answerId, answer: 'can', basis: [NEAREST], does: `Does ${answerId}.`,
    refuses: [], reads: ['Loan'], writes: [], notes: [], ...extra,
  };
}

function cannot(answerId: string): Record<string, unknown> {
  return can(answerId, {
    answer: 'cannot',
    does: 'FIRSTDOES',
    missing: { what: 'FIRSTWHAT', where: 'platform', nearest: NEAREST, whyNot: 'FIRSTWHY' },
  });
}

function kept(answerId: string, extra: Partial<PlanAnswer> = {}): PlanAnswer {
  return {
    answerId, kind: 'do', answer: 'can', basis: [], does: `Kept ${answerId}.`,
    refuses: [], reads: [], writes: [], ...extra,
  } as PlanAnswer;
}

/** Stands for the check of mls-102035: every action answered, and a basis it does not know. */
function fakeCheck(expected: readonly string[]): (answers: PlanAnswer[]) => PlanWarning[] {
  return answers => [
    ...expected.filter(id => !answers.some(answer => answer.answerId === id))
      .map(id => ({ code: 'UNANSWERED', where: `answers[${id}]`, message: `'${id}' has no answer.` })),
    ...answers.filter(answer => answer.basis.includes('rules.ghost'))
      .map(answer => ({ code: 'UNKNOWN_BASIS', where: `answers[${answer.answerId}]`, message: `basis 'rules.ghost' is not in the L4.` })),
    // As the real check names them: apart from the rest of the answer.
    ...answers.filter(answer => answer.offers?.some(offer => offer.basis.includes('rules.ghost')))
      .map(answer => ({ code: 'UNKNOWN_BASIS', where: `answers[${answer.answerId}].offers`, message: `basis 'rules.ghost' is not in the L4.` })),
  ];
}

interface Scenario {
  round: number;
  screens?: P1Action[];
  previous?: PlanAnswer[];
  changed?: string[];
  replies?: PlanReply[];
  sources?: P1PackageSources;
  /** One per call: the `answers` rows, or a payload that did not come back. */
  calls: Array<Record<string, unknown>[] | { failure: string }>;
}

interface Call {
  planId: string;
  system: string;
  human: string;
  tool: string;
}

interface Ran {
  calls: Call[];
  results: P1RoundResult[];
  done: string;
  statuses: mls.msg.AIStepStatus[];
  traces: string[];
}

function installHost(): Record<string, { content: string }> {
  type Info = { project: number; level: number; folder: string; shortName: string; extension: string };
  const files: Record<string, Record<string, unknown> & { content: string }> = {};
  const keyOf = (info: Info) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  const seed = (info: Info, content: string) => {
    const file = {
      ...info, status: 'changed', versionRef: '1', content,
      getValueInfo: async () => ({ content: file.content }),
      getContent: async () => file.content,
    };
    files[keyOf(info)] = file;
    return file;
  };
  seed(
    { project: 102021, level: 2, folder: 'agentPlannerL1/steps/answer20', shortName: 'prompt', extension: '.md' },
    readFileSync(path.join(HERE, 'prompt.md'), 'utf8'),
  );
  (globalThis as unknown as Record<string, unknown>).mls = {
    actualProject: PROJECT,
    events: { addEventListener() {}, removeEventListener() {}, dispatch() {}, fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Info & { source?: string }) => seed(info, info.source ?? ''),
      localStor: {
        setContent: async (file: { content: string }, value: { content: string }) => { file.content = value.content; },
      },
    },
  };
  return files;
}

async function runRound(scenario: Scenario): Promise<Ran> {
  installHost();
  const screens = scenario.screens ?? [screen('lend', 'do'), screen('list', 'see')];
  const ran: Ran = { calls: [], results: [], done: '', statuses: [], traces: [] };
  registerP1AnswerStep({
    load: async () => ({
      sources: scenario.sources ?? SOURCES,
      screens,
      previous: scenario.previous ?? [],
      changed: scenario.changed ?? [],
      replies: scenario.replies ?? [],
      check: fakeCheck([...screens.map(item => item.answerId), EVENT]),
    }),
    deliver: async (_args, result) => {
      ran.results.push(result);
      return ['written'];
    },
  });

  const agent = createAgent();
  const meta: IAgentMeta = { agentName: agent.agentName, agentProject: 102021, agentFolder: 'agentPlannerL1' } as IAgentMeta;
  const planId = p1RoundPlanId(scenario.round);
  let step = {
    type: 'agent', stepId: 2, interaction: null, stepTitle: 'Answer', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentPlannerL1', rags: [],
    prompt: JSON.stringify({ moduleName: MODULE, l4Files: true, round: scenario.round }),
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  const root = { ...step, stepId: 1, prompt: '', agentName: 'agentPlannerL4', nextSteps: [step] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
  const queue = [...scenario.calls];
  const note = (intents: mls.msg.AgentIntent[]) => {
    for (const intent of intents) {
      if (intent.type !== 'update-status') continue;
      ran.statuses.push(intent.status);
      ran.traces.push(intent.traceMsg ?? '');
    }
  };

  for (;;) {
    const before = await agent.beforePromptStep!(meta, context, root, step, 1);
    note(before);
    const ready = before.find(intent => intent.type === 'prompt_ready') as mls.msg.AgentIntentPromptReady | undefined;
    let added = before;
    if (ready) {
      assert.equal(ready.tools?.[0].function.name, 'submitP1Answers');
      ran.calls.push({ planId: step.planning!.planId, system: ready.systemPrompt ?? '', human: ready.humanPrompt ?? '', tool: JSON.stringify(ready.tools?.[0]) });
      const next = queue.shift();
      assert.ok(next, `no recorded answer for ${step.planning!.planId}`);
      const payload = Array.isArray(next)
        ? { type: 'flexible', result: { answers: next } }
        : { type: 'result', result: next.failure };
      step.interaction = { payload: [payload] } as unknown as mls.msg.AIAgentStep['interaction'];
      added = await agent.afterPromptStep!(meta, context, root, step, 1);
      note(added);
    }
    const add = added.find(intent => intent.type === 'add-step') as mls.msg.AgentIntentAddStep | undefined;
    if (!add) break;
    const child = add.step as mls.msg.AIAgentStep;
    if (child.type !== 'agent') {
      ran.done = child.planning!.planId;
      break;
    }
    child.stepId = step.stepId + 1;
    root.nextSteps!.push(child);
    step = child;
  }
  assert.equal(queue.length, 0, 'recorded answers left over');
  return ran;
}

function actionsOf(call: Call): string[] {
  const text = call.human.slice(call.human.indexOf('\n## actions\n') + '\n## actions\n'.length);
  const end = text.indexOf('\n## ');
  return (JSON.parse(end < 0 ? text : text.slice(0, end)) as P1Action[]).map(item => item.answerId);
}

function extra(call: Call, name: string): string {
  const at = call.human.indexOf(`\n## ${name}\n`);
  if (at < 0) return '';
  const text = call.human.slice(at + 1);
  const end = text.indexOf('\n## ', 1);
  return end < 0 ? text : text.slice(0, end);
}

function answerOf(result: P1RoundResult, answerId: string): PlanAnswer {
  const found = result.answers.find(answer => answer.answerId === answerId);
  assert.ok(found, `no answer for ${answerId}`);
  return found;
}

void test('a missing answer comes back alone with the reason; a cannot is asked again with no word of the first', async () => {
  const offers = [{ text: 'Filters by due date.', basis: ['ontology.Loan.dueDate'] }];
  const ran = await runRound({
    round: 1,
    calls: [
      [can(LEND, { offers }), cannot(LIST)],
      [can(EVENT)],
      [can(LIST, { does: 'SECONDDOES' })],
    ],
  });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20', 'answer20-repair-1', 'answer20-recheck-1']);
  assert.ok(ran.calls[0].system.startsWith('<!-- modelType: reasoning -->'));
  assert.deepEqual(actionsOf(ran.calls[0]), [LEND, LIST, EVENT]);

  assert.deepEqual(actionsOf(ran.calls[1]), [EVENT]);
  assert.match(extra(ran.calls[1], 'refused'), /- event\.loanOpened: no answer came for this action/);

  assert.deepEqual(actionsOf(ran.calls[2]), [LIST]);
  assert.match(extra(ran.calls[2], 'closest'), /`ontology\.Loan\.capabilities\.locate\.byColumn`: Lists rows filtered by equality/);
  assert.doesNotMatch(ran.calls[2].human, /FIRST/);
  assert.equal(extra(ran.calls[2], 'previous'), '');

  const [result] = ran.results;
  assert.equal(ran.results.length, 1);
  assert.deepEqual(result.answers.map(answer => answer.answerId), [LEND, LIST, EVENT]);
  assert.deepEqual(result.answered, [LEND, LIST, EVENT]);
  assert.deepEqual(answerOf(result, LEND).offers, offers);
  assert.ok(!('offers' in answerOf(result, EVENT)));
  assert.equal(answerOf(result, EVENT).kind, 'do');

  assert.equal(result.doubts.length, 1);
  assert.equal(result.doubts[0].answerId, LIST);
  assert.equal(result.doubts[0].first.answer, 'cannot');
  assert.equal(result.doubts[0].second.does, 'SECONDDOES');
  const list = answerOf(result, LIST);
  assert.ok(list.answer === 'cannot');
  assert.equal(list.missing.whyNot, 'FIRSTWHY / SECONDDOES');
  assert.equal(ran.done, 'answer20-done');
  assert.ok(ran.statuses.every(status => status === 'completed'));
});

void test('two cannot stand; the planIds of a later round stay in the round', async () => {
  const ran = await runRound({ round: 2, changed: [LIST], previous: [kept(LEND), kept(EVENT)], calls: [[cannot(LIST)], [cannot(LIST)]] });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20-2', 'answer20-2-recheck-1']);
  assert.deepEqual(ran.results[0].doubts, []);
  const list = answerOf(ran.results[0], LIST);
  assert.ok(list.answer === 'cannot' && list.missing.whyNot === 'FIRSTWHY');
  assert.equal(ran.done, 'answer20-2-done');
});

void test('after two corrections the action stays without answer and the others are not asked again', async () => {
  const bad = can(LEND, { basis: ['rules.ghost'] });
  const ran = await runRound({ round: 1, calls: [[bad, can(LIST), can(EVENT)], [bad], [bad]] });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20', 'answer20-repair-1', 'answer20-repair-2']);
  assert.deepEqual(actionsOf(ran.calls[2]), [LEND]);
  assert.match(extra(ran.calls[2], 'refused'), /UNKNOWN_BASIS: basis 'rules\.ghost' is not in the L4\./);
  const [result] = ran.results;
  assert.deepEqual(result.unanswered.map(item => item.answerId), [LEND]);
  assert.match(result.unanswered[0].reason, /UNKNOWN_BASIS/);
  assert.deepEqual(result.answered, [LIST, EVENT]);
  assert.deepEqual(result.warnings.map(item => [item.code, item.where]), [['P1_UNANSWERED', `answers[${LEND}]`]]);
});

void test('what is refused goes back with the answer that was given; with no answer, only the reason', async () => {
  const bad = can(LEND, { basis: ['rules.ghost'], reads: ['Loan', 'Reader'] });
  const ran = await runRound({ round: 1, calls: [[bad, can(LIST)], [can(LEND), can(EVENT)]] });

  assert.equal(extra(ran.calls[1], 'refused').trim(), [
    '## refused',
    '',
    `- ${LEND}: UNKNOWN_BASIS: basis 'rules.ghost' is not in the L4.`,
    `  ${JSON.stringify(bad)}`,
    `- ${EVENT}: no answer came for this action`,
  ].join('\n'));
  assert.deepEqual(ran.results[0].answered, [LEND, LIST, EVENT]);
});

const GOOD_OFFER = { text: 'Filters by due date.', basis: ['ontology.Loan.dueDate'] };
const WRONG_OFFER = { text: 'Filters by a ghost.', basis: ['rules.ghost'] };

void test('a wrong offer is sent back; after two corrections only the offer falls and the answer stays', async () => {
  const bad = can(LEND, { offers: [GOOD_OFFER, WRONG_OFFER] });
  const ran = await runRound({ round: 1, calls: [[bad, can(LIST), can(EVENT)], [bad], [bad]] });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20', 'answer20-repair-1', 'answer20-repair-2']);
  assert.deepEqual(actionsOf(ran.calls[1]), [LEND]);
  assert.match(extra(ran.calls[1], 'refused'), /- web\.loans\.lend: UNKNOWN_BASIS: basis 'rules\.ghost' is not in the L4\./);
  const [result] = ran.results;
  assert.deepEqual(answerOf(result, LEND).offers, [GOOD_OFFER]);
  assert.deepEqual(result.answered, [LEND, LIST, EVENT]);
  assert.deepEqual(result.unanswered, []);
  assert.deepEqual(result.warnings.map(item => [item.code, item.where]), [['P1_OFFER_DROPPED', `answers[${LEND}]`]]);
  assert.match(result.warnings[0].message, /rules\.ghost/);
});

void test('a corrected offer is taken, with no warning', async () => {
  const ran = await runRound({
    round: 1,
    calls: [[can(LEND, { offers: [WRONG_OFFER] }), can(LIST), can(EVENT)], [can(LEND, { offers: [GOOD_OFFER] })]],
  });

  assert.deepEqual(answerOf(ran.results[0], LEND).offers, [GOOD_OFFER]);
  assert.deepEqual(ran.results[0].warnings, []);
});

void test('an incomplete offer goes the same way, and a cannot that carried it is still asked twice', async () => {
  const bad = { ...cannot(LIST), offers: [{ text: 'By date.', basis: [] }] };
  const ran = await runRound({ round: 1, calls: [[can(LEND), bad, can(EVENT)], [bad], [bad], [cannot(LIST)]] });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20', 'answer20-repair-1', 'answer20-repair-2', 'answer20-recheck-1']);
  const [result] = ran.results;
  assert.equal(answerOf(result, LIST).answer, 'cannot');
  assert.ok(!('offers' in answerOf(result, LIST)));
  assert.deepEqual(result.unanswered, []);
  assert.deepEqual(result.warnings.map(item => item.code), ['P1_OFFER_DROPPED']);
});

void test('a correction that does not come back leaves the answer with the wrong offer out', async () => {
  const ran = await runRound({
    round: 1,
    calls: [[can(LEND, { offers: [WRONG_OFFER] }), can(LIST), can(EVENT)], { failure: 'timeout' }, { failure: 'timeout' }],
  });

  const [result] = ran.results;
  assert.ok(!('offers' in answerOf(result, LEND)));
  assert.deepEqual(result.unanswered, []);
  assert.deepEqual(result.warnings.map(item => item.code), ['P1_OFFER_DROPPED']);
});

void test('the second question never takes an answer kept from the first calls', async () => {
  const ran = await runRound({
    round: 1,
    calls: [
      [can(LEND), can(LIST, { offers: [WRONG_OFFER] }), can(EVENT)],
      [cannot(LIST)],
      { failure: 'timeout' },
      { failure: 'timeout' },
    ],
  });

  const [result] = ran.results;
  assert.equal(answerOf(result, LIST).answer, 'cannot');
  assert.deepEqual(result.doubts, []);
  assert.deepEqual(result.warnings.map(item => item.code), ['P1_RECHECK_FAILED']);
});

void test('the second round takes only what is open or changed, and keeps the rest as it was', async () => {
  const lend = kept(LEND, { answer: 'can' });
  const event = kept(EVENT);
  const list = kept(LIST, {
    kind: 'see', answer: 'cannot', does: 'OLDLIST',
    missing: { what: 'A filter.', where: 'platform', nearest: 'none', whyNot: 'No.' },
  } as Partial<PlanAnswer>);
  const renew = kept(RENEW, { does: 'OLDRENEW' });
  const previous = [lend, list, event, renew, kept('web.loans.gone')];
  const before = JSON.stringify([lend, event]);

  const ran = await runRound({
    round: 2,
    screens: [screen('lend', 'do'), screen('list', 'see'), screen('renew', 'do')],
    previous,
    changed: [RENEW],
    replies: [{ answerId: LIST, reply: 'REPLYTEXT' }, { answerId: LEND, reply: 'offer not used' }],
    calls: [[can(LIST), can(RENEW)]],
  });

  assert.deepEqual(actionsOf(ran.calls[0]), [LIST, RENEW]);
  const sent = extra(ran.calls[0], 'previous');
  assert.match(sent, /OLDLIST/);
  assert.match(sent, /REPLYTEXT/);
  assert.doesNotMatch(ran.calls[0].human, /OLDRENEW|offer not used|Kept web\.loans\.lend/);

  const [result] = ran.results;
  assert.deepEqual(result.removed, [gone]);
  assert.deepEqual(result.answers.map(answer => answer.answerId), [LEND, LIST, EVENT, RENEW]);
  assert.deepEqual(result.answered, [LIST, RENEW]);
  assert.equal(result.answers[0], lend);
  assert.equal(result.answers[2], event);
  assert.equal(JSON.stringify([result.answers[0], result.answers[2]]), before);
});

void test('a round with nothing to ask delivers without a model call', async () => {
  const ran = await runRound({
    round: 3,
    previous: [kept(LEND), kept(LIST), kept(EVENT), kept('web.loans.gone')],
    calls: [],
  });

  assert.deepEqual(ran.calls, []);
  assert.deepEqual(ran.results[0].removed, [gone]);
  assert.equal(ran.results[0].answers.length, 3);
  assert.equal(ran.done, 'answer20-3-done');
});

void test('a changed action that fails loses its old answer: the call is tried once more', async () => {
  const ran = await runRound({
    round: 2,
    previous: [kept(LEND), kept(LIST, { does: 'OLDLIST' }), kept(EVENT)],
    changed: [LIST],
    calls: [{ failure: 'timeout' }, { failure: 'timeout' }],
  });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20-2', 'answer20-2-transport-1']);
  const [result] = ran.results;
  assert.deepEqual(result.answers.map(item => item.answerId), [LEND, EVENT]);
  assert.deepEqual(result.unanswered.map(item => item.answerId), [LIST]);
  assert.deepEqual(result.answered, []);
  assert.deepEqual(result.removed, []);
  assert.match(result.warnings[0].message, /^the call failed: timeout$/);
});

void test('a second question that never comes back leaves the cannot standing, with a warning', async () => {
  const ran = await runRound({
    round: 1,
    calls: [[can(LEND), cannot(LIST), can(EVENT)], { failure: 'timeout' }, { failure: 'timeout' }],
  });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20', 'answer20-recheck-1', 'answer20-recheck-1-transport-1']);
  const [result] = ran.results;
  assert.equal(answerOf(result, LIST).answer, 'cannot');
  assert.deepEqual(result.unanswered, []);
  assert.deepEqual(result.warnings.map(item => item.code), ['P1_RECHECK_FAILED']);
});

void test('an action without answer says which of the four causes it was', async () => {
  const twice = [can(LEND), can(LEND)];
  const ran = await runRound({
    round: 1,
    calls: [twice, twice, twice],
  });

  assert.deepEqual(
    ran.results[0].unanswered.map(({ answerId, cause, codes }) => [answerId, cause, codes]),
    [[LEND, 'repeated', undefined], [LIST, 'noAnswer', undefined], [EVENT, 'noAnswer', undefined]],
  );

  const bad = can(LEND, { reads: 'Loan' });
  const refused = await runRound({ round: 1, calls: [[bad, can(LIST), can(EVENT)], [bad], [bad]] });
  assert.deepEqual(
    refused.results[0].unanswered,
    [{ answerId: LEND, cause: 'refused', reason: 'reads must be a list of texts' }],
  );

  const failed = await runRound({ round: 1, calls: [{ failure: 'timeout' }, { failure: 'timeout' }] });
  assert.deepEqual(
    failed.results[0].unanswered,
    [LEND, LIST, EVENT].map(answerId => ({ answerId, cause: 'callFailed', reason: 'the call failed: timeout' })),
  );
});

void test('a check that refuses three times gives its codes, each once, and the trace keeps the detail', async () => {
  const bad = can(LEND, { basis: ['rules.ghost'], offers: [{ text: 'By ghost.', basis: ['rules.ghost'] }] });
  const ran = await runRound({ round: 1, calls: [[bad, can(LIST), can(EVENT)], [bad], [bad]] });

  const [item] = ran.results[0].unanswered;
  assert.equal(item.cause, 'refused');
  assert.deepEqual(item.codes, ['UNKNOWN_BASIS']);
  assert.match(item.reason, /UNKNOWN_BASIS.*UNKNOWN_BASIS/u);
  assert.ok(ran.traces.some(trace => trace.includes(`${LEND} (refused: UNKNOWN_BASIS): ${item.reason}`)));
});

void test('a second answer with an empty does leaves only the first reason on the doubt', async () => {
  const ran = await runRound({
    round: 1,
    calls: [[can(LEND), cannot(LIST), can(EVENT)], [can(LIST, { does: '' })]],
  });

  const list = answerOf(ran.results[0], LIST);
  assert.equal(ran.results[0].doubts.length, 1);
  assert.ok(list.answer === 'cannot');
  assert.equal(list.missing.whyNot, 'FIRSTWHY');
});

/** SOURCES with an access that shows the loan, so the list function has something left to offer. */
const OFFERING: P1PackageSources = {
  ...SOURCES,
  files: [...SOURCES.files, {
    path: 'access.defs.ts',
    text: defs({ grants: [{ grantId: 'desk', actorRef: 'librarian', entityRefs: ['Loan'], disclosure: { mode: 'fullRecord' } }] }),
  }],
};
const LISTING: P1Action[] = [screen('lend', 'do'), { ...screen('list', 'see'), from: ['Loan.locate.byColumn'] }];
const OFFER = { text: 'Filters by due date.', basis: ['ontology.Loan.dueDate'] };

void test('the first round sends `unused`, asks offers and keeps them', async () => {
  const ran = await runRound({
    round: 1, sources: OFFERING, screens: LISTING,
    calls: [[can(LEND), can(LIST, { offers: [OFFER] }), can(EVENT)]],
  });

  assert.match(ran.calls[0].human, /"unused": \{/u);
  assert.equal(ran.calls[0].tool, JSON.stringify(buildP1AnswersTool()));
  assert.deepEqual(answerOf(ran.results[0], LIST).offers, [OFFER]);
});

void test('a later round, its correction and its second question have no offers; one that comes is left out', async () => {
  const ran = await runRound({
    round: 2, sources: OFFERING, screens: LISTING,
    previous: [kept(LEND, { offers: [OFFER] }), kept(LIST, { offers: [OFFER] }), kept(EVENT)],
    changed: [LIST, EVENT],
    calls: [
      // The wrong offer neither refuses the answer nor makes a warning.
      [can(LIST, { offers: [{ text: 'By ghost.', basis: ['rules.ghost'] }] }), can(EVENT, { basis: ['rules.ghost'], offers: [OFFER] })],
      [cannot(EVENT)],
      [{ ...cannot(EVENT), offers: 'none' }],
    ],
  });

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20-2', 'answer20-2-repair-1', 'answer20-2-recheck-1']);
  for (const call of ran.calls) {
    assert.equal(call.tool, JSON.stringify(buildP1AnswersTool(false)));
    assert.doesNotMatch(call.tool, /offers/u);
    assert.doesNotMatch(call.human.slice(call.human.indexOf('\n## actions\n')), /"unused"|"offers"/u);
  }
  const [result] = ran.results;
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.unanswered, []);
  assert.ok(!('offers' in answerOf(result, LIST)));
  assert.ok(!('offers' in answerOf(result, EVENT)));
  // Not asked again: it stays as it was.
  assert.deepEqual(answerOf(result, LEND).offers, [OFFER]);
});

void test('a follow-up goes with the previous answer without its offers', async () => {
  const prior = kept(LIST, {
    answer: 'canIf', condition: { owner: 'screen', text: 'OLDCONDITION' }, offers: [OFFER],
  } as Partial<PlanAnswer>);
  const ran = await runRound({
    round: 2, previous: [kept(LEND), prior, kept(EVENT)], replies: [{ answerId: LIST, reply: 'REPLYTEXT' }],
    calls: [[can(LIST)]],
  });

  assert.match(extra(ran.calls[0], 'previous'), /OLDCONDITION/u);
  assert.doesNotMatch(ran.calls[0].human, /"offers"/u);
});

void test('answer20 is dispatched by its round ids, never by its done anchor, and stays out of the flow', () => {
  for (const id of ['answer20', 'answer20-2', 'answer20-3', 'answer20-2-repair-1', 'answer20-2-recheck-3']) {
    assert.equal(ownerStepId(id), 'answer20', id);
    assert.equal(hooksFor(id), P1_STEP_HOOKS.answer20, id);
  }
  for (const id of ['answer20-done', 'answer20-2-done', 'answer20-3-done', 'plan20-done', 'entry10-done']) {
    assert.equal(ownerStepId(id), '', id);
  }
  assert.equal(ownerStepId('plan20-repair-1'), 'plan20');
  assert.equal(ownerStepId('plan20-transport-1'), 'plan20');
  const steps = buildP1PlannedSteps(MODULE, { thread: 't', file: 'f' });
  assert.deepEqual(steps.map(step => step.planning?.planId), ['entry10', 'plan20']);
});

void test('the draft of another round is not taken', async () => {
  const files = installHost();
  assert.equal(files[DRAFT], undefined);
  await runRound({ round: 1, calls: [[can(LEND), can(LIST), can(EVENT)]] });
  const agent = createAgent();
  const step = {
    type: 'agent', stepId: 9, interaction: null, stepTitle: 'Answer', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentPlannerL1', rags: [],
    prompt: JSON.stringify({ moduleName: MODULE, l4Files: true, round: 2 }),
    planning: { planId: 'answer20-2-repair-1', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [step], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;

  const intents = await agent.beforePromptStep!({ agentName: agent.agentName } as IAgentMeta, context, step, step, 1);

  assert.equal(intents.length, 1);
  assert.equal(intents[0].type === 'update-status' && intents[0].status, 'failed');
  assert.match(intents[0].type === 'update-status' ? intents[0].traceMsg ?? '' : '', /answer20-draft\.json of cityLibrary is not the one of/);
});
