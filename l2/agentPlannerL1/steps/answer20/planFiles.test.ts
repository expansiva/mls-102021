/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/planFiles.test.ts" enhancement="_blank"/>

/**
 * answer20 over the plan files of an invented module, driven through the dispatch of the agent with the
 * arguments `agentPlannerL4 /l4files` passes, the real reading and the real check. No model.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  TOBE_PLAN_SCHEMA_VERSION,
  type PlanAnswer,
  type PlanBackendRound,
  type PlanOperation,
  type PlanTask,
} from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import type { L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { planAnswerCites, planTouchedBy } from '/_102035_/l2/solution/plan/touched.js';
import { createAgent } from '/_102021_/l2/agentPlannerL1/agentPlannerL1.js';
import { buildP1AnswersTool } from '/_102021_/l2/agentPlannerL1/steps/answer20/answer.js';
import type { P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = 109999;
const MODULE = 'cityLibrary';
const SCHEMA = '2026-09-17-ns5-ontology-v3.1';

const LEND = 'web.loans.lend';
const LIST = 'web.loans.list';
const RENEW = 'web.loans.renew';
const EVENT = 'event.loanOpened';
const ARRIVAL = 'arrival.bookBought';
const SERVE = 'arrival.catalog.lookup';
const TASK = 'process.overdue.mark';
const FUNCTION = 'process.overdue.tally';
const NO_SCREEN = [ARRIVAL, EVENT, SERVE, TASK, FUNCTION];

interface StorFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  versionRef: string;
  content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

type Info = Pick<StorFile, 'project' | 'level' | 'folder' | 'shortName' | 'extension'>;

const keyOf = (info: Info): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

let files: Record<string, StorFile> = {};
/** `l4/` paths in the order they were written. */
let written: string[] = [];

function seed(info: Info, content: string): StorFile {
  const file: StorFile = {
    project: info.project, level: info.level, folder: info.folder, shortName: info.shortName, extension: info.extension,
    status: 'changed', versionRef: '1', content,
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  files[keyOf(info)] = file;
  return file;
}

/** `relative` is a path inside `l4/<module>/`. */
function infoOf(relative: string): Info {
  const parts = `${MODULE}/${relative}`.split('/');
  const name = parts.pop()!;
  const dot = name.indexOf('.');
  return { project: PROJECT, level: 4, folder: parts.join('/'), shortName: name.slice(0, dot), extension: name.slice(dot) };
}

function put(relative: string, value: unknown): void {
  const content = relative.endsWith('.defs.ts')
    ? `export const data = ${JSON.stringify(value, null, 2)} as const;\n`
    : JSON.stringify(value);
  seed(infoOf(relative), content);
}

function read<T>(relative: string): T {
  const file = files[keyOf(infoOf(relative))];
  assert.ok(file, `${relative} was not written`);
  return JSON.parse(file.content) as T;
}

const has = (relative: string): boolean => !!files[keyOf(infoOf(relative))];

const field = (type: string, extra: Record<string, unknown> = {}) => ({ type, required: true, description: type, ...extra });

function entity(entityId: string, extra: Record<string, unknown>): Record<string, unknown> {
  return {
    schemaVersion: SCHEMA, moduleName: MODULE, entityId, title: entityId, description: entityId, displayField: 'id',
    record: {
      fields: {
        id: field('uuid', { derived: true }),
        version: field('integer', { derived: true }),
        dueDate: field('date', { indexed: true }),
      },
    },
    relationships: {}, rules: [], ...extra,
  };
}

function writeL4(): void {
  put('access.defs.ts', {
    actors: [{ actorId: 'librarian', kind: 'internal' }],
    grants: [{
      grantId: 'librarianKeeps', actorRef: 'librarian', entityRefs: ['Book', 'Loan', 'Reader'],
      dataScope: { mode: 'organization' }, disclosure: { mode: 'fullRecord' },
    }],
  });
  put('rules.defs.ts', { schemaVersion: '2026-09-16-ns5-rules-v2', rules: { oneLoanPerCopy: 'A copy has one open loan.' } });
  put('workflows.defs.ts', {
    processes: [{
      processId: 'overdue',
      tasks: [{ taskId: 'mark', kind: 'mechanical', description: 'Marks the late loans.' }],
      functions: [{ functionId: 'tally', description: 'Counts the late loans.' }],
    }],
  });
  put('integration.defs.ts', {
    inbound: [{ id: 'bookBought', description: 'A bought book enters the shelves.' }],
    outbound: [{ id: 'loanOpened', description: 'Publishes the loan.' }],
    connections: [{ connectionId: 'catalog', operationId: 'lookup', direction: 'serve', effect: 'read', description: 'Answers about a book.' }],
    plugins: [],
  });
  put('journeys/index.defs.ts', { journeys: [{ journeyId: 'lendBooks' }] });
  put('journeys/lendBooks.defs.ts', {
    journeyId: 'lendBooks', business: { actorRef: 'librarian', steps: [{ stepId: 'lend', kind: 'act', entity: 'Loan', effect: 'create' }] },
  });
  put('ontology/index.defs.ts', {
    schemaVersion: SCHEMA, moduleName: MODULE, entities: [{ entityId: 'Book' }, { entityId: 'Loan' }, { entityId: 'Reader' }],
    relationships: [],
  });
  const table = (name: string) => ({
    kind: 'entity', class: 'core', storage: { target: 'moduleDatabase', table: name },
    capabilities: { 'create': 'Adds one.', 'locate.byColumn': 'Lists.' },
    lifecycleStates: [], transitions: [],
  });
  put('ontology/Book.defs.ts', entity('Book', table('book')));
  put('ontology/Loan.defs.ts', entity('Loan', table('loan')));
  put('ontology/Reader.defs.ts', entity('Reader', {
    kind: 'role', subtype: 'Person', source: '/_102034_/l4/ontology/mdm.defs.ts', capabilities: { 'locate.users': 'Finds people.' },
  }));
}

function action(actionId: string, kind: 'see' | 'do', detail = '') {
  return { actionId, kind, from: [], steps: ['lendBooks.lend'], informs: [], order: [], ...(detail ? { detail } : {}) };
}

/** The plan of the screens one round of the conversation delivered. */
function screens(round: number, actions: ReturnType<typeof action>[]): void {
  put(`pool/l2/frontend20/round-${round}.json`, {
    round,
    plan: {
      frontend: 'web', withoutScreen: [],
      pages: [{
        pageId: 'loans', label: 'Loans', icon: 'book', actors: ['librarian'], shows: [],
        explain: { short: 'The open loans.', more: 'Lend and renew.' }, does: actions,
        contract: `l2/${MODULE}/web/contracts/loans.defs.ts`,
      }],
    },
  });
}

const THREE = [action('lend', 'do'), action('list', 'see'), action('renew', 'do')];

/** An invented module: the L4, the prompt of the step and no plan file yet. */
function installModule(): void {
  files = {};
  written = [];
  for (const shortName of ['prompt', 'revise']) {
    seed(
      { project: 102021, level: 2, folder: 'agentPlannerL1/steps/answer20', shortName, extension: '.md' },
      readFileSync(path.join(HERE, `${shortName}.md`), 'utf8'),
    );
  }
  (globalThis as unknown as Record<string, unknown>).mls = {
    actualProject: PROJECT,
    events: { addEventListener() {}, removeEventListener() {}, dispatch() {}, fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Info & { source?: string }) => {
        written.push(`${info.folder}/${info.shortName}${info.extension}`);
        return seed(info, info.source ?? '');
      },
      localStor: {
        setContent: async (file: StorFile, value: { content: string }) => {
          written.push(`${file.folder}/${file.shortName}${file.extension}`);
          file.content = value.content;
        },
      },
    },
  };
  writeL4();
}

function row(answerId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    answerId, answer: 'can', basis: ['ontology.Loan'], does: `Does ${answerId}.`,
    refuses: [], reads: ['Loan'], writes: [], notes: [], ...extra,
  };
}

function cannot(answerId: string): Record<string, unknown> {
  return row(answerId, {
    answer: 'cannot',
    missing: { what: 'A filter.', where: 'l4', nearest: 'ontology.Loan.capabilities.locate.byColumn', whyNot: 'No.' },
  });
}

const rows = (ids: readonly string[]) => ids.map(id => row(id));

function kept(answerId: string, extra: Record<string, unknown> = {}): PlanAnswer {
  return {
    answerId, kind: 'do', answer: 'can', basis: ['ontology.Loan'], does: `Kept ${answerId}.`,
    refuses: [], reads: ['Loan'], writes: [], ...extra,
  } as PlanAnswer;
}

interface Call {
  planId: string;
  system: string;
  human: string;
  tool: string;
}

interface Ran {
  calls: Call[];
  done: string;
  statuses: mls.msg.AIStepStatus[];
  traces: string[];
}

/** One step of the L4 planner, run to its done anchor. */
async function runStep(
  asked: { round: number; file?: string; l4Files?: boolean; candidate?: string },
  calls: Array<Record<string, unknown>[] | { failure: string }>,
): Promise<Ran> {
  const ran: Ran = { calls: [], done: '', statuses: [], traces: [] };
  const agent = createAgent();
  const meta = { agentName: agent.agentName, agentProject: 102021, agentFolder: 'agentPlannerL1' } as IAgentMeta;
  const planId = asked.round > 1 ? `answer20-${asked.round}` : 'answer20';
  let step = {
    type: 'agent', stepId: 2, interaction: null, stepTitle: 'Answer', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentPlannerL1', rags: [],
    prompt: JSON.stringify({ moduleName: MODULE, l4Files: true, ...asked }),
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  const root = { ...step, stepId: 1, prompt: '', agentName: 'agentPlannerL4', nextSteps: [step] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
  const queue = [...calls];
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
    const prompt = before.find(intent => intent.type === 'prompt_ready') as mls.msg.AgentIntentPromptReady | undefined;
    let added = before;
    if (prompt) {
      ran.calls.push({
        planId: step.planning!.planId, system: prompt.systemPrompt ?? '', human: prompt.humanPrompt ?? '',
        tool: JSON.stringify(prompt.tools?.[0]),
      });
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

function section(call: Call, name: string): string {
  const at = call.human.indexOf(`\n## ${name}\n`);
  if (at < 0) return '';
  const body = call.human.slice(at + `\n## ${name}\n`.length);
  const end = body.indexOf('\n## ');
  return (end < 0 ? body : body.slice(0, end)).trim();
}

const asked = (call: Call): string[] => (JSON.parse(section(call, 'actions')) as P1Action[]).map(item => item.answerId);
const roundFile = (round: number) => `pool/l1/answer20/round-${round}.json`;
const roundOf = (round: number) => read<PlanBackendRound>(roundFile(round));
const answerOf = (round: number, answerId: string) => roundOf(round).answers.find(item => item.answerId === answerId);
const lastWritten = (): string => written[written.length - 1];
/** Nothing outside `pool/` is written, and none of the four plan files appears. */
function onlyPool(): void {
  assert.deepEqual(written.filter(item => !item.startsWith(`${MODULE}/pool/`)), []);
  for (const name of ['frontend', 'tobe_frontend', 'backend', 'tobe_backend']) assert.ok(!has(`${name}.json`), name);
}

void test('three rounds: each file carries the whole plan, the next one starts from it, only the pool is written', async () => {
  installModule();
  screens(1, THREE);
  // A draft left by an earlier conversation does not enter the first round.
  put('pool/l1/answer20-draft.json', { round: 1, call: { planId: 'answer20-repair-1' }, accepted: [kept(LEND)] });

  const first = await runStep({ round: 1 }, [
    [row(LEND), cannot(LIST), row(RENEW, { answer: 'canIf', condition: { owner: 'screen', text: 'Pick the loan.' } }), ...rows(NO_SCREEN)],
    [cannot(LIST)],
  ]);

  assert.deepEqual(first.calls.map(call => call.planId), ['answer20', 'answer20-recheck-1']);
  assert.deepEqual(asked(first.calls[0]).sort(), [LEND, LIST, RENEW, ...NO_SCREEN].sort());
  assert.match(section(first.calls[0], 'screens'), /"label": "Loans"/);
  // The actor comes from the step the action cites.
  const sent = JSON.parse(section(first.calls[0], 'actions')) as P1Action[];
  assert.deepEqual(sent.find(item => item.answerId === LEND)!.actors, ['librarian']);
  assert.ok(!('act' in sent.find(item => item.answerId === LEND)!));
  assert.equal(first.done, 'answer20-done');
  assert.ok(first.statuses.every(status => status === 'completed'), first.traces.join('\n'));

  const one = roundOf(1);
  assert.deepEqual(Object.keys(one), ['round', 'answers', 'tables', 'answered', 'unanswered', 'doubts', 'removed', 'warnings']);
  assert.equal(one.answers.length, 8);
  assert.deepEqual(one.answered, one.answers.map(item => item.answerId));
  assert.deepEqual(one.unanswered, []);
  // The role lives in the platform, so it is no table of the module.
  assert.deepEqual(one.tables, [{ entity: 'Book' }, { entity: 'Loan' }]);
  assert.equal(lastWritten(), `${MODULE}/${roundFile(1)}`);
  onlyPool();

  // Round 2: the screen side changed one action and replied to the refused one.
  screens(2, [action('lend', 'do'), action('list', 'see'), action('renew', 'do', 'Renews the chosen loan.')]);
  put('pool/l1/answer20/input-2.json', { round: 2, changed: [RENEW], replies: [{ answerId: LIST, reply: 'REPLYTEXT' }] });

  const second = await runStep({ round: 2, file: 'l1/answer20/input-2.json' }, [[row(LIST), row(RENEW)]]);

  assert.deepEqual(asked(second.calls[0]), [LIST, RENEW]);
  assert.match(section(second.calls[0], 'previous'), /REPLYTEXT/);
  const two = roundOf(2);
  assert.deepEqual(two.answers.map(item => item.answerId), one.answers.map(item => item.answerId));
  assert.equal(answerOf(2, LIST)!.answer, 'can');
  assert.deepEqual(two.answers[0], one.answers[0]);
  assert.deepEqual(two.answered, [LIST, RENEW]);
  assert.equal(lastWritten(), `${MODULE}/${roundFile(2)}`);

  // Round 3: nothing changed and nothing is open, so no call; the file of the round is written all the same.
  screens(3, THREE);
  put('pool/l1/answer20/input-3.json', { round: 3, changed: [], replies: [] });
  const third = await runStep({ round: 3, file: 'l1/answer20/input-3.json' }, []);

  assert.deepEqual(third.calls, []);
  assert.equal(third.done, 'answer20-3-done');
  assert.deepEqual(roundOf(3), { ...two, round: 3, answered: [], doubts: [], warnings: [] });
  onlyPool();
});

void test('a new answer replaces the whole one with its notes, a failed one goes unless it is a follow-up, an action that left takes its own', async () => {
  installModule();
  const note = { subject: 'loan term', decided: 'Two weeks.' };
  const notes = [note];
  const open = kept(RENEW, {
    answer: 'cannot', notes,
    missing: { what: 'A filter.', where: 'l4', nearest: 'ontology.Loan', whyNot: 'No.' },
  });
  put(roundFile(1), {
    round: 1,
    answers: [
      kept(LEND, { notes }), kept(LIST, { notes }), open, kept('web.loans.gone', { notes }),
      ...NO_SCREEN.map(id => kept(id, { notes })),
    ],
  });
  screens(2, THREE);
  put('pool/l1/answer20/input-2.json', { round: 2, changed: [LEND, LIST], replies: [{ answerId: RENEW, reply: 'Done.' }] });
  const bad = [row(LIST, { basis: ['rules.ghost'] }), row(RENEW, { basis: ['rules.ghost'] })];

  const ran = await runStep({ round: 2, file: 'l1/answer20/input-2.json' }, [[row(LEND), ...bad], bad, bad]);

  assert.match(section(ran.calls[1], 'refused'), /L4PLAN_UNKNOWN_BASIS: basis 'rules\.ghost' is not in the L4\. Valid basis/);
  const two = roundOf(2);
  // LIST changed and failed: its old answer goes. RENEW was only replied to: its answer stays.
  assert.deepEqual(two.answers.map(item => item.answerId).sort(), [LEND, RENEW, ...NO_SCREEN].sort());
  assert.ok(!('notes' in answerOf(2, LEND)!));
  assert.deepEqual(answerOf(2, RENEW), open);
  assert.deepEqual(answerOf(2, EVENT), kept(EVENT, { notes }));
  assert.deepEqual(two.answered, [LEND]);
  assert.deepEqual(two.unanswered.map(item => item.answerId), [LIST]);
  assert.match(two.unanswered[0].reason, /L4PLAN_UNKNOWN_BASIS/);
  const warned = two.warnings.filter(item => item.code === 'P1_UNANSWERED');
  assert.deepEqual(warned.map(item => item.where), [`answers[${LIST}]`, `answers[${RENEW}]`]);
  assert.match(warned[1].message, /The previous answer stays\./);
  onlyPool();
});

void test('a changed action that fails is asked again in the next round, without being in changed', async () => {
  installModule();
  screens(1, THREE);
  await runStep({ round: 1 }, [rows([LEND, LIST, RENEW, ...NO_SCREEN])]);
  screens(2, [action('lend', 'do', 'Lends the chosen copy.'), action('list', 'see'), action('renew', 'do')]);
  put('pool/l1/answer20/input-2.json', { round: 2, changed: [LEND], replies: [] });
  const lost = { failure: 'timeout' };
  await runStep({ round: 2, file: 'l1/answer20/input-2.json' }, [lost, lost]);

  assert.equal(answerOf(2, LEND), undefined);
  assert.deepEqual(roundOf(2).unanswered.map(item => item.answerId), [LEND]);

  screens(3, [action('lend', 'do', 'Lends the chosen copy.'), action('list', 'see'), action('renew', 'do')]);
  put('pool/l1/answer20/input-3.json', { round: 3, changed: [], replies: [] });
  const third = await runStep({ round: 3, file: 'l1/answer20/input-3.json' }, [[row(LEND, { does: 'New.' })]]);

  assert.deepEqual(asked(third.calls[0]), [LEND]);
  assert.equal(answerOf(3, LEND)!.does, 'New.');
  assert.deepEqual(roundOf(3).answered, [LEND]);
  assert.deepEqual(roundOf(3).unanswered, []);
});

void test('a call that fails for good still writes the round file, with each action and reason', async () => {
  installModule();
  screens(1, [action('lend', 'do')]);

  const ran = await runStep({ round: 1 }, [{ failure: 'timeout' }, { failure: 'timeout' }]);

  assert.equal(ran.done, 'answer20-done');
  const one = roundOf(1);
  assert.deepEqual(one.answers, []);
  assert.deepEqual(one.unanswered.map(item => item.answerId).sort(), [LEND, ...NO_SCREEN].sort());
  assert.ok(one.unanswered.every(item => /timeout/.test(item.reason)));
  onlyPool();
});

void test('the received file is the one read, and it needs changed and replies', async () => {
  installModule();
  screens(1, THREE);
  await runStep({ round: 1 }, [rows([LEND, LIST, RENEW, ...NO_SCREEN])]);
  screens(2, THREE);
  screens(3, THREE);

  // Whatever the path says, it is that file, under pool/.
  put('pool/l1/answer20/input-2.json', { round: 2, changed: [LEND], replies: [] });
  put('pool/l1/other/said.json', { round: 2, changed: [RENEW], replies: [] });
  const other = await runStep({ round: 2, file: 'l1/other/said.json' }, [[row(RENEW)]]);
  assert.deepEqual(asked(other.calls[0]), [RENEW]);

  const refused = async (file: string | undefined, content: unknown, expected: RegExp) => {
    if (content !== undefined) put('pool/l1/answer20/input-3.json', content);
    const before = written.length;
    const ran = await runStep({ round: 3, ...(file ? { file } : {}) }, []);
    assert.deepEqual(ran.statuses, ['failed']);
    assert.match(ran.traces[0], expected);
    assert.equal(written.length, before);
    assert.ok(!has(roundFile(3)));
  };
  const file = 'l1/answer20/input-3.json';
  await refused(file, undefined, /l4\/cityLibrary\/pool\/l1\/answer20\/input-3\.json/);
  await refused(file, { round: 3, replies: [] }, /pool\/l1\/answer20\/input-3\.json: 'changed' must be a list/);
  await refused(file, { round: 3, changed: [] }, /pool\/l1\/answer20\/input-3\.json: 'replies' must be a list/);
  await refused(file, { round: 3, changed: [], replies: [{ answerId: LIST }] }, /input-3\.json: 'replies' must be a list/);
  await refused(undefined, undefined, /round 3 of cityLibrary needs 'file'/);
});

void test('a missing plan of screens or round before is an error with its path, and nothing is written', async () => {
  const failed = async (round: number, expected: RegExp) => {
    const before = written.length;
    const ran = await runStep({ round, ...(round > 1 ? { file: `l1/answer20/input-${round}.json` } : {}) }, []);
    assert.deepEqual(ran.statuses, ['failed']);
    assert.match(ran.traces[0], expected);
    assert.equal(written.length, before);
  };

  installModule();
  // The four files are not read in its place.
  put('frontend.json', { frontend: 'web', pages: [] });
  await failed(1, /pool\/l2\/frontend20\/round-1\.json/);

  installModule();
  for (const round of [2, 3]) {
    screens(round, THREE);
    put(`pool/l1/answer20/input-${round}.json`, { round, changed: [], replies: [] });
  }
  await failed(2, /pool\/l1\/answer20\/round-1\.json/);
  await failed(3, /pool\/l1\/answer20\/round-2\.json/);
  put(roundFile(1), { round: 1 });
  await failed(2, /round-1\.json: 'answers' must be a list/);
});

void test('without l4Files nothing runs', async () => {
  installModule();
  screens(1, THREE);
  const bare = await runStep({ round: 1, l4Files: false }, []);
  assert.deepEqual(bare.statuses, ['failed']);
  assert.match(bare.traces[0], /only runs for agentPlannerL4 \/l4files/);
  assert.deepEqual(written, []);
});

/** The `can` of each action as the definition of the backend keeps it. */
function operation(operationId: string, extra: Record<string, unknown> = {}): PlanOperation {
  return {
    operationId, kind: 'do', basis: ['ontology.Book'], does: `Kept ${operationId}.`,
    refuses: [], reads: ['Book'], writes: [], ...extra,
  } as PlanOperation;
}

const ALL = [LEND, LIST, RENEW, ...NO_SCREEN];
const INPUT = 'pool/l1/answer20/input-1.json';
const GONE = 'No action of the plan asks for this answer any more.';
const RULE: L4DiffItem = {
  changeId: 'rule:oneLoanPerCopy', kind: 'rule', op: 'changed', entity: '', source: 'rules',
  before: 'A copy has one loan.', after: 'A copy has one open loan.',
};

/** Only LEND cites the rule; every other operation reads an entity the change is not of. */
const OPERATIONS = ALL.map(id => operation(id, id === LEND ? { basis: ['rules.oneLoanPerCopy'] } : {}));

function definition(operations: readonly PlanOperation[], tasks: PlanTask[] = []): void {
  put('backend.json', { schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations, tables: [] });
  put('tobe_backend.json', { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks, notes: [] });
}

function revision(items: L4DiffItem[], extra: Record<string, unknown> = {}): void {
  put(INPUT, { round: 1, changed: [], replies: [], removed: [], items, ...extra });
}

const REVISE = { round: 1, file: 'l1/answer20/input-1.json' };
const before = (call: Call): { answerId: string }[] => JSON.parse(section(call, 'answered before') || '[]');
/** As `operationOf` of the What writes it. */
const asWritten = (answer: PlanAnswer): string => {
  const { answerId, kind, basis, does, refuses, reads, writes } = answer;
  return JSON.stringify({ operationId: answerId, kind, basis, does, refuses, reads, writes });
};

function revisedModule(items: L4DiffItem[], tasks: PlanTask[] = [], operations = OPERATIONS): void {
  installModule();
  screens(1, THREE);
  definition(operations, tasks);
  revision(items);
}

void test('a revision asks only what the change reaches, with the previous answer and the changes', async () => {
  revisedModule([RULE]);

  const ran = await runStep(REVISE, [[row(LEND, { does: 'New.' })]]);

  assert.deepEqual(asked(ran.calls[0]), [LEND]);
  const { operationId, ...same } = OPERATIONS[0];
  assert.deepEqual(before(ran.calls[0]), [{ answerId: LEND, previous: { answerId: operationId, answer: 'can', ...same } }]);
  assert.deepEqual(JSON.parse(section(ran.calls[0], 'what changed in the L4')), [RULE]);
  assert.match(ran.calls[0].system, /`answered before` has the answer/u);
  assert.doesNotMatch(ran.calls[0].tool, /offers/u);
  const one = roundOf(1);
  assert.deepEqual(one.answered, [LEND]);
  assert.equal(answerOf(1, LEND)!.does, 'New.');
  for (const id of ALL.filter(item => item !== LEND)) {
    assert.equal(asWritten(answerOf(1, id)!), JSON.stringify(OPERATIONS.find(item => item.operationId === id)), id);
  }
  onlyPoolWritten();
});

void test('a change that reaches nothing, with nothing changed: no call, and every answer in round-1.json', async () => {
  revisedModule([{ ...RULE, changeId: 'rule:other' }]);

  const ran = await runStep(REVISE, []);

  assert.deepEqual(ran.calls, []);
  assert.equal(ran.done, 'answer20-done');
  assert.deepEqual(roundOf(1).answers.map(asWritten), OPERATIONS.map(item => JSON.stringify(item)));
  assert.deepEqual(roundOf(1).answered, []);
});

void test('an action taken out is in removed with the reason received', async () => {
  installModule();
  screens(1, [action('lend', 'do'), action('list', 'see')]);
  definition([...OPERATIONS, operation('web.fines.pay'), operation('event.gone'), operation('event.old')], [
    { item: 'operation:event.old', do: 'remove', why: 'Dropped before.' },
  ]);
  revision([], { removed: [{ id: 'loans.renew', why: 'No renewals.' }, { id: 'fines', why: 'No fines.' }] });

  await runStep(REVISE, []);

  assert.deepEqual(roundOf(1).removed, [
    { id: RENEW, why: 'No renewals.' }, { id: 'web.fines.pay', why: 'No fines.' },
    { id: 'event.gone', why: GONE }, { id: 'event.old', why: 'Dropped before.' },
  ]);
  assert.equal(answerOf(1, RENEW), undefined);
});

void test('a failed operation is asked again, with its stored operation or as new without one', async () => {
  const failed = (id: string): PlanTask => ({ item: `operation:${id}`, do: 'change', why: 'x', failed: 'No filter.' });
  revisedModule([RULE], [failed(LIST), failed(RENEW)], OPERATIONS.filter(item => item.operationId !== RENEW));

  const ran = await runStep(REVISE, [[row(LEND), row(LIST), row(RENEW)]]);

  assert.deepEqual(asked(ran.calls[0]), [LEND, LIST, RENEW]);
  // LEND is reached and was not open; RENEW is open with no stored operation, so it goes as new.
  assert.deepEqual(
    (before(ran.calls[0]) as { answerId: string; previous?: object; open?: string }[])
      .map(({ previous, ...item }) => ({ ...item, previous: !!previous })),
    [{ answerId: LEND, previous: true }, { answerId: LIST, open: 'No filter.', previous: true }],
  );
  assert.deepEqual(roundOf(1).answered.sort(), [LEND, LIST, RENEW].sort());
});

void test('a failed operation whose call fails again is unanswered, so who closes the plan keeps it open', async () => {
  revisedModule([], [{ item: `operation:${LIST}`, do: 'change', why: 'x', failed: 'No filter.' }]);
  const lost = { failure: 'timeout' };

  await runStep(REVISE, [lost, lost]);

  assert.equal(answerOf(1, LIST), undefined);
  assert.deepEqual(roundOf(1).unanswered.map(item => item.answerId), [LIST]);
});

void test('a change of title only asks nobody', async () => {
  revisedModule([{
    changeId: 'entity:Book', kind: 'entity', op: 'changed', entity: 'Book', source: 'ontology',
    before: { entityId: 'Book', title: 'Book' }, after: { entityId: 'Book', title: 'Volume' },
  }]);

  const ran = await runStep(REVISE, []);

  assert.deepEqual(ran.calls, []);
});

void test('an event whose line changed is asked, and the other actions with no screen are not', async () => {
  revisedModule([{
    changeId: 'outbound:loanOpened', kind: 'outbound', op: 'changed', entity: '', source: 'integration',
    before: { id: 'loanOpened', description: 'Old.' }, after: { id: 'loanOpened', description: 'Publishes the loan.' },
  }]);

  const ran = await runStep(REVISE, [[row(EVENT)]]);

  assert.deepEqual(asked(ran.calls[0]), [EVENT]);
});

void test('a reached answer that comes back with the same content stays and is not in answered', async () => {
  revisedModule([RULE]);

  await runStep(REVISE, [[row(LEND, { basis: ['rules.oneLoanPerCopy'], does: `Kept ${LEND}.`, reads: ['Book'], offers: [{ text: 'By date.', basis: ['ontology.Loan.dueDate'] }] })]]);

  assert.deepEqual(roundOf(1).answered, []);
  assert.equal(asWritten(answerOf(1, LEND)!), JSON.stringify(OPERATIONS[0]));
  assert.ok(!('offers' in answerOf(1, LEND)!));
});

void test('candidate reads and writes only under the version root, and the next task without it does not keep it', async () => {
  installModule();
  const root = 'tobe/v2';
  const info = (file: StorFile): string => `${file.folder}/${file.shortName}${file.extension}`;
  for (const file of Object.values(files).filter(item => item.level === 4)) {
    seed({ ...file, folder: file.folder.replace(MODULE, `${MODULE}/${root}`) }, file.content);
  }
  screens(1, THREE);
  put(`${root}/pool/l2/frontend20/round-1.json`, JSON.parse(files[keyOf(infoOf('pool/l2/frontend20/round-1.json'))].content));
  put(`${root}/backend.json`, { schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations: OPERATIONS, tables: [] });
  put(`${root}/${INPUT}`, { round: 1, changed: [LEND], replies: [], removed: [], items: [] });
  // An event only the version has: it shows the L4 is read there.
  put(`${root}/integration.defs.ts`, {
    inbound: [{ id: 'bookBought', description: 'A bought book enters the shelves.' }],
    outbound: [{ id: 'loanOpened', description: 'Publishes the loan.' }, { id: 'versionOnly', description: 'New.' }],
    connections: [{ connectionId: 'catalog', operationId: 'lookup', direction: 'serve', effect: 'read', description: 'Answers about a book.' }],
    plugins: [],
  });
  const canonical = (): string => Object.values(files)
    .filter(file => file.level === 4 && !info(file).startsWith(`${MODULE}/${root}/`))
    .map(file => `${info(file)}\n${file.content}`).sort().join('\n');
  const untouched = canonical();

  const ran = await runStep({ ...REVISE, candidate: `${MODULE}/${root}` }, [
    [row(LEND, { reads: 'Loan' }), row('event.versionOnly')], [row(LEND)],
  ]);
  assert.deepEqual(asked(ran.calls[0]), [LEND, 'event.versionOnly']);

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20', 'answer20-repair-1']);
  assert.ok(ran.statuses.every(status => status === 'completed'), ran.traces.join('\n'));
  assert.ok(has(`${root}/${roundFile(1)}`));
  assert.equal(canonical(), untouched);
  assert.ok(written.every(item => item.startsWith(`${MODULE}/${root}/pool/`)), written.join(', '));

  await runStep({ round: 1 }, [rows(ALL)]);
  assert.ok(has(roundFile(1)));
});

/** A grant of `actorRef` over the books changed: the entity every operation of the definition reads. */
function grantOf(actorRef: string): L4DiffItem {
  const grant = { grantId: `${actorRef}Reads`, actorRef, entityRefs: ['Book'] };
  return {
    changeId: `grant:${grant.grantId}`, kind: 'grant', op: 'changed', entity: '', source: 'access',
    before: { ...grant, dataScope: { mode: 'own' } }, after: { ...grant, dataScope: { mode: 'organization' } },
  };
}

/** `lend` is of the librarian, `renew` of the member, and `list` cites no step: nobody is known to do it. */
function moduleOfTwoActors(changed: L4DiffItem): void {
  installModule();
  put('journeys/index.defs.ts', { journeys: [{ journeyId: 'lendBooks' }, { journeyId: 'renewBooks' }] });
  put('journeys/renewBooks.defs.ts', {
    journeyId: 'renewBooks', business: { actorRef: 'member', steps: [{ stepId: 'renew', kind: 'act', entity: 'Loan', effect: 'update' }] },
  });
  screens(1, [
    action('lend', 'do'), { ...action('list', 'see'), steps: [] }, { ...action('renew', 'do'), steps: ['renewBooks.renew'] },
  ]);
  definition(OPERATIONS);
  revision([changed]);
}

void test('a changed access of one actor asks only the actions of that actor', async () => {
  moduleOfTwoActors(grantOf('member'));

  const ran = await runStep(REVISE, [rows([LIST, RENEW, ...NO_SCREEN])]);

  assert.deepEqual(asked(ran.calls[0]), [LIST, RENEW, ...NO_SCREEN]);
  assert.equal(asWritten(answerOf(1, LEND)!), JSON.stringify(OPERATIONS[0]));
});

void test('a changed access does not leave out an action nobody is known to do', async () => {
  moduleOfTwoActors(grantOf('visitor'));

  const ran = await runStep(REVISE, [rows([LIST, ...NO_SCREEN])]);

  assert.deepEqual(asked(ran.calls[0]), [LIST, ...NO_SCREEN]);
});

void test('without the actors, the reach of an answer is the wide one: every access of what it reads', () => {
  const sources = { entities: [] } as unknown as L4PlanSources;
  const reached = (actors?: string[]) => planTouchedBy(planAnswerCites(kept(LEND, { reads: ['Book'] }), [], actors), [grantOf('visitor')], sources);

  assert.deepEqual(reached(), ['changed grant:visitorReads']);
  assert.deepEqual(reached(['librarian']), []);
});

void test('a revision file that cannot be read, or has no items or no removed, is refused with its name', async () => {
  const refused = async (content: unknown, expected: RegExp) => {
    installModule();
    screens(1, THREE);
    if (content !== undefined) put(INPUT, content);
    const ran = await runStep(REVISE, []);
    assert.deepEqual(ran.statuses, ['failed']);
    assert.match(ran.traces[0], expected);
    assert.ok(!has(roundFile(1)));
  };
  await refused(undefined, /l4\/cityLibrary\/pool\/l1\/answer20\/input-1\.json/u);
  await refused({ round: 1, changed: [], replies: [], removed: [] }, /input-1\.json: 'items' must be a list/u);
  await refused({ round: 1, changed: [], replies: [], items: [] }, /input-1\.json: 'removed' must be a list/u);
});

void test('a plan from scratch sends the prompt alone and the tool with offers; rounds 2 and 3 send no revision', async () => {
  installModule();
  screens(1, THREE);
  definition(OPERATIONS, [{ item: `operation:${LIST}`, do: 'change', why: 'x', failed: 'y' }]);
  const first = await runStep({ round: 1 }, [rows(ALL)]);

  assert.deepEqual(asked(first.calls[0]).sort(), [...ALL].sort());
  assert.equal(first.calls[0].system, readFileSync(path.join(HERE, 'prompt.md'), 'utf8').replace(/^<!-- mls [^>]*-->\s*/u, ''));
  assert.equal(first.calls[0].tool, JSON.stringify(buildP1AnswersTool()));
  assert.doesNotMatch(first.calls[0].human, /## (answered before|what changed in the L4)/u);
  assert.deepEqual(roundOf(1).removed, []);

  screens(2, THREE);
  put('pool/l1/answer20/input-2.json', { round: 2, changed: [LEND], replies: [] });
  const second = await runStep({ round: 2, file: 'l1/answer20/input-2.json' }, [[row(LEND)]]);
  assert.equal(second.calls[0].system, first.calls[0].system);
  assert.doesNotMatch(second.calls[0].human, /## (answered before|what changed in the L4)/u);
});

/** Nothing outside `pool/` was written by the step. */
function onlyPoolWritten(): void {
  assert.deepEqual(written.filter(item => !item.startsWith(`${MODULE}/pool/`)), []);
}
