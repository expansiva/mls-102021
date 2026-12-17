/// <mls fileReference="_102021_/l2/agentReplayReasoning/candidates488.ts" enhancement="_blank"/>

// The own case, then the three most probable names on that question's own options. `none` stays out.

const NONE = 'none';

export interface Candidate488Question { id: string; options: string[] }
export interface Candidate488Case { key: string; ownCase: string }
export interface Candidate488Replay {
  packs: Array<{ questions: Candidate488Question[] }>;
  cases: Candidate488Case[];
}
export interface Candidate488Answer { id?: string; probabilities?: number[] }
export interface Candidate488Raw { answers?: Candidate488Answer[] }

function ranked(options: readonly string[], probabilities: readonly number[] | undefined, skip: ReadonlySet<string>): string[] {
  return options
    .map((name, index) => ({ name, index, score: probabilities?.[index] ?? 0 }))
    .filter(item => !skip.has(item.name))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(item => item.name);
}

/** Own case first, then up to three names by the probability at the same index in that question (a tie keeps the earlier option). */
export function candidatesFromAnswers488(replay: Candidate488Replay, raw: Candidate488Raw): Record<string, string[]> {
  const pack = replay.packs[0];
  if (!pack) throw new Error('replay has no pack.');
  const own = new Map(replay.cases.map(item => [item.key, item.ownCase]));
  const answers = new Map((raw.answers ?? []).map(item => [item.id, item]));
  const out: Record<string, string[]> = {};
  pack.questions.forEach((question, index) => {
    const row = replay.cases[index];
    if (!row || own.get(row.key) !== row.ownCase) throw new Error(`question ${question.id} has no own case.`);
    const three = ranked(question.options, answers.get(question.id)?.probabilities, new Set([NONE])).slice(0, 3);
    out[row.key] = [row.ownCase, ...three];
  });
  return out;
}
