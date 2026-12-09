/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/io.ts" enhancement="_blank"/>

import { stepRunOf, type D1StepRun } from '/_102021_/l2/agentDefsL1/helpers/d1RunSummary.js';
import { isRecord } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { draftFile, type D1FileInfo } from '/_102021_/l2/agentDefsL1/helpers/d1Core.js';
import { commitD1Unit, type D1UnitPart } from '/_102021_/l2/agentDefsL1/helpers/d1Receipt.js';
import { readText, writeJson } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { artifactFile, renderDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { parseDefinitionSource, readDefinition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { D1_DOMAIN_VERSION, type D1DomainBuild } from '/_102021_/l2/agentDefsL1/steps/domain30/contracts.js';
import type { D1InputSnapshot } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { readD1Input } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { readContractV2 } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { inputNamesOf } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { derivedFieldSourcesOf, type D1DerivedReadAnswers } from '/_102021_/l2/agentDefsL1/steps/input20/derivedAsk.js';
import { checkedByRequestOf } from '/_102021_/l2/agentDefsL1/steps/usecases50/checkedByRequest.js';
import { affectsOfOperation, buildUsecaseContexts, capabilityNames, loadVerifiedSources, namespaceOf, ontologyTransitions, platformFieldPaths } from '/_102021_/l2/agentDefsL1/steps/usecases50/context.js';
import { derivedReadOf } from '/_102021_/l2/agentDefsL1/steps/usecases50/derivedRead.js';
import { l4FieldRefs, l4Relationships } from '/_102021_/l2/agentDefsL1/steps/usecases50/origins.js';
import { D1_PERSISTENCE_VERSION, type D1PersistenceBuild } from '/_102021_/l2/agentDefsL1/steps/persistence40/contracts.js';
import type { D1AttemptTrace } from '/_102021_/l2/agentDefsL1/steps/usecases50/dispatch.js';
import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import {
  D1_USECASE_VERSION,
  type D1PromptEvidence,
  type D1UsecaseBuild,
  type D1UsecaseEntity,
  type D1UsecaseItem,
  type D1UsecasePlanInput,
  type D1UsecaseProblem,
  type D1UsecaseRequest,
  type D1UsecaseSelection,
} from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

export interface D1UsecaseWork {
  schemaVersion: typeof D1_USECASE_VERSION;
  repairs: number;
  request: D1UsecaseRequest;
}

export async function loadD1UsecaseWork(project: number, moduleName: string): Promise<{ refusal: string } | { work: D1UsecaseWork }> {
  const snapshot = await readD1Input(project, moduleName);
  if (!snapshot) return { refusal: 'input.json is missing or does not belong to this project. usecases50 wrote nothing.' };
  if (!snapshot.consumersReleased) return { refusal: 'Consumer phases are not released. usecases50 wrote nothing.' };
  const domain = await readDraft(project, moduleName, 'domain30', D1_DOMAIN_VERSION);
  if ('refusal' in domain) return domain;
  const persistence = await readDraft(project, moduleName, 'persistence40', D1_PERSISTENCE_VERSION);
  if ('refusal' in persistence) return persistence;
  const domainBuild = domain.build as D1DomainBuild;
  const persistenceBuild = persistence.build as D1PersistenceBuild;
  if (domainBuild.project !== project || domainBuild.moduleName !== moduleName) {
    return { refusal: 'domain30 draft does not belong to this project. usecases50 wrote nothing.' };
  }
  if (persistenceBuild.project !== project || persistenceBuild.moduleName !== moduleName) {
    return { refusal: 'persistence40 draft does not belong to this project. usecases50 wrote nothing.' };
  }
  const request = await usecaseRequest(project, moduleName, snapshot, domainBuild, persistenceBuild);
  return { work: { schemaVersion: D1_USECASE_VERSION, repairs: 0, request } };
}

export async function readD1UsecaseWork(project: number, moduleName: string): Promise<D1UsecaseWork | null> {
  const text = await readText(workFile(project, moduleName));
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!isWork(parsed) || parsed.request.project !== project || parsed.request.moduleName !== moduleName) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function writeD1UsecaseWork(project: number, work: D1UsecaseWork): Promise<void> {
  await writeJson(workFile(project, work.request.moduleName), work);
}

export function workFile(project: number, moduleName: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1/drafts`,
    shortName: 'usecases50-work',
    extension: '.json',
  };
}

export function attemptFile(project: number, moduleName: string, usecaseId: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1/traces`,
    shortName: `usecases50-${usecaseId}`,
    extension: '.json',
  };
}

export async function writeAttempt(project: number, moduleName: string, attempt: D1AttemptTrace): Promise<void> {
  await writeJson(attemptFile(project, moduleName, attempt.usecaseId), attempt);
}

/** The assembled prompt, written before the model replies. Not an attempt: it has no status. */
export async function writePromptEvidence(project: number, moduleName: string, evidence: D1PromptEvidence): Promise<void> {
  await writeJson(attemptFile(project, moduleName, evidence.usecaseId), { usecaseId: evidence.usecaseId, request: evidence });
}

/** A source finding already closed this worker. A later empty reply must not replace it. */
export async function sourceBlockTrace(project: number, moduleName: string, usecaseId: string): Promise<string | null> {
  const text = await readText(attemptFile(project, moduleName, usecaseId));
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!isAttempt(parsed) || parsed.status !== 'operational') return null;
    if (!parsed.trace.includes('was not sent to the model')) return null;
    return parsed.trace;
  } catch {
    return null;
  }
}

/** A derived attempt has no model reply. Its trace stays when the host closes the worker without a payload. */
export async function derivedTrace(project: number, moduleName: string, usecaseId: string): Promise<string | null> {
  const text = await readText(attemptFile(project, moduleName, usecaseId));
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!isAttempt(parsed) || parsed.status !== 'parsed' || parsed.derived !== true) return null;
    return parsed.trace;
  } catch {
    return null;
  }
}

export async function readPromptEvidence(project: number, moduleName: string, usecaseId: string): Promise<D1PromptEvidence | null> {
  const text = await readText(attemptFile(project, moduleName, usecaseId));
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!isRecord(parsed) || !isRecord(parsed.request)) return null;
    const request = parsed.request;
    if (request.usecaseId !== usecaseId || typeof request.text !== 'string' || typeof request.sha256 !== 'string') return null;
    if (typeof request.bytes !== 'number' || !Array.isArray(request.sourceHashes)) return null;
    return request as unknown as D1PromptEvidence;
  } catch {
    return null;
  }
}

/** Usecase defs the plan marks `preserve`. The commit does not send them. */
export function preservedDefPaths(snapshot: D1InputSnapshot | null): Set<string> {
  return new Set(preservedUsecaseFiles(snapshot).map(file => file.defPath));
}

/**
 * d1_266: a preserved usecase def whose `dependencies` are not the ones the plan gives it now. The def of `activate` was written on 18/11, when AgentDraft was
 * kept outside the module and had no port; AgentDraft is a module table now, and the def still did not name its port, so the port never reached the model
 * (it wrote `findById`, a method the port does not have). The dependencies are derived from the plan, so the def is written again with them; a def whose
 * dependencies, the same sources of its call (`data.calls`), the same `checkedByRequest` and the same MDM plan (`data.mdm.calls`) stays untouched; one that does not pass the schema of today is written again (d1_271).
 */
export async function dependenciesStale(project: number, defPath: string, wanted: readonly string[], wantedCalls: unknown, wantedChecked?: unknown, wantedMdmCalls?: unknown): Promise<boolean> {
  const info = artifactFile(project, defPath);
  const text = info ? await readText(info) : null;
  if (!text) return false;
  // d1_271: a def written in a format of an earlier generator (`data.ports` on the usecases of agendaClinica and comandaRestaurante) does not pass the schema
  // of today and the finalize80 refuses it. The plan builds the def again in the format of today; one that passes is left as it is.
  const parsed = parseDefinitionSource(text);
  const definition = 'definition' in parsed ? readDefinition(parsed.definition) : null;
  if (!definition || 'issues' in definition) return true;
  const have = new Set(definition.dependencies);
  // d1_269: the sources of the call fields are part of what the plan gives the def now: a def written before them is written again with them.
  if (JSON.stringify(definition.data.calls ?? null) !== JSON.stringify(wantedCalls ?? null)) return true;
  // d1_423 s1b: the reference the route checks is part of what the plan gives the def now: a def written without it (or with another) is written again.
  if (JSON.stringify(definition.data.checkedByRequest ?? null) !== JSON.stringify(wantedChecked ?? null)) return true;
  // d1_448 s1b: the MDM plan is part of what the plan gives the def now. A preserved def (L4 done) written without it, or with another, is written again.
  const haveMdm = isRecord(definition.data.mdm) ? definition.data.mdm.calls ?? null : null;
  if (JSON.stringify(haveMdm) !== JSON.stringify(wantedMdmCalls ?? null)) return true;
  return wanted.length !== have.size || wanted.some(path => !have.has(path));
}

/** Usecase ids the plan marks `preserve`. */
export function preservedUsecaseIds(snapshot: D1InputSnapshot | null): Set<string> {
  return new Set(preservedUsecaseFiles(snapshot).map(file => file.identity));
}

/** Emit paths are `_project_/l1/...`; the plan stores `l1/...`. */
function logicalDefPath(defPath: string): string {
  const at = defPath.indexOf('/l1/');
  return at >= 0 ? defPath.slice(at + 1) : defPath;
}

function preservedUsecaseFiles(snapshot: D1InputSnapshot | null): D1InputSnapshot['files'] {
  return (snapshot?.files || []).filter(file => file.artifactType === 'usecase' && file.action === 'preserve');
}

export async function readAttempts(project: number, moduleName: string, usecaseIds: readonly string[]): Promise<D1AttemptTrace[]> {
  const out: D1AttemptTrace[] = [];
  for (const usecaseId of usecaseIds) {
    const text = await readText(attemptFile(project, moduleName, usecaseId));
    if (!text) continue;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (isAttempt(parsed) && parsed.usecaseId === usecaseId) out.push(parsed);
    } catch {
      /* a broken trace is the same as a missing one */
    }
  }
  return out;
}

export async function commitD1Usecases(project: number, build: D1UsecaseBuild): Promise<{ written: string[]; run?: D1StepRun; issues: string[] }> {
  const draftInfo = draftFile(project, build.moduleName, 'usecases50');
  const draftText = `${JSON.stringify(build, null, 2)}\n`;
  const currentDraft = await readText(draftInfo);
  if (currentDraft !== draftText) await writeJson(draftInfo, build);
  if (build.emit.length === 0) {
    if (!build.ok) return { written: [], issues: build.problems.filter(problem => problem.severity === 'error').map(problem => problem.message) };
    return { written: [], issues: [] };
  }
  const snapshot = await readD1Input(project, build.moduleName);
  const preserved = preservedDefPaths(snapshot);
  const writable: D1UsecaseBuild['emit'] = [];
  for (const part of build.emit) {
    const defPath = part.pipeline[0]?.defPath || '';
    if (!preserved.has(logicalDefPath(defPath)) || await dependenciesStale(project, defPath, part.definition.dependencies, (part.definition.data as { calls?: unknown }).calls, (part.definition.data as { checkedByRequest?: unknown }).checkedByRequest, (part.definition.data as { mdm?: { calls?: unknown } }).mdm?.calls)) writable.push(part);
  }
  const rendered = writable.length > 0 ? renderParts(project, writable) : { parts: [], issues: [] };
  if (rendered.issues.length > 0) return { written: [], issues: rendered.issues };
  const committed = await commitD1Unit({
    project,
    moduleName: build.moduleName,
    step: 'usecases50',
    unitId: 'usecases50',
    draftText,
    parts: rendered.parts,
  });
  return { written: committed.written, run: stepRunOf(committed), issues: committed.issues };
}

/**
 * d1_254 (brake): no usecase def is deleted, neither the L4's `removed` nor an `unplanned` one. The `removed` that input20 reads may still be used by a
 * contract route (agents: listAgent, listAgentBehavior, listAgentDraft, listOrganizationUser); until the planner says who writes `removed` and why, the D1
 * only inventories it.
 */

function renderParts(
  project: number,
  emit: readonly { definition: Parameters<typeof renderDefinition>[0]; pipeline: { defPath: string; outputPath: string }[] }[],
): { parts: D1UnitPart[]; issues: string[] } {
  const parts: D1UnitPart[] = [];
  const issues: string[] = [];
  for (const part of emit) {
    const rendered = renderDefinition(part.definition, part.pipeline[0]?.defPath || '');
    if ('issues' in rendered) {
      issues.push(...rendered.issues);
      continue;
    }
    const defPath = part.pipeline[0]?.defPath || '';
    if (!artifactFile(project, defPath)) {
      issues.push(`defPath is not a file this agent can write: ${defPath}.`);
      continue;
    }
    parts.push({ defPath, source: rendered.source, outputTs: [part.pipeline[0]?.outputPath || ''].filter(Boolean) });
  }
  return { parts, issues };
}

export function plansFromAttempts(attempts: readonly D1AttemptTrace[]): D1UsecasePlanInput[] {
  return attempts.map(attempt => ({
    usecaseId: attempt.usecaseId,
    steps: attempt.status === 'parsed' && Array.isArray(attempt.reply) ? attempt.reply as D1UsecasePlanInput['steps'] : [],
    operational: attempt.status === 'operational',
    trace: attempt.trace,
  }));
}

export function buildFromWork(work: D1UsecaseWork, attempts: readonly D1AttemptTrace[], llmCalls: number): D1UsecaseBuild {
  return buildD1Usecases({ ...work.request, plans: plansFromAttempts(attempts), llmCalls });
}

/**
 * Defs of units that parsed stay. Each identified unit is one error on its
 * usecase id and has no definition. `ok` stays false.
 */
export function holdUnresolvedBuild(
  work: D1UsecaseWork,
  attempts: readonly D1AttemptTrace[],
  identified: readonly { usecaseId: string; code: string; trace: string }[],
  llmCalls: number,
): D1UsecaseBuild {
  const blocked = new Set(identified.map(item => item.usecaseId));
  const good = buildD1Usecases({
    ...work.request,
    usecases: work.request.usecases.filter(usecase => !blocked.has(usecase.usecaseId)),
    plans: plansFromAttempts(attempts.filter(item => item.status === 'parsed' && !blocked.has(item.usecaseId))),
    llmCalls,
  });
  const unresolved: D1UsecaseItem[] = work.request.usecases.filter(usecase => blocked.has(usecase.usecaseId)).map(usecase => ({
    usecaseId: usecase.usecaseId,
    entityId: usecase.entity,
    operation: usecase.operation,
    defPath: usecase.defPath,
    routes: [...usecase.routes],
    trustedContext: 'ctx',
    mdm: null,
    transactionBoundary: null,
    steps: [],
    definition: null,
  }));
  const problems: D1UsecaseProblem[] = [
    ...good.problems.filter(problem => !blocked.has(problem.path)),
    ...identified.map(item => ({
      severity: 'error' as const,
      code: item.code,
      path: item.usecaseId,
      message: `Usecase ${item.usecaseId} is unresolved. ${item.trace}`.replace(/\s+/g, ' ').trim(),
    })),
  ];
  problems.sort((left, right) => problemKey(left).localeCompare(problemKey(right)));
  const usecases = [...good.usecases, ...unresolved].sort((left, right) => left.usecaseId.localeCompare(right.usecaseId));
  return {
    ...good,
    llmCalls,
    ok: false,
    usecases,
    problems,
    emit: good.ok ? good.emit : [],
  };
}

function problemKey(problem: D1UsecaseProblem): string {
  return `${problem.path}\u0000${problem.code}\u0000${problem.message}`;
}

/**
 * d1_446 s1c. The mapped person id when every route of the usecase that became a request
 * marks this role by the same field. A held arrival stays on `usecase.routes` and is absent
 * from `requests`, so it does not count. A screen route that did become a request still counts
 * and turns the key off. A usecase whose routes are all held has no key.
 */
export function arrivalRoleKeyOf(
  usecase: { entity: string; routes: readonly string[] },
  requests: D1InputSnapshot['selection']['requests'],
): { arrivalRoleKey: string } | Record<string, never> {
  const left = new Set(requests.map(request => request.route));
  const released = usecase.routes.filter(route => left.has(route));
  if (!released.length) return {};
  const counting = new Set(released);
  const fromRoute = new Map<string, string>();
  for (const request of requests) {
    if (!counting.has(request.route) || !request.consumes) continue;
    for (const upsert of request.upserts ?? []) {
      if (upsert.entityId !== usecase.entity || upsert.keyKind !== 'mdmId' || !upsert.keyFrom) continue;
      const prior = fromRoute.get(request.route);
      if (prior && prior !== upsert.keyFrom) return {};
      fromRoute.set(request.route, upsert.keyFrom);
    }
  }
  if (!released.every(route => fromRoute.has(route))) return {};
  const keys = new Set(released.map(route => fromRoute.get(route)));
  if (keys.size !== 1) return {};
  return { arrivalRoleKey: [...keys][0] ?? '' };
}

async function usecaseRequest(
  project: number,
  moduleName: string,
  snapshot: D1InputSnapshot,
  domain: D1DomainBuild,
  persistence: D1PersistenceBuild,
): Promise<D1UsecaseRequest> {
  const entityIds = [...new Set([
    ...domain.entities.map(entity => entity.entityId),
    ...snapshot.selection.entities,
  ])];
  const bundle = await loadVerifiedSources(project, moduleName, snapshot, entityIds);
  const entities: D1UsecaseEntity[] = domain.entities.map(plan => {
    const answers = snapshot.selection.derivedReads?.[plan.entityId];
    // d1_424 s2: what resolve25 answered of how the panel is computed, and the entities that compute the derived fields it uses.
    const answered = answers ? { answers, derivedFieldSources: derivedFieldSourcesOf(answers, entityId => bundle.bodies[entityId] ?? null, snapshot.selection.requestSources) } : undefined;
    return entityView(plan, bundle.bodies[plan.entityId] ?? null, snapshot.selection.derivedSources?.[plan.entityId] ?? [], answered);
  });
  const usecases: D1UsecaseSelection[] = snapshot.selection.usecases.map(usecase => ({
    usecaseId: usecase.usecaseId,
    entity: usecase.entity,
    operation: usecase.operation,
    ...(usecase.operation === 'transition' ? { transitionRef: usecase.transitionRef || '' } : {}),
    ...(usecase.operation === 'update' && usecase.arrivalTransitions?.length ? { arrivalTransitions: [...usecase.arrivalTransitions] } : {}),
    ...(usecase.operation === 'update' && usecase.arrivalTransitions?.length && usecase.stateFrom ? { stateFrom: usecase.stateFrom } : {}),
    ...(usecase.callInputs?.length ? { callInputs: usecase.callInputs.map(item => ({ ...item, from: { ...item.from } })) } : {}),
    ...(usecase.pluginsUnavailable?.length ? { pluginsUnavailable: usecase.pluginsUnavailable.map(item => ({ pluginId: item.pluginId, steps: [...item.steps] })) } : {}),
    ...affectsField(bundle.journeys, usecase),
    routes: [...usecase.routes],
    defPath: snapshot.files.find(file => file.artifactType === 'usecase' && file.identity === usecase.usecaseId)?.defPath
      || `l1/${moduleName}/layer_2_application/usecases/${usecase.usecaseId}.defs.ts`,
    ...arrivalRoleKeyOf(usecase, snapshot.selection.requests),
  }));
  const ports = persistence.ports.map(port => ({
    portId: port.portId,
    entityId: port.entityId,
    defPath: port.defPath,
    methods: port.methods.map(method => method.name),
    signatures: port.methods.map(method => ({
      name: method.name,
      params: [...method.params],
      returns: method.returns,
    })),
  }));
  const contexts = buildUsecaseContexts({ moduleName, usecases, entities, ports, bundle });
  // d1_423 s1: the reference a route checks goes marked on the write usecase. Read from the selection, the entity bodies and the route inputs of the contexts.
  const checked = snapshot.selection.usecases;
  const routeInputs = new Map<string, string>();
  for (const definition of readContractV2(Object.fromEntries(bundle.contracts.map(contract => [contract.pageId, contract.source]))).values()) {
    for (const row of definition.routes) routeInputs.set(row.route, row.input);
  }
  for (const target of usecases) {
    const marks = checkedByRequestOf({
      usecase: checked.find(item => item.usecaseId === target.usecaseId)!,
      usecases: checked,
      requests: snapshot.selection.requests,
      bodyOf: entityId => bundle.bodies[entityId] ?? null,
      routeInput: route => {
        const input = routeInputs.get(route);
        return input === undefined ? null : inputNamesOf(input);
      },
    });
    if (marks.length) target.checkedByRequest = marks;
  }
  return {
    project,
    moduleName,
    usecases,
    ports,
    entities,
    moduleRules: bundle.moduleRuleText ? Object.keys(bundle.moduleRuleText).sort() : [],
    outbound: bundle.outbound,
    contracts: bundle.contracts,
    contexts,
    childWriters: bundle.childWriters,
    ...(snapshot.selection.fieldOrigins ? { fieldOrigins: snapshot.selection.fieldOrigins } : {}),
    ...(snapshot.selection.mdmArguments ? { mdmArguments: snapshot.selection.mdmArguments } : {}),
    sourceFindings: bundle.findings,
    sourceHashes: bundle.hashes,
    files: bundle.files,
    plans: [],
    llmCalls: 0,
  };
}

function entityView(plan: D1DomainBuild['entities'][number], body: unknown | null, derivedSources: readonly string[], answered?: DerivedAnswered): D1UsecaseEntity {
  const data = plan.definition && isRecord(plan.definition.data) ? plan.definition.data : {};
  const fields = Array.isArray(data.fields) ? data.fields.flatMap(field => {
    if (!isRecord(field) || typeof field.name !== 'string' || typeof field.type !== 'string') return [];
    return [{ name: field.name, type: field.type, derived: field.derived === true }];
  }) : [];
  const lifecycle = isRecord(data.lifecycle) ? data.lifecycle : {};
  const fromSource = ontologyTransitions(body);
  const transitions = Array.isArray(lifecycle.transitions) ? lifecycle.transitions.flatMap(item => {
    if (!isRecord(item) || typeof item.transitionId !== 'string') return [];
    const source = fromSource.find(entry => entry.transitionId === item.transitionId);
    return [{
      transitionId: item.transitionId,
      from: source?.from.length ? source.from : stringList(item.from),
      to: source?.to || (typeof item.to === 'string' ? item.to : ''),
      by: source?.by.length ? source.by : stringList(item.by),
      ruleRefs: source?.ruleRefs.length ? source.ruleRefs : stringList(item.ruleRefs),
      payload: source?.payload || [],
      description: source?.description || '',
    }];
  }) : [];
  return {
    entityId: plan.entityId,
    storageTarget: plan.storageTarget,
    defPath: plan.defPath,
    namespace: namespaceOf(body),
    fields,
    transitions,
    rules: (plan.rules || []).map(rule => ({ ruleId: rule.ruleId, owner: rule.owner, source: rule.source })),
    uniqueKeys: plan.uniqueKeys.map(key => [...key]),
    enumerations: (plan.enumerations || []).map(item => ({ path: item.path, values: [...item.values] })),
    capabilities: capabilityNames(body),
    platformFields: platformFieldPaths(body),
    ...relationshipFields(body),
    ...derivedReadFields(body, derivedSources, answered),
  };
}

function relationshipFields(body: unknown | null): { relationships?: ReturnType<typeof l4Relationships>; fieldRefs?: Record<string, string[]> } {
  const relationships = l4Relationships(body);
  const fieldRefs = l4FieldRefs(body);
  if (!relationships.length && !Object.keys(fieldRefs).length) return {};
  return {
    ...(relationships.length ? { relationships } : {}),
    ...(Object.keys(fieldRefs).length ? { fieldRefs } : {}),
  };
}

/** d1_424 s2: the answers of resolve25 on how a panel is computed, and the sources of the derived fields they use. */
interface DerivedAnswered {
  answers: D1DerivedReadAnswers;
  derivedFieldSources: readonly string[];
}

function derivedReadFields(
  body: unknown | null,
  derivedSources: readonly string[],
  answered?: DerivedAnswered,
): { derivedRead: D1UsecaseEntity['derivedRead']; derivedReadProblems: string[] } | Record<string, never> {
  const read = derivedReadOf(body, derivedSources, answered);
  if (!read) return {};
  return { derivedRead: read.derivedRead, derivedReadProblems: read.problems };
}

async function readDraft(
  project: number,
  moduleName: string,
  step: 'domain30' | 'persistence40',
  version: string,
): Promise<{ refusal: string } | { build: unknown }> {
  const text = await readText(draftFile(project, moduleName, step));
  if (!text) return { refusal: `${step} draft is missing. usecases50 wrote nothing.` };
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!isRecord(parsed) || parsed.schemaVersion !== version) {
      return { refusal: `${step} draft did not parse. usecases50 wrote nothing.` };
    }
    return { build: parsed };
  } catch {
    return { refusal: `${step} draft did not parse. usecases50 wrote nothing.` };
  }
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function isWork(value: unknown): value is D1UsecaseWork {
  return isRecord(value) && isRecord(value.request) && typeof value.request.project === 'number' && Array.isArray(value.request.usecases);
}

function isAttempt(value: unknown): value is D1AttemptTrace {
  return isRecord(value)
    && typeof value.usecaseId === 'string'
    && (value.status === 'parsed' || value.status === 'repairable' || value.status === 'operational')
    && typeof value.trace === 'string';
}

/** d1_433: the `affects` of the L4 step of the operation, for a create. Nothing for any other operation or when no step says it. */
export function affectsField(journeys: Parameters<typeof affectsOfOperation>[0], usecase: { entity: string; operation: string; transitionRef?: string }): { affects?: string[] } {
  // Only a create: the record a step adds with the new entity. An update or a transition of the entity is a step the route of that step writes for (d1_291).
  if (usecase.operation !== 'create') return {};
  const affects = affectsOfOperation(journeys, usecase.entity, usecase.operation, usecase.transitionRef || '');
  return affects.length ? { affects } : {};
}
