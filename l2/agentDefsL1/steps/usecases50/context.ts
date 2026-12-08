/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/context.ts" enhancement="_blank"/>

import { isRecord } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { outboundOnKeys, qualifyDefPath } from '/_102021_/l2/agentDefsL1/helpers/d1Refs.js';
import { artifactFile } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { readText } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { catalogInfo } from '/_102021_/l2/agentDefsL1/steps/domain30/io.js';
import { childWritersOf, type D1ChildWriter } from '/_102021_/l2/agentDefsL1/steps/usecases50/childWriters.js';
import type { Ns5OutsideJourneysInput } from '/_102035_/l2/solution/entityWriter.js';
import { parseCatalogSource, resolveEntityCatalogs } from '/_102021_/l2/agentDefsL1/steps/input20/entityCatalog.js';
import {
  contractPath,
  entityCatalogSource,
  entityPath,
  inputPaths,
  isSafeToken,
  type D1InputSnapshot,
  type D1SourceDigest,
} from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { parseD1Source, sha256Text } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import type { D1ContractField } from '/_102021_/l2/agentDefsL1/steps/usecases50/contractsAst.js';
import { isL1Operation } from '/_102021_/l2/helpers/l1Defs/operations.js';
import { capabilityApplies, mdmForOperation, mdmStepPairs, type MdmInputField } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import {
  enforcedRuleIds,
  planRuleApplicability,
  type RulePlanRule,
} from '/_102021_/l2/agentDefsL1/steps/usecases50/rulePlan.js';
import { transitionRefOf, type D1RulePlanRow } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';
export { capabilityApplies };
import type {
  D1CapabilityText,
  D1ContractPath,
  D1ContractSource,
  D1JourneyContext,
  D1OutboundEvent,
  D1PortSignature,
  D1RouteContext,
  D1RuleText,
  D1SourceFinding,
  D1SourceHash,
  D1SourceText,
  D1UsecaseContext,
  D1UsecaseEntity,
  D1UsecaseField,
  D1UsecasePort,
  D1UsecaseRequest,
  D1UsecaseSelection,
} from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

const BLOCKING = new Set(['SOURCE_ABSENT', 'SOURCE_CHANGED', 'RULE_TEXT_ABSENT', 'CONTRACT_UNPARSED']);

export interface JourneyStepView {
  stepId: string;
  kind: string;
  entity: string;
  effect: string;
  affects: string[];
  transitionRef: string;
  description: string;
}

export interface JourneyView {
  journeyId: string;
  path: string;
  actorRef: string;
  goal: string;
  steps: JourneyStepView[];
}

export interface VerifiedBundle {
  findings: D1SourceFinding[];
  hashes: D1SourceHash[];
  moduleRuleText: Record<string, string> | null;
  moduleRulesPath: string;
  outbound: D1OutboundEvent[];
  integrationPath: string;
  contracts: D1ContractSource[];
  access: unknown | null;
  accessPath: string;
  needs: unknown | null;
  needsPath: string;
  journeys: JourneyView[];
  /** d1_221: the entities the L4 says are written by their parent (the rule of the NS5), with the parent. */
  childWriters: D1ChildWriter[];
  catalogs: Array<{ path: string; rules: Record<string, string> }>;
  bodies: Record<string, unknown | null>;
  entityPaths: Record<string, string>;
  files: D1SourceText[];
}

interface TransitionBody {
  transitionId: string;
  from: string[];
  to: string;
  by: string[];
  ruleRefs: string[];
  payload: string[];
  description: string;
}

/** Reads the snapshot's sources again. A file is kept only when its hash still matches. */
export async function loadVerifiedSources(
  project: number,
  moduleName: string,
  snapshot: D1InputSnapshot,
  entityIds: readonly string[],
): Promise<VerifiedBundle> {
  const paths = inputPaths(moduleName);
  const findings: D1SourceFinding[] = [];
  const hashes: D1SourceHash[] = [];
  const files: D1SourceText[] = [];
  const rules = await take(project, paths.rules, 'defs', snapshot.sources, findings, hashes, files);
  const integration = await take(project, paths.integration, 'defs', snapshot.sources, findings, hashes, files);
  const access = await take(project, paths.access, 'defs', snapshot.sources, findings, hashes, files);
  const needs = await take(project, paths.needs, 'json', snapshot.sources, findings, hashes, files);
  const bodies: Record<string, unknown | null> = {};
  const entityPaths: Record<string, string> = {};
  for (const entityId of [...new Set(entityIds)].sort()) {
    if (!isSafeToken(entityId)) continue;
    const path = entityPath(moduleName, entityId);
    entityPaths[entityId] = path;
    bodies[entityId] = await take(project, path, 'defs', snapshot.sources, findings, hashes, files);
  }
  const catalogs: VerifiedBundle['catalogs'] = [];
  const seenCatalog = new Set<string>();
  const resolved = await resolveEntityCatalogs(project, moduleName, Object.values(bodies), readCatalogText);
  for (const body of Object.values(bodies)) {
    if (!isRecord(body)) continue;
    const source = entityCatalogSource(body, resolved.refs);
    if (!source) continue;
    if (seenCatalog.has(source)) continue;
    seenCatalog.add(source);
    const text = await readCatalogText(source);
    if (text == null) {
      findings.push(absent(source));
      continue;
    }
    rememberFile(files, source, text);
    const sha256 = await sha256Text(text);
    hashes.push({ path: source, sha256 });
    const parsed = parseCatalogSource(text);
    // A connection catalog (the platform's or a sibling declaration) lists operations, not MDM rules: it is opened and sealed, and says no rule.
    if (isRecord(body) && body.kind === 'external' && isRecord(parsed) && Array.isArray(parsed.operations)) continue;
    const rules = ruleTexts(parsed);
    if (!rules) {
      findings.push(absent(source, `Source ${source} did not parse. The usecase was not sent to the model.`));
      continue;
    }
    catalogs.push({ path: source, rules });
  }
  const journeys: JourneyView[] = [];
  for (const digest of snapshot.sources) {
    const journeyId = journeyIdFromPath(digest.path, moduleName);
    if (!journeyId) continue;
    const body = await take(project, digest.path, 'defs', snapshot.sources, findings, hashes, files);
    const view = body ? journeyView(journeyId, digest.path, body) : null;
    if (view) journeys.push(view);
  }
  journeys.sort((left, right) => left.journeyId.localeCompare(right.journeyId));
  const ontologyIndex = await take(project, paths.ontologyIndex, 'defs', snapshot.sources, findings, hashes, files);
  const workflows = await take(project, paths.workflows, 'defs', snapshot.sources, findings, hashes, files);
  const childWriters = childWritersOf(
    ontologyIndex,
    Object.fromEntries(Object.entries(bodies).filter(([, body]) => body !== null)),
    journeys.map(journey => ({ journeyId: journey.journeyId, steps: journey.steps })),
    { workflows, integration } as Ns5OutsideJourneysInput,
  );
  const pages = new Set(snapshot.selection.pages.map(page => page.pageId));
  for (const request of snapshot.selection.requests || []) pages.add(request.pageId);
  const contracts: D1ContractSource[] = [];
  for (const pageId of [...pages].sort()) {
    if (!isSafeToken(pageId)) continue;
    const path = contractPath(moduleName, pageId);
    const body = await take(project, path, 'defs', snapshot.sources, findings, hashes, files);
    contracts.push({ pageId, path, source: typeof body === 'string' ? body : '' });
  }
  findings.sort((left, right) => `${left.path}\u0000${left.code}`.localeCompare(`${right.path}\u0000${right.code}`));
  hashes.sort((left, right) => left.path.localeCompare(right.path));
  return {
    findings,
    hashes,
    moduleRuleText: rules ? ruleTexts(rules) : null,
    moduleRulesPath: paths.rules,
    outbound: outboundEvents(integration),
    integrationPath: paths.integration,
    contracts,
    access,
    accessPath: paths.access,
    needs,
    needsPath: paths.needs,
    journeys,
    childWriters,
    catalogs,
    bodies,
    entityPaths,
    files,
  };
}

/**
 * The cut for one usecase: its routes, the rules those routes are subject to,
 * and the lifecycle or MDM capability that operation actually is.
 */
export function buildUsecaseContexts(input: {
  moduleName: string;
  usecases: readonly D1UsecaseSelection[];
  entities: readonly D1UsecaseEntity[];
  ports: readonly D1UsecasePort[];
  bundle: VerifiedBundle;
}): D1UsecaseContext[] {
  return input.usecases.map(usecase => oneContext(usecase, input));
}

export function formatUsecaseContext(context: D1UsecaseContext): string {
  const lines: string[] = [];
  if (context.lifecycle && context.transition) {
    const transition = context.transition;
    lines.push(`This operation is the lifecycle transition ${transition.transitionId}.`);
    lines.push(`From: ${transition.from.join(', ') || '(none)'}`);
    lines.push(`To: ${transition.to || '(none)'}`);
    lines.push(`By: ${transition.by.join(', ') || '(none)'}`);
    lines.push(`Payload: ${transition.payload.join(', ') || '(none)'}`);
    if (transition.description) lines.push(transition.description);
  } else {
    lines.push('This operation is not a lifecycle transition.');
  }
  if (context.arrivalTransitions.length) {
    lines.push('This update is the arrival of a message from outside. It moves the record only through one of these transitions, which no person makes:');
    for (const transition of context.arrivalTransitions) {
      lines.push(`- ${transition.transitionId}: from ${transition.from.join(', ')} to ${transition.to}; rules ${transition.ruleRefs.join(', ') || '(none)'}; payload ${transition.payload.join(', ') || '(none)'}`);
      if (transition.description) lines.push(`  ${transition.description}`);
    }
    lines.push('The state is the one the arrival names: take the transition whose from holds the current state and whose to is that state. No state is set that no transition leads to, and the state field is never an input.');
  }
  for (const capability of context.capabilities) {
    lines.push(`Capability ${capability.name}`);
    lines.push(capability.text);
  }
  if (context.effectiveFields.length) {
    lines.push('Effective platform fields:');
    for (const field of context.effectiveFields) lines.push(`- ${field}`);
  }
  for (const route of context.routes) {
    lines.push('');
    lines.push(...routeLines(route, context.rulePlan, context.pendingRules));
  }
  if (context.rules.length) lines.push('');
  for (const rule of context.rules) {
    lines.push(`Rule ${rule.ruleId}`);
    lines.push(`Owner: ${rule.owner}`);
    lines.push(`Source: ${rule.source}`);
    lines.push(rule.text);
  }
  for (const row of context.rulePlan) {
    if (row.enforcement !== 'pending' || row.consumer.startsWith('route:')) continue;
    const text = context.pendingRules.find(rule => rule.ruleId === row.ruleId);
    lines.push(`Pending ${row.ruleId}`);
    lines.push(`Gap: ${row.gap}`);
    if (text?.source) lines.push(`Source: ${text.source}`);
    if (text?.text) lines.push(text.text);
  }
  lines.push('');
  if (context.portId) {
    lines.push(`Port ${context.portId}`);
    for (const method of context.portMethods) {
      lines.push(`${method.name}(${method.params.join(', ')}): ${method.returns}`);
    }
    if (!context.portMethods.length) lines.push('(no method for this operation)');
  } else {
    lines.push('Port: (none). This operation does not use a repository port.');
  }
  if (context.effects.length) {
    lines.push('');
    for (const effect of context.effects) {
      lines.push(`Effect ${effect.eventId}`);
      lines.push(`On: ${effect.on}`);
      if (effect.kind) lines.push(`Kind: ${effect.kind}`);
      if (effect.to) lines.push(`To: ${effect.to}`);
      if (effect.description) lines.push(effect.description);
    }
  } else {
    lines.push('Effects: (none).');
  }
  for (const journey of context.journeys) {
    lines.push('');
    lines.push(`Journey ${journey.journeyId}`);
    if (journey.actorRef) lines.push(`Actor: ${journey.actorRef}`);
    if (journey.goal) lines.push(`Goal: ${journey.goal}`);
    for (const step of journey.steps) {
      const transition = step.transitionRef ? `, transition ${step.transitionRef}` : '';
      const description = step.description ? `: ${step.description}` : '';
      lines.push(`Step ${step.stepId} (${step.kind}${transition})${description}`);
    }
  }
  return lines.join('\n');
}

/** Names the gate may accept on a transition payload. The domain signature is the authority. */
export function authorizedPayloadNames(
  request: D1UsecaseRequest,
  usecaseId: string,
  inputNames: readonly string[],
): Set<string> {
  const allowed = new Set(inputNames);
  const usecase = request.usecases.find(item => item.usecaseId === usecaseId);
  const entity = request.entities.find(item => item.entityId === usecase?.entity);
  const transition = entity?.transitions.find(item => item.transitionId === transitionRefOf(usecase || { operation: '' }));
  for (const path of transition?.payload || []) allowed.add(path);
  if (entity && usecase) {
    for (const field of domainSignature(entity, usecase.operation, transition?.payload || []).input) allowed.add(field.name);
  }
  return allowed;
}

export interface DomainField {
  name: string;
  type: string;
  fieldRef?: string;
}

/** Application signature. Contract symbols are not an input or an output. */
export function domainSignature(
  entity: D1UsecaseEntity,
  operation: string,
  payload: readonly string[] = [],
): { input: DomainField[]; output: DomainField[] } {
  const fields = fieldUniverse(entity);
  const ref = (name: string) => `${entity.entityId}.${name}`;
  const asField = (name: string, type: string, linked: boolean): DomainField => (
    linked ? { name, type, fieldRef: ref(name) } : { name, type }
  );
  const record = [...fields.entries()].map(([name, field]) => asField(name, field.type, true));
  // A name outside the vocabulary still exposes its fields, so a derived one is refused.
  if (!isL1Operation(operation)) return { input: record, output: record };
  switch (operation) {
    case 'list': {
      // `version` is a concurrency token, not a list filter. Other derived fields stay so the gate can refuse them.
      const filters = record.filter(field => field.name !== 'version' || !fields.get(field.name)?.derived);
      // A role that lists platform logins uses the identity cursor, not the collection page.
      if ((entity.capabilities || []).includes('locate.users')) {
        const name = filters.find(field => field.name === 'details.identification.name')
          ?? asField('details.identification.name', 'string', false);
        return {
          input: [
            name,
            { name: 'pageSize', type: 'number' },
            { name: 'cursor', type: 'string' },
          ],
          output: [
            { name: 'items', type: entity.entityId },
            { name: 'nextCursor', type: 'string' },
          ],
        };
      }
      return {
        input: [
          ...filters,
          { name: 'page', type: 'number' },
          { name: 'pageSize', type: 'number' },
        ],
        output: [
          { name: 'items', type: entity.entityId },
          { name: 'hasMore', type: 'boolean' },
        ],
      };
    }
    case 'get':
      return { input: [asField('id', fields.get('id')?.type || 'string', fields.has('id'))], output: record };
    case 'custom':
      return { input: record, output: record };
    case 'create':
    case 'update':
    case 'transition':
    case 'delete': {
      const writable = [...fields.entries()].filter(([, field]) => !field.derived);
      const input: DomainField[] = [];
      // create and update write the entity. A transition names its payload, not every column.
      if (operation === 'create' || operation === 'update') {
        for (const [name] of writable) input.push(asField(name, fields.get(name)?.type || 'string', true));
      }
      if (operation === 'update' || operation === 'transition' || operation === 'delete') {
        for (const name of ['id', 'version']) {
          if (input.some(field => field.name === name)) continue;
          const known = fields.get(name);
          input.push(asField(name, known?.type || (name === 'version' ? 'integer' : 'string'), Boolean(known)));
        }
      }
      for (const path of payload) {
        if (input.some(field => field.name === path)) continue;
        const known = fields.get(path);
        input.push(asField(path, known?.type || 'string', Boolean(known)));
      }
      if ((operation === 'update' || operation === 'transition')
        && entity.namespace
        && (entity.capabilities || []).includes('edit.moduleNamespace')) {
        const namespacePath = `details.${entity.namespace}`;
        if (!input.some(field => field.name === namespacePath)) input.push(asField(namespacePath, 'object', true));
      }
      return { input, output: record };
    }
    default: {
      const never: never = operation;
      return never;
    }
  }
}

function fieldUniverse(entity: D1UsecaseEntity): Map<string, { type: string; derived: boolean; optional: boolean }> {
  const fields = new Map<string, { type: string; derived: boolean; optional: boolean }>();
  for (const field of entity.fields) {
    fields.set(field.name, { type: field.type, derived: field.derived, optional: field.optional === true });
  }
  for (const path of entity.platformFields || []) {
    if (!fields.has(path)) fields.set(path, { type: 'string', derived: false, optional: false });
  }
  return fields;
}

/** Leaves of an ontology record. Optional when the field or an ancestor is not required. */
export function ontologyLeaves(body: unknown): D1UsecaseField[] {
  if (!isRecord(body) || !isRecord(body.record) || !isRecord(body.record.fields)) return [];
  const out: D1UsecaseField[] = [];
  walkLeaves(body.record.fields, '', false, out);
  return out;
}

function walkLeaves(fields: Record<string, unknown>, prefix: string, ancestorOptional: boolean, out: D1UsecaseField[]): void {
  for (const [key, raw] of Object.entries(fields)) {
    if (!isRecord(raw)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    const optional = ancestorOptional || raw.required !== true;
    const type = typeof raw.type === 'string' ? raw.type : 'string';
    if (isRecord(raw.fields)) {
      out.push({ name: path, type, derived: raw.derived === true, optional, writePrecondition: raw.writePrecondition === true });
      walkLeaves(raw.fields, path, optional, out);
      continue;
    }
    out.push({
      name: path,
      type,
      derived: raw.derived === true,
      optional,
      writePrecondition: raw.writePrecondition === true,
    });
  }
}

export function blockingFinding(findings: readonly D1SourceFinding[]): D1SourceFinding | null {
  return findings.find(finding => BLOCKING.has(finding.code)) || null;
}

/** A file this context was built from no longer matches the snapshot. */
export async function blockingDrift(
  project: number,
  context: D1UsecaseContext,
  digests: readonly D1SourceDigest[],
): Promise<D1SourceFinding | null> {
  for (const source of context.sources) {
    const text = await readSource(project, source.path);
    if (text == null) return absent(source.path);
    const sha256 = await sha256Text(text);
    if (sha256 !== source.sha256) return changed(source.path);
    const digest = digests.find(item => item.path === source.path);
    if (digest?.sha256 && digest.sha256 !== sha256) return changed(source.path);
  }
  return null;
}

export function ontologyTransitions(body: unknown): TransitionBody[] {
  if (!isRecord(body) || !Array.isArray(body.transitions)) return [];
  const out: TransitionBody[] = [];
  for (const item of body.transitions) {
    if (!isRecord(item) || typeof item.transitionId !== 'string') continue;
    out.push({
      transitionId: item.transitionId,
      from: stringList(item.from),
      to: typeof item.to === 'string' ? item.to : '',
      by: stringList(item.by),
      ruleRefs: stringList(item.ruleRefs),
      payload: stringList(item.payload),
      description: typeof item.description === 'string' ? item.description : '',
    });
  }
  return out;
}

export function namespaceOf(body: unknown): string {
  if (!isRecord(body) || typeof body.roleTag !== 'string') return '';
  const roleTag = body.roleTag;
  return roleTag.includes('.') ? roleTag.slice(0, roleTag.indexOf('.')) : roleTag;
}

function oneContext(
  usecase: D1UsecaseSelection,
  input: { moduleName: string; entities: readonly D1UsecaseEntity[]; ports: readonly D1UsecasePort[]; bundle: VerifiedBundle },
): D1UsecaseContext {
  const bundle = input.bundle;
  const entity = input.entities.find(item => item.entityId === usecase.entity) || null;
  const body = bundle.bodies[usecase.entity] ?? null;
  const transition = transitionFor(usecase, entity, body);
  const lifecycle = usecase.operation === 'transition' && Boolean(transition);
  const rules = rulesFor(usecase, entity, body, [], bundle);
  const port = input.ports.find(item => item.entityId === usecase.entity) || null;
  const portMethods = port && entity?.storageTarget !== 'mdm' ? methodsFor(port, usecase.operation) : [];
  const onKeys = outboundOnKeys(usecase.entity, { usecaseId: usecase.usecaseId, operation: usecase.operation, transitionRef: transitionRefOf(usecase) });
  const effects = bundle.outbound.filter(event => onKeys.includes(event.on));
  const bound = boundMdm(usecase, entity, body, bundle);
  const capabilities = capabilitiesFor(body, bound);
  const effectiveFields = entity?.storageTarget === 'mdm' && (usecase.operation === 'update' || usecase.operation === 'create')
    ? platformLeaves(body)
    : [];
  const depended = dependedPaths(input.moduleName, usecase, entity, [], rules.rules, effects, [], capabilities, bundle);
  const sources = hashesFor(depended, bundle);
  const findings = findingsFor(depended, rules.missing, [], bundle);
  return {
    usecaseId: usecase.usecaseId,
    lifecycle,
    transition: lifecycle ? transition : null,
    arrivalTransitions: arrivalTransitionsFor(usecase, entity, body),
    capabilities,
    effectiveFields,
    routes: [],
    rules: rules.rules,
    rulePlan: rules.plan,
    pendingRules: rules.pending,
    portId: port && entity?.storageTarget !== 'mdm' ? port.portId : '',
    portMethods,
    effects,
    journeys: [],
    findings,
    sources,
  };
}

/** The process transitions an arrival applies through this `update`, as the ontology states them (d1_259 s1c). */
function arrivalTransitionsFor(usecase: D1UsecaseSelection, entity: D1UsecaseEntity | null, body: unknown): D1UsecaseContext['arrivalTransitions'] {
  if (usecase.operation !== 'update' || !usecase.arrivalTransitions?.length) return [];
  const fromBody = ontologyTransitions(body);
  return usecase.arrivalTransitions.flatMap(transitionId => {
    const found = fromBody.find(item => item.transitionId === transitionId) ?? entity?.transitions.find(item => item.transitionId === transitionId);
    if (!found) return [];
    return [{
      transitionId,
      from: [...found.from],
      to: found.to,
      ruleRefs: [...found.ruleRefs],
      payload: [...(found.payload || [])],
      description: found.description || '',
    }];
  });
}

function rulesFor(
  usecase: D1UsecaseSelection,
  entity: D1UsecaseEntity | null,
  body: unknown,
  routes: readonly D1RouteContext[],
  bundle: VerifiedBundle,
): { rules: D1RuleText[]; pending: D1RuleText[]; plan: D1RulePlanRow[]; missing: D1SourceFinding[] } {
  const missing: D1SourceFinding[] = [];
  const transitions = ontologyTransitions(body).length
    ? ontologyTransitions(body)
    : (entity?.transitions || []).map(item => ({
      transitionId: item.transitionId,
      by: item.by,
      ruleRefs: item.ruleRefs,
      payload: item.payload || [],
    }));
  const cited = ruleRecords(usecase, entity, body, transitions, bundle);
  const plan = planRuleApplicability({
    moduleName: bundleModule(bundle, entity),
    entityId: usecase.entity,
    usecaseId: usecase.usecaseId,
    operation: usecase.operation,
    ...(usecase.operation === 'update' && usecase.arrivalTransitions?.length ? { arrivalTransitions: usecase.arrivalTransitions } : {}),
    rules: cited,
    transitions,
    uniqueKeys: uniqueKeysOf(body).length ? uniqueKeysOf(body) : entity?.uniqueKeys || [],
    capabilities: capabilityNames(body).length ? capabilityNames(body) : entity?.capabilities || [],
    routes: routes.map(route => ({
      route: route.route,
      contractPath: route.contractPath,
      grants: route.access.map(grant => ({ grantId: grant.grantId, actorRef: grant.actorRef, scope: grant.scope })),
    })),
    mdmMethods: (() => {
      const bound = boundMdm(usecase, entity, body, bundle);
      return bound ? mdmStepPairs(bound).map(pair => pair.call) : [];
    })(),
  });
  const rules: D1RuleText[] = [];
  const pending: D1RuleText[] = [];
  for (const ruleId of enforcedRuleIds(plan)) {
    const resolved = resolveRule(ruleId, entity, bundle);
    if ('finding' in resolved) missing.push(resolved.finding);
    else rules.push(resolved.rule);
  }
  for (const row of plan) {
    if (row.enforcement !== 'pending' || pending.some(item => item.ruleId === row.ruleId)) continue;
    const resolved = resolveRule(row.ruleId, entity, bundle);
    if ('finding' in resolved) missing.push(resolved.finding);
    else pending.push(resolved.rule);
  }
  return { rules, pending, plan, missing };
}

function bundleModule(bundle: VerifiedBundle, entity: D1UsecaseEntity | null): string {
  const ontology = entity ? bundle.entityPaths[entity.entityId] || '' : '';
  const match = /^l4\/([^/]+)\//.exec(ontology);
  if (match) return match[1];
  const rules = bundle.moduleRulesPath;
  const fromRules = /^l4\/([^/]+)\//.exec(rules);
  return fromRules ? fromRules[1] : '';
}

function ruleRecords(
  usecase: D1UsecaseSelection,
  entity: D1UsecaseEntity | null,
  body: unknown,
  transitions: readonly { ruleRefs: readonly string[] }[],
  bundle: VerifiedBundle,
): RulePlanRule[] {
  const cited = entity?.rules.map(rule => rule.ruleId) || [];
  const fromBody = isRecord(body) ? stringList(body.rules) : [];
  const ids = cited.length ? [...cited] : [...fromBody];
  for (const transition of transitions) {
    for (const ruleId of transition.ruleRefs) {
      if (!ids.includes(ruleId)) ids.push(ruleId);
    }
  }
  if (usecase.operation === 'transition') {
    for (const ruleId of transitions.flatMap(item => item.ruleRefs)) {
      if (!ids.includes(ruleId)) ids.push(ruleId);
    }
  }
  return ids.map(ruleId => {
    const resolved = resolveRule(ruleId, entity, bundle);
    if ('finding' in resolved) {
      const placed = entity?.rules.find(rule => rule.ruleId === ruleId);
      return {
        ruleId,
        owner: placed?.owner || 'module',
        source: placed?.source || bundle.moduleRulesPath,
        text: '',
      };
    }
    return {
      ruleId,
      owner: resolved.rule.owner,
      source: resolved.rule.source,
      text: resolved.rule.text,
    };
  });
}

function boundMdm(
  usecase: D1UsecaseSelection,
  entity: D1UsecaseEntity | null,
  body: unknown,
  bundle: VerifiedBundle,
) {
  if (!entity || entity.storageTarget !== 'mdm' || !entity.namespace) return null;
  const capabilities = capabilityNames(body).length ? capabilityNames(body) : entity.capabilities || [];
  const payload = usecase.operation === 'transition'
    ? (ontologyTransitions(body).find(item => item.transitionId === transitionRefOf(usecase))?.payload
      || entity.transitions.find(item => item.transitionId === transitionRefOf(usecase))?.payload
      || [])
    : [];
  const signature = domainSignature(entity, usecase.operation, payload);
  const read = mdmInputFields(
    signature.input,
    preconditionsFor(bundle.files, bundleModule(bundle, entity), entity.entityId, entity.fields),
    declaredFieldsFor(bundle.files, bundleModule(bundle, entity), entity.entityId, entity.fields),
  );
  return mdmForOperation({
    entityId: entity.entityId,
    namespace: entity.namespace,
    capabilities,
    selected: [],
    platformFields: entity.platformFields?.length ? entity.platformFields : platformLeaves(body),
    inputFields: read.fields,
    outputFields: signature.output.map(field => ({ path: field.name })),
    contractUnread: read.unread.join('; '),
    operation: usecase.operation,
  });
}

function uniqueKeysOf(body: unknown): string[][] {
  if (!isRecord(body) || !Array.isArray(body.uniqueKeys)) return [];
  const out: string[][] = [];
  for (const row of body.uniqueKeys) {
    if (!Array.isArray(row)) continue;
    const fields = row.filter((item): item is string => typeof item === 'string' && item.length > 0);
    if (fields.length) out.push(fields);
  }
  return out;
}

function resolveRule(
  ruleId: string,
  entity: D1UsecaseEntity | null,
  bundle: VerifiedBundle,
): { rule: D1RuleText } | { finding: D1SourceFinding } {
  const placed = entity?.rules.find(rule => rule.ruleId === ruleId);
  const owner = placed?.owner || (bundle.moduleRuleText && ruleId in bundle.moduleRuleText ? 'module' : 'platform');
  if (owner === 'platform') {
    const catalog = bundle.catalogs.find(item => item.path === placed?.source) || bundle.catalogs[0];
    const text = catalog?.rules[ruleId];
    if (!catalog || typeof text !== 'string') {
      return { finding: ruleMissing(ruleId, placed?.source || catalog?.path || bundle.moduleRulesPath) };
    }
    return { rule: { ruleId, owner: 'platform', source: catalog.path, text } };
  }
  const text = bundle.moduleRuleText?.[ruleId];
  if (!bundle.moduleRuleText || typeof text !== 'string') return { finding: ruleMissing(ruleId, bundle.moduleRulesPath) };
  return { rule: { ruleId, owner: 'module', source: bundle.moduleRulesPath, text } };
}

function journeysFor(usecase: D1UsecaseSelection, pages: string[], bundle: VerifiedBundle): D1JourneyContext[] {
  const cited = new Map<string, Set<string>>();
  for (const pageId of pages) {
    for (const ref of pageCitations(bundle.needs, pageId)) {
      const set = cited.get(ref.journeyId) || new Set<string>();
      set.add(ref.stepId);
      cited.set(ref.journeyId, set);
    }
  }
  const out: D1JourneyContext[] = [];
  for (const journey of bundle.journeys) {
    const steps = cited.get(journey.journeyId);
    if (!steps) continue;
    const hasTransition = journey.steps.some(step => step.transitionRef);
    const hasOtherWrite = journey.steps.some(step => step.kind === 'act' && step.effect && step.effect !== 'transition');
    const matched = journey.steps.filter(step => {
      if (step.transitionRef) return step.transitionRef === transitionRefOf(usecase) && (steps.has(step.stepId) || usecase.operation === 'transition');
      if (usecase.operation === 'transition' || hasTransition || hasOtherWrite) return false;
      return steps.has(step.stepId) && (step.kind === 'locate' || step.kind === 'inspect') && step.entity === usecase.entity;
    });
    if (!matched.length) continue;
    out.push({
      journeyId: journey.journeyId,
      path: journey.path,
      actorRef: journey.actorRef,
      goal: journey.goal,
      steps: matched.map(step => ({
        stepId: step.stepId,
        kind: step.kind,
        transitionRef: step.transitionRef,
        description: step.description,
      })),
    });
  }
  return out;
}

function dependedPaths(
  moduleName: string,
  usecase: D1UsecaseSelection,
  entity: D1UsecaseEntity | null,
  routes: readonly D1RouteContext[],
  rules: readonly D1RuleText[],
  effects: readonly D1OutboundEvent[],
  journeys: readonly D1JourneyContext[],
  capabilities: readonly D1CapabilityText[],
  bundle: VerifiedBundle,
): string[] {
  const paths = new Set<string>();
  const ontology = bundle.entityPaths[usecase.entity];
  if (ontology) paths.add(ontology);
  if (routes.length) {
    paths.add(bundle.accessPath);
    paths.add(bundle.needsPath);
  }
  for (const route of routes) if (route.contractPath) paths.add(route.contractPath);
  if (rules.some(rule => rule.owner === 'module') || usecase.operation === 'transition') paths.add(bundle.moduleRulesPath);
  for (const rule of rules) if (rule.owner === 'platform') paths.add(rule.source);
  for (const rule of entity?.rules || []) {
    if (rule.owner === 'platform' && rule.source) paths.add(rule.source);
  }
  if (capabilities.length) {
    for (const catalog of bundle.catalogs) paths.add(catalog.path);
  }
  if (effects.length || usecase.operation === 'transition') paths.add(bundle.integrationPath);
  for (const journey of journeys) paths.add(journey.path);
  for (const pageId of routes.map(route => route.page)) {
    for (const cite of pageCitations(bundle.needs, pageId)) {
      paths.add(`l4/${moduleName}/journeys/${cite.journeyId}.defs.ts`);
    }
  }
  return [...paths];
}

function hashesFor(paths: readonly string[], bundle: VerifiedBundle): D1SourceHash[] {
  const out: D1SourceHash[] = [];
  for (const path of paths) {
    const hash = bundle.hashes.find(item => item.path === path);
    if (hash && !out.some(item => item.path === hash.path)) out.push(hash);
  }
  out.sort((left, right) => left.path.localeCompare(right.path));
  return out;
}

function findingsFor(
  paths: readonly string[],
  ruleMissingFindings: readonly D1SourceFinding[],
  routeMissing: readonly D1SourceFinding[],
  bundle: VerifiedBundle,
): D1SourceFinding[] {
  const needed = new Set(paths);
  for (const finding of ruleMissingFindings) needed.add(finding.path);
  for (const finding of routeMissing) needed.add(finding.path);
  const out = bundle.findings.filter(finding => needed.has(finding.path));
  for (const finding of [...ruleMissingFindings, ...routeMissing]) {
    if (!out.some(item => item.code === finding.code && item.path === finding.path && item.message === finding.message)) out.push(finding);
  }
  out.sort((left, right) => `${left.path}\u0000${left.code}`.localeCompare(`${right.path}\u0000${right.code}`));
  return out;
}

function transitionFor(
  usecase: D1UsecaseSelection,
  entity: D1UsecaseEntity | null,
  body: unknown,
): D1UsecaseContext['transition'] {
  const fromBody = ontologyTransitions(body).find(item => item.transitionId === transitionRefOf(usecase));
  if (fromBody) {
    return {
      transitionId: fromBody.transitionId,
      from: fromBody.from,
      to: fromBody.to,
      by: fromBody.by,
      ruleRefs: fromBody.ruleRefs,
      payload: fromBody.payload,
      description: fromBody.description,
    };
  }
  const fromEntity = entity?.transitions.find(item => item.transitionId === transitionRefOf(usecase));
  if (!fromEntity) return null;
  return {
    transitionId: fromEntity.transitionId,
    from: fromEntity.from,
    to: fromEntity.to,
    by: fromEntity.by,
    ruleRefs: fromEntity.ruleRefs,
    payload: fromEntity.payload || [],
    description: fromEntity.description || '',
  };
}

function methodsFor(port: D1UsecasePort, operation: string): D1PortSignature[] {
  const signatures = port.signatures || [];
  const found = signatures.filter(method => method.name === operation);
  if (found.length) return found;
  if (port.methods.includes(operation)) return [{ name: operation, params: [], returns: '' }];
  return [];
}

export function capabilityNames(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.capabilities)) return [];
  const caps = body.capabilities;
  return Object.keys(caps).filter(name => typeof caps[name] === 'string').sort();
}

export function platformFieldPaths(body: unknown): string[] {
  return platformLeaves(body);
}

/** Ontology paths marked writePrecondition. A field named version without the mark is not included. */
export function writePreconditionPaths(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.record) || !isRecord(body.record.fields)) return [];
  const out: string[] = [];
  walkPreconditions(body.record.fields, '', out);
  return out;
}

/**
 * The ontology file wins. When that file is absent, only fields the caller already marked count.
 * An unmarked name is not a precondition.
 */
export function preconditionsFor(
  files: readonly { path: string; text: string }[] | undefined,
  moduleName: string,
  entityId: string,
  fallback: readonly { name: string; writePrecondition?: boolean }[],
): string[] {
  const ontologyPath = `l4/${moduleName}/ontology/${entityId}.defs.ts`;
  const text = files?.find(file => file.path === ontologyPath)?.text;
  if (text != null) {
    const body = parseD1Source(text, 'defs');
    return body ? writePreconditionPaths(body) : [];
  }
  return fallback.filter(field => field.writePrecondition === true).map(field => field.name);
}

/**
 * Optionality and preconditions the ontology actually declares.
 * The domain draft's field list is the fallback when that file is absent.
 * The gate and the fidelity reader must use the same list, or a call the gate
 * stored will not match the call fidelity recomputes.
 */
export function declaredFieldsFor(
  files: readonly { path: string; text: string }[] | undefined,
  moduleName: string,
  entityId: string,
  fallback: readonly { name: string; optional?: boolean }[],
): readonly { name: string; optional?: boolean }[] {
  const ontologyPath = `l4/${moduleName}/ontology/${entityId}.defs.ts`;
  const text = files?.find(file => file.path === ontologyPath)?.text;
  if (text != null) {
    const body = parseD1Source(text, 'defs');
    if (body) return ontologyLeaves(body);
  }
  return fallback;
}

/** One route whose contract could not be read, and why. */
export interface MdmContractRead {
  /** Shared fields. `null` when any route contract was not read: one route never borrows another's fields. */
  fields: readonly MdmInputField[] | null;
  /**
   * One reason per route that did not resolve: contract absent, binding absent, binding ambiguous,
   * input not declared, input symbol absent, or input symbol duplicated.
   */
  unread: readonly string[];
}

/**
 * Input fields of this operation, taken from the domain signature.
 * `page` and `pageSize` are application paging, not MDM arguments.
 * A `locate.users` list keeps `pageSize` and `cursor`: they are `listUsers` arguments.
 * An empty list means the ontology declares nothing for this operation.
 */
export function mdmInputFields(
  input: readonly { name: string }[],
  preconditions: readonly string[],
  declared: readonly { name: string; optional?: boolean }[] = [],
): MdmContractRead {
  const marked = new Set(preconditions);
  const optional = new Set(declared.filter(field => field.optional).map(field => field.name));
  const identityList = input.some(field => field.name === 'cursor');
  const fields = input
    .filter(field => field.name !== 'page' && (identityList || field.name !== 'pageSize'))
    .map(field => ({
      path: field.name,
      optional: optional.has(field.name) || ancestorOptional(optional, field.name),
      writePrecondition: marked.has(field.name),
    }));
  return { fields, unread: [] };
}

function ancestorOptional(optional: ReadonlySet<string>, path: string): boolean {
  const parts = path.split('.');
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}.${part}` : part;
    if (optional.has(acc)) return true;
  }
  return false;
}

export function flattenContractFields(fields: readonly D1ContractField[]): D1ContractPath[] {
  return flattenFields(fields);
}

function pathMayBeAbsent(fields: readonly { path: string; optional: boolean }[], path: string): boolean {
  const parts = path.split('.');
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}.${part}` : part;
    if (fields.find(field => field.path === acc)?.optional) return true;
  }
  return false;
}

function walkPreconditions(fields: Record<string, unknown>, prefix: string, out: string[]): void {
  for (const [key, raw] of Object.entries(fields)) {
    if (!isRecord(raw)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (raw.writePrecondition === true) out.push(path);
    if (isRecord(raw.fields)) walkPreconditions(raw.fields, path, out);
  }
}

function capabilitiesFor(body: unknown, bound: ReturnType<typeof boundMdm>): D1CapabilityText[] {
  if (!bound || !isRecord(body) || !isRecord(body.capabilities)) return [];
  const caps = body.capabilities;
  const offered = new Set(bound.calls.flatMap(call => call.capabilities));
  const out: D1CapabilityText[] = [];
  for (const name of offered) {
    const text = caps[name];
    if (typeof text === 'string') out.push({ name, text });
  }
  return out;
}

function platformLeaves(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.record) || !isRecord(body.record.fields)) return [];
  const out: string[] = [];
  walkPlatform(body.record.fields, '', '', out);
  out.sort((left, right) => left.localeCompare(right));
  return out;
}

function walkPlatform(fields: Record<string, unknown>, prefix: string, inherited: string, out: string[]): void {
  for (const [key, raw] of Object.entries(fields)) {
    if (!isRecord(raw)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    const owner = typeof raw.owner === 'string' ? raw.owner : inherited;
    if (isRecord(raw.fields)) {
      walkPlatform(raw.fields, path, owner, out);
      continue;
    }
    if (owner !== 'platform' || raw.derived === true) continue;
    out.push(path);
  }
}

function routeLines(route: D1RouteContext, plan: readonly D1RulePlanRow[], pending: readonly D1RuleText[]): string[] {
  const lines = [`Route ${route.route}`, `Contract: ${route.contractPath || '(none)'}`];
  if (route.unbound) lines.push(route.unbound);
  if (route.inputSymbol) {
    lines.push(`Input ${route.inputSymbol}`);
    lines.push(...fieldLines(route.inputFields));
  }
  if (route.outputSymbol) {
    lines.push(`Output ${route.outputSymbol}`);
    lines.push(...fieldLines(route.outputFields));
  }
  for (const grant of route.access) {
    lines.push(`Access grant ${grant.grantId}`);
    lines.push(`Actor: ${grant.actorRef}`);
    lines.push(`Scope: ${grant.scope || '(none)'}`);
    if (grant.anchorEntity) lines.push(`Anchor: ${grant.anchorEntity}`);
    if (grant.scopeDetail) lines.push(grant.scopeDetail);
    lines.push(`Disclosure ${grant.disclosure || '(none)'}${grant.disclosureDetail ? `: ${grant.disclosureDetail}` : ''}`);
    if (grant.allowedFields.length) {
      lines.push('Allowed fields:');
      for (const field of grant.allowedFields) lines.push(`- ${field}`);
    }
  }
  if (!route.access.length) lines.push('Access: (none for this route).');
  for (const row of plan) {
    if (row.consumer !== `route:${route.route}`) continue;
    lines.push(`Pending ${row.ruleId}`);
    lines.push(`Gap: ${row.gap}`);
    lines.push(`Origin: ${row.origin}`);
    const text = pending.find(rule => rule.ruleId === row.ruleId);
    if (text?.text) lines.push(text.text);
  }
  return lines;
}

function fieldLines(fields: readonly D1ContractPath[]): string[] {
  return fields.map(field => `- ${field.path}${field.optional ? '?' : ''}: ${field.type}`);
}

function flattenFields(fields: readonly D1ContractField[]): D1ContractPath[] {
  const out: D1ContractPath[] = [];
  for (const field of fields) out.push(...flattenType(field.name, field.type, field.optional));
  return out;
}

function flattenType(path: string, type: string, optional: boolean): D1ContractPath[] {
  const inner = objectBody(type.trim());
  if (inner === null) return [{ path, type, optional }];
  const members = objectMembers(inner);
  if (!members) return [{ path, type, optional }];
  const out: D1ContractPath[] = [{ path, type: 'object', optional }];
  for (const member of members) out.push(...flattenType(`${path}.${member.name}`, member.type, member.optional));
  return out;
}

function objectBody(type: string): string | null {
  if (!type.startsWith('{')) return null;
  let depth = 0;
  let inString = false;
  let quote = '';
  let escaped = false;
  for (let index = 0; index < type.length; index += 1) {
    const char = type[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) inString = false;
      continue;
    }
    if (char === '"' || char === "'") {
      inString = true;
      quote = char;
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        if (type.slice(index + 1).trim()) return null;
        return type.slice(1, index);
      }
    }
  }
  return null;
}

function objectMembers(body: string): Array<{ name: string; type: string; optional: boolean }> | null {
  const members: Array<{ name: string; type: string; optional: boolean }> = [];
  let index = 0;
  while (index < body.length) {
    while (index < body.length && /[\s,;]/.test(body[index])) index += 1;
    if (index >= body.length) break;
    const mark = index;
    const name = readMemberName(body, index);
    if (!name) return null;
    index = name.end;
    while (index < body.length && /\s/.test(body[index])) index += 1;
    let optional = false;
    if (body[index] === '?') {
      optional = true;
      index += 1;
      while (index < body.length && /\s/.test(body[index])) index += 1;
    }
    if (body[index] !== ':') return null;
    index += 1;
    const typed = readMemberType(body, index);
    if (!typed) return null;
    index = typed.end;
    if (index === mark) return null;
    members.push({ name: name.text, type: typed.text, optional });
  }
  return members;
}

function readMemberName(body: string, index: number): { text: string; end: number } | null {
  const quote = body[index];
  if (quote === '"' || quote === "'") {
    let end = index + 1;
    let escaped = false;
    while (end < body.length) {
      const char = body[end];
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) return { text: body.slice(index + 1, end), end: end + 1 };
      end += 1;
    }
    return null;
  }
  const match = /^[A-Za-z_$][\w$]*/.exec(body.slice(index));
  if (!match) return null;
  return { text: match[0], end: index + match[0].length };
}

function readMemberType(body: string, start: number): { text: string; end: number } | null {
  let index = start;
  while (index < body.length && /\s/.test(body[index])) index += 1;
  const from = index;
  let depthBrace = 0;
  let depthBracket = 0;
  let depthParen = 0;
  let inString = false;
  let quote = '';
  let escaped = false;
  while (index < body.length) {
    const char = body[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) inString = false;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      inString = true;
      quote = char;
      index += 1;
      continue;
    }
    const flat = depthBrace === 0 && depthBracket === 0 && depthParen === 0;
    if (flat && (char === ',' || char === ';')) break;
    if (char === '{') depthBrace += 1;
    else if (char === '}') {
      if (depthBrace === 0) break;
      depthBrace -= 1;
    } else if (char === '[') depthBracket += 1;
    else if (char === ']') {
      if (depthBracket === 0) break;
      depthBracket -= 1;
    } else if (char === '(') depthParen += 1;
    else if (char === ')') {
      if (depthParen === 0) break;
      depthParen -= 1;
    }
    index += 1;
  }
  const text = body.slice(from, index).replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return { text, end: index };
}

function pageCitations(needs: unknown, pageId: string): Array<{ journeyId: string; stepId: string }> {
  if (!isRecord(needs) || !Array.isArray(needs.pages)) return [];
  const page = needs.pages.find(item => isRecord(item) && item.pageId === pageId);
  if (!isRecord(page)) return [];
  const out: Array<{ journeyId: string; stepId: string }> = [];
  for (const bucket of ['reads', 'writes']) {
    const rows = page[bucket];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!isRecord(row)) continue;
      for (const ref of stringList(row.from)) {
        const match = /^journey:([^/]+)\/([^/]+)$/.exec(ref);
        if (match) out.push({ journeyId: match[1], stepId: match[2] });
      }
    }
  }
  return out;
}

function ruleMissing(ruleId: string, path: string): D1SourceFinding {
  return {
    code: 'RULE_TEXT_ABSENT',
    path,
    message: `Rule ${ruleId} has no text in ${path}. The usecase was not sent to the model.`,
  };
}

function rememberFile(files: D1SourceText[], path: string, text: string): void {
  if (!path || !text || files.some(item => item.path === path)) return;
  files.push({ path, text });
}

async function take(
  project: number,
  path: string,
  kind: 'defs' | 'json',
  digests: readonly D1SourceDigest[],
  findings: D1SourceFinding[],
  hashes: D1SourceHash[],
  files: D1SourceText[],
): Promise<unknown | null> {
  const opened = await openVerified(project, path, digests);
  if ('finding' in opened) {
    findings.push(opened.finding);
    return null;
  }
  rememberFile(files, path, opened.text);
  if (path.includes('/web/contracts/')) {
    hashes.push({ path, sha256: opened.sha256 });
    return opened.text;
  }
  const parsed = parseD1Source(opened.text, kind);
  if (parsed == null) {
    findings.push(absent(path, `Source ${path} did not parse. The usecase was not sent to the model.`));
    return null;
  }
  hashes.push({ path, sha256: opened.sha256 });
  return parsed;
}

async function openVerified(
  project: number,
  path: string,
  digests: readonly D1SourceDigest[],
): Promise<{ text: string; sha256: string } | { finding: D1SourceFinding }> {
  const digest = digests.find(item => item.path === path);
  if (!digest) return { finding: absent(path, `Source ${path} has no snapshot hash. The usecase was not sent to the model.`) };
  const text = await readLogical(project, path);
  if (text == null) return { finding: absent(path) };
  const sha256 = await sha256Text(text);
  if (!digest.sha256 || digest.sha256 !== sha256 || digest.state === 'missing') return { finding: changed(path) };
  return { text, sha256 };
}

async function readSource(project: number, path: string): Promise<string | null> {
  if (path.includes('/_') && path.includes('_/')) return readCatalogText(path.startsWith('/') ? path : `/${path}`);
  return readLogical(project, path);
}

async function readLogical(project: number, logicalPath: string): Promise<string | null> {
  const info = artifactFile(project, qualifyDefPath(project, logicalPath));
  if (!info) return null;
  return readText(info);
}

async function readCatalogText(source: string): Promise<string | null> {
  const info = catalogInfo(source);
  if (!info) return null;
  return readText(info);
}

/**
 * d1_433: the entities the L4 step of an operation lists in `affects`. The act steps of the entity with that effect (a transition: that `transitionRef`) all say it:
 * a usecase serves every step of its entity and operation (d1_291), so an entity only one of the steps lists is the step's, not the usecase's. Sorted. Empty when no step says it.
 */
export function affectsOfOperation(journeys: readonly JourneyView[], entityId: string, operation: string, transitionRef: string): string[] {
  const steps = journeys.flatMap(journey => journey.steps).filter(step => step.kind === 'act'
    && step.entity === entityId
    && step.effect === operation
    && (operation !== 'transition' || step.transitionRef === transitionRef));
  if (!steps.length) return [];
  return steps[0].affects.filter(id => id !== entityId && steps.every(step => step.affects.includes(id))).sort();
}

function journeyView(journeyId: string, path: string, body: unknown): JourneyView | null {
  if (!isRecord(body)) return null;
  const business = isRecord(body.business) ? body.business : null;
  if (!business) return null;
  const steps: JourneyStepView[] = [];
  if (Array.isArray(business.steps)) {
    for (const step of business.steps) {
      if (!isRecord(step) || typeof step.stepId !== 'string') continue;
      steps.push({
        stepId: step.stepId,
        kind: typeof step.kind === 'string' ? step.kind : '',
        entity: typeof step.entity === 'string' ? step.entity : '',
        effect: typeof step.effect === 'string' ? step.effect : '',
        affects: stringList(step.affects),
        transitionRef: typeof step.transitionRef === 'string' ? step.transitionRef : '',
        description: typeof step.description === 'string' ? step.description : '',
      });
    }
  }
  return {
    journeyId,
    path,
    actorRef: typeof business.actorRef === 'string' ? business.actorRef : '',
    goal: typeof business.goal === 'string' ? business.goal : '',
    steps,
  };
}

function journeyIdFromPath(path: string, moduleName: string): string {
  const prefix = `l4/${moduleName}/journeys/`;
  if (!path.startsWith(prefix) || !path.endsWith('.defs.ts')) return '';
  const id = path.slice(prefix.length, -'.defs.ts'.length);
  if (!id || id.includes('/') || id === 'index') return '';
  return id;
}

function outboundEvents(value: unknown): D1OutboundEvent[] {
  if (!isRecord(value) || !Array.isArray(value.outbound)) return [];
  const out: D1OutboundEvent[] = [];
  for (const item of value.outbound) {
    if (!isRecord(item)) continue;
    const eventId = typeof item.event === 'string' ? item.event : typeof item.eventId === 'string' ? item.eventId : '';
    const on = typeof item.on === 'string' ? item.on : '';
    if (!eventId || !on) continue;
    const event: D1OutboundEvent = { eventId, on };
    if (typeof item.kind === 'string') event.kind = item.kind;
    if (typeof item.to === 'string') event.to = item.to;
    if (typeof item.description === 'string') event.description = item.description;
    out.push(event);
  }
  return out;
}

function ruleTexts(value: unknown): Record<string, string> | null {
  if (!isRecord(value) || !isRecord(value.rules)) return null;
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value.rules)) {
    if (typeof item === 'string') out[key] = item;
    else if (item !== undefined) out[key] = JSON.stringify(item);
  }
  return out;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function absent(path: string, message?: string): D1SourceFinding {
  return {
    code: 'SOURCE_ABSENT',
    path,
    message: message || `Source ${path} is absent. The usecase was not sent to the model.`,
  };
}

function changed(path: string): D1SourceFinding {
  return {
    code: 'SOURCE_CHANGED',
    path,
    message: `Source ${path} changed after the approved snapshot. The usecase was not sent to the model.`,
  };
}
