/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/requests50/context.ts" enhancement="_blank"/>

// What the model sees to write the request service (BFF) of one page: the contract (routes, JSDoc, types,
// rules, access), the request-service def, the recipe attempt, the generated usecases it may call, the rule
// texts and the platform signatures.

import { MONEY_IMPORT, MONEY_SOURCE_REF, moneyPathsOf, moneySection } from '/_102021_/l2/agentMaterializeL1/helpers/moneyContext.js';
import { CM_CLIENT_IMPORT, CM_REFUSAL, CM_SERVE_RULES } from '/_102021_/l2/agentMaterializeL1/helpers/cmClientText.js';
import { serveWithoutOnceProblems } from '/_102021_/l2/agentMaterializeL1/helpers/cmServeOnce.js';
import { keptRefusalText } from '/_102021_/l2/agentMaterializeL1/helpers/keptRefusal.js';
import { stage2 } from '/_102021_/l2/agentMaterializeL1/helpers/m12Stage2.js';
import { usecaseInputsOf, type M12InputField } from '/_102021_/l2/agentMaterializeL1/helpers/m12Required.js';
import { connectionCatalogSource, isCatalogImport, siblingDeclarationImports } from '/_102021_/l2/agentMaterializeL1/helpers/catalogSource.js';
import { isRecord, parseDefinitionSource } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { systemIdentity } from '/_102021_/l2/helpers/l1Defs/disclosure.js';
import { requestsObjectBodies } from '/_102021_/l2/agentMaterializeL1/helpers/codeScan.js';
import { secretSourceProblems, secretSourceSection, secretSourcesOf, type SecretSourceRow } from '/_102021_/l2/agentMaterializeL1/helpers/secretSource.js';
import { catalogOperations } from '/_102021_/l2/agentMaterializeL1/emitters/connectionCatalog.js';
import { resolveInputType } from '/_102021_/l2/agentMaterializeL1/emitters/typeResolve.js';
import { PLATFORM_FILES } from '/_102021_/l2/agentMaterializeL1/emitters/context.js';
import { recordFieldFromGrant, recordFieldsFromGrant, scopeJoins } from '/_102021_/l2/agentMaterializeL1/emitters/emit.js';
import { arrivalUpsertProblems, catchCauseProblems, externalVersionConversionProblems, emptyCastProblems, emptyRequiredProblems, gatewayBypassProblems, recordCastProblems, requestRepositoryProblems, importSpecifiers, staticPlainErrorProblems, unknownUsecaseImportProblems, upstreamThrowWithoutReadProblems, moduleGatewayNames, repositoryPortNames, repositoryProblems, usesNodeBuiltin } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { moduleMdmLinksSection } from '/_102021_/l2/agentMaterializeL1/helpers/m12MdmLinks.js';
import { READ_NEVER_FAILS } from '/_102021_/l2/agentMaterializeL1/helpers/readNeverFails.js';
import { readOptional } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { contractFile, fileRef, infoOfRef, rulesFile } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { l4Process } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/context.js';
import { withoutComments } from '/_102021_/l2/agentMaterializeL1/helpers/codeTokens.js';
import { typeLeakProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { pageJourneyIds, processReceives, routeReachableOperations, processStartEvent, usecaseOperationNames } from '/_102021_/l2/agentMaterializeL1/helpers/workflowReach.js';
import { moduleSpecifier, workflowFile } from '/_102021_/l2/agentMaterializeL1/emitters/workflowEmit.js';
import { routeChildWrites } from '/_102021_/l2/agentMaterializeL1/emitters/processPorts.js';
import { affectedWritesOf, l4RecordOf } from '/_102021_/l2/agentMaterializeL1/steps/requests50/affectedWrites.js';
import { childRecordsOf, usecaseStringVersion } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';
import { dependencyUnits, recipeDraft, type M12Context, type M12RuleNotApplicable } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { readNotApplicable, type M12Repair } from '/_102021_/l2/agentMaterializeL1/helpers/m12ModelUnits.js';
import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { MDM_FACADE_REF, MDM_MODULE_REF, MDM_ONTOLOGY_REF, exportSignatures, mdmContextSection, mdmPlatformApiSection, ruleTexts, sessionCompanyAnchor } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';
import { contractRoutes, type M12ContractRoute } from '/_102021_/l2/agentMaterializeL1/steps/tests60/context.js';
import { routeUpsertsOf, upsertSection, type RouteUpsert } from '/_102021_/l2/agentMaterializeL1/steps/requests50/arrivalUpsert.js';
import { mdmPlatformCatalog } from '/_102034_/l4/ontology/platform.defs.js';
import { serveRowOf, serveSourceOf } from '/_102021_/l2/agentMaterializeL1/steps/requests50/serveSource.js';
import { REGISTRATION_REF, onboardingModuleId, registrationAccessSection } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/context.js';
import { consumeMessageTypeName } from '/_102021_/l2/agentMaterializeL1/emitters/connectionCatalog.js';
import { ns5ArrivalEffects, ns5ArrivalWriteEffects } from '/_102035_/l2/solution/arrivalEffects.js';
import { integrationLogicalPath, integrationOf } from '/_102021_/l2/helpers/connections/catalogResolve.js';
import { catalogFilePath, catalogImportPath } from '/_102020_/l2/helpers/connections/catalogPath.js';
import { enumMapProblems, enumMapSection, externalEnumPairs, unpairedProblems, type ExternalEnumPair } from '/_102021_/l2/agentMaterializeL1/helpers/externalEnums.js';

export const M12_REQUEST_TOOL = 'writeRequestService' as const;
export const M12_REQUEST_TOOL_DESCRIPTION = 'Return the whole request service TypeScript file of the page, and the listed rules that do not apply to it';

function section(title: string, body: string): string {
  return `## ${title}\n\n${body.trim()}\n`;
}

/** Prompt copy of the request def: no route `doc` (the contract already has it), and `{ field, path }` as one text when the two are the same. */
function requestPromptData(data: Record<string, unknown>): Record<string, unknown> {
  const copy = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
  if (!Array.isArray(copy.requests)) return copy;
  copy.requests = copy.requests.map(row => {
    if (!isRecord(row)) return row;
    const next = { ...row };
    delete next.doc;
    if (next.output !== undefined) next.output = compactOutputFields(next.output);
    return next;
  });
  return copy;
}

/** An output field entry whose `field` equals `path` (and is not `unresolved`) is that text. Anything else is walked as it is. */
function compactOutputFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compactOutputFields);
  if (!isRecord(value)) return value;
  const keys = Object.keys(value);
  if (keys.length === 2 && keys.includes('field') && keys.includes('path') && typeof value.field === 'string' && typeof value.path === 'string') {
    if (value.field !== 'unresolved' && value.field === value.path) return value.field;
    return { field: value.field, path: value.path };
  }
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) next[key] = compactOutputFields(child);
  return next;
}

/** Entities the routes touch: `entity` on each output block, plus `entityId` of each cited usecase. Compared without case. */
function routeEntities(data: Record<string, unknown>, usecases: readonly M12Unit[]): Set<string> {
  const names = new Set<string>();
  const rows = Array.isArray(data.requests) ? data.requests.filter(isRecord) : [];
  for (const row of rows) collectEntities(row.output, names);
  for (const item of usecases) {
    const entityId = String(item.definition.data.entityId ?? '');
    if (entityId) names.add(entityId.toLowerCase());
  }
  return names;
}

function collectEntities(value: unknown, names: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectEntities(item, names);
    return;
  }
  if (!isRecord(value)) return;
  if (typeof value.entity === 'string' && value.entity) names.add(value.entity.toLowerCase());
  for (const child of Object.values(value)) collectEntities(child, names);
}

function fence(lang: string, text: string): string {
  return `\`\`\`${lang}\n${text.trim()}\n\`\`\``;
}

/** Keys a route file never reads: the usecase owns capabilities, transitions and lifecycle. */
const ONTOLOGY_KEYS_DROPPED = ['capabilities', 'transitions', 'lifecycleStates'] as const;

/** Problems shown in one repair prompt. The receipt keeps the full list. */
const REPAIR_PROBLEM_LIMIT = 4000;

/** Compact ontology for the prompt: the record minus the three keys a route does not read. Null when the file is not a JSON record. */
function ontologyForPrompt(source: string): string | null {
  const match = /=\s*(\{[\s\S]*\})\s*as const/.exec(source);
  if (!match) {
    console.warn('ontology record is not JSON: no object before `as const`');
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(match[1]);
  } catch (error) {
    console.warn(`ontology record is not JSON: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
  if (!isRecord(value)) return null;
  const copy: Record<string, unknown> = { ...value };
  for (const key of ONTOLOGY_KEYS_DROPPED) delete copy[key];
  return ['This is the ontology of the entity.', fence('json', JSON.stringify(copy))].join('\n\n');
}

/** The problem list of one repair prompt, at most REPAIR_PROBLEM_LIMIT characters, plus a count of what was left out. */
function repairProblemText(problems: readonly string[]): string {
  const kept: string[] = [];
  let used = 0;
  let index = 0;
  for (; index < problems.length; index += 1) {
    const line = `- ${problems[index]}`;
    const next = used + (kept.length > 0 ? 1 : 0) + line.length;
    if (next > REPAIR_PROBLEM_LIMIT) break;
    kept.push(line);
    used = next;
  }
  // One problem longer than the limit still shows, cut, instead of an empty list.
  if (kept.length === 0 && problems.length > 0) {
    kept.push(`- ${problems[0]}`.slice(0, REPAIR_PROBLEM_LIMIT));
    index = 1;
  }
  const omitted = problems.length - index;
  if (omitted > 0) kept.push(`${omitted} more problems omitted`);
  return kept.join('\n');
}

export interface M12RequestContext {
  pageId: string;
  /** `export interface <Page>Contracts` of the page contract: the type `requests` is checked against. A serve route puts the explicit requests type here. */
  contractsInterface: string;
  /** The import specifier of the page contract (`/_P_/l2/<mod>/web/contracts/<page>.defs.js`). A serve route puts the catalog specifier here. */
  contractSpecifier: string;
  header: string;
  routes: M12ContractRoute[];
  contractRef: string;
  /** Routes whose input carries an MDM entity no usecase owns: the request writes it through `ctx.mdm`. */
  mdmInputs: M12MdmInput[];
  /** Routes that reach an operation of a workflow process: they call its service (§11). */
  workflowRoutes: M12WorkflowRoute[];
  /** Enum fields of an external entity whose values differ from the catalog and need a typed map (d1_198). */
  externalEnums: ExternalEnumPair[];
  /** Serve routes that name usecases (`uses`): the body must call every one of them (d1_201, d1_230). */
  serveUses: Array<{ route: string; uses: string[] }>;
  /** d1_347 s7 (stage 2): the routes served to the cm, whose function repeats by `once` (the gate asks for the call). */
  cmServeRoutes?: string[];
  /** d1_351: the secret input of an external usecase a route calls, read from the record of the entity that owns it (the def's `secretFrom`). */
  secretSources?: SecretSourceRow[];
  /** Routes of an arrival that creates and updates an entity by its key (d1_232): the body must look the record up first. */
  arrivalUpserts: RouteUpsert[];
  human: string;
}

/** An entity of the module kept in the platform MDM that no usecase reads or writes. */
export interface M12UnownedMdmEntity {
  entityId: string;
  /** Its member name in a contract (`participante` for Participante). */
  key: string;
  /** The own-scope grants anchored on it (the record of the logged person), and the field the scope writes. */
  anchor: { grantIds: string[]; recordField: string } | null;
}

export interface M12MdmInput {
  route: string;
  entityId: string;
  key: string;
}

/** MDM entities of the module (`storageTarget: "mdm"`), owned or not. The source `unownedMdmEntities` filters. */
export function moduleMdmEntities(units: readonly M12Unit[]): Array<{ entityId: string; key: string }> {
  return units
    .filter(unit => unit.definition.artifactType === 'domainEntity' && unit.definition.data.storageTarget === 'mdm')
    .map(unit => String(unit.definition.data.entityId ?? unit.definition.artifactId))
    .filter(entityId => entityId.length > 0)
    .map(entityId => ({ entityId, key: entityId[0].toLowerCase() + entityId.slice(1) }));
}

function contractNamesEntity(contractText: string, entity: { entityId: string; key: string }): boolean {
  return new RegExp(`\\b(?:${entity.key}|${entity.entityId})\\b`, 'u').test(contractText);
}

/** Usecase ids the request def calls: `uses` / `usecaseRef` on each route, and the basename of each dependency. */
function requestCalledUsecaseIds(request: { data?: Record<string, unknown>; dependencies?: readonly string[] }): Set<string> {
  const ids = new Set<string>();
  const rows = Array.isArray(request.data?.requests) ? request.data.requests.filter(isRecord) : [];
  for (const row of rows) {
    if (Array.isArray(row.uses)) for (const id of row.uses) ids.add(String(id));
    if (row.usecaseRef) ids.add(String(row.usecaseRef));
  }
  for (const dep of request.dependencies ?? []) {
    const name = dep.split('/').pop()?.replace(/\.defs\.ts$/u, '') ?? '';
    if (name) ids.add(name);
  }
  return ids;
}

function usecaseUnitMatches(unit: M12Unit, ids: Set<string>): boolean {
  if (unit.definition.artifactType !== 'usecase') return false;
  return [unit.unitId, String(unit.definition.data.usecaseId ?? ''), String(unit.definition.artifactId ?? '')].some(id => id.length > 0 && ids.has(id));
}

/** MDM entities of the module whose usecase the request def calls. */
function mdmEntitiesCalledByRequest(request: { data?: Record<string, unknown>; dependencies?: readonly string[] }, units: readonly M12Unit[]): Array<{ entityId: string; key: string }> {
  const ids = requestCalledUsecaseIds(request);
  const entityIds = new Set(units.filter(unit => usecaseUnitMatches(unit, ids)).map(unit => String(unit.definition.data.entityId ?? '')).filter(Boolean));
  return moduleMdmEntities(units).filter(entity => entityIds.has(entity.entityId));
}

/**
 * Platform MDM APIs for a request whose def calls a usecase of an MDM entity. Empty when it calls none, and empty
 * when an unowned MDM entity is named in the contract: that path already includes `mdmContextSection`, which
 * carries the same lines. `request` is the request-service definition (`data` + `dependencies`); without it the
 * callers that still pass only the contract keep the previous filter.
 */
export function mdmPlatformSectionForRequest(contractText: string, units: readonly M12Unit[], ontologySource: string | null, facadeSource: string | null = null, moduleSource: string | null = null, request?: { data?: Record<string, unknown>; dependencies?: readonly string[] } | null): string {
  const cited = request
    ? mdmEntitiesCalledByRequest(request, units)
    : moduleMdmEntities(units).filter(entity => contractNamesEntity(contractText, entity));
  if (!cited.length) return '';
  if (unownedMdmEntities(units).some(entity => contractNamesEntity(contractText, entity))) return '';
  return section('The platform APIs for MDM data (source: the platform MDM facade)', mdmPlatformApiSection(ontologySource, facadeSource, moduleSource));
}

/**
 * The MDM entities of the module no usecase owns. inscricaoEvento (15/10): the D1 gave Participante no usecase, the
 * request prompt carried no MDM API, and `inscreverEmEvento` had nothing to write the participant with. Read from
 * the defs only: an entity with `storageTarget: "mdm"` and no usecase whose `entityId` is it.
 */
export function unownedMdmEntities(units: readonly M12Unit[]): M12UnownedMdmEntity[] {
  const owned = new Set(units.filter(unit => unit.definition.artifactType === 'usecase').map(unit => String(unit.definition.data.entityId ?? '')));
  const grants = units.filter(unit => unit.definition.artifactType === 'accessScope')
    .flatMap(unit => Array.isArray(unit.definition.data.grants) ? unit.definition.data.grants.filter(isRecord) : []);
  return moduleMdmEntities(units)
    .filter(entity => !owned.has(entity.entityId))
    .map(entity => {
      const entityId = entity.entityId;
      const anchored = grants.filter(grant => grant.scopeMode === 'own' && grant.anchorEntity === entityId);
      const recordField = anchored.map(grant => recordFieldFromGrant(grant)).find(Boolean) ?? '';
      return {
        entityId,
        key: entity.key,
        anchor: anchored.length ? { grantIds: anchored.map(grant => String(grant.grantId ?? '')), recordField } : null,
      };
    });
}

/** The prompt section for the unowned MDM entities a contract names; '' when it names none. */
export function unownedMdmSection(moduleName: string, entities: readonly M12UnownedMdmEntity[]): string {
  if (!entities.length) return '';
  const lines = [
    `No usecase of this module reads or writes ${entities.map(entity => entity.entityId).join(', ')}: they are kept in the platform`,
    'MDM, and this request service reads and writes them itself, through `ctx.mdm` (inside a command, through the',
    '`bound` ctx). A usecase that takes their id (a `<entity>Id` of another record) receives it from here.',
  ];
  for (const entity of entities) {
    lines.push('', `${entity.entityId} (\`${entity.key}\` in the contract), MDM type \`'${moduleName}.${entity.entityId}'\`:`);
    if (entity.anchor) {
      const field = entity.anchor.recordField;
      lines.push(
        `- It is the anchor of the own scope (${entity.anchor.grantIds.join(', ')}): the ${entity.entityId} of a session is the logged`,
        '  person. Its mdmId is `ctx.sessionContext.person.mdmId`, for any role (not `actorId`: when the login is not in the MDM it is the id of',
        `  the sign-in service)${field ? `, and the controller writes the value of the session into \`${field}\`` : ''}.`,
        `  Use it as the id of this ${entity.entityId}${field ? ` and as the \`${field}\` of a record you create` : ''}; never take it from the input and never create`,
        `  another ${entity.entityId} for the actor. No person in the session: \`new AppError('FORBIDDEN_ACTOR', 'You have no identity for this scope.', 403)\`.`,
      );
    }
    lines.push(
      `- A route whose input carries \`${entity.key}\`: \`ctx.mdm.entity.get({ mdmId })\` (null: \`NOT_FOUND\` 404), then`,
      '  `ctx.mdm.entity.update({ mdmId, expectedVersion: <the version read>, patch })` with the fields the input carries,',
      `  flat (below), then \`ctx.mdm.entity.attachRole(mdmId, '${moduleName}.${entity.entityId}')\` so the module finds it.`,
      `- A route whose output has \`${entity.key}\`: \`get\` it by the id the record carries and build the contract shape from the`,
      '  flat document the engine returns.',
    );
  }
  return lines.join('\n');
}

/** The grant ids a contract route lists in its `access`. */
export function routeGrantIds(contractText: string, route: string): string[] {
  const at = contractText.indexOf(`'${route}':`);
  if (at < 0) return [];
  const access = /\baccess\s*:\s*\{([^}]*)\}/u.exec(contractText.slice(at, at + 4000))?.[1] ?? '';
  const grants = /\bgrants\s*:\s*\[([^\]]*)\]/u.exec(access)?.[1] ?? '';
  return [...grants.matchAll(/['"]([A-Za-z0-9_]+)['"]/gu)].map(match => match[1]);
}

function returnedEntities(value: unknown, names: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) returnedEntities(item, names);
    return;
  }
  if (!isRecord(value)) return;
  const unresolved = value.kind === 'unresolved' || value.field === 'unresolved';
  if (!unresolved && typeof value.entity === 'string' && value.entity) names.add(value.entity);
  for (const child of Object.values(value)) returnedEntities(child, names);
}

function grantEntityRefs(grant: Record<string, unknown>): string[] {
  return Array.isArray(grant.entityRefs) ? grant.entityRefs.map(String) : [];
}

/**
 * d1_400 s3: entities a route reads only to calculate. Each is the entity of a cited usecase, absent from the
 * route output, and every grant of the route's actors that names it is `aggregateOnly`. '' when there is none,
 * so a prompt with no such source stays the text it had.
 */
export function aggregateReadLines(
  contractText: string,
  rows: readonly Record<string, unknown>[],
  usecases: readonly { id: string; entityId: string }[],
  grants: readonly Record<string, unknown>[],
): string {
  const byUsecase = new Map(usecases.filter(item => item.entityId).map(item => [item.id, item.entityId]));
  const lines: string[] = [];
  for (const row of rows) {
    const route = String(row.route ?? '');
    if (!route) continue;
    const returned = new Set<string>();
    returnedEntities(row.output, returned);
    const sources = new Set<string>();
    for (const id of Array.isArray(row.uses) ? row.uses.map(String) : []) {
      const entityId = byUsecase.get(id);
      if (entityId && !returned.has(entityId)) sources.add(entityId);
    }
    const named = grants.filter(grant => routeGrantIds(contractText, route).includes(String(grant.grantId ?? '')));
    const actors = new Set(named.map(grant => String(grant.actorRef ?? '')));
    const pool = grants.filter(grant => actors.has(String(grant.actorRef ?? '')));
    const covered = [...sources].filter(entityId => {
      const hits = pool.filter(grant => grantEntityRefs(grant).includes(entityId));
      return hits.length > 0 && hits.every(grant => String(grant.disclosure ?? '') === 'aggregateOnly');
    }).sort();
    if (covered.length) lines.push(`- ${route}: ${covered.join(', ')}`);
  }
  if (!lines.length) return '';
  return [
    'The actor reads these entities only to calculate (a total, a count, or a situation). The response never carries records or fields of them.',
    ...lines,
  ].join('\n');
}

/**
 * Who may call each route and what they may see (materializadorL1.md §9 and the own scope per entity). The controller
 * lets in a caller who holds ONE grant of the route; this service decides, by the grants the caller holds, which
 * records belong to them and which fields go back. '' when no route has a grant.
 */
export function accessSection(routes: readonly M12ContractRoute[], contractText: string, grants: readonly Record<string, unknown>[]): string {
  const byId = new Map(grants.map(grant => [String(grant.grantId ?? ''), grant]));
  const lines: string[] = [];
  let shared = false;
  for (const route of routes) {
    const ids = routeGrantIds(contractText, route.route).filter(id => byId.has(id));
    if (!ids.length) continue;
    const actors = new Set(ids.map(id => String(byId.get(id)!.actorRef ?? '')));
    if (actors.size > 1) shared = true;
    lines.push(`- ${route.route}:`);
    for (const id of ids) {
      const grant = byId.get(id)!;
      const mode = String(grant.scopeMode ?? '');
      const parts = [`${id}: actor \`${String(grant.actorRef ?? '')}\`, scope ${mode}`];
      if (mode === 'own') {
        const direct = Object.entries(recordFieldsFromGrant(grant)).map(([entityId, field]) => `${entityId}.${field} = the caller`);
        const joins = scopeJoins(grant).map(join => `${join.entityId} through ${join.steps.join(', then ')}`);
        if (direct.length) parts.push(`own records: ${direct.join('; ')}`);
        if (joins.length) parts.push(`own by join: ${joins.join('; ')}`);
      }
      const allowed = Array.isArray(grant.allowedFields) ? grant.allowedFields.map(String) : [];
      if (String(grant.disclosure ?? '') === 'fieldsOnly' && allowed.length) parts.push(`sees only: ${allowed.join(', ')}`);
      lines.push(`  - ${parts.join('; ')}`);
    }
  }
  if (!lines.length) return '';
  return [
    'The controller lets a caller in when they hold ONE grant of the route (the role of the grant is among',
    '`ctx.sessionContext.actorScope`: an item equal to the actor, or ending with `:<actor>`). The caller is',
    '`ctx.sessionContext.actorId`.',
    '- Own scope: when the caller holds only own grants for the route, the records of an entity listed under "own records"',
    '  are theirs when that column equals `ctx.sessionContext.actorId`; an entity "own by join" is theirs when the chain',
    '  reaches the caller (list the records of the first entity that are theirs, keep the ones the chain points to).',
    '  Apply it where the JSDoc says the route works on the caller\'s records; a route whose JSDoc lists public records',
    '  (published events, a catalog) lists them as the JSDoc says. An entity a broader grant the caller also holds',
    '  covers (organization, related) is not narrowed by an own grant.',
    // d1_368: a rule that only says who may use a screen is the grant the controller already applies; the route names it and does not check the session again.
    '- A rule that only says who may use a screen is applied by the controller\'s grant: name it in a comment where the route starts;',
    '  do not check `actorScope`, `activeCompanyId` or the session again for it.',
    ...(shared ? ['- A route of several roles returns to each caller only what their grants disclose ("sees only"): leave',
      '  out of the output a field none of the caller\'s grants allows, as the contract type permits.'] : []),
    '',
    ...lines,
  ].join('\n');
}

export interface M12WorkflowRoute {
  route: string;
  processId: string;
  operation: string;
  /** The import specifier of the workflow service of the process. */
  specifier: string;
  /** d1_275: the function of the process that receives the message of this route (the L4 `receives`); the route must call it. Absent for the others. */
  fn?: string;
}

/**
 * The routes of a page whose usecase is an operation of a workflow process (materializadorL1.md §11): the handler of
 * such a route calls the function of the process, which reuses the usecase. The operation of a usecase is
 * `Entidade.<operation>`, or `Entidade.<transitionRef>` for a transition, as the process def lists it.
 */
export function workflowRoutes(units: readonly M12Unit[], requestDef: Record<string, unknown>, project: number, moduleName: string, pageJourneys: ReadonlySet<string> | null = null): M12WorkflowRoute[] {
  const processes = units.filter(unit => unit.definition.artifactType === 'workflowProcess');
  if (!processes.length) return [];
  const usecaseOperation = new Map<string, string[]>();
  for (const unit of units.filter(item => item.definition.artifactType === 'usecase')) {
    usecaseOperation.set(unit.unitId, usecaseOperationNames(unit.definition.data));
  }
  const out: M12WorkflowRoute[] = [];
  const requests = Array.isArray(requestDef.requests) ? requestDef.requests.filter(isRecord) : [];
  for (const request of requests) {
    const route = String(request.route ?? '');
    for (const usecaseId of Array.isArray(request.uses) ? request.uses.map(String) : []) {
      for (const process of processes) {
        const operations = routeReachableOperations(process.definition.data, pageJourneys);
        const operation = (usecaseOperation.get(usecaseId) ?? []).find(op => operations.includes(op));
        if (!operation) continue;
        const processId = String(process.definition.data.processId ?? process.unitId);
        if (out.some(item => item.route === route && item.processId === processId)) continue;
        out.push({ route, processId, operation, specifier: moduleSpecifier(workflowFile(project, moduleName, processId)) });
      }
    }
  }
  return out;
}

/**
 * The serve routes whose message starts a process (d1_206): the L4 trigger `{ kind: 'event', event }` of a process equals the
 * `serves` mark of the route (`<connectionId>.<operationId>`). The route hands the message to the process instead of a
 * usecase, so it reaches the workflow service the same way a route of a page does.
 */
export function eventWorkflowRoutes(units: readonly M12Unit[], serves: readonly { route: string; serves: string }[], project: number, moduleName: string): M12WorkflowRoute[] {
  const out: M12WorkflowRoute[] = [];
  for (const process of units.filter(unit => unit.definition.artifactType === 'workflowProcess')) {
    const event = processStartEvent(process.definition.data);
    const processId = String(process.definition.data.processId ?? process.unitId);
    const specifier = moduleSpecifier(workflowFile(project, moduleName, processId));
    if (event) {
      for (const item of serves.filter(row => row.serves === event)) out.push({ route: item.route, processId, operation: `event ${event}`, specifier });
    }
    // d1_275: a route that serves the arrival a function of the process receives (the notice a wait ends on) hands the message to that function.
    for (const [arrival, fn] of processReceives(process.definition.data)) {
      for (const item of serves.filter(row => row.serves === arrival && !out.some(known => known.route === row.route && known.processId === processId))) {
        out.push({ route: item.route, processId, operation: `receives ${arrival}`, specifier, fn });
      }
    }
  }
  return out;
}

/**
 * d1_272: what the l4 says each function of a process does (`functions[].description` of the l4 workflows source the process def cites). The service
 * shows the signatures; the handler of a route calls "the function the l4 prose names for the step", and without that prose the model cannot tell them
 * apart (the process has four functions, and a route that adjusts a tool is not the one that opens the review). '' when the l4 does not describe them.
 */
async function processFunctionNotes(ctx: M12Context, processId: string): Promise<string> {
  const { project, module: moduleName } = ctx.run;
  const processUnit = ctx.units.find(item => item.definition.artifactType === 'workflowProcess' && String(item.definition.data.processId ?? item.unitId) === processId);
  const l4Ref = processUnit?.definition.dependencies.find(ref => ref.endsWith(`/l4/${moduleName}/workflows.defs.ts`)) ?? `_${project}_/l4/${moduleName}/workflows.defs.ts`;
  const text = l4Process(await ctx.read(l4Ref), processId);
  if (!text) return '';
  let functions: unknown;
  try { functions = (JSON.parse(text) as Record<string, unknown>).functions; } catch { return ''; }
  const lines = (Array.isArray(functions) ? functions : []).filter(isRecord)
    .filter(item => typeof item.functionId === 'string' && typeof item.description === 'string' && item.description)
    .map(item => `- ${String(item.functionId)}: ${String(item.description)}`);
  return lines.length ? ['What the l4 says each function does (choose the one that fits the step of the route):', ...lines].join('\n') : '';
}

/** A page whose routes reach a process and a file that never imports its workflow service. */
export function workflowRouteProblems(code: string, routes: readonly M12WorkflowRoute[]): string[] {
  const missing = new Map<string, M12WorkflowRoute[]>();
  for (const route of routes) if (!code.includes(route.specifier)) missing.set(route.specifier, [...(missing.get(route.specifier) ?? []), route]);
  // d1_275: the route of an arrival a process receives calls the function that receives it: importing the service is not calling it.
  const notCalled = routes.filter(route => route.fn && code.includes(route.specifier) && !new RegExp(`(?<![\\w$.])${route.fn}\\s*\\(`, 'u').test(withoutComments(code)));
  return [...notCalled.map(route => `${route.route} (${route.operation}) is the message the process ${route.processId} receives: call \`${route.fn}\` from \`${route.specifier}\` with it. Without that call the occurrence of the process never moves, and the write the function owns does not happen.`), ...[...missing.entries()].map(([specifier, items]) => `${items.map(item => `${item.route} (${item.operation})`).join(', ')} reach the process ${items[0].processId}: call its function from \`${specifier}\` (it reuses the usecase and keeps the occurrence), not the usecase alone.`)];
}

/** The routes of a contract whose input carries one of the unowned MDM entities. */
export function mdmInputRoutes(routes: readonly M12ContractRoute[], entities: readonly M12UnownedMdmEntity[]): M12MdmInput[] {
  return routes.flatMap(route => entities
    .filter(entity => route.inputFields.includes(entity.key))
    .map(entity => ({ route: route.route, entityId: entity.entityId, key: entity.key })));
}

/** A route that receives an unowned MDM entity and a file that never writes the MDM. */
export function mdmInputProblems(code: string, inputs: readonly M12MdmInput[]): string[] {
  if (!inputs.length || /\bmdm\.entity\.(?:update|create)\s*\(/u.test(code)) return [];
  return inputs.map(input => `Route ${input.route} receives \`${input.key}\` (${input.entityId}, kept in the platform MDM, with no usecase): write it with \`ctx.mdm.entity.update\` (see the MDM section), do not drop it.`);
}

const SERVES_MARK = /^([a-z][A-Za-z0-9]*)\.([a-z][A-Za-z0-9]*)$/u;

function connectionCatalogRef(connectionId: string): string {
  return catalogFilePath(connectionId);
}

function serveMarks(data: Record<string, unknown>): { connectionId: string; operationId: string; row: Record<string, unknown> }[] {
  const requests = Array.isArray(data.requests) ? data.requests.filter(isRecord) : [];
  const out: { connectionId: string; operationId: string; row: Record<string, unknown> }[] = [];
  for (const row of requests) {
    const mark = SERVES_MARK.exec(String(row.serves ?? ''));
    if (mark) out.push({ connectionId: mark[1], operationId: mark[2], row });
  }
  return out;
}

function typeBlocks(source: string): Map<string, string> {
  const starts = [...source.matchAll(/^export\s+(?:interface|type)\s+([A-Za-z_$][\w$]*)\b/gmu)];
  const blocks = new Map<string, string>();
  for (let index = 0; index < starts.length; index += 1) {
    const from = starts[index].index ?? 0;
    const to = index + 1 < starts.length ? (starts[index + 1].index ?? source.length) : source.length;
    let text = source.slice(from, to);
    const constant = text.search(/\nexport\s+const\b/u);
    if (constant >= 0) text = text.slice(0, constant);
    blocks.set(starts[index][1], text.trim());
  }
  return blocks;
}

/** `import type { A, B as C } from '<specifier>'` of a catalog file: name → specifier (the name the file uses). */
function importedTypeSpecifiers(source: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const match of source.matchAll(/^import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/gmu)) {
    for (const item of match[1].split(',')) {
      const name = item.trim().split(/\s+as\s+/u).pop()?.trim() ?? '';
      if (/^[A-Za-z_$][\w$]*$/u.test(name)) out.set(name, match[2]);
    }
  }
  return out;
}

/**
 * The types the roots cite, followed through the catalog file and (d1_272) through the files it imports them from: `entry: AssistantCatalogItem` of
 * a catalog type is declared in another file, with an index signature that makes every field the model reads from it `unknown`; without that
 * declaration the model reads a field that is not there and the compiler refuses `unknown` where a string is declared.
 */
async function citedTypes(source: string, roots: readonly string[], read: (ref: string) => Promise<string | null>): Promise<string> {
  const files = new Map<string, Map<string, string>>([['', typeBlocks(source)]]);
  const imports = importedTypeSpecifiers(source);
  const seen = new Set<string>();
  const pending = [...roots];
  const parts: string[] = [];
  const blockOf = async (name: string): Promise<string | undefined> => {
    const own = files.get('')?.get(name);
    if (own) return own;
    const specifier = imports.get(name);
    if (!specifier || !specifier.startsWith('/_')) return undefined;
    if (!files.has(specifier)) {
      const text = await read(specifier.replace(/\.js$/u, '.ts'));
      files.set(specifier, text ? typeBlocks(text) : new Map());
    }
    return files.get(specifier)?.get(name);
  };
  while (pending.length) {
    const name = pending.pop();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const block = await blockOf(name);
    if (!block) continue;
    parts.push(block);
    for (const match of block.matchAll(/\b[A-Z][A-Za-z0-9_]*\b/gu)) {
      if (!seen.has(match[0]) && await blockOf(match[0])) pending.push(match[0]);
    }
  }
  return parts.join('\n\n');
}

function entityOfServe(row: Record<string, unknown>): { entityId: string; effect: string } {
  // d1_232: what the line does to its entities is read by the one reader of the NS5, not from `entityRefs`, `writes` and `effect`.
  const first = ns5ArrivalEffects(row, 'serve')[0];
  return { entityId: first?.entityId || '', effect: first?.effects[0] || '' };
}

/** Entities a serve line writes, as the one reader of the NS5 lists them. `list` and `read` are not writes. */
function writtenEntityIds(row: Record<string, unknown> | null): string[] {
  if (!row) return [];
  const ids: string[] = [];
  for (const entry of ns5ArrivalEffects(row, 'serve')) {
    if (!entry.entityId || !ns5ArrivalWriteEffects(entry).length) continue;
    if (!ids.includes(entry.entityId)) ids.push(entry.entityId);
  }
  return ids;
}

function identityField(entity: M12Unit | undefined): string {
  if (!entity) return '';
  const system = systemIdentity(entity.definition);
  if (system) return system;
  const storage = isRecord(entity.definition.data.storage) ? entity.definition.data.storage : null;
  if (typeof storage?.idField === 'string') return storage.idField;
  return typeof entity.definition.data.idField === 'string' ? entity.definition.data.idField : '';
}

/** A repository port reads one record by id when it has `get(id)`, as the persistence recipe emits. No method list means that recipe. */
function portReadsById(port: M12Unit): boolean {
  const methods = port.definition.data.methods;
  if (!Array.isArray(methods) || methods.length === 0) return true;
  return methods.some(method => {
    if (typeof method === 'string') return method === 'get';
    if (!isRecord(method) || method.name !== 'get') return false;
    const params = Array.isArray(method.params) ? method.params.map(String) : [];
    return params.length === 0 || params.includes('id') || params.length === 1;
  });
}

function requestsTypeOfServe(routes: readonly { route: string; inputType: string; outputType: string; answer?: boolean }[]): string {
  // d1_347 s4: in stage 2 a route served to the cm answers with `CmServeAnswer<Output>` (the platform commits the answer, refusal included).
  const fields = routes.map(route => `'${route.route}': (input: ${route.inputType}, ctx: RequestContext) => Promise<${route.answer ? `CmServeAnswer<${route.outputType}>` : route.outputType}>`);
  return `{ ${fields.join('; ')} }`;
}

async function loadServeRequestContext(ctx: M12Context, unit: M12Unit, repair?: M12Repair): Promise<M12RequestContext> {
  const { project, module: moduleName } = ctx.run;
  const pageId = String(unit.definition.data.pageId ?? unit.unitId);
  const marks = serveMarks(unit.definition.data);
  const header = `/// <mls fileReference="${unit.outputRef}" enhancement="_blank"/>`;
  // The platform file, or the declaration of a system this module (or a sibling) declares and generated (d1_208).
  const byConnection = new Map<string, string>();
  const catalogRefs = new Map<string, { ref: string; importPath: string; origin: string }>();
  for (const mark of marks) {
    if (byConnection.has(mark.connectionId)) continue;
    const found = await connectionCatalogSource(ctx.read, project, moduleName, mark.connectionId);
    if (!found.source) throw new Error(`${found.problem?.code ?? 'CONNECTION_CATALOG_MISSING'}: ${found.problem?.detail ?? found.ref}`);
    byConnection.set(mark.connectionId, found.source);
    catalogRefs.set(mark.connectionId, { ref: found.ref, importPath: found.importPath, origin: found.origin });
  }
  const typed: { route: string; inputType: string; outputType: string; specifier: string; answer?: boolean }[] = [];
  const catalogSections: string[] = [];
  const routes: M12ContractRoute[] = [];
  for (const mark of marks) {
    const source = byConnection.get(mark.connectionId) ?? '';
    const operations = catalogOperations(source);
    const operation = operations?.find(item => item.operationId === mark.operationId);
    if (!operation || operation.direction !== 'serve') {
      throw new Error(`OPERATION_NOT_IN_CATALOG: ${mark.connectionId}.${mark.operationId} is not a serve operation of the connection catalog.`);
    }
    const route = String(mark.row.route ?? `${moduleName}.${mark.connectionId}.${mark.operationId}`);
    const specifier = catalogRefs.get(mark.connectionId)?.importPath ?? catalogImportPath(mark.connectionId);
    typed.push({ route, inputType: operation.inputType, outputType: operation.outputType, specifier, ...(stage2.on && mark.connectionId === 'cm' ? { answer: true } : {}) });
    routes.push({ route, kind: operation.kind === 'command' ? 'cmd' : 'qry', inputFields: [], actors: [], rules: [] });
    const flags = [
      `kind: ${operation.kind || 'unknown'}`,
      `reply: ${operation.reply || 'unknown'}`,
      `noRowLimit: ${operation.noRowLimit ? 'true' : 'false'}`,
      `hiddenFromAgents: ${operation.hiddenFromAgents ? 'true' : 'false'}`,
    ];
    const description = operation.description;
    catalogSections.push([
      `Operation ${mark.connectionId}.${mark.operationId} of route ${route}.`,
      description,
      flags.join('; '),
      'The input and output types, and the types of this catalog file they cite:',
      fence('ts', await citedTypes(source, [operation.inputType, operation.outputType], ctx.read)),
    ].filter(Boolean).join('\n'));
  }
  const contractsInterface = requestsTypeOfServe(typed);
  const catalogSpecifiers = [...new Set(typed.map(item => item.specifier))];
  const parts: string[] = [];
  parts.push(section('Task', [
    `Write the request service of the connection routes of module ${moduleName}, file \`${unit.outputRef}\`. There is no page contract.`,
    `It exports \`requests\`, typed exactly \`${contractsInterface}\` with \`import type { ${[...new Set(typed.flatMap(item => [item.inputType, item.outputType]))].sort().join(', ')} } from '${catalogSpecifiers[0] ?? ''}'\`${typed.some(item => item.answer) ? ` and \`import type { CmServeAnswer } from '${CM_CLIENT_IMPORT}'\`` : ''}: one async function per route, keyed by the route string.`,
    ...(typed.some(item => item.answer)
      ? ['Each function takes the whole catalog input. The function of a route served to the cm returns a `CmServeAnswer` of the catalog output; the function of any other route returns the catalog output. Do not drop a field of the input. Do not call fetch, callConnection or any HTTP client.', ...CM_SERVE_RULES]
      : ['Each function takes the whole catalog input and returns the catalog output. Do not drop a field of the input. Do not call fetch, callConnection or any HTTP client.']),
    '`ctx.requestMeta?.connection` describes the call that reached this route: `connectionId`, `operationId`, `context` (the person is `context.actorMdmId`) and an optional `idempotencyKey`. The type is `requestMeta.connection` on `RequestContext` (`/_102034_/l1/server/layer_2_controllers/contracts.js`). The engine already sets `context.actorMdmId`.',
    ...(marks.some(mark => (catalogRefs.get(mark.connectionId)?.origin ?? 'platform') !== 'platform') ? [
      // d1_218: the input of the serve of an outside system is the body that system sends; the module's vocabulary starts after this route.
      `The route${marks.filter(mark => (catalogRefs.get(mark.connectionId)?.origin ?? 'platform') !== 'platform').length > 1 ? 's' : ''} of a system outside the app (declared by a module): the input is the body the outside system sends, with its names and its shape (its declaration types it), handed over as it came. The route translates it into the input of the usecase or of the process it calls, which is in the vocabulary of the module, reading what the L4 says of the line (below).`,
      // d1_297: the public address of an outside system's arrival may carry one parameter; the platform hands it to the route.
      '`context.hookParams` (optional, `Record<string, string>`, at most one key, named by the module) holds the parameter of the public address the outside system called, only on these routes. When the L4 says the arrival knows something by its address, the route passes the whole message to the function of the process, and the value of the address stays in `ctx` (`Object.values(ctx.requestMeta?.connection?.context?.hookParams ?? {})[0]`, whatever the name of the key). The function reads that value. When it is absent or empty, refuse the call; never invent a value.',
    ] : []),
  ].join('\n')));
  parts.push(section('Connection catalog', catalogSections.join('\n\n')));
  const l4Ref = `_${project}_/l4/${moduleName}/integration.defs.ts`;
  const l4Source = await ctx.read(l4Ref);
  const l4Lines = marks.flatMap(mark => {
    const source = serveSourceOf(l4Source, mark.connectionId, mark.operationId);
    return source ? [{ route: String(mark.row.route ?? `${moduleName}.${mark.connectionId}.${mark.operationId}`), source }] : [];
  });
  if (l4Lines.length) {
    parts.push(section(`What the module does with the message of these routes (l4 ${l4Ref}, source)`, [
      'The l4 states, for each route, what the module does with the message. The route applies what touches the fields of its input and output.',
      ...l4Lines.map(item => [
        `Route ${item.route}:`,
        ...item.source.usedBy.map(text => `- usedBy: ${text}`),
        item.source.description ? `- description: ${item.source.description}` : '',
      ].filter(Boolean).join('\n')),
    ].join('\n\n')));
  }
  // d1_243: the description of each field of an entity the route writes, as the L4 ontology writes it.
  const written = [...new Set(marks.flatMap(mark => writtenEntityIds(serveRowOf(l4Source, mark.connectionId, mark.operationId))))];
  for (const entityId of written) {
    const ref = `_${project}_/l4/${moduleName}/ontology/${entityId}.defs.ts`;
    const text = await ctx.read(ref);
    const ontology = text ? (ontologyForPrompt(text) ?? fence('ts', text.slice(0, 20000))) : null;
    if (ontology) parts.push(section(`l4 ontology ${ref} (source)`, ontology));
  }
  const serveUses = marks.map(mark => ({
    route: String(mark.row.route ?? `${moduleName}.${mark.connectionId}.${mark.operationId}`),
    uses: Array.isArray(mark.row.uses) ? mark.row.uses.map(String).filter(Boolean) : [],
  })).filter(item => item.uses.length > 0);
  if (serveUses.length) {
    const named = new Set(serveUses.flatMap(item => item.uses));
    parts.push(section('Usecases of the routes (the def names them in `uses`: each route calls every one of its usecases)', [
      ...serveUses.map(item => `- ${item.route} → ${item.uses.join(', ')}`),
      'The route is the entrance for the connection: it checks the catalog input, calls each usecase listed here with it and returns the catalog output. A route that skips one of them drops what that usecase answers. Throwing `missingUsecase` or returning without the call is wrong.',
    ].join('\n')));
    for (const item of ctx.units.filter(candidate => candidate.definition.artifactType === 'usecase' && named.has(candidate.unitId))) {
      const shown = await usecaseSection(ctx, item, true);
      if (shown) parts.push(shown);
    }
  }
  const flows = eventWorkflowRoutes(ctx.units, marks.map(mark => ({
    route: String(mark.row.route ?? `${moduleName}.${mark.connectionId}.${mark.operationId}`),
    serves: `${mark.connectionId}.${mark.operationId}`,
  })), project, moduleName);
  for (const specifier of [...new Set(flows.map(item => item.specifier))]) {
    const items = flows.filter(item => item.specifier === specifier);
    const info = infoOfRef(specifier, project);
    const generated = info ? await readOptional(info) : null;
    const receiving = items.filter(item => item.fn);
    const processData = ctx.units.find(unit => unit.definition.artifactType === 'workflowProcess' && String(unit.definition.data.processId ?? unit.unitId) === items[0].processId)?.definition.data;
    const outsideArrival = processData ? [...processReceives(processData)].some(([arrival]) => (catalogRefs.get(arrival.slice(0, Math.max(0, arrival.indexOf('.'))))?.origin ?? 'platform') !== 'platform') : false;
    parts.push(section(`Workflow service of process ${items[0].processId} (${receiving.length === items.length ? 'the message of these routes is received by a function of it' : 'the message of these routes starts it'})`, [
      ...items.map(item => `- ${item.route}: ${item.operation}${item.fn ? ` → \`${item.fn}\`` : ''}`),
      '',
      ...(receiving.length ? [`The l4 says which function receives the message of ${receiving.map(item => item.route).join(', ')}: ${[...new Set(receiving.map(item => `\`${item.fn}\``))].join(', ')} (\`receives\`). Import it from \`${specifier}\` and build its input from the message. The command route opens \`ctx.data.moduleData.runInTransaction\`, builds the \`ctx\` bound to that transaction, and calls the function of the process inside it, passing that \`ctx\`. The function owns the occurrence and the writes this message carries (the draft, its tools), so the route calls no usecase for it and does not write them again; it returns the catalog output.`] : []),
      ...(outsideArrival ? ['The route passes the whole message to the function of the process, and the value of the address stays in `ctx`.'] : []),
      // d1_307: the kept refusal is for every function of a process a served route calls (the cm or a system outside), not only an arrival from outside.
      ...([stage2.on && items.every(item => marks.find(mark => String(mark.row.route ?? `${moduleName}.${mark.connectionId}.${mark.operationId}`) === item.route)?.connectionId === 'cm') ? CM_REFUSAL : keptRefusalText()]),
      ...(receiving.length === items.length ? [`Import from \`${specifier}\`.`] : [`Import from \`${specifier}\`. The route does not call a usecase for this message: it checks the catalog input as above and builds the input of the entry function of the process (the one that opens the occurrence, chosen by its signature and by the l4 prose) from the message. The command route opens \`ctx.data.moduleData.runInTransaction\`, builds the \`ctx\` bound to that transaction, and calls the function of the process inside it, passing that \`ctx\`. It returns the catalog output. The function owns the occurrence and the writes; the route does not repeat them.`]),
      generated ? fence('ts', exportSignatures(generated)) : '(the workflow service was not generated: the phase before this one failed for it)',
      ...(generated ? [await resolvedInputSection(ctx, generated)].filter(Boolean) : []),
      ...[await processFunctionNotes(ctx, items[0].processId)].filter(Boolean),
    ].join('\n')));
  }
  // d1_232: a route of an arrival that creates and updates an entity looks the record up by its key (a route a process owns leaves it to the process).
  const arrivalUpserts = (await Promise.all(marks.map(async mark => {
    const route = String(mark.row.route ?? `${moduleName}.${mark.connectionId}.${mark.operationId}`);
    if (flows.some(flow => flow.route === route)) return [];
    return routeUpsertsOf(route, serveRowOf(l4Source, mark.connectionId, mark.operationId), 'serve', entityId => ctx.read(`_${project}_/l4/${moduleName}/ontology/${entityId}.defs.ts`));
  }))).flat();
  if (arrivalUpserts.length) parts.push(section('Upserts of the routes (the arrival creates and updates the entity)', upsertSection(arrivalUpserts)));
  for (const mark of marks) {
    const target = entityOfServe(mark.row);
    if (target.effect !== 'create' || !target.entityId) continue;
    // The process the message starts owns the write and its repeat: no repeat path of the route.
    if (flows.some(flow => flow.route === String(mark.row.route ?? `${moduleName}.${mark.connectionId}.${mark.operationId}`))) continue;
    // d1_347 s4: a route served to the cm repeats by `once` (the rules above), not by a read by id.
    if (stage2.on && mark.connectionId === 'cm') continue;
    const port = ctx.units.find(item => item.definition.artifactType === 'repositoryPort' && String(item.definition.data.entityId ?? '') === target.entityId);
    if (!port || !portReadsById(port)) {
      throw new Error(`SERVE_READ_BY_ID_MISSING: the port of ${target.entityId} has no get by id, so a creating serve route has no repeat path.`);
    }
    const idField = identityField(ctx.units.find(item => item.definition.artifactType === 'domainEntity' && String(item.definition.data.entityId ?? item.definition.artifactId) === target.entityId));
    const portName = String(port.definition.data.interfaceName ?? port.definition.artifactId);
    const generated = await readOptional(port.output);
    const identity = idField ? `input.${idField}` : 'the input field whose name is the entity storage.idField';
    parts.push(section(`Repeat of ${String(mark.row.route ?? mark.operationId)} (creates ${target.entityId})`, [
      `Read the existing record by id through the entity port before writing: \`resolveRepository<${portName}>(bound, '${portName}')\`, importing the port from \`/${port.outputRef.replace(/\.ts$/u, '.js')}\`.`,
      `The identity comes from the input: \`${identity}\`. Call \`get\` with that id.`,
      'When the record exists, return what is stored and do not overwrite it. When it does not, write through the port with the id set from that same input field and return the output shape this catalog output type uses for a record written now.',
      'The response shape is only what the output type of this operation declares. Repeating the same identity is never an error.',
      generated ? fence('ts', exportSignatures(generated)) : '',
    ].filter(Boolean).join('\n')));
  }
  // d1_347 s7 (stage 2): a refusal that depends on a state that can change is returned BEFORE the `once`. The request service reads no repository (REQUEST_USES_REPOSITORY): it reads through the read functions of the
  // module, the `list`/`get` usecases of the entity the process of the route works on. They are shown here with import and signature.
  if (stage2.on) {
    const cmRoutes = new Set(typed.filter(item => item.answer).map(item => item.route));
    const entities = new Set(flows.filter(flow => cmRoutes.has(flow.route)).flatMap(flow => {
      const data = ctx.units.find(unit => unit.definition.artifactType === 'workflowProcess' && String(unit.definition.data.processId ?? unit.unitId) === flow.processId)?.definition.data;
      const occurrence = data && isRecord(data.occurrence) ? String(data.occurrence.entityId ?? '') : '';
      return occurrence ? [occurrence] : [];
    }));
    const reads = ctx.units.filter(unit => unit.definition.artifactType === 'usecase' && entities.has(String(unit.definition.data.entityId ?? '')) && ['list', 'get'].includes(String(unit.definition.data.operation ?? '')));
    if (reads.length) {
      parts.push(section('Read functions of the module (the state a refusal before `once` depends on)', [
        'To read a state that can change before the `once`, call one of these (the request service uses no repository). Import each from its path.',
      ].join('\n')));
      for (const item of reads) {
        const shown = await usecaseSection(ctx, item, false);
        if (shown) parts.push(shown);
      }
    }
  }
  const requestContext = await ctx.read(PLATFORM_FILES.requestContext);
  if (requestContext) {
    parts.push(section(`Platform ${PLATFORM_FILES.requestContext}`, [`Import from \`/${PLATFORM_FILES.requestContext.replace(/\.ts$/u, '.js')}\`.`, fence('ts', exportSignatures(requestContext))].join('\n\n')));
  }
  if (repair) {
    parts.push(section('Repair', [
      'The previous answer was refused. Fix exactly these problems and return the whole file again:',
      repairProblemText(repair.problems),
      repair.previous ? `\nPrevious answer:\n${fence('ts', repair.previous)}` : '',
    ].join('\n')));
  }
  return {
    pageId,
    contractsInterface,
    contractSpecifier: catalogSpecifiers[0] ?? '',
    header,
    routes,
    contractRef: catalogRefs.get(marks[0]?.connectionId ?? '')?.ref ?? connectionCatalogRef(marks[0]?.connectionId ?? pageId),
    mdmInputs: [],
    workflowRoutes: flows,
    externalEnums: [],
    serveUses,
    arrivalUpserts,
    ...(stage2.on ? { cmServeRoutes: typed.filter(item => item.answer).map(item => item.route) } : {}),
    human: parts.join('\n'),
  };
}

/** The rows of a request service that receive a module event (d1_217): `consumes: '<publisher>.<eventId>'`. */
export function consumeMarks(data: Record<string, unknown>): { from: string; eventId: string; mark: string; row: Record<string, unknown> }[] {
  const requests = Array.isArray(data.requests) ? data.requests.filter(isRecord) : [];
  const out: { from: string; eventId: string; mark: string; row: Record<string, unknown> }[] = [];
  for (const row of requests) {
    const mark = SERVES_MARK.exec(String(row.consumes ?? ''));
    if (mark) out.push({ from: mark[1], eventId: mark[2], mark: `${mark[1]}.${mark[2]}`, row });
  }
  return out;
}

const CONSUME_OUTPUT = '{ received: true }';

/** The type of `requests` of a page that receives events: one function per route, the message type each route declares and exports. */
export function requestsTypeOfConsume(routes: readonly { route: string; messageType: string }[]): string {
  return `{ ${routes.map(item => `'${item.route}': (input: ${item.messageType}, ctx: RequestContext) => Promise<${CONSUME_OUTPUT}>`).join('; ')} }`;
}

/** Thin payload of an organization catalogue event. Source: mls-102034/docs/moduleEvents.md:11. */
const ORGANIZATION_EVENT_PAYLOAD = '{ mdmId: string; version: number; status: string; tags: string[] }';

/** The catalog line (`eventId`, `on`) when `eventId` is one the platform publishes. Null otherwise. */
function platformCatalogEvent(eventId: string): { eventId: string; on: string } | null {
  const event = mdmPlatformCatalog.events.find(item => item.eventId === eventId);
  return event ? { eventId: event.eventId, on: event.on } : null;
}

/** The outbound event line of the publisher module's L4 and the entity it publishes. Throws a distinct error naming the module. */
async function publisherEventSource(ctx: M12Context, from: string, eventId: string): Promise<{ entityId: string; line: Record<string, unknown>; ontology: string }> {
  const { project } = ctx.run;
  const l4Ref = `_${project}_/${integrationLogicalPath(from)}`;
  const root = integrationOf(await ctx.read(l4Ref));
  if (!isRecord(root)) throw new Error(`PUBLISHER_NOT_DECLARED: module ${from} has no readable ${l4Ref}, so the message of the event ${from}.${eventId} is unknown. Generate the L4 of ${from} first.`);
  const line = (Array.isArray(root.outbound) ? root.outbound : []).filter(isRecord).find(row => row.kind === 'event' && (row.event === eventId || row.id === eventId));
  if (!line) throw new Error(`PUBLISHER_EVENT_NOT_DECLARED: module ${from} does not declare the event ${eventId} (outbound of ${l4Ref}).`);
  const entityId = String(line.on ?? '').split('.')[0] ?? '';
  if (!entityId) throw new Error(`PUBLISHER_EVENT_NOT_DECLARED: the event ${from}.${eventId} has no \`on\` entity in ${l4Ref}.`);
  const ontologyRef = `_${project}_/l4/${from}/ontology/${entityId}.defs.ts`;
  const source = await ctx.read(ontologyRef);
  if (!source) throw new Error(`PUBLISHER_ENTITY_UNREAD: ${ontologyRef} (the entity ${entityId} of the event ${from}.${eventId}) could not be read.`);
  return { entityId, line, ontology: ontologyForPrompt(source) ?? source };
}

/**
 * The request service of a page whose routes receive module events (d1_217). The model declares and exports the type of each message
 * from the entity the publisher writes (source below), and each route calls the usecase of the line, in the transaction.
 */
async function loadConsumeRequestContext(ctx: M12Context, unit: M12Unit, repair?: M12Repair): Promise<M12RequestContext> {
  const { project, module: moduleName } = ctx.run;
  const pageId = String(unit.definition.data.pageId ?? unit.unitId);
  const marks = consumeMarks(unit.definition.data);
  const header = `/// <mls fileReference="${unit.outputRef}" enhancement="_blank"/>`;
  const l4Ref = `_${project}_/${integrationLogicalPath(moduleName)}`;
  const l4 = integrationOf(await ctx.read(l4Ref));
  const inbound = isRecord(l4) && Array.isArray(l4.inbound) ? l4.inbound.filter(isRecord) : [];
  const routes = marks.map(item => ({ route: String(item.row.route ?? `${moduleName}.${item.from}.${item.eventId}`), messageType: consumeMessageTypeName(item.mark), item }));
  const contractsInterface = requestsTypeOfConsume(routes);
  const parts: string[] = [];
  parts.push(section('Task', [
    `Write the request service of the routes of module ${moduleName} that receive events of module ${pageId}, file \`${unit.outputRef}\`. There is no page contract.`,
    `It exports \`requests\`, typed exactly \`${contractsInterface}\`: one async function per route, keyed by the route string.`,
    `Before \`requests\`, export the message type of each route: ${routes.map(item => `\`${item.messageType}\``).join(', ')}, the ENVELOPE the runtime passes to the route: \`{ eventId: string; ref: { module: string; eventId: string }; publishedAt: string; payload: { … }; actor?: { kind: 'person' | 'agent'; id: string }; requestId?: string }\`. \`payload\` is the record the publisher wrote (the entity is below): declare in it only the fields this route uses; the record carries more and that is accepted. Never put the fields of the entity at the top level of the message: the runtime does not put them there.`,
    'Each function first checks every field of `input.payload` it uses (present and of the right type) and throws a distinct error naming the field when one is missing or wrong, never filling a default value; then, inside `ctx.data.moduleData.runInTransaction`, it calls the usecase of its line with what `input.payload` carries and returns `{ received: true }`. Do not call fetch or any HTTP client.',
  ].join('\n')));
  for (const item of routes) {
    const line = inbound.find(row => row.kind === 'event' && row.from === item.item.from && (row.event === item.item.eventId || row.id === item.item.eventId));
    const inboundText = line ? `What this module does with it (inbound line of ${l4Ref}):\n${fence('json', JSON.stringify(line, null, 2))}` : `(no inbound line of ${l4Ref} names this event)`;
    if (item.item.from === 'organization') {
      const catalog = platformCatalogEvent(item.item.eventId);
      if (!catalog) throw new Error(`PLATFORM_EVENT_NOT_IN_CATALOG: event ${item.item.eventId} is not declared in mdmPlatformCatalog.events (mls-102034/l4/ontology/platform.defs.ts).`);
      parts.push(section(`Event ${item.item.mark} (l4, source)`, [
        inboundText,
        `What the platform catalog declares:\n${fence('json', JSON.stringify(catalog, null, 2))}`,
        `The payload is \`${ORGANIZATION_EVENT_PAYLOAD}\`. The data of the entity comes from the usecase (the facade \`get\`), never from the payload.`,
      ].join('\n\n')));
    } else {
      const published = await publisherEventSource(ctx, item.item.from, item.item.eventId);
      parts.push(section(`Event ${item.item.mark} (l4, source)`, [
        inboundText,
        `What the publisher declares (outbound line of module ${item.item.from}):\n${fence('json', JSON.stringify(published.line, null, 2))}`,
        `The entity ${published.entityId} the publisher writes, whose record is the message:\n${fence('json', published.ontology)}`,
      ].join('\n\n')));
    }
    const maps = inboundMapsOf(item.item.row);
    if (maps.length) {
      const fixed = maps.some(map => 'value' in map);
      parts.push(section(`Mapped fields of ${item.route} (inboundMaps)`, [
        'The usecase receives each of these fields only from the named path of `input.payload`, checked for presence and type like every other field of the payload, with no default value, no literal and no other path. A field of the usecase that is not listed here stays as it is today.',
        // d1_425: a fixed value is the one exception: the def says it, the route writes exactly that literal.
        ...(fixed ? ['A field listed as a fixed value is the exception: the event says it and the record of the publisher does not. Do not read it from `input.payload`. Write exactly that literal, as the def spells it, in the call of the usecase.'] : []),
        ...maps.map(map => 'value' in map
          ? `- \`${map.field}\` (a field of this module) is the fixed value ${JSON.stringify(map.value)}.`
          : `- \`${map.field}\` (a field of this module) comes from \`input.payload.${payloadPathOf(map.from)}\` (the record the publisher wrote).`),
      ].join('\n')));
    }
  }
  const serveUses = routes.map(item => ({ route: item.route, uses: Array.isArray(item.item.row.uses) ? item.item.row.uses.map(String).filter(Boolean) : [] })).filter(item => item.uses.length > 0);
  if (serveUses.length) {
    const named = new Set(serveUses.flatMap(item => item.uses));
    parts.push(section('Usecases of the routes (the def names them in `uses`: each route calls every one of its usecases)', [
      ...serveUses.map(item => `- ${item.route} → ${item.uses.join(', ')}`),
      'The route is the entrance for the event: it calls the usecase with the message and returns. A route that does not call its usecase does nothing. Throwing `missingUsecase` or returning without the call is wrong.',
    ].join('\n')));
    for (const item of ctx.units.filter(candidate => candidate.definition.artifactType === 'usecase' && named.has(candidate.unitId))) {
      const shown = await usecaseSection(ctx, item, true);
      if (shown) parts.push(shown);
    }
  }
  const arrivalUpserts = (await Promise.all(marks.map(item => routeUpsertsOf(
    String(item.row.route ?? `${moduleName}.${item.mark}`),
    inbound.find(row => row.kind === 'event' && row.from === item.from && (row.event === item.eventId || row.id === item.eventId)) ?? null,
    'inbound',
    entityId => ctx.read(`_${project}_/l4/${moduleName}/ontology/${entityId}.defs.ts`),
  )))).flat();
  if (arrivalUpserts.length) parts.push(section('Upserts of the routes (the arrival creates and updates the entity)', upsertSection(arrivalUpserts)));
  if (repair) {
    parts.push(section('Repair', [
      'The previous answer was refused. Fix exactly these problems and return the whole file again:',
      repairProblemText(repair.problems),
      repair.previous ? `\nPrevious answer:\n${fence('ts', repair.previous)}` : '',
    ].join('\n')));
  }
  return {
    pageId,
    contractsInterface,
    contractSpecifier: '',
    header,
    routes: routes.map(item => ({ route: item.route, kind: 'cmd', inputFields: [], actors: [], rules: [] })),
    contractRef: l4Ref,
    mdmInputs: [],
    workflowRoutes: [],
    externalEnums: [],
    serveUses,
    arrivalUpserts,
    human: parts.join('\n'),
  };
}

export async function loadRequestContext(ctx: M12Context, unit: M12Unit, repair?: M12Repair): Promise<M12RequestContext> {
  if (consumeMarks(unit.definition.data).length) return loadConsumeRequestContext(ctx, unit, repair);
  if (serveMarks(unit.definition.data).length) return loadServeRequestContext(ctx, unit, repair);
  const { project, module: moduleName } = ctx.run;
  const pageId = String(unit.definition.data.pageId ?? unit.unitId);
  const contract = contractFile(project, moduleName, pageId);
  const contractRef = fileRef(contract);
  const contractText = await readOptional(contract);
  if (!contractText) throw new Error(`CONTRACT_UNREAD: ${contractRef}`);
  const routes = contractRoutes(contractText, moduleName, pageId);
  if (!routes.length) throw new Error(`CONTRACT_NO_ROUTES: ${contractRef} has no route of ${moduleName}.${pageId}.`);
  const header = `/// <mls fileReference="${unit.outputRef}" enhancement="_blank"/>`;
  const contractsInterface = /export\s+interface\s+([A-Za-z_][A-Za-z0-9_]*Contracts)\b/u.exec(contractText)?.[1] ?? '';
  if (!contractsInterface) throw new Error(`CONTRACT_INTERFACE_MISSING: ${contractRef} has no exported …Contracts interface.`);
  const contractSpecifier = `/${contractRef.replace(/\.defs\.ts$/u, '.defs.js')}`;
  const rulesSource = await readOptional(rulesFile(project, moduleName));
  const rules = ruleTexts(rulesSource, [...new Set(routes.flatMap(route => route.rules))].sort());

  const parts: string[] = [];
  parts.push(section('Task', [
    `Write the request service (BFF) of page ${pageId} of module ${moduleName}, file \`${unit.outputRef}\`.`,
    `It exports \`requests\`, typed exactly \`${requestsTypeOf(contractsInterface)}\` with \`import type { ${contractsInterface} } from '${contractSpecifier}'\`: one async function per route of the contract below, keyed by the route string, each returning exactly that route's output type, so the compiler proves the shape. The page controller calls \`requests["<route>"](params, ctx)\` after it checked the grant and the input shape.`,
    'Each function does what its JSDoc says: purpose, input, processing (filters, rules, compositions, calculations) and output, returning exactly the output type of the contract.',
    READ_NEVER_FAILS,
  ].join('\n')));
  parts.push(section(`Contract ${contractRef} (the source of truth)`, fence('ts', contractText)));
  // Compact JSON: the def is a hint and its output tree is the largest section; indented, consultas (agendaClinica)
  // went past M12_PROMPT_LIMIT and was never sent (07/10). The projection is the prompt text only: recipeDraft and
  // the gate keep reading unit.definition. A repair already followed these hints, so it does not repeat the def.
  if (repair) {
    parts.push('The route hints were in the first request; your previous answer already follows them.');
  } else {
    parts.push(section(`Request service def ${unit.defRef} (hints: uses, params and the output tree; where they diverge from the contract or the l4, the contract and the l4 win; an empty or unresolved field means "decide by the contract and the l4"). An output entry written as plain text has field equal to path, and the doc of each route is in the contract.`, fence('json', JSON.stringify(requestPromptData(unit.definition.data)))));
  }
  const draft = await recipeDraft(ctx, unit);
  parts.push(section('Recipe attempt', 'source' in draft
    ? ['The deterministic recipe produced this file. Keep what is right; it is a draft, not the answer.', fence('ts', draft.source.slice(0, 16000))].join('\n\n')
    : `The deterministic recipe could not produce this request service: ${draft.refusal.slice(0, 4000)}`));
  if (rules.length) parts.push(section('Rules (l4 text)', [rules.map(rule => `- ${rule.ruleId}: ${rule.text}`).join('\n'), SCREEN_RULE_NOTE].join('\n\n')));
  // Signatures of every usecase of the module: a route may call one the def does not name.
  const uses = new Set(Array.isArray(unit.definition.data.requests)
    ? unit.definition.data.requests.filter(isRecord).flatMap(row => Array.isArray(row.uses) ? row.uses.map(String) : [])
    : []);
  const dependencies = new Set(unit.definition.dependencies);
  const cited = ctx.units.filter(item => item.definition.artifactType === 'usecase' && (uses.has(item.unitId) || dependencies.has(item.defRef)));
  const usecases = ctx.units.filter(item => item.definition.artifactType === 'usecase')
    .sort((left, right) => Number(uses.has(right.unitId)) - Number(uses.has(left.unitId)));
  // d1_239: the "Usecase …" section already lists every generated usecase. The enum pair uses that same list,
  // so a route with `uses: []` still sees a pair that belongs to the module.
  const generatedUsecases: M12Unit[] = [];
  for (const item of usecases) {
    const shown = await usecaseSection(ctx, item, uses.has(item.unitId));
    if (!shown) continue;
    generatedUsecases.push(item);
    parts.push(shown);
  }
  const recorded = cited.flatMap(item => childRecordsOf(ctx, item).map(record => `- \`${item.unitId}\` records ${record.entityId} with the entity it writes, after the write, with the port \`${record.port}\`.`));
  if (recorded.length) parts.push(section('What the usecases of the routes already record', [
    'The text of the contract describes what a route does through its usecase. These records are written by the usecase: the request service does not write them, does not resolve their port and does not repeat them. It calls the usecase and returns its output.',
    ...recorded,
  ].join('\n')));
  const enumPairs = await externalEnumPairs(ctx, generatedUsecases);
  const citedIds = new Set(cited.map(item => String(item.definition.data.usecaseId ?? item.definition.artifactId ?? item.unitId)));
  // A count mismatch of a usecase this route does not cite must not refuse the route.
  const unpaired = unpairedProblems(enumPairs.filter(pair => citedIds.has(pair.usecaseId)));
  if (unpaired.length) throw new Error(unpaired.join(' | '));
  const externalEnums = enumPairs;
  if (externalEnums.length) parts.push(section('Enum values of an external entity (source: the L4 of the entity and the catalog)', enumMapSection(externalEnums)));
  const touched = routeEntities(unit.definition.data, cited);
  const moneyEntries: Array<{ entityId: string; paths: string[] }> = [];
  for (const entity of ctx.units.filter(item => item.definition.artifactType === 'domainEntity' && touched.has(String(item.definition.data.entityId ?? item.definition.artifactId).toLowerCase()))) {
    const ref = `_${project}_/l4/${moduleName}/ontology/${String(entity.definition.data.entityId ?? entity.definition.artifactId)}.defs.ts`;
    const text = await ctx.read(ref);
    // A file that is not the JSON record keeps going as the source text, as before the trimming.
    const ontology = text ? (ontologyForPrompt(text) ?? fence('ts', text.slice(0, 20000))) : null;
    if (ontology) parts.push(section(`l4 ontology ${ref} (source)`, ontology));
    moneyEntries.push({ entityId: String(entity.definition.data.entityId ?? entity.definition.artifactId), paths: moneyPathsOf(text) });
  }
  const moneyText = moneySection(moneyEntries, moneyEntries.some(item => item.paths.length) ? exportSignatures((await ctx.read(MONEY_SOURCE_REF)) ?? '') : '');
  if (moneyText) parts.push(moneyText);
  parts.push(section('Entities of the module', ctx.units.filter(item => item.definition.artifactType === 'domainEntity').map(item => {
    const fields = Array.isArray(item.definition.data.fields) ? item.definition.data.fields.filter(isRecord).map(field => `${String(field.name ?? '')}${field.derived ? ' (derived)' : ''}`) : [];
    return `- ${String(item.definition.data.entityId ?? item.definition.artifactId)}: ${fields.join(', ')}`;
  }).join('\n')));
  const links = await moduleMdmLinksSection(ctx);
  if (links) parts.push(section('Links of the platform MDM (source: the compact keys each link is stored under)', links));
  const scopeGrants = ctx.units.filter(item => item.definition.artifactType === 'accessScope')
    .flatMap(item => Array.isArray(item.definition.data.grants) ? item.definition.data.grants.filter(isRecord) : []);
  // The workflow service of the processes the page reaches (§11): the function of the process, not the usecase.
  const flows = workflowRoutes(ctx.units, unit.definition.data, project, moduleName, pageJourneyIds(await ctx.read(`_${project}_/l2/${moduleName}/web/shared/${pageId}.defs.ts`)));
  for (const specifier of [...new Set(flows.map(item => item.specifier))]) {
    const items = flows.filter(item => item.specifier === specifier);
    const info = infoOfRef(specifier, project);
    const generated = info ? await readOptional(info) : null;
    parts.push(section(`Workflow service of process ${items[0].processId} (these routes go through it)`, [
      ...items.map(item => `- ${item.route}: operation ${item.operation}`),
      '',
      `Import from \`${specifier}\`. The handler of each route above calls the function of the process that the l4 prose names for that step (open the occurrence, advance it, reassign who acts): the function reuses the usecase, keeps the Task of the occurrence and decides; this service does not open a Task or call the usecase of that operation on its own. Pass \`ctx\` (or \`bound\` inside a command).`,
      generated ? fence('ts', exportSignatures(generated)) : '(the workflow service was not generated: the phase before this one failed for it)',
      ...(generated ? [await resolvedInputSection(ctx, generated)].filter(Boolean) : []),
      ...[await processFunctionNotes(ctx, items[0].processId)].filter(Boolean),
    ].join('\n')));
  }
  // The children a route writes with its parent and no usecase writes (the checklist items of a task): through the
  // port of the child, which the run gave the methods they need.
  const childWrites = (await routeChildWrites(ctx.units.map(item => item.declared), ctx.read, project, moduleName))
    .filter(write => routes.some(route => route.route === write.route));
  for (const child of [...new Set(childWrites.map(write => write.child))]) {
    const port = ctx.units.find(item => item.definition.artifactType === 'repositoryPort' && String(item.definition.data.entityId ?? '') === child);
    const entity = ctx.units.find(item => item.definition.artifactType === 'domainEntity' && String(item.definition.data.entityId ?? '') === child);
    if (!port) continue;
    const portName = String(port.definition.data.interfaceName ?? '');
    const generated = await readOptional(port.output);
    const entitySource = entity ? await readOptional(entity.output) : null;
    parts.push(section(`${child} written with its parent (no usecase writes it: through its port)`, [
      ...childWrites.filter(write => write.child === child).map(write => `- ${write.route} (${write.parent}.${write.operation}): \`input.${write.inputKey}\` carries the ${child} records; each points to the ${write.parent} by \`${write.foreignKey}\`.`),
      '',
      `Write them inside the command transaction through \`resolveRepository<${portName}>(bound, '${portName}')\`, importing the port from \`/${port.outputRef.replace(/\.ts$/u, '.js')}\` and typing the records with the entity. A new record is a whole entity: \`id: ctx.idGenerator.newId()\`, \`version: 1\`, the \`${childWrites.find(write => write.child === child)?.foreignKey}\` of the parent, the fields the input carries and the initial values of the others. On an edit, the input list is the whole list: list the stored records of the parent, update the ones that come with their id, create the ones without id, delete the ones that are no longer in the list. Never declare a repository type of your own.`,
      generated ? fence('ts', exportSignatures(generated)) : '',
      entitySource ? fence('ts', exportSignatures(entitySource)) : '',
    ].join('\n')));
  }
  // d1_291: the entity a step lists in `affects` is written by the command of that step, through its port, not by a usecase. Only the commands whose step lists it get the section.
  const portEntities = new Map<string, M12Unit>();
  for (const dep of dependencyUnits(ctx, unit)) {
    if (dep.definition.artifactType === 'repositoryPort') portEntities.set(String(dep.definition.data.entityId ?? ''), dep);
  }
  const affected = await affectedWritesOf({
    // A route that goes through the workflow service of a process is run by the function of the process, which writes the entity through its port: the command does not (it would be written twice).
    routes: routes.filter(route => !flows.some(item => item.route === route.route)).map(route => ({ route: route.route, kind: route.kind })),
    shared: await ctx.read(`_${project}_/l2/${moduleName}/web/shared/${pageId}.defs.ts`),
    portEntities: new Set(portEntities.keys()),
    readJourney: journeyId => ctx.read(`_${project}_/l4/${moduleName}/journeys/${journeyId}.defs.ts`),
  });
  for (const entityId of [...new Set(affected.map(item => item.entityId))].sort()) {
    const port = portEntities.get(entityId)!;
    const portName = String(port.definition.data.interfaceName ?? '');
    const entity = ctx.units.find(item => item.definition.artifactType === 'domainEntity' && String(item.definition.data.entityId ?? '') === entityId);
    const ontologyText = await ctx.read(`_${project}_/l4/${moduleName}/ontology/${entityId}.defs.ts`);
    const l4: Record<string, unknown> = l4RecordOf(ontologyText) ?? {};
    const capabilities = isRecord(l4.capabilities) ? Object.entries(l4.capabilities).filter((pair): pair is [string, string] => typeof pair[1] === 'string') : [];
    const uniqueKeys = Array.isArray(l4.uniqueKeys) ? l4.uniqueKeys.filter(Array.isArray).map(key => `(${key.join(', ')})`) : [];
    const ruleIds = Array.isArray(l4.rules) ? l4.rules.filter((item): item is string => typeof item === 'string') : [];
    const entityRules = ruleTexts(await readOptional(rulesFile(project, moduleName)), ruleIds);
    const generatedPort = await readOptional(port.output);
    const entitySource = entity ? await readOptional(entity.output) : null;
    parts.push(section(`${entityId} written by the step of the route (no usecase writes it: through its port)`, [
      ...affected.filter(item => item.entityId === entityId).map(item => `- ${item.route}: the step \`${item.journeyId}/${item.stepId}\`${item.title ? ` (${item.title})` : ''} lists ${entityId} in \`affects\`: this route writes it, no usecase does.${item.description ? ` The step says: ${item.description}` : ''}`),
      '',
      `Write it inside the command transaction through \`resolveRepository<${portName}>(bound, '${portName}')\`, importing the port from \`/${port.outputRef.replace(/\.ts$/u, '.js')}\` and typing the record with the entity. The l4 text of its write below says when it is made and what a repeat does: follow it.`,
      capabilities.length ? `What the l4 says about ${entityId}:\n${capabilities.map(([name, text]) => `- ${name}: ${text}`).join('\n')}` : '',
      uniqueKeys.length ? `Unique keys: ${uniqueKeys.join(', ')}.` : '',
      entityRules.length ? `Rules of ${entityId}:\n${entityRules.map(rule => `- ${rule.ruleId}: ${rule.text}`).join('\n')}` : '',
      generatedPort ? fence('ts', exportSignatures(generatedPort)) : '',
      entitySource ? fence('ts', exportSignatures(entitySource)) : '',
    ].filter(Boolean).join('\n')));
  }
  const access = accessSection(routes, contractText, scopeGrants);
  if (access) parts.push(section('Access of the routes (source: the contract access and the module access scope)', access));
  const aggregate = aggregateReadLines(
    contractText,
    Array.isArray(unit.definition.data.requests) ? unit.definition.data.requests.filter(isRecord) : [],
    ctx.units.filter(item => item.definition.artifactType === 'usecase').flatMap(item => {
      const entityId = String(item.definition.data.entityId ?? '');
      const ids = [item.unitId, String(item.definition.data.usecaseId ?? ''), String(item.definition.artifactId ?? '')].filter(Boolean);
      return [...new Set(ids)].map(id => ({ id, entityId }));
    }),
    scopeGrants,
  );
  if (aggregate) parts.push(section('Entities read only to calculate', aggregate));
  const unowned = unownedMdmEntities(ctx.units)
    .filter(entity => contractNamesEntity(contractText, entity));
  if (unowned.length) {
    parts.push(section('MDM entities with no usecase (source: the defs and the access scope of the module)', unownedMdmSection(moduleName, unowned)));
    parts.push(section('The platform MDM (source: how the engine stores and returns these entities today)', mdmContextSection(moduleName, await ctx.read(MDM_ONTOLOGY_REF), await ctx.read(MDM_FACADE_REF), [], await ctx.read(MDM_MODULE_REF))));
  } else {
    const platformApis = mdmPlatformSectionForRequest(contractText, ctx.units, await ctx.read(MDM_ONTOLOGY_REF), await ctx.read(MDM_FACADE_REF), await ctx.read(MDM_MODULE_REF), unit.definition);
    if (platformApis) parts.push(platformApis);
  }
  for (const ref of [PLATFORM_FILES.requestContext, PLATFORM_FILES.repositoryRegistry]) {
    const text = await ctx.read(ref);
    if (text) parts.push(section(`Platform ${ref}`, [`Import from \`/${ref.replace(/\.ts$/u, '.js')}\`.`, fence('ts', exportSignatures(text))].join('\n\n')));
  }
  const l5Config = await ctx.read(`_${project}_/l5/config.json`);
  const companyAnchor = sessionCompanyAnchor(moduleName, l5Config, ctx.units.map(item => String(item.definition.data.entityId ?? '')));
  if (companyAnchor) parts.push(companyAnchor);
  if (onboardingModuleId(l5Config) === moduleName) {
    parts.push(registrationAccessSection(moduleName, l5Config, await ctx.read(REGISTRATION_REF)));
  }
  const secretSources = secretSourcesOf(Array.isArray(unit.definition.data.requests) ? unit.definition.data.requests : []);
  if (secretSources.length) parts.push(section('Secret input of an external usecase (read on the server from the entity that owns it)', secretSourceSection(secretSources)));
  if (repair) {
    parts.push(section('Repair', [
      'The previous answer was refused. Fix exactly these problems and return the whole file again:',
      repairProblemText(repair.problems),
      repair.previous ? `\nPrevious answer:\n${fence('ts', repair.previous)}` : '',
    ].join('\n')));
  }
  const mdmInputs = mdmInputRoutes(routes, unowned);
  return { pageId, contractsInterface, contractSpecifier, header, routes, contractRef, mdmInputs, workflowRoutes: flows, externalEnums, serveUses: [], arrivalUpserts: [], secretSources, human: parts.join('\n') };
}

/**
 * A request that throws away the contract input type: a parameter `input: Record<string, unknown>` (a helper or a
 * route), or the input — or a name taken from it — cast to `Record<…>`. registrarAtendimento did
 * `const rawDetails = input.details; (rawDetails as Record<string, unknown>).attendanceNote` and read a path the
 * contract does not have (`details.details.attendanceNote`); with the contract type the compiler refuses it.
 */
export function untypedInputProblems(code: string): string[] {
  const problems: string[] = [];
  if (/\binput\s*\??\s*:\s*Record\s*</u.test(code)) {
    problems.push('Do not type a parameter `input: Record<string, unknown>`: a route function takes its contract input as `requests` declares it, and a helper takes `<Page>Contracts["<route>"]["input"]` (or the member it needs), so the compiler checks every path you read.');
  }
  const aliases = new Set(['input']);
  for (const match of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*input\b[^;\n]*/gu)) aliases.add(match[1]);
  const roots = [...aliases].join('|');
  if (new RegExp(`\\b(?:${roots})\\b[\\w$.?\\[\\]'"]*\\s*\\)?\\s+as\\s+Record\\s*<`, 'u').test(code)) {
    problems.push('Do not cast the input (or a value taken from it) to `Record<…>`: read it through its contract type, which says where each field is (the attendance note is `input.details.details.attendanceNote`).');
  }
  return problems;
}

/** The section of one usecase of the module: where to import it, its signatures and its input type resolved. '' when it is not generated. */
async function usecaseSection(ctx: M12Context, item: M12Unit, named: boolean): Promise<string> {
  const generated = await readOptional(item.output);
  if (!generated) return '';
  return section(`Usecase ${item.unitId}${named ? ' (named in the def)' : ''}`, [
    `Import from \`/${item.outputRef.replace(/\.ts$/u, '.js')}\`.`,
    fence('ts', exportSignatures(generated)),
    await resolvedInputSection(ctx, generated),
  ].filter(Boolean).join('\n\n'));
}

/** The connection id of a catalog import specifier, only when it is exactly the one `catalogImportPath` gives. */
function catalogIdOf(specifier: string): string {
  const id = /([A-Za-z][A-Za-z0-9]*)\.js$/u.exec(specifier)?.[1] ?? '';
  return id && catalogImportPath(id) === specifier ? id : '';
}

/**
 * d1_199/d1_200/d1_203: the input and the output of a usecase as the compiler sees them. The types of a usecase on a connection
 * only extend the catalog types and name aliases for their unions, so the signature hides the fields and the unions. Each resolved
 * type (aliases, unions, `extends` and the types of other files expanded, depth limited) goes in the same section, by the same
 * resolver. One is shown when something was expanded or not found; a type that already has everything in place adds nothing.
 */
async function resolvedInputSection(ctx: M12Context, generated: string): Promise<string> {
  const functions = [...generated.matchAll(/export\s+(?:async\s+)?function\s+\w+\s*\(\s*\w+\s*:\s*([A-Za-z_$][\w$]*)[^)]*\)(?:\s*:\s*Promise<\s*([A-Za-z_$][\w$]*)\s*>)?/gu)];
  const readImport = async (specifier: string): Promise<string | null> => {
    const id = catalogIdOf(specifier);
    if (id) return ctx.read(catalogFilePath(id));
    return specifier.startsWith('/_') ? ctx.read(specifier.replace(/\.js$/u, '.ts')) : null;
  };
  const blocks: string[] = [];
  for (const match of functions) {
    for (const [label, typeName] of [['Input', match[1]], ['Output', match[2]]] as const) {
      if (!typeName) continue;
      const resolved = await resolveInputType({ entry: generated, typeName, readImport });
      if (!resolved.text || (resolved.expanded === 0 && !resolved.unresolved.length)) continue;
      blocks.push([
        `${label} type, resolved as the compiler sees it (aliases, unions and extended types expanded; \`(truncated)\` and \`(not resolved)\` mark what was not):`,
        fence('ts', `${typeName} = ${resolved.text}`),
      ].join('\n'));
    }
  }
  return blocks.join('\n\n');
}

/**
 * d1_201/d1_202: a serve route that names usecases in `uses` calls each of them (d1_230). The body of a route is the property of that key in
 * the object `requests` (found by structure: the type annotation repeats the keys). Only a call counts: a `missingUsecase` throw, a comment or an import does not.
 */
export function serveUsecaseProblems(code: string, routes: ReadonlyArray<{ route: string; uses: readonly string[] }>): string[] {
  const bodies = requestsObjectBodies(code);
  const problems: string[] = [];
  for (const item of routes) {
    const body = bodies.get(item.route) ?? '';
    // d1_230: every usecase the def names is called, not one of them: a route that reads two entities and calls one drops the other.
    const missing = item.uses.filter(name => !new RegExp(`(?<![\\w$.])${name}\\s*\\(`, 'u').test(body));
    if (missing.length) problems.push(`SERVE_ROUTE_WITHOUT_USECASE_CALL: route ${item.route} must call each of its usecases (${item.uses.join(', ')}) with the catalog input; it does not call ${missing.join(', ')}. Throwing \`missingUsecase\`, returning without the call or only importing the usecase does not count.`);
  }
  return problems;
}

/**
 * d1_225: the message type of a route that receives an event is the envelope the runtime passes (`eventId`, `ref`, `publishedAt`, `payload`), and a
 * route that calls a usecase reads what it passes from `input.payload`. The controller refuses a key outside the type, so a message typed with the
 * fields of the entity would be refused by its own controller with the first key of the envelope.
 */
export function consumeMessageProblems(code: string, names: readonly string[], callsUsecase: boolean): string[] {
  const problems: string[] = [];
  for (const name of names) {
    const declared = new RegExp(String.raw`(?:interface\s+${name}\s*(?:extends[^{]*)?|type\s+${name}\s*=)\s*\{([\s\S]*?)\n\}`, 'u').exec(code)?.[1] ?? '';
    const missing = ['eventId', 'ref', 'publishedAt', 'payload'].filter(member => !new RegExp(String.raw`(?:^|[\s{;,])${member}\??\s*:`, 'u').test(declared));
    if (declared && missing.length) problems.push(`MESSAGE_NOT_ENVELOPE: \`${name}\` is the message of a route that receives an event, and the runtime passes the envelope: it lacks ${missing.join(', ')}. Declare \`{ eventId: string; ref: { module: string; eventId: string }; publishedAt: string; payload: { …the fields this route uses… }; actor?: …; requestId?: string }\`, and read the record from \`input.payload\`.`);
  }
  if (callsUsecase && names.length && !/\binput\.payload\b|\{\s*payload\b[^}]*\}\s*=\s*input\b|\bpayload\b\s*=\s*input\b/u.test(code)) {
    problems.push('MESSAGE_PAYLOAD_UNREAD: a route that receives an event reads the record from `input.payload` (the envelope has the keys of the event, not the fields of the entity).');
  }
  return problems;
}

/** A row of `inboundMaps`: a copy from the record of the publisher (`from`), or (d1_425) a fixed value the def states (`value`). */
export type InboundMapRow = { field: string; from: string } | { field: string; value: string };

/** `inboundMaps` on a consume request row: `{ field, from }` or `{ field, value }`, both non-empty strings. Absent or empty means the route is unchanged. */
export function inboundMapsOf(row: Record<string, unknown>): InboundMapRow[] {
  if (!Array.isArray(row.inboundMaps)) return [];
  const out: InboundMapRow[] = [];
  for (const item of row.inboundMaps) {
    if (!isRecord(item)) continue;
    const field = String(item.field ?? '');
    const from = String(item.from ?? '');
    const value = String(item.value ?? '');
    if (field && value && !from) out.push({ field, value });
    else if (field && from) out.push({ field, from });
  }
  return out;
}

/** `from` is `<PublishedEntity>.<path>`; the message is that entity, so the payload path drops the entity. */
function payloadPathOf(from: string): string {
  const dot = from.indexOf('.');
  return dot < 0 ? from : from.slice(dot + 1);
}

/** The property path of `field` after the consumer entity (`Titulo.details.valor` → `details.valor`). */
function consumerPathOf(field: string): string[] {
  const dot = field.indexOf('.');
  return (dot < 0 ? field : field.slice(dot + 1)).split('.').filter(Boolean);
}

function identRe(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/** One step of a property chain: `.name`, `?.name`, `['name']` or `?.['name']`. */
function chainStep(name: string): string {
  const ident = identRe(name);
  return `(?:\\??\\.\\s*${ident}|\\??\\.\\s*\\[\\s*['"]${ident}['"]\\s*\\]|\\[\\s*['"]${ident}['"]\\s*\\])`;
}

function chainRe(root: string, segments: readonly string[]): RegExp {
  return new RegExp(`${root}${segments.map(chainStep).join('')}`, 'u');
}

function matchingBrace(code: string, open: number): number {
  let depth = 0;
  for (let at = open; at < code.length; at += 1) {
    const char = code[at];
    if (char === "'" || char === '"' || char === '`') {
      at += 1;
      while (at < code.length && code[at] !== char) {
        if (code[at] === '\\') at += 1;
        at += 1;
      }
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return at;
    }
  }
  return -1;
}

/** Top-level bindings of an object pattern: shorthand, `key: alias` or `key: { nested }`. */
function patternBindings(pattern: string): { key: string; alias: string; nested: string }[] {
  const out: { key: string; alias: string; nested: string }[] = [];
  let at = 0;
  while (at < pattern.length) {
    while (at < pattern.length && /[\s,]/.test(pattern[at])) at += 1;
    const keyMatch = /^([A-Za-z_$][\w$]*|(['"])([^'"]+)\2)/u.exec(pattern.slice(at));
    if (!keyMatch) break;
    const key = keyMatch[3] ?? keyMatch[1];
    at += keyMatch[0].length;
    while (at < pattern.length && /\s/u.test(pattern[at])) at += 1;
    if (pattern[at] !== ':') {
      out.push({ key, alias: key, nested: '' });
      continue;
    }
    at += 1;
    while (at < pattern.length && /\s/u.test(pattern[at])) at += 1;
    if (pattern[at] === '{') {
      const close = matchingBrace(pattern, at);
      if (close < 0) break;
      out.push({ key, alias: '', nested: pattern.slice(at + 1, close) });
      at = close + 1;
      continue;
    }
    const alias = /^[A-Za-z_$][\w$]*/u.exec(pattern.slice(at));
    if (!alias) break;
    out.push({ key, alias: alias[0], nested: '' });
    at += alias[0].length;
  }
  return out;
}

/**
 * The route reads `input.payload.<segments>`: a property chain (`?.` and a literal bracket count), or a destructure
 * of `input` / `input.payload` that binds the same chain.
 */
export function readsPayloadPath(code: string, segments: readonly string[]): boolean {
  if (!segments.length) return false;
  const clean = withoutComments(code);
  if (chainRe(String.raw`\binput\s*\.\s*payload`, segments).test(clean)) return true;
  const decl = /(?:const|let|var)\s*\{/gu;
  for (const match of clean.matchAll(decl)) {
    const open = match.index + match[0].length - 1;
    const close = matchingBrace(clean, open);
    if (close < 0) continue;
    const after = /^\s*=\s*input\b(?:\s*\.\s*payload\b)?/u.exec(clean.slice(close + 1));
    if (!after) continue;
    const fromPayload = /\.\s*payload\b/u.test(after[0]);
    const bindings = patternBindings(clean.slice(open + 1, close));
    if (!fromPayload) {
      const payload = bindings.find(item => item.key === 'payload');
      if (!payload) continue;
      if (payload.nested) {
        if (destructureBinds(payload.nested, segments, clean)) return true;
      } else if (payload.alias && chainRe(String.raw`\b` + identRe(payload.alias), segments).test(clean)) return true;
      continue;
    }
    if (destructureBinds(clean.slice(open + 1, close), segments, clean)) return true;
  }
  return false;
}

/** The object pattern binds `segments`, or a prefix of it whose alias is then read for the rest. */
function destructureBinds(pattern: string, segments: readonly string[], code: string): boolean {
  const hit = patternBindings(pattern).find(item => item.key === segments[0]);
  if (!hit) return false;
  if (segments.length === 1) return true;
  if (hit.nested) return destructureBinds(hit.nested, segments.slice(1), code);
  return Boolean(hit.alias) && chainRe(String.raw`\b` + identRe(hit.alias), segments.slice(1)).test(code);
}

function skipLiteral(code: string, at: number): number {
  const quote = code[at];
  if (quote !== "'" && quote !== '"' && quote !== '`') return at;
  let next = at + 1;
  while (next < code.length && code[next] !== quote) {
    if (code[next] === '\\') next += 1;
    next += 1;
  }
  return next + 1;
}

/** The value of property path `segments` inside an object literal, when that value is itself a literal. */
function literalOnPath(objectInner: string, segments: readonly string[]): boolean {
  let at = 0;
  while (at < objectInner.length) {
    const char = objectInner[at];
    if (char === "'" || char === '"' || char === '`') { at = skipLiteral(objectInner, at); continue; }
    if (char === '{') {
      const close = matchingBrace(objectInner, at);
      at = close < 0 ? objectInner.length : close + 1;
      continue;
    }
    const keyMatch = /^(?:([A-Za-z_$][\w$]*)|(['"])([^'"]+)\2)\s*:/u.exec(objectInner.slice(at));
    if (!keyMatch || keyMatch[1] !== segments[0] && keyMatch[3] !== segments[0]) { at += 1; continue; }
    let valueAt = at + keyMatch[0].length;
    while (valueAt < objectInner.length && /\s/u.test(objectInner[valueAt])) valueAt += 1;
    if (segments.length === 1) {
      if (/^(?:'[^']*'|"[^"]*"|`[^`]*`|-?\d+(?:\.\d+)?|true|false)\b/u.test(objectInner.slice(valueAt))) return true;
    } else if (objectInner[valueAt] === '{') {
      const close = matchingBrace(objectInner, valueAt);
      if (close >= 0 && literalOnPath(objectInner.slice(valueAt + 1, close), segments.slice(1))) return true;
    }
    at = valueAt;
  }
  return false;
}

/**
 * d1_425: the literal that is the value of property path `segments` inside an object literal, as written (`'academia'`, `3`, `true`), or null when that value is not a literal.
 * Apart from `literalOnPath`, which the copy rows keep as they were, this one ends a quoted literal at its quote.
 */
function literalAt(objectInner: string, segments: readonly string[]): string | null {
  let at = 0;
  while (at < objectInner.length) {
    const char = objectInner[at];
    if (char === "'" || char === '"' || char === '`') { at = skipLiteral(objectInner, at); continue; }
    if (char === '{') {
      const close = matchingBrace(objectInner, at);
      at = close < 0 ? objectInner.length : close + 1;
      continue;
    }
    const keyMatch = /^(?:([A-Za-z_$][\w$]*)|(['"])([^'"]+)\2)\s*:/u.exec(objectInner.slice(at));
    if (!keyMatch || keyMatch[1] !== segments[0] && keyMatch[3] !== segments[0]) { at += 1; continue; }
    let valueAt = at + keyMatch[0].length;
    while (valueAt < objectInner.length && /\s/u.test(objectInner[valueAt])) valueAt += 1;
    if (segments.length === 1) {
      const literal = /^(?:'[^']*'|"[^"]*"|`[^`$]*`|-?\d+(?:\.\d+)?\b|true\b|false\b)/u.exec(objectInner.slice(valueAt));
      if (literal) return literal[0];
    } else if (objectInner[valueAt] === '{') {
      const close = matchingBrace(objectInner, valueAt);
      const inner = close >= 0 ? literalAt(objectInner.slice(valueAt + 1, close), segments.slice(1)) : null;
      if (inner !== null) return inner;
    }
    at = valueAt;
  }
  return null;
}

/** The text of a string literal as written (`'academia'` is `academia`); a number or a boolean is its own text. */
function literalText(literal: string): string {
  return /^(['"`])([\s\S]*)\1$/u.test(literal) ? literal.slice(1, -1) : literal;
}

function usecaseObjectInners(body: string, names: readonly string[]): string[] {
  const clean = withoutComments(body);
  const inners: string[] = [];
  for (const name of names) {
    const re = new RegExp(String.raw`(?<![\w$.])${identRe(name)}\s*\(`, 'gu');
    for (const match of clean.matchAll(re)) {
      let at = match.index + match[0].length;
      while (at < clean.length && /\s/u.test(clean[at])) at += 1;
      if (clean[at] !== '{') continue;
      const close = matchingBrace(clean, at);
      if (close < 0) continue;
      inners.push(clean.slice(at + 1, close));
    }
  }
  return inners;
}

/**
 * d1_415 s2: a consume route with `inboundMaps` reads each `from` from `input.payload` and does not fill that
 * field of the usecase input with a literal. What this does not catch is stated in the task's EXECUTADO.
 */
export function inboundMapProblems(
  code: string,
  maps: readonly ({ route: string } & InboundMapRow)[],
  usesByRoute: ReadonlyMap<string, readonly string[]>,
): string[] {
  const bodies = requestsObjectBodies(code);
  const written = requestsObjectBodies(code, { keepStrings: true });
  const problems: string[] = [];
  for (const map of maps) {
    const body = bodies.get(map.route) ?? '';
    const fieldPath = consumerPathOf(map.field);
    const names = usesByRoute.get(map.route) ?? [];
    // d1_425: a fixed value of the def is the literal the call of the usecase carries, exactly. Another literal, or none, is refused.
    if ('value' in map) {
      const found = fieldPath.length ? names.flatMap(name => usecaseObjectInners(written.get(map.route) ?? '', [name]).map(inner => literalAt(inner, fieldPath))) : [];
      if (!found.some(literal => literal !== null && literalText(literal) === map.value)) {
        problems.push(found.some(literal => literal !== null)
          ? `INBOUND_VALUE_WRONG: route ${map.route} assigns another literal to \`${map.field}\`. The def says the fixed value ${JSON.stringify(map.value)}: write exactly that literal in the call of the usecase.`
          : `INBOUND_VALUE_MISSING: route ${map.route} does not assign the fixed value ${JSON.stringify(map.value)} to \`${map.field}\` in the call of the usecase. The def says it: write that literal there.`);
      }
      continue;
    }
    const payload = payloadPathOf(map.from).split('.').filter(Boolean);
    if (!readsPayloadPath(body, payload)) {
      problems.push(`INBOUND_MAP_UNREAD: route ${map.route} must read \`input.payload.${payload.join('.')}\` for \`${map.field}\` (the record the publisher wrote). A missing read, another path or a value that is not that chain does not count.`);
    }
    if (fieldPath.length && names.some(name => usecaseObjectInners(body, [name]).some(inner => literalOnPath(inner, fieldPath)))) {
      problems.push(`INBOUND_MAP_LITERAL: route ${map.route} assigns a literal to \`${map.field}\`. The usecase receives that field only from \`input.payload.${payload.join('.')}\`, with no literal and no default.`);
    }
  }
  return problems;
}

/** d1_248: a rule about what a screen shows is the screen's; it never takes a field out of the payload the contract requires. */
export const SCREEN_RULE_NOTE = 'A rule about what a screen shows (for example "never show technical ids") never removes a field from the payload: every field the L2 contract requires is returned, and the screen decides what to show. Never answer with `throw new Error(...)` that the request cannot be served.';

/** Problems of a model-written request service. Empty = the gate passes. */
export function requestGate(code: string, input: {
  /** Declarations of sibling systems this module's connections name (d1_208). */
  siblingImports?: readonly string[];
  header: string;
  /** The page `…Contracts` interface; '' skips the typing check (unit tests of other rules). */
  contractsInterface?: string;
  routes: readonly M12ContractRoute[];
  project: number;
  moduleName: string;
  pageId: string;
  /** Enum pairs the code must translate with a typed one to one map. */
  externalEnums?: readonly ExternalEnumPair[];
  /** Serve and consume routes with `uses`: the body of each must call every one of them (d1_230). */
  serveUses?: ReadonlyArray<{ route: string; uses: readonly string[] }>;
  /** d1_347: a route served to the cm runs in the transaction `serveCm` opens (the platform commits an answer, refusal included, and undoes an exception): its function does not open one. Off: the model opens it, as before. */
  platformTransaction?: boolean;
  /** d1_347 s7: the routes served to the cm (stage 2): the function of each calls `once`. */
  cmServeRoutes?: readonly string[];
  /** d1_351: the secret input of an external usecase comes from the record the owner usecase read, and goes nowhere else. */
  secretSources?: readonly SecretSourceRow[];
  /** Routes that create and update an entity by its key (d1_232): each body looks the record up. */
  arrivalUpserts?: readonly RouteUpsert[];
  /** The input fields of the usecases of the module (d1_224): a call may not fill a required one with an empty literal. */
  usecaseInputs?: ReadonlyMap<string, readonly M12InputField[]>;
  /** Message types of the routes that receive an event (d1_225): each is the envelope the runtime passes, with `payload`. */
  consumeMessages?: readonly string[];
  /** d1_415: consume routes whose def names `inboundMaps`. Absent: the gate is unchanged. */
  inboundMaps?: readonly ({ route: string } & InboundMapRow)[];
  /** The repository ports and the usecases of the module (d1_227): a request service uses no repository and calls a usecase. */
  ports?: readonly string[];
  usecases?: readonly string[];
}): string[] {
  const problems: string[] = [];
  if ((code.split('\n')[0]?.trim() ?? '') !== input.header) problems.push(`The first line must be exactly: ${input.header}`);
  // The declared type may contain `=>` (the type the prompt asks for) and grows with the routes (one line each): match up to the `= {` of the value, with no fixed window (d1_309: a module with three routes passed 400 characters).
  if (!/export\s+const\s+requests\b[\s\S]*?=\s*\{/u.test(code)) problems.push('The file must export `const requests = { … }`, one function per contract route.');
  if (input.contractsInterface?.startsWith('{')) {
    const annotation = /export\s+const\s+requests\s*:\s*([\s\S]*?)\s*=\s*\{/u.exec(code);
    const flatType = (text: string) => text.replace(/;\s*\}/u, '}').replace(/\s+/gu, '');
    if (!annotation || flatType(annotation[1]) !== flatType(input.contractsInterface)) {
      problems.push(`\`requests\` must be typed \`${input.contractsInterface}\`: each serve route takes its catalog input and returns its catalog output.`);
    }
  } else if (input.contractsInterface) {
    const contracts = input.contractsInterface;
    const mapped = new RegExp(`export\\s+const\\s+requests\\s*:\\s*\\{\\s*\\[\\s*K\\s+in\\s+keyof\\s+${contracts}\\s*\\]\\s*:\\s*\\(\\s*input\\s*:\\s*${contracts}\\s*\\[\\s*K\\s*\\]\\s*\\[\\s*['"]input['"]\\s*\\][\\s\\S]{0,200}?Promise<\\s*${contracts}\\s*\\[\\s*K\\s*\\]\\s*\\[\\s*['"]output['"]\\s*\\]\\s*>`, 'u');
    if (!mapped.test(code)) problems.push(`\`requests\` must be typed \`${requestsTypeOf(contracts)}\`: the compiler then proves every route exists, reads its contract input and returns exactly its contract output.`);
  }
  if (/\bas\s+unknown\s+as\b/u.test(code) || /\bas\s+any\b/u.test(code)) {
    problems.push('No `as unknown as` and no `as any`: they hide a wrong shape from the compiler (a list returned as `{}` reached a page that way). Build the value with its type, or convert a field with String()/Number().');
  }
  problems.push(...emptyCastProblems(code));
  problems.push(...recordCastProblems(code));
  problems.push(...staticPlainErrorProblems(code));
  problems.push(...upstreamThrowWithoutReadProblems(code));
  problems.push(...requestRepositoryProblems(code, input.ports ?? [], input.usecases ?? []));
  problems.push(...unknownUsecaseImportProblems(code, input.usecases ?? [], `/_${input.project}_/l1/${input.moduleName}/`));
  problems.push(...emptyRequiredProblems(code, input.usecaseInputs ?? new Map()));
  problems.push(...consumeMessageProblems(code, input.consumeMessages ?? [], (input.serveUses ?? []).length > 0));
  if (input.inboundMaps?.length) {
    const usesByRoute = new Map((input.serveUses ?? []).map(item => [item.route, item.uses] as const));
    problems.push(...inboundMapProblems(code, input.inboundMaps, usesByRoute));
  }
  problems.push(...untypedInputProblems(code));
  problems.push(...serveWithoutOnceProblems(code, input.cmServeRoutes ?? []));
  problems.push(...secretSourceProblems(code, input.secretSources ?? []));
  if (/\bas\s+Parameters\s*</u.test(code)) {
    problems.push('No `as Parameters<typeof <usecase>>[0]`: it forces the contract input onto the usecase input and hides a field the usecase reads that the contract does not send (createProfissional read `input.details.person` and threw). Build the usecase input field by field from the contract input.');
  }
  for (const route of input.routes) {
    if (!code.includes(`"${route.route}"`) && !code.includes(`'${route.route}'`)) problems.push(`Route ${route.route} of the contract has no function in requests.`);
    // d1_225: a route that receives an event and calls no usecase writes nothing: the delivery already runs in the transaction of the runtime, and there is nothing to make atomic.
    const onlyConfirms = (input.consumeMessages ?? []).length > 0 && !(input.serveUses ?? []).some(item => item.route === route.route);
    // d1_347 s7: every route served to the cm runs in the transaction `serveCm` opens, whether the def names usecases (`uses`) or a process (the gate asked the process routes for their own `runInTransaction`: it contradicted the phrase).
    const serveOpens = input.platformTransaction === true && ((input.serveUses ?? []).some(item => item.route === route.route) || (input.cmServeRoutes ?? []).includes(route.route));
    if (route.kind === 'cmd' && !onlyConfirms && !serveOpens && !code.includes('runInTransaction')) problems.push(`Command ${route.route} must run inside ctx.data.moduleData.runInTransaction (the contract command is atomic).`);
  }
  const known = new Set(input.routes.map(route => route.route));
  for (const match of code.matchAll(new RegExp(`["'](${input.moduleName}\\.${input.pageId}\\.[A-Za-z0-9_]+)["']\\s*:`, 'gu'))) {
    if (!known.has(match[1])) problems.push(`requests has ${match[1]}, which is not a route of the contract.`);
  }
  const ownL1 = `/_${input.project}_/l1/${input.moduleName}/`;
  const ownContracts = `/_${input.project}_/l2/${input.moduleName}/web/contracts/`;
  for (const specifier of importSpecifiers(code)) {
    if (!specifier.startsWith('/') || !specifier.endsWith('.js')) { problems.push(`Import "${specifier}" must start with / and end with .js.`); continue; }
    if (!specifier.startsWith('/_102034_/l1/') && specifier !== MONEY_IMPORT && !isCatalogImport(specifier) && !specifier.startsWith(ownL1) && !specifier.startsWith(ownContracts) && !(input.siblingImports ?? []).includes(specifier)) {
      problems.push(`Import "${specifier}" is outside the platform (/_102034_/l1/), this module (${ownL1}) and its contracts (${ownContracts}).`);
    }
  }
  if (usesNodeBuiltin(code)) problems.push('No node: import.');
  if (/\bfetch\s*\(/u.test(code)) problems.push('No fetch().');
  problems.push(...gatewayBypassProblems(code));
  if (input.externalEnums?.length) problems.push(...enumMapProblems(code, input.externalEnums));
  if (input.serveUses?.length) problems.push(...serveUsecaseProblems(code, input.serveUses));
  if (input.arrivalUpserts?.length) {
    const bodies = requestsObjectBodies(code);
    for (const route of [...new Set(input.arrivalUpserts.map(item => item.route))]) {
      problems.push(...arrivalUpsertProblems(bodies.get(route) ?? '', input.arrivalUpserts.filter(item => item.route === route), 'route', `route ${route}`));
    }
  }
  if (/\blocalStorage\b|\bsessionStorage\b/u.test(code)) problems.push('No browser storage.');
  if (/catch\s*(\([^)]*\))?\s*\{\s*\}/u.test(code)) problems.push('No empty catch: an error names its cause.');
  for (const [route, body] of requestsObjectBodies(code)) problems.push(...catchCauseProblems(body, `route ${route}, `));
  problems.push(...notImplementedProblems(code));
  problems.push(...typeLeakProblems(code));
  return problems;
}

/**
 * d1_313: a route that ends in `NOT_IMPLEMENTED`, or answers 501, does not close as materialized: the screen would show an error for a button the module declares. When a usecase of
 * `uses` does what the route needs, the route calls it; when the source really lacks it, the route says so as a source gap, not as a function that throws.
 */
export function notImplementedProblems(code: string): string[] {
  const clean = withoutComments(code);
  if (!/['"`]NOT_IMPLEMENTED['"`]/u.test(clean) && !/new\s+AppError\s*\([^;]*?,\s*501\s*[,)]/u.test(clean)) return [];
  return ['NOT_IMPLEMENTED: a route never throws `NOT_IMPLEMENTED` or answers 501. Call the usecase of `uses` that does what the route needs (read its name and its def: the one that calls the outside system is named for the step); if none does, the route cannot be written from this source: say so as a source gap.'];
}

/**
 * A route rule the request names only in a comment that hands it to a usecase ("createItemComanda enforces
 * itensSomenteEmComandaAberta"). The handoff holds only when that usecase carries the ruleId in its code; the usecase
 * gate then makes it read the record the rule is about. On 06/10 neither side checked the comanda of a launched item.
 * d1_265: the handoff is held only against a usecase whose def assigns the rule (`rulesApplied`). A comment that says a usecase "is a read, nothing is stored"
 * names a rule the def never gave it (simulationSavesNothing, a rule of non-effect), and no AppError can say that: the comment on the route stands.
 * `assignedRules` is the `rulesApplied` of the usecase def; `null` (no def to read) keeps the demand.
 */
export async function delegatedRuleProblems(
  code: string,
  ruleIds: readonly string[],
  readUsecase: (name: string) => Promise<string | null>,
  assignedRules: (name: string) => Promise<readonly string[] | null> = async () => null,
): Promise<string[]> {
  const usecases = [...new Set(importSpecifiers(code)
    .filter(specifier => specifier.includes('/layer_2_application/usecases/'))
    .map(specifier => (specifier.split('/').pop() ?? '').replace(/\.js$/u, '')))];
  const problems: string[] = [];
  for (const ruleId of ruleIds) {
    if (code.includes(`'${ruleId}'`) || code.includes(`"${ruleId}"`)) continue;
    const lines = code.split('\n').filter(line => line.includes(ruleId));
    for (const name of usecases.filter(item => lines.some(line => new RegExp(`\\b${item}\\b`, 'u').test(line)))) {
      const source = await readUsecase(name);
      if (source && (source.includes(`'${ruleId}'`) || source.includes(`"${ruleId}"`))) continue;
      const assigned = await assignedRules(name);
      if (assigned && !assigned.includes(ruleId)) continue;
      problems.push(`Rule ${ruleId} is handed to ${name} in a comment, but ${name} does not apply it (no AppError with ruleId '${ruleId}'). Check it here: read the record the rule is about through its usecase and throw an AppError with ruleId '${ruleId}' when it is broken.`);
    }
  }
  return problems;
}

/** d1_276: the request calls a usecase whose outside call takes `expectVersion` typed `string` by the catalog. */
async function usedStringVersion(ctx: M12Context, request: M12Unit): Promise<boolean> {
  const rows = Array.isArray(request.definition.data.requests) ? request.definition.data.requests.filter(isRecord) : [];
  const used = new Set(rows.flatMap(row => (Array.isArray(row.uses) ? row.uses.map(String) : [])));
  for (const item of ctx.units) {
    if (item.definition.artifactType === 'usecase' && used.has(item.unitId) && await usecaseStringVersion(ctx, item)) return true;
  }
  return false;
}

export async function requestAnswerProblems(ctx: M12Context, unit: M12Unit, code: string, notApplicable: readonly M12RuleNotApplicable[]): Promise<string[]> {
  const data = await loadRequestContext(ctx, unit);
  const ruleIds = [...new Set(data.routes.flatMap(route => route.rules))];
  const waived = readNotApplicable(notApplicable, ruleIds);
  const waivedIds = new Set(waived.items.map(item => item.ruleId));
  const readUsecase = (name: string): Promise<string | null> => ctx.read(`_${ctx.run.project}_/l1/${ctx.run.module}/layer_2_application/usecases/${name}.ts`);
  const assignedRules = async (name: string): Promise<readonly string[] | null> => {
    const text = await ctx.read(`_${ctx.run.project}_/l1/${ctx.run.module}/layer_2_application/usecases/${name}.defs.ts`);
    const parsed = text ? parseDefinitionSource(text) : null;
    const definition = parsed && 'definition' in parsed && isRecord(parsed.definition) ? parsed.definition : null;
    const data = definition && isRecord(definition.data) ? definition.data : null;
    return data && Array.isArray(data.rulesApplied) ? data.rulesApplied.map(String) : null;
  };
  return [
    ...waived.problems,
    ...requestGate(code, { platformTransaction: stage2.on, cmServeRoutes: stage2.on ? data.cmServeRoutes ?? [] : [], siblingImports: await siblingDeclarationImports(ctx.read, ctx.run.project, ctx.run.module), header: data.header, contractsInterface: data.contractsInterface, routes: data.routes, project: ctx.run.project, moduleName: ctx.run.module, pageId: data.pageId, externalEnums: data.externalEnums, serveUses: data.serveUses, secretSources: data.secretSources, arrivalUpserts: data.arrivalUpserts, usecaseInputs: await usecaseInputsOf(ctx), consumeMessages: consumeMarks(unit.definition.data).map(item => consumeMessageTypeName(item.mark)), inboundMaps: consumeMarks(unit.definition.data).flatMap(item => inboundMapsOf(item.row).map(map => ({ route: String(item.row.route ?? `${ctx.run.module}.${item.mark}`), ...map }))), ports: repositoryPortNames(ctx.units, item => String((item.definition.data as { interfaceName?: unknown }).interfaceName ?? item.definition.artifactId)), usecases: ctx.units.filter(item => item.definition.artifactType === 'usecase').map(item => item.unitId).sort() }),
    ...mdmInputProblems(code, data.mdmInputs),
    ...workflowRouteProblems(code, data.workflowRoutes),
    // d1_276: a route that passes the version to a usecase whose call takes it as a string never converts it.
    ...(await usedStringVersion(ctx, unit) ? externalVersionConversionProblems(code) : []),
    // A repository the file types for itself compiles and has no such method at run time (minhas_tarefas declared
    // `create`/`delete` for ItemChecklist, whose port has neither: "repo.create is not a function", tarefas 16/10).
    ...repositoryProblems(code, [...repositoryPortNames(ctx.units, item => String((item.definition.data as { interfaceName?: unknown }).interfaceName ?? item.definition.artifactId)), ...moduleGatewayNames(ctx.units)], moduleGatewayNames(ctx.units)),
    ...await delegatedRuleProblems(code, ruleIds.filter(ruleId => !waivedIds.has(ruleId)), readUsecase, assignedRules),
  ];
}

/**
 * The type `requests` has: one function per contract route, taking exactly that route's input and returning exactly
 * its output. The input was `Record<string, unknown>` until 07/10: registrarAtendimento read
 * `details.attendanceNote` where the contract sends `details.details.attendanceNote`, and nothing caught it.
 */
export function requestsTypeOf(contractsInterface: string): string {
  return `{ [K in keyof ${contractsInterface}]: (input: ${contractsInterface}[K]['input'], ctx: RequestContext) => Promise<${contractsInterface}[K]['output']> }`;
}

/**
 * The annotation of `requests` is set mechanically to the contract-mapped type (a model kept typing it with the
 * bare `…Contracts` interface, or with `Record<…unknown>`, which hid the output shape from the compiler), and the
 * two type imports it needs are added when missing. Nothing else in the file changes; the compiler proves the
 * result, and a function whose output differs from the contract is a compile error the repair receives.
 */
function namedCatalogTypes(typeLiteral: string): string[] {
  const skip = new Set(['Promise', 'RequestContext']);
  return [...new Set([...typeLiteral.matchAll(/\b[A-Z][A-Za-z0-9_]*\b/gu)].map(match => match[0]).filter(name => !skip.has(name)))].sort();
}

export function normalizeRequestsTyping(code: string, contractsInterface: string, contractSpecifier: string): string {
  const serve = contractsInterface.startsWith('{');
  const mapped = serve ? contractsInterface : requestsTypeOf(contractsInterface);
  let next = code.replace(/(export\s+const\s+requests)\s*:[\s\S]{0,800}?=\s*\{/u, `$1: ${mapped} = {`);
  if (next === code) next = code.replace(/(export\s+const\s+requests)\s*=\s*\{/u, `$1: ${mapped} = {`);
  next = next.replace(/\}\s*satisfies\s+[A-Za-z_][A-Za-z0-9_]*\s*;/u, '};');
  const imports: string[] = [];
  if (serve) {
    const names = namedCatalogTypes(contractsInterface);
    // A type the file declares itself (the message of a route that receives an event, d1_217) is not imported.
    const present = names.every(name => new RegExp(`import\\s+(?:type\\s+)?\\{[^}]*\\b${name}\\b[^}]*\\}\\s+from`, 'u').test(next) || new RegExp(`(?:^|\\n)(?:export\\s+)?(?:interface|type)\\s+${name}\\b`, 'u').test(next));
    if (names.length && !present) imports.push(`import type { ${names.join(', ')} } from '${contractSpecifier}';`);
  } else if (!new RegExp(`import\\s+(?:type\\s+)?\\{[^}]*\\b${contractsInterface}\\b[^}]*\\}\\s+from`, 'u').test(next)) imports.push(`import type { ${contractsInterface} } from '${contractSpecifier}';`);
  // d1_219: a file that declares `RequestContext` itself (an alias of a usecase parameter) already has it: an import beside it is TS2440.
  const declaresContext = /(?:^|\n)(?:export\s+)?(?:interface|type|class)\s+RequestContext\b/u.test(next);
  if (!declaresContext && !/import\s+(?:type\s+)?\{[^}]*\bRequestContext\b[^}]*\}\s+from/u.test(next)) imports.push("import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';");
  if (imports.length) {
    const lines = next.split('\n');
    lines.splice(1, 0, ...imports);
    next = lines.join('\n');
  }
  return next;
}
