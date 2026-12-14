/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/routeGate.ts" enhancement="_blank"/>

import { interpretationCause, routeAnswerSchema, type JsonSchema } from '/_102021_/l2/agentDefsL1v2/helpers/defsTypes.js';
import type { InventoryGrant } from '/_102021_/l2/agentDefsL1v2/steps/inventory.js';
import type { RoutePackage } from '/_102021_/l2/agentDefsL1v2/steps/routePackage.js';

/** Platform table capabilities (conventions 17 and 33). An MDM capability must be declared on the entity. */
const MODULE_TABLE_CAPABILITIES = new Set(['read.byId', 'locate.byTag', 'listByForeignKey', 'locate.users']);

/** Input checks from conventions 6 and 22. They are not L4 rule ids. */
const FIELD_RULES = new Set(['field.required', 'field.type', 'field.enum', 'field.min', 'field.max']);

const RESERVED_ORIGIN = /^(?:input(?:\.|$)|session(?:\.|$)|system$|computes\.|paging\.|checks\.)/u;

/**
 * Checks one route answer against the route package. Returns repair lines.
 * An empty list means the answer passed.
 */
export function checkRouteAnswer(pack: RoutePackage, answer: unknown, project: number, accessGrants: readonly InventoryGrant[]): string[] {
  const schemaErrors = schemaProblems(answer);
  if (schemaErrors.length) return schemaErrors;
  const root = answer as Record<string, unknown>;
  stampInterpretationCauses(root);
  const errors: string[] = [];
  const moduleName = pack.routeId.split('.')[0] ?? '';
  if (root.route !== pack.routeId) errors.push(`route: answer route "${String(root.route)}" is not "${pack.routeId}"`);
  const endpoint = asRecord(root.endpoint);
  if (!endpoint) return errors;
  if (endpoint.route !== root.route) errors.push(`route: endpoint.route "${String(endpoint.route)}" is not "${String(root.route)}"`);

  const usecases = asArray(root.usecases).map(asRecord).filter((item): item is Record<string, unknown> => !!item);
  const byId = new Map(usecases.map(item => [String(item.usecaseId), item]));
  const catalogIds = new Set(pack.catalog.map(item => item.id));

  const unavailable = asRecord(endpoint.unavailable);
  const calls = asArray(endpoint.calls).map(asRecord).filter((item): item is Record<string, unknown> => !!item);
  if (unavailable) {
    if (calls.length) errors.push('unavailable: calls must be []');
    if (!startsWith(unavailable.improve, 'l4Gap.')) errors.push('unavailable: improve must start with "l4Gap."');
  }

  const callAliases: string[] = [];
  calls.forEach((call, index) => {
    const usecase = asRecord(call.usecase);
    const nome = String(usecase?.nome ?? '');
    const arquivo = String(usecase?.arquivo ?? '');
    const expected = `_${project}_/l1/${moduleName}/layer_2_application/usecases/${nome}.defs.ts`;
    if (arquivo !== expected) errors.push(`arquivo: "${arquivo}" must be "${expected}"`);
    if (!byId.has(nome) && !catalogIds.has(nome)) errors.push(`arquivo: use case "${nome}" is not in the answer or the catalog`);
    const def = byId.get(nome);
    if (def && def.usecaseId !== nome) errors.push(`arquivo: use case id "${String(def.usecaseId)}" does not match "${nome}"`);
    checkOriginTree(call.args, endpointCtx(callAliases.slice(0, index), routeInputPaths(pack)), errors, `calls/${index}/args`, true);
    const required = def ? requiredInputs(def) : pack.catalog.find(item => item.id === nome)?.required ?? [];
    for (const field of required) {
      if (!argHasOrigin(call.args, field)) errors.push(`args: calls/${index} (${nome}) has no origin for the required input "${field}" (convention 46)`);
    }
    if (typeof call.as === 'string' && call.as) callAliases.push(call.as);
    literals(call, errors, `calls/${index}`);
  });
  const output = asRecord(endpoint.output);
  if (output) {
    for (const [key, value] of Object.entries(output)) {
      if (typeof value === 'string') checkOriginToken(value, endpointCtx(callAliases, routeInputPaths(pack)), errors, `output/${key}`, true);
    }
  }
  if (!unavailable) {
    for (const leaf of requiredOutputLeaves(pack)) {
      if (!output || !Object.prototype.hasOwnProperty.call(output, leaf)) errors.push(`output: required contract field "${leaf}" has no origin`);
    }
    checkRulesCovered(endpoint, calls, pack, byId, errors);
  }

  for (const usecase of usecases) checkUsecase(usecase, pack, accessGrants, errors);
  checkOneReadingPerCause(usecases, pack, errors);
  checkNewUsecases(usecases, pack, errors);
  return errors;
}

interface OriginCtx {
  aliases: readonly string[];
  inputPaths: ReadonlySet<string>;
  itemAs: ReadonlySet<string>;
  pagingAs: string;
  pagingOrder: number | null;
  /** Set while checking one read. A paging name is valid only when this is greater than `pagingOrder`. */
  readOrder: number | null;
  /** Convention 41: itemAs names only on `items[]` output leaves and `items[]` computes. */
  allowItemAs: boolean;
}

function checkUsecase(usecase: Record<string, unknown>, pack: RoutePackage, accessGrants: readonly InventoryGrant[], errors: string[]): void {
  const id = String(usecase.usecaseId ?? '');
  const inputPaths = inputKeys(asRecord(usecase.input));
  const aliases = aliasesOf(usecase);
  const reads = asArray(usecase.reads).map(asRecord).filter((item): item is Record<string, unknown> => !!item);
  const checks = asArray(usecase.checks).map(asRecord).filter((item): item is Record<string, unknown> => !!item);
  const writes = asArray(usecase.writes).map(asRecord).filter((item): item is Record<string, unknown> => !!item);
  const itemAs = new Set(reads.map(read => read.itemAs).filter((name): name is string => typeof name === 'string' && !!name));
  const paging = asRecord(usecase.paging);
  const base = (partial: Partial<OriginCtx> & Pick<OriginCtx, 'aliases'>): OriginCtx => ({
    inputPaths,
    itemAs,
    pagingAs: typeof paging?.as === 'string' ? paging.as : '',
    pagingOrder: typeof paging?.order === 'number' ? paging.order : null,
    readOrder: null,
    allowItemAs: false,
    ...partial,
  });

  for (const read of reads) {
    const at = aliases.filter(item => item.order < numberOr(read.order, 0)).map(item => item.name);
    const ctx = base({ aliases: at, readOrder: numberOr(read.order, 0) });
    checkEntityCapability(String(read.entity ?? ''), String(read.store ?? ''), String(read.capability ?? ''), pack, errors);
    if (read.aggregate && read.store === 'module' && read.capability !== 'listByForeignKey') {
      errors.push(`capability: ${id}/${String(read.as ?? '')} has an aggregate on a module table, which uses listByForeignKey, never "${String(read.capability ?? '')}" (convention 28)`);
    }
    checkOriginTree(read.where, ctx, errors, `${id}/where`, false);
    scanProse(read.onlyIf, ctx, errors, `${id}/onlyIf`);
  }
  const ruleCounts = new Map<string, number>();
  for (const check of checks) {
    if (typeof check.ruleId === 'string' && check.ruleId) ruleCounts.set(check.ruleId, (ruleCounts.get(check.ruleId) ?? 0) + 1);
  }
  for (const check of checks) {
    const at = aliases.filter(item => item.order < numberOr(check.order, 0)).map(item => item.name);
    const ctx = base({ aliases: at });
    if (typeof check.ruleId === 'string' && check.ruleId) {
      if (!FIELD_RULES.has(check.ruleId) && !pack.rules.some(rule => rule.ruleId === check.ruleId)) {
        errors.push(`ruleId: "${check.ruleId}" is not in the L4`);
      }
      if ((ruleCounts.get(check.ruleId) ?? 0) > 1 && (typeof check.variant !== 'string' || !check.variant)) {
        errors.push(`variant: checks that share ruleId "${check.ruleId}" need variant`);
      }
    }
    if (typeof check.unavailableWhen === 'string') {
      if (!startsWith(check.improve, 'l4Gap.')) errors.push('unavailableWhen: improve must start with "l4Gap."');
    }
    scanProse(check.condition, ctx, errors, `${id}/condition`);
    scanProse(check.when, ctx, errors, `${id}/when`);
    scanProse(check.onlyIf, ctx, errors, `${id}/onlyIf`);
    noteInterpretation(check.interpretation, pack, errors);
  }
  for (const write of writes) {
    const entity = entityById(pack, String(write.entity ?? ''));
    if (!entity) errors.push(`entity: "${String(write.entity ?? '')}" is not in the L4`);
    const at = aliases.filter(item => item.order < numberOr(write.order, 1000)).map(item => item.name);
    checkOriginTree(write.fields, base({ aliases: at }), errors, `${id}/fields`, true);
  }
  checkWrittenReferences(writes, reads, pack, id, errors);
  for (const event of asArray(usecase.events).map(asRecord).filter((item): item is Record<string, unknown> => !!item)) {
    const eventId = String(event.eventId ?? '');
    const owner = typeof event.on === 'string' ? event.on.split('.')[0] : '';
    const entity = owner ? entityById(pack, owner) : undefined;
    const known = entity ? entity.events.some(item => item.eventId === eventId) : pack.entities.some(item => item.events.some(row => row.eventId === eventId));
    if (!known) errors.push(`event: "${eventId}" is not in the L4`);
  }
  const output = asRecord(usecase.output);
  if (output) {
    const names = aliases.map(item => item.name);
    for (const [key, value] of Object.entries(output)) {
      const from = asRecord(value)?.from;
      if (typeof from === 'string') {
        checkOriginToken(from, base({ aliases: names, allowItemAs: key.includes('items[]') }), errors, `${id}/output/${key}`, true);
      }
    }
  }
  for (const row of asArray(usecase.authority).map(asRecord).filter((item): item is Record<string, unknown> => !!item)) {
    const actor = String(row.actor ?? '');
    const grant = String(row.grant ?? '');
    if (!accessGrants.some(item => item.actorRef === actor && item.grantId === grant)) {
      errors.push(`grant: actor "${actor}" has no grant "${grant}" in the L4 access`);
    }
  }
  for (const compute of asArray(usecase.computes).map(asRecord).filter((item): item is Record<string, unknown> => !!item)) {
    if (typeof compute.ruleId === 'string' && compute.ruleId && !FIELD_RULES.has(compute.ruleId) && !pack.rules.some(rule => rule.ruleId === compute.ruleId)) {
      errors.push(`ruleId: "${compute.ruleId}" is not in the L4`);
    }
    const field = typeof compute.field === 'string' ? compute.field : '';
    scanProse(compute.formula, base({ aliases: aliases.map(item => item.name), allowItemAs: field.includes('items[]') }), errors, `${id}/formula`);
    noteInterpretation(compute.interpretation, pack, errors);
  }
  const search = asRecord(usecase.search);
  if (search) {
    const at = aliases.filter(item => item.order < numberOr(search.order, 0)).map(item => item.name);
    const ctx = base({ aliases: at });
    if (typeof search.term === 'string') checkOriginToken(search.term, ctx, errors, `${id}/search`, true);
    if (typeof search.fields === 'string') {
      if (searchFieldsIsRecordPath(search.fields)) {
        errors.push(`search.fields: ${id}/search.fields is the origin of the list of field names to search (an input such as input.campos, filled by the route with a literal), not a path of the record (convention 18)`);
      } else {
        checkOriginToken(search.fields, ctx, errors, `${id}/search`, true);
      }
    }
  }
  literals(usecase, errors, id);
}

/** Convention 18. `search.fields` carries field names from an input; a bare path or an alias path is a record path. */
function searchFieldsIsRecordPath(raw: string): boolean {
  const token = raw.trim().split(/\s+/u)[0] ?? '';
  if (!token) return false;
  const body = token.startsWith('in:') ? token.slice(3) : token;
  if (body === 'input' || body.startsWith('input.') || body === 'system' || RESERVED_ORIGIN.test(body)) return false;
  return true;
}

function aliasesOf(usecase: Record<string, unknown>): Array<{ name: string; order: number }> {
  const out: Array<{ name: string; order: number }> = [];
  asArray(usecase.reads).forEach((item, index) => {
    const row = asRecord(item);
    if (row && typeof row.as === 'string') out.push({ name: row.as, order: numberOr(row.order, index) });
  });
  asArray(usecase.writes).forEach((item, index) => {
    const row = asRecord(item);
    if (row && typeof row.as === 'string') out.push({ name: row.as, order: numberOr(row.order, 1000 + index) });
  });
  return out;
}

function checkEntityCapability(entityId: string, store: string, capability: string, pack: RoutePackage, errors: string[]): void {
  const entity = entityById(pack, entityId);
  if (!entity) {
    errors.push(`entity: "${entityId}" is not in the L4`);
    return;
  }
  if (entity.capabilities.some(item => item.name === capability)) return;
  if (store === 'module' && MODULE_TABLE_CAPABILITIES.has(capability)) return;
  errors.push(`capability: "${entityId}" does not declare "${capability}"`);
}

function noteInterpretation(value: unknown, pack: RoutePackage, errors: string[]): void {
  const row = asRecord(value);
  if (!row) return;
  const basedOn = asArray(row.basedOn).filter((item): item is string => typeof item === 'string');
  if (!basedOn.length) errors.push('interpretation: basedOn must list at least one L4 #<id>');
  for (const ref of basedOn) {
    const problem = l4RefProblem(ref, pack);
    if (problem) errors.push(problem);
  }
}

function l4RefProblem(ref: string, pack: RoutePackage): string | null {
  const match = /^l4\/([^#]+)#([^#]+)$/u.exec(ref);
  if (!match) return `interpretation: "${ref}" is not <file>#<id>`;
  const file = match[1] ?? '';
  const id = match[2] ?? '';
  const moduleName = pack.routeId.split('.')[0] ?? '';
  if (!file.startsWith(`${moduleName}/`)) return `interpretation: "${ref}" file is not in the L4`;
  const rel = file.slice(moduleName.length + 1);
  if (rel === 'rules.defs.ts') return pack.rules.some(rule => rule.ruleId === id) ? null : `interpretation: "${ref}" id is not in the L4 file`;
  const ontology = /^ontology\/(.+)\.defs\.ts$/u.exec(rel);
  if (ontology) {
    const entity = entityById(pack, ontology[1] ?? '');
    if (!entity) return `interpretation: "${ref}" file is not in the L4`;
    const found = entity.entityId === id
      || entity.capabilities.some(item => item.name === id)
      || entity.ruleIds.includes(id)
      || entity.fields.some(field => field.path === id || field.path.endsWith(`.${id}`))
      || entity.events.some(event => event.eventId === id);
    return found ? null : `interpretation: "${ref}" id is not in the L4 file`;
  }
  if (rel === 'access.defs.ts') {
    const found = pack.actors.some(actor => actor.actorId === id) || pack.grants.some(grant => grant.grantId === id);
    return found ? null : `interpretation: "${ref}" id is not in the L4 file`;
  }
  if (rel === 'integration.defs.ts') {
    const found = pack.entities.some(entity => entity.events.some(event => event.eventId === id));
    return found ? null : `interpretation: "${ref}" id is not in the L4 file`;
  }
  return `interpretation: "${ref}" file is not in the L4`;
}

function checkOriginTree(value: unknown, ctx: OriginCtx, errors: string[], path: string, strict: boolean): void {
  if (typeof value === 'string') {
    checkOriginToken(value, ctx, errors, path, strict);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => checkOriginTree(item, ctx, errors, `${path}/${index}`, strict));
    return;
  }
  const row = asRecord(value);
  if (!row || 'literal' in row) return;
  for (const [key, child] of Object.entries(row)) checkOriginTree(child, ctx, errors, `${path}/${key}`, strict);
}

function scanProse(value: unknown, ctx: OriginCtx, errors: string[], path: string): void {
  if (typeof value !== 'string') return;
  for (const match of value.match(/input(?:\.[A-Za-z0-9_]+)+/gu) ?? []) checkOriginToken(match, ctx, errors, path, true);
  for (const match of value.match(/\bin:[A-Za-z_][A-Za-z0-9_]*[.\[]/gu) ?? []) checkOriginToken(match, ctx, errors, path, true);
}

/** Every contract rule is a key, the value names a use case this route calls, and that use case covers the rule. */
function checkRulesCovered(endpoint: Record<string, unknown>, calls: Array<Record<string, unknown>>, pack: RoutePackage, byId: ReadonlyMap<string, Record<string, unknown>>, errors: string[]): void {
  const covered = asRecord(endpoint.rulesCovered);
  if (!covered) {
    errors.push('rulesCovered: required unless the route is unavailable');
    return;
  }
  const called = calls.map(call => String(asRecord(call.usecase)?.nome ?? '')).filter(nome => nome);
  for (const ruleId of pack.contract.rules) {
    const value = covered[ruleId];
    if (typeof value !== 'string' || !value.trim()) {
      errors.push(`rulesCovered: contract rule "${ruleId}" is missing`);
      continue;
    }
    const named = called.filter(nome => value.includes(nome));
    if (!named.length) {
      errors.push(`rulesCovered: "${ruleId}" does not name a called use case`);
      continue;
    }
    if (value.includes('notWritten')) continue;
    const found = named.some(nome => {
      const def = byId.get(nome);
      if (def) return usecaseRuleIds(def).has(ruleId);
      return pack.catalog.find(item => item.id === nome)?.rules.includes(ruleId) ?? false;
    });
    if (!found) errors.push(`rulesCovered: "${ruleId}" is not a check, a filter of a read (for), a compute or a rulesCoveredByInput of ${named.join(' or ')}`);
  }
}

/**
 * Convention 47. A use case is a domain operation: its main entity and its kind (list, read, create, update, delete).
 * Empty when it reads and writes nothing.
 */
export function usecaseOperation(usecase: Record<string, unknown>): string {
  const writes = asArray(usecase.writes).map(asRecord).filter((item): item is Record<string, unknown> => !!item);
  if (writes.length) return `${String(writes[0].entity ?? '')} ${String(writes[0].operation ?? 'write')}`;
  const reads = asArray(usecase.reads).map(asRecord).filter((item): item is Record<string, unknown> => !!item).sort((left, right) => numberOr(left.order, 0) - numberOr(right.order, 0));
  if (!reads.length) return '';
  const listed = reads.find(read => typeof read.itemAs === 'string' && read.itemAs);
  if (listed) return `${String(listed.entity ?? '')} list`;
  const first = reads[0];
  if (asRecord(usecase.paging) || String(first.capability ?? '').startsWith('locate.')) return `${String(first.entity ?? '')} list`;
  return `${String(reads[0].entity ?? '')} read`;
}

/** Convention 47. A new use case that does the operation of a catalog one is refused unless it says `newBecause`. */
function checkNewUsecases(usecases: Array<Record<string, unknown>>, pack: RoutePackage, errors: string[]): void {
  const known = new Map<string, string>();
  for (const item of pack.catalog) if (item.operation && !known.has(item.operation)) known.set(item.operation, item.id);
  const inCatalog = new Set(pack.catalog.map(item => item.id));
  for (const usecase of usecases) {
    const id = String(usecase.usecaseId ?? '');
    if (inCatalog.has(id)) continue;
    const operation = usecaseOperation(usecase);
    const same = operation ? known.get(operation) : undefined;
    if (!same) continue;
    if (typeof usecase.newBecause === 'string' && usecase.newBecause.trim()) continue;
    errors.push(`usecase: "${id}" does the operation "${operation}" of the catalog use case "${same}"; call "${same}" (write it again under the same id in usecases if it needs more) or give newBecause (convention 47)`);
  }
}

/** Convention 46. The input fields a use case requires: each call needs an origin for every one. */
export function requiredInputs(usecase: Record<string, unknown>): string[] {
  const input = asRecord(usecase.input);
  if (!input) return [];
  return Object.entries(input).filter(([, field]) => asRecord(field)?.required === true).map(([name]) => name);
}

/** An origin for `a.b.c` is the key `a.b.c`, or `a` then `b` then `c` nested, ending in an origin. */
function argHasOrigin(args: unknown, field: string): boolean {
  const row = asRecord(args);
  if (!row) return false;
  const direct = row[field];
  if (direct !== undefined && direct !== null && direct !== '') return true;
  const dot = field.indexOf('.');
  if (dot < 0) return false;
  const nested = asRecord(row[field.slice(0, dot)]);
  return !!nested && !('literal' in nested) && argHasOrigin(nested, field.slice(dot + 1));
}

/** Convention 45. An id of another record that the input carries and the use case writes has a read with `notFound` before the write. */
function checkWrittenReferences(writes: Array<Record<string, unknown>>, reads: Array<Record<string, unknown>>, pack: RoutePackage, id: string, errors: string[]): void {
  for (const write of writes) {
    const entity = entityById(pack, String(write.entity ?? ''));
    const fields = asRecord(write.fields);
    if (!entity || !fields) continue;
    for (const reference of entity.references) {
      const origin = fields[reference.field];
      if (typeof origin !== 'string' || !origin.trim().startsWith('input.')) continue;
      const source = origin.trim();
      const found = reads.some(read => {
        if (read.entity !== reference.to || !asRecord(read.notFound)) return false;
        if (numberOr(read.order, 0) >= numberOr(write.order, 1000)) return false;
        const where = asRecord(read.where);
        return typeof where?.id === 'string' && where.id.trim() === source;
      });
      if (!found) errors.push(`reference: ${id} writes ${String(write.entity)}.${reference.field} from ${source}, so it needs a read of ${reference.to} by id ${source} with notFound before the write (convention 45)`);
    }
  }
}

/** Convention 44: a cause has one reading in the module. The catalog of earlier routes and the answer itself must agree. */
function checkOneReadingPerCause(usecases: Array<Record<string, unknown>>, pack: RoutePackage, errors: string[]): void {
  const replaced = new Set(usecases.map(item => String(item.usecaseId ?? '')));
  const known = new Map<string, string>();
  for (const item of pack.catalog) {
    if (replaced.has(item.id)) continue;
    for (const entry of item.interpretations) if (!known.has(entry.cause)) known.set(entry.cause, entry.reading);
  }
  for (const usecase of usecases) {
    for (const entry of usecaseInterpretations(usecase)) {
      const reading = known.get(entry.cause);
      if (reading === undefined) {
        known.set(entry.cause, entry.reading);
        continue;
      }
      if (reading.trim() !== entry.reading.trim()) {
        errors.push(`interpretation: ${entry.cause} already has another reading in this module (convention 44); write exactly this reading: ${reading}`);
      }
    }
  }
}

/** The rules a use case covers: a check, a compute, an input rule, or the `for` of a read (a rule placed as the filter of that read). */
export function usecaseRuleIds(usecase: Record<string, unknown>): Set<string> {
  const rules = new Set<string>();
  for (const key of ['checks', 'computes', 'rulesCoveredByInput']) {
    for (const item of asArray(usecase[key])) {
      const ruleId = asRecord(item)?.ruleId;
      if (typeof ruleId === 'string' && ruleId) rules.add(ruleId);
    }
  }
  for (const read of asArray(usecase.reads)) {
    for (const entry of asArray(asRecord(read)?.for)) if (typeof entry === 'string' && entry) rules.add(entry);
  }
  return rules;
}

/** Convention 44: each `ambiguity.*` cause of a use case with its reading. */
export function usecaseInterpretations(usecase: Record<string, unknown>): Array<{ cause: string; reading: string }> {
  const out: Array<{ cause: string; reading: string }> = [];
  for (const key of ['checks', 'computes']) {
    for (const item of asArray(usecase[key])) {
      const row = asRecord(item);
      const interpretation = asRecord(row?.interpretation);
      if (!row || !interpretation) continue;
      const basedOn = asArray(interpretation.basedOn).filter((entry): entry is string => typeof entry === 'string');
      const cause = interpretationCause(typeof row.ruleId === 'string' ? row.ruleId : undefined, basedOn);
      const reading = typeof interpretation.reading === 'string' ? interpretation.reading : '';
      if (!out.some(entry => entry.cause === cause)) out.push({ cause, reading });
    }
  }
  return out;
}

/** The model writes `reading` and `basedOn`. The cause is this code. */
function stampInterpretationCauses(root: Record<string, unknown>): void {
  for (const usecase of asArray(root.usecases).map(asRecord)) {
    if (!usecase) continue;
    for (const item of [...asArray(usecase.checks), ...asArray(usecase.computes)].map(asRecord)) {
      if (!item) continue;
      const interpretation = asRecord(item.interpretation);
      if (!interpretation) continue;
      const basedOn = asArray(interpretation.basedOn).filter((entry): entry is string => typeof entry === 'string');
      const ruleId = typeof item.ruleId === 'string' && item.ruleId ? item.ruleId : undefined;
      interpretation.improve = interpretationCause(ruleId, basedOn);
    }
  }
}

function endpointCtx(aliases: readonly string[], inputPaths: ReadonlySet<string>): OriginCtx {
  return { aliases, inputPaths, itemAs: new Set(), pagingAs: '', pagingOrder: null, readOrder: null, allowItemAs: false };
}

function checkOriginToken(raw: string, ctx: OriginCtx, errors: string[], path: string, strict: boolean): void {
  const token = raw.trim().split(/\s+/u)[0] ?? '';
  if (!token || token === 'output') return;
  const body = token.startsWith('in:') ? token.slice(3) : token;
  if (body === 'system' || RESERVED_ORIGIN.test(body) && !body.startsWith('input')) return;
  if (body.startsWith('input.') || body === 'input') {
    const field = body === 'input' ? '' : body.slice('input.'.length);
    if (field && !pathExists(field, ctx.inputPaths)) errors.push(`origin: input.${field} is not an input field (${path})`);
    return;
  }
  const alias = /^[A-Za-z_][A-Za-z0-9_]*/u.exec(body)?.[0] ?? '';
  const looksLikeAlias = token.startsWith('in:') || body.includes('.') || body.includes('[');
  if (!alias || !looksLikeAlias) return;
  const problem = namedOriginProblem(alias, ctx, path);
  if (problem) {
    errors.push(problem);
    return;
  }
  if (ctx.itemAs.has(alias) || (ctx.pagingAs && alias === ctx.pagingAs)) return;
  if (ctx.aliases.includes(alias)) return;
  if (!strict && !token.startsWith('in:')) return;
  if (ctx.allowItemAs) {
    errors.push(`origin: "${alias}" is not declared as itemAs on a list read (convention 41) (${path})`);
    return;
  }
  errors.push(`origin: "${alias}" is not a previous read or call (${path})`);
}

/** Convention 41. A declared itemAs or paging name is not a free alias. */
function namedOriginProblem(alias: string, ctx: OriginCtx, path: string): string | null {
  if (ctx.itemAs.has(alias)) {
    if (ctx.allowItemAs) return null;
    return `origin: "${alias}" is an itemAs name and is only valid on items[] output and items[] computes (convention 41) (${path})`;
  }
  if (ctx.pagingAs && alias === ctx.pagingAs) {
    const later = ctx.readOrder !== null && ctx.pagingOrder !== null && ctx.readOrder > ctx.pagingOrder;
    if (later) return null;
    return `origin: "${alias}" is a paging name and is only valid in a read with order greater than the paging (convention 41) (${path})`;
  }
  return null;
}

function pathExists(path: string, paths: ReadonlySet<string>): boolean {
  if (paths.has(path)) return true;
  const prefix = `${path}.`;
  for (const item of paths) if (item.startsWith(prefix)) return true;
  return false;
}

function routeInputPaths(pack: RoutePackage): Set<string> {
  const ifaces = new Map(pack.contract.interfaces.map(item => [item.name, item.body]));
  return collectPaths(parseType(pack.contract.input), '', ifaces, new Set());
}

function requiredOutputLeaves(pack: RoutePackage): string[] {
  const ifaces = new Map(pack.contract.interfaces.map(item => [item.name, item.body]));
  const out: string[] = [];
  collectRequired(parseType(pack.contract.output), '', ifaces, new Set(), out);
  return out;
}

function inputKeys(input: Record<string, unknown> | null): Set<string> {
  return new Set(input ? Object.keys(input) : []);
}

interface TypeField { name: string; optional: boolean; type: TypeNode }
type TypeNode = { kind: 'leaf' } | { kind: 'name'; name: string } | { kind: 'array'; of: TypeNode } | { kind: 'object'; fields: TypeField[] };

function collectPaths(node: TypeNode, prefix: string, ifaces: ReadonlyMap<string, string>, seen: Set<string>): Set<string> {
  const out = new Set<string>();
  const add = (path: string) => { if (path) out.add(path); };
  if (node.kind === 'array') {
    for (const path of collectPaths(node.of, `${prefix}[]`, ifaces, seen)) out.add(path);
    return out;
  }
  if (node.kind === 'name') {
    const body = ifaces.get(node.name);
    if (!body || seen.has(node.name)) { add(prefix); return out; }
    seen.add(node.name);
    for (const path of collectPaths(parseType(`{${body}}`), prefix, ifaces, seen)) out.add(path);
    seen.delete(node.name);
    return out;
  }
  if (node.kind === 'leaf') { add(prefix); return out; }
  add(prefix);
  for (const field of node.fields) {
    const path = prefix ? `${prefix}.${field.name}` : field.name;
    add(path);
    for (const child of collectPaths(field.type, path, ifaces, seen)) out.add(child);
  }
  return out;
}

function collectRequired(node: TypeNode, prefix: string, ifaces: ReadonlyMap<string, string>, seen: Set<string>, out: string[]): void {
  if (node.kind === 'array') {
    collectRequired(node.of, `${prefix}[]`, ifaces, seen, out);
    return;
  }
  if (node.kind === 'name') {
    const body = ifaces.get(node.name);
    if (!body || seen.has(node.name)) { if (prefix) out.push(prefix); return; }
    seen.add(node.name);
    collectRequired(parseType(`{${body}}`), prefix, ifaces, seen, out);
    seen.delete(node.name);
    return;
  }
  if (node.kind === 'leaf') { if (prefix) out.push(prefix); return; }
  for (const field of node.fields) {
    if (field.optional) continue;
    const path = prefix ? `${prefix}.${field.name}` : field.name;
    if (field.type.kind === 'leaf' || (field.type.kind === 'name' && !ifaces.has(field.type.name))) out.push(path);
    else collectRequired(field.type, path, ifaces, seen, out);
  }
}

function parseType(source: string): TypeNode {
  let i = 0;
  return read();

  function skip(): void {
    while (i < source.length && /\s/u.test(source[i] ?? '')) i += 1;
  }
  function read(): TypeNode {
    skip();
    if (source[i] === '{') return readObject();
    if (source[i] === "'" || source[i] === '"') return readQuoted();
    const name = readIdent();
    if (!name) return { kind: 'leaf' };
    let node: TypeNode = { kind: 'name', name };
    skip();
    while (source.startsWith('[]', i)) {
      i += 2;
      node = { kind: 'array', of: node };
      skip();
    }
    if (source[i] === '|') return { kind: 'leaf' };
    return node;
  }
  function readQuoted(): TypeNode {
    while (i < source.length && source[i] !== ';' && source[i] !== '}') {
      const quote = source[i];
      if (quote === "'" || quote === '"') {
        i += 1;
        while (i < source.length && source[i] !== quote) i += 1;
        i += 1;
        continue;
      }
      if (source[i] === ',' ) break;
      i += 1;
    }
    return { kind: 'leaf' };
  }
  function readIdent(): string {
    skip();
    if (source.startsWith('readonly ', i)) i += 'readonly '.length;
    const start = i;
    while (i < source.length && /[A-Za-z0-9_]/u.test(source[i] ?? '')) i += 1;
    return source.slice(start, i);
  }
  function readObject(): TypeNode {
    i += 1;
    const fields: TypeField[] = [];
    for (;;) {
      skip();
      if (i >= source.length || source[i] === '}') { i += 1; break; }
      if (source.startsWith('readonly ', i)) i += 'readonly '.length;
      const name = readIdent();
      if (!name) { i += 1; continue; }
      skip();
      let optional = false;
      if (source[i] === '?') { optional = true; i += 1; skip(); }
      if (source[i] === ':') i += 1;
      const type = read();
      fields.push({ name, optional, type });
      skip();
      if (source[i] === ';') i += 1;
    }
    return { kind: 'object', fields };
  }
}

function literals(value: unknown, errors: string[], path: string): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => literals(item, errors, `${path}/${index}`));
    return;
  }
  const row = asRecord(value);
  if (!row) return;
  if ('literal' in row && (typeof row.why !== 'string' || !row.why.trim())) errors.push(`literal: ${path} needs why`);
  for (const [key, child] of Object.entries(row)) literals(child, errors, `${path}/${key}`);
}

function schemaProblems(value: unknown): string[] {
  const errors: string[] = [];
  checkSchema(routeAnswerSchema, value, routeAnswerSchema, '', errors);
  return errors;
}

function checkSchema(schema: JsonSchema, value: unknown, root: JsonSchema, path: string, errors: string[]): void {
  const resolved: JsonSchema = schema.$ref ? resolveRef(root, schema.$ref) ?? schema : schema;
  if (resolved.const !== undefined && value !== resolved.const) {
    errors.push(`schema: ${path || '/'} must be ${JSON.stringify(resolved.const)}`);
    return;
  }
  if (resolved.enum && !resolved.enum.includes(value)) {
    errors.push(`schema: ${path || '/'} must be one of ${resolved.enum.join(', ')}`);
    return;
  }
  if (resolved.type === 'object') {
    const row = asRecord(value);
    if (!row) { errors.push(`schema: ${path || '/'} must be an object`); return; }
    for (const key of resolved.required ?? []) if (!(key in row)) errors.push(`schema: ${path || '/'} missing ${key}`);
    if (resolved.additionalProperties === false) {
      const allowed = new Set(Object.keys(resolved.properties ?? {}));
      for (const key of Object.keys(row)) if (!allowed.has(key)) errors.push(`schema: ${path || '/'} unexpected ${key}`);
    }
    for (const [key, child] of Object.entries(resolved.properties ?? {})) {
      if (key in row) checkSchema(child, row[key], root, `${path}/${key}`, errors);
    }
    return;
  }
  if (resolved.type === 'array') {
    if (!Array.isArray(value)) { errors.push(`schema: ${path || '/'} must be an array`); return; }
    if (resolved.items) value.forEach((item, index) => checkSchema(resolved.items as JsonSchema, item, root, `${path}/${index}`, errors));
    return;
  }
  if (resolved.type === 'string') {
    if (typeof value !== 'string') errors.push(`schema: ${path || '/'} must be a string`);
    else {
      if (resolved.minLength !== undefined && value.length < resolved.minLength) errors.push(`schema: ${path || '/'} must not be empty`);
      if (resolved.pattern && !new RegExp(resolved.pattern, 'u').test(value)) errors.push(`schema: ${path || '/'} must be single or none`);
    }
  }
  if (resolved.type === 'number' && typeof value !== 'number') errors.push(`schema: ${path || '/'} must be a number`);
}

function resolveRef(root: JsonSchema, ref: string): JsonSchema | null {
  if (!ref.startsWith('#/$defs/')) return null;
  return root.$defs?.[ref.slice('#/$defs/'.length)] ?? null;
}

function entityById(pack: RoutePackage, entityId: string) {
  return pack.entities.find(entity => entity.entityId === entityId);
}

function startsWith(value: unknown, prefix: string): boolean {
  return typeof value === 'string' && value.startsWith(prefix);
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' ? value : fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
