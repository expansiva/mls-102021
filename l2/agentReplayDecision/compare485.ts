/// <mls fileReference="_102021_/l2/agentReplayDecision/compare485.ts" enhancement="_blank"/>

// l1_d1_485 s3: score the four rounds of replay485 against the answer key. Writes nothing and calls nothing.
// R1 and R3 are right when the chosen option is one of `accepted`. R2 and R2b are a partition: a scored need is
// right when its component has exactly the scored needs of its gabarito group. The ficha need is reported and
// left out of the score. An edge to or from the ficha is ignored. `none: alone` and `no other option` do not join.

import { answersOfRaw, type DecisionAnswer } from '/_102021_/l2/agentReplayDecision/compareReplay.js';
import type { Replay485File, Replay485Key, Replay485Round } from '/_102021_/l2/agentReplayDecision/build485.js';

export const FICHA_NEED = 'manutencao_veiculo.getManutencaoVeiculo#fichaManutencaoVeiculo';
const NO_JOIN = new Set(['none: alone', 'no other option']);
export const SEND_NAMES = ['a_r1', 'a_r2', 'a_r2b', 'a_r3', 'b_r1', 'b_r2', 'b_r2b', 'b_r3'] as const;
export type SendName = (typeof SEND_NAMES)[number];

const ROUND_OF_SEND: Record<SendName, { run: 'a' | 'b'; round: Replay485Round }> = {
  a_r1: { run: 'a', round: 'R1' },
  a_r2: { run: 'a', round: 'R2' },
  a_r2b: { run: 'a', round: 'R2b' },
  a_r3: { run: 'a', round: 'R3' },
  b_r1: { run: 'b', round: 'R1' },
  b_r2: { run: 'b', round: 'R2' },
  b_r2b: { run: 'b', round: 'R2b' },
  b_r3: { run: 'b', round: 'R3' },
};

export interface NeedResult {
  id: string;
  needKey: string;
  round: Replay485Round;
  group: string;
  scored: boolean;
  chosen: string | null;
  probability: number | null;
  correct: boolean;
  accepted: string[];
}

export interface RoundResult {
  run: 'a' | 'b';
  round: Replay485Round;
  right: number;
  scored: number;
  needs: NeedResult[];
  /** Scored components of R2 and R2b, each sorted. Empty for R1 and R3. */
  components: string[][];
  /** Scored needs grouped by the chosen use case. Filled for R3. */
  byChoice: Array<{ choice: string; needKeys: string[] }>;
}

export interface Change485 {
  round: Replay485Round;
  id: string;
  needKey: string;
  chosenA: string | null;
  chosenB: string | null;
}

export function isScoredNeed(item: Pick<Replay485Key, 'group' | 'needKey'>): boolean {
  return item.group !== 'ficha' && item.needKey !== FICHA_NEED;
}

function chosenOf(options: readonly string[], answer: DecisionAnswer | undefined): { chosen: string | null; probability: number | null } {
  if (!answer || answer.index === null || !Number.isInteger(answer.index) || answer.index < 0 || answer.index >= options.length) {
    return { chosen: null, probability: null };
  }
  const probability = answer.probabilities?.[answer.index];
  return { chosen: options[answer.index], probability: typeof probability === 'number' ? probability : null };
}

function acceptedTexts(options: readonly string[], indexes: readonly number[]): string[] {
  return indexes.filter(index => index >= 0 && index < options.length).map(index => options[index]);
}

/** Union of scored needs. A choice joins only when it names another scored need. */
export function partitionComponents(needKeys: readonly string[], choiceOf: ReadonlyMap<string, string | null>): string[][] {
  const universe = needKeys.filter(key => key !== FICHA_NEED);
  const scored = new Set(universe);
  const parent = new Map(universe.map(key => [key, key]));
  const find = (key: string): string => {
    const next = parent.get(key)!;
    if (next === key) return key;
    const root = find(next);
    parent.set(key, root);
    return root;
  };
  for (const key of universe) {
    const chosen = choiceOf.get(key);
    if (!chosen || !scored.has(chosen) || chosen === key || NO_JOIN.has(chosen)) continue;
    const left = find(key);
    const right = find(chosen);
    if (left !== right) parent.set(left, right);
  }
  const groups = new Map<string, string[]>();
  for (const key of universe) {
    const root = find(key);
    const list = groups.get(root) ?? [];
    list.push(key);
    groups.set(root, list);
  }
  return [...groups.values()].map(list => list.sort()).sort((left, right) => left[0].localeCompare(right[0]));
}

function scoreRound(replay: Replay485File, round: Replay485Round, run: 'a' | 'b', answers: ReadonlyMap<string, DecisionAnswer>): RoundResult {
  const pack = replay.packs.find(item => item.round === round);
  const questions = new Map((pack?.questions ?? []).map(question => [question.id, question]));
  const items = replay.key.filter(item => item.round === round);
  const picked = new Map<string, { chosen: string | null; probability: number | null; accepted: string[] }>();
  for (const item of items) {
    const question = questions.get(item.id);
    const options = question?.options ?? [];
    const pickedAnswer = chosenOf(options, answers.get(item.id));
    picked.set(item.needKey, { ...pickedAnswer, accepted: acceptedTexts(options, item.accepted) });
  }
  const scoredItems = items.filter(isScoredNeed);
  const scoredKeys = scoredItems.map(item => item.needKey);
  const choiceOf = new Map(scoredKeys.map(key => [key, picked.get(key)?.chosen ?? null]));
  const partition = round === 'R2' || round === 'R2b';
  const components = partition ? partitionComponents(scoredKeys, choiceOf) : [];
  const componentOf = new Map<string, string[]>();
  for (const component of components) for (const key of component) componentOf.set(key, component);
  const goldOf = new Map<string, string[]>();
  for (const item of scoredItems) {
    const list = goldOf.get(item.group) ?? [];
    list.push(item.needKey);
    goldOf.set(item.group, list);
  }
  for (const list of goldOf.values()) list.sort();

  const needs: NeedResult[] = items.map(item => {
    const row = picked.get(item.needKey)!;
    let correct = false;
    if (isScoredNeed(item)) {
      if (partition) {
        const component = componentOf.get(item.needKey) ?? [item.needKey];
        const gold = goldOf.get(item.group) ?? [];
        correct = component.length === gold.length && component.every((key, index) => key === gold[index]);
      } else {
        correct = row.chosen !== null && row.accepted.includes(row.chosen);
      }
    }
    return {
      id: item.id,
      needKey: item.needKey,
      round,
      group: item.group,
      scored: isScoredNeed(item),
      chosen: row.chosen,
      probability: row.probability,
      correct,
      accepted: row.accepted,
    };
  });
  const scoredNeeds = needs.filter(need => need.scored);
  const byChoice = round === 'R3'
    ? [...new Set(scoredNeeds.map(need => need.chosen ?? '(sem escolha)'))].sort().map(choice => ({
      choice,
      needKeys: scoredNeeds.filter(need => (need.chosen ?? '(sem escolha)') === choice).map(need => need.needKey).sort(),
    }))
    : [];
  return {
    run,
    round,
    right: scoredNeeds.filter(need => need.correct).length,
    scored: scoredNeeds.length,
    needs,
    components,
    byChoice,
  };
}

export function score485(replay: Replay485File, raws: Partial<Record<SendName, unknown>>): RoundResult[] {
  return SEND_NAMES.flatMap(name => {
    const raw = raws[name];
    if (raw === undefined) return [];
    const { run, round } = ROUND_OF_SEND[name];
    const answers = new Map(answersOfRaw(raw).map(answer => [answer.id, answer]));
    return [scoreRound(replay, round, run, answers)];
  });
}

export function changesBetweenRuns(rounds: readonly RoundResult[]): Change485[] {
  const out: Change485[] = [];
  for (const round of ['R1', 'R2', 'R2b', 'R3'] as const) {
    const left = rounds.find(item => item.run === 'a' && item.round === round);
    const right = rounds.find(item => item.run === 'b' && item.round === round);
    if (!left || !right) continue;
    const other = new Map(right.needs.map(need => [need.id, need]));
    for (const need of left.needs) {
      const pair = other.get(need.id);
      if (!pair || pair.chosen === need.chosen) continue;
      out.push({ round, id: need.id, needKey: need.needKey, chosenA: need.chosen, chosenB: pair.chosen });
    }
  }
  return out;
}

function expectedText(need: NeedResult): string {
  if (need.round === 'R2' || need.round === 'R2b') return `grupo ${need.group}`;
  return `grupo ${need.group}; aceita ${need.accepted.join(' | ') || '(nenhuma)'}`;
}

function fichaLine(need: NeedResult): string {
  const chosen = need.chosen ?? '(sem escolha)';
  if (need.round === 'R1') return `${need.needKey}: ${chosen === 'create new' ? 'criar novo' : `não criou novo (${chosen})`}`;
  if (need.round === 'R2' || need.round === 'R2b') {
    const alone = need.chosen === null || NO_JOIN.has(need.chosen);
    return `${need.needKey}: ${alone ? 'sozinha' : `com ${need.chosen}`}`;
  }
  return `${need.needKey}: ${chosen}`;
}

/** Markdown of the two runs. `costs` is one number per send name (`a_r1` … `b_r3`). */
export function buildReport485(replay: Replay485File, raws: Partial<Record<SendName, unknown>>, costs: Partial<Record<SendName, number>> = {}): string {
  const rounds = score485(replay, raws);
  const lines: string[] = ['# Ensaio decision 485', '', '## Notas', '', '| rodada | a | b |', '| --- | --- | --- |'];
  for (const round of ['R1', 'R2', 'R2b', 'R3'] as const) {
    const cell = (run: 'a' | 'b'): string => {
      const row = rounds.find(item => item.run === run && item.round === round);
      return row ? `${row.right} de ${row.scored}` : '—';
    };
    lines.push(`| ${round} | ${cell('a')} | ${cell('b')} |`);
  }
  lines.push('', '## Erros', '');
  for (const row of rounds) {
    const wrong = row.needs.filter(need => need.scored && !need.correct);
    lines.push(`### ${row.run} ${row.round}`);
    if (wrong.length === 0) lines.push('Nenhum.');
    for (const need of wrong) {
      const probability = need.probability === null ? 'null' : String(need.probability);
      lines.push(`- ${need.needKey}: escolhida \`${need.chosen ?? '(sem escolha)'}\`, probabilidade ${probability}, certa ${expectedText(need)}`);
    }
    lines.push('');
  }
  lines.push('## Ficha (fora da nota)', '');
  for (const row of rounds) {
    const ficha = row.needs.filter(need => !need.scored);
    if (ficha.length === 0) continue;
    lines.push(`### ${row.run} ${row.round}`);
    for (const need of ficha) lines.push(`- ${fichaLine(need)}`);
    lines.push('');
  }
  if (rounds.some(row => row.round === 'R3')) {
    lines.push('## R3 por caso de uso', '');
    for (const row of rounds.filter(item => item.round === 'R3')) {
      lines.push(`### ${row.run}`);
      for (const group of row.byChoice) lines.push(`- ${group.choice}: ${group.needKeys.join(', ')}`);
      lines.push('');
    }
  }
  if (rounds.some(row => row.components.length > 0)) {
    lines.push('## Componentes R2 e R2b', '');
    for (const row of rounds.filter(item => item.components.length > 0)) {
      lines.push(`### ${row.run} ${row.round}`);
      for (const component of row.components) lines.push(`- ${component.join(', ')}`);
      lines.push('');
    }
  }
  const changes = changesBetweenRuns(rounds);
  lines.push('## Mudanças entre a e b', '');
  for (const round of ['R1', 'R2', 'R2b', 'R3'] as const) {
    const ofRound = changes.filter(change => change.round === round);
    lines.push(`### ${round} (${ofRound.length})`);
    for (const change of ofRound) lines.push(`- ${change.needKey}: \`${change.chosenA ?? '(sem escolha)'}\` → \`${change.chosenB ?? '(sem escolha)'}\``);
    lines.push('');
  }
  lines.push(`Total de mudanças: ${changes.length}.`, '', '## Custo', '');
  for (const name of SEND_NAMES) {
    const cost = costs[name];
    lines.push(`- ${name}: ${cost === undefined ? '—' : cost}`);
  }
  lines.push('', 'v2a reasoning: 7 de 16');
  return lines.join('\n');
}
