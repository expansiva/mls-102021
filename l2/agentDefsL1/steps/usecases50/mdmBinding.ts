/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.ts" enhancement="_blank"/>

import mdm from '/_102034_/l4/ontology/mdm.defs.js';
import type { D1FileInfo } from '/_102021_/l2/agentDefsL1/helpers/d1Core.js';
import { readText } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { isL1Operation } from '/_102021_/l2/helpers/l1Defs/operations.js';
import {
  D1_MDM_CALLS,
  type D1MdmArgument,
  type D1MdmCall,
  type D1MdmClause,
  type D1MdmGap,
  type D1MdmOrigin,
  type D1MdmPlannedCall,
  type D1UsecaseMdm,
} from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';

/** Classification file the agent reads with `readText`. No disk path. Never imported. */
const PLATFORM_KEYS_FILE: D1FileInfo = {
  project: 102034,
  level: 1,
  folder: 'mdm/defs',
  shortName: 'platformDetailKeys',
  extension: '.ts',
};

const PLATFORM_KEYS_FILE_NAME = `${PLATFORM_KEYS_FILE.shortName}${PLATFORM_KEYS_FILE.extension}`;
const NOT_LOADED = 'platform keys not loaded';

const ENGINE_KEYS = new Set<string>([
  'mdmId', 'subtype', 'status', 'moduleTypes', 'tags', 'relationshipRefs',
  'mergedInto', 'createdAt', 'updatedAt', 'namespaces',
]);

/**
 * Every `details` branch `platformPatchKey` accepts: `identification` and `base` (every record
 * has them), plus one `<subtype>` branch per entry in the ontology's `subtypes` (`mdm.defs.ts`),
 * keyed by the subtype name with its first letter lowercased ("Person" -> "person", "Product" ->
 * "product"...), matching how the engine names the branch on the stored document (mdm.defs.ts
 * "record" comment). No subtype name is hardcoded here: a subtype added to the ontology is a
 * platform branch automatically.
 */
const PLATFORM_BRANCHES = new Set<string>([
  'identification',
  'base',
  ...Object.keys(mdm.subtypes).map(name => name.charAt(0).toLowerCase() + name.slice(1)),
]);

const UNRECOGNIZED_PLATFORM_SET = `MDM_PLATFORM_DETAIL_KEYS set was not recognized in ${PLATFORM_KEYS_FILE_NAME}.`;
const UNRECOGNIZED_CONTACT_TYPES = 'ContactChannel.contactType values were not read from the platform ontology.';

type ReadFacadeText = (file: D1FileInfo) => Promise<string | null>;

let platformKeys: ReadonlySet<string> | null = null;

function loadedPlatformKeys(): ReadonlySet<string> {
  if (!platformKeys) throw new Error(NOT_LOADED);
  return platformKeys;
}

/** Enum values of `ContactChannel.contactType` on the ontology this file already imports. */
function contactChannelTypes(): readonly string[] {
  const field = mdm.subtypes.ContactChannel?.fields?.contactType;
  const values = field && 'values' in field ? field.values : null;
  if (!Array.isArray(values) || values.some(item => typeof item !== 'string')) {
    throw new Error(UNRECOGNIZED_CONTACT_TYPES);
  }
  return values;
}

/** `contact:<tipo>` token matched to one enum value, ignoring case. Unknown stays null. */
function platformContactType(token: string): string | null {
  const folded = token.toLowerCase();
  return contactChannelTypes().find(value => value.toLowerCase() === folded) ?? null;
}

/** Literals and `...Name` spreads. Anything else is an unrecognized form. */
function setElements(body: string): { literals: string[]; spreads: string[] } | null {
  const literals: string[] = [];
  const spreads: string[] = [];
  const token = /'([^'\\]*)'|"([^"\\]*)"|\.\.\.\s*([A-Za-z_][A-Za-z0-9_]*)|([,\s]+)/g;
  let end = 0;
  for (const match of body.matchAll(token)) {
    if (match.index !== end) return null;
    end = match.index + match[0].length;
    if (match[3]) spreads.push(match[3]);
    else if (match[1] != null || match[2] != null) literals.push((match[1] ?? match[2]) as string);
  }
  if (end !== body.length) return null;
  if (literals.length === 0 && spreads.length === 0) return null;
  return { literals, spreads };
}

/** `export const Name = [ '…', … ] as const` in the same classification file. */
function exportedConstArray(text: string, name: string): string[] | null {
  const block = new RegExp(
    `export\\s+const\\s+${name}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as\\s+const\\b`,
  ).exec(text);
  if (!block) return null;
  const elements = setElements(block[1]);
  if (!elements || elements.spreads.length > 0) return null;
  return elements.literals;
}

/**
 * Keys `entity.update` accepts as a caller patch: `MDM_PLATFORM_DETAIL_KEYS`
 * read from the classification file, minus `ENGINE_KEYS`.
 * The set may list string literals and spreads of `export const` arrays in the
 * same text. A missing export, an unrecognized form, or an empty read throws
 * with the file name. A spread whose name is not in the file throws with that name.
 * An empty set is never returned in place of a failed read.
 */
export function platformKeysFromFacadeText(text: string): ReadonlySet<string> {
  const block = /(?:export\s+)?const\s+MDM_PLATFORM_DETAIL_KEYS\b[\s\S]*?new\s+Set(?:<[^>]*>)?\s*\(\s*\[([\s\S]*?)\]\s*\)/.exec(text);
  if (!block) throw new Error(UNRECOGNIZED_PLATFORM_SET);
  const elements = setElements(block[1]);
  if (!elements) throw new Error(UNRECOGNIZED_PLATFORM_SET);
  const quoted: string[] = [...elements.literals];
  for (const name of elements.spreads) {
    const resolved = exportedConstArray(text, name);
    if (!resolved) throw new Error(`${name} is not an exported const array in ${PLATFORM_KEYS_FILE_NAME}.`);
    quoted.push(...resolved);
  }
  if (quoted.length === 0) throw new Error(UNRECOGNIZED_PLATFORM_SET);
  const keys = new Set<string>();
  for (const key of quoted) {
    if (!ENGINE_KEYS.has(key)) keys.add(key);
  }
  return keys;
}

/**
 * Reads `MDM_PLATFORM_DETAIL_KEYS` through the agent file API and caches the
 * platform patch keys. A missing file or an unrecognized set throws with the
 * file name. A loaded cache is returned as-is.
 */
export async function loadFacadePlatformKeys(read: ReadFacadeText = readText): Promise<ReadonlySet<string>> {
  if (platformKeys) return platformKeys;
  const text = await read(PLATFORM_KEYS_FILE);
  if (text == null) throw new Error(`MDM platform keys file was not read: ${PLATFORM_KEYS_FILE_NAME}`);
  const keys = platformKeysFromFacadeText(text);
  platformKeys = keys;
  return keys;
}

/** Test seam. `null` clears the cache so the binding fails closed. */
export function setFacadePlatformKeysForTest(text: string | null): void {
  platformKeys = text == null ? null : platformKeysFromFacadeText(text);
}

/** Platform patch keys currently accepted by the facade source. */
export function facadePlatformKeys(): ReadonlySet<string> {
  return loadedPlatformKeys();
}

const READ_CAPABILITIES = [
  'read.byId',
  'locate.byDocument',
  'locate.byName',
  'locate.users',
  'locate.byTag',
  'locate.byContact',
  'listLinks',
] as const;

/** Same filter the worker catalog and the gate use before bindMdm. */
export function capabilityApplies(name: string, operation: string): boolean {
  if (!isL1Operation(operation)) return false;
  switch (operation) {
    case 'update': return name === 'edit.platformFields' || name.startsWith('edit.') || name === 'link.contact';
    case 'create': return name.startsWith('register.') || name === 'create' || name === 'link.contact';
    // Candidates are the read table below, not a `list` / `read.` / `locate.` prefix.
    case 'list':
    case 'get': return (READ_CAPABILITIES as readonly string[]).includes(name);
    case 'transition':
    case 'delete':
    case 'custom': return false;
    default: {
      const never: never = operation;
      return never;
    }
  }
}

/**
 * Capabilities this operation may name, then the calls bindMdm actually emits.
 * Context, worker schema and the gate all take this result. A locate the input
 * cannot feed is not offered.
 */
export function mdmForOperation(input: MdmBindInput & { operation: string }): MdmBindResult {
  loadedPlatformKeys();
  return bindMdm({
    ...input,
    selected: input.capabilities.filter(name => capabilityApplies(name, input.operation)),
  });
}

/** One schema pair per bound call. Alternative writes stay in the catalog. */
export function mdmStepPairs(mdm: D1UsecaseMdm): Array<{ call: string; capability: string }> {
  const pairs: Array<{ call: string; capability: string }> = [];
  const seen = new Set<string>();
  for (const call of mdm.calls) {
    for (const capability of call.capabilities) {
      if (!call.method || !capability) continue;
      const key = `${call.method}\u0000${capability}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ call: call.method, capability });
    }
  }
  return pairs;
}

/**
 * Capabilities the ontology can name and the facade does not implement.
 * Inactivate and reactivate do not write status history. Audit is another module.
 */
export function mdmFacadeGaps(): D1MdmGap[] {
  return [
    {
      capability: 'statusHistory.read',
      code: 'MDM_UNBOUND',
      evidence: 'MdmFacade has no status-history read. findStatusHistoryByEntity is a separate usecase routed as mdm.statusHistory.findByEntity. entity.inactivate and entity.reactivate do not write that history.',
    },
    {
      capability: 'audit',
      code: 'MDM_UNBOUND',
      evidence: 'MdmFacade has no audit read. Audit is a separate module (audit.auditLog.load, audit.statusHistory.load), not an entity method.',
    },
  ];
}

export function isMdmFacadeCall(value: string): value is D1MdmCall {
  return (D1_MDM_CALLS as readonly string[]).includes(value);
}

/** A patch key the caller module may not write. Platform keys and the caller namespace are allowed. */
export function isForeignMdmPatchKey(namespace: string, key: string): boolean {
  if (loadedPlatformKeys().has(key)) return false;
  return key !== namespace;
}

/**
 * Facade methods named by capabilities alone.
 * Callers that only need the catalog use this. It does not read a contract
 * and it does not invent arguments.
 */
export function mdmCapabilityCalls(selected: readonly string[]): Array<{ method: string; capabilities: string[] }> {
  const chosen = new Set(selected);
  const calls: Array<{ method: string; capabilities: string[] }> = [];
  const update = ['edit.platformFields', 'edit.moduleNamespace'].filter(name => chosen.has(name));
  if (update.length) calls.push({ method: 'update', capabilities: update });
  if (chosen.has('register.createOrAttach')) {
    const capability = ['register.createOrAttach'];
    calls.push(
      { method: 'findByDocument', capabilities: capability },
      { method: 'create', capabilities: capability },
      { method: 'attachRole', capabilities: capability },
    );
  }
  const reads: Array<[string, string]> = [
    ['read.byId', 'get'],
    ['locate.byDocument', 'findByDocument'],
    ['locate.byContact', 'findByContact'],
    ['locate.byName', 'listByType'],
    ['locate.users', 'listUsers'],
    ['locate.byTag', 'listByType'],
    ['listLinks', 'relatedOfMany'],
  ];
  for (const [capability, method] of reads) {
    if (!chosen.has(capability)) continue;
    // d1_447: a tag is the list. Logins stay for choosing who enters, and they are the list only when the role has no tag.
    if (capability === 'locate.users' && chosen.has('locate.byTag')) continue;
    if (capability === 'locate.byName' && chosen.has('locate.users') && !chosen.has('locate.byTag')) continue;
    calls.push({ method, capabilities: [capability] });
  }
  if (chosen.has('inactivate')) {
    calls.push(
      { method: 'inactivate', capabilities: ['inactivate'] },
      { method: 'reactivate', capabilities: ['inactivate'] },
    );
  }
  if (chosen.has('invite.login')) calls.push({ method: 'invite', capabilities: ['invite.login'] });
  if (chosen.has('link.contact')) calls.push({ method: 'link', capabilities: ['link.contact'] });
  return calls;
}

/** One field of this operation's input, flattened. `writePrecondition` is the ontology mark, not the name. */
export interface MdmInputField {
  path: string;
  optional: boolean;
  writePrecondition: boolean;
}

export interface MdmBindInput {
  entityId: string;
  namespace: string;
  /** Every capability the role declares. A locate capability does not put its arguments on every input. */
  capabilities: readonly string[];
  /** Capabilities this operation actually uses. */
  selected: readonly string[];
  platformFields: readonly string[];
  /**
   * Fields shared by every resolved route input.
   * `null` means the route contract was not read. A call that needs a contract
   * argument is not emitted (`MDM_CONTRACT_UNREAD`).
   * An empty list means the contract was read and declares nothing.
   */
  inputFields?: readonly MdmInputField[] | null;
  /** Why the contract was not read, one reason per route. Ignored when fields were read. */
  contractUnread?: string;
  /**
   * Output fields of the usecase signature.
   * `null` or omitted: the signature was not read. Reads stay, and `skipped` records `OUTPUT_UNREAD`.
   * An empty list: the signature was read and names no field.
   */
  outputFields?: readonly MdmOutputField[] | null;
  /** Set by `mdmForOperation`. List places a packed read into `items`; other operations do not. */
  operation?: string;
  /**
   * d1_414 s2b. One closed answer per route field (a contact type, a doc type, `name` or `none`).
   * Absent or empty: the plan is the contract-shaped plan.
   */
  argumentChoices?: ReadonlyArray<{ path: string; choice: string }>;
  /**
   * d1_414 s2d. Subtype the role ontology declares (`Person`).
   * Absent: the person `create` does not send `subtype`.
   */
  roleSubtype?: string;
  /**
   * d1_446: the arrival found this role by the mapped person id (`roleKeyFrom`).
   * The plan is get by that path, then attachRole. The arrival does not create a person.
   */
  arrivalRoleKey?: string;
}

/** One field of the usecase signature output. */
export interface MdmOutputField {
  path: string;
}

/** A read that was not emitted. Not a refusal: the call is absent and the capability is not a gap. */
export interface MdmSkipped {
  capability: string;
  code: 'RESULT_UNUSED' | 'OUTPUT_UNREAD';
  evidence: string;
}

export interface MdmBindResult extends D1UsecaseMdm {
  skipped: MdmSkipped[];
}

export function bindMdm(input: MdmBindInput): MdmBindResult {
  loadedPlatformKeys();
  const role = input.namespace && input.entityId ? `${input.namespace}.${input.entityId}` : '';
  const gaps: D1MdmGap[] = [];
  const calls: D1MdmPlannedCall[] = [];
  const selected = new Set(input.selected);
  const skipped = new Set<string>();
  const fields = input.inputFields ?? null;
  const reason = fields ? '' : (input.contractUnread?.trim() || 'contract absent');
  const arrivalKey = input.arrivalRoleKey?.trim() ?? '';
  const platformCapability = input.selected.includes('edit.platformFields')
    ? 'edit.platformFields'
    : input.selected.includes('register.createOrAttach')
      ? 'register.createOrAttach'
      : '';
  const platform = fields && platformCapability
    ? platformPatches(input, platformCapability, gaps)
    : [];
  if (!arrivalKey && (selected.has('edit.platformFields') || selected.has('edit.moduleNamespace'))) {
    if (!fields) {
      if (selected.has('edit.platformFields')) refuseUnread(gaps, 'edit.platformFields', reason);
      if (selected.has('edit.moduleNamespace')) refuseUnread(gaps, 'edit.moduleNamespace', reason);
    } else {
      const update = updateCall(input, platform, gaps);
      if (update) calls.push(update);
    }
  }

  // d1_446: an arrival that already carries the person id marks the role. It does not register a person, even when the role has `register.createOrAttach`.
  if (arrivalKey) {
    calls.push(...attachArrivalRoleCalls(input, role, fields, reason, gaps, arrivalKey));
  } else if (selected.has('register.createOrAttach') || selected.has('create')) {
    if (selected.has('create') && !selected.has('register.createOrAttach')) {
      gaps.push(knownGap('create'));
    } else if (!fields) {
      refuseUnread(gaps, 'register.createOrAttach', reason);
    } else {
      calls.push(...createOrAttachCalls(input, role, platform, gaps));
    }
  }

  // d1_435: the `create` of a role of people who already exist as users of the organization (`locate.users`, and no `register.*`) gives the role to the person the route chose: read that person by the id of the
  // input, then `attachRole` citing what was read. It creates no person. A role with `register.*` keeps the plan above; a role with neither stays a gap. An arrival key does not use this trigger.
  if (!arrivalKey && attachesChosenUser(input, selected)) calls.push(...attachChosenUserCalls(input, role, fields, reason, gaps));

  const listsUsers = input.capabilities.includes('locate.users') || selected.has('locate.users');
  // d1_447: on list, `locate.byTag` is the only member source. `locate.users` does not join it.
  // `locate.byName` is the name filter of that list. It stays skipped only when the list is the logins.
  const listByTag = input.operation === 'list' && (selected.has('locate.byTag') || input.capabilities.includes('locate.byTag'));
  for (const name of READ_CAPABILITIES) {
    if (!selected.has(name)) continue;
    if (name === 'locate.users' && listByTag) {
      skipped.add(name);
      continue;
    }
    if (name === 'locate.byName' && listsUsers && !listByTag) {
      skipped.add(name);
      continue;
    }
    if (!fields && name !== 'locate.byTag') {
      refuseUnread(gaps, name, reason);
      continue;
    }
    if (fields && !readFeedable(name, fields)) {
      skipped.add(name);
      continue;
    }
    const call = readCall(name, role, fields);
    if (call) calls.push(call);
  }

  if (selected.has('inactivate')) {
    if (!fields) refuseUnread(gaps, 'inactivate', reason);
    else {
      calls.push(statusCall(input, 'inactivate'));
      calls.push(statusCall(input, 'reactivate'));
    }
  }
  if (selected.has('invite.login')) {
    if (!fields) refuseUnread(gaps, 'invite.login', reason);
    else calls.push(inviteCall());
  }
  if (selected.has('link.contact')) {
    if (!fields) refuseUnread(gaps, 'link.contact', reason);
    else if (!linkFeedable(fields)) skipped.add('link.contact');
    else calls.push(linkCall(fields));
  }

  const skippedReads: MdmSkipped[] = [];
  let planned = calls;
  if (input.outputFields == null) {
    skippedReads.push({
      capability: '',
      code: 'OUTPUT_UNREAD',
      evidence: 'Signature output was not read. Reads were not pruned.',
    });
  } else {
    const pruned = pruneUnusedReads(planned, input.outputFields, input.operation || '');
    planned = pruned.calls;
    skippedReads.push(...pruned.skipped);
    const still = new Set(planned.flatMap(call => call.capabilities));
    for (const entry of pruned.skipped) {
      if (entry.capability && !still.has(entry.capability)) skipped.add(entry.capability);
    }
  }

  for (const name of input.selected) {
    if (skipped.has(name)) continue;
    if (planned.some(call => call.capabilities.includes(name))) continue;
    if (gaps.some(gap => gap.capability === name)) continue;
    // The arrival marks a person it already names. Register and edit are not missing calls.
    if (arrivalKey && (name === 'create' || name.startsWith('register.') || name.startsWith('edit.'))) continue;
    gaps.push(knownGap(name));
  }

  gaps.push(...mdmFlowGaps(planned, input, gaps));
  const executable = planned.filter(call => !call.alternative);
  const refusals = planned.flatMap(call => call.refusals ?? []);
  return {
    namespace: input.namespace,
    role,
    atomic: executable.length === 1 && gaps.length === 0,
    calls: planned,
    ...(refusals.length ? { refusals } : {}),
    gaps,
    skipped: skippedReads,
  };
}

/**
 * `findByContact` returns the contact channel. `attachRole` must cite `owner`, the single person,
 * never the channel `mdmId`. `findByDocument` still returns the person, so its `mdmId` is allowed.
 */
export function mdmContactOwnerProblems(calls: readonly D1MdmPlannedCall[]): string[] {
  const byId = new Map(calls.map(call => [call.id, call]));
  const problems: string[] = [];
  for (const call of calls) {
    if (call.method !== 'attachRole') continue;
    const arg = call.arguments.find(item => item.name === 'mdmId');
    if (!arg || arg.origin.kind !== 'prior') continue;
    const cited = arg.origin.sources?.length
      ? arg.origin.sources
      : (arg.origin.calls || []).map(id => ({ call: id, path: arg.origin.path || '' }));
    for (const source of cited) {
      if (byId.get(source.call)?.method === 'findByContact' && source.path === 'mdmId') {
        problems.push(`attachRole reads ${source.call}.mdmId. findByContact returns the contact channel, not the person.`);
      }
    }
  }
  return problems;
}

/**
 * Where a read result lands in the function output (M1 `pack` / `chosen` / `listReturn`).
 * A point read is packed as `{ id ← mdmId, version, details }`. On list, that pack is an `items` element.
 * `listByType` returns those rows only on list. `relatedOfMany` is not packed (`void links`, empty list return):
 * only a result field name is a place. A later `prior` argument or `prior` clause is the other consumer.
 * Removing one read can drop the earlier read that existed only to feed it, so this runs until stable.
 */
function pruneUnusedReads(
  calls: readonly D1MdmPlannedCall[],
  outputFields: readonly MdmOutputField[],
  operation: string,
): { calls: D1MdmPlannedCall[]; skipped: MdmSkipped[] } {
  let current = [...calls];
  const skipped: MdmSkipped[] = [];
  for (;;) {
    const drop = current.filter(call => isUnusedRead(call, current, outputFields, operation));
    if (!drop.length) break;
    const dropIds = new Set(drop.map(call => call.id));
    for (const call of drop) {
      skipped.push({
        capability: call.capabilities[0] || call.method,
        code: 'RESULT_UNUSED',
        evidence: `${call.id} result (${call.result.join(', ') || '(none)'}) has no output field and no later prior.`,
      });
    }
    current = current.filter(call => !dropIds.has(call.id));
  }
  return { calls: current, skipped };
}

const PACKED_POINT_METHODS = new Set<string>(['get', 'findByDocument', 'findByContact']);

function isUnusedRead(
  call: D1MdmPlannedCall,
  calls: readonly D1MdmPlannedCall[],
  outputFields: readonly MdmOutputField[],
  operation: string,
): boolean {
  if (!isPrunableRead(call)) return false;
  if (citedByLater(call, calls)) return false;
  return !outputConsumes(call, outputFields, operation);
}

function isPrunableRead(call: D1MdmPlannedCall): boolean {
  // d1_435: attachRole writes; the locate.users capability it carries when it attaches a chosen user does not make it a read.
  if (call.method === 'attachRole') return false;
  if (PACKED_POINT_METHODS.has(call.method) || call.method === 'listByType' || call.method === 'listUsers' || call.method === 'relatedOfMany') return true;
  return call.capabilities.some(name =>
    name.startsWith('read.') || name.startsWith('locate.') || name === 'listLinks' || name === 'listByType');
}

function citedByLater(call: D1MdmPlannedCall, calls: readonly D1MdmPlannedCall[]): boolean {
  const index = calls.findIndex(item => item.id === call.id);
  for (const later of calls.slice(index + 1)) {
    for (const arg of later.arguments) {
      if (arg.origin.kind !== 'prior') continue;
      const sources = arg.origin.sources?.length
        ? arg.origin.sources
        : (arg.origin.calls || []).map(id => ({ call: id, path: arg.origin.path || '' }));
      if (!sources.some(source => source.call === call.id && call.result.includes(source.path))) continue;
      return true;
    }
    for (const clause of later.when) {
      if (clause.kind === 'prior' && clause.call === call.id && call.result.includes(clause.path)) return true;
    }
  }
  return false;
}

function outputConsumes(
  call: D1MdmPlannedCall,
  outputFields: readonly MdmOutputField[],
  operation: string,
): boolean {
  return outputFields.some(field => placedPaths(call, operation).some(place =>
    field.path === place || field.path.startsWith(`${place}.`)));
}

function placedPaths(call: D1MdmPlannedCall, operation: string): string[] {
  if (call.method === 'relatedOfMany') return [...call.result];
  if (call.method === 'listByType' || call.method === 'listUsers') {
    const places = new Set<string>(call.result);
    if (operation === 'list') {
      places.add('items');
      places.add('id');
      places.add('version');
      places.add('details');
    }
    return [...places];
  }
  if (PACKED_POINT_METHODS.has(call.method)) {
    const places = new Set<string>();
    if (call.result.includes('mdmId')) places.add('id');
    if (call.result.includes('version')) places.add('version');
    if (call.result.includes('details')) places.add('details');
    if (operation === 'list') places.add('items');
    return [...places];
  }
  return [...call.result];
}

/**
 * Proves the serialized plan. Prior links and the create-or-attach branch are checked
 * whether or not a contract was read. A contract argument with no field list is
 * `MDM_CONTRACT_UNREAD`, not a pass.
 */
export function mdmFlowGaps(
  calls: readonly D1MdmPlannedCall[],
  input: MdmBindInput,
  existing: readonly D1MdmGap[] = [],
): D1MdmGap[] {
  const gaps: D1MdmGap[] = [];
  const seen = new Set(existing.map(gap => `${gap.code}\u0000${gap.evidence}`));
  const reason = input.inputFields == null ? (input.contractUnread?.trim() || 'contract absent') : '';
  const push = (capability: string, evidence: string) => {
    const key = `MDM_ARGUMENT_UNBOUND\u0000${evidence}`;
    if (seen.has(key)) return;
    seen.add(key);
    gaps.push({ capability, code: 'MDM_ARGUMENT_UNBOUND', evidence });
  };
  const pushUnread = (capability: string) => {
    const evidence = `${capability} needs a contract argument. ${reason}`;
    const key = `MDM_CONTRACT_UNREAD\u0000${evidence}`;
    if (seen.has(key)) return;
    seen.add(key);
    gaps.push({ capability, code: 'MDM_CONTRACT_UNREAD', evidence });
  };
  const role = input.namespace && input.entityId ? `${input.namespace}.${input.entityId}` : '';
  calls.forEach((call, index) => {
    const capability = call.capabilities[0] || call.method;
    if (!call.id) push(capability, `${call.method} has no id.`);
    for (const clause of call.when) {
      if (clause.kind === 'prior' && !earlier(calls, index, clause.call || '')) {
        push(capability, `${call.id || call.method} waits on ${clause.call || '(none)'}, which is not an earlier result.`);
      }
      if (clause.kind === 'contract' && input.inputFields == null) {
        pushUnread(capability);
      } else if (clause.kind === 'contract' && input.inputFields && !input.inputFields.some(field => field.path === clause.path)) {
        push(capability, `${call.id || call.method} waits on ${clause.path}, which is not on the input.`);
      }
    }
    for (const arg of call.arguments) {
      if (input.inputFields == null && arg.origin.kind === 'contract') {
        pushUnread(capability);
        continue;
      }
      proveArgument(calls, index, call, arg, input, role, push);
    }
    if (call.method === 'update' || call.method === 'inactivate' || call.method === 'reactivate') {
      if (input.inputFields == null) {
        pushUnread(capability);
      } else {
        if (!call.arguments.some(arg => arg.name === 'mdmId')) {
          push(capability, `${call.id || call.method} has no mdmId from the input id.`);
        }
        proveVersion(call, input, push);
      }
    }
    if (call.method === 'create' && call.arguments.some(arg => arg.name === 'expectedVersion')) {
      push(capability, 'entity.create does not take expectedVersion. Create excludes write preconditions.');
    }
    if (call.method === 'attachRole') {
      const id = call.arguments.find(arg => arg.name === 'mdmId');
      if (!id || id.origin.kind !== 'prior') {
        push(capability, 'attachRole mdmId is not an earlier result.');
      }
    }
  });
  const create = calls.find(call => call.method === 'create' && call.capabilities.includes('register.createOrAttach'));
  if (create) {
    for (const locate of calls) {
      if (locate.method !== 'findByDocument' && locate.method !== 'findByContact') continue;
      if (locate.method === 'findByContact') {
        const skipsOwner = create.when.some(clause => (
          clause.kind === 'prior' && clause.call === locate.id && clause.path === 'owner' && clause.present === false
        ));
        const skipsMany = create.when.some(clause => (
          clause.kind === 'prior' && clause.call === locate.id && clause.path === 'owners' && clause.count === 'many' && clause.present === false
        ));
        if (!skipsOwner || !skipsMany) {
          push('register.createOrAttach', `create does not skip when ${locate.id || locate.method} already found one owner.`);
        }
        continue;
      }
      const waits = create.when.some(clause => (
        clause.kind === 'prior' && clause.call === locate.id && clause.path === 'mdmId' && clause.present === false
      ));
      if (!waits) {
        push('register.createOrAttach', `create does not skip when ${locate.id || locate.method} already found the person.`);
      }
    }
  }
  if (input.inputFields && calls.some(call => call.method === 'findByContact')) {
    const fromChoice = (input.argumentChoices ?? []).some(item => item.choice.startsWith('contact:'));
    if (!contactPair(input.inputFields) && !fromChoice) {
      push('locate.byContact', 'findByContact needs contactType and value on this input. The locate capability does not add them.');
    }
  }
  return gaps;
}

/** d1_437: the capabilities of a role that people are chosen into (`locate.users`) and that no capability registers (`register.*`): its `create` is the `attachRole` of d1_435. */
export function chosesUsersOnly(capabilities: readonly string[]): boolean {
  return capabilities.includes('locate.users') && !capabilities.some(name => name.startsWith('register.'));
}

/** d1_435: a `create` of a role that people are chosen into (`locate.users`) and that no capability registers (`register.*`). */
function attachesChosenUser(input: MdmBindInput, selected: ReadonlySet<string>): boolean {
  return input.operation === 'create' && chosesUsersOnly(input.capabilities) && !selected.has('create');
}

/** d1_435: `[get(id of the input), attachRole(what get read, role)]`. Without the id on the input, or without `read.byId` on the role, no call is invented and the gap says why. */
function attachChosenUserCalls(
  input: MdmBindInput,
  role: string,
  fields: readonly MdmInputField[] | null,
  reason: string,
  gaps: D1MdmGap[],
): D1MdmPlannedCall[] {
  if (!fields) {
    refuseUnread(gaps, 'locate.users', reason);
    return [];
  }
  if (!input.capabilities.includes('read.byId') || !fields.some(field => field.path === 'id')) {
    gaps.push({
      capability: 'locate.users',
      code: 'MDM_ARGUMENT_UNBOUND',
      evidence: `The create of ${role} gives the role to a user the route chose: it reads that person by id, and the input has no \`id\` or the role has no read.byId.`,
    });
    return [];
  }
  return roleGetAndAttach(role, 'id', fields, 'locate.users');
}

/** d1_446: the same pair as d1_435, with the id read from the arrival's mapped field. */
function attachArrivalRoleCalls(
  input: MdmBindInput,
  role: string,
  fields: readonly MdmInputField[] | null,
  reason: string,
  gaps: D1MdmGap[],
  idPath: string,
): D1MdmPlannedCall[] {
  if (!fields) {
    refuseUnread(gaps, 'read.byId', reason);
    return [];
  }
  if (!input.capabilities.includes('read.byId') || !fields.some(field => field.path === idPath)) {
    gaps.push({
      capability: 'read.byId',
      code: 'MDM_ARGUMENT_UNBOUND',
      evidence: `The arrival gives ${role} to the person named by \`${idPath}\`: it reads that person by id, and the input has no \`${idPath}\` or the role has no read.byId.`,
    });
    return [];
  }
  // d1_443: the organization payload names the record by `mdmId`. attachRole runs only when the get is this role's subtype.
  const subtype = idPath === 'mdmId' ? (input.roleSubtype?.trim() ?? '') : '';
  return roleGetAndAttach(role, idPath, fields, 'read.byId', subtype);
}

function roleGetAndAttach(
  role: string,
  idPath: string,
  fields: readonly MdmInputField[],
  attachCapability: string,
  subtype: string = '',
): D1MdmPlannedCall[] {
  const when: D1MdmClause[] = subtype
    ? [{ kind: 'prior', call: 'get', path: 'subtype', present: true, equals: subtype }]
    : [];
  return [
    point('get', 'read.byId', [contractArg('mdmId', 'selector', idPath)], presentWhen(fields, [idPath]), 'get'),
    {
      id: 'attachRole',
      method: 'attachRole',
      target: 'entity',
      shape: 'write',
      capabilities: [attachCapability],
      alternative: false,
      when,
      arguments: [
        priorArg('mdmId', 'selector', ['get'], 'mdmId'),
        literalArg('role', 'parameter', role, 'role'),
      ],
      result: ['mdmId', 'version'],
    },
  ];
}

function refuseUnread(gaps: D1MdmGap[], capability: string, reason: string): void {
  const evidence = `${capability} needs a contract argument. ${reason}`;
  if (gaps.some(gap => gap.code === 'MDM_CONTRACT_UNREAD' && gap.capability === capability && gap.evidence === evidence)) return;
  gaps.push({ capability, code: 'MDM_CONTRACT_UNREAD', evidence });
}

function knownGap(capability: string): D1MdmGap {
  const standing = mdmFacadeGaps().find(gap => gap.capability === capability);
  if (standing) return standing;
  return {
    capability,
    code: 'MDM_UNBOUND',
    evidence: `Capability ${capability} has no method on the MDM facade.`,
  };
}

function platformPatches(input: MdmBindInput, capability: string, gaps: D1MdmGap[]): D1MdmArgument[] {
  const args: D1MdmArgument[] = [];
  const seen = new Set<string>();
  for (const path of input.platformFields) {
    const resolved = platformPatchKey(path);
    if ('gap' in resolved) {
      gaps.push({ capability, code: 'MDM_PATCH_UNBOUND', evidence: resolved.gap });
      continue;
    }
    if (!input.inputFields || !input.inputFields.some(field => field.path === path)) continue;
    if (seen.has(resolved.key)) continue;
    seen.add(resolved.key);
    args.push(contractArg(resolved.key, 'patch', resolved.argPath, capability));
  }
  return args;
}

const ROOT_IDENTIFICATION = ['name', 'docType', 'docId', 'countryCode'] as const;

/** Root fields of the create route bind by the same name the facade already uses. */
function rootIdentificationPatches(
  fields: readonly MdmInputField[],
  capability: string,
  platform: readonly D1MdmArgument[],
): D1MdmArgument[] {
  const args = [...platform];
  const seen = new Set(args.map(arg => arg.name));
  for (const key of ROOT_IDENTIFICATION) {
    if (seen.has(key) || !fields.some(field => field.path === key)) continue;
    seen.add(key);
    args.push(contractArg(key, 'patch', key, capability));
  }
  return args;
}

/** `name` answers write `details.identification.name` through the facade key `name`. */
function patchesFromChoices(
  input: MdmBindInput,
  capability: string,
  platform: readonly D1MdmArgument[],
): D1MdmArgument[] {
  const args = [...platform];
  const seen = new Set(args.map(arg => arg.name));
  for (const item of input.argumentChoices ?? []) {
    if (item.choice !== 'name' || seen.has('name')) continue;
    seen.add('name');
    args.push(contractArg('name', 'patch', item.path, capability));
  }
  return args;
}

function platformPatchKey(path: string): { key: string; argPath: string } | { gap: string } {
  const parts = path.split('.');
  if (parts.length < 3 || parts[0] !== 'details') {
    return { gap: `${path} is not a details field entity.update can patch.` };
  }
  const branch = parts[1];
  const leaf = parts[parts.length - 1];
  if (!PLATFORM_BRANCHES.has(branch)) {
    return { gap: `${path} is not a platform branch. Module data is the caller namespace key, not a platform patch.` };
  }
  // A facade object (privacyConsent, …) is one patch key. Subfields share that key and the object path.
  const keys = loadedPlatformKeys();
  if (parts.length > 3 && keys.has(parts[2])) {
    return { key: parts[2], argPath: parts.slice(0, 3).join('.') };
  }
  if (ENGINE_KEYS.has(leaf)) {
    return { gap: `${path} is not an edit.platformFields key. status is inactivate or reactivate; tags are attachRole.` };
  }
  if (!keys.has(leaf)) {
    return { gap: `${path} has no key on entity.update.` };
  }
  return { key: leaf, argPath: path };
}

/**
 * Platform fields and the caller namespace share one `entity.update`.
 * Two updates would each send the same expectedVersion; the second is stale.
 * The facade accepts both key kinds in one patch and bumps version once.
 * expectedVersion is the contract field marked writePrecondition. The plan does not read a newer version.
 */
function updateCall(input: MdmBindInput, platform: readonly D1MdmArgument[], gaps: D1MdmGap[]): D1MdmPlannedCall | null {
  const capabilities: string[] = [];
  const args: D1MdmArgument[] = [];
  const id = identityArg(input);
  if (id) args.push(id);
  const version = versionArg(input);
  if (version) args.push(version);
  if (input.selected.includes('edit.platformFields')) {
    capabilities.push('edit.platformFields');
    if (!platform.length && !gaps.some(gap => gap.capability === 'edit.platformFields')) {
      gaps.push({
        capability: 'edit.platformFields',
        code: 'MDM_PATCH_UNBOUND',
        evidence: 'edit.platformFields has no platform field that entity.update can patch.',
      });
    }
    args.push(...platform);
  }
  if (input.selected.includes('edit.moduleNamespace')) {
    capabilities.push('edit.moduleNamespace');
    const namespacePath = `details.${input.namespace}`;
    if (!input.namespace) {
      gaps.push({
        capability: 'edit.moduleNamespace',
        code: 'MDM_UNBOUND',
        evidence: 'edit.moduleNamespace needs the caller module namespace. None is declared.',
      });
    } else if (!input.inputFields || !input.inputFields.some(field => field.path === namespacePath)) {
      gaps.push({
        capability: 'edit.moduleNamespace',
        code: 'MDM_ARGUMENT_UNBOUND',
        evidence: `${namespacePath} is not on this operation input.`,
      });
    } else {
      args.push(contractArg(input.namespace, 'patch', namespacePath, 'edit.moduleNamespace'));
    }
  }
  if (!capabilities.length) return null;
  return {
    id: 'update',
    method: 'update',
    target: 'entity',
    shape: 'write',
    capabilities,
    alternative: false,
    when: [],
    arguments: args,
    result: ['mdmId', 'version', 'details'],
  };
}

/**
 * New person: find, then create, then attachRole.
 * findByDocument returns the person. findByContact returns the channel:
 * `owner` is the single person, `owners` is the list. More than one owner is a refusal on that find.
 * create runs when the document missed and the channel has no single owner (and is not owned by many).
 * The channel is created only when the find missed. The link targets the found channel or the created one.
 * attachRole cites the person (`owner` or `createPerson.mdmId`), never the channel id.
 */
function createOrAttachCalls(
  input: MdmBindInput,
  role: string,
  platform: readonly D1MdmArgument[],
  gaps: D1MdmGap[],
): D1MdmPlannedCall[] {
  const capability = 'register.createOrAttach';
  const calls: D1MdmPlannedCall[] = [];
  const docType = 'details.identification.docType';
  const docId = 'details.identification.docId';
  const fields = input.inputFields;
  if (!fields) return [];
  const documentOnInput = fields.some(field => field.path === docType) && fields.some(field => field.path === docId);
  const rootDocType = 'docType';
  const rootDocId = 'docId';
  const rootDocument = fields.some(field => field.path === rootDocType) && fields.some(field => field.path === rootDocId);
  if (documentOnInput) {
    calls.push(point('findByDocument', capability, [
      contractArg('docType', 'selector', docType),
      contractArg('docId', 'selector', docId),
    ], presentWhen(fields, [docType, docId]), 'findDocument'));
  } else if (rootDocument) {
    calls.push(point('findByDocument', capability, [
      contractArg('docType', 'selector', rootDocType),
      contractArg('docId', 'selector', rootDocId),
    ], presentWhen(fields, [rootDocType, rootDocId]), 'findDocument'));
  }
  const contact = contactPair(fields);
  if (contact && input.capabilities.includes('locate.byContact')) {
    calls.push(point('findByContact', capability, [
      contractArg('contactType', 'selector', contact.type.path),
      contractArg('value', 'selector', contact.value.path),
    ], presentWhen(fields, [contact.type.path, contact.value.path]), 'findContact'));
  }
  const chosenContacts: Array<{ path: string; tipo: string }> = [];
  let docChoice = 0;
  const docPrefix = 'doc' + 'ument:';
  for (const item of input.argumentChoices ?? []) {
    if (item.choice.startsWith(docPrefix) && !documentOnInput && input.capabilities.includes('locate.byDocument')) {
      const docType = item.choice.slice(docPrefix.length);
      if (!docType) continue;
      docChoice += 1;
      calls.push(point('findByDocument', capability, [
        literalArg('docType', 'selector', docType, 'doc' + 'ument'),
        contractArg('docId', 'selector', item.path),
      ], [], docChoice === 1 ? 'findDocument' : 'findDocument' + String(docChoice)));
    }
    if (item.choice.startsWith('contact:') && !contact && input.capabilities.includes('locate.byContact')) {
      const tipo = item.choice.slice('contact:'.length);
      if (!tipo) continue;
      const enumValue = platformContactType(tipo);
      if (!enumValue) {
        gaps.push({
          capability: 'locate.byContact',
          code: 'MDM_CONTACT_TYPE_UNKNOWN',
          evidence: `Contact type ${tipo} is not a ContactChannel.contactType value.`,
        });
        continue;
      }
      chosenContacts.push({ path: item.path, tipo: enumValue });
      calls.push(point('findByContact', capability, [
        literalArg('contactType', 'selector', enumValue, 'contact'),
        contractArg('value', 'selector', item.path),
      ], [], chosenContacts.length === 1 ? 'findContact' : 'findContact' + String(chosenContacts.length)));
    }
  }
  const contactFinds = calls.filter(call => call.method === 'findByContact');
  for (const find of contactFinds) {
    find.result = ['mdmId', 'version', 'details', 'owners', 'owner'];
    find.refusals = [{
      code: 'CONTACT_OWNED_BY_MANY_PERSONS',
      status: 409,
      message: 'The contact belongs to more than one person.',
      when: [{ kind: 'prior', call: find.id, path: 'owners', count: 'many', present: true }],
    }];
  }
  const patches = rootIdentificationPatches(fields, capability, patchesFromChoices(input, capability, platform));
  const personSubtype = input.roleSubtype && /^[A-Za-z][A-Za-z0-9]*$/u.test(input.roleSubtype)
    ? literalArg('subtype', 'patch', input.roleSubtype, input.roleSubtype)
    : null;
  if (!patches.length && !personSubtype && !gaps.some(gap => gap.capability === capability)) {
    gaps.push({
      capability,
      code: 'MDM_PATCH_UNBOUND',
      evidence: 'register.createOrAttach has no platform field that entity.create can write.',
    });
  }
  const locateIds = calls.map(call => call.id);
  calls.push({
    id: 'createPerson',
    method: 'create',
    target: 'entity',
    shape: 'write',
    capabilities: [capability],
    alternative: false,
    when: locateIds.flatMap(id => {
      const locate = calls.find(call => call.id === id);
      if (locate?.method !== 'findByContact') {
        return [{ kind: 'prior' as const, call: id, path: 'mdmId', present: false }];
      }
      return [
        { kind: 'prior' as const, call: id, path: 'owner', present: false },
        { kind: 'prior' as const, call: id, path: 'owners', count: 'many' as const, present: false },
      ];
    }),
    arguments: personSubtype ? [personSubtype, ...patches] : [...patches],
    result: ['mdmId', 'version', 'alreadyExists'],
  });
  if (chosenContacts.length && input.capabilities.includes('link.contact')) {
    const born: D1MdmClause = { kind: 'prior', call: 'createPerson', path: 'mdmId', present: true };
    chosenContacts.forEach((item, index) => {
      const findId = chosenContacts.length === 1 ? 'findContact' : 'findContact' + String(index + 1);
      const createId = chosenContacts.length === 1 ? 'createContact' : 'createContact' + String(index + 1);
      const linkId = chosenContacts.length === 1 ? 'linkContact' : 'linkContact' + String(index + 1);
      calls.push({
        id: createId,
        method: 'create',
        target: 'entity',
        shape: 'write',
        capabilities: ['link.contact'],
        alternative: false,
        when: [{ kind: 'prior', call: findId, path: 'mdmId', present: false }],
        arguments: [
          literalArg('subtype', 'patch', 'ContactChannel', 'ContactChannel'),
          literalArg('contactType', 'patch', item.tipo, 'contact'),
          contractArg('value', 'patch', item.path, 'link.contact'),
        ],
        result: ['mdmId', 'version', 'alreadyExists'],
      });
      calls.push({
        id: linkId,
        method: 'link',
        target: 'entity',
        shape: 'write',
        capabilities: ['link.contact'],
        alternative: false,
        when: [born],
        arguments: [
          priorArg('fromId', 'selector', ['createPerson'], 'mdmId'),
          priorArg('toId', 'selector', [findId, createId], 'mdmId'),
          literalArg('type', 'parameter', 'HasContact', 'HasContact'),
        ],
        result: ['id', 'fromId', 'toId', 'type'],
      });
    });
  }
  const personSources = [
    ...locateIds.map(id => ({
      call: id,
      path: calls.find(call => call.id === id)?.method === 'findByContact' ? 'owner' : 'mdmId',
    })),
    { call: 'createPerson', path: 'mdmId' },
  ];
  calls.push({
    id: 'attachRole',
    method: 'attachRole',
    target: 'entity',
    shape: 'write',
    capabilities: [capability],
    alternative: false,
    when: [],
    arguments: [
      personSources.every(item => item.path === 'mdmId')
        ? priorArg('mdmId', 'selector', personSources.map(item => item.call), 'mdmId')
        : priorSources('mdmId', 'selector', personSources),
      literalArg('role', 'parameter', role, 'role'),
    ],
    result: ['mdmId', 'version'],
  });
  return calls;
}

function readCall(
  capability: (typeof READ_CAPABILITIES)[number],
  role: string,
  fields: readonly MdmInputField[] | null,
): D1MdmPlannedCall | null {
  if (capability === 'read.byId') {
    if (!fields) return null;
    return point('get', capability, [contractArg('mdmId', 'selector', 'id')], presentWhen(fields, ['id']), 'get');
  }
  if (capability === 'locate.byDocument') {
    if (!fields) return null;
    const paths = ['details.identification.docType', 'details.identification.docId'];
    return point('findByDocument', capability, [
      contractArg('docType', 'selector', paths[0]),
      contractArg('docId', 'selector', paths[1]),
    ], presentWhen(fields, paths), 'findByDocument');
  }
  if (capability === 'locate.byContact') {
    if (!fields) return null;
    const pair = contactPair(fields);
    if (!pair) return null;
    return point('findByContact', capability, [
      contractArg('contactType', 'selector', pair.type.path),
      contractArg('value', 'selector', pair.value.path),
    ], presentWhen(fields, [pair.type.path, pair.value.path]), 'findByContact');
  }
  if (capability === 'locate.byName') {
    if (!fields) return null;
    return {
      id: 'listByName',
      method: 'listByType',
      target: 'collection',
      shape: 'collection',
      capabilities: [capability],
      alternative: false,
      when: presentWhen(fields, ['details.identification.name']),
      arguments: [
        literalArg('type', 'parameter', role, 'role'),
        contractArg('name', 'selector', 'details.identification.name'),
      ],
      result: ['items', 'page', 'pageSize', 'total'],
    };
  }
  if (capability === 'locate.users') {
    if (!fields) return null;
    const args: D1MdmArgument[] = [
      contractArg('name', 'selector', 'details.identification.name'),
    ];
    if (fields.some(field => field.path === 'pageSize')) args.push(contractArg('pageSize', 'parameter', 'pageSize'));
    if (fields.some(field => field.path === 'cursor')) args.push(contractArg('cursor', 'parameter', 'cursor'));
    return {
      id: 'listUsers',
      method: 'listUsers',
      target: 'identity',
      shape: 'collection',
      capabilities: [capability],
      alternative: false,
      when: presentWhen(fields, ['details.identification.name']),
      arguments: args,
      result: ['items', 'nextCursor'],
    };
  }
  if (capability === 'locate.byTag') {
    return {
      id: 'listByTag',
      method: 'listByType',
      target: 'collection',
      shape: 'collection',
      capabilities: [capability],
      alternative: false,
      when: [],
      arguments: [literalArg('type', 'parameter', role, 'role')],
      result: ['items', 'page', 'pageSize', 'total'],
    };
  }
  if (capability === 'listLinks') {
    if (!fields) return null;
    return {
      id: 'listLinks',
      method: 'relatedOfMany',
      target: 'collection',
      shape: 'collection',
      capabilities: [capability],
      alternative: false,
      when: presentWhen(fields, ['id']),
      arguments: [contractArg('mdmIds', 'selector', 'id')],
      result: ['mdmId', 'relationshipId', 'type', 'direction'],
    };
  }
  return null;
}

function point(
  method: D1MdmCall,
  capability: string,
  args: D1MdmArgument[],
  when: D1MdmClause[],
  id: string,
): D1MdmPlannedCall {
  return {
    id,
    method,
    target: 'entity',
    shape: 'point',
    capabilities: [capability],
    alternative: false,
    when,
    arguments: args,
    result: ['mdmId', 'version', 'details'],
  };
}

/** The method writes the status. The caller passes the id and the expected version, not a status patch. */
function statusCall(input: MdmBindInput, method: 'inactivate' | 'reactivate'): D1MdmPlannedCall {
  const args: D1MdmArgument[] = [];
  const id = identityArg(input);
  if (id) args.push(id);
  const version = versionArg(input);
  if (version) args.push(version);
  return {
    id: method,
    method,
    target: 'entity',
    shape: 'write',
    capabilities: ['inactivate'],
    alternative: true,
    when: [],
    arguments: args,
    result: ['mdmId', 'version'],
  };
}

function inviteCall(): D1MdmPlannedCall {
  return {
    id: 'invite',
    method: 'invite',
    target: 'identity',
    shape: 'write',
    capabilities: ['invite.login'],
    alternative: false,
    when: [],
    arguments: [
      contractArg('mdmId', 'selector', 'id'),
      contractArg('email', 'parameter', 'email'),
      contextArg('moduleId'),
      contextArg('actorId'),
    ],
    result: ['token', 'expiresAt'],
  };
}

function linkCall(fields: readonly MdmInputField[]): D1MdmPlannedCall {
  return {
    id: 'link',
    method: 'link',
    target: 'entity',
    shape: 'write',
    capabilities: ['link.contact'],
    alternative: false,
    when: presentWhen(fields, ['id', 'toId', 'type']),
    arguments: [
      contractArg('fromId', 'selector', 'id'),
      contractArg('toId', 'selector', 'toId'),
      contractArg('type', 'parameter', 'type'),
    ],
    result: ['id', 'fromId', 'toId', 'type'],
  };
}

function identityArg(input: MdmBindInput): D1MdmArgument | null {
  if (!input.inputFields || !input.inputFields.some(field => field.path === 'id') || mayBeAbsent(input.inputFields, 'id')) {
    return null;
  }
  return contractArg('mdmId', 'selector', 'id');
}

function versionArg(input: MdmBindInput): D1MdmArgument | null {
  if (!input.inputFields) return null;
  const marked = input.inputFields.filter(field => field.writePrecondition);
  if (marked.length !== 1 || mayBeAbsent(input.inputFields, marked[0].path)) return null;
  const path = marked[0].path;
  return { name: 'expectedVersion', role: 'parameter', path, origin: { kind: 'contract', path, evidence: 'writePrecondition' } };
}

function contractArg(
  name: string,
  role: D1MdmArgument['role'],
  path: string,
  capability?: string,
): D1MdmArgument {
  const arg: D1MdmArgument = { name, role, path, origin: { kind: 'contract', path } };
  if (capability) arg.capability = capability;
  return arg;
}

function literalArg(name: string, role: D1MdmArgument['role'], value: string, evidence: string): D1MdmArgument {
  return { name, role, value, origin: { kind: 'literal', evidence } };
}

function contextArg(name: string): D1MdmArgument {
  return { name, role: 'parameter', value: 'ctx', origin: { kind: 'context', evidence: 'ctx' } };
}

function priorArg(name: string, role: D1MdmArgument['role'], calls: string[], path: string): D1MdmArgument {
  return { name, role, origin: { kind: 'prior', path, calls } };
}

function priorSources(
  name: string,
  role: D1MdmArgument['role'],
  sources: ReadonlyArray<{ call: string; path: string }>,
): D1MdmArgument {
  return { name, role, origin: { kind: 'prior', sources: sources.map(source => ({ call: source.call, path: source.path })) } };
}

function presentWhen(fields: readonly MdmInputField[], paths: readonly string[]): D1MdmClause[] {
  return paths
    .filter(path => mayBeAbsent(fields, path))
    .map(path => ({ kind: 'contract', path, present: true }));
}

function mayBeAbsent(fields: readonly MdmInputField[], path: string): boolean {
  const parts = path.split('.');
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}.${part}` : part;
    if (fields.find(field => field.path === acc)?.optional) return true;
  }
  return false;
}

function contactPair(fields: readonly MdmInputField[]): { type: MdmInputField; value: MdmInputField } | null {
  for (const field of fields) {
    if (field.path !== 'contactType' && !field.path.endsWith('.contactType')) continue;
    const parent = field.path.slice(0, Math.max(0, field.path.length - 'contactType'.length));
    const value = fields.find(item => item.path === `${parent}value`);
    if (value) return { type: field, value };
  }
  return null;
}

function linkFeedable(fields: readonly MdmInputField[]): boolean {
  return ['id', 'toId', 'type'].every(path => fields.some(field => field.path === path));
}

function readFeedable(name: string, fields: readonly MdmInputField[]): boolean {
  if (name === 'read.byId' || name === 'listLinks') return fields.some(field => field.path === 'id');
  if (name === 'locate.byDocument') {
    return fields.some(field => field.path === 'details.identification.docType')
      && fields.some(field => field.path === 'details.identification.docId');
  }
  if (name === 'locate.byContact') return contactPair(fields) !== null;
  if (name === 'locate.byName' || name === 'locate.users') return fields.some(field => field.path === 'details.identification.name');
  if (name === 'locate.byTag') return true;
  return false;
}

function proveVersion(
  call: D1MdmPlannedCall,
  input: MdmBindInput,
  push: (capability: string, evidence: string) => void,
): void {
  const capability = call.capabilities[0] || call.method;
  const version = call.arguments.find(arg => arg.name === 'expectedVersion');
  if (input.inputFields == null) return;
  if (!version) {
    push(capability, `${call.id || call.method} has no expectedVersion from a writePrecondition field. The plan does not read the current version.`);
    return;
  }
  if (version.origin.kind !== 'contract') {
    push(capability, `${call.id || call.method} expectedVersion is not the contract precondition.`);
    return;
  }
  const field = input.inputFields.find(item => item.path === version.origin.path && item.writePrecondition);
  if (version.origin.evidence !== 'writePrecondition' || !field || mayBeAbsent(input.inputFields, field.path)) {
    push(capability, `${call.id || call.method} expectedVersion is not a required writePrecondition on this input.`);
  }
}

function proveArgument(
  calls: readonly D1MdmPlannedCall[],
  index: number,
  call: D1MdmPlannedCall,
  arg: D1MdmArgument,
  input: MdmBindInput,
  role: string,
  push: (capability: string, evidence: string) => void,
): void {
  const capability = call.capabilities[0] || call.method;
  const origin: D1MdmOrigin = arg.origin;
  if (origin.kind === 'context') {
    if (arg.value !== 'ctx') push(capability, `${call.id} argument ${arg.name} is not ctx.`);
    return;
  }
  if (origin.kind === 'literal') {
    if (!arg.value) push(capability, `${call.id} argument ${arg.name} has no literal.`);
    if ((arg.name === 'role' || (arg.name === 'type' && origin.evidence === 'role')) && arg.value !== role) {
      push(capability, `${call.id} ${arg.name} ${arg.value || '(none)'} is not ${role}.`);
    }
    return;
  }
  if (origin.kind === 'contract') {
    if (!origin.path) {
      push(capability, `${call.id} argument ${arg.name} has no contract path.`);
      return;
    }
    if (arg.name === 'expectedVersion' || input.inputFields == null) return;
    // A facade object (privacyConsent) is one argument. The input may list only a subfield.
    // A route field named by an mdmArgument answer is a source even when the MDM contract does not list it.
    const onInput = input.inputFields.some(field =>
      field.path === origin.path || field.path.startsWith(`${origin.path}.`),
    ) || (input.argumentChoices ?? []).some(item => item.path === origin.path);
    if (!onInput) {
      push(capability, `${call.id} argument ${arg.name} reads ${origin.path}, which is not on this input.`);
      return;
    }
    if (arg.role !== 'patch' && mayBeAbsent(input.inputFields, origin.path)) {
      const guarded = call.when.some(clause => clause.kind === 'contract' && clause.path === origin.path && clause.present);
      if (!guarded) push(capability, `${call.id} argument ${arg.name} reads optional ${origin.path} with no presence condition.`);
    }
    return;
  }
  if (origin.sources?.length) {
    for (const source of origin.sources) {
      const producer = calls.slice(0, index).find(item => item.id === source.call);
      if (!producer) {
        push(capability, `${call.id} argument ${arg.name} cites ${source.call}, which is not an earlier call.`);
        continue;
      }
      if (!producer.result.includes(source.path)) {
        push(capability, `${call.id} argument ${arg.name} cites ${source.call}.${source.path}, which that call does not produce.`);
      }
    }
    if (call.method === 'attachRole' && arg.name === 'mdmId') {
      proveAttach(calls, index, origin.sources.map(source => source.call), push);
    }
    return;
  }
  const ids = origin.calls || [];
  if (!origin.path || !ids.length) {
    push(capability, `${call.id} argument ${arg.name} does not name an earlier result.`);
    return;
  }
  for (const id of ids) {
    const producer = calls.slice(0, index).find(item => item.id === id);
    if (!producer) {
      push(capability, `${call.id} argument ${arg.name} cites ${id}, which is not an earlier call.`);
      continue;
    }
    if (!producer.result.includes(origin.path)) {
      push(capability, `${call.id} argument ${arg.name} cites ${id}.${origin.path}, which that call does not produce.`);
    }
  }
  if (call.method === 'attachRole' && arg.name === 'mdmId') proveAttach(calls, index, ids, push);
}

function proveAttach(
  calls: readonly D1MdmPlannedCall[],
  index: number,
  ids: readonly string[],
  push: (capability: string, evidence: string) => void,
): void {
  const before = calls.slice(0, index);
  const producers = ids.flatMap(id => {
    const call = before.find(item => item.id === id);
    return call ? [call] : [];
  });
  if (producers.some(call => call.when.length === 0 && call.result.includes('mdmId'))) return;
  const create = producers.find(call => call.method === 'create');
  if (!create) {
    push('register.createOrAttach', 'attachRole has no create result to use when locate misses.');
    return;
  }
  for (const locate of before) {
    if (locate.method !== 'findByDocument' && locate.method !== 'findByContact') continue;
    if (!ids.includes(locate.id)) push('register.createOrAttach', `attachRole does not read ${locate.id}.`);
  }
}

function earlier(calls: readonly D1MdmPlannedCall[], index: number, id: string): boolean {
  return calls.slice(0, index).some(call => call.id === id);
}
