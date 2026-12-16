/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase1/runFase1.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { defsAgentInteraction } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { assemblePort, PORT_REASONS, refusePortFunctionNames, renderPort, type GenericSignature, type L1PortDef, type PortReason } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';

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

export interface Fase1EntityReport {
  entityId: string;
  family: 'tdm' | 'ddm' | 'mdm';
  declared: number;
  functions: number;
  byReason: Record<PortReason, number>;
  notImplemented: Array<{ capability: string; reason: PortReason }>;
}

export interface Fase1Report {
  generatedBy: 'agentDefsL1';
  moduleName: string;
  entities: Fase1EntityReport[];
  totals: {
    entities: number;
    declared: number;
    functions: number;
    byReason: Record<PortReason, number>;
    notImplemented: number;
  };
  genericSignatures: GenericSignature[];
  /** Params left as `string` because the catalog names a closed set the runtime does not type. */
  missingFromCatalog: Array<{ entityId: string; capability: string; param: string }>;
  calls: 0;
}

/** `@@agentDefsL1 <module> /fase1`. An extra argument is refused by `startFase1`, same as `/publish`. */
export function isFase1Command(value: string): boolean {
  return tokenize(value)[1] === '/fase1';
}

/** One step, no model. The step writes the ports and the report. */
export async function startFase1(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = tokenize(userPrompt);
  if (!tokens[0]) return refusalIntents(agent, context, 'Module is missing. Pass @@agentDefsL1 <module> /fase1.');
  if (tokens.length > 2) return refusalIntents(agent, context, `Unexpected extra argument: ${tokens.slice(2).join(' ')}.`);
  const moduleName = tokens[0];
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) return refusalIntents(agent, context, `Invalid module name: ${moduleName}`);
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  const step: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: 'fase1',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ moduleName, project }),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: 'fase1', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  return [opened(agent, context, moduleName, project), addStep(context, step)];
}

/** Writes the ports. Does not call the model. Fails before any write when the account does not close. */
export async function beforeFase1(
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
    const report = await writeFase1(project, moduleName);
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Fase 1 written for ${moduleName}: ${report.entities.length} ports.`)];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

async function writeFase1(project: number, moduleName: string): Promise<Fase1Report> {
  const ontology = await readOntology(project, moduleName);
  if (!ontology.length) throw new Error(`No ontology entities: ${moduleName}`);
  const integration = await readIntegration(project, moduleName);
  const built: Array<{ port: L1PortDef; declared: number; genericSignatures: GenericSignature[] }> = [];
  const seen = new Set<string>();
  for (const file of ontology) {
    const assembled = assemblePort(moduleName, file.entity, integration, {
      project,
      sourceFile: `l4/${moduleName}/ontology/${file.shortName}.defs.ts`,
      sourceText: file.text,
      entities: ontology.map(item => item.entity),
    });
    const port = assembled.port;
    const entityId = port.data.entityId;
    if (!entityId) throw new Error(`Ontology file has no entityId: ${file.shortName}`);
    if (seen.has(entityId)) throw new Error(`Fase 1 account does not close: ${entityId}`);
    seen.add(entityId);
    const capabilities = file.entity.capabilities;
    const declared = capabilities && typeof capabilities === 'object' && !Array.isArray(capabilities) ? Object.keys(capabilities).length : 0;
    if (declared !== port.data.functions.length + port.data.notImplemented.length) {
      throw new Error(`Fase 1 account does not close: ${entityId}`);
    }
    built.push({ port, declared, genericSignatures: assembled.genericSignatures });
  }
  for (const item of built) refusePortFunctionNames(item.port.data.entityId, item.port.data.functions);
  const report = account(moduleName, built);
  const folder = `${moduleName}/layer_2_application/ports`;
  const written = built.map(item => ({ folder, shortName: `${item.port.data.entityId}Port` }));
  for (const def of written) await assertWritable(project, def.folder, def.shortName, '.defs.ts');
  await assertWritable(project, `${moduleName}/pipeline/agentDefsL1`, 'fase1', '.json');
  for (const item of built) {
    await writeText(
      { project, level: 1, folder, shortName: `${item.port.data.entityId}Port`, extension: '.defs.ts' },
      renderPort(item.port, project),
    );
  }
  await removeStalePorts(project, moduleName, written);
  await writeText(
    { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'fase1', extension: '.json' },
    `${JSON.stringify(report, null, 2)}\n`,
  );
  return report;
}

function account(moduleName: string, built: ReadonlyArray<{ port: L1PortDef; declared: number; genericSignatures: GenericSignature[] }>): Fase1Report {
  const entities: Fase1EntityReport[] = built.map(({ port, declared }) => {
    const byReason = emptyReasons();
    for (const gap of port.data.notImplemented) byReason[gap.reason] += 1;
    const row: Fase1EntityReport = {
      entityId: port.data.entityId,
      family: port.data.family,
      declared,
      functions: port.data.functions.length,
      byReason,
      notImplemented: port.data.notImplemented.map(gap => ({ capability: gap.capability, reason: gap.reason })),
    };
    if (row.declared !== row.functions + sumReasons(row.byReason)) {
      throw new Error(`Fase 1 account does not close: ${row.entityId}`);
    }
    return row;
  });
  const totals = {
    entities: entities.length,
    declared: entities.reduce((sum, row) => sum + row.declared, 0),
    functions: entities.reduce((sum, row) => sum + row.functions, 0),
    byReason: emptyReasons(),
    notImplemented: entities.reduce((sum, row) => sum + row.notImplemented.length, 0),
  };
  for (const row of entities) {
    for (const reason of PORT_REASONS) totals.byReason[reason] += row.byReason[reason];
  }
  if (totals.declared !== totals.functions + sumReasons(totals.byReason) || totals.notImplemented !== sumReasons(totals.byReason)) {
    throw new Error('Fase 1 account does not close');
  }
  return {
    generatedBy: 'agentDefsL1',
    moduleName,
    entities,
    totals,
    genericSignatures: built.flatMap(item => item.genericSignatures),
    missingFromCatalog: built.flatMap(item => item.port.data.functions.flatMap(fn =>
      (fn.missingFromCatalog ?? []).map(param => ({ entityId: item.port.data.entityId, capability: fn.capability, param })),
    )),
    calls: 0,
  };
}

function emptyReasons(): Record<PortReason, number> {
  return {
    schemaConstraint: 0,
    runtimeService: 0,
    integrationPort: 0,
    platformNotReady: 0,
    notInCatalog: 0,
  };
}

function sumReasons(reasons: Record<PortReason, number>): number {
  return PORT_REASONS.reduce((sum, reason) => sum + reasons[reason], 0);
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
    const text = await readText(file);
    return parseDefs(text, `${moduleName}/integration.defs.ts`);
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

/** A marked `*Port.defs.ts` this round does not write is removed. A file without the mark is never touched. */
async function removeStalePorts(project: number, moduleName: string, written: ReadonlyArray<{ folder: string; shortName: string }>): Promise<string[]> {
  const folder = `${moduleName}/layer_2_application/ports`;
  const keep = new Set(written.map(def => `${def.folder}/${def.shortName}`));
  const removed: string[] = [];
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  for (const file of Object.values(mls.stor.files) as StorFile[]) {
    if (!file || Number(file.project) !== project || Number(file.level) !== 1 || file.extension !== '.defs.ts' || file.status === 'deleted') continue;
    if (String(file.folder ?? '') !== folder || !String(file.shortName ?? '').endsWith('Port')) continue;
    if (keep.has(`${folder}/${file.shortName}`)) continue;
    if (!(await readText(file)).includes(MARK)) continue;
    await deleteFile(file as unknown as mls.stor.IFileInfo);
    removed.push(`${folder}/${file.shortName}`);
  }
  return removed.sort();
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
  await assertWritable(info.project, info.folder, info.shortName, info.extension);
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
        { type: 'human', content: `${moduleName} /fase1` },
      ],
      taskTitle: `defs ${moduleName} /fase1`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: {
        taskName: 'agentDefsL1',
        flowName: 'agentDefsL1',
        moduleName,
        project: String(project),
        command: 'fase1',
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
