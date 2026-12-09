/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/gate.ts" enhancement="_blank"/>

import {
  definitionIssues,
  isRecord,
  pendingDefinition,
  type D1Definition,
} from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import {
  futureOutputPath,
  pipelineId,
  qualifyDefPath,
  skillPaths,
  type D1PipelineItem,
  outboundOnKeys,
} from '/_102021_/l2/agentDefsL1/helpers/d1Refs.js';
import { renderDefinition, stampDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { readContractAst } from '/_102021_/l2/agentDefsL1/steps/usecases50/contractsAst.js';
import { readContractV2 } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { inputNamesOf, inputRootFields } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { declaredFieldsFor, domainSignature, mdmInputFields, preconditionsFor } from '/_102021_/l2/agentDefsL1/steps/usecases50/context.js';
import { enforcedRuleIds, rulePlanForUsecase } from '/_102021_/l2/agentDefsL1/steps/usecases50/rulePlan.js';
import { readUsecaseFidelity } from '/_102021_/l2/agentDefsL1/steps/usecases50/fidelity.js';
import { capabilityApplies, bindMdm, chosesUsersOnly, mdmContactOwnerProblems, mdmForOperation, isForeignMdmPatchKey, type MdmInputField } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import { entitySubtype } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';
import { entityPath } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { childrenFor, originsFor, type D1FieldOrigin } from '/_102021_/l2/agentDefsL1/steps/usecases50/origins.js';
import type { D1DerivedRead } from '/_102021_/l2/agentDefsL1/steps/usecases50/derivedRead.js';
import type { D1CallInput } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import {
  D1_USECASE_VERSION,
  ENUMERATION_REASON,
  ENUMERATION_SOURCE,
  type D1UsecaseBuild,
  type D1UsecaseEntity,
  type D1UsecaseEnumeration,
  type D1UsecaseItem,
  type D1UsecasePort,
  type D1MdmArgument,
  type D1MdmPlannedCall,
  type D1UsecaseMdm,
  type D1UsecaseNormalization,
  type D1UsecasePlanInput,
  type D1UsecaseProblem,
  type D1RulePlanRow,
  type D1UsecaseRequest,
  transitionRefOf,
  type D1UsecaseSelection,
} from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';
interface ProjectionField {
  name: string;
  /** Absent when the routes that declare this name do not agree on one type. */
  type?: string;
  fieldRef?: string;
}

/**
 * One deterministic pass from the selection, the domain draft and the ports.
 * The model does not order steps.
 */
export function buildD1Usecases(request: D1UsecaseRequest): D1UsecaseBuild {
  const problems: D1UsecaseProblem[] = [];
  const normalizations: D1UsecaseNormalization[] = [];

  const enumerations = unconsumedEnumerations(request);
  const seen = new Set<string>();
  const items: D1UsecaseItem[] = [];

  for (const usecase of request.usecases) {
    if (seen.has(usecase.usecaseId)) {
      error(problems, 'DUPLICATE_USECASE', usecase.usecaseId, `Usecase ${usecase.usecaseId} is selected more than once.`);
      continue;
    }
    seen.add(usecase.usecaseId);
    items.push(planUsecase(request, usecase, problems, normalizations));
  }

  const ok = !problems.some(problem => problem.severity === 'error');
  const emit = ok ? emitItems(request, items, problems) : [];
  const stillOk = ok && !problems.some(problem => problem.severity === 'error');
  return finish(request, stillOk, enumerations, items, problems, normalizations, stillOk ? emit : []);
}

function planUsecase(
  request: D1UsecaseRequest,
  usecase: D1UsecaseSelection,
  problems: D1UsecaseProblem[],
  normalizations: D1UsecaseNormalization[],
): D1UsecaseItem {
  const path = usecase.usecaseId;
  const entity = request.entities.find(item => item.entityId === usecase.entity);
  const blank: D1UsecaseItem = {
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
  };
  if (!entity) {
    error(problems, 'ENTITY_MISSING', path, `Usecase ${path} names ${usecase.entity}, which is not in the domain draft.`);
    return blank;
  }
  const sourcePayload = usecase.operation === 'transition'
    ? [...(entity.transitions.find(item => item.transitionId === transitionRefOf(usecase))?.payload || [])]
    : [];
  const signed = domainSignature(entity, usecase.operation, sourcePayload);
  // d1_259 s1c: an arrival that updates an entity with a lifecycle writes the state only through one of its process transitions. The usecase
  // def lists them (from, to, rules) and its input does not offer the state field: no arrival sets the state directly.
  const arrival = arrivalTransitionsOf(entity, usecase, path, problems);
  const input = arrival.transitions.length ? signed.input.filter(field => field.name !== arrival.stateField) : signed.input;
  noteRequiredNotes(entity, usecase, input, path, problems);
  const decided = decideRules(request, entity, usecase);
  const rulesApplied = appliedRuleIds(decided.plan);
  const effects = resolveEffects(request, entity, usecase);
  const mdm = resolveMdm(request, entity, usecase, input, signed.output, path, problems);
  if (problems.some(problem => problem.severity === 'error' && problem.path === path)) {
    return { ...blank, mdm };
  }
  const derivedRead = readDerived(request, entity, usecase, path, problems);
  if (derivedRead === 'refused') return { ...blank, mdm };
  // d1_413 s3b: the system fills the field on create. An update or a transition keeps the stored value.
  const origins = usecase.operation === 'create'
    ? originsFor(entity.entityId, request.fieldOrigins, entity.relationships ?? [])
    : [];
  const withResolve = mergeResolveCalls(request, usecase, entity, mdm, origins);
  if (withResolve) {
    for (const message of mdmContactOwnerProblems(withResolve.calls)) {
      error(problems, 'MDM_CONTACT_CHANNEL_AS_PERSON', path, message);
    }
  }
  const children = childrenFor(entity.entityId, usecase.operation, request.childWriters, entity.relationships ?? []);

  const integrationPath = `l4/${request.moduleName}/integration.defs.ts`;
  const transitionRef = transitionRefOf(usecase);
  const data = {
    usecaseId: usecase.usecaseId,
    entityId: entity.entityId,
    operation: usecase.operation,
    rulesApplied,
    effects: effects.map(eventId => ({ eventId, path: integrationPath, symbol: eventId })),
    ...(transitionRef ? { transitionRef } : {}),
    ...(arrival.transitions.length ? { arrivalTransitions: arrival.transitions } : {}),
    // d1_272: the field of the message that names the state: the materializer tells the usecase to choose the transition by it.
    ...(arrival.transitions.length && usecase.stateFrom ? { stateFrom: usecase.stateFrom } : {}),
    ...(usecase.callInputs?.length ? { calls: callsOf(usecase.callInputs) } : {}),
    // d1_423: the reference the route checks (the route reads the list of the target and receives the field).
    ...(usecase.checkedByRequest?.length ? { checkedByRequest: usecase.checkedByRequest } : {}),
    // d1_426: a plugin of the L4 the platform does not implement: the operation refuses the part that needs it.
    ...(usecase.pluginsUnavailable?.length ? { pluginsUnavailable: usecase.pluginsUnavailable } : {}),
    ...(withResolve ? { mdm: storedMdm(withResolve) } : {}),
    ...(derivedRead ? { derivedRead } : {}),
    ...(origins.length ? { origins } : {}),
    ...(children.length ? { children } : {}),
    ...writesOf(entity.entityId, usecase.affects, children),
  };
  const definition = pendingDefinition('usecase', usecase.usecaseId, request.moduleName, data);
  const issues = definitionIssues(definition);
  if (issues.length) {
    error(problems, 'DEFINITION', path, issues[0]);
    return { ...blank, mdm };
  }
  return { ...blank, mdm, definition };
}

/**
 * d1_433: what a write usecase records: its own entity, the entities the L4 step of the operation lists in `affects`, and the children of today (`children`). Written only when the step adds a record
 * the children do not already name: a def without `writes` records its entity and its `children` and nothing else.
 */
function writesOf(entityId: string, affects: readonly string[] | undefined, children: ReadonlyArray<{ childId: string }>): { writes?: string[] } {
  const named = new Set([entityId, ...children.map(child => child.childId)]);
  const extra = (affects ?? []).filter(id => !named.has(id));
  if (!extra.length) return {};
  return { writes: [...new Set([entityId, ...(affects ?? []), ...children.map(child => child.childId)])] };
}

/**
 * d1_259 s1c: what an `update` a `serve` arrival calls carries of the lifecycle: for each listed transition its id, where it starts, where it leads
 * and its rules, and the field that holds the state (the enum field whose values are the states of the transitions). A transition the entity does
 * not have, or one that a person makes (`by` not empty), is a review and is left out of the list (d1_396 s5): the arrival applies process moves only.
 */
export function arrivalTransitionsOf(
  entity: D1UsecaseEntity,
  usecase: D1UsecaseSelection,
  path: string,
  problems: D1UsecaseProblem[],
): { transitions: Array<{ transitionId: string; from: string[]; to: string; ruleRefs: string[] }>; stateField: string } {
  const listed = usecase.operation === 'update' ? usecase.arrivalTransitions ?? [] : [];
  const out: Array<{ transitionId: string; from: string[]; to: string; ruleRefs: string[] }> = [];
  for (const transitionId of listed) {
    const transition = entity.transitions.find(item => item.transitionId === transitionId);
    if (!transition) {
      review(problems, 'ARRIVAL_TRANSITION_UNKNOWN', path, `Usecase ${path} lists transition ${transitionId}, which is not in the ${entity.entityId} lifecycle.`);
      continue;
    }
    if (transition.by.length > 0) {
      review(problems, 'ARRIVAL_TRANSITION_BY_PERSON', path, `Transition ${transitionId} of ${entity.entityId} is made by ${transition.by.join(', ')}: an arrival applies only the moves no person makes (by: []).`);
      continue;
    }
    out.push({ transitionId, from: [...transition.from], to: transition.to, ruleRefs: [...transition.ruleRefs] });
  }
  const states = new Set(entity.transitions.flatMap(item => [...item.from, item.to]));
  const stateEnum = entity.enumerations.find(item => states.size > 0 && [...states].every(state => item.values.includes(state)));
  return { transitions: out, stateField: stateEnum?.path ?? '' };
}

function noteUnparsedContracts(request: D1UsecaseRequest, problems: D1UsecaseProblem[]): void {
  const seen = new Set<string>();
  for (const contract of request.contracts) {
    const key = contract.path || contract.pageId;
    if (!contract.source || seen.has(key)) continue;
    seen.add(key);
    const fileName = contract.path || `${contract.pageId}.defs.ts`;
    const ast = readContractAst(contract.source, fileName);
    for (const detail of ast.unparsed) error(problems, 'CONTRACT_UNPARSED', fileName, detail);
  }
}

function noteRequiredNotes(
  entity: D1UsecaseEntity,
  usecase: D1UsecaseSelection,
  input: ProjectionField[],
  path: string,
  problems: D1UsecaseProblem[],
): void {
  if (usecase.operation !== 'transition') return;
  const transition = entity.transitions.find(item => item.transitionId === transitionRefOf(usecase));
  for (const ruleId of transition?.ruleRefs || []) {
    const leaf = requiredLeaf(ruleId);
    if (!leaf) continue;
    const field = entity.fields.find(item => item.name === leaf || item.name.endsWith(`.${leaf}`));
    if (!field) continue;
    const supplied = input.some(item => item.name === leaf || item.fieldRef === `${entity.entityId}.${field.name}`);
    if (!supplied) {
      review(problems, 'NOTE_WITHOUT_INPUT', path, `Rule ${ruleId} requires ${field.name}, and the operation input does not supply it.`);
    }
  }
}

/** The chosen sources of a usecase, grouped by call, in the order of the plan (d1_269). */
function callsOf(inputs: readonly D1CallInput[]): Array<{ call: string; input: Array<{ field: string; from: D1CallInput['from'] }> }> {
  const out: Array<{ call: string; input: Array<{ field: string; from: D1CallInput['from'] }> }> = [];
  for (const item of inputs) {
    const row = out.find(entry => entry.call === item.call) ?? (out[out.push({ call: item.call, input: [] }) - 1]);
    row.input.push({ field: item.field, from: item.from });
  }
  return out;
}

function decideRules(
  request: D1UsecaseRequest,
  entity: D1UsecaseEntity,
  usecase: D1UsecaseSelection,
): { rules: string[]; plan: D1RulePlanRow[] } {
  const plan = rulePlanForUsecase({
    moduleName: request.moduleName,
    entityId: entity.entityId,
    usecaseId: usecase.usecaseId,
    operation: usecase.operation,
    transitionRef: transitionRefOf(usecase),
    ...(usecase.operation === 'update' && usecase.arrivalTransitions?.length ? { arrivalTransitions: usecase.arrivalTransitions } : {}),
    files: request.files,
    entity: {
      rules: entity.rules,
      transitions: entity.transitions.map(item => ({
        transitionId: item.transitionId,
        by: item.by,
        ruleRefs: item.ruleRefs,
        payload: item.payload || [],
      })),
      uniqueKeys: entity.uniqueKeys,
      capabilities: entity.capabilities,
      namespace: entity.namespace,
      storageTarget: entity.storageTarget,
      platformFields: entity.platformFields,
    },
    routes: [],
  });
  return { rules: enforcedRuleIds(plan), plan };
}

/** Local enforced ids, then pending RULE_UNBOUND ids. The plan itself is not stored. */
function appliedRuleIds(plan: readonly D1RulePlanRow[]): string[] {
  const applied = enforcedRuleIds(plan);
  for (const row of plan) {
    if (row.enforcement !== 'pending' || row.gap !== 'RULE_UNBOUND' || !row.ruleId) continue;
    if (!applied.includes(row.ruleId)) applied.push(row.ruleId);
  }
  return applied;
}

function resolveEffects(
  request: D1UsecaseRequest,
  entity: D1UsecaseEntity,
  usecase: D1UsecaseSelection,
): string[] {
  const keys = outboundOnKeys(entity.entityId, { usecaseId: usecase.usecaseId, operation: usecase.operation, transitionRef: transitionRefOf(usecase) });
  return request.outbound.filter(event => keys.includes(event.on)).map(event => event.eventId);
}

const routeInputsOf = new WeakMap<D1UsecaseRequest, Map<string, string[]>>();

/** The top-level names of the input of each route of the contract bundle of the request. */
function routeInputNames(request: D1UsecaseRequest, route: string): string[] {
  let map = routeInputsOf.get(request);
  if (!map) {
    map = new Map();
    const sources = Object.fromEntries(request.contracts.map(contract => [contract.pageId, contract.source]));
    for (const definition of readContractV2(sources).values()) {
      for (const row of definition.routes) map.set(row.route, inputNamesOf(row.input));
    }
    routeInputsOf.set(request, map);
  }
  return map.get(route) ?? [];
}

const BOUND_BY_NAME = new Set(['name', 'docType', 'docId', 'countryCode', 'contacts']);

/** Root fields of a create route that registers the person by name. Empty when the route has no such signal, or when it already brings the fk. */
function identificationInput(
  request: D1UsecaseRequest,
  usecase: D1UsecaseSelection,
  entity: D1UsecaseEntity,
  field: string,
): MdmInputField[] {
  const relIds = (entity.relationships ?? [])
    .filter(rel => (entity.fieldRefs?.[field] ?? []).includes(rel.to))
    .map(rel => rel.id);
  const identifying = usecase.routes
    .map(route => routeRootFields(request, route))
    .filter(fields => fields.some(item => item.name === 'name') && fields.some(item => item.name === 'countryCode'));
  if (!identifying.length) return [];
  if (identifying.some(fields => fields.some(item => item.name === field || relIds.includes(item.name)))) return [];
  const byName = new Map<string, MdmInputField>();
  for (const fields of identifying) {
    for (const item of fields) {
      if (!BOUND_BY_NAME.has(item.name)) continue;
      const prev = byName.get(item.name);
      byName.set(item.name, {
        path: item.name,
        optional: prev ? prev.optional && item.optional : item.optional,
        writePrecondition: false,
      });
    }
  }
  return [...byName.values()];
}

function routeRootFields(request: D1UsecaseRequest, route: string): Array<{ name: string; optional: boolean }> {
  const sources = Object.fromEntries(request.contracts.map(contract => [contract.pageId, contract.source]));
  for (const definition of readContractV2(sources).values()) {
    const row = definition.routes.find(item => item.route === route);
    if (row) return inputRootFields(row.input);
  }
  return [];
}

/**
 * d1_437: the `create` of a role that people are chosen into reads the person by the `id` the route chose. The signature of the domain has no `id` on a create (the platform gives it), so the `id` enters the
 * input here when a route that calls the usecase brings it. A route that brings none leaves the gap of d1_435 as it was.
 */
function withChosenId(request: D1UsecaseRequest, entity: D1UsecaseEntity, usecase: D1UsecaseSelection, input: readonly { name: string }[]): readonly { name: string }[] {
  if (usecase.operation !== 'create' || !chosesUsersOnly(entity.capabilities || []) || input.some(field => field.name === 'id')) return input;
  return usecase.routes.some(route => routeInputNames(request, route).includes('id')) ? [{ name: 'id' }, ...input] : input;
}

function resolveMdm(
  request: D1UsecaseRequest,
  entity: D1UsecaseEntity,
  usecase: D1UsecaseSelection,
  input: readonly { name: string }[],
  output: readonly { name: string }[],
  path: string,
  problems: D1UsecaseProblem[],
): D1UsecaseMdm | null {
  if (entity.storageTarget !== 'mdm') return null;
  if (!entity.namespace) {
    error(problems, 'MDM_NAMESPACE', path, `MDM role ${entity.entityId} names no namespace.`);
    return null;
  }
  const selected = (entity.capabilities || []).filter(name => capabilityApplies(name, usecase.operation));
  const withArrivalKey = usecase.arrivalRoleKey && !input.some(field => field.name === usecase.arrivalRoleKey)
    ? [...input, { name: usecase.arrivalRoleKey }]
    : input;
  const read = mdmInputFields(
    withChosenId(request, entity, usecase, withArrivalKey),
    preconditionsFor(request.files, request.moduleName, entity.entityId, entity.fields),
    declaredFieldsFor(request.files, request.moduleName, entity.entityId, entity.fields),
  );
  const bound = mdmForOperation({
    entityId: entity.entityId,
    namespace: entity.namespace,
    capabilities: entity.capabilities || [],
    selected,
    platformFields: entity.platformFields || [],
    inputFields: read.fields,
    outputFields: output.map(field => ({ path: field.name })),
    contractUnread: read.unread.join('; '),
    operation: usecase.operation,
    ...(usecase.arrivalRoleKey ? { arrivalRoleKey: usecase.arrivalRoleKey } : {}),
    ...(usecase.arrivalRoleKey === 'mdmId' ? roleSubtypeArg(request, entity.entityId) : {}),
    ...choiceArg(usecase, request),
  });
  // d1_435: a create that gives the role to a chosen user binds calls with no capability `capabilityApplies` names: it is no missing capability.
  if (!selected.length && !bound.calls.length) {
    error(problems, 'MDM_CAPABILITY_MISSING', path, `MDM role ${entity.entityId} has no capability for operation ${usecase.operation}. No call was invented.`);
  }
  for (const gap of bound.gaps) {
    error(problems, gap.code, path, gap.evidence);
  }
  for (const message of mdmContactOwnerProblems(bound.calls)) {
    error(problems, 'MDM_CONTACT_CHANNEL_AS_PERSON', path, message);
  }
  for (const call of bound.calls) {
    for (const arg of call.arguments) {
      if (arg.role !== 'patch' || arg.value) continue;
      if (isForeignMdmPatchKey(entity.namespace, arg.name)) {
        error(problems, 'MDM_NAMESPACE', path, `Patch key ${arg.name} is not the namespace ${entity.namespace}.`);
      }
    }
  }
  return bound;
}

function requiredLeaf(ruleId: string): string {
  if (!ruleId.endsWith('Required')) return '';
  return ruleId.slice(0, -'Required'.length);
}

function ruleSourcePath(
  request: D1UsecaseRequest,
  entity: D1UsecaseEntity,
  usecaseId: string,
  ruleId: string,
): string {
  const placed = entity.rules.find(rule => rule.ruleId === ruleId);
  if (placed?.source) return placed.source;
  const cited = request.contexts?.find(item => item.usecaseId === usecaseId)?.rules.find(rule => rule.ruleId === ruleId);
  if (cited?.source) return cited.source;
  return `l4/${request.moduleName}/rules.defs.ts`;
}

function storedMdm(mdm: D1UsecaseMdm): {
  namespace: string;
  role: string;
  atomic: boolean;
  calls: D1MdmPlannedCall[];
} {
  return {
    namespace: mdm.namespace,
    role: mdm.role,
    atomic: mdm.atomic,
    calls: mdm.calls.map(call => {
      const stored: D1MdmPlannedCall = {
        id: call.id,
        method: call.method,
        target: call.target,
        shape: call.shape,
        capabilities: [...call.capabilities],
        alternative: call.alternative,
        when: call.when.map(clause => ({
          kind: clause.kind,
          path: clause.path,
          ...(clause.call ? { call: clause.call } : {}),
          present: clause.present,
          ...(clause.count ? { count: clause.count } : {}),
          ...(clause.equals ? { equals: clause.equals } : {}),
        })),
        arguments: call.arguments.map(arg => storedArgument(arg)),
        result: [...call.result],
        ...(call.refusals?.length ? { refusals: call.refusals.map(item => ({
          code: item.code,
          status: item.status,
          message: item.message,
          when: item.when.map(clause => ({
            kind: clause.kind,
            path: clause.path,
            ...(clause.call ? { call: clause.call } : {}),
            present: clause.present,
            ...(clause.count ? { count: clause.count } : {}),
            ...(clause.equals ? { equals: clause.equals } : {}),
          })),
        })) } : {}),
      };
      return stored;
    }),
  };
}

function storedArgument(arg: D1MdmArgument): D1MdmArgument {
  const origin: D1MdmArgument['origin'] = { kind: arg.origin.kind };
  if (arg.origin.path) origin.path = arg.origin.path;
  if (arg.origin.calls?.length) origin.calls = [...arg.origin.calls];
  if (arg.origin.sources?.length) origin.sources = arg.origin.sources.map(source => ({ call: source.call, path: source.path }));
  if (arg.origin.evidence) origin.evidence = arg.origin.evidence;
  const stored: D1MdmArgument = { name: arg.name, role: arg.role, origin };
  if (arg.capability) stored.capability = arg.capability;
  if (arg.path) stored.path = arg.path;
  if (arg.value) stored.value = arg.value;
  return stored;
}

function dependencyPaths(request: D1UsecaseRequest, item: D1UsecaseItem): string[] {
  const data = item.definition && isRecord(item.definition.data) ? item.definition.data : {};
  const paths = new Set<string>();
  if (typeof data.transitionRef === 'string' && data.transitionRef) {
    paths.add(`l4/${request.moduleName}/ontology/${item.entityId}.defs.ts`);
  }
  const entity = request.entities.find(entry => entry.entityId === item.entityId);
  if (entity && Array.isArray(data.rulesApplied)) {
    for (const ruleId of data.rulesApplied) {
      if (typeof ruleId !== 'string' || !ruleId) continue;
      paths.add(ruleSourcePath(request, entity, item.usecaseId, ruleId));
    }
  }
  if (Array.isArray(data.effects)) {
    for (const effect of data.effects) {
      if (isRecord(effect) && typeof effect.path === 'string' && effect.path) paths.add(effect.path);
    }
  }
  const derived = isRecord(data.derivedRead) ? data.derivedRead : null;
  if (derived && Array.isArray(derived.sources)) {
    for (const source of derived.sources) {
      if (typeof source !== 'string' || !source) continue;
      const listed = request.usecases.find(item => item.entity === source && item.operation === 'list');
      if (listed?.defPath) paths.add(listed.defPath);
    }
  }
  if (Array.isArray(data.origins) && entity) {
    for (const origin of data.origins) {
      if (!isRecord(origin) || origin.kind !== 'fromRelated' || typeof origin.relationship !== 'string') continue;
      const rel = entity.relationships?.find(item => item.id === origin.relationship);
      if (!rel) continue;
      const listed = request.usecases.find(item => item.entity === rel.to && item.operation === 'list');
      if (listed?.defPath) paths.add(listed.defPath);
      const dest = request.entities.find(item => item.entityId === rel.to);
      const port = request.ports.find(item => item.entityId === rel.to);
      if (port?.defPath && dest?.storageTarget === 'moduleDatabase') paths.add(port.defPath);
      // d1_432: a source two relationships away (`<rel2>.<path>`) also reads the entity the second relationship leads to.
      const source = typeof origin.source === 'string' ? origin.source : '';
      const second = dest?.relationships?.find(item => source.startsWith(`${item.id}.`));
      if (second) {
        const far = request.entities.find(item => item.entityId === second.to);
        const farList = request.usecases.find(item => item.entity === second.to && item.operation === 'list');
        if (farList?.defPath) paths.add(farList.defPath);
        const farPort = request.ports.find(item => item.entityId === second.to);
        if (farPort?.defPath && far?.storageTarget === 'moduleDatabase') paths.add(farPort.defPath);
      }
    }
  }
  return [...paths].sort();
}

const READ_OPERATIONS = new Set(['list', 'get']);
const WRITE_OPERATIONS = new Set(['create', 'update', 'transition']);

/**
 * A `resolve:` origin adds the MDM call `bindMdm` already knows. Gaps of that extra call are not a refusal:
 * the field origin is recorded either way. A call the entity binding already has is not repeated.
 */
/** Route fields answered for this usecase. Empty when the module stored no `mdmArguments`. */
/** Subtype declared on the role ontology. Empty when the file or the field is absent. */
function roleSubtypeArg(
  request: D1UsecaseRequest,
  entityId: string,
): { roleSubtype: string } | Record<string, never> {
  const text = request.files?.find(file => file.path === entityPath(request.moduleName, entityId))?.text ?? null;
  const subtype = entitySubtype(text);
  return subtype ? { roleSubtype: subtype } : {};
}

function choiceArg(
  usecase: D1UsecaseSelection,
  request: D1UsecaseRequest,
): { argumentChoices: Array<{ path: string; choice: string }> } | Record<string, never> {
  const answers = request.mdmArguments;
  if (!answers) return {};
  const argumentChoices: Array<{ path: string; choice: string }> = [];
  for (const route of usecase.routes) {
    const prefix = `${route}.`;
    for (const [key, choice] of Object.entries(answers)) {
      if (key.startsWith(prefix) && choice) argumentChoices.push({ path: key.slice(prefix.length), choice });
    }
  }
  return argumentChoices.length ? { argumentChoices } : {};
}

function mergeResolveCalls(
  request: D1UsecaseRequest,
  usecase: D1UsecaseSelection,
  entity: D1UsecaseEntity,
  mdm: D1UsecaseMdm | null,
  origins: readonly D1FieldOrigin[],
): D1UsecaseMdm | null {
  const resolves = origins.filter(item => item.kind === 'resolve' && item.capability);
  if (!resolves.length) return mdm;
  const calls = [...(mdm?.calls ?? [])];
  let namespace = mdm?.namespace ?? '';
  let role = mdm?.role ?? '';
  for (const origin of resolves) {
    const targets = entity.fieldRefs?.[origin.field] ?? [];
    for (const entityId of targets) {
      const target = request.entities.find(item => item.entityId === entityId);
      if (!target?.namespace || !target.capabilities?.includes(origin.capability!)) continue;
      const bound = bindMdm({
        entityId: target.entityId,
        namespace: target.namespace,
        capabilities: target.capabilities,
        selected: [origin.capability!],
        platformFields: target.platformFields ?? [],
        inputFields: origin.capability === 'register.createOrAttach'
          ? identificationInput(request, usecase, entity, origin.field)
          : [],
        outputFields: [],
        operation: 'create',
        ...choiceArg(usecase, request),
        ...roleSubtypeArg(request, target.entityId),
      });
      for (const call of bound.calls) {
        if (!calls.some(item => item.id === call.id && item.method === call.method)) calls.push(call);
      }
      if (!namespace) {
        namespace = target.namespace;
        role = `${target.namespace}.${target.entityId}`;
      }
    }
  }
  if (!calls.length) return mdm;
  const refusals = calls.flatMap(call => call.refusals ?? []);
  return {
    namespace,
    role,
    atomic: calls.length === 1 && (mdm?.gaps.length ?? 0) === 0,
    calls,
    ...(refusals.length ? { refusals } : {}),
    gaps: mdm?.gaps ?? [],
  };
}

/** `null` when this operation does not carry a derived read. `'refused'` when the usecase must not be emitted. */
function readDerived(
  request: D1UsecaseRequest,
  entity: D1UsecaseEntity,
  usecase: D1UsecaseSelection,
  path: string,
  problems: D1UsecaseProblem[],
): D1DerivedRead | null | 'refused' {
  if (!READ_OPERATIONS.has(usecase.operation) || !entity.derivedRead) return null;
  for (const problem of entity.derivedReadProblems || []) {
    const code = problem.split(':')[0] || 'DERIVED_READ';
    error(problems, code, path, problem);
  }
  if ((entity.derivedReadProblems || []).length) return 'refused';
  for (const source of entity.derivedRead.sources) {
    const listed = request.usecases.find(item => item.entity === source && item.operation === 'list');
    if (!listed) {
      error(problems, 'DDM_SOURCE_WITHOUT_LIST', path, `Derived read of ${entity.entityId} needs a selected list of ${source}.`);
    }
  }
  if (problems.some(problem => problem.severity === 'error' && problem.path === path)) return 'refused';
  // d1_424 s2: what the prose of the L4 did not say is a finding with a name, not a refusal: the def is written with the gap and the materializer cites it.
  for (const code of entity.derivedRead.gaps ?? []) review(problems, code.split(':')[0], path, `${code}: the L4 of ${entity.entityId} does not say it (resolve25 answered none).`);
  return entity.derivedRead;
}

function unconsumedEnumerations(request: D1UsecaseRequest): D1UsecaseEnumeration[] {
  const out: D1UsecaseEnumeration[] = [];
  for (const entity of request.entities) {
    for (const item of entity.enumerations) {
      out.push({
        entityId: entity.entityId,
        path: item.path,
        values: [...item.values],
        consumed: false,
        source: ENUMERATION_SOURCE,
        reason: ENUMERATION_REASON,
      });
    }
  }
  return out;
}

function emitItems(request: D1UsecaseRequest, items: readonly D1UsecaseItem[], problems: D1UsecaseProblem[]): D1UsecaseBuild['emit'] {
  const out: D1UsecaseBuild['emit'] = [];
  for (const item of items) {
    if (!item.definition) continue;
    const pipeline = pipelineFor(request, item);
    const adapter = applicationAdapterIssues(pipeline);
    if (adapter.length) {
      error(problems, 'ADAPTER_IMPORT', item.usecaseId, adapter[0]);
      continue;
    }
    const l2 = pipeline.dependsFiles.find(file => /(^|\/)l2\//.test(file));
    if (l2) {
      error(problems, 'L2_DEPENDENCY', item.usecaseId, `Usecase dependency ${l2} is an L2 path.`);
      continue;
    }
    item.definition = stampDefinition(item.definition, pipeline.defPath, pipeline.dependsFiles);
    const rendered = renderDefinition(item.definition, pipeline.defPath);
    if ('issues' in rendered) {
      error(problems, 'DEFINITION', item.defPath, rendered.issues[0] || 'Definition did not render.');
      continue;
    }
    if (request.files && request.files.length) {
      const fidelity = readUsecaseFidelity(rendered.source, request.files);
      if (fidelity.problems.length) {
        for (const problem of fidelity.problems) error(problems, problem.code, item.usecaseId, problem.message);
        continue;
      }
    }
    out.push({ definition: item.definition, pipeline: [pipeline] });
  }
  return out;
}

function pipelineFor(request: D1UsecaseRequest, item: D1UsecaseItem): D1PipelineItem {
  const qualified = qualifyDefPath(request.project, item.defPath);
  const entity = request.entities.find(entry => entry.entityId === item.entityId);
  const port = request.ports.find(entry => entry.entityId === item.entityId);
  const dependsOn = [pipelineId(request.project, request.moduleName, 'domainEntity', item.entityId)];
  const dependsFiles = entity?.defPath ? [qualifyDefPath(request.project, entity.defPath)] : [];
  if (port && entity?.storageTarget === 'moduleDatabase') {
    dependsOn.push(pipelineId(request.project, request.moduleName, 'repositoryPort', port.portId));
    if (port.defPath) dependsFiles.push(qualifyDefPath(request.project, port.defPath));
  }
  for (const child of childPortsOf(request, item)) {
    const dependsId = pipelineId(request.project, request.moduleName, 'repositoryPort', child.portId);
    if (!dependsOn.includes(dependsId)) dependsOn.push(dependsId);
    const path = qualifyDefPath(request.project, child.defPath);
    if (child.defPath && !dependsFiles.includes(path)) dependsFiles.push(path);
  }
  for (const path of dependencyPaths(request, item)) {
    if (!dependsFiles.includes(path)) dependsFiles.push(path);
  }
  return {
    id: pipelineId(request.project, request.moduleName, 'usecase', item.usecaseId),
    type: 'usecase',
    defPath: qualified,
    outputPath: futureOutputPath(qualified),
    outputAvailability: 'future',
    dependsFiles,
    dependsOn,
    skills: skillPaths('usecase'),
  };
}

/**
 * d1_221: the ports of the entities the L4 says the parent writes. A usecase that writes the parent (any operation but a read) records them
 * in the same unit of work, so their port is one of its dependencies. A child that is not in the module database has no port: nothing to add.
 * d1_291: not the entity a step lists in `affects` (`relationshipId` empty): the step, not the usecase of its entity, writes it. A usecase serves every step of its entity and
 * operation (the manual choice of a tool and the suggestion both call `createAgentTool`), so hanging the write on it recorded the mark for a step that does not cite it; the route
 * of the step that lists the entity writes it, through its port.
 */
export function childPortsOf(request: D1UsecaseRequest, item: D1UsecaseItem): D1UsecasePort[] {
  if (READ_OPERATIONS.has(item.operation)) return [];
  const out: D1UsecasePort[] = [];
  for (const child of request.childWriters ?? []) {
    if (child.parentId !== item.entityId || child.relationshipId === '') continue;
    const entity = request.entities.find(entry => entry.entityId === child.childId);
    const port = request.ports.find(entry => entry.entityId === child.childId);
    if (port && entity?.storageTarget === 'moduleDatabase' && !out.some(entry => entry.portId === port.portId)) out.push(port);
  }
  // d1_433: an entity the L4 step of the operation lists in `affects` is one the usecase records: its port is a dependency too.
  for (const affected of request.usecases?.find(entry => entry.usecaseId === item.usecaseId)?.affects ?? []) {
    const entity = request.entities.find(entry => entry.entityId === affected);
    const port = request.ports.find(entry => entry.entityId === affected);
    if (port && entity?.storageTarget === 'moduleDatabase' && !out.some(entry => entry.portId === port.portId)) out.push(port);
  }
  return out;
}

/** A usecase file must not depend on an adapter. */
export function applicationAdapterIssues(item: D1PipelineItem): string[] {
  if (item.type !== 'usecase') return [];
  const issues: string[] = [];
  for (const dep of item.dependsOn) {
    if (dep.includes('/repositoryAdapter/')) issues.push(`Application depends on adapter ${dep}.`);
  }
  for (const file of item.dependsFiles) {
    if (file.includes('/adapters/') || file.includes('RepositoryAdapter')) {
      issues.push(`Application file depends on adapter ${file}.`);
    }
  }
  return issues;
}

function finish(
  request: D1UsecaseRequest,
  ok: boolean,
  enumerations: D1UsecaseEnumeration[],
  usecases: D1UsecaseItem[],
  problems: D1UsecaseProblem[],
  normalizations: D1UsecaseNormalization[],
  emit: D1UsecaseBuild['emit'],
): D1UsecaseBuild {
  if (!normalizations.some(item => item.code === 'ENUMERATIONS_NOT_CONSUMED')) {
    normalizations.push({
      code: 'ENUMERATIONS_NOT_CONSUMED',
      path: ENUMERATION_SOURCE,
      detail: enumerations.length
        ? `${enumerations.length} enum values stay on the domain draft. usecases50 does not copy them.`
        : 'The domain draft has no enumerations. usecases50 did not invent any.',
    });
  }
  sortInPlace(enumerations, item => `${item.entityId}\u0000${item.path}`);
  sortInPlace(problems, item => `${item.path}\u0000${item.code}\u0000${item.message}`);
  sortInPlace(normalizations, item => `${item.path}\u0000${item.code}`);
  usecases.sort((left, right) => left.usecaseId.localeCompare(right.usecaseId));
  emit.sort((left, right) => (left.pipeline[0]?.defPath || '').localeCompare(right.pipeline[0]?.defPath || ''));
  return {
    schemaVersion: D1_USECASE_VERSION,
    project: request.project,
    moduleName: request.moduleName,
    llmCalls: request.llmCalls,
    ok,
    enumerations,
    usecases,
    problems,
    normalizations,
    emit: ok ? emit : [],
  };
}

function error(problems: D1UsecaseProblem[], code: string, path: string, message: string): void {
  problems.push({ severity: 'error', code, path, message });
}

function review(problems: D1UsecaseProblem[], code: string, path: string, message: string): void {
  problems.push({ severity: 'review', code, path, message });
}

function sortInPlace<T>(items: T[], key: (item: T) => string): void {
  items.sort((left, right) => key(left).localeCompare(key(right)));
}
