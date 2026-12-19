/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/runDerived.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { DEFS_FANOUT_CONTENT, requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { ATTEMPTS_PER_UNIT, MAX_WAVES, askUnit, planWave, waitingReason, wantsAgain, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';
import { buildDerivedDef, derivedDefFolder, renderDerivedDef, type L1DerivedField } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { addStep, done, readPorts, readText, writeText, type StorFile } from '/_102021_/l2/agentDefsL1/steps/fase3/runFase3.js';
import { derivedSlice } from '/_102021_/l2/agentDefsL1/steps/derived/derivedSlice.js';
import { readL4Revision, reportReadCapacity } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { missingDerived } from '/_102021_/l2/agentDefsL1/steps/derived/derivedState.js';
import { checkDerivedAnswer, type DerivedFacts } from '/_102021_/l2/agentDefsL1/steps/derived/checkDerived.js';
import { derivedOfEntity, entitiesNeedingDerived } from '/_102021_/l2/agentDefsL1/steps/derived/derivedFacts.js';
import { DERIVED_SCHEMA, DERIVED_TOOL, derivedPackage, readDerivedAnswer } from '/_102021_/l2/agentDefsL1/steps/derived/derivedPackage.js';

/** The text of the request is a file of the agent in the stor, as the one of the phase 3 (the agent runs in the browser: no `node:fs`). */
async function readPromptText(): Promise<string> {
  const info = { project: 102021, level: 2, folder: 'agentDefsL1/steps/derived', shortName: 'prompt', extension: '.md' };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!file || file.status === 'deleted') throw new Error('derived text prompt.md is missing in agentDefsL1/steps/derived');
  const text = await readText(file);
  if (!text.includes('x-tool-strict')) throw new Error('derived text prompt.md does not contain x-tool-strict');
  return text;
}
const MAX_PARALLEL = 10;

export function isDerivedCommand(value: string): boolean {
  return value.trim().split(/\s+/u)[1] === '/derived';
}

interface EntityRecord {
  calls: number;
  attempts: number;
  status: 'pending' | 'repair' | 'accepted' | 'failed' | 'stopped';
  /** The latest refusal, shown to the next repair call. */
  problems: string[];
  /** Every refused answer of this entity, one entry per attempt. A later accept does not drop them. */
  refusals?: Array<{ attempt: number; problems: string[] }>;
  pending: string[];
  cost: number;
}

interface DerivedState {
  project: number;
  moduleName: string;
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  entities: Record<string, EntityRecord>;
  /** `joinWaited`: the wave whose join returned `wait`. The last child to read an answer clears it and schedules that join again. */
  waves?: { joinWaited?: number };
}

const stateInfo = (project: number, moduleName: string) => ({ project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'derived', extension: '.json' });
const defInfo = (project: number, moduleName: string, entityId: string) => ({ project, level: 1, folder: derivedDefFolder(moduleName), shortName: `${entityId}Derived`, extension: '.defs.ts' });

function fileOf(info: { project: number; level: number; folder: string; shortName: string; extension: string }): StorFile | undefined {
  const found = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  return found && found.status !== 'deleted' ? found : undefined;
}

async function readState(project: number, moduleName: string): Promise<DerivedState | null> {
  const file = fileOf(stateInfo(project, moduleName));
  if (!file) return null;
  try { return JSON.parse(await readText(file)) as DerivedState; } catch (error) { throw new Error(`${moduleName}/pipeline/agentDefsL1/derived.json could not be read: ${error instanceof Error ? error.message : String(error)}`); }
}
const writeState = (state: DerivedState): Promise<void> => writeText(stateInfo(state.project, state.moduleName), `${JSON.stringify(state, null, 2)}\n`);

function opened(agent: IAgentMeta, context: mls.msg.ExecutionContext, moduleName: string, project: number): mls.msg.AgentIntentAddMessageAI {
  return {
    type: 'add-message-ai', skipRootLLM: true,
    request: {
      action: 'addMessageAI', agentName: agent.agentName,
      inputAI: [{ type: 'system', content: 'agentDefsL1 deterministic bootstrap. The root LLM is skipped.' }, { type: 'human', content: `${moduleName} /derived` }],
      taskTitle: `defs ${moduleName} /derived`, threadId: context.message.threadId, userMessage: context.message.content,
      longTermMemory: { taskName: 'agentDefsL1', flowName: 'agentDefsL1', moduleName, project: String(project), command: 'derived' },
    },
  } as mls.msg.AgentIntentAddMessageAI;
}

const fanoutStep = (prompt: string, planId: string, total: number): mls.msg.AIAgentStep => ({
  type: 'agent', stepId: 0,
  interaction: { input: [{ type: 'system', content: DEFS_FANOUT_CONTENT }], cost: 0, trace: [`queued ${total} entities with maxParallel=${MAX_PARALLEL}`], payload: null },
  stepTitle: 'derived entities', status: 'in_progress', nextSteps: [], agentName: 'agentDefsL1', prompt, rags: [], onFailure: 'continue',
  progress: { total, completed: 0, failed: 0, templateTitle: 'derived entities' },
  planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
}) as unknown as mls.msg.AIAgentStep;

const joinStep = (prompt: string, planId: string, dependsOn: string): mls.msg.AIAgentStep => ({
  type: 'agent', stepId: 0, interaction: null, stepTitle: 'derived join', status: 'waiting_dependency', nextSteps: [], agentName: 'agentDefsL1', prompt, rags: [],
  planning: { planId, dependsOn: dependsOn ? [dependsOn] : [], executionMode: 'sequential', executionHost: 'client' },
}) as mls.msg.AIAgentStep;

const closed = (prompt: string, trace: string): mls.msg.AIAgentStep => ({
  type: 'agent', stepId: 0, interaction: null, stepTitle: 'derived kept', status: 'waiting_human_input', nextSteps: [], agentName: 'agentDefsL1',
  prompt: JSON.stringify({ ...JSON.parse(prompt), kept: trace }), rags: [], planning: { planId: 'derived-closed', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
}) as mls.msg.AIAgentStep;

/** An empty or unreadable L4 revision is a failure of the environment, not a kept round. The reason is the title and the output. */
const failedStop = (prompt: string, reason: string, trace: string): mls.msg.AIAgentStep => ({
  type: 'agent', stepId: 0, interaction: null, stepTitle: reason, status: 'failed', nextSteps: [], agentName: 'agentDefsL1',
  prompt: JSON.stringify({ ...JSON.parse(prompt), stopped: trace }), rags: [], planning: { planId: 'derived-failed', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
}) as mls.msg.AIAgentStep;

/** `<module> /derived [Entity] [redo] [dry] [calls=<n>]`: one model call for each entity that has a derived field the record does not carry. */
export async function startDerived(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = userPrompt.trim().split(/\s+/u);
  const moduleName = tokens[0] ?? '';
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) return refusalIntents(agent, context, `Invalid module name: ${moduleName}`);
  const options = tokens.slice(2);
  const dry = options.includes('dry');
  const redo = options.includes('redo');
  const capArg = options.find(item => /^calls=\d+$/u.test(item));
  const cap = capArg ? Number(capArg.slice('calls='.length)) : undefined;
  const only = options.find(item => /^[A-Z]\w*$/u.test(item));
  const unknown = options.find(item => item !== 'dry' && item !== 'redo' && item !== capArg && item !== only);
  if (unknown) return refusalIntents(agent, context, `Unexpected extra argument: ${unknown}.`);
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  const inventory = await readInventoryFromStor(project, moduleName);
  const need = entitiesNeedingDerived(inventory.entities, inventory.moduleName).filter(item => !only || item.entityId === only);
  if (only && !need.length) return refusalIntents(agent, context, `${only} has no derived field that the record lacks.`);
  const lines: string[] = [];
  const pending: string[] = [];
  for (const item of need) {
    const why = (await missingDerived(project, moduleName, inventory)).find(row => row.entityId === item.entityId)?.reason ?? '';
    const kept = !redo && !why;
    lines.push(`${item.entityId}: ${kept ? 'kept (the def answers the fields the record lacks and the L4 under it is the same)' : `asks the model: ${item.notCarried.join(', ')}${why ? ` (${why})` : ''}`}`);
    if (!kept) pending.push(item.entityId);
  }
  const prompt = JSON.stringify({ moduleName, project });
  if (dry || !pending.length || (cap !== undefined && pending.length > cap)) {
    const reason = !pending.length ? 'nothing to ask' : dry ? `dry: ${pending.length} call(s), nothing sent` : `call cap reached (cap ${cap}, round needs ${pending.length})`;
    // A round left active (the join of a repair wave was not routed) still closes here, and the capacity note is written once.
    const idle = !dry && !pending.length ? await closeIdleRound(project, moduleName) : '';
    return [opened(agent, context, moduleName, project), addStep(context, closed(prompt, [reason, ...lines].join('\n') + idle), true)];
  }
  // An empty revision is an environment failure: stop before any model call, as a failed step (not "kept"). A later read that comes back empty fails the entity (afterDerived), it does not repair.
  const l4Read = await readL4Revision(project, moduleName);
  if (!l4Read.revision) {
    const trace = [`stopped: ${l4Read.reason}`, ...lines].join('\n');
    return [opened(agent, context, moduleName, project), addStep(context, failedStop(prompt, l4Read.reason, trace), true)];
  }
  const state: DerivedState = { project, moduleName, taskId: context.task?.PK || '', active: true, limit: cap ?? pending.length * ATTEMPTS_PER_UNIT, calls: 0, entities: {} };
  for (const entityId of pending) state.entities[entityId] = { calls: 0, attempts: 0, status: 'pending', problems: [], pending: [], cost: 0 };
  await writeState(state);
  return [
    opened(agent, context, moduleName, project),
    { ...addStep(context, fanoutStep(prompt, 'derived-entity', pending.length), true), executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
    addStep(context, joinStep(prompt, 'derived-join', 'derived-entity'), true),
  ];
}

const unitOf = (name: string, record: EntityRecord): WaveUnit => ({ name, status: record.status, calls: record.calls, attempts: record.attempts });

async function portLines(project: number, moduleName: string): Promise<string[]> {
  return (await readPorts(project, moduleName)).map(item => `${item.port}.${item.name} (${item.input}) -> ${item.output}: ${item.description}`);
}

async function factsFor(project: number, moduleName: string, inventory: ModuleInventory, entityId: string): Promise<{ facts: DerivedFacts; adapterSource: string | null }> {
  const entity = inventory.entities.find(item => item.entityId === entityId);
  if (!entity) throw new Error(`${entityId} is not an entity of ${moduleName}`);
  const ports = await readPorts(project, moduleName);
  const adapter = fileOf({ project, level: 1, folder: `${moduleName}/layer_1_external/adapters`, shortName: `${entityId}Adapter`, extension: '.ts' });
  const adapterSource = adapter ? await readText(adapter) : null;
  const fields = inventory.entities.flatMap(item => {
    const derived = derivedOfEntity(item, inventory.moduleName);
    return item.fields.map(field => ({ entityId: item.entityId, path: field.path, notCarried: derived.notCarried.includes(field.path) }));
  });
  return {
    adapterSource,
    facts: {
      entity: derivedOfEntity(entity, inventory.moduleName), fields, rules: new Set(inventory.rules.map(rule => rule.ruleId)),
      portFunctions: new Set(ports.map(item => `${item.port}.${item.name}`)),
      ownFunctions: new Set(ports.filter(item => item.port === `${entityId}Port`).map(item => item.name)),
      adapterSource,
    },
  };
}

export async function beforeDerived(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const plan = step.planning?.planId || parentStep.planning?.planId || '';
  const body = JSON.parse(parentStep.prompt || step.prompt || '{}') as { moduleName?: string; project?: number };
  const moduleName = String(body.moduleName ?? '');
  const project = Number(body.project);
  const joinWave = derivedJoinWave(plan);
  if (joinWave !== null) return joinDerived(context, parentStep, step, hookSequential, project, moduleName, joinWave);
  const entityId = (args || step.prompt || '').trim();
  const state = await readState(project, moduleName);
  const record = state?.entities[entityId];
  if (!state || !record || !state.active) return [done(context, parentStep, step, hookSequential, 'completed', `No call for ${entityId}: ${state?.active === false ? 'the round is closed' : 'it is not in the round'}`)];
  if (state.taskId && context.task?.PK && state.taskId !== context.task.PK) return [done(context, parentStep, step, hookSequential, 'completed', `No call for ${entityId}: another task`)];
  const verdict = askUnit(record);
  if (!verdict.ask) return [done(context, parentStep, step, hookSequential, 'completed', `No call for ${entityId}: ${verdict.why === 'waiting' ? waitingReason([entityId]) : verdict.why}`)];
  if (state.calls >= state.limit) {
    await writeState({ ...state, active: false });
    return [done(context, parentStep, step, hookSequential, 'completed', `No call for ${entityId}: call limit ${state.limit}`)];
  }
  state.taskId ||= context.task?.PK || '';
  state.calls += 1;
  record.calls += 1;
  await writeState(state);
  const inventory = await readInventoryFromStor(project, moduleName);
  const entity = inventory.entities.find(item => item.entityId === entityId);
  if (!entity) return [done(context, parentStep, step, hookSequential, 'completed', `${entityId} is not an entity of ${moduleName}`)];
  const { adapterSource } = await factsFor(project, moduleName, inventory, entityId);
  const systemPrompt = await readPromptText();
  requireDefsSystemPrompt('agentDefsL1', systemPrompt);
  let human = derivedPackage({ inventory, entity, derived: derivedOfEntity(entity, inventory.moduleName), portLines: await portLines(project, moduleName), adapterSource });
  if (record.status === 'repair' && record.problems.length) human += `\n\n# Repair. The previous answer was refused:\n${record.problems.join('\n')}`;
  return [{
    type: 'prompt_ready', args: entityId, messageId: context.message.orderAt, threadId: context.message.threadId, taskId: context.task?.PK || '', hookSequential, parentStepId: parentStep.stepId,
    systemPrompt, humanPrompt: human,
    tools: [{ type: 'function', function: { name: DERIVED_TOOL, description: 'Answer each derived field the record does not carry: computed, platform or gap.', parameters: DERIVED_SCHEMA } }],
    toolChoice: { type: 'function', function: { name: DERIVED_TOOL } },
  } as mls.msg.AgentIntentPromptReady];
}

const TRACE_COST = /cost:\$(\d+(?:\.\d+)?)/u;

export async function afterDerived(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const body = JSON.parse(parentStep.prompt || '{}') as { moduleName?: string; project?: number };
  const moduleName = String(body.moduleName ?? '');
  const project = Number(body.project);
  const entityId = (step.prompt || '').trim();
  const state = await readState(project, moduleName);
  const record = state?.entities[entityId];
  if (!state || !record) return [done(context, parentStep, step, hookSequential, 'completed', `${entityId} is not in the round`)];
  const trace = ((step.interaction as { trace?: unknown } | null)?.trace as string[] | undefined) ?? [];
  const paid = trace.map(line => TRACE_COST.exec(line)?.[1]).filter((item): item is string => Boolean(item)).map(Number).pop() ?? 0;
  record.attempts += 1;
  record.cost += paid;
  const inventory = await readInventoryFromStor(project, moduleName);
  let outcome = '';
  try {
    const payload = (step.interaction as { payload?: unknown[] } | null)?.payload ?? [];
    const answer = readDerivedAnswer(payload);
    const { facts } = await factsFor(project, moduleName, inventory, entityId);
    const check = checkDerivedAnswer(facts, answer);
    if (check.errors.length) {
      const stopped = check.errors.some(line => line.startsWith('STOPPED'));
      record.status = stopped ? 'stopped' : record.attempts >= ATTEMPTS_PER_UNIT ? 'failed' : 'repair';
      noteRefusal(record, check.errors);
      outcome = `${record.status}: ${check.errors.join('; ')}`;
    } else {
      const l4Read = await readL4Revision(project, moduleName);
      if (!l4Read.revision) {
        record.status = 'failed';
        noteRefusal(record, [l4Read.reason]);
        outcome = `failed: ${l4Read.reason}`;
      } else {
        await writeText(defInfo(project, moduleName, entityId), renderDerivedDef(buildDerivedDef(entityId, answer.fields as L1DerivedField[], { l4Revision: l4Read.revision, slice: derivedSlice(inventory, entityId, answer.fields) })));
        record.status = 'accepted';
        record.problems = [];
        record.pending = check.pending;
        outcome = `accepted${check.pending.length ? `; pending: ${check.pending.join('; ')}` : ''}`;
      }
    }
  } catch (error) {
    record.status = record.attempts >= ATTEMPTS_PER_UNIT ? 'failed' : 'repair';
    noteRefusal(record, [`no usable answer: ${error instanceof Error ? error.message : String(error)}`]);
    outcome = `${record.status}: ${record.problems[0]}`;
  }
  await writeState(state);
  const again = await joinAgain(context, project, moduleName);
  const closed = done(context, parentStep, step, hookSequential, 'completed', `${entityId} ${outcome}`);
  return again ? [again, closed] : [closed];
}

/** `derived-join`, `derived-join-<wave>` and the same ids with `-again`. Anything else is a child. */
function derivedJoinWave(plan: string): number | null {
  const match = /^derived-join(?:-(\d+))?(?:-again)?$/u.exec(plan);
  if (!match) return null;
  return match[1] ? Number(match[1]) : 1;
}

function noteRefusal(record: EntityRecord, problems: string[]): void {
  record.problems = problems;
  record.refusals = [...(record.refusals ?? []), { attempt: record.attempts, problems }];
}

function clearWait(state: DerivedState): void {
  if (state.waves?.joinWaited === undefined) return;
  const rest = { ...state.waves };
  delete rest.joinWaited;
  state.waves = rest;
}

/** The last reader of a wave whose join waited: clear the mark and schedule that join. Anyone else returns null. */
async function joinAgain(context: mls.msg.ExecutionContext, project: number, moduleName: string): Promise<mls.msg.AgentIntent | null> {
  const state = await readState(project, moduleName);
  if (!state?.active) return null;
  const wave = state.waves?.joinWaited;
  if (wave === undefined) return null;
  const units = Object.entries(state.entities).map(([name, record]) => unitOf(name, record));
  if (!wantsAgain(state.waves ?? {}, wave, units)) return null;
  clearWait(state);
  await writeState(state);
  const prompt = JSON.stringify({ moduleName, project });
  const planId = wave === 1 ? 'derived-join-again' : `derived-join-${wave}-again`;
  return addStep(context, joinStep(prompt, planId, ''));
}

/** The entities whose derived def computes a field with a call to a port (the lists that show it read once per row). */
async function entitiesReadingPorts(project: number, moduleName: string, entityIds: readonly string[]): Promise<string[]> {
  const found: string[] = [];
  for (const entityId of entityIds) {
    const file = mls.stor.files[mls.stor.getKeyToFile(defInfo(project, moduleName, entityId))] as StorFile | undefined;
    if (!file || file.status === 'deleted') continue;
    const text = await readText(file);
    const def = JSON.parse(text.slice(text.indexOf('= {') + 2, text.lastIndexOf(' as const'))) as { fields?: L1DerivedField[] };
    if ((def.fields ?? []).some(item => item.answer === 'computed' && (item.ports ?? []).length > 0)) found.push(entityId);
  }
  return found;
}

function entityReport(name: string, record: EntityRecord): string {
  const current = record.problems.length && record.status !== 'accepted' ? `\n    ${record.problems.join('\n    ')}` : '';
  const past = (record.refusals ?? []).map(item => `attempt ${item.attempt}: ${item.problems.join('; ')}`).join('\n    ');
  const pending = record.pending.length ? `\n    pending: ${record.pending.join('; ')}` : '';
  return `${name}: ${record.status} (calls ${record.calls}, answers ${record.attempts}, cost ${record.cost.toFixed(4)})${current}${past ? `\n    ${past}` : ''}${pending}`;
}

/** A `/derived` with nothing left to ask still closes a round that stayed `active`, and writes the capacity note once. */
async function closeIdleRound(project: number, moduleName: string): Promise<string> {
  const state = await readState(project, moduleName);
  if (!state?.active) return '';
  if (Object.values(state.entities).some(record => record.status !== 'accepted')) return '';
  clearWait(state);
  state.active = false;
  await writeState(state);
  return capacityLine(project, moduleName, state);
}

async function capacityLine(project: number, moduleName: string, state: DerivedState): Promise<string> {
  const reads = await entitiesReadingPorts(project, moduleName, Object.entries(state.entities).filter(([, record]) => record.status === 'accepted').map(([name]) => name));
  if (!reads.length) return '';
  const capacity = await reportReadCapacity({ project, moduleName, entities: reads, seenAt: new Date().toISOString() });
  const outside = capacity.outside?.length ? ` ${capacity.outside.join(' ')}` : '';
  return `\nImprove (should): ${capacity.written ? 'read by several ids' : `not written: ${capacity.why}`}${outside}`;
}

async function joinDerived(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, project: number, moduleName: string, current: number): Promise<mls.msg.AgentIntent[]> {
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'derived state is missing')];
  const units = Object.entries(state.entities).map(([name, record]) => unitOf(name, record));
  const report = Object.entries(state.entities).map(([name, record]) => entityReport(name, record)).join('\n');
  const next = planWave(units, { wave: current, room: state.limit - state.calls, maxWaves: MAX_WAVES });
  if (next.kind === 'wait') {
    state.waves = { ...state.waves, joinWaited: current };
    await writeState(state);
    return [done(context, parentStep, step, hookSequential, 'completed', `${report}\n${waitingReason(next.waiting)}`)];
  }
  clearWait(state);
  if (next.kind === 'ceiling') {
    await writeState(state);
    return [done(context, parentStep, step, hookSequential, 'completed', `${report}\nWave ceiling ${MAX_WAVES}: still open: ${next.open.join(', ')}`)];
  }
  if (next.kind === 'settled') {
    state.active = false;
    await writeState(state);
    return [done(context, parentStep, step, hookSequential, 'completed', `${report}\ncalls ${state.calls}${await capacityLine(project, moduleName, state)}`)];
  }
  const wave = current + 1;
  const prompt = JSON.stringify({ moduleName, project });
  const fanId = `derived-entity-${wave}`;
  await writeState(state);
  return [
    { ...addStep(context, fanoutStep(prompt, fanId, next.run.length), false), parentStepId: parentStep.stepId, executionMode: { type: 'parallel', args: next.run, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
    { ...addStep(context, joinStep(prompt, `derived-join-${wave}`, fanId), false), parentStepId: parentStep.stepId } as mls.msg.AgentIntent,
    done(context, parentStep, step, hookSequential, 'completed', `${report}\nRepair: ${next.run.join(', ')}`),
  ];
}
