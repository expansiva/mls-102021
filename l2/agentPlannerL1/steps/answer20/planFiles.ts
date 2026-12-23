/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/planFiles.ts" enhancement="_blank"/>

/**
 * The ports of answer20 over the files of `agentPlannerL4 /l4files`: what a round reads and what it writes.
 * Everything it writes is under `pool/`; `round-<n>.json`, with the whole plan, is written last: it says the
 * round is over.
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
import { readPlanScreens } from '/_102035_/l2/solution/plan/files.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import {
  planAnswerId,
  type PlanAnswer,
  type PlanBackendInput,
  type PlanBackendRound,
  type PlanPage,
  type PlanReply,
  type PlanStepArgs,
  type PlanTable,
} from '/_102035_/l2/solution/plan/types.js';
import { loadP1PackageSources, type P1Action } from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';
import type { P1AnswerInput, P1RoundResult } from '/_102021_/l2/agentPlannerL1/steps/answer20/run.js';

interface Screens {
  frontend: string;
  pages: PlanPage[];
}

export async function loadP1AnswerInput(args: PlanStepArgs): Promise<P1AnswerInput> {
  const { moduleName } = args;
  const talk = await readRoundInput(args);
  const [sources, l4, screens, previous] = await Promise.all([
    loadP1PackageSources(moduleName),
    readL4PlanSources(moduleName),
    readPlanScreens(moduleName, args.round),
    readPreviousAnswers(args),
  ]);
  return {
    sources: { ...sources, frontend: JSON.stringify(screens) },
    screens: screenActions(screens, l4.journeys),
    previous,
    changed: talk.changed,
    replies: talk.replies,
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
    warnings: result.warnings,
  };
  return [await writeJson(poolFile(moduleName, `l1/answer20/round-${args.round}.json`), round)];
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

function isReply(value: unknown): value is PlanReply {
  const item = value as Partial<PlanReply> | null;
  return !!item && typeof item.answerId === 'string' && typeof item.reply === 'string';
}

function unreadable(info: Ns5FileInfo, why: string): Error {
  return new Error(`answer20 cannot read ${displayPath(info)}: ${why}.`);
}
