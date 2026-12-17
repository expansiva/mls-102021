/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/filter4.ts" enhancement="_blank"/>

import type { BusinessUsecase } from '/_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.js';

/** The question the decision alias answers. `none` is always the last option. */
export const FILTER_INSTRUCTIONS = 'which available use case is closest to this request?';
export const FILTER_NONE = 'none';

/** Options per question, including `none`. The alias allows 20. */
const MAX_OPTIONS = 20;

export interface FilterRequest {
  key: string;
  entity: string;
}

export interface FilterQuestion {
  id: string;
  instructions: string;
  options: string[];
}

export interface FilterPack {
  questions: FilterQuestion[];
  state: { needs: FilterRequest[]; catalog: BusinessUsecase[] };
}

export interface FilterAnswer {
  id?: string;
  index?: number | null;
  probabilities?: number[];
  error?: string;
  refused?: boolean;
}

export interface CandidateResult {
  candidates: Record<string, string[]>;
  notes: string[];
}

/**
 * One question per request. Options are the business catalog, without the case that already
 * serves this request, plus `none`. No business case means no question.
 */
export function filterQuestions(requests: readonly FilterRequest[], catalog: readonly BusinessUsecase[]): FilterPack {
  const state = { needs: requests.map(item => ({ key: item.key, entity: item.entity })), catalog: [...catalog] };
  if (catalog.length === 0) return { questions: [], state };
  const questions = requests.map(request => ({
    id: request.key,
    instructions: FILTER_INSTRUCTIONS,
    options: optionsFor(request, catalog),
  }));
  return { questions, state };
}

/** The three most probable names, `none` left out. A refusal or a null index is an empty list and a note. */
export function candidatesFrom(answers: readonly FilterAnswer[], questions: readonly FilterQuestion[]): CandidateResult {
  const byId = new Map(answers.map(item => [item.id, item]));
  const candidates: Record<string, string[]> = {};
  const notes: string[] = [];
  for (const question of questions) {
    const answer = byId.get(question.id);
    if (!answer || answer.refused === true || answer.index === null || typeof answer.error === 'string') {
      candidates[question.id] = [];
      notes.push(`question ${question.id} was refused`);
      continue;
    }
    const ranked = question.options
      .map((name, index) => ({ name, index, score: answer.probabilities?.[index] ?? 0 }))
      .filter(item => item.name !== FILTER_NONE)
      .sort((a, b) => b.score - a.score || a.index - b.index);
    candidates[question.id] = ranked.slice(0, 3).map(item => item.name);
  }
  return { candidates, notes };
}

function optionsFor(request: FilterRequest, catalog: readonly BusinessUsecase[]): string[] {
  const open = catalog.filter(item => !item.origin.includes(request.key));
  const room = MAX_OPTIONS - 1;
  if (open.length <= room) return [...open.map(item => item.name), FILTER_NONE];
  const same = open.filter(item => item.entity === request.entity);
  const rest = open.filter(item => item.entity !== request.entity);
  return [...[...same, ...rest].slice(0, room).map(item => item.name), FILTER_NONE];
}
