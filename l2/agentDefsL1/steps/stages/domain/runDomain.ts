/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/runDomain.ts" enhancement="_blank"/>

import { buildDomain, type DomainSourceFile, type DomainWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import {
  RULES_TOOL,
  applyRulesAnswer,
  buildRulesPackage,
  checkRulesAnswer,
  rulesToolSchema,
  type ForWagnerItem,
  type RulesAnswer,
} from '/_102021_/l2/agentDefsL1/steps/stages/domain/rulesGate.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { sha256Hex, type StageRecord, type StageRunRequest, type StageRunResult, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';

/** One call, then at most one repair. Counted per module. */
export const DOMAIN_CALL_LIMIT = 2;

const PLAN_ID = 'stage1-rules';
const RULES_UNIT = 'rules';

interface RulesJob {
  project: number;
  module: string;
  attempt: number;
  cost: number;
  errors: string[];
  previousAnswer: string;
}

interface CallRow {
  attempt: number;
  model: string;
  cost: number;
  gate: 'accepted' | 'refused';
  errors: string[];
}

interface Stage1Report {
  generatedBy: 'agentDefsL1';
  module: string;
  model: string;
  cost: number;
  repair: number;
  gate: 'accepted' | 'refused' | 'pending';
  opened: number;
  /** Task that owns `opened`. Read by `guardCall`: a new task starts the count again. */
  task: string;
  calls: CallRow[];
  forWagner: ForWagnerItem[];
  stopped: string;
}

interface StorFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

interface FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

/** Stage 1 runner. Writes the domain by code, then opens the `rules` model step. A stopped stage does not rewrite those files. */
export async function runDomainStage1(request: StageRunRequest): Promise<StageRunResult> {
  const done = new Set(request.unitsDone);
  if (done.has(RULES_UNIT)) return { files: [], units: [RULES_UNIT], finishedUnits: [RULES_UNIT] };
  const existing = domainFiles(request.project, request.moduleName);
  const files = existing.length ? [] : buildDomain(request.project, request.moduleName, await readL4(request.project, request.moduleName));
  const job: RulesJob = { project: request.project, module: request.moduleName, attempt: 1, cost: 0, errors: [], previousAnswer: '' };
  return { files, units: [RULES_UNIT], finishedUnits: [], modelStep: rulesStep(job) };
}

/** Counts one domain model call. Over the limit, the step fails and the model is not called. */
export async function beforeDomainRules(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const job = parseJob(step.prompt || '');
    const stopped = await guardCall(context, parentStep, step, hookSequential, job);
    if (stopped) return stopped;
    return await preparePrompt(context, parentStep, step, hookSequential, job);
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** Gate, one repair, then a stop. An accepted answer rewrites the domain files and closes stage 1. */
export async function afterDomainRules(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: RulesJob;
  try {
    job = parseJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const model = modelOf(step);
  const cost = job.cost + attemptCost(step);
  try {
    const sources = await readL4(job.project, job.module);
    const errors = answerErrors(step, sources);
    const report = await readReport(job.project, job.module);
    if (!errors.length) {
      const answer = parsedAnswer(step);
      const applied = applyRulesAnswer(await readWritten(job.project, job.module), answer, sources);
      await writeModuleFiles(job.project, job.module, applied.files);
      await closeStage(job.project, job.module, applied.files);
      await writeReport(job.project, job.module, {
        ...blankReport(job.module, report),
        model: model || report?.model || '',
        cost,
        repair: job.attempt - 1,
        gate: 'accepted',
        calls: [...(report?.calls ?? []), { attempt: job.attempt, model, cost: attemptCost(step), gate: 'accepted', errors: [] }],
        forWagner: applied.forWagner,
        stopped: '',
      });
      return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted domain rules of ${job.module} in ${job.attempt} attempt(s).`)];
    }
    const row: CallRow = { attempt: job.attempt, model, cost: attemptCost(step), gate: 'refused', errors };
    const calls = [...(report?.calls ?? []), row];
    const stopped = job.attempt >= DOMAIN_CALL_LIMIT;
    await writeReport(job.project, job.module, {
      ...blankReport(job.module, report),
      model: model || report?.model || '',
      cost,
      repair: stopped ? DOMAIN_CALL_LIMIT - 1 : job.attempt,
      gate: 'refused',
      calls,
      forWagner: report?.forWagner ?? [],
      stopped: stopped ? errors.join('\n') : '',
    });
    if (stopped) {
      return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`)];
    }
    const next = rulesStep({ ...job, attempt: job.attempt + 1, cost, errors, previousAnswer: rawAnswerText(step) });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const report = await readReport(job.project, job.module);
    await writeReport(job.project, job.module, {
      ...blankReport(job.module, report),
      model: model || report?.model || '',
      cost,
      repair: Math.max(0, job.attempt - 1),
      gate: 'refused',
      calls: report?.calls ?? [],
      forWagner: report?.forWagner ?? [],
      stopped: message,
    });
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

async function guardCall(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: RulesJob,
): Promise<mls.msg.AgentIntent[] | null> {
  const report = await readReport(job.project, job.module);
  const taskId = context.task?.PK || '';
  // The limit is per task: the same task cannot ask a third time, and a stopped stage run again in a new task may ask again.
  const owned = !report?.task || report.task === taskId;
  const opened = (owned ? report?.opened ?? 0 : 0) + 1;
  await writeReport(job.project, job.module, { ...blankReport(job.module, report), opened, task: taskId });
  if (opened <= DOMAIN_CALL_LIMIT) return null;
  return [updateStatus(context, parentStep, step, hookSequential, 'failed', `DOMAIN_CALL_LIMIT: limit ${DOMAIN_CALL_LIMIT}, calls ${report?.opened ?? 0}.`)];
}

async function preparePrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: RulesJob,
): Promise<mls.msg.AgentIntent[]> {
  const sources = await readL4(job.project, job.module);
  const system = await readAgentText('agentDefsL1/steps/stages/domain', 'promptDomain', '.md');
  return [promptReady(context, parentStep, step, hookSequential, system.trim(), humanPrompt(buildRulesPackage(sources), job))];
}

function humanPrompt(packText: string, job: RulesJob): string {
  const header = `module: ${job.module}\nproject: ${job.project}\n`;
  if (!job.errors.length) return `${header}${packText}`;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${header}${packText}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

async function readL4(project: number, moduleName: string): Promise<DomainSourceFile[]> {
  const found: DomainSourceFile[] = [];
  for (const file of levelFiles(project, 4, moduleName)) {
    const rel = relative(moduleName, file);
    const ontology = rel.startsWith('ontology/') && rel.endsWith('.defs.ts') && !rel.endsWith('index.defs.ts');
    if (!ontology && rel !== 'rules.defs.ts') continue;
    found.push({ path: `l4/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  if (!found.some(file => file.path.endsWith('/rules.defs.ts'))) throw new Error(`runDomain: ${moduleName} has no rules.defs.ts`);
  return found;
}

function domainFiles(project: number, moduleName: string): StorFile[] {
  return levelFiles(project, 1, moduleName).filter(file => {
    const rel = relative(moduleName, file);
    return rel === 'layer_3_domain' || rel.startsWith('layer_3_domain/');
  });
}

async function readWritten(project: number, moduleName: string): Promise<DomainWrittenFile[]> {
  const files: DomainWrittenFile[] = [];
  for (const file of domainFiles(project, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.endsWith('.defs.ts')) continue;
    files.push({ path: rel, content: await readText(file) });
  }
  if (!files.length) throw new Error(`runDomain: ${moduleName} has no domain files to update`);
  return files;
}

async function writeModuleFiles(project: number, moduleName: string, files: readonly DomainWrittenFile[]): Promise<void> {
  for (const file of files) {
    await writeText(locate(project, 1, moduleName, file.path), file.content);
  }
}

async function closeStage(project: number, moduleName: string, files: readonly DomainWrittenFile[]): Promise<void> {
  const doc = await readStages(project, moduleName);
  const entry = doc.stages.find(item => item.n === 1);
  if (!entry) throw new Error(`runDomain: stage 1 is missing for ${moduleName}`);
  for (const file of files) {
    const sha256 = await sha256Hex(file.content);
    const row = entry.files.find(item => item.path === file.path);
    if (row) row.sha256 = sha256;
    else entry.files.push({ path: file.path, sha256 });
  }
  entry.files.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  entry.unitsDone = [RULES_UNIT];
  entry.complete = true;
  entry.finishedAt = new Date().toISOString();
  await writeText(stagesInfo(project, moduleName), `${JSON.stringify(doc, null, 2)}\n`);
}

function blankReport(moduleName: string, current: Stage1Report | null): Stage1Report {
  return {
    generatedBy: 'agentDefsL1',
    module: moduleName,
    model: current?.model ?? '',
    cost: current?.cost ?? 0,
    repair: current?.repair ?? 0,
    gate: current?.gate ?? 'pending',
    opened: current?.opened ?? 0,
    task: current?.task ?? '',
    calls: current?.calls ?? [],
    forWagner: current?.forWagner ?? [],
    stopped: current?.stopped ?? '',
  };
}

function answerErrors(step: mls.msg.AIAgentStep, sources: readonly DomainSourceFile[]): string[] {
  try {
    return checkRulesAnswer(sources, parsedAnswer(step));
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

function parsedAnswer(step: mls.msg.AIAgentStep): RulesAnswer {
  const payload = toolArguments(step);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error(`schema: ${RULES_TOOL} arguments must be an object.`);
  const body = payload as { rules?: unknown; derived?: unknown };
  if (!Array.isArray(body.rules) || !Array.isArray(body.derived)) throw new Error('schema: rules and derived must be arrays.');
  return body as RulesAnswer;
}

function toolArguments(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error(`schema: the model returned no ${RULES_TOOL} payload.`);
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== RULES_TOOL) throw new Error(`schema: tool "${String(name)}" is not ${RULES_TOOL}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments;
  if (typeof candidate === 'string') return JSON.parse(candidate) as unknown;
  return candidate;
}

function rawAnswerText(step: mls.msg.AIAgentStep): string {
  try {
    const payload = toolArguments(step);
    return JSON.stringify(payload ?? '');
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function parseJob(prompt: string): RulesJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Domain step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.module === 'string' ? raw.module : '';
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  if (!moduleName || !Number.isInteger(project) || project <= 0) throw new Error('Domain step prompt needs module and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('Domain step prompt needs attempt.');
  return { project, module: moduleName, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer };
}

/** The model that answered, from the trace line the host writes (`provider: p model: m alias: a`); a fallback is marked. Empty when the host gave no trace. */
function modelOf(step: mls.msg.AIAgentStep): string {
  const interaction = step.interaction as { model?: unknown; trace?: unknown } | null;
  const trace = Array.isArray(interaction?.trace) ? interaction.trace.filter((line): line is string => typeof line === 'string') : [];
  const call = answeredCall(trace);
  if (call) return `${call.provider}/${call.model} (${call.alias})${call.fallback ? ' fallback' : ''}`;
  return typeof interaction?.model === 'string' ? interaction.model : '';
}

function attemptCost(step: mls.msg.AIAgentStep): number {
  const cost = (step.interaction as { cost?: unknown } | null)?.cost;
  const value = typeof cost === 'number' ? cost : Number(cost);
  return Number.isFinite(value) ? value : 0;
}

function rulesStep(job: RulesJob): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: PLAN_ID,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify(job),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: PLAN_ID, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function levelFiles(project: number, level: number, moduleName: string): StorFile[] {
  const found: StorFile[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || Number(file.level) !== level || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    if (folder !== moduleName && !folder.startsWith(`${moduleName}/`)) continue;
    found.push(file);
  }
  return found;
}

function relative(moduleName: string, file: StorFile): string {
  const folder = String(file.folder ?? '');
  const rest = folder === moduleName ? '' : folder.slice(moduleName.length + 1);
  const name = `${file.shortName ?? ''}${file.extension ?? ''}`;
  return rest ? `${rest}/${name}` : name;
}

function locate(project: number, level: number, moduleName: string, rel: string): FileInfo {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? '' : rel.slice(0, slash);
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  return {
    project,
    level,
    folder: dir ? `${moduleName}/${dir}` : moduleName,
    shortName: base.slice(0, dot),
    extension: base.slice(dot),
  };
}

function stagesInfo(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' };
}

function reportInfo(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage1', extension: '.json' };
}

async function readStages(project: number, moduleName: string): Promise<StagesDocument> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(stagesInfo(project, moduleName))] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') throw new Error(`stages.json is missing for ${moduleName}.`);
  const parsed: unknown = JSON.parse(await readText(stored));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`stages.json is not an object for ${moduleName}.`);
  const doc = parsed as { module?: unknown; stages?: unknown };
  if (!Array.isArray(doc.stages)) throw new Error(`stages.json has no stages array for ${moduleName}.`);
  return { module: String(doc.module ?? ''), stages: doc.stages as StageRecord[] };
}

async function readReport(project: number, moduleName: string): Promise<Stage1Report | null> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(reportInfo(project, moduleName))] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') return null;
  const text = await readText(stored);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as Stage1Report;
}

async function writeReport(project: number, moduleName: string, report: Stage1Report): Promise<void> {
  await writeText(reportInfo(project, moduleName), `${JSON.stringify(report, null, 2)}\n`);
}

async function readAgentText(folder: string, shortName: string, extension: string): Promise<string> {
  const stored = mls.stor.files[mls.stor.getKeyToFile({ project: 102021, level: 2, folder, shortName, extension })] as StorFile | undefined;
  const text = stored ? await readText(stored) : '';
  if (!text) throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
  return text;
}

async function readText(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

async function writeText(info: FileInfo, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created as StorFile;
  }
  await mls.stor.localStor.setContent(stored as unknown as mls.stor.IFileInfo, { contentType: 'string', content: text });
}

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  systemPrompt: string,
  humanPromptText: string,
): mls.msg.AgentIntentPromptReady {
  return {
    type: 'prompt_ready',
    args: step.prompt || '',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt,
    humanPrompt: humanPromptText,
    tools: [{ type: 'function', function: { name: RULES_TOOL, description: 'Submit the domain rules and the derived sources.', parameters: rulesToolSchema } }],
    toolChoice: { type: 'function', function: { name: RULES_TOOL } },
  } as mls.msg.AgentIntentPromptReady;
}

function addStep(context: mls.msg.ExecutionContext, parentStepId: number, step: mls.msg.AIAgentStep): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId,
    step,
  };
}

function updateStatus(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  status: mls.msg.AIStepStatus,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return {
    type: 'update-status',
    hookSequential,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    stepId: step.stepId,
    status,
    ...(status === 'completed' ? { cleaner: 'input' as const } : {}),
    traceMsg,
  };
}
