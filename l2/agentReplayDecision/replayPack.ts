/// <mls fileReference="_102021_/l2/agentReplayDecision/replayPack.ts" enhancement="_blank"/>

// l1_d1_420 s1: the replay of the classification families of resolve25 in the format of the alias `decision`. `replay420.json` holds the questions (one request = one pack:
// `state` and `questions`, as the llm_52 reads them) and, apart from what is sent, the answer key (the choice the reasoning model recorded). Nothing here touches resolve25.

export interface ReplayQuestion { id: string; instructions: string; options: string[] }
export interface ReplayPack { pack: number; modules: string[]; state: { modules: string[] }; questions: ReplayQuestion[] }
export interface ReplayKey { id: string; pack: number; module: string; family: string; route: string; gapPath: string; recorded: string; goldIndex: number }
export interface ReplayFile {
  schemaVersion: string;
  recordedAnswers: Record<string, number>;
  recordedTotal: number;
  notReproducible: number;
  packs: ReplayPack[];
  key: ReplayKey[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parseReplayFile(text: string): ReplayFile {
  const parsed = JSON.parse(text) as unknown;
  if (!isRecord(parsed) || !Array.isArray(parsed.packs) || !Array.isArray(parsed.key)) throw new Error('replay420.json has no packs or key.');
  return parsed as unknown as ReplayFile;
}

/** The pack number of the invocation (`@@agentReplayDecision 3`): the first integer in the text. */
export function parsePackNumber(text: string, packs: number): number {
  const found = /(?:^|\s)(\d+)(?:\s|$)/u.exec(text);
  const pack = found ? Number(found[1]) : 0;
  if (!Number.isInteger(pack) || pack < 1 || pack > packs) throw new Error(`agentReplayDecision needs a pack number from 1 to ${packs} (for example: @@agentReplayDecision 1).`);
  return pack;
}

/** The last user message of a request: exactly `{ state, questions }`, compact, and nothing else (the key is never sent). */
export function packMessage(pack: ReplayPack): string {
  return JSON.stringify({ state: pack.state, questions: pack.questions });
}

/** One line for the summary of the task: how many answers came, and how many are refused, errors or partial. */
export function replaySummary(pack: ReplayPack, answers: Array<Record<string, unknown>> | null, partial: boolean): string {
  if (!answers) return `agentReplayDecision pack ${pack.pack}: the reply carries no answers list.`;
  const refused = answers.filter(item => item.refused === true).length;
  const failed = answers.filter(item => item.index === null || item.index === undefined).length;
  return `agentReplayDecision pack ${pack.pack}: ${answers.length} answers for ${pack.questions.length} questions; ${failed} without an index (${refused} refused); partial=${partial}.`;
}
