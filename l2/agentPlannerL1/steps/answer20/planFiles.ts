/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/planFiles.ts" enhancement="_blank"/>

/**
 * The ports of answer20 over the files of `agentPlannerL4 /l4files`: what a round reads and what it writes.
 * `round-<n>.json` is written last: it says the round is over.
 */

import {
  displayPath,
  moduleFile,
  moduleFolder,
  readSourceText,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { checkBackendPlan, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import {
  readBackendPlan,
  readFrontendPlan,
  readTobeBackendPlan,
  readTobeFrontendPlan,
  tobeBackendPlanFile,
  writeTobeBackendPlan,
} from '/_102035_/l2/solution/plan/files.js';
import { effectiveBackend, effectiveFrontend, markBackend } from '/_102035_/l2/solution/plan/marks.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import {
  planAnswerId,
  type PlanBackendInput,
  type PlanBackendRound,
  type PlanPage,
  type PlanReply,
  type PlanStepArgs,
  type PlanTable,
} from '/_102035_/l2/solution/plan/types.js';
import { loadP1PackageSources, type P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';
import type { P1AnswerInput, P1RoundResult } from '/_102021_/l2/agentPlannerL1/steps/answer20/run.js';

const ANSWER_GONE = 'No action of the plan asks for this answer any more.';
const TABLE_GONE = 'The entity is no longer a table of the module database.';

interface Screens {
  frontend: string;
  /** Ready and pending pages: the whole plan. */
  pages: PlanPage[];
}

export async function loadP1AnswerInput(args: PlanStepArgs): Promise<P1AnswerInput> {
  const { moduleName } = args;
  const talk = await readRoundInput(args);
  const [sources, l4, screens, ready, tobe] = await Promise.all([
    loadP1PackageSources(moduleName),
    readL4PlanSources(moduleName),
    readScreens(moduleName),
    readBackendPlan(moduleName),
    readTobeBackendPlan(moduleName),
  ]);
  return {
    sources: { ...sources, frontend: JSON.stringify(screens) },
    screens: screenActions(screens),
    previous: effectiveBackend(ready, tobe).answers,
    changed: talk.changed,
    replies: talk.replies,
    check: answers => checkBackendPlan({ frontend: screens.frontend, pages: screens.pages, answers }, l4),
  };
}

/** `tobe_backend.json` from the whole plan, then `round-<n>.json`, also when actions were left without answer. */
export async function deliverP1Answers(args: PlanStepArgs, result: P1RoundResult): Promise<string[]> {
  const { moduleName } = args;
  const [l4, ready] = await Promise.all([readL4PlanSources(moduleName), readBackendPlan(moduleName)]);
  const answered = new Set(result.answers.map(answer => answer.answerId));
  const failed = new Set(result.unanswered.map(item => item.answerId));
  // An action that failed is not an action that left: what is ready stays in the plan.
  const stays = (ready?.answers ?? []).filter(answer => failed.has(answer.answerId) && !answered.has(answer.answerId));
  const plan = markBackend(
    moduleName,
    { answers: [...result.answers, ...stays], tables: moduleTables(l4) },
    ready,
    {
      answers: Object.fromEntries((ready?.answers ?? []).map(answer => [answer.answerId, ANSWER_GONE])),
      tables: Object.fromEntries((ready?.tables ?? []).map(table => [table.entity, TABLE_GONE])),
    },
  );
  await writeTobeBackendPlan(plan);
  const round: PlanBackendRound = {
    round: args.round,
    answered: result.answered,
    doubts: result.doubts,
    warnings: result.warnings,
  };
  const roundPath = await writeJson(poolFile(moduleName, `l1/answer20/round-${args.round}.json`), round);
  // A `tobe_` with no item is deleted, so it is not a path of this round.
  const pending = plan.answers.length + plan.tables.length;
  return [...pending ? [displayPath(tobeBackendPlanFile(moduleName))] : [], roundPath];
}

/** What the screen side said, in the file the step received. The first round has none. */
async function readRoundInput(args: PlanStepArgs): Promise<{ changed: string[]; replies: PlanReply[] }> {
  if (args.round === 1) return { changed: [], replies: [] };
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
  return { changed, replies };
}

/** With no plan of screens at all every ready answer would be retired, so it is an error. */
async function readScreens(moduleName: string): Promise<Screens> {
  const [ready, tobe] = await Promise.all([readFrontendPlan(moduleName), readTobeFrontendPlan(moduleName)]);
  const frontend = tobe?.frontend ?? ready?.frontend;
  if (!frontend) {
    throw new Error(`answer20 has no screens to answer: ${moduleName} has no tobe_frontend.json nor frontend.json.`);
  }
  return { frontend, pages: effectiveFrontend(ready, tobe).pages };
}

/** An action that names no actor is done by the ones of its page, as the check of the plan reads it. */
function screenActions({ frontend, pages }: Screens): P1Action[] {
  return pages.flatMap(page => page.does.map(({ actionId, ...action }): P1Action => ({
    ...action,
    actors: action.actors.length ? action.actors : page.actors,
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

function isReply(value: unknown): value is PlanReply {
  const item = value as Partial<PlanReply> | null;
  return !!item && typeof item.answerId === 'string' && typeof item.reply === 'string';
}

function unreadable(info: Ns5FileInfo, why: string): Error {
  return new Error(`answer20 cannot read ${displayPath(info)}: ${why}.`);
}
