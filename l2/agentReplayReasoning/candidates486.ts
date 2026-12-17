/// <mls fileReference="_102021_/l2/agentReplayReasoning/candidates486.ts" enhancement="_blank"/>

// The three most probable names of one decision answer, plus the best name of each touched entity that the three missed.

export interface CandidateNeed { key: string; entity: string }
export interface CandidateCatalogItem { name: string; entity: string }
export interface CandidateQuestion { id: string; options: string[] }
export interface CandidatePack { round: string; state: { needs: CandidateNeed[]; catalog: CandidateCatalogItem[] }; questions: CandidateQuestion[] }
export interface CandidateTouch { needKey: string; touches: string[] }
export interface CandidateReplay { packs: CandidatePack[]; needs: CandidateTouch[] }
export interface CandidateAnswer { id?: string; probabilities?: number[] }
export interface CandidateRaw { answers?: CandidateAnswer[] }

const NONE = 'none';

function ranked(options: readonly string[], probabilities: readonly number[] | undefined): Array<{ name: string; index: number }> {
  return options
    .map((name, index) => ({ name, index, score: probabilities?.[index] ?? 0 }))
    .filter(item => item.name !== NONE)
    .sort((a, b) => b.score - a.score || a.index - b.index);
}

/** Three names, highest probability first (`none` left out; a tie keeps the earlier option), then the best catalog name of each touched entity still missing. */
export function candidatesFromAnswers(replay: CandidateReplay, raw: CandidateRaw, round: string): Record<string, string[]> {
  const pack = replay.packs.find(item => item.round === round);
  if (!pack) throw new Error(`replay has no round ${round}.`);
  const answers = new Map((raw.answers ?? []).map(item => [item.id, item]));
  const out: Record<string, string[]> = {};
  pack.questions.forEach((question, index) => {
    const need = pack.state.needs[index];
    if (!need) throw new Error(`question ${question.id} has no need.`);
    const order = ranked(question.options, answers.get(question.id)?.probabilities);
    const names = order.slice(0, 3).map(item => item.name);
    const touches = replay.needs.find(item => item.needKey === need.key)?.touches ?? [need.entity];
    for (const entity of touches) {
      const ofEntity = new Set(pack.state.catalog.filter(item => item.entity === entity).map(item => item.name));
      if (ofEntity.size === 0) continue;
      const best = order.find(item => ofEntity.has(item.name));
      if (best && !names.includes(best.name)) names.push(best.name);
    }
    out[need.key] = names;
  });
  return out;
}
