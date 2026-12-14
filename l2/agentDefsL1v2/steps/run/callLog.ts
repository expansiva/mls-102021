/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/run/callLog.ts" enhancement="_blank"/>

/**
 * One line per model call of a run, taken from `step.interaction.trace`.
 * A new `/run` clears the file. `/publish` reads it and does not clear it.
 */

const CALL_LINE = /provider:\s*(\S+)\s+model:\s*(\S+)\s+alias:\s*(\S+)[\s\S]*?cost:\$(\d+(?:\.\d+)?)\s+llmTime:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/u;

export interface ModelCall {
  step: number;
  plan: string;
  route?: string;
  page?: string;
  model: string;
  provider: string;
  alias: string;
  fallback: boolean;
  cost: number;
  seconds: number;
}

interface ReadableFile {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

interface AnsweredCall {
  model: string;
  provider: string;
  alias: string;
  fallback: boolean;
  cost: number;
  seconds: number;
}

/** The call that answered. A `stage:primary` line with `ERROR(...)` marks the answer as a fallback. */
export function answeredCall(trace: readonly string[]): AnsweredCall | null {
  let answer: AnsweredCall | null = null;
  let fallback = false;
  for (const line of trace) {
    if (/stage:\s*primary/u.test(line) && /ERROR\(/u.test(line)) fallback = true;
    if (/ERROR\(/u.test(line)) continue;
    const match = CALL_LINE.exec(line);
    if (!match) continue;
    const hours = Number(match[5]);
    const minutes = Number(match[6]);
    const seconds = Number(match[7]);
    answer = {
      provider: match[1] ?? '',
      model: match[2] ?? '',
      alias: match[3] ?? '',
      cost: Number(match[4]),
      seconds: hours * 3600 + minutes * 60 + seconds,
      fallback,
    };
  }
  return answer;
}

export function publishedMessage(moduleName: string, fallbacks: number): string {
  const base = `Published ${moduleName}.`;
  return fallbacks > 0 ? `${base} Fallbacks: ${fallbacks}.` : base;
}

export async function resetCallLog(project: number, moduleName: string): Promise<void> {
  await writeCalls(project, moduleName, []);
}

export async function readCallLog(project: number, moduleName: string): Promise<ModelCall[]> {
  const file = mls.stor.files[mls.stor.getKeyToFile(fileInfo(project, moduleName))] as ReadableFile | undefined;
  if (!file || file.status === 'deleted') return [];
  const text = await readText(file);
  if (!text) return [];
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('agentDefsL1v2 calls.json is not an object');
  const calls = (parsed as { calls?: unknown }).calls;
  if (!Array.isArray(calls)) throw new Error('agentDefsL1v2 calls.json has no calls list');
  return calls.filter(isModelCall);
}

/** Appends the answered call of this step. No trace line that answered means nothing is written. */
export async function recordModelCall(project: number, moduleName: string, step: mls.msg.AIAgentStep): Promise<void> {
  const interaction = step.interaction as { trace?: unknown } | null;
  if (!interaction) return;
  if (!Array.isArray(interaction.trace)) throw new Error('agentDefsL1v2 does not see step.interaction.trace');
  const lines = interaction.trace.filter((item): item is string => typeof item === 'string');
  const answered = answeredCall(lines);
  if (!answered) return;
  const prompt = promptOf(step.prompt || '');
  const plan = step.planning?.planId || '';
  const row: ModelCall = { step: step.stepId, plan, ...answered };
  if (plan === 'route' && typeof prompt.routeId === 'string' && prompt.routeId) row.route = prompt.routeId;
  if (plan === 'blind' && typeof prompt.pageId === 'string' && prompt.pageId) row.page = prompt.pageId;
  const calls = await readCallLog(project, moduleName);
  calls.push(row);
  await writeCalls(project, moduleName, calls);
}

function fileInfo(project: number, moduleName: string) {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1v2`, shortName: 'calls', extension: '.json' };
}

async function writeCalls(project: number, moduleName: string, calls: ModelCall[]): Promise<void> {
  const body = { generatedBy: 'agentDefsL1v2' as const, moduleName, calls };
  await writeText(fileInfo(project, moduleName), `${JSON.stringify(body, null, 2)}\n`);
}

function promptOf(prompt: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(prompt || '{}');
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
}

function isModelCall(value: unknown): value is ModelCall {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const raw = value as Record<string, unknown>;
  return typeof raw.model === 'string' && typeof raw.provider === 'string' && typeof raw.fallback === 'boolean';
}

async function writeText(info: { project: number; level: number; folder: string; shortName: string; extension: string }, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key];
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1v2 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created;
  }
  await mls.stor.localStor.setContent(stored, { contentType: 'string', content: text });
}

async function readText(file: ReadableFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}
