/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/planFiles.ts" enhancement="_blank"/>

/**
 * The ports of answer20 over the files of `agentPlannerL4 /l4files`: what a round reads and what it writes.
 * Everything it writes is under `pool/`; `round-<n>.json`, with the whole plan, is written last: it says the
 * round is over.
 * A first round with `file` revises the backend definition of the module (`backend.json`); the L1 marks
 * nothing and writes none of the four plan files.
 */

import {
  displayPath,
  moduleFile,
  moduleFolder,
  readSourceText,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { planActionActors } from '/_102035_/l2/solution/plan/actors.js';
import { checkBackendPlan, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { readBackendPlan, readPlanScreens, readTobeBackendPlan } from '/_102035_/l2/solution/plan/files.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import { planAnswerCites, planTouchedBy, planWhy } from '/_102035_/l2/solution/plan/touched.js';
import {
  planAnswerId,
  planOperationItem,
  type PlanAnswer,
  type PlanBackendInput,
  type PlanBackendRound,
  type PlanPage,
  type PlanRemoved,
  type PlanReply,
  type PlanStepArgs,
  type PlanTable,
  type TobeBackendFile,
} from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import { loadP1PackageSources, type P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';
import type { P1AnswerInput, P1Revision, P1RoundResult } from '/_102021_/l2/agentPlannerL1/steps/answer20/run.js';

/** An action with one of these prefixes has no screen: its `from` is its own line of the L4. */
const NO_SCREEN = /^(event|arrival|process)\./u;

/** What the step received in `file`. */
interface RoundTalk {
  changed: string[];
  replies: PlanReply[];
  removed: PlanRemoved[];
  /** Only on a revision. */
  items?: L4DiffItem[];
}

interface Screens {
  frontend: string;
  pages: PlanPage[];
}

export async function loadP1AnswerInput(args: PlanStepArgs): Promise<P1AnswerInput> {
  const { moduleName } = args;
  const talk = await readRoundInput(args);
  const items = talk?.items;
  const [sources, l4, screens, previous, tobe] = await Promise.all([
    loadP1PackageSources(moduleName),
    readL4PlanSources(moduleName),
    readPlanScreens(moduleName, args.round),
    items ? readDefinitionAnswers(moduleName) : readPreviousAnswers(args),
    talk ? readTobeBackendPlan(moduleName) : null,
  ]);
  return {
    sources: { ...sources, frontend: JSON.stringify(screens) },
    screens: screenActions(screens, l4.journeys),
    previous,
    changed: talk?.changed ?? [],
    replies: talk?.replies ?? [],
    ...(items ? { revision: revisionOf(items, l4, tobe) } : {}),
    ...(talk ? { whyRemoved: removalReasons(talk.removed, tobe) } : {}),
    check: answers => checkBackendPlan({ frontend: screens.frontend, pages: screens.pages, answers }, l4),
  };
}

/** Only `round-<n>.json`, also when actions were left without answer: the L4 is written by who closes the conversation. */
export async function deliverP1Answers(args: PlanStepArgs, result: P1RoundResult): Promise<string[]> {
  const { moduleName } = args;
  const round: PlanBackendRound = {
    round: args.round,
    answers: result.answers,
    tables: moduleTables(await readL4PlanSources(moduleName)),
    answered: result.answered,
    unanswered: result.unanswered,
    doubts: result.doubts,
    removed: result.removed,
    warnings: result.warnings,
  };
  return [await writeJson(poolFile(moduleName, `l1/answer20/round-${args.round}.json`), round)];
}

/**
 * What the screen side said, in the file the step received. A first round without `file` is a plan from
 * scratch and has none; with one it is a revision, which needs `removed` and `items`.
 */
async function readRoundInput(args: PlanStepArgs): Promise<RoundTalk | null> {
  const revision = args.round === 1;
  if (revision && !args.file) return null;
  if (!args.file) throw new Error(`answer20 round ${args.round} of ${args.moduleName} needs 'file'.`);
  const info = poolFile(args.moduleName, args.file);
  let value: Partial<PlanBackendInput> | null;
  try {
    value = JSON.parse(await readSourceText(info)) as Partial<PlanBackendInput> | null;
  } catch (error) {
    throw unreadable(info, error instanceof Error ? error.message : String(error));
  }
  const changed: unknown = value?.changed;
  const replies: unknown = value?.replies;
  if (!Array.isArray(changed) || !changed.every(item => typeof item === 'string')) {
    throw unreadable(info, `'changed' must be a list of answerId`);
  }
  if (!Array.isArray(replies) || !replies.every(isReply)) {
    throw unreadable(info, `'replies' must be a list of { answerId, reply }`);
  }
  const removed: unknown = value?.removed ?? (revision ? undefined : []);
  if (!Array.isArray(removed) || !removed.every(isRemoved)) {
    throw unreadable(info, `'removed' must be a list of { id, why }`);
  }
  if (!revision) return { changed, replies, removed };
  const items: unknown = value?.items;
  if (!Array.isArray(items) || !items.every(isDiffItem)) {
    throw unreadable(info, `'items' must be a list of { changeId, kind, op }`);
  }
  return { changed, replies, removed, items };
}

/** The operations of the backend definition, each one as the `can` that gave it. */
async function readDefinitionAnswers(moduleName: string): Promise<PlanAnswer[]> {
  const plan = await readBackendPlan(moduleName);
  return (plan?.operations ?? []).map(({ operationId, kind, basis, does, refuses, reads, writes }): PlanAnswer =>
    ({ answerId: operationId, answer: 'can', kind, basis, does, refuses, reads, writes }));
}

/**
 * The reach of a change is the rule of `mls-102035`. The `from` of an action with no screen is already a
 * place, so it goes to the places as it is, not through `planAnswerCites`, which reads `from` as a capability.
 */
function revisionOf(items: L4DiffItem[], l4: L4PlanSources, tobe: TobeBackendFile | null): P1Revision {
  const prefix = planOperationItem('');
  return {
    items,
    open: new Map((tobe?.tasks ?? []).flatMap(({ item, failed }): [string, string][] =>
      failed && item.startsWith(prefix) ? [[item.slice(prefix.length), failed]] : [])),
    touched: (answer, action) => {
      const noScreen = NO_SCREEN.test(action.answerId);
      const cites = planAnswerCites(answer, noScreen ? [] : action.from, noScreen || !action.actors.length ? undefined : action.actors);
      const places = noScreen ? [...cites.places, ...action.from] : cites.places;
      return planWhy(planTouchedBy({ ...cites, places }, items, l4)) || null;
    },
  };
}

/**
 * The reason the screen side gave in this round (`<pageId>.<actionId>` for the action, `<pageId>` for all
 * the actions of the page); else the one of the `remove` task still open.
 */
function removalReasons(removed: readonly PlanRemoved[], tobe: TobeBackendFile | null): (answerId: string) => string | undefined {
  const said = new Map(removed.map(item => [item.id, item.why]));
  const open = new Map((tobe?.tasks ?? []).filter(task => task.do === 'remove').map(task => [task.item, task.why]));
  return answerId => {
    const [, pageId = '', ...rest] = answerId.split('.');
    const screen = NO_SCREEN.test(answerId) ? undefined : said.get([pageId, ...rest].join('.')) ?? said.get(pageId);
    return screen || open.get(planOperationItem(answerId));
  };
}

/** The backend answers of the round before, from its own `round-<n>.json`. The first round has none. */
async function readPreviousAnswers({ moduleName, round }: PlanStepArgs): Promise<PlanAnswer[]> {
  if (round === 1) return [];
  const info = poolFile(moduleName, `l1/answer20/round-${round - 1}.json`);
  let value: Partial<PlanBackendRound> | null;
  try {
    value = JSON.parse(await readSourceText(info)) as Partial<PlanBackendRound> | null;
  } catch (error) {
    throw unreadable(info, error instanceof Error ? error.message : String(error));
  }
  if (!Array.isArray(value?.answers)) throw unreadable(info, `'answers' must be a list`);
  return value.answers;
}

/** The actors of a screen action are the ones of the steps it cites. */
function screenActions({ frontend, pages }: Screens, journeys: L4PlanSources['journeys']): P1Action[] {
  return pages.flatMap(page => page.does.map(({ actionId, ...action }): P1Action => ({
    ...action,
    actors: planActionActors(action.steps, journeys),
    act: '',
    answerId: planAnswerId(frontend, page.pageId, actionId),
  })));
}

function moduleTables(l4: L4PlanSources): PlanTable[] {
  return l4.entities
    .filter(entity => (entity as { storage?: { target?: string } }).storage?.target === 'moduleDatabase')
    .map(entity => ({ entity: entity.entityId }));
}

/** `path` is relative to `l4/<module>/pool/`. */
function poolFile(moduleName: string, path: string): Ns5FileInfo {
  const parts = `${moduleFolder(moduleName)}/pool/${path}`.split('/');
  const name = parts.pop() ?? '';
  const dot = name.lastIndexOf('.');
  return {
    project: moduleFile(moduleName).project,
    level: 4,
    folder: parts.join('/'),
    shortName: name.slice(0, dot),
    extension: name.slice(dot),
  };
}

function isRemoved(value: unknown): value is PlanRemoved {
  const item = value as Partial<PlanRemoved> | null;
  return !!item && typeof item.id === 'string' && typeof item.why === 'string';
}

function isDiffItem(value: unknown): value is L4DiffItem {
  const item = value as Partial<L4DiffItem> | null;
  return !!item && typeof item.changeId === 'string' && typeof item.kind === 'string' && typeof item.op === 'string';
}

function isReply(value: unknown): value is PlanReply {
  const item = value as Partial<PlanReply> | null;
  return !!item && typeof item.answerId === 'string' && typeof item.reply === 'string';
}

function unreadable(info: Ns5FileInfo, why: string): Error {
  return new Error(`answer20 cannot read ${displayPath(info)}: ${why}.`);
}
