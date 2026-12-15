/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/needs.ts" enhancement="_blank"/>

import { L1_DEFS_SCHEMA_VERSION, interpretationCause, type L1EndpointFile, type L1Gap, type L1Interpretation, type L1Need, type L1NeedComputed } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import type { InventoryEntity, InventoryRoute, ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildRoutePackage, renderRoutePackage, type RoutePackage } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { SESSION_PATHS } from '/_102021_/l2/agentDefsL1/steps/fase3/sessionPaths.js';
import { isContractGap } from '/_102021_/l2/agentDefsL1/steps/fase3/improveGroups.js';

/**
 * A port function whose adapter only throws, or throws for part of its input, must not look like a function that works.
 * The note names the error the accepted adapter body throws (code and status) and what the def says is missing.
 * Empty when the body works and throws only guards (a not-found, say).
 */
export function unavailableNote(body: string, missing: readonly string[]): string {
  const thrown = [...body.matchAll(/new AppError\(\s*'([A-Z0-9_]+)'\s*,[^;]*?,\s*(\d{3})\s*\)/gu)].map(match => `${match[1]} ${match[2]}`);
  if (thrown.length === 0) return '';
  const works = /\bthis\.(?:ctx|repo)\b/u.test(body);
  const names = missing.length ? ` (missing: ${missing.join(', ')})` : '';
  if (!works) return `UNAVAILABLE: always throws AppError ${thrown[0]}${names}; a need must not depend on it`;
  if (missing.length) return `PARTLY UNAVAILABLE: throws AppError ${thrown[0]} for what is missing${names}`;
  return '';
}

/** The line under `# Port functions` in every package of fase 3: what a port returns. */
export const PORT_HEADER = 'The Row of a port function is the whole record of the entity, with its derived fields. Whatever the Row carries is not missing.';

/** Names a port function answers to when the note marks it UNAVAILABLE: `Port.name`, `name` and what the def says is missing. */
export function unavailableNames(ports: readonly PortFunction[]): string[] {
  const names = new Set<string>();
  for (const port of ports) {
    const at = port.description.indexOf('UNAVAILABLE');
    if (at < 0) continue;
    names.add(port.name);
    names.add(`${port.port}.${port.name}`);
    const missing = /\(missing: ([^)]*)\)/u.exec(port.description.slice(at));
    for (const item of (missing?.[1] ?? '').split(',')) if (item.trim()) names.add(item.trim());
  }
  return [...names];
}

/**
 * A leaf the need asks for that a gap of the route also names is held by the gap: the L4 has no such field (convention 37).
 * It does not go to the decision, to a use case or to a call; step 4 leaves it without an origin and the route stays partial.
 */
export function isHeldLeaf(leaf: string, gaps: ReadonlyArray<{ basedOn: readonly string[] }>, computed: readonly string[] = []): boolean {
  const flat = leaf.replaceAll('[]', '');
  // A calculated value (d1_476 s7) is held only by a gap that names exactly it: a gap whose name merely ends like it (another leaf of the same route) does not hold it.
  const worked = computed.some(item => item.replaceAll('[]', '') === flat);
  return gaps.some(gap => gap.basedOn.some(name => {
    const bare = name.replaceAll('[]', '');
    return flat === bare || (!worked && (flat.endsWith(`.${bare}`) || bare.endsWith(`.${flat}`)));
  }));
}

/**
 * What the gaps of a route hold back from its use cases: the names the gaps cite that the need does not ask for and that are not an input.
 * The need never asks for a held leaf (step 1 refuses it), so `isHeldLeaf` over the wants finds none: this is what the use case could invent.
 * A name a want covers (`rows` when the need wants `rows.id`) is given by the L4 and is not held.
 */
export function heldNames(wants: readonly string[], gaps: ReadonlyArray<{ basedOn: readonly string[] }>): string[] {
  const flatWants = wants.map(want => want.replaceAll('[]', ''));
  const names = new Set<string>();
  for (const gap of gaps) {
    for (const name of gap.basedOn) {
      const bare = name.replaceAll('[]', '');
      if (!bare || bare.startsWith('input.')) continue;
      if (flatWants.some(want => want === bare || want.startsWith(`${bare}.`))) continue;
      names.add(name);
    }
  }
  return [...names];
}

export const WRITE_NEEDS = 'writeNeeds';

export const WRITE_NEEDS_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['needs', 'gaps'],
  properties: {
    needs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['needId', 'purpose', 'params', 'wants', 'writes', 'rules', 'computed', 'interpretations', 'paging'],
        properties: {
          needId: { type: 'string' },
          purpose: { type: 'string' },
          params: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'type', 'from'],
              properties: {
                name: { type: 'string' },
                type: { type: 'string' },
                from: { type: 'string' },
              },
            },
          },
          wants: { type: 'array', items: { type: 'string' } },
          writes: { type: 'boolean' },
          rules: { type: 'array', items: { type: 'string' } },
          computed: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['leaf', 'rules', 'from', 'how'],
              properties: {
                leaf: { type: 'string' },
                rules: { type: 'array', items: { type: 'string' } },
                from: { type: 'array', items: { type: 'string' } },
                how: { type: 'string' },
              },
            },
          },
          paging: {
            anyOf: [
              { type: 'null' },
              {
                type: 'object',
                additionalProperties: false,
                required: ['page', 'pageSize', 'leaves'],
                properties: {
                  page: { type: 'string' },
                  pageSize: { type: 'string' },
                  leaves: { type: 'array', items: { type: 'string' } },
                },
              },
            ],
          },
          interpretations: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['reading', 'basedOn'],
              properties: {
                reading: { type: 'string' },
                basedOn: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
      },
    },
    gaps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['what', 'basedOn'],
        properties: {
          what: { type: 'string' },
          basedOn: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
} as const;

export interface PortFunction {
  port: string;
  name: string;
  input: string;
  output: string;
  description: string;
}

export interface NeedsFacts {
  inputLeaves: string[];
  outputLeaves: string[];
  derived: string[];
  known: string[];
  /** The rule ids of the L4 (the entity rules and the module rules): what `computed.rules` may cite, and what `computed.from` may never name. */
  rules: string[];
  /** Port functions the package marks UNAVAILABLE (`unavailableNames`). A gap may cite them. */
  unavailable: string[];
  /** Port functions of the package. A `computed` `from` may name `<port>.<function>.<leaf>` when the leaf is in that function's return. */
  ports?: readonly PortFunction[];
}

/** The model writes `what` and `basedOn`. The code stamps `cause`: the `l4Gap.` family the Improve report already uses, named by the first thing the model could not place. */
export function stampGapCause(gap: { what: string; basedOn: string[] }, outputLeaves: readonly string[] = []): L1Gap {
  const basis = gap.basedOn.filter(item => item.length > 0);
  // A gap that cites only names of the contract (the paging envelope and the root of the output) is a difference between the contract and the module:
  // it goes to the L2 (`l2Contract.`). A field the contract asks for and the L4 lacks is a gap of the L4, even when only the leaf is cited (d1_475 s6b).
  const family = isContractGap(basis, outputLeaves) ? 'l2Contract' : 'l4Gap';
  return {
    what: gap.what,
    basedOn: basis,
    cause: basis.length ? `${family}.${basis[0]}` : 'l4Gap.unplaced',
  };
}

/** The model writes `reading` and `basedOn`. The code stamps `cause` in the `ambiguity.` family (`interpretationCause`). */
export function stampInterpretationCause(row: { reading: string; basedOn: string[] }): L1Interpretation {
  const basis = row.basedOn.filter(item => item.length > 0);
  return {
    reading: row.reading,
    basedOn: basis,
    cause: basis.length ? interpretationCause(undefined, [basis[0]?.replace(/^ambiguity\./u, '') ?? '', ...basis.slice(1)]) : 'ambiguity.unplaced',
  };
}

export function routeReuseKey(contractText: string, l4Text: string): string {
  return `${packageHash(contractText)}:${packageHash(l4Text)}`;
}

/** Fixed note on a field an `l1Derived` def explains as `computed`. A `gap` stays a gap. */
export const DERIVED_NOT_A_READING = 'computed by its derived def: not a reading of this route';

/** Fixed note on a field an `l1Derived` def explains as `platform`. */
export const PLATFORM_NOT_A_READING = 'brought with the record by the platform: not a reading of this route';

/** One `l1Derived` file of the module, as text. `name` is the file name the stop quotes when the text cannot be read. */
export interface DerivedDefText {
  name: string;
  text: string;
}

/**
 * Fields an `l1Derived` def explains, by entity. An unreadable file stops with its name.
 * The text is the def the agent wrote (`export const definition = {…}`). The materializer's parser is not used.
 */
export function explainedDerived(defs: readonly DerivedDefText[]): Map<string, Map<string, 'computed' | 'platform' | 'gap'>> {
  const byEntity = new Map<string, Map<string, 'computed' | 'platform' | 'gap'>>();
  for (const def of defs) {
    const stop = `${def.name}: the derived def cannot be read`;
    let parsed: unknown;
    try {
      const start = def.text.indexOf('{');
      const end = def.text.lastIndexOf('}');
      if (start < 0 || end <= start) throw new Error(stop);
      parsed = JSON.parse(def.text.slice(start, end + 1));
    } catch (error) {
      if (error instanceof Error && error.message === stop) throw error;
      throw new Error(stop);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(stop);
    const row = parsed as Record<string, unknown>;
    if (row.artifactType !== 'l1Derived' || typeof row.entityId !== 'string' || !row.entityId || !Array.isArray(row.fields)) throw new Error(stop);
    const fields = new Map<string, 'computed' | 'platform' | 'gap'>();
    for (const item of row.fields) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(stop);
      const field = item as Record<string, unknown>;
      if (typeof field.field !== 'string' || !field.field || (field.answer !== 'computed' && field.answer !== 'platform' && field.answer !== 'gap')) throw new Error(stop);
      fields.set(field.field, field.answer);
    }
    byEntity.set(row.entityId, fields);
  }
  return byEntity;
}

/** The L4 inventory with one note per derived answer: `computed` and `platform` each get their own fixed phrase. A `gap` stays a gap. No defs leaves the text as it is. */
export function markDerivedNotRouteReading(l4Text: string, defs: readonly DerivedDefText[]): string {
  if (defs.length === 0) return l4Text;
  const byEntity = explainedDerived(defs);
  let entity = '';
  return l4Text.split('\n').map(line => {
    if (line.startsWith('## ')) {
      entity = line.slice(3).trim();
      return line;
    }
    const answers = byEntity.get(entity);
    const match = answers ? /^- ([^:]+):/u.exec(line) : null;
    const answer = match ? answers?.get(match[1] ?? '') : undefined;
    const note = answer === 'computed' ? DERIVED_NOT_A_READING : answer === 'platform' ? PLATFORM_NOT_A_READING : '';
    if (!note || !line.includes('derived') || line.includes(note)) return line;
    return `${line} — ${note}`;
  }).join('\n');
}

/** Package of one route with an empty catalog, plus the whole L4, the port functions and the hexagonal text (`hexagonal.md`). */
export function renderNeedsPackage(
  inventory: ModuleInventory,
  routeId: string,
  l4Text: string,
  ports: readonly PortFunction[],
  hexagonal: string,
  derivedDefs: readonly DerivedDefText[] = [],
): string {
  const pack = buildRoutePackage(inventory, routeId, []);
  const lines = [renderRoutePackage(pack)];
  const catalogAt = lines[0].indexOf('# Available use cases');
  const withoutCatalog = catalogAt >= 0 ? lines[0].slice(0, catalogAt).trimEnd() : lines[0];
  return [
    withoutCatalog,
    '# L4 of the module',
    markDerivedNotRouteReading(l4Text.trim(), derivedDefs),
    '# Port functions',
    PORT_HEADER,
    ports.length ? ports.map(port => `${port.port}.${port.name} (${port.input}) -> ${port.output}: ${port.description}`).join('\n') : '(none)',
    '# Session paths',
    SESSION_PATHS.join('\n'),
    '# Hexagonal',
    hexagonal.trim(),
  ].join('\n');
}

/** Entity ids named by a route `writes` (`Bin.update`, `Bin.update, Tag.create`). */
function writtenEntityIds(writes: string | undefined): Set<string> {
  const ids = new Set<string>();
  for (const part of (writes ?? '').split(',')) {
    const name = part.trim().split('.')[0] ?? '';
    if (name) ids.add(name);
  }
  return ids;
}

/** `id` and `version` are identity and concurrency. The record already carries them (`derivedOfEntity`); they are not data a write must not receive. */
function isIdentityDerived(path: string): boolean {
  return path === 'id' || path === 'version';
}

export function needsFacts(inventory: ModuleInventory, route: InventoryRoute, ports: readonly PortFunction[]): NeedsFacts {
  const known = new Set<string>();
  const derived: string[] = [];
  const written = writtenEntityIds(route.route.writes);
  for (const entity of inventory.entities) {
    known.add(entity.entityId);
    if (entityRole(entity)) known.add(entityRole(entity));
    for (const field of entity.fields) {
      // A write parameter is checked only against derived data of the entity the route writes, not every entity of the module.
      if (field.derived && !isIdentityDerived(field.path) && written.has(entity.entityId)) derived.push(field.path);
      // d1_477 s1d: a derived field the derived def declared a gap for is not a name a route may use: the route that asks for it declares the lack.
      if (inventory.derivedGaps?.some(gap => gap.entityId === entity.entityId && gap.field === field.path)) continue;
      known.add(field.path);
      known.add(field.path.split('.').pop() ?? field.path);
    }
    for (const ruleId of entity.ruleIds) known.add(ruleId);
  }
  for (const rule of inventory.rules) known.add(rule.ruleId);
  for (const port of ports) known.add(port.name);
  const ruleIds = new Set<string>(inventory.rules.map(rule => rule.ruleId));
  for (const entity of inventory.entities) for (const ruleId of entity.ruleIds) ruleIds.add(ruleId);
  return {
    inputLeaves: flattenLeaves(route.route.input, route.projections),
    outputLeaves: flattenLeaves(route.route.output, route.projections),
    derived,
    known: [...known],
    rules: [...ruleIds],
    unavailable: unavailableNames(ports),
    ports: [...ports],
  };
}

function entityRole(entity: InventoryEntity & { roleTag?: string }): string {
  return typeof entity.roleTag === 'string' ? entity.roleTag : '';
}

/**
 * The conference of step 1. `gaps` are the model's own declarations (convention 37): a name or a leaf the L4 does not have passes only when a gap names it.
 * A parameter name is free: what is checked is its `from`. A want is the exact path of an output leaf, with `[]` after a list (`rows[].id`).
 * The leaves of a paging envelope (`paging.leaves`) are the use case's, not the L4's.
 */
export function checkNeeds(facts: NeedsFacts, needs: readonly L1Need[], gaps: ReadonlyArray<{ basedOn: readonly string[] }> = []): string[] {
  const errors: string[] = [];
  const known = new Set(facts.known);
  // A gap cites something that is missing: a name the L4 has no field for, or a port function the package marks UNAVAILABLE.
  // A reading the L4 leaves open goes in `interpretations`, and what a port already returns is not a gap.
  const unavailable = new Set(facts.unavailable ?? []);
  const lacking = (name: string): boolean => {
    if (unavailable.has(name)) return true;
    const parts = name.replaceAll('[]', '').split('.');
    return !parts.some((_, index) => known.has(parts.slice(index).join('.')));
  };
  gaps.forEach((gap, index) => {
    if (!gap.basedOn.some(lacking)) errors.push(`gap ${index + 1} cites nothing that is missing (${gap.basedOn.join(', ') || 'basedOn is empty'}): a reading the L4 leaves open goes in interpretations; what a port already returns, or an L4 field, is not a gap`);
  });
  for (const gap of gaps) for (const name of gap.basedOn) known.add(name);
  // The L4 names a field without the list marks: `rows[].details.plate` is checked as `rows.details.plate`, then by every dotted suffix.
  const declared = (name: string): boolean => {
    const parts = name.replaceAll('[]', '').split('.');
    return parts.some((_, index) => known.has(parts.slice(index).join('.')));
  };
  // What a calculation uses is judged against the L4 and the ports alone: a gap that names a datum does not make it available.
  const l4Known = new Set(facts.known);
  const inL4 = (name: string): boolean => {
    const bare = name.replaceAll('[]', '');
    const parts = bare.split('.');
    if (parts.some((_, index) => l4Known.has(parts.slice(index).join('.')))) return true;
    return portReturnLeaf(bare, facts.ports ?? []);
  };
  const ids = new Set(needs.map(item => item.needId));
  const froms = needs.flatMap(item => item.params.map(param => param.from));
  const outputSet = new Set(facts.outputLeaves);
  const pagingLeaves = new Set(needs.flatMap(item => item.paging?.leaves ?? []));
  const inputOk = (from: string): boolean => {
    const path = from.slice('input.'.length);
    return facts.inputLeaves.some(leaf => leaf === path || leaf.startsWith(`${path}.`));
  };
  // Only scalar leaves of the input need a destination; a `from` that names a whole object above a leaf covers it.
  for (const leaf of facts.inputLeaves) {
    if (!froms.some(from => from === `input.${leaf}` || (from.startsWith('input.') && leaf.startsWith(`${from.slice('input.'.length)}.`)))) errors.push(`input ${leaf} has no params destination`);
  }
  const wants = new Set(needs.flatMap(item => item.wants));
  for (const leaf of facts.outputLeaves) {
    if (wants.has(leaf) || pagingLeaves.has(leaf)) continue;
    // A leaf the L4 has no field for passes when a gap names it (convention 37).
    if (gaps.some(gap => gap.basedOn.some(name => leaf === name || leaf.endsWith(`.${name}`)))) continue;
    errors.push(`output ${leaf} is not in wants`);
  }
  for (const need of needs) {
    for (const param of need.params) {
      if (param.from.startsWith('input.') && !inputOk(param.from)) errors.push(`from ${param.from} is not an input of the route`);
      if (need.writes && !isIdentityDerived(param.name) && facts.derived.some(path => path === param.name || path.endsWith(`.${param.name}`))) {
        errors.push(`derived ${param.name} is a write parameter`);
      }
      if (param.from.startsWith('session.') && !SESSION_PATHS.includes(param.from as typeof SESSION_PATHS[number])) {
        errors.push(`from ${param.from} is not a session path; allowed: ${SESSION_PATHS.join(', ')}`);
      }
      const needFrom = /^([A-Za-z_][\w]*)\.([A-Za-z_][\w.]*)$/u.exec(param.from);
      if (needFrom && !param.from.startsWith('input.') && !param.from.startsWith('session.')) {
        if (!ids.has(needFrom[1] ?? '')) errors.push(`from ${param.from} points at a need that does not exist`);
      }
    }
    if (need.paging) {
      for (const from of [need.paging.page, need.paging.pageSize]) {
        if (!from.startsWith('input.') || !inputOk(from)) errors.push(`paging ${from} is not an input of the route`);
      }
      for (const leaf of need.paging.leaves) {
        if (!outputSet.has(leaf)) errors.push(`paging leaf ${leaf} is not a leaf of the route output`);
      }
    }
    for (const want of need.wants) {
      if (!outputSet.has(want)) {
        errors.push(`want ${want} is not the exact path of a leaf of the route output; write a list item as rows[].id`);
        continue;
      }
      if (pagingLeaves.has(want)) continue;
      if (!declared(want) && !(need.computed ?? []).some(item => sameName(item.leaf, want))) {
        errors.push(`name ${want} is not in the L4 or a port; if it is worked out from data of the L4, explain it in computed; if the L4 lacks the data, declare it in gaps`);
      }
    }
    errors.push(...checkComputed(need, inL4, new Set(facts.rules)));
    for (const ruleId of need.rules) {
      if (!declared(ruleId)) errors.push(`name ${ruleId} is not in the L4 or a port`);
    }
  }
  return errors;
}

/** The same name with or without the list marks, or one the tail of the other (`rows[].total` and `total`). */
export function sameName(left: string, right: string): boolean {
  const a = left.replaceAll('[]', '');
  const b = right.replaceAll('[]', '');
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

/**
 * d1_476 s7: a value of the output the L4 has no field for is accepted when the need says where it comes from. The model writes the calculation (`how`);
 * the code only confirms that it is there and that what it cites exists: it never reads the words, picks a rule or completes a formula.
 */
/** Property names of a port `returns` text (`{ items: Row[]; nextCursor?: string }` → `items`, `nextCursor`). */
function returnKeys(output: string): string[] {
  const keys: string[] = [];
  const marks = /([A-Za-z_][\w]*)\s*\??\s*:/gu;
  for (let found = marks.exec(output); found; found = marks.exec(output)) {
    if (found[1]) keys.push(found[1]);
  }
  return keys;
}

/** `<port>.<function>.<leaf>` when that function is in the package and the leaf is a property of its return. */
function portReturnLeaf(name: string, ports: readonly PortFunction[]): boolean {
  const match = /^([A-Za-z_][\w]*)\.([A-Za-z_][\w]*)\.(.+)$/u.exec(name);
  if (!match) return false;
  const port = ports.find(item => item.port === match[1] && item.name === match[2]);
  if (!port) return false;
  const leaf = match[3] ?? '';
  return returnKeys(port.output).some(key => key === leaf || leaf.endsWith(`.${key}`) || key.endsWith(`.${leaf}`));
}

function checkComputed(need: L1Need, inL4: (name: string) => boolean, ruleIds: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  for (const row of need.computed ?? []) {
    const at = `computed ${row.leaf || '(no leaf)'}`;
    if (!need.wants.some(want => want === row.leaf)) errors.push(`${at} is not in wants of the need: the leaf is asked in wants and explained in computed`);
    if (!row.how.trim()) errors.push(`${at} has no how: write the calculation in words`);
    if (!row.from.length) errors.push(`${at} has no from: name every datum the calculation uses`);
    for (const name of row.from) {
      if (sameName(name, row.leaf)) errors.push(`${at}: from ${name} is the value itself, not a datum it is worked out from`);
      // A rule says how; it is not what the calculation uses. Naming only the rule leaves the datum unsaid, and the datum is what may be missing.
      else if (ruleIds.has(name)) errors.push(`${at}: ${name} is a rule, not a datum: name the data the rule uses`);
      else if (!inL4(name)) errors.push(`${at}: ${name} is not in the L4: the value cannot be computed, declare the gap`);
    }
    for (const ruleId of row.rules) {
      if (!inL4(ruleId)) errors.push(`name ${ruleId} is not in the L4 or a port`);
      else if (!ruleIds.has(ruleId)) errors.push(`${at}: ${ruleId} is not a rule of the L4: cite a rule in rules and name the data in from`);
    }
    if (!row.rules.length && !need.interpretations.some(reading => reading.basedOn.some(name => sameName(name, row.leaf)))) {
      errors.push(`${at} cites no rule and no reading names it: cite a rule of the L4 or add an interpretation that names the leaf`);
    }
  }
  return errors;
}

export function endpointFile(page: string, contract: string, routes: L1EndpointFile['routes']): L1EndpointFile {
  const file: L1EndpointFile = {
    artifactType: 'l1Endpoint',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    page,
    contract,
    routes,
  };
  const errors = validateL1Endpoint(file);
  if (errors.length) throw new Error(`l1Endpoint is not valid: ${errors.join('; ')}`);
  return file;
}

export function renderEndpoint(file: L1EndpointFile): string {
  return `export const definition = ${JSON.stringify(file, null, 2)} as const;\n`;
}

export function parseWriteNeeds(payload: unknown): { needs: L1Need[]; gaps: Array<{ what: string; basedOn: string[] }> } {
  // The real host puts the tool call in `interaction.payload[0]`.
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (root.type === 'flexible' && flexible?.toolName !== WRITE_NEEDS) throw new Error(`expected tool ${WRITE_NEEDS}`);
  if (!Array.isArray(row.needs) || !Array.isArray(row.gaps)) throw new Error('writeNeeds requires needs and gaps');
  const needs = row.needs.map((item, index) => readNeed(item, index));
  const gaps = row.gaps.map((item, index) => readGap(item, index));
  return { needs, gaps };
}

function readPaging(value: unknown, index: number): L1Need['paging'] {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`needs ${index} paging must be null or an object`);
  const row = value as Record<string, unknown>;
  return {
    page: String(row.page ?? ''),
    pageSize: String(row.pageSize ?? ''),
    leaves: Array.isArray(row.leaves) ? row.leaves.filter((item): item is string => typeof item === 'string') : [],
  };
}

function readNeed(value: unknown, index: number): L1Need {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`needs ${index} must be an object`);
  const row = value as Record<string, unknown>;
  if (!Array.isArray(row.params)) throw new Error(`needs ${index} params must be an array`);
  return {
    needId: String(row.needId ?? ''),
    purpose: String(row.purpose ?? ''),
    params: row.params.map(param => {
      const item = param && typeof param === 'object' ? param as Record<string, unknown> : {};
      return { name: String(item.name ?? ''), type: String(item.type ?? ''), from: String(item.from ?? '') };
    }),
    wants: Array.isArray(row.wants) ? row.wants.filter((item): item is string => typeof item === 'string') : [],
    writes: row.writes === true,
    rules: Array.isArray(row.rules) ? row.rules.filter((item): item is string => typeof item === 'string') : [],
    ...readComputed(row.computed, index),
    interpretations: readInterpretations(row.interpretations, index),
    paging: readPaging(row.paging, index),
  };
}

/** `computed` is optional in the def: absent or empty is read as empty and is not written. The text of `how` is the model's: kept as it came. */
function readComputed(value: unknown, index: number): { computed?: L1NeedComputed[] } {
  if (value === undefined || value === null) return {};
  if (!Array.isArray(value)) throw new Error(`needs ${index} computed must be an array`);
  const rows = value.map((item, itemIndex) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`needs ${index} computed ${itemIndex} must be an object`);
    const row = item as Record<string, unknown>;
    const names = (list: unknown): string[] => (Array.isArray(list) ? list.filter((name): name is string => typeof name === 'string') : []);
    return { leaf: String(row.leaf ?? ''), rules: names(row.rules), from: names(row.from), how: String(row.how ?? '') };
  });
  return rows.length ? { computed: rows } : {};
}

function readInterpretations(value: unknown, index: number): L1Interpretation[] {
  if (!Array.isArray(value)) throw new Error(`needs ${index} interpretations must be an array`);
  return value.map((item, itemIndex) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`needs ${index} interpretations ${itemIndex} must be an object`);
    const row = item as Record<string, unknown>;
    return stampInterpretationCause({
      reading: String(row.reading ?? ''),
      basedOn: Array.isArray(row.basedOn) ? row.basedOn.filter((name): name is string => typeof name === 'string') : [],
    });
  });
}

function readGap(value: unknown, index: number): { what: string; basedOn: string[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`gaps ${index} must be an object`);
  const row = value as Record<string, unknown>;
  return {
    what: String(row.what ?? ''),
    basedOn: Array.isArray(row.basedOn) ? row.basedOn.filter((item): item is string => typeof item === 'string') : [],
  };
}

/**
 * The scalar leaves of an output type as dotted paths: `{ item: Item }` with `Item` a contract interface becomes
 * `item.details.code`, … . A named interface and an inline object are followed; a name that is not an interface is a leaf.
 */
export function flattenLeaves(text: string, projections: ReadonlyArray<{ name: string; body: string }>): string[] {
  const byName = new Map(projections.map(item => [item.name, item.body]));
  const out: string[] = [];
  walkObject(text, '', byName, new Set<string>(), out);
  return out;
}

function walkObject(text: string, prefix: string, byName: ReadonlyMap<string, string>, visiting: ReadonlySet<string>, out: string[]): void {
  // Comments are not members; `readonly` and `?` are not part of the name.
  const clean = text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/\/\/[^\n]*/gu, '');
  const body = unwrapBraces(clean.trim());
  for (const member of splitMembers(body)) {
    const colon = member.indexOf(':');
    if (colon < 0) continue;
    const name = member.slice(0, colon).replace(/\?$/u, '').replace(/^\s*(readonly|public|private)\s+/u, '').trim();
    if (!/^[A-Za-z_][\w]*$/u.test(name)) continue;
    const stripped = member.slice(colon + 1).trim().replace(/(\s*\|\s*(null|undefined))+$/u, '').trim();
    const list = /(\[\])+$/u.test(stripped);
    const type = stripped.replace(/(\[\])+$/u, '').trim();
    // A list is written `rows[]`: the leaves of its item hang below `rows[]`, a list of scalars is the leaf `rows[]`.
    const path = `${prefix ? `${prefix}.` : ''}${name}${list ? '[]' : ''}`;
    if (type.startsWith('{')) walkObject(type, path, byName, visiting, out);
    else if (byName.has(type) && !visiting.has(type)) walkObject(byName.get(type) ?? '', path, byName, new Set([...visiting, type]), out);
    else out.push(path);
  }
}

function unwrapBraces(text: string): string {
  return text.startsWith('{') && text.endsWith('}') ? text.slice(1, -1) : text;
}

/** Members of an object type body at depth 0, split on `;`, `,` and line breaks. */
function splitMembers(body: string): string[] {
  const members: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of body) {
    if (char === '{' || char === '[' || char === '(' || char === '<') depth += 1;
    if (char === '}' || char === ']' || char === ')' || char === '>') depth -= 1;
    if (depth === 0 && (char === ';' || char === ',' || char === '\n')) {
      if (current.trim()) members.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) members.push(current);
  return members;
}

export function packageShowsNoCatalog(text: string): boolean {
  return !text.includes('# Available use cases') && !text.includes('# Catalog');
}

export type { RoutePackage };
