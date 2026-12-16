/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase2/runFase2.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { defsAgentInteraction } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { buildFase2, renderFase2, type Fase2Built, type L1AdapterDef, type L1TableDef } from '/_102021_/l2/agentDefsL1/steps/fase2/buildFase2.js';

const MARK = '"generatedBy": "agentDefsL1"';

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

interface OntologyFile {
  shortName: string;
  entity: Record<string, unknown>;
  text: string;
}

export interface Fase2Report {
  generatedBy: 'agentDefsL1';
  moduleName: string;
  tables: string[];
  adapters: Array<{ entityId: string; family: 'tdm' | 'ddm' | 'mdm'; functions: string[] }>;
  missingFromL4: Array<{ entityId: string; artifact: 'l1Table' | 'l1Adapter'; items: string[] }>;
  /** Phrases of the L4 the generator cannot check. */
  notes: string[];
  calls: 0;
}

/** `@@agentDefsL1 <module> /fase2`. An extra argument is refused, same as `/fase1`. */
export function isFase2Command(value: string): boolean {
  return tokenize(value)[1] === '/fase2';
}

/** One step, no model. The step writes the tables, the adapters and the report. */
export async function startFase2(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = tokenize(userPrompt);
  if (!tokens[0]) return refusalIntents(agent, context, 'Module is missing. Pass @@agentDefsL1 <module> /fase2.');
  if (tokens.length > 2) return refusalIntents(agent, context, `Unexpected extra argument: ${tokens.slice(2).join(' ')}.`);
  const moduleName = tokens[0];
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) return refusalIntents(agent, context, `Invalid module name: ${moduleName}`);
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  const step: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: 'fase2',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ moduleName, project }),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: 'fase2', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  return [opened(agent, context, moduleName, project), addStep(context, step)];
}

/** Writes the defs. Does not call the model. Fails before any write when the account does not close. */
export async function beforeFase2(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const raw: unknown = JSON.parse(step.prompt || '{}');
  const body = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as { moduleName?: unknown; project?: unknown } : {};
  const moduleName = String(body.moduleName ?? '');
  const project = Number(body.project);
  try {
    const report = await writeFase2(project, moduleName);
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Fase 2 written for ${moduleName}: ${report.tables.length} tables, ${report.adapters.length} adapters.`)];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

async function writeFase2(project: number, moduleName: string): Promise<Fase2Report> {
  const ontology = await readOntology(project, moduleName);
  if (!ontology.length) throw new Error(`No ontology entities: ${moduleName}`);
  const integration = await readIntegration(project, moduleName);
  const entityIds = new Set<string>();
  const built: Fase2Built[] = [];
  for (const file of ontology) {
    const item = buildFase2(moduleName, file.entity, integration, {
      project,
      sourceFile: `l4/${moduleName}/ontology/${file.shortName}.defs.ts`,
      sourceText: file.text,
      entities: ontology.map(entry => entry.entity),
    }, project);
    const entityId = item.adapter.data.entityId;
    if (entityIds.has(entityId)) throw new Error(`Fase 2 account does not close: ${entityId}`);
    entityIds.add(entityId);
    built.push(item);
  }
  await assertPortsMatch(project, moduleName, entityIds);
  const report = account(moduleName, built);
  const writes: Array<{ def: L1TableDef | L1AdapterDef; folder: string }> = [];
  for (const item of built) {
    if (item.table) writes.push({ def: item.table, folder: `${moduleName}/layer_1_external/persistence` });
    writes.push({ def: item.adapter, folder: `${moduleName}/layer_1_external/adapters` });
  }
  for (const item of writes) await assertWritable(project, item.folder, item.def.artifactId, '.defs.ts');
  await assertWritable(project, `${moduleName}/pipeline/agentDefsL1`, 'fase2', '.json');
  for (const item of writes) {
    await writeText(
      { project, level: 1, folder: item.folder, shortName: item.def.artifactId, extension: '.defs.ts' },
      renderFase2(item.def, project),
    );
  }
  await removeStale(project, moduleName, writes);
  await writeText(
    { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'fase2', extension: '.json' },
    `${JSON.stringify(report, null, 2)}\n`,
  );
  return report;
}

function account(moduleName: string, built: readonly Fase2Built[]): Fase2Report {
  const tables = built.flatMap(item => item.table ? [item.table.data.entityId] : []);
  const adapters = built.map(item => ({
    entityId: item.adapter.data.entityId,
    family: item.adapter.data.family,
    functions: item.adapter.data.functions.map(fn => fn.function),
  }));
  if (adapters.length !== built.length || new Set(adapters.map(item => item.entityId)).size !== adapters.length) {
    throw new Error('Fase 2 account does not close');
  }
  const missingFromL4: Fase2Report['missingFromL4'] = [];
  const notes: string[] = [];
  for (const item of built) {
    if (item.table?.data.missingFromL4?.length) {
      missingFromL4.push({ entityId: item.table.data.entityId, artifact: 'l1Table', items: item.table.data.missingFromL4 });
    }
    if (item.adapter.data.missingFromL4?.length) {
      missingFromL4.push({ entityId: item.adapter.data.entityId, artifact: 'l1Adapter', items: item.adapter.data.missingFromL4 });
    }
    const unmapped = [
      ...(item.adapter.data.missingFromRuntime ?? []),
      ...(item.adapter.data.mdmTargets ?? []).flatMap(target => target.missingFromRuntime.map(path => `${target.entityId}.${path}`)),
    ];
    for (const path of unmapped) {
      notes.push(`${item.adapter.data.entityId}: the L4 field ${path} has no runtime key, so the adapter does not write it`);
    }
    for (const fn of item.adapter.data.functions) {
      if (!fn.missingFromL4?.includes('lookupKey')) continue;
      notes.push(`${item.adapter.data.entityId}.${fn.function}: the L4 says to create the record when it does not exist, and the L4 declares no lookup key, so that part cannot be checked`);
    }
  }
  return { generatedBy: 'agentDefsL1', moduleName, tables, adapters, missingFromL4, notes, calls: 0 };
}

/** A marked port whose entity is not in this ontology fails before any write. */
async function assertPortsMatch(project: number, moduleName: string, entityIds: ReadonlySet<string>): Promise<void> {
  const folder = `${moduleName}/layer_2_application/ports`;
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 1 || file.extension !== '.defs.ts') continue;
    if (String(file.folder || '') !== folder || !String(file.shortName || '').endsWith('Port')) continue;
    const text = await readText(file);
    if (!text.includes(MARK)) continue;
    const parsed = parseDefs(text, `${folder}/${file.shortName}.defs.ts`);
    const data = parsed && record(parsed.data);
    const entityId = data && typeof data.entityId === 'string' ? data.entityId : '';
    if (!entityId || !entityIds.has(entityId)) {
      throw new Error(`Fase 2 account does not close: port without an entity (${file.shortName})`);
    }
  }
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

async function readOntology(project: number, moduleName: string): Promise<OntologyFile[]> {
  const found: OntologyFile[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 4 || file.extension !== '.defs.ts' || !file.shortName) continue;
    if (String(file.folder || '') !== `${moduleName}/ontology` || file.shortName === 'index') continue;
    const text = await readText(file);
    const entity = parseDefs(text, `${moduleName}/ontology/${file.shortName}.defs.ts`);
    if (!entity) continue;
    found.push({ shortName: file.shortName, entity, text });
  }
  found.sort((a, b) => String(a.entity.entityId ?? a.shortName).localeCompare(String(b.entity.entityId ?? b.shortName), 'en'));
  return found;
}

async function readIntegration(project: number, moduleName: string): Promise<Record<string, unknown> | null> {
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 4 || file.extension !== '.defs.ts' || file.shortName !== 'integration') continue;
    if (String(file.folder || '') !== moduleName) continue;
    return parseDefs(await readText(file), `${moduleName}/integration.defs.ts`);
  }
  return null;
}

function parseDefs(text: string, label: string): Record<string, unknown> | null {
  const start = text.indexOf('= ');
  if (start < 0) return null;
  const end = text.indexOf(' as const', start);
  if (end < 0) throw new Error(`Cannot parse defs: ${label}`);
  const value: unknown = JSON.parse(text.slice(start + 2, end));
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

async function removeStale(project: number, moduleName: string, written: ReadonlyArray<{ def: L1TableDef | L1AdapterDef; folder: string }>): Promise<void> {
  const keep = new Set(written.map(item => `${item.folder}/${item.def.artifactId}`));
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  for (const file of Object.values(mls.stor.files) as StorFile[]) {
    if (!file || Number(file.project) !== project || Number(file.level) !== 1 || file.extension !== '.defs.ts' || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    const shortName = String(file.shortName ?? '');
    const tableFolder = `${moduleName}/layer_1_external/persistence`;
    const adapterFolder = `${moduleName}/layer_1_external/adapters`;
    const mine = (folder === tableFolder && shortName.endsWith('Table')) || (folder === adapterFolder && shortName.endsWith('Adapter'));
    if (!mine || keep.has(`${folder}/${shortName}`)) continue;
    if (!(await readText(file)).includes(MARK)) continue;
    await deleteFile(file as unknown as mls.stor.IFileInfo);
  }
}

async function assertWritable(project: number, folder: string, shortName: string, extension: string): Promise<void> {
  const info = { project, level: 1, folder, shortName, extension };
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!existing || existing.status === 'deleted') return;
  const current = await readText(existing);
  if (current && !current.includes(MARK)) {
    throw new Error(`agentDefsL1 refuses to overwrite ${folder}/${shortName}${extension}`);
  }
}

async function writeText(info: { project: number; level: number; folder: string; shortName: string; extension: string }, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created as StorFile;
  }
  await mls.stor.localStor.setContent(stored as unknown as mls.stor.IFileInfo, { contentType: 'string', content: text });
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

function tokenize(value: string): string[] {
  return String(value || '').replace(/@@agentDefsL1/giu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}

function opened(agent: IAgentMeta, context: mls.msg.ExecutionContext, moduleName: string, project: number): mls.msg.AgentIntentAddMessageAI {
  return {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentDefsL1 deterministic bootstrap. The root LLM is skipped.' },
        { type: 'human', content: `${moduleName} /fase2` },
      ],
      taskTitle: `defs ${moduleName} /fase2`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: {
        taskName: 'agentDefsL1',
        flowName: 'agentDefsL1',
        moduleName,
        project: String(project),
        command: 'fase2',
      },
    },
  };
}

function addStep(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: '',
    threadId: context.message.threadId,
    taskId: '',
    parentStepId: 1,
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
