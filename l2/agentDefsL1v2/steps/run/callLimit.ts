/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/run/callLimit.ts" enhancement="_blank"/>

/**
 * The model-call limit of one `/run`. The design asks the model at most 3 times for a route, once more for the
 * routes a blind read sends back (3 more), and twice for each page. Past that the run is in a loop, and it stops.
 * The counter lives in `run.json` next to the report, so it survives between steps.
 */

interface ReadableFile {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

export interface RunState {
  generatedBy: 'agentDefsL1v2';
  moduleName: string;
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  lastStep: number;
}

/** Convention of the design: 6 per route and 2 per page. */
export function callLimit(routes: number, pages: number): number {
  return 6 * routes + 2 * pages;
}

export const CALL_LIMIT_MESSAGE = 'RUN_CALL_LIMIT: the run asked the model more times than the design allows, so it stopped.';

function stateInfo(project: number, moduleName: string) {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1v2`, shortName: 'run', extension: '.json' };
}

/** Starts the count of a run. The task id may be empty here (the host has not created the task yet): the first counted step claims it. */
export async function openRunState(project: number, moduleName: string, taskId: string, limit: number): Promise<void> {
  await writeState(project, { generatedBy: 'agentDefsL1v2', moduleName, taskId, active: true, limit, calls: 0, lastStep: 0 });
}

export async function readRunState(project: number, moduleName: string): Promise<RunState | null> {
  const file = mls.stor.files[mls.stor.getKeyToFile(stateInfo(project, moduleName))] as ReadableFile | undefined;
  if (!file || file.status === 'deleted') return null;
  const text = await readText(file);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const raw = parsed as Record<string, unknown>;
  return {
    generatedBy: 'agentDefsL1v2',
    moduleName: String(raw.moduleName ?? moduleName),
    taskId: String(raw.taskId ?? ''),
    active: raw.active === true,
    limit: Number(raw.limit),
    calls: Number(raw.calls),
    lastStep: Number(raw.lastStep),
  };
}

export async function closeRunState(project: number, moduleName: string, taskId: string): Promise<void> {
  const state = await readRunState(project, moduleName);
  if (state && state.taskId === taskId && state.active) await writeState(project, { ...state, active: false });
}

/**
 * Counts one model call of the run of this task. Returns the state when the call is over the limit (the run stops),
 * and writes the reason in `report.json`. Returns null when the call may go on, or when no run of this task is counting.
 */
export async function countCall(project: number, moduleName: string, taskId: string, stepId: number): Promise<RunState | null> {
  const read = await readRunState(project, moduleName);
  if (!read || !read.active) return null;
  // The host creates the task after the run opens, so the run claims the id of the first step it counts.
  if (read.taskId && read.taskId !== taskId) return null;
  const state = read.taskId ? read : { ...read, taskId };
  const next = { ...state, calls: state.calls + 1, lastStep: stepId };
  if (next.calls <= next.limit) {
    await writeState(project, next);
    return null;
  }
  const stopped = { ...state, active: false, lastStep: stepId };
  await writeState(project, stopped);
  await writeText(
    { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1v2`, shortName: 'report', extension: '.json' },
    `${JSON.stringify({ generatedBy: 'agentDefsL1v2', moduleName, stoppedBy: 'callLimit', limit: state.limit, calls: state.calls, lastStep: stepId }, null, 2)}\n`,
  );
  return stopped;
}

async function writeState(project: number, state: RunState): Promise<void> {
  await writeText(stateInfo(project, state.moduleName), `${JSON.stringify(state, null, 2)}\n`);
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
