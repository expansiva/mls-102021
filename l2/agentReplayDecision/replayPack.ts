/// <mls fileReference="_102021_/l2/agentReplayDecision/replayPack.ts" enhancement="_blank"/>

// l1_d1_420 s1: the replay of the classification families of resolve25 in the format of the alias `decision`. `replay420.json` holds the questions (one request = one pack:
// `state` and `questions`, as the llm_52 reads them) and, apart from what is sent, the answer key (the choice the reasoning model recorded). Nothing here touches resolve25.

export interface ReplayQuestion { id: string; instructions: string; options: string[] }
/** Common pack of `replay420.json` (modules + state.modules) and `replay485.json` (no modules; state is `{ needs, catalog }`). */
export interface ReplayPack { pack: number; modules?: string[]; state: Record<string, unknown>; questions: ReplayQuestion[] }
export interface ReplayKey { id: string; pack: number; module: string; family: string; route: string; gapPath: string; recorded: string; goldIndex: number }
export interface ReplayFile {
  schemaVersion: string;
  recordedAnswers: Record<string, number>;
  recordedTotal: number;
  notReproducible: number;
  packs: ReplayPack[];
  key: ReplayKey[];
}

export type ReplaySource = 'replay420' | 'replay485';
export interface ReplayCounts { replay420: number; replay485: number }
export interface ReplayRequest { file: ReplaySource; pack: number }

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

function requestBody(text: string): string {
  return text.trim().replace(/^@@agentReplayDecision\b/u, '').trim();
}

function usage(counts: ReplayCounts): string {
  return `agentReplayDecision needs a pack number: @@agentReplayDecision <pack> (replay420, 1 to ${counts.replay420}) or @@agentReplayDecision 485 <pack> (replay485, 1 to ${counts.replay485}).`;
}

/** `485 <n>` (after the agent name) is pack n of `replay485.json`. Any other pack number stays on `replay420.json`. `485` alone, or a pack outside 1..N of that file, throws the usage line. */
export function parseReplayRequest(text: string, counts: ReplayCounts): ReplayRequest {
  const body = requestBody(text);
  if (/^485(?:\s|$)/u.test(body)) {
    const match = /^485\s+(\d+)$/u.exec(body);
    const pack = match ? Number(match[1]) : 0;
    if (!match || !Number.isInteger(pack) || pack < 1 || pack > counts.replay485) throw new Error(usage(counts));
    return { file: 'replay485', pack };
  }
  const found = /(?:^|\s)(\d+)(?:\s|$)/u.exec(body);
  const pack = found ? Number(found[1]) : 0;
  if (!Number.isInteger(pack) || pack < 1 || pack > counts.replay420) throw new Error(usage(counts));
  return { file: 'replay420', pack };
}

/** Which file the text names, before the range check. `485` with or without a pack number is `replay485`. */
export function replayFileIn(text: string): ReplaySource {
  return /^485(?:\s|$)/u.test(requestBody(text)) ? 'replay485' : 'replay420';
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
