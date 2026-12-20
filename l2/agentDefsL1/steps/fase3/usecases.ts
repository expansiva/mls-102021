/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/usecases.ts" enhancement="_blank"/>

import { renderNeedLine, type DecisionNeed } from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';
import { explainedDerived, PORT_HEADER, type DerivedDefText, type PortFunction } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { validateL1Usecase } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import {
  L1_DEFS_SCHEMA_VERSION,
  type L1Check,
  type L1Compute,
  type L1Event,
  type L1Field,
  type L1Read,
  type L1Serves,
  type L1UsecaseDef,
  type L1Write,
  type L1Authority,
  type L1Paging,
} from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

export const WRITE_USECASE = 'writeUsecase';

const fieldSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['type'],
  properties: {
    type: { type: 'string' },
    required: { type: 'boolean' },
  },
} as const;

const readSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['as', 'entity', 'store', 'capability', 'port', 'function'],
  properties: {
    as: { type: 'string' },
    entity: { type: 'string' },
    store: { type: 'string' },
    capability: { type: 'string' },
    port: { type: 'string' },
    function: { type: 'string' },
  },
} as const;

const writeSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['entity', 'store', 'operation', 'fields', 'port', 'function'],
  properties: {
    entity: { type: 'string' },
    store: { type: 'string' },
    operation: { type: 'string' },
    fields: { type: 'array', items: { type: 'string' } },
    port: { type: 'string' },
    function: { type: 'string' },
  },
} as const;

/** The actor of a use case is the authenticated person the endpoint passes. The model never writes it. */
export const ACTOR_INPUT = 'actor';

/** A parameter of a need that comes from the person of the session is the actor: the code passes it, the model does not see it. */
/** The names the platform gives the version of a write ("writes are versioned (version / expectedVersion)" in its invariants). */
const VERSION_NAMES: ReadonlySet<string> = new Set(['version', 'expectedVersion']);

/** A parameter that carries the version of the record the caller read: by its name or by the last name of the input it comes from. */
export function isVersionParam(param: { name: string; from: string }): boolean {
  return VERSION_NAMES.has(param.name) || VERSION_NAMES.has(param.from.split('.').pop() ?? '');
}

export function isActorParam(param: { from: string }): boolean {
  return param.from.startsWith('session.person.');
}

/** The contract type allows null (`T | null`). The use case input has to keep it: the endpoint refuses a null the type does not allow, with 400. */
export function typeAllowsNull(type: string): boolean {
  return type.split('|').some(part => part.trim() === 'null');
}
export const SESSION_ACTOR_FIELD = { type: 'SessionActor', required: true } as const;
export const SESSION_ACTOR_DEF = { from: 'input.actor' } as const;
/** What step 4 puts in `args.actor` of every call: the session actor of the endpoint. */
export const SESSION_ACTOR_ORIGIN = 'session.actor';

export const WRITE_USECASE_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['usecaseId', 'purpose', 'input', 'output', 'reads', 'checks', 'computes', 'writes', 'events', 'authority', 'serves'],
  properties: {
    usecaseId: { type: 'string' },
    purpose: { type: 'string' },
    input: { type: 'object', additionalProperties: fieldSchema },
    output: { type: 'object', additionalProperties: fieldSchema },
    reads: { type: 'array', items: readSchema },
    checks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['when', 'error'],
        properties: {
          rule: { type: 'string' },
          grant: { type: 'string' },
          when: { type: 'string' },
          error: { type: 'number', enum: [404, 403, 422, 409] },
        },
      },
    },
    computes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          field: { type: 'string' },
          rule: { type: 'string' },
          formula: { type: 'string' },
        },
      },
    },
    writes: { type: 'array', items: writeSchema },
    events: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['eventId'],
        properties: { eventId: { type: 'string' } },
      },
    },
    transaction: { type: 'string' },
    authority: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['actor', 'grant', 'entity', 'access', 'disclosure', 'for'],
        properties: {
          actor: { type: 'string' },
          grant: { type: 'string' },
          entity: { type: 'string' },
          access: { type: 'string', enum: ['read', 'write'] },
          disclosure: { type: 'string' },
          for: { type: 'string' },
        },
      },
    },
    serves: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['endpoint', 'needId', 'args'],
        properties: {
          endpoint: { type: 'string' },
          needId: { type: 'string' },
          args: { type: 'object', additionalProperties: { type: 'string' } },
          output: { type: 'object', additionalProperties: { type: 'string' } },
        },
      },
    },
  },
} as const;

export interface UsecaseFacts {
  ports: ReadonlyArray<{ port: string; function: string }>;
  derived: readonly string[];
  /** Fields the L4 marks `derived`, by entity: a write is checked by this attribute, never by a name. */
  derivedByEntity: Readonly<Record<string, readonly string[]>>;
  rules: readonly string[];
  /** Rules `rules.defs.ts` of the module defines (non-empty text). A check cites one of these. A platform rule the entity only lists stays in `rules`. */
  moduleRules?: readonly string[];
  /** The grants of `access.defs`, with the entities they cover: a 404 cites one. */
  grants: ReadonlyArray<{ grantId: string; entities: readonly string[] }>;
  /** Fields an `l1Derived` def explains as `computed` or `platform`: a compute of one that is not an output is refused. */
  explained: readonly string[];
  /** L4 fields as `<Entity>.<path>`. A check may cite one in `rule`: the description of the field states the requirement. */
  fields?: readonly string[];
  needs: readonly DecisionNeed[];
  priorServes: readonly L1Serves[];
}

/** Needs of one use case, the whole L4, the ports, the hexagonal note, and the current def when extending. */
export function renderUsecasePackage(
  name: string,
  needs: readonly DecisionNeed[],
  l4Text: string,
  ports: readonly PortFunction[],
  hexagonal: string,
  current: L1UsecaseDef | null,
): string {
  const needLines = needs.length
    ? needs.map(renderNeedLine).join('\n')
    : '(none)';
  const portLines = ports.length
    ? ports.map(port => `${port.port}.${port.name} (${port.input}) -> ${port.output}: ${port.description}`).join('\n')
    : '(none)';
  const sections = [
    `# Use case ${name}`,
    '# Needs',
    needLines,
    '# L4 of the module',
    l4Text.trim(),
    '# Port functions',
    PORT_HEADER,
    portLines,
    '# Hexagonal',
    hexagonal.trim(),
  ];
  if (current) {
    sections.push('# Current def', JSON.stringify(current));
  }
  return sections.join('\n');
}

export function usecaseFacts(inventory: ModuleInventory, ports: readonly PortFunction[], derivedDefs: readonly DerivedDefText[] = []): Pick<UsecaseFacts, 'ports' | 'derived' | 'derivedByEntity' | 'rules' | 'moduleRules' | 'grants' | 'explained' | 'fields'> {
  const derived: string[] = [];
  const derivedByEntity: Record<string, string[]> = {};
  const rules = new Set<string>();
  const fields: string[] = [];
  for (const entity of inventory.entities) {
    for (const field of entity.fields) {
      fields.push(`${entity.entityId}.${field.path}`);
      if (field.derived) {
        derived.push(field.path);
        (derivedByEntity[entity.entityId] ??= []).push(field.path);
      }
    }
    for (const ruleId of entity.ruleIds) rules.add(ruleId);
  }
  for (const rule of inventory.rules) rules.add(rule.ruleId);
  const explained: string[] = [];
  for (const fields of explainedDerived(derivedDefs).values()) {
    for (const [field, answer] of fields) {
      if (answer === 'computed' || answer === 'platform') explained.push(field);
    }
  }
  return {
    ports: ports.map(port => ({ port: port.port, function: port.name })),
    derived,
    derivedByEntity,
    rules: [...rules],
    moduleRules: inventory.rules.filter(rule => rule.text.trim() !== '').map(rule => rule.ruleId),
    grants: inventory.grants.map(grant => ({ grantId: grant.grantId, entities: [...grant.entityRefs] })),
    explained,
    fields,
  };
}

/** A path names a field when it is that field or one holds the other as a dotted tail. */
function namesField(path: string, field: string): boolean {
  return path === field || path.endsWith(`.${field}`) || field.endsWith(`.${path}`);
}

/** A path split in the root of the record or collection and the tail inside it: the root runs to the last `[]`, or is the first segment. */
export function splitOutputPath(path: string): { root: string; tail: string; list: boolean } {
  const at = path.lastIndexOf('[]');
  if (at >= 0) return { root: path.slice(0, at + 2), tail: path.slice(at + 2).replace(/^\./u, ''), list: true };
  const segments = path.split('.');
  return { root: segments[0] ?? '', tail: segments.slice(1).join('.'), list: false };
}

/** The collections a use case returns: the roots of the output keys that run through a `[]`. */
export function outputCollections(output: Readonly<Record<string, unknown>>): string[] {
  return [...new Set(Object.keys(output).map(key => splitOutputPath(key)).filter(item => item.list).map(item => item.root))];
}

/** The records and collections an output names: the roots of the keys that have a path. A record that holds a collection is the same root. Flat keys are fields of the one record. */
export function outputRoots(output: Readonly<Record<string, unknown>>): string[] {
  const roots = [...new Set(Object.keys(output).filter(key => key.includes('.') || key.includes('[]')).map(key => splitOutputPath(key)))].map(item => item);
  const listRoots = roots.filter(item => item.list).map(item => item.root);
  return [...new Set(roots.map(item => item.root))].filter(root => listRoots.includes(root) || !listRoots.some(list => list.startsWith(`${root}.`)));
}

/**
 * The key of the use case output that feeds a want of the endpoint, or '' when none does.
 * The use case names its output by the domain, not by the endpoint: a want is matched by its tail (what follows its root) against the
 * collection or the record of the use case. A want and a key that are written the same are the same. With two collections a tail is
 * ambiguous, and `map` (`serves[].output`, endpoint collection -> use-case collection) says which one. `strict` also asks for the same
 * cardinality: a want that is one record is not fed by a collection.
 */
export function outputKeyFor(output: Readonly<Record<string, unknown>>, want: string, map: Readonly<Record<string, string>> = {}, strict = false): string {
  if (Object.prototype.hasOwnProperty.call(output, want)) return want;
  const wanted = splitOutputPath(want);
  const keys = Object.keys(output);
  const mapped = map[wanted.root];
  if (mapped) {
    const key = wanted.tail ? `${mapped}.${wanted.tail}` : mapped;
    if (Object.prototype.hasOwnProperty.call(output, key)) return key;
  }
  const collections = outputCollections(output);
  const found = keys.filter(key => {
    const item = splitOutputPath(key);
    if (!wanted.tail || item.tail !== wanted.tail) return false;
    if (strict && item.list !== wanted.list) return false;
    return !(item.list && collections.length > 1 && !mapped);
  });
  if (found.length) return found[0] as string;
  // A flat want (`oficina`) is the last name of a key, when that name is the only one.
  if (!wanted.tail && !wanted.list) {
    // Only the fields of the record count: `id` is also a field of every collection the record holds.
    const named = keys.filter(key => !key.includes('[]') && (key.split('.').pop() ?? key) === want);
    if (named.length === 1) return named[0] as string;
  }
  // A flat key is a field of the one record, such as the envelope of a page (`page` feeds `items.page`), when that last name is the only one.
  if (!wanted.list && wanted.tail) {
    const last = want.split('.').pop() ?? want;
    const named = keys.filter(key => !key.includes('.') && !key.includes('[]') && key === last);
    if (named.length === 1) return named[0] as string;
  }
  // The whole record the want starts in (`rows` for `rows.id`).
  return Object.prototype.hasOwnProperty.call(output, want.replaceAll('[]', '').split('.')[0] ?? '') ? want.replaceAll('[]', '').split('.')[0] as string : '';
}

export function outputCovers(output: Readonly<Record<string, unknown>>, want: string, map: Readonly<Record<string, string>> = {}, strict = false): boolean {
  return outputKeyFor(output, want, map, strict) !== '';
}

/** Why a want is not fed: the use case returns it with another cardinality (the contract of the route and the use case disagree), or not at all. */
export function outputMissKind(output: Readonly<Record<string, unknown>>, want: string, map: Readonly<Record<string, string>> = {}): 'cardinality' | 'missing' {
  return outputKeyFor(output, want, map, false) ? 'cardinality' : 'missing';
}

export function outputMiss(output: Readonly<Record<string, unknown>>, want: string, name: string, map: Readonly<Record<string, string>> = {}): string {
  const wanted = splitOutputPath(want);
  if (outputMissKind(output, want, map) === 'cardinality') {
    return `want ${want} is ${wanted.list ? 'a collection' : 'one record'} and ${name} returns ${wanted.list ? 'one record' : 'a collection'}: the cardinality differs`;
  }
  return `want ${want} is not in the output of ${name}`;
}

/** The fields a write stores that the L4 marks `derived` on that entity (matched by path or by the last name of the path). */
export function derivedFieldsWritten(write: { entity: string; fields: readonly string[] }, derivedByEntity: Readonly<Record<string, readonly string[]>>): string[] {
  const derived = derivedByEntity[write.entity] ?? [];
  const last = (path: string): string => path.split('.').pop() ?? path;
  return write.fields.filter(field => derived.some(path => path === field || last(path) === last(field)));
}

/**
 * A leaf a gap of the route holds is neither returned nor computed: the L4 does not give it (convention 37).
 * Looks at the keys of `output` (a key may be a path, `rows[].id`) and at the `field` of every compute.
 */
function heldNamed(need: DecisionNeed, def: L1UsecaseDef, served: readonly DecisionNeed[]): string[] {
  const errors: string[] = [];
  const keys = Object.keys(def.output);
  // What another need served by the same use case asks for is given by the L4 there: it is not held here.
  const asked = served.flatMap(item => item.wants).map(want => want.replaceAll('[]', ''));
  for (const leaf of need.heldLeaves) {
    const flat = leaf.replaceAll('[]', '');
    const same = (path: string): boolean => {
      const bare = path.replaceAll('[]', '');
      return bare === flat || flat.endsWith(`.${bare}`) || bare.endsWith(`.${flat}`);
    };
    // The same match as the refusal below, plus a want under the leaf (`items` held, `items.items.id` asked): what a served need asks for is not held.
    if (asked.some(want => same(want) || want.startsWith(`${flat}.`))) continue;
    const out = keys.find(same);
    if (out) errors.push(`output ${out} is held by a gap of ${need.endpoint}: the L4 does not give ${leaf}`);
    const compute = def.computes.find(item => item.field !== undefined && same(item.field));
    if (compute) errors.push(`computes ${compute.field} is held by a gap of ${need.endpoint}: the L4 does not give ${leaf}`);
  }
  return errors;
}

/**
 * The step-3 check. Does not choose a use case.
 * An extend must keep every `serves` of the def already on disk.
 */
export function checkUsecase(facts: UsecaseFacts, def: L1UsecaseDef): string[] {
  const errors: string[] = [];
  const ports = new Set(facts.ports.map(item => `${item.port}.${item.function}`));
  for (const read of def.reads) {
    if (!ports.has(`${read.port}.${read.function}`)) errors.push(`read ${read.port}.${read.function} is not a port function`);
  }
  for (const write of def.writes) {
    if (!ports.has(`${write.port}.${write.function}`)) errors.push(`write ${write.port}.${write.function} is not a port function`);
    for (const field of derivedFieldsWritten(write, facts.derivedByEntity)) errors.push(`derived ${field} of ${write.entity} is written`);
  }
  const knownRules = new Set(facts.moduleRules ?? facts.rules);
  const grantEntities = new Map(facts.grants.map(grant => [grant.grantId, grant.entities]));
  def.checks.forEach((check, index) => {
    const at = `check ${index + 1}`;
    if (check.rule && !knownRules.has(check.rule) && !(facts.fields ?? []).includes(check.rule)) {
      errors.push(`${at}: the rule ${check.rule} is not a source of this check; cite a rule of the module, or the L4 field whose description states the requirement (\`<Entity>.<path>\`); a platform rule is applied by the platform`);
    }
    if (check.error === 404) {
      // The visibility of a record comes from the access: a 404 cites a grant, never a rule.
      if (check.rule) errors.push(`${at} is a 404 and cites rule ${check.rule}: a 404 cites a grant of the access (grant), not a rule`);
      if (!check.grant) errors.push(`${at} is a 404 without a grant of the access`);
      else if (!grantEntities.has(check.grant)) errors.push(`grant ${check.grant} is not in the access`);
    } else if (check.error === 409) {
      // The version read is not the version received: the platform says writes are versioned. There is no rule of the L4 and no grant behind it.
      if (check.rule || check.grant) errors.push(`${at} is a 409 and cites ${check.rule ? `rule ${check.rule}` : `grant ${check.grant}`}: a version conflict cites no rule and no grant`);
    } else if (!check.rule) {
      errors.push(`${at} is a ${check.error} without a rule of the L4`);
    }
  });
  const servedNeeds = facts.needs.filter(need => def.serves.some(item => item.endpoint === need.endpoint && item.needId === need.needId));
  if (def.checks.some(check => check.error === 409) && !servedNeeds.some(need => need.params.some(isVersionParam))) {
    errors.push('a 409 is a version conflict and needs the version of the record in the input of the need; without it, drop the 409');
  }
  for (const compute of def.computes) {
    if (!compute.field) continue;
    const hit = (facts.explained ?? []).find(field => namesField(compute.field ?? '', field));
    if (!hit) continue;
    const projected = Object.keys(def.output).some(key => namesField(key, hit) || namesField(key, compute.field ?? ''));
    if (!projected) errors.push(`${compute.field} is already computed by its derived def; drop the compute (if it is an output, only project it)`);
  }
  // A record read by id needs the 404 of its grant: the actor may not see what the access does not give.
  for (const read of def.reads) {
    if (read.capability !== 'read.byId') continue;
    const covered = def.checks.some(check => check.error === 404 && check.grant && (grantEntities.get(check.grant) ?? []).includes(read.entity));
    if (!covered) errors.push(`read.byId of ${read.entity} has no 404 check citing a grant of ${read.entity}`);
  }
  // The actor is the code's (`SESSION_ACTOR`): a check never reads it from the session.
  if (def.checks.some(check => check.when.includes('session.'))) errors.push('record check must not read the actor from the session');
  for (const need of facts.needs) {
    const hit = def.serves.find(item => item.endpoint === need.endpoint && item.needId === need.needId);
    if (!hit) {
      errors.push(`need ${need.endpoint} ${need.needId} has no serves`);
      continue;
    }
    for (const [paramName, inputName] of Object.entries(hit.args)) {
      if (inputName === ACTOR_INPUT) errors.push(`serves ${paramName} of ${need.needId} is mapped to ${ACTOR_INPUT}: it is the actor the endpoint passes, never a parameter`);
      if (inputName !== ACTOR_INPUT && need.params.some(param => param.name === paramName && isActorParam(param))) errors.push(`serves ${paramName} of ${need.needId} is the actor: the code passes it`);
    }
    for (const param of need.params) {
      if (isActorParam(param)) continue;
      const inputName = hit.args[param.name];
      if (!inputName) errors.push(`param ${param.name} of ${need.needId} has no args`);
      else if (!Object.prototype.hasOwnProperty.call(def.input, inputName)) errors.push(`args ${param.name} does not name an input`);
      else if (need.writes && param.from.startsWith('input.') && typeAllowsNull(param.type)) {
        const field = def.input[inputName];
        if (!field || !typeAllowsNull(field.type) || field.required === true) {
          errors.push(`input ${inputName} of ${need.needId} drops | null: the contract type is ${param.type}; the endpoint would refuse null with 400`);
        }
      }
    }
    // A write that receives the version of the record it changes must refuse an old one, with the record read: else the version is received and ignored and one write erases the other.
    if (need.writes && need.params.some(isVersionParam) && def.writes.length) {
      if (!def.checks.some(check => check.error === 409)) errors.push(`need ${need.endpoint} ${need.needId} writes and receives the version of the record: the use case needs a check with error 409 (the version read is not the one received)`);
      for (const entity of new Set(def.writes.map(write => write.entity))) {
        if (!def.reads.some(read => read.entity === entity)) errors.push(`the 409 of ${def.usecaseId} compares the version of ${entity}: it needs a read of ${entity}`);
      }
    }
    const collections = outputCollections(def.output);
    const roots = outputRoots(def.output);
    if (collections.length <= 1 && roots.length > 1) {
      errors.push(`output names ${roots.length} roots (${roots.join(', ')}): name it by the domain, one collection or one record, not one root per endpoint`);
    }
    if (collections.length > 1) {
      // Two collections make a tail ambiguous: the serves says which collection feeds each endpoint collection.
      const roots = [...new Set(need.wants.map(want => splitOutputPath(want)).filter(item => item.list).map(item => item.root))];
      for (const root of roots) {
        const target = hit.output?.[root];
        if (!target || !collections.includes(target)) errors.push(`output has two collections (${collections.join(', ')}): serves ${need.endpoint} ${need.needId} must map ${root} to one of them in serves.output`);
      }
    }
    for (const want of need.wants) {
      if (!outputCovers(def.output, want, hit.output)) errors.push(outputMiss(def.output, want, def.usecaseId, hit.output));
    }
    errors.push(...heldNamed(need, def, facts.needs));
  }
  for (const prior of facts.priorServes) {
    if (!def.serves.some(item => item.endpoint === prior.endpoint && item.needId === prior.needId)) {
      errors.push(`extend dropped serves ${prior.endpoint} ${prior.needId}`);
    }
  }
  return [...new Set(errors)];
}

export function parseWriteUsecase(payload: unknown): Record<string, unknown> {
  // The real host puts the tool call in `interaction.payload[0]`.
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' && !Array.isArray(args) ? args as Record<string, unknown> : {};
  if (root.type === 'flexible' && flexible?.toolName !== WRITE_USECASE) throw new Error(`expected tool ${WRITE_USECASE}`);
  for (const key of ['usecaseId', 'purpose', 'input', 'output', 'reads', 'checks', 'computes', 'writes', 'events', 'authority', 'serves']) {
    if (!Object.prototype.hasOwnProperty.call(row, key)) throw new Error(`writeUsecase requires ${key}`);
  }
  return row;
}

/** Stamps the three fields the model does not write, then checks the shape and the step-3 rules. */
export function reviewUsecase(name: string, facts: UsecaseFacts, raw: Record<string, unknown>): { errors: string[]; def: L1UsecaseDef | null } {
  const def = stampUsecase(name, raw);
  // `validateL1Usecase` also says a check has no grant or no rule; `checkUsecase` says it with the reason.
  const errors = [...validateL1Usecase(def).filter(error => !/^checks \d+ (grant|rule) must be a non-empty string$/u.test(error)), ...checkUsecase(facts, def)];
  return { errors, def: errors.length ? null : def };
}

export function renderUsecase(def: L1UsecaseDef): string {
  return `export const definition = ${JSON.stringify(def, null, 2)} as const;\n`;
}

export function usecaseReport(rows: ReadonlyArray<{ name: string; reason: string; model?: string; cost?: number; modelCalls?: number; redo?: string; carried?: boolean }>): string {
  return rows.map(row => {
    const call = row.model ? ` model ${row.model} cost ${row.cost ?? 0} calls ${row.modelCalls ?? 0}` : '';
    const again = row.redo ? ` (asked again: ${row.redo})` : row.carried ? ' (kept: direct slice and conference unchanged)' : '';
    return `${row.name}: ${row.reason}${call}${again}`;
  }).join('\n');
}

function stampUsecase(name: string, raw: Record<string, unknown>): L1UsecaseDef {
  return {
    artifactType: 'l1Usecase',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    usecaseId: name,
    purpose: typeof raw.purpose === 'string' ? raw.purpose : '',
    // The actor is the code's: whatever the model wrote under `actor` is replaced.
    input: { ...asFields(raw.input), [ACTOR_INPUT]: { ...SESSION_ACTOR_FIELD } },
    output: asFields(raw.output),
    actor: { ...SESSION_ACTOR_DEF },
    reads: asReads(raw.reads),
    checks: asChecks(raw.checks),
    computes: asComputes(raw.computes),
    writes: asWrites(raw.writes),
    events: asEvents(raw.events),
    ...(raw.paging !== undefined ? { paging: asPaging(raw.paging) } : {}),
    ...(typeof raw.transaction === 'string' ? { transaction: raw.transaction } : {}),
    authority: asAuthority(raw.authority),
    serves: asServes(raw.serves),
  };
}

function asFields(value: unknown): Record<string, L1Field> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, L1Field> = {};
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    if (!field || typeof field !== 'object' || Array.isArray(field)) continue;
    const row = field as Record<string, unknown>;
    out[key] = typeof row.required === 'boolean' ? { type: String(row.type ?? ''), required: row.required } : { type: String(row.type ?? '') };
  }
  return out;
}

function asStringMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === 'string') out[key] = item;
  }
  return out;
}

function asReads(value: unknown): L1Read[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({
    as: String(row.as ?? ''),
    entity: String(row.entity ?? ''),
    store: String(row.store ?? ''),
    capability: String(row.capability ?? ''),
    port: String(row.port ?? ''),
    function: String(row.function ?? ''),
  }));
}

function asWrites(value: unknown): L1Write[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({
    entity: String(row.entity ?? ''),
    store: String(row.store ?? ''),
    operation: String(row.operation ?? ''),
    fields: Array.isArray(row.fields) ? row.fields.filter((item): item is string => typeof item === 'string') : [],
    port: String(row.port ?? ''),
    function: String(row.function ?? ''),
  }));
}

function asChecks(value: unknown): L1Check[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({
    ...(typeof row.rule === 'string' && row.rule ? { rule: row.rule } : {}),
    ...(typeof row.grant === 'string' && row.grant ? { grant: row.grant } : {}),
    when: String(row.when ?? ''),
    error: (row.error === 403 || row.error === 404 || row.error === 422 || row.error === 409 ? row.error : 0) as 404 | 403 | 422 | 409,
  }));
}

function asComputes(value: unknown): L1Compute[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({
    ...(typeof row.field === 'string' ? { field: row.field } : {}),
    ...(typeof row.rule === 'string' ? { rule: row.rule } : {}),
    ...(typeof row.formula === 'string' ? { formula: row.formula } : {}),
  }));
}

function asEvents(value: unknown): L1Event[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({ eventId: String(row.eventId ?? '') }));
}

function asPaging(value: unknown): L1Paging {
  const row = isRecord(value) ? value : {};
  return { order: typeof row.order === 'number' ? row.order : 0, as: typeof row.as === 'string' ? row.as : '' };
}

function asAuthority(value: unknown): L1Authority[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({
    actor: String(row.actor ?? ''),
    grant: String(row.grant ?? ''),
    entity: String(row.entity ?? ''),
    access: String(row.access ?? ''),
    disclosure: String(row.disclosure ?? ''),
    for: String(row.for ?? ''),
  }));
}

function asServes(value: unknown): L1Serves[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map(row => ({
    endpoint: String(row.endpoint ?? ''),
    needId: String(row.needId ?? ''),
    args: asStringMap(row.args),
    ...(isRecord(row.output) ? { output: asStringMap(row.output) } : {}),
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
