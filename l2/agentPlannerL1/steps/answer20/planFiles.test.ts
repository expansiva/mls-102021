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
import type { PlanAnswer, TobeBackendFile } from '/_102035_/l2/solution/plan/types.js';
import { createAgent } from '/_102021_/l2/agentPlannerL1/agentPlannerL1.js';
import type { P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = 109999;
const MODULE = 'cityLibrary';
const SCHEMA = '2026-09-17-ns5-ontology-v3.1';
const BACKEND_SCHEMA = '2026-12-22-backend-v1';
const FRONTEND_SCHEMA = '2026-12-22-frontend-v1';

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
    journeyId: 'lendBooks', business: { steps: [{ stepId: 'lend', kind: 'act', entity: 'Loan', effect: 'create' }] },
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

function action(actionId: string, kind: 'see' | 'do', act = `${actionId} a loan`) {
  return { actionId, kind, act, actors: [], from: [], steps: [], informs: [], expects: '' };
}

function page(actions: ReturnType<typeof action>[]) {
  return {
    pageId: 'loans', label: 'Loans', description: 'The open loans.', icon: 'book', actors: ['librarian'], shows: [],
    does: actions, contract: `l2/${MODULE}/web/contracts/loans.defs.ts`,
  };
}

function screens(relative: 'frontend.json' | 'tobe_frontend.json', actions: ReturnType<typeof action>[]): void {
  put(relative, {
    schemaVersion: FRONTEND_SCHEMA, moduleName: MODULE, frontend: 'web',
    pages: [{ ...page(actions), ...(relative === 'frontend.json' ? {} : { mark: 'new' }) }], withoutScreen: [],
  });
}

const THREE = [action('lend', 'do'), action('list', 'see'), action('renew', 'do')];

/** An invented module: the L4, the prompt of the step and no plan file yet. */
function installModule(): void {
  files = {};
  written = [];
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

function ready(answerId: string, kind: 'see' | 'do' = 'do'): PlanAnswer {
  return {
    answerId, kind, answer: 'can', basis: ['ontology.Loan'], does: `Ready ${answerId}.`,
    refuses: [], reads: ['Loan'], writes: [],
  };
}

interface Call {
  planId: string;
  human: string;
}

interface Ran {
  calls: Call[];
  done: string;
  statuses: mls.msg.AIStepStatus[];
  traces: string[];
}

/** One step of the L4 planner, run to its done anchor. */
async function runStep(
  asked: { round: number; file?: string; l4Files?: boolean },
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
      ran.calls.push({ planId: step.planning!.planId, human: prompt.humanPrompt ?? '' });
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
const tobeAnswers = (): Map<string, TobeBackendFile['answers'][number]> =>
  new Map(read<TobeBackendFile>('tobe_backend.json').answers.map(item => [item.answerId, item]));
const lastWritten = (): string => written[written.length - 1];
const roundFile = (round: number) => `pool/l1/answer20/round-${round}.json`;

void test('three rounds: the whole plan is marked, only what is open or changed is asked, the round file is last', async () => {
  installModule();
  screens('tobe_frontend.json', THREE);
  // A draft left by an earlier conversation does not enter the first round.
  put('pool/l1/answer20-draft.json', { round: 1, call: { planId: 'answer20-repair-1' }, accepted: [ready(LEND)] });

  const first = await runStep({ round: 1 }, [
    [row(LEND), cannot(LIST), row(RENEW, { answer: 'canIf', condition: { owner: 'screen', text: 'Pick the loan.' } }), ...rows(NO_SCREEN)],
    [cannot(LIST)],
  ]);

  assert.deepEqual(first.calls.map(call => call.planId), ['answer20', 'answer20-recheck-1']);
  assert.deepEqual(asked(first.calls[0]).sort(), [LEND, LIST, RENEW, ...NO_SCREEN].sort());
  assert.match(section(first.calls[0], 'screens'), /"label": "Loans"/);
  assert.match(section(first.calls[0], 'actions'), /"librarian"/);
  assert.equal(first.done, 'answer20-done');
  assert.ok(first.statuses.every(status => status === 'completed'), first.traces.join('\n'));

  const one = read<TobeBackendFile>('tobe_backend.json');
  assert.equal(one.schemaVersion, BACKEND_SCHEMA);
  assert.ok([...one.answers, ...one.tables].every(item => item.mark === 'new'));
  assert.equal(one.answers.length, 8);
  // The role lives in the platform, so it is no table of the module.
  assert.deepEqual(one.tables.map(item => item.mark !== 'remove' && item.entity), ['Book', 'Loan']);
  assert.deepEqual(read<{ answered: string[] }>(roundFile(1)), {
    round: 1, answered: one.answers.map(item => item.answerId), doubts: [], warnings: [],
  });
  assert.equal(lastWritten(), `${MODULE}/${roundFile(1)}`);

  // Round 2: the screen side changed one action and replied to the refused one.
  screens('tobe_frontend.json', [action('lend', 'do'), action('list', 'see'), action('renew', 'do', 'renew the chosen loan')]);
  put('pool/l1/answer20/input-2.json', { round: 2, changed: [RENEW], replies: [{ answerId: LIST, reply: 'REPLYTEXT' }] });

  const second = await runStep({ round: 2, file: 'l1/answer20/input-2.json' }, [[row(LIST), row(RENEW)]]);

  assert.deepEqual(second.calls.map(call => call.planId), ['answer20-2']);
  assert.deepEqual(asked(second.calls[0]), [LIST, RENEW]);
  assert.match(section(second.calls[0], 'previous'), /REPLYTEXT/);
  assert.equal(second.done, 'answer20-2-done');
  const two = read<TobeBackendFile>('tobe_backend.json');
  assert.deepEqual(two.answers.map(item => item.answerId), one.answers.map(item => item.answerId));
  assert.equal(tobeAnswers().get(LIST)!.mark, 'new');
  assert.equal((tobeAnswers().get(LIST) as PlanAnswer).answer, 'can');
  assert.deepEqual(tobeAnswers().get(LEND), one.answers[0]);
  assert.deepEqual(read<{ answered: string[] }>(roundFile(2)).answered, [LIST, RENEW]);
  assert.equal(lastWritten(), `${MODULE}/${roundFile(2)}`);

  // Round 3: nothing changed and nothing is open, so no call; the file of the round is written all the same.
  put('pool/l1/answer20/input-3.json', { round: 3, changed: [], replies: [] });
  const third = await runStep({ round: 3, file: 'l1/answer20/input-3.json' }, []);

  assert.deepEqual(third.calls, []);
  assert.equal(third.done, 'answer20-3-done');
  assert.deepEqual(read(roundFile(3)), { round: 3, answered: [], doubts: [], warnings: [] });
  assert.deepEqual(read<TobeBackendFile>('tobe_backend.json'), two);
  assert.equal(lastWritten(), `${MODULE}/${roundFile(3)}`);
});

function writeReady(): void {
  screens('frontend.json', [action('lend', 'do'), action('list', 'see')]);
  put('backend.json', {
    schemaVersion: BACKEND_SCHEMA, moduleName: MODULE,
    answers: [ready(LEND), ready(LIST, 'see'), ready('web.loans.gone'), ...NO_SCREEN.map(id => ready(id))],
    tables: [{ entity: 'Book' }, { entity: 'Loan' }, { entity: 'Shelf' }],
  });
}

void test('a ready action that fails is not retired; one that left the screens is, with the reason', async () => {
  installModule();
  writeReady();
  // Pending from an earlier conversation: the failed action must not go on as removed.
  put('tobe_backend.json', {
    schemaVersion: BACKEND_SCHEMA, moduleName: MODULE, answers: [{ answerId: LEND, mark: 'remove', why: 'Earlier.' }], tables: [],
  });
  const bad = row(LEND, { basis: ['rules.ghost'] });
  const same = NO_SCREEN.map(id => row(id, { does: `Ready ${id}.` }));

  const ran = await runStep({ round: 1 }, [[bad, row(LIST), ...same], [bad], [bad]]);

  assert.deepEqual(ran.calls.map(call => call.planId), ['answer20', 'answer20-repair-1', 'answer20-repair-2']);
  assert.match(section(ran.calls[1], 'refused'), /L4PLAN_UNKNOWN_BASIS: basis 'rules\.ghost' is not in the L4\. Valid basis/);
  const tobe = read<TobeBackendFile>('tobe_backend.json');
  assert.deepEqual(tobe.answers.map(item => [item.answerId, item.mark]), [[LIST, 'change'], ['web.loans.gone', 'remove']]);
  assert.deepEqual(tobe.answers[1], {
    answerId: 'web.loans.gone', mark: 'remove', why: 'No action of the plan asks for this answer any more.',
  });
  assert.deepEqual(tobe.tables, [{ entity: 'Shelf', mark: 'remove', why: 'The entity is no longer a table of the module database.' }]);
  const round = read<{ answered: string[]; warnings: { code: string; where: string; message: string }[] }>(roundFile(1));
  assert.ok(!round.answered.includes(LEND));
  assert.deepEqual(round.warnings.map(item => [item.code, item.where]), [['P1_UNANSWERED', `answers[${LEND}]`]]);
  assert.match(round.warnings[0].message, /L4PLAN_UNKNOWN_BASIS/);
  assert.equal(lastWritten(), `${MODULE}/${roundFile(1)}`);
});

void test('a call that fails for good still writes the round file and retires nothing that is asked', async () => {
  installModule();
  writeReady();

  const ran = await runStep({ round: 1 }, [{ failure: 'timeout' }, { failure: 'timeout' }]);

  assert.equal(ran.done, 'answer20-done');
  const tobe = read<TobeBackendFile>('tobe_backend.json');
  assert.deepEqual(tobe.answers.map(item => [item.answerId, item.mark]), [['web.loans.gone', 'remove']]);
  const round = read<{ answered: string[]; warnings: { code: string }[] }>(roundFile(1));
  assert.deepEqual(round.answered, []);
  assert.equal(round.warnings.filter(item => item.code === 'P1_UNANSWERED').length, 7);
});

void test('with no ready file and no answer the round still ends, with each action and reason', async () => {
  installModule();
  screens('tobe_frontend.json', [action('lend', 'do')]);

  await runStep({ round: 1 }, [{ failure: 'timeout' }, { failure: 'timeout' }]);

  assert.deepEqual(read<TobeBackendFile>('tobe_backend.json').answers, []);
  const round = read<{ warnings: { where: string }[] }>(roundFile(1));
  assert.deepEqual(round.warnings.map(item => item.where).sort(), [LEND, ...NO_SCREEN].map(id => `answers[${id}]`).sort());
});

void test('the received file is the one read, and it needs changed and replies', async () => {
  installModule();
  screens('tobe_frontend.json', THREE);
  await runStep({ round: 1 }, [rows([LEND, LIST, RENEW, ...NO_SCREEN])]);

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

void test('without l4Files nothing runs, and a module with no screens at all is an error', async () => {
  installModule();
  screens('tobe_frontend.json', THREE);
  const bare = await runStep({ round: 1, l4Files: false }, []);
  assert.deepEqual(bare.statuses, ['failed']);
  assert.match(bare.traces[0], /only runs for agentPlannerL4 \/l4files/);

  installModule();
  writeReady();
  delete files[keyOf(infoOf('frontend.json'))];
  const empty = await runStep({ round: 1 }, []);
  assert.deepEqual(empty.statuses, ['failed']);
  assert.match(empty.traces[0], /no tobe_frontend\.json nor frontend\.json/);
  assert.ok(!has('tobe_backend.json'));
  assert.deepEqual(written, []);
});
