/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.ts" enhancement="_blank"/>

/**
 * d1_473 s2a. Code side of the adapter materializer: runtime signatures, the check of one
 * method, the join, and the accepted-function record. No model.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { declaresAtTop, filledDerivedLeaves, filledDerivedPaths } from '/_102021_/l2/helpers/l1Defs/derivedFill.js';
import { storedPathOf, type StoredLeafKind } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmStoredPath.js';

import { ASSIGN_ROLE_FUNCTION, LIST_CONTACTS_FUNCTION } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import type { AdapterFunction, L1AdapterDef, L1TableDef, MdmFieldMapEntry, TableColumn } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { adapterRelFolder, rowTypeName } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import { repositoryNameOf } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';

const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));

/** Files the extract reads. A missing file fails the test that lists these paths. */
export const RUNTIME_SIGNATURE_FILES = {
  tdm: [
    'mls-102034/l1/server/layer_1_external/data/moduleDataRuntime.ts',
    'mls-102034/l1/server/layer_1_external/persistence/contracts.ts',
    'mls-102034/l1/server/layer_2_controllers/contracts.ts',
  ],
  mdm: [
    'mls-102034/l1/mdm/layer_3_usecases/mdmFacade.ts',
    'mls-102034/l1/server/layer_2_controllers/contracts.ts',
  ],
} as const;

/** HTTP statuses the runtime passes to `AppError`. The constructor default is 400. */
const APP_ERROR_STATUS = new Set([400, 401, 403, 404, 409, 422, 500, 501]);

const WRITE_METHODS = new Set([
  'insert', 'upsert', 'update', 'delete',
  'create', 'attachRole', 'inactivate', 'reactivate', 'link', 'unlink',
  'setLogin', 'invite', 'promoteToEntity', 'attach', 'detach',
]);

/** Argument keys that carry the written record. They are not fields. */
const FIELD_CARRIERS = new Set(['record', 'patch', 'details', 'document', 'key']);

/** Keys the call uses to address a row. They are not fields the function sets. */
const CONTROL_KEYS = new Set(['mdmId', 'id', 'version', 'expectedVersion', 'where', 'limit', 'offset']);

/**
 * Write calls one capability may make.
 * `'read'` means a read: a write call is refused. An empty list means this capability writes nothing.
 * `assign_role` shares the capability of `edit_moduleNamespace`, and `list_contacts` the one of `link_contact`,
 * so the function name decides them.
 */
export function writesAllowedByCapability(capability: string, functionName = ''): readonly string[] | 'read' {
  if (functionName === ASSIGN_ROLE_FUNCTION) return ['ctx.mdm.entity.attachRole'];
  if (functionName === LIST_CONTACTS_FUNCTION) return 'read';
  if (capability === 'create') return ['repo.insert', 'repo.upsert'];
  if (capability === 'update' || capability === 'transition') return ['repo.update'];
  if (capability === 'delete') return ['repo.delete'];
  if (capability.startsWith('register.')) return ['ctx.mdm.entity.create', 'ctx.mdm.entity.attachRole'];
  if (capability === 'inactivate') return ['ctx.mdm.entity.inactivate'];
  if (capability.startsWith('edit.')) return ['ctx.mdm.entity.update', 'ctx.mdm.entity.attachRole'];
  if (/^(?:read|locate)\./u.test(capability) || capability === 'count' || capability === 'listByForeignKey') return 'read';
  return [];
}

export interface RuntimeSignatures {
  family: 'tdm' | 'mdm';
  files: readonly string[];
  text: string;
  /** Qualified names the check allows, such as `repo.findMany` or `ctx.mdm.entity.get`. */
  allowed: readonly string[];
}

export function extractRuntimeSignatures(family: 'tdm' | 'mdm'): RuntimeSignatures {
  const files = RUNTIME_SIGNATURE_FILES[family];
  const sources = files.map(rel => ({ rel, text: readFileSync(path.join(MLS, rel), 'utf8') }));
  if (family === 'tdm') return extractTdm(sources);
  return extractMdm(sources);
}

/**
 * Calls a method may use. A tdm adapter may also call the mdm facade (`read.mdmRecord`),
 * so its list is the repository plus the facade. An mdm adapter gets the facade only.
 */
export function allowedCalls(family: 'tdm' | 'mdm'): readonly string[] {
  if (family === 'mdm') return extractRuntimeSignatures('mdm').allowed;
  return [...extractRuntimeSignatures('tdm').allowed, ...extractRuntimeSignatures('mdm').allowed];
}

export interface AcceptedFunction {
  body: string;
  inputHash: string;
  attempts: number;
  model: string;
  fallback: boolean;
  cost: number;
  seconds: number;
  /** Hash of `defSlice` only. Absent on a body accepted before d1_473 s4i. */
  defHash?: string;
  /** The slice `defHash` was computed from, so a later run can name the keys that changed. */
  defSlice?: FunctionDefSlice;
}

/**
 * What the method body depends on. The prompt, the runtime extract, the model and `fieldMap` stay out:
 * translators are emitted by code on every join (d1_473 s4i).
 */
export interface FunctionDefSlice {
  capability: string;
  function: string;
  params: AdapterFunction['params'];
  returns: string;
  writes: string[];
  missingFromL4: string[];
  missingFromCatalog: string[];
  repositoryName?: string;
  columns?: TableColumn[];
  roleTag?: string;
  subtype?: string;
  mdmTargets?: { roleTag: string; subtype: string }[];
}

export const CALCULATED_DETAILS_NOTE = 'details has only calculated fields: write details: {}.';

/**
 * d1_547 s5. A `create` of a table that requires `details` and writes nothing of it has only calculated fields there: the body writes `details: {}`.
 * The model and the conference read this function; the def hash stays the one of the def.
 */
export function writableFunction(fn: AdapterFunction, adapter: L1AdapterDef, table: L1TableDef | null): AdapterFunction {
  if (adapter.data.family !== 'tdm' || fn.capability !== 'create' || !Array.isArray(fn.writes)) return fn;
  if (!table?.data.columns.some(column => column.name === 'details' && column.required)) return fn;
  if (fn.writes.some(path => path === 'details' || path.startsWith('details.') || path.startsWith('details['))) return fn;
  return { ...fn, writes: [...fn.writes, 'details'] };
}

/** A method whose whole body is one `throw new AppError(…)` of an unavailable answer. */
export function onlyThrowsUnavailable(method: string): boolean {
  const file = ts.createSourceFile('host.ts', `class Host {\n${method}\n}`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const member = file.statements.find(ts.isClassDeclaration)?.members.find(ts.isMethodDeclaration);
  const only = member?.body?.statements.length === 1 ? member.body.statements[0] : undefined;
  if (!only || !ts.isThrowStatement(only) || !ts.isNewExpression(only.expression)) return false;
  const status = only.expression.arguments?.[2]?.getText(file);
  return status === '501' || status === 'STATUS.unavailable';
}

/** `l1/<module>/pipeline/agentMaterializeL1/adapters/<entity>/<function>.json` */
export function acceptedFunctionPath(moduleName: string, entityId: string, functionName: string): string {
  return `l1/${moduleName}/pipeline/agentMaterializeL1/adapters/${entityId}/${functionName}.json`;
}

export function inputHash(entry: unknown, extract: string, prompt: string): string {
  return createHash('sha256').update(`${stable(entry)}\n${extract}\n${prompt}`).digest('hex');
}

/** The def a function body uses. Same object, same JSON, same hash. */
export function defSlice(fn: AdapterFunction, adapter: L1AdapterDef, table: L1TableDef | null): FunctionDefSlice {
  const slice: FunctionDefSlice = {
    capability: fn.capability,
    function: fn.function,
    params: fn.params,
    returns: fn.returns,
    writes: fn.writes ?? [],
    missingFromL4: fn.missingFromL4 ?? [],
    missingFromCatalog: fn.missingFromCatalog ?? [],
  };
  if (adapter.data.family === 'tdm') {
    slice.repositoryName = repositoryNameOf(table?.data.entityId ?? adapter.data.entityId);
    slice.columns = table?.data.columns ?? [];
  }
  if (fn.capability === 'read.mdmRecord' || fn.function === 'read_mdmRecord') {
    slice.mdmTargets = (adapter.data.mdmTargets ?? []).map(target => ({ roleTag: target.roleTag, subtype: target.subtype }));
  } else if (adapter.data.family === 'mdm') {
    slice.roleTag = adapter.data.roleTag ?? '';
    slice.subtype = adapter.data.subtype ?? '';
  }
  return slice;
}

export function defHash(slice: FunctionDefSlice): string {
  return createHash('sha256').update(stable(slice)).digest('hex');
}

export interface ReuseDecision {
  pending: boolean;
  reason: string;
  /** An accepted body from before `defHash` existed. Keep it and record the hash. No model call. */
  stamp: boolean;
}

/**
 * A function is redone only when it has no accepted body, its def slice changed, or the command names it.
 * A prompt or extract change is not a reason.
 */
export function reuseDecision(saved: AcceptedFunction | null, slice: FunctionDefSlice, targeted: boolean): ReuseDecision {
  if (!saved?.body) return { pending: true, reason: 'new: no accepted body', stamp: false };
  if (targeted) return { pending: true, reason: 'redo: target', stamp: false };
  if (!saved.defHash) return { pending: false, reason: 'kept: no def record', stamp: true };
  const hash = defHash(slice);
  if (saved.defHash !== hash) {
    const keys = changedDefKeys(saved.defSlice, slice);
    return { pending: true, reason: `redo: def changed (${keys.join(', ') || 'def'})`, stamp: false };
  }
  return { pending: false, reason: 'kept', stamp: false };
}

function changedDefKeys(previous: FunctionDefSlice | undefined, next: FunctionDefSlice): string[] {
  const left = (previous ?? {}) as Record<string, unknown>;
  const right = next as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].filter(key => stable(left[key]) !== stable(right[key])).sort();
}

/** A function the join could not close. The message is declared; the `tsc` text stays out of the file. */
export function declaredUnavailableMethod(artifactId: string, fn: AdapterFunction, code: string, recordName: string): string {
  const message = `${artifactId}.${fn.function} was not generated`;
  return `${methodHead(fn, recordName)} {\n  throw new AppError(${JSON.stringify(code)}, ${JSON.stringify(message)}, STATUS.unavailable);\n}`;
}

/** `Row` in the def is the entity record, the same replacement the port emitter writes. */
export function methodHead(fn: AdapterFunction, recordName = 'Row'): string {
  const params = fn.params.map(param => {
    const name = /^[A-Za-z_$][\w$]*$/u.test(param.name) ? param.name : 'arg';
    return `${name}${param.optional ? '?' : ''}: ${param.type.replace(/\bRow\b/gu, recordName)}`;
  }).join(', ');
  const returns = (fn.returns || 'unknown').replace(/\bRow\b/gu, recordName);
  return `async ${fn.function}(${params}): Promise<${returns}>`;
}

/** Role identity of an mdm adapter, or of the mdm target a tdm `read.mdmRecord` reads. */
export interface AdapterRole {
  roleTag: string;
  subtype?: string;
  /** L4 groups the runtime stores flat (`identification`, `base`, the subtype group). */
  groups?: readonly string[];
  /** Translator the read must call (`fromMdm`, or `fromMdmVeiculo` on a tdm adapter). */
  fromMdm?: string;
  /** Every `fromMdm<Target>` a tdm read may call. Absent on an mdm adapter. */
  readers?: readonly string[];
}

const FLAT_GROUPS = ['identification', 'base'];

/** Groups a field map flattens, plus `identification` and `base`. Nested module keys stay out. */
export function runtimeGroups(entries: readonly MdmFieldMapEntry[] | undefined): string[] {
  const groups = new Set<string>(FLAT_GROUPS);
  for (const entry of entries ?? []) {
    if (!entry.to.includes('.') && entry.from.includes('.')) groups.add(entry.from.split('.')[0]);
  }
  return [...groups];
}

/**
 * What `checkAdapterMethod` needs for an mdm method, or for a tdm `read.mdmRecord`.
 * Other tdm methods return `undefined` (they do not touch the facade shape).
 */
export function methodCheckContext(adapter: L1AdapterDef, fn: AdapterFunction): AdapterRole | undefined {
  if (adapter.data.family === 'mdm' && adapter.data.roleTag) {
    return {
      roleTag: adapter.data.roleTag,
      subtype: adapter.data.subtype,
      groups: runtimeGroups(adapter.data.fieldMap),
      fromMdm: 'fromMdm',
    };
  }
  if (fn.capability !== 'read.mdmRecord') return undefined;
  const targets = adapter.data.mdmTargets ?? [];
  if (targets.length === 0) return undefined;
  return {
    roleTag: targets[0].roleTag,
    subtype: targets[0].subtype,
    groups: runtimeGroups(targets.flatMap(target => target.fieldMap)),
    fromMdm: targets.length === 1 ? `fromMdm${targets[0].entityId}` : undefined,
    readers: targets.map(target => `fromMdm${target.entityId}`),
  };
}

/** Another function of the same adapter, used to require a derived field everywhere it is filled. */
export interface DerivedSibling {
  name: string;
  body: string;
  returns: string;
}

/** What the check needs besides the function entry. Both lists are optional. */
export interface AdapterMethodCheck {
  /**
   * Derived fields. A name (`leafName`) is the port form: any depth counts.
   * A path (`details.<ns>.leafName`) is the entity form: the read must assign it on that path.
   */
  derivedFields?: readonly string[];
  siblings?: readonly DerivedSibling[];
}

/** Leaf names of fields the port def marks `derived`. */
export function derivedLeafNames(portDefText: string): string[] {
  const names: string[] = [];
  const pattern = /"name"\s*:\s*"([^"]+)"/gu;
  const marks = [...portDefText.matchAll(pattern)];
  for (let index = 0; index < marks.length; index += 1) {
    const mark = marks[index];
    if (!mark || mark.index === undefined) continue;
    const next = marks[index + 1]?.index ?? portDefText.length;
    const chunk = portDefText.slice(mark.index, next);
    if (!/"derived"\s*:\s*true/u.test(chunk)) continue;
    const leaf = (mark[1] ?? '').split('.').pop() ?? '';
    if (leaf && !names.includes(leaf)) names.push(leaf);
  }
  return names;
}

/** Paths the entity def marks `derived` (`details.<ns>.<leaf>`). The port form stays in `derivedLeafNames`. */
export function derivedEntityPaths(entityDefText: string): string[] {
  const paths: string[] = [];
  for (const hit of entityDefText.matchAll(/"derived"\s*:\s*true/gu)) {
    const at = hit.index ?? 0;
    const open = entityDefText.lastIndexOf('{', at);
    const close = entityDefText.indexOf('}', at);
    if (open < 0 || close < 0) continue;
    const path = /"path"\s*:\s*"([^"]+)"/u.exec(entityDefText.slice(open, close + 1));
    const value = path?.[1] ?? '';
    if (value && !paths.includes(value)) paths.push(value);
  }
  return paths;
}

/** Problems found in one model answer. Empty means the method can be joined. */
export function checkAdapterMethod(
  source: string,
  fn: AdapterFunction,
  allowed: readonly string[],
  recordName = 'Row',
  role?: AdapterRole,
  extra?: AdapterMethodCheck,
): string[] {
  const problems: string[] = [];
  const raw = ts.createSourceFile('method.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  if (raw.statements.some(statement => ts.isImportDeclaration(statement)) || /\bimport\s*\(/u.test(source)) {
    problems.push('an import is not allowed in the method');
  }
  const file = ts.createSourceFile('host.ts', `class Host {\n${source}\n}`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const host = file.statements.find(ts.isClassDeclaration) ?? null;
  const method = host?.members.find(ts.isMethodDeclaration) ?? null;
  if (!host || host.members.length !== 1 || !method || !method.name || !ts.isIdentifier(method.name)) {
    problems.push('the answer must be one async method, with nothing else around it');
    return problems;
  }
  const head = printedHead(method);
  const expected = normalize(methodHead(fn, recordName));
  // A body accepted against `<Entity>Record` still matches after the prompt names the domain type. The prompt is not in the hash.
  const legacy = /Record$/u.test(recordName) ? expected : normalize(methodHead(fn, `${recordName}Record`));
  if (head !== expected && head !== legacy) problems.push(`signature is ${head || '(unreadable)'}; the port says ${expected}`);
  if (fn.capability === 'locate.byTag' && source.includes('PLATFORM_NO_TAG_NAMESPACE')) {
    problems.push('locate_byRole() takes no namespace; do not throw PLATFORM_NO_TAG_NAMESPACE');
  }
  const allowedSet = new Set(allowed);
  const writes = new Set(fn.writes ?? []);
  const writesDeclared = Array.isArray(fn.writes);
  const capabilityWrites = writesAllowedByCapability(fn.capability, fn.function);
  const groups = new Set(role?.groups ?? []);
  const readerNames = new Set(role?.readers ?? (role?.fromMdm ? [role.fromMdm] : []));
  const params = new Set(method.parameters.map(param => param.name.getText()));
  const callerRoleParams = fn.params.filter(param => param.name === 'roleTag' || param.name === 'roleTagMode').map(param => param.name);
  let filtersByRole = false;
  let usesEntityGet = false;
  let writesExisting = false;
  const passedRoleParams = new Set<string>();
  let usesGetMany = false;
  let usesFromMdm = false;
  let usesToDetails = false;
  let usesToPatch = false;
  let usesTablePatch = false;
  let usesRepoUpdate = false;
  let usesCreate = false;
  let usesUpdate = false;
  visit(method, node => {
    if (role && isMdmDoubleCast(node)) {
      problems.push('`as unknown as` on MDM details or a runtime result is refused; call this.fromMdm (the runtime details are flat)');
    }
    if (role && ts.isAsExpression(node) && node.type.getText() === 'any' && mdmCastSubject(node.expression)) {
      problems.push('`as any` on MDM details or a runtime result is refused; call this.fromMdm');
    }
    if (role && ts.isPropertyAccessExpression(node) && groups.has(node.name.text) && !recordSide(node, params)) {
      problems.push(`group key '${node.name.text}' is not a field of the runtime object; the runtime stores it flat. Use this.${role.fromMdm ?? 'fromMdm'} or this.toMdmDetails`);
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      problems.push('an import is not allowed in the method');
    }
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === 'Error') {
        problems.push('new Error( is refused; throw new AppError(code, message, statusCode) as in the runtime extract (statusCode defaults to 400)');
      }
      if (node.expression.text === 'AppError') {
        const args = node.arguments ?? [];
        const code = args[0];
        const status = args[2];
        if (args.length < 2 || args.length > 4 || !code || !ts.isStringLiteralLike(code)) {
          problems.push('new AppError( needs the extract signature: code, message, statusCode = 400, details?');
        } else if (status && ts.isNumericLiteral(status) && !APP_ERROR_STATUS.has(Number(status.text))) {
          problems.push(`new AppError( status ${status.text} is not an HTTP status`);
        } else if (ts.isStringLiteralLike(code) && code.text.startsWith('PLATFORM_')) {
          const statusCode = status && ts.isNumericLiteral(status) ? Number(status.text) : 400;
          if (statusCode !== 501) {
            problems.push(`AppError ${code.text} is a platform gap and throws 501, not ${statusCode}`);
          }
        }
      }
    }
    if (!ts.isCallExpression(node)) return;
    const qualified = callName(node.expression);
    if (role && (qualified === 'ctx.mdm.collection.listByType' || qualified === 'ctx.mdm.prospect.listByType')) {
      const typeText = literalProp(node.arguments?.[0], 'type');
      if (typeText !== role.roleTag) {
        problems.push(`listByType type ${typeText === null ? '(not a literal)' : `'${typeText}'`} is not the role tag ${role.roleTag}`);
      } else {
        filtersByRole = true;
      }
      if (role.subtype) {
        const subtypeText = literalProp(node.arguments?.[0], 'subtype');
        if (subtypeText !== role.subtype) {
          problems.push(`listByType subtype ${subtypeText === null ? '(not a literal)' : `'${subtypeText}'`} is not ${role.subtype}`);
        }
      }
    }
    const own = thisCallName(node.expression);
    if (own && readerNames.has(own)) usesFromMdm = true;
    if (own === 'toMdmDetails') usesToDetails = true;
    if (own === 'toMdmPatch' && passesReadRecord(node)) usesToPatch = true;
    if (own === 'tablePatch' && (passesReadRecord(node) || (fn.capability === 'transition' && passesStatePatch(node)))) usesTablePatch = true;
    if (!qualified) return;
    if (role && qualified.startsWith('ctx.mdm.')) refuseGroupLiteral(node.arguments[0], groups, problems);
    if (qualified === 'ctx.mdm.entity.get') usesEntityGet = true;
    if (qualified === 'ctx.mdm.collection.getMany') usesGetMany = true;
    if (qualified === 'ctx.mdm.entity.create') usesCreate = true;
    if (qualified === 'ctx.mdm.entity.update') usesUpdate = true;
    if (qualified === 'repo.update') usesRepoUpdate = true;
    if (qualified === 'ctx.mdm.entity.update' || qualified === 'ctx.mdm.entity.inactivate') writesExisting = true;
    if (qualified.startsWith('ctx.mdm.')) {
      for (const name of objectArgNames(node.arguments[0])) passedRoleParams.add(name);
      refuseOptionalParamKeys(node.arguments[0], fn.params, problems);
    }
    if (!qualified.startsWith('repo.') && !qualified.startsWith('ctx.')) return;
    if (!allowedSet.has(qualified)) {
      problems.push(`call ${qualified} is not in the runtime extract`);
      return;
    }
    const methodName = qualified.slice(qualified.lastIndexOf('.') + 1);
    if (!WRITE_METHODS.has(methodName)) return;
    if (capabilityWrites === 'read' || !capabilityWrites.includes(qualified)) {
      problems.push(`call ${qualified} is not a write ${fn.capability} allows`);
      return;
    }
    if (!writesDeclared) return;
    const fields = writtenFields(node.arguments[0]);
    if (fields.hidden) problems.push(`call ${qualified} spreads a value, so the written fields are not visible`);
    for (const field of fields.names) {
      const roleMark = field === 'roleTag' && [...writes].some(item => item.startsWith('roleTag:'));
      if (roleMark) continue;
      if (!writes.has(field) && ![...writes].some(item => field.startsWith(`${item}.`) || item.startsWith(`${field}.`))) {
        problems.push(`call ${qualified} sets ${field}, which is not in writes`);
      }
    }
  });
  // A body that reads nothing (it only throws an AppError, as for a capability the runtime does not have) has nothing to filter.
  let readsAnything = false;
  visit(method, node => {
    if (!ts.isCallExpression(node)) return;
    const called = callName(node.expression);
    if (called && (called.startsWith('repo.') || called.startsWith('ctx.')) && !WRITE_METHODS.has(called.slice(called.lastIndexOf('.') + 1))) readsAnything = true;
  });
  if (writesTagsIncludes(method)) {
    const helper = role ? roleHelperNames(role).has[0] ?? 'hasRole' : 'hasRole';
    const assertName = role ? roleHelperNames(role).assert[0] ?? 'assertRole' : 'assertRole';
    problems.push(`do not write tags.includes(; call this.${helper} and return null on a read, or this.${assertName} before a write`);
  }
  if (role) {
    const helpers = roleHelperNames(role);
    const isMdmRead = readsAnything && (fn.capability === 'read.byId' || fn.capability === 'read.mdmRecord' || fn.capability.startsWith('locate.'));
    if (callerRoleParams.length > 0) {
      const missingParams = callerRoleParams.filter(name => !passedRoleParams.has(name));
      if (readsAnything && missingParams.length > 0) {
        problems.push(`pass ${missingParams.join(' and ')} through to the runtime; they are the caller's filter`);
      }
      if (mentionsRoleTags(source, role.roleTag)) {
        problems.push(`do not filter by the entity role tag ${role.roleTag}; the caller passes roleTag and roleTagMode`);
      }
    } else if (isMdmRead && !filtersByRole && !callsThis(method, helpers.has)) {
      problems.push(`the method does not filter by role tag ${role.roleTag}; call this.${helpers.has[0] ?? 'hasRole'} and return null, or leave the record out of the list`);
    }
    if (writesExisting && !helperBeforeWrite(method.getText(), helpers.assert)) {
      problems.push(`a write to an existing record must call this.${helpers.assert[0] ?? 'assertRole'} before ctx.mdm.entity.update or ctx.mdm.entity.inactivate; it throws NOT_FOUND 404. attachRole adds the role and does not need that check`);
    }
    if (isMdmRead && usesGetMany && callerRoleParams.length === 0 && !callsThis(method, helpers.has)) {
      problems.push(`call this.${helpers.has[0] ?? 'hasRole'} and return null when the record does not carry the role`);
    }
    if (isMdmRead && usesEntityGet) {
      problems.push('ctx.mdm.entity.get throws 404 when the record is missing; read with ctx.mdm.collection.getMany({ mdmIds: [id] }) and take the first item or null');
    }
    const mayMiss = readsAnything && (fn.capability === 'read.byId' || fn.capability === 'read.mdmRecord');
    if (mayMiss && !usesGetMany) {
      problems.push('a read that may miss the record uses ctx.mdm.collection.getMany({ mdmIds: [id] }) and the first item, or null');
    }
    if (isMdmRead && !usesFromMdm) {
      const name = role.fromMdm ?? role.readers?.[0] ?? 'fromMdm';
      problems.push(`map the runtime result with this.${name}(result); do not build the record by hand`);
    }
    if (usesCreate && !usesToDetails) {
      problems.push('pass details through this.toMdmDetails(input); do not build the flat runtime object, or a group key, by hand');
    }
    if (usesUpdate && !usesToPatch) {
      problems.push('pass the patch through this.toMdmPatch(patch, read), where read is the record just read; do not build the flat runtime object, or a group key, by hand');
    }
  }
  if (isVersionedWrite(fn) && usesRepoUpdate && !usesTablePatch) {
    problems.push('pass the patch through this.tablePatch(existing, patch), where existing is the record just read; a details leaf that is null is removed, an absent details leaf stays stored, and a top-level null is written as null');
  }
  if (writesById(fn)) {
    const repoWhere = repoWhereProblems(method, isVersionedWrite(fn));
    problems.push(...repoWhere);
    if (!/NOT_FOUND/u.test(source) || !/\b404\b/u.test(source)) {
      problems.push('a missing id throws new AppError(\'NOT_FOUND\', …, 404) before the write');
    }
  }
  const derived = extra?.derivedFields ?? [];
  // d1_473 s4l-b: the rule is about reads. A write returns what the runtime returned and is not asked for the derived field.
  if (derived.length > 0 && returnsRecord(fn.returns) && /^(?:read|locate)\./u.test(fn.capability)) {
    const bare = derived.filter(field => !field.includes('.'));
    const paths = derived.filter(field => field.includes('.'));
    if (bare.length > 0) {
      const mine = new Set(filledDerivedLeaves(source, bare));
      for (const sibling of extra?.siblings ?? []) {
        if (sibling.name === fn.function || !returnsRecord(sibling.returns)) continue;
        for (const leaf of filledDerivedLeaves(sibling.body, bare)) {
          if (!mine.has(leaf)) {
            problems.push(`derived field ${leaf} is filled by ${sibling.name} from a platform call; this function returns the record and must fill it the same way`);
          }
        }
      }
    }
    if (paths.length > 0) {
      const leaves = [...new Set(paths.map(field => field.split('.').pop() ?? '').filter(Boolean))];
      const minePaths = new Set(filledDerivedPaths(source, leaves));
      for (const wanted of paths) {
        const leaf = wanted.split('.').pop() ?? '';
        if (!leaf) continue;
        const filledHere = [...minePaths].some(path => path === leaf || path.endsWith(`.${leaf}`));
        // d1_561 s2: the top of the record is right only where this function's own return declares the leaf there.
        const atPath = minePaths.has(wanted) || (minePaths.has(leaf) && declaresAtTop(fn.returns, leaf));
        if (filledHere && !atPath) {
          problems.push(`derived field ${leaf} must be at ${wanted} of the returned record, not at the top`);
          continue;
        }
        if (filledHere) continue;
        for (const sibling of extra?.siblings ?? []) {
          if (sibling.name === fn.function || !returnsRecord(sibling.returns)) continue;
          if (!filledDerivedLeaves(sibling.body, [leaf]).includes(leaf)) continue;
          problems.push(`derived field ${leaf} is filled by ${sibling.name} from a platform call; this function returns the record and must fill it the same way`);
        }
      }
    }
  }
  return problems;
}

function returnsRecord(returns: string): boolean {
  if (/\b(?:[A-Za-z0-9]+Record|Row)\b/u.test(returns)) return true;
  // A stage port returns the domain type (`Ticket | null`), not `<Entity>Record`.
  const stripped = returns.replace(/\b(?:string|number|boolean|bigint|void|null|undefined|unknown|any|never|Date|Record|Partial|Promise|Array|Readonly)\b/gu, ' ');
  return /\b[A-Z][A-Za-z0-9]*\b/u.test(stripped);
}

/** `fromMdm` → `hasRole`; `fromMdmVeiculo` → `hasRoleVeiculo`. An mdm adapter has no suffix. */
function roleHelperNames(role: AdapterRole): { has: string[]; assert: string[] } {
  const readers = role.readers ?? (role.fromMdm ? [role.fromMdm] : ['fromMdm']);
  return {
    has: readers.map(name => name.replace(/^fromMdm/u, 'hasRole')),
    assert: readers.map(name => name.replace(/^fromMdm/u, 'assertRole')),
  };
}

function writesTagsIncludes(method: ts.MethodDeclaration): boolean {
  let found = false;
  visit(method, node => {
    if (!ts.isCallExpression(node)) return;
    const callee = node.expression;
    if (!ts.isPropertyAccessExpression(callee) && !ts.isPropertyAccessChain(callee)) return;
    if (callee.name.text !== 'includes') return;
    const receiver = callee.expression.getText();
    if (receiver === 'tags' || receiver.includes('tags')) found = true;
  });
  return found;
}

function callsThis(method: ts.MethodDeclaration, names: readonly string[]): boolean {
  const wanted = new Set(names);
  let found = false;
  visit(method, node => {
    if (!ts.isCallExpression(node)) return;
    const own = thisCallName(node.expression);
    if (own && wanted.has(own)) found = true;
  });
  return found;
}

function helperBeforeWrite(text: string, names: readonly string[]): boolean {
  const writes = ['ctx.mdm.entity.update', 'ctx.mdm.entity.inactivate']
    .map(name => text.indexOf(name))
    .filter(index => index >= 0);
  if (writes.length === 0) return true;
  const calls = names.map(name => text.indexOf(`this.${name}`)).filter(index => index >= 0);
  if (calls.length === 0) return false;
  return Math.min(...calls) < Math.min(...writes);
}


function isMdmDoubleCast(node: ts.Node): boolean {
  if (!ts.isAsExpression(node) || node.type.getText() === 'unknown') return false;
  if (!ts.isAsExpression(node.expression)) return false;
  if (node.expression.type.getText().replace(/\s+/gu, '') !== 'unknown') return false;
  return mdmCastSubject(node.expression.expression);
}

/** The cast hides MDM `details` or a runtime result. A cast of a port argument stays out. */
function mdmCastSubject(expression: ts.Expression): boolean {
  const text = expression.getText();
  return /\.details\b/u.test(text) || /\bctx\.mdm\b/u.test(text) || /Record\b/u.test(text) || text === 'found' || text === 'result' || text === 'read';
}

function recordSide(node: ts.PropertyAccessExpression, params: ReadonlySet<string>): boolean {
  let current: ts.Expression = node;
  while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current) || ts.isParenthesizedExpression(current) || ts.isNonNullExpression(current)) {
    current = current.expression;
  }
  if (current.kind === ts.SyntaxKind.ThisKeyword) return true;
  return ts.isIdentifier(current) && params.has(current.text);
}

function thisCallName(expression: ts.Expression): string | null {
  if (!ts.isPropertyAccessExpression(expression)) return null;
  if (expression.expression.kind !== ts.SyntaxKind.ThisKeyword) return null;
  return expression.name.text;
}

function refuseGroupLiteral(argument: ts.Expression | undefined, groups: ReadonlySet<string>, problems: string[]): void {
  if (!argument || !ts.isObjectLiteralExpression(argument)) return;
  for (const prop of argument.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const key = prop.name && ts.isIdentifier(prop.name) ? prop.name.text : prop.name?.getText().replace(/['"]/gu, '') ?? '';
    if (groups.has(key)) {
      problems.push(`group key '${key}' passed to ctx.mdm is refused; the runtime stores it flat. Call this.toMdmDetails or this.toMdmPatch`);
    }
    if (ts.isObjectLiteralExpression(prop.initializer)) refuseGroupLiteral(prop.initializer, groups, problems);
  }
}

/** `listByType` already filters `tags` by `type`. A get must name the role tag and read `.tags`. */
function objectArgNames(argument: ts.Expression | undefined): string[] {
  if (!argument || !ts.isObjectLiteralExpression(argument)) return [];
  const names: string[] = [];
  for (const prop of argument.properties) {
    if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop)) {
      names.push(prop.name.getText());
    }
    const spreadName = conditionalSpreadName(prop);
    if (spreadName) names.push(spreadName);
  }
  return names;
}

/**
 * A present key whose value is `undefined` fails the runtime (`Object.hasOwn`).
 * Shorthand and `key: key` of an optional parameter are refused. A calculated
 * value, a required parameter, and `...(x !== undefined ? { x } : {})` stay.
 */
function refuseOptionalParamKeys(argument: ts.Expression | undefined, params: AdapterFunction['params'], problems: string[]): void {
  const optional = new Set(params.filter(param => param.optional).map(param => param.name));
  if (optional.size === 0 || !argument) return;
  const seen = new Set<string>();
  const visitLiteral = (literal: ts.ObjectLiteralExpression): void => {
    for (const prop of literal.properties) {
      if (conditionalSpreadName(prop)) continue;
      if (ts.isSpreadAssignment(prop)) continue;
      const key = prop.name?.getText() ?? '';
      if (!optional.has(key) || seen.has(key)) {
        if (ts.isPropertyAssignment(prop) && ts.isObjectLiteralExpression(prop.initializer)) visitLiteral(prop.initializer);
        continue;
      }
      const direct = ts.isShorthandPropertyAssignment(prop)
        || (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.initializer) && prop.initializer.text === key);
      if (direct) {
        seen.add(key);
        problems.push(`optional parameter ${key} is a present key of a ctx.mdm argument; the runtime refuses a present key whose value is undefined. Write ...(${key} !== undefined ? { ${key} } : {})`);
        continue;
      }
      if (ts.isPropertyAssignment(prop) && ts.isObjectLiteralExpression(prop.initializer)) visitLiteral(prop.initializer);
    }
  };
  if (ts.isObjectLiteralExpression(argument)) visitLiteral(argument);
}

/** `...(name !== undefined ? { name } : {})` — the key is absent when the value is undefined. */
function conditionalSpreadName(prop: ts.ObjectLiteralElementLike): string | null {
  if (!ts.isSpreadAssignment(prop)) return null;
  let expression: ts.Expression = prop.expression;
  while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
  if (!ts.isConditionalExpression(expression)) return null;
  const test = expression.condition;
  if (!ts.isBinaryExpression(test) || test.operatorToken.kind !== ts.SyntaxKind.ExclamationEqualsEqualsToken) return null;
  const rightIsUndefined = test.right.kind === ts.SyntaxKind.UndefinedKeyword || (ts.isIdentifier(test.right) && test.right.text === 'undefined');
  if (!ts.isIdentifier(test.left) || !rightIsUndefined) return null;
  const name = test.left.text;
  const whenTrue = expression.whenTrue;
  if (!ts.isObjectLiteralExpression(whenTrue)) return null;
  const only = whenTrue.properties.length === 1 ? whenTrue.properties[0] : undefined;
  if (!only || !ts.isShorthandPropertyAssignment(only) || only.name.text !== name) return null;
  return name;
}

function mentionsRoleTags(source: string, roleTag: string): boolean {
  const named = source.includes(`'${roleTag}'`) || source.includes(`"${roleTag}"`);
  return named && /\.tags\b/u.test(source);
}

function literalProp(argument: ts.Expression | undefined, name: string): string | null {
  if (!argument || !ts.isObjectLiteralExpression(argument)) return null;
  for (const prop of argument.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const key = ts.isIdentifier(prop.name) ? prop.name.text : prop.name.getText().replace(/['"]/gu, '');
    if (key !== name) continue;
    return ts.isStringLiteralLike(prop.initializer) ? prop.initializer.text : null;
  }
  return null;
}

export interface JoinedMethod {
  name: string;
  /** First line of the method in the joined file, 1-based. */
  startLine: number;
  /** Last line of the method in the joined file, 1-based. */
  endLine: number;
}

export type JoinResult = { source: string; methods: JoinedMethod[] } | { missing: string[] };

/** The method declaration of `name` in an adapter file, with the class indent removed. */
export function methodSource(fileText: string, name: string): string | null {
  const source = ts.createSourceFile('adapter.ts', fileText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let text: string | null = null;
  const visit = (node: ts.Node): void => {
    if (text) return;
    if (ts.isMethodDeclaration(node) && node.name && ts.isIdentifier(node.name) && node.name.text === name && node.body) {
      const raw = node.getText(source);
      const lines = raw.split('\n');
      // The first line may start at the `async` token, while the body keeps the file indent.
      const indents = lines.slice(1).filter(line => line.trim()).map(line => /^ */u.exec(line)?.[0].length ?? 0);
      const min = indents.length ? Math.min(...indents) : 0;
      text = lines.map((line, index) => {
        if (index === 0) return line.trimStart();
        return line.startsWith(' '.repeat(min)) ? line.slice(min) : line.trimStart();
      }).join('\n');
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return text;
}

/** The method whose body contains `line`, or null when the line is the header or an import. */
export function methodAtLine(methods: readonly JoinedMethod[], line: number): string | null {
  const found = methods.find(method => line >= method.startLine && line <= method.endLine);
  return found ? found.name : null;
}

/**
 * d1_559. Role, contacts and end of a relationship of a role adapter: the code writes the method, no model.
 * The platform does not refuse a second `attachRole` (it replaces the module block) nor a second `link` (it duplicates
 * the relationship), and it does not write the contact summary, so those three rules live in the method.
 */
export function isCodeWritten(adapter: L1AdapterDef, fn: AdapterFunction): boolean {
  const data = adapter.data;
  if (data.family !== 'mdm' || !data.roleTag || !data.fieldMap || !data.subtype) return false;
  return fn.function === ASSIGN_ROLE_FUNCTION || fn.capability === 'link.contact' || fn.capability === 'unlink'
    || isLoginRead(adapter, fn);
}

/** The reads of a role that return the record. */
const ROLE_READS: ReadonlySet<string> = new Set(['read.byId', 'locate.byName', 'locate.byTag']);

/**
 * d1_563. A role read of an entity whose derived login e-mail sits inside the module block: there is no decision in it, so the code writes it.
 * The def says that shape on `locate.users`: its items add `loginEmail` only when the L4 declares it derived inside `details.<module>`.
 */
function isLoginRead(adapter: L1AdapterDef, fn: AdapterFunction): boolean {
  return ROLE_READS.has(fn.capability)
    && adapter.data.functions.some(item => item.capability === 'locate.users' && /\bloginEmail\?:/u.test(item.returns));
}

export function codeMethod(adapter: L1AdapterDef, fn: AdapterFunction, recordName: string): string | null {
  if (!isCodeWritten(adapter, fn)) return null;
  if (isLoginRead(adapter, fn)) return loginReadMethod(adapter, fn, recordName);
  // By name, before `link.contact`: both have that capability.
  if (fn.function === LIST_CONTACTS_FUNCTION) return listContactsMethod(adapter, fn, recordName);
  const [first, second, third] = fn.params.map(param => param.name);
  if (!first || !second) throw new Error(`agentMaterializeL1: ${adapter.artifactId}.${fn.function} needs two params`);
  const head = `${methodHead(fn, recordName)} {`;
  const read = `  const read = await this.ctx.mdm.entity.get({ mdmId: ${first} });`;
  if (fn.function === ASSIGN_ROLE_FUNCTION) {
    return [
      head,
      read,
      `  if (this.hasRole(read)) throw new AppError('ALREADY_REGISTERED', 'the record already carries the role tag', 409);`,
      `  await this.ctx.mdm.entity.attachRole(${first}, ${quote(adapter.data.roleTag ?? '')}, ${second});`,
      ...returnRecord(adapter, first),
      '}',
    ].join('\n');
  }
  if (fn.capability === 'link.contact') {
    if (!third) throw new Error(`agentMaterializeL1: ${adapter.artifactId}.${fn.function} has no contact type param`);
    return [
      head,
      read,
      '  this.assertRole(read);',
      `  const type = ${third} ?? 'Phone';`,
      `  const channel = await this.ctx.mdm.entity.findByContact(type, ${second})`,
      `    ?? await this.ctx.mdm.entity.create({ details: { subtype: 'ContactChannel', name: ${second}, contactType: type, value: ${second} } });`,
      `  const related = await this.ctx.mdm.collection.relatedOfMany({ mdmIds: [${first}], type: 'HasContact' });`,
      `  if (!(related[${first}] ?? []).some(ref => ref.direction === 'from' && ref.mdmId === channel.mdmId)) {`,
      `    await this.ctx.mdm.entity.link({ fromId: ${first}, toId: channel.mdmId, type: 'HasContact' });`,
      '  }',
      '  // A link raises the version of the record: the summary starts from the list read again.',
      `  const current = await this.ctx.mdm.entity.get({ mdmId: ${first} });`,
      '  const contacts = current.details.contacts ?? [];',
      `  if (!contacts.some(item => item.mdmId === channel.mdmId && item.title === ${second})) {`,
      '    await this.ctx.mdm.entity.update({',
      `      mdmId: ${first},`,
      '      expectedVersion: current.version,',
      `      patch: { contacts: [...contacts.filter(item => item.mdmId !== channel.mdmId), { mdmId: channel.mdmId, title: ${second} }] },`,
      '    });',
      '  }',
      ...returnRecord(adapter, first),
      '}',
    ].join('\n');
  }
  return [
    head,
    read,
    '  this.assertRole(read);',
    `  const related = await this.ctx.mdm.collection.relatedOfMany({ mdmIds: [${first}] });`,
    `  for (const ref of related[${first}] ?? []) {`,
    `    if (ref.mdmId === ${second}) await this.ctx.mdm.entity.unlink({ relationshipId: ref.relationshipId });`,
    '  }',
    `  const current = await this.ctx.mdm.entity.get({ mdmId: ${first} });`,
    '  const contacts = current.details.contacts ?? [];',
    `  if (contacts.some(item => item.mdmId === ${second})) {`,
    '    await this.ctx.mdm.entity.update({',
    `      mdmId: ${first},`,
    '      expectedVersion: current.version,',
    `      patch: { contacts: contacts.filter(item => item.mdmId !== ${second}) },`,
    '    });',
    '  }',
    '}',
  ].join('\n');
}

/** Only records that carry the role are returned, each through `withLogin`. A list walks every page. */
function loginReadMethod(adapter: L1AdapterDef, fn: AdapterFunction, recordName: string): string {
  const head = `${methodHead(fn, recordName)} {`;
  const param = fn.params[0]?.name;
  if (fn.capability !== 'locate.byTag' && !param) throw new Error(`agentMaterializeL1: ${adapter.artifactId}.${fn.function} needs one param`);
  if (fn.capability === 'read.byId') {
    return [
      head,
      `  const reads = await this.ctx.mdm.collection.getMany({ mdmIds: [${param}] });`,
      '  const read = reads[0] ?? null;',
      '  if (!read || !this.hasRole(read)) return null;',
      '  return this.withLogin(read);',
      '}',
    ].join('\n');
  }
  const role = quote(adapter.data.roleTag ?? '');
  const byName = fn.capability === 'locate.byName' ? `, name: ${param}` : '';
  return [
    head,
    `  const found: ${recordName}[] = [];`,
    '  for (let page = 1; ; page += 1) {',
    `    const listed = await this.ctx.mdm.collection.listByType({ type: ${role}, subtype: ${quote(adapter.data.subtype ?? '')}, tags: [${role}]${byName}, page });`,
    '    const reads = listed.items.length ? await this.ctx.mdm.collection.getMany({ mdmIds: listed.items.map(item => item.mdmId) }) : [];',
    '    for (const read of reads) if (this.hasRole(read)) found.push(await this.withLogin(read));',
    '    if (listed.items.length === 0 || listed.page * listed.pageSize >= listed.total) return found;',
    '  }',
    '}',
  ].join('\n');
}

/** The record with the login e-mail read from the platform, inside the module block. A record with no block is returned as it is. */
function emitWithLogin(entity: string, moduleName: string): string {
  return [
    `private async withLogin(read: MdmEntityReadResult): Promise<${rowTypeName(entity, false)}> {`,
    '  const record = this.fromMdm(read);',
    `  const block = record.details.${moduleName};`,
    '  if (block === undefined) return record;',
    '  const loginEmail = (await this.ctx.mdm.identity.getLoginEmail(read.mdmId)) ?? undefined;',
    `  return { ...record, details: { ...record.details, ${moduleName}: { ...block, loginEmail } } };`,
    '}',
  ].join('\n');
}

/** The active contacts each record owns, one row per owner and channel, with one call for the whole list. */
function listContactsMethod(adapter: L1AdapterDef, fn: AdapterFunction, recordName: string): string {
  const ids = fn.params[0]?.name;
  if (!ids) throw new Error(`agentMaterializeL1: ${adapter.artifactId}.${fn.function} needs the ids param`);
  // The platform record types `contactType` as a string; the port names its options, so the method checks them.
  const options = /contactType: ([^;}]+)/u.exec(fn.returns)?.[1]?.split('|').map(option => option.trim()).join(', ');
  if (!options) throw new Error(`agentMaterializeL1: ${adapter.artifactId}.${fn.function} returns no contact type`);
  return [
    `${methodHead(fn, recordName)} {`,
    `  const types = [${options}] as const;`,
    `  const related = await this.ctx.mdm.collection.relatedOfMany({ mdmIds: ${ids}, type: 'HasContact' });`,
    '  // `from` is the owner side. A relationship the platform holds twice gives one row.',
    '  const owned = Object.entries(related).flatMap(([ownerId, refs]) =>',
    `    [...new Set(refs.filter(ref => ref.direction === 'from').map(ref => ref.mdmId))].map(mdmId => ({ ownerId, mdmId })));`,
    '  const reads = await this.ctx.mdm.collection.getMany({ mdmIds: owned.map(item => item.mdmId) });',
    '  const channels = new Map(reads.map(read => [read.mdmId, read.details]));',
    '  return owned.flatMap(({ ownerId, mdmId }) => {',
    '    const channel = channels.get(mdmId);',
    `    if (channel?.subtype !== 'ContactChannel') return [];`,
    `    const contactType = types.find(option => option === channel.contactType) ?? this.missing('contactType');`,
    `    return [{ ownerId, mdmId, contactType, value: channel.value ?? this.missing('value') }];`,
    '  });',
    '}',
  ].join('\n');
}

/** The record as `read_byId` returns it, derived fields included. An adapter without that function maps the read. */
function returnRecord(adapter: L1AdapterDef, id: string): string[] {
  const byId = adapter.data.functions.find(item => item.capability === 'read.byId');
  if (!byId) return [`  return this.fromMdm(await this.ctx.mdm.entity.get({ mdmId: ${id} }));`];
  return [
    `  const record = await this.${byId.function}(${id});`,
    `  if (!record) throw new AppError('NOT_FOUND', 'the record does not carry the role tag', 404);`,
    '  return record;',
  ];
}

/**
 * Joins accepted method bodies into one adapter file. A code-written function needs no body and ignores one.
 * A missing function returns the missing names and no source.
 * The same def and the same bodies always return the same text.
 */
export function joinAdapter(
  adapter: L1AdapterDef,
  bodies: ReadonlyMap<string, string>,
  project: number,
  /** Port `.ts` by entity id. The translator fills record fields the field map does not write. */
  portSources: ReadonlyMap<string, string> = new Map(),
  /** Domain entity `.ts` by entity id, when the port no longer declares `<Entity>Record`. */
  entitySources: ReadonlyMap<string, string> = new Map(),
  /** Folder of the adapter `.defs.ts` (`<module>/layer_1_external/persistence` or the relative folder). */
  defFolder?: string,
): JoinResult {
  const missing = adapter.data.functions.filter(fn => !bodies.has(fn.function) && !isCodeWritten(adapter, fn)).map(fn => fn.function);
  if (missing.length > 0) return { missing };
  const entity = adapter.data.entityId;
  const domain = usesDomainEntityTypes(entity, portSources);
  const record = rowTypeName(entity, domain);
  const typeName = record;
  const folder = `${adapter.moduleName}/${adapterRelFolder(adapter.moduleName, defFolder)}`;
  const rendered = adapter.data.functions.map(fn => codeMethod(adapter, fn, record) ?? bodies.get(fn.function) ?? '');
  const translators = translatorMethods(adapter, portSources, entitySources);
  const shown = domain ? rendered.map(dropRecordSuffix) : rendered;
  const shownTranslators = domain ? translators.map(dropRecordSuffix) : translators;
  const usesAppError = translators.length > 0 || rendered.some(body => /\bAppError\b/u.test(body));
  const blob = `${adapter.data.functions.map(fn => methodHead(fn, record)).join(' ')} ${rendered.join(' ')} ${translators.join(' ')}`;
  const foreign = [...new Set([...blob.matchAll(/\b([A-Z][A-Za-z0-9]*Record)\b/gu)].map(match => match[1]))]
    .filter(name => name !== record);
  const portName = adapter.artifactId.replace(/Adapter$/u, 'Port');
  const lines = [
    `/// <mls fileReference="_${project}_/l1/${folder}/${adapter.artifactId}.ts" enhancement="_blank"/>`,
    ...adapterTypeImports(project, adapter.moduleName, portName, entity, foreign, domain),
  ];
  if (adapter.data.binding.kind === 'table') {
    lines.push(`import type { ITableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';`);
    lines.push(contextImport(usesAppError));
    if (translators.some(method => method.includes('MdmEntityReadResult'))) {
      lines.push(`import type { MdmEntityReadResult } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';`);
    }
    lines.push(`import { tableDefinition } from '/_${project}_/l1/${adapter.moduleName}/layer_1_external/persistence/${adapter.data.binding.artifactId}.js';`);
    lines.push('');
    pushUnavailableStatus(lines, shown);
    lines.push(`export class ${entity}Adapter implements ${entity}Port {`);
    lines.push('  readonly table = tableDefinition;');
    lines.push('');
    lines.push(`  constructor(private readonly repo: ITableRepository<${typeName}>, private readonly ctx: RequestContext) {}`);
  } else {
    lines.push(contextImport(usesAppError));
    lines.push(`import type { MdmEntityCreateDetails, MdmEntityReadResult } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';`);
    lines.push('');
    pushUnavailableStatus(lines, shown);
    lines.push(`export class ${entity}Adapter implements ${entity}Port {`);
    lines.push(`  constructor(private readonly ctx: RequestContext) {}`);
  }
  lines.push('');
  const methods: JoinedMethod[] = [];
  for (const method of shownTranslators) {
    const body = indent(method);
    const startLine = joinedLineCount(lines) + 1;
    lines.push(body, '');
    methods.push({ name: methodName(method), startLine, endLine: startLine + body.split('\n').length - 1 });
  }
  for (const fn of adapter.data.functions) {
    const body = indent(shown[adapter.data.functions.indexOf(fn)] ?? '');
    const startLine = joinedLineCount(lines) + 1;
    lines.push(body, '');
    methods.push({ name: fn.function, startLine, endLine: startLine + body.split('\n').length - 1 });
  }
  // After the model methods. A helper in front of them occupies the first method line, and a compile
  // error there is reported as a translator defect, which stops the repair waves.
  if (adapter.data.binding.kind === 'table') {
    const patch = emitTablePatch(adapter.data.entityId);
    const body = indent(domain ? dropRecordSuffix(patch) : patch);
    const startLine = joinedLineCount(lines) + 1;
    lines.push(body, '');
    methods.push({ name: 'tablePatch', startLine, endLine: startLine + body.split('\n').length - 1 });
  }
  lines.push('}', '');
  return { source: lines.join('\n'), methods };
}

/** `501` is `REFUSALS.unavailable`, the status a route page names `STATUS.unavailable`. */
function pushUnavailableStatus(lines: string[], bodies: readonly string[]): void {
  if (!bodies.some(body => body.includes('STATUS.unavailable'))) return;
  lines.push('const STATUS = { unavailable: 501 } as const;', '');
}

/** A stage port names the domain type. An older port still exports `<Entity>Record`. */
function usesDomainEntityTypes(entity: string, portSources: ReadonlyMap<string, string>): boolean {
  const source = portSources.get(entity);
  if (!source) return false;
  return !source.includes(`export interface ${entity}Record`);
}

/** `TicketRecord` becomes `Ticket`. A bare `Record<…>` stays. */
function dropRecordSuffix(text: string): string {
  return text.replace(/\b([A-Z][A-Za-z0-9]*)Record\b/gu, '$1');
}

function adapterTypeImports(
  project: number,
  moduleName: string,
  portName: string,
  entity: string,
  foreign: readonly string[],
  domain: boolean,
): string[] {
  const port = `import type { ${domain ? portName : `${portName}, ${entity}Record`} } from '/_${project}_/l1/${moduleName}/layer_2_application/ports/${entity}Port.js';`;
  if (!domain) {
    return [
      port,
      ...foreign.map(name => `import type { ${name} } from '/_${project}_/l1/${moduleName}/layer_2_application/ports/${name.slice(0, -'Record'.length)}Port.js';`),
    ];
  }
  const names = [...new Set([entity, ...foreign.map(name => name.slice(0, -'Record'.length))])].sort();
  return [
    port,
    ...names.map(name => `import type { ${name} } from '/_${project}_/l1/${moduleName}/layer_3_domain/entities/${name}.js';`),
  ];
}

/** Lines already occupied by `parts.join('\\n')`. The next part starts on this plus one. */
function joinedLineCount(parts: readonly string[]): number {
  return parts.reduce((count, part) => count + part.split('\n').length, 0);
}

function extractTdm(sources: { rel: string; text: string }[]): RuntimeSignatures {
  const runtime = sources[0];
  const contracts = sources[1];
  const controller = sources[2];
  const runtimeFile = parse(runtime.rel, runtime.text);
  const contractFile = parse(contracts.rel, contracts.text);
  const controllerFile = parse(controller.rel, controller.text);
  const keep = new Set(['IFindManyInput', 'ITableRepository', 'IModuleDataRuntime', 'TableDefinition', 'TableColumnDefinition', 'TableIndexDefinition']);
  const chunks = [
    ...printedTypes(runtimeFile, keep),
    ...printedTypes(contractFile, keep),
    appErrorText(controllerFile),
  ];
  const repo = runtimeFile.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === 'ITableRepository');
  const allowed = repo && ts.isInterfaceDeclaration(repo)
    ? repo.members.flatMap(member => ts.isMethodSignature(member) && member.name ? [`repo.${member.name.getText()}`] : [])
    : [];
  return { family: 'tdm', files: RUNTIME_SIGNATURE_FILES.tdm, text: chunks.join('\n\n'), allowed };
}

function extractMdm(sources: { rel: string; text: string }[]): RuntimeSignatures {
  const facade = parse(sources[0].rel, sources[0].text);
  const contracts = parse(sources[1].rel, sources[1].text);
  const classes = new Map<string, ts.ClassDeclaration>();
  for (const node of facade.statements) {
    if (ts.isClassDeclaration(node) && node.name) classes.set(node.name.text, node);
  }
  const facadeInterface = facade.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === 'MdmFacade');
  const allowed: string[] = [];
  const classText: string[] = [];
  if (facadeInterface && ts.isInterfaceDeclaration(facadeInterface)) {
    for (const member of facadeInterface.members) {
      if (!ts.isPropertySignature(member) || !member.name || !member.type) continue;
      const prop = member.name.getText();
      const className = member.type.getText();
      const found = classes.get(className);
      if (!found) continue;
      classText.push(printClass(found));
      for (const item of found.members) {
        if (!ts.isMethodDeclaration(item) || !item.name) continue;
        if (item.modifiers?.some(mod => mod.kind === ts.SyntaxKind.PrivateKeyword || mod.kind === ts.SyntaxKind.ProtectedKeyword)) continue;
        allowed.push(`ctx.mdm.${prop}.${item.name.getText()}`);
      }
    }
  }
  const ctx = contracts.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === 'RequestContext');
  const ctxText = ctx ? ctx.getText() : '';
  const inputs = printedTypes(facade, null);
  return {
    family: 'mdm',
    files: RUNTIME_SIGNATURE_FILES.mdm,
    text: [ctxText, appErrorText(contracts), ...inputs, ...classText].filter(Boolean).join('\n\n'),
    allowed,
  };
}

function methodName(method: string): string {
  const match = /(?:async )?([A-Za-z0-9_]+)\(/u.exec(method);
  return match?.[1] ?? 'translator';
}

function shapeOf(entity: string, ports: ReadonlyMap<string, string>, entities: ReadonlyMap<string, string>): string {
  return entities.get(entity) || ports.get(entity) || '';
}

function translatorMethods(adapter: L1AdapterDef, ports: ReadonlyMap<string, string>, entities: ReadonlyMap<string, string> = new Map()): string[] {
  const methods = adapter.data.family === 'mdm' && adapter.data.fieldMap && adapter.data.subtype
    ? [
      emitFromMdm('fromMdm', adapter.data.entityId, adapter.data.fieldMap, shapeOf(adapter.data.entityId, ports, entities), adapter.data.subtype, adapter.moduleName),
      emitToMdmDetails(adapter.data.entityId, adapter.data.subtype, adapter.data.fieldMap),
      emitToMdmPatch(adapter.data.entityId, adapter.data.fieldMap),
      emitPatchedBlock(),
      ...(adapter.data.roleTag ? [roleHelpers('', adapter.data.roleTag)] : []),
      ...(adapter.data.functions.some(fn => isLoginRead(adapter, fn)) && adapter.data.roleTag ? [emitWithLogin(adapter.data.entityId, adapter.moduleName)] : []),
    ]
    : [
      ...(adapter.data.mdmTargets ?? []).map(target => emitFromMdm(
        `fromMdm${target.entityId}`,
        target.entityId,
        target.fieldMap,
        shapeOf(target.entityId, ports, entities),
        target.subtype,
        adapter.moduleName,
      )),
      ...(adapter.data.mdmTargets ?? []).map(target => roleHelpers(target.entityId, target.roleTag)),
    ];
  if (methods.length > 0) methods.push(translatorHelpers());
  return methods;
}

/** One pair per adapter (mdm, no suffix) or per mdm target (`hasRoleVeiculo`). The model calls these; it does not write `tags.includes`. */
function roleHelpers(suffix: string, roleTag: string): string {
  const has = `hasRole${suffix}`;
  const assertName = `assertRole${suffix}`;
  return [
    `private ${has}(read: MdmEntityReadResult): boolean {`,
    '  const tags = [...(read.details.tags ?? []), ...(read.index.tags ?? [])];',
    `  return tags.includes(${quote(roleTag)});`,
    '}',
    `private ${assertName}(read: MdmEntityReadResult): void {`,
    `  if (!this.${has}(read)) throw new AppError('NOT_FOUND', 'the record does not carry the role tag', 404);`,
    '}',
  ].join('\n');
}

function translatorHelpers(): string {
  return [
    'private mdmKey(details: MdmEntityReadResult[\'details\'], key: string): unknown {',
    '  return (details as { [key: string]: unknown })[key];',
    '}',
    'private mdmBlock(value: unknown): { [key: string]: unknown } {',
    '  if (!value || typeof value !== \'object\' || Array.isArray(value)) return {};',
    '  return value as { [key: string]: unknown };',
    '}',
    'private missing(key: string): never {',
    '  throw new AppError(\'MDM_RECORD_SHAPE\', `the mdm record has no ${key}`, 500);',
    '}',
  ].join('\n');
}

interface PortLeaf {
  name: string;
  optional: boolean;
  /** String-literal union, one literal, or `string` / `number` / `boolean`. */
  literals: string[] | null;
  scalar: 'string' | 'number' | 'boolean' | null;
  /** `string[]` / `number[]` / `boolean[]`. */
  list: 'string' | 'number' | 'boolean' | null;
  /** List whose item is not a scalar (`unknown[]`, `Array<…>`, `{…}[]`). */
  openList: boolean;
  /** Nested `{…}` or `Record<…>`. Optional ones stay out of the read. */
  nestedObject: boolean;
}

function emitFromMdm(name: string, entity: string, entries: readonly MdmFieldMapEntry[], portSource: string, subtype: string, moduleName: string): string {
  const groups = groupEntries(entries);
  const locals: string[] = ['  const flat = read.details;'];
  const lines = [`private ${name}(read: MdmEntityReadResult): ${rowTypeName(entity, false)} {`, '  return {', '    id: read.mdmId,', '    version: read.version,', '    details: {'];
  const covered = new Set<string>();
  // A person without the role has no module block: an optional one that is absent stays absent, a present one is checked leaf by leaf.
  const optionalGroups = optionalPortGroups(portSource, entity);
  const open = (group: string): string => {
    if (group !== moduleName || !optionalGroups.has(group)) return `      ${group}: {`;
    const block = `block_${group}`;
    locals.push(`  const ${block} = this.mdmKey(flat, ${quote(group)});`);
    return `      ...(${block} === undefined || ${block} === null ? {} : { ${group}: {`;
  };
  const close = (group: string): string => group === moduleName && optionalGroups.has(group) ? '      } }),' : '      },';
  for (const [group, items] of groups) {
    lines.push(open(group));
    const leaves = portLeaves(portSource, entity, group);
    for (const entry of items) {
      const local = localName(entry);
      const leafName = entry.from.slice(entry.from.lastIndexOf('.') + 1);
      locals.push(`  const ${local} = ${readSource(entry)};`);
      lines.push(`        ${readAssign(entry, local, entity, group, leaves.find(leaf => leaf.name === leafName))}`);
      covered.add(`${group}.${leafName}`);
    }
    for (const leaf of portLeaves(portSource, entity, group)) {
      if (covered.has(`${group}.${leaf.name}`)) continue;
      lines.push(`        ${unreadLeaf(leaf, subtype, locals, group)}`);
    }
    lines.push(close(group));
  }
  for (const group of portGroupNames(portSource, entity)) {
    if (groups.has(group)) continue;
    const leaves = portLeaves(portSource, entity, group);
    if (leaves.length === 0) continue;
    lines.push(open(group));
    for (const leaf of leaves) lines.push(`        ${unreadLeaf(leaf, subtype, locals, group)}`);
    lines.push(close(group));
  }
  lines.push('    },', '  };', '}');
  return [lines[0], ...locals, ...lines.slice(1)].join('\n');
}

/** Storage path of one mapped leaf. The same function the seed uses, so the emitted text stays the `to` of the map. */
function storageTo(entry: MdmFieldMapEntry): string {
  return storedPathOf([entry], entry.from, 'field').join('.');
}

/** A record field the field map does not write. Optional scalars become `?? undefined` (runtime `null`). */
function unreadLeaf(leaf: PortLeaf, subtype: string, locals: string[], group: string): string {
  const kind: StoredLeafKind = leaf.name === 'subtype' || leaf.name === 'status' ? leaf.name : 'field';
  const path = storedPathOf([], `${group}.${leaf.name}`, kind);
  if (leaf.literals && leaf.literals.length === 1 && leaf.name === 'subtype') {
    const literal = quote(leaf.literals[0] ?? subtype);
    return `subtype: read.details.subtype === ${literal} ? ${literal} : this.missing('subtype'),`;
  }
  if (leaf.literals && leaf.literals.length > 1 && (leaf.name === 'status' || leaf.name === 'subtype')) {
    const local = `extra_${group}_${leaf.name}`;
    locals.push(`  const ${local} = read.details.${leaf.name};`);
    const checks = leaf.literals.map(value => `${local} === ${quote(value)}`).join(' || ');
    return `${leaf.name}: ${checks} ? ${local} : this.missing(${quote(leaf.name)}),`;
  }
  const local = `extra_${group}_${leaf.name}`;
  const head = path[0] ?? group;
  const rest = path.slice(1).join('.');
  const access = rest.length === 0
    ? `this.mdmKey(flat, ${quote(head)})`
    : `this.mdmBlock(this.mdmKey(flat, ${quote(head)})).${rest}`;
  locals.push(`  const ${local} = ${access};`);
  if (leaf.list) {
    const kept = `Array.isArray(${local}) ? ${local}.filter((item): item is ${leaf.list} => typeof item === '${leaf.list}')`;
    const fallback = leaf.optional ? 'undefined' : `this.missing(${quote(leaf.name)})`;
    return `${leaf.name}: ${kept} : ${fallback},`;
  }
  if (leaf.openList) {
    const fallback = leaf.optional ? 'undefined' : `this.missing(${quote(leaf.name)})`;
    return `${leaf.name}: Array.isArray(${local}) ? ${local} : ${fallback},`;
  }
  if (leaf.nestedObject) {
    return `${leaf.name}: typeof ${local} === 'object' && ${local} !== null ? ${local} : this.missing(${quote(leaf.name)}),`;
  }
  if (leaf.optional) return `${leaf.name}: (typeof ${local} === '${leaf.scalar ?? 'string'}' ? ${local} : null) ?? undefined,`;
  return `${leaf.name}: typeof ${local} === '${leaf.scalar ?? 'string'}' ? ${local} : this.missing(${quote(leaf.name)}),`;
}

function portGroupNames(source: string, entity: string): string[] {
  return [...parsePortGroups(source, entity).keys()];
}

function portLeaves(source: string, entity: string, group: string): PortLeaf[] {
  return parsePortGroups(source, entity).get(group) ?? [];
}

/** Groups of `details` the record type declares with `?`. */
function optionalPortGroups(source: string, entity: string): Set<string> {
  return new Set([...parsePortGroups(source, entity).keys()].filter(group => new RegExp(`\\b${group}\\?\\s*:\\s*\\{`, 'u').test(source)));
}

/** Object groups of `<Entity>Record['details']`. `Record<string, unknown>` groups are skipped. */
function parsePortGroups(source: string, entity: string): Map<string, PortLeaf[]> {
  const groups = new Map<string, PortLeaf[]>();
  const recordHeader = source.indexOf(`export interface ${entity}Record`);
  const typeHeader = source.search(new RegExp(`export\\s+(?:type|interface)\\s+${entity}\\b`, 'u'));
  const header = recordHeader >= 0 ? recordHeader : typeHeader;
  if (header < 0) return groups;
  const details = source.indexOf('details:', header);
  if (details < 0) return groups;
  const open = source.indexOf('{', details);
  if (open < 0) return groups;
  const body = braceBlock(source, open);
  if (body === null) return groups;
  let index = 0;
  while (index < body.length) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*/u.exec(body.slice(index));
    if (!match) {
      index += 1;
      continue;
    }
    const name = match[1] ?? '';
    const at = index + match[0].length;
    if (body[at] === '{') {
      const inner = braceBlock(body, at);
      if (inner === null) break;
      groups.set(name, leavesOf(inner));
      index = at + inner.length + 2;
      continue;
    }
    const lineEnd = body.indexOf('\n', at);
    index = lineEnd < 0 ? body.length : lineEnd + 1;
  }
  return groups;
}

/** Nested lines belong to the field that opened them, not to the group. A required compound leaf is still a leaf. */
function leavesOf(inner: string): PortLeaf[] {
  const leaves: PortLeaf[] = [];
  const rows = inner.split('\n');
  for (let index = 0; index < rows.length; index += 1) {
    const line = rows[index]?.trim().replace(/,$/u, '').replace(/;$/u, '') ?? '';
    const match = /^([A-Za-z_][A-Za-z0-9_]*)(\?)?\s*:\s*(.*)$/u.exec(line);
    if (!match) continue;
    let type = (match[3] ?? '').trim();
    let depth = braceDelta(type);
    while (depth > 0 && index + 1 < rows.length) {
      index += 1;
      const more = rows[index]?.trim().replace(/,$/u, '').replace(/;$/u, '') ?? '';
      type += more;
      depth += braceDelta(more);
    }
    const name = match[1] ?? '';
    const optional = match[2] === '?';
    if (compoundLeafType(type)) {
      const kind = compoundKind(type);
      if (kind === 'openList' || (kind === 'nestedObject' && !optional)) {
        leaves.push({ name, optional, literals: null, scalar: null, list: null, openList: kind === 'openList', nestedObject: kind === 'nestedObject' });
      }
      continue;
    }
    const listMatch = /^(string|number|boolean)\[\]$/u.exec(type);
    const list = listMatch?.[1] === 'string' || listMatch?.[1] === 'number' || listMatch?.[1] === 'boolean' ? listMatch[1] : null;
    const literals = list ? [] : [...type.matchAll(/"([^"]+)"/gu)].map(item => item[1] ?? '');
    const scalar = list ? null : type === 'string' ? 'string' : type === 'number' ? 'number' : type === 'boolean' ? 'boolean' : null;
    leaves.push({ name, optional, literals: literals.length > 0 ? literals : null, scalar, list, openList: false, nestedObject: false });
  }
  return leaves;
}

function compoundKind(type: string): 'openList' | 'nestedObject' | 'skip' {
  if (type.endsWith('[]') || type.startsWith('Array<')) return 'openList';
  if (type.startsWith('{') || type.startsWith('Record<')) return 'nestedObject';
  return 'skip';
}

function compoundLeafType(type: string): boolean {
  return type.startsWith('{') || type.startsWith('Record<') || type.startsWith('Array<') || type.startsWith('unknown[]');
}

function braceDelta(text: string): number {
  let delta = 0;
  for (const char of text) {
    if (char === '{') delta += 1;
    else if (char === '}') delta -= 1;
  }
  return delta;
}

function braceBlock(source: string, open: number): string | null {
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, index);
    }
  }
  return null;
}

function localName(entry: MdmFieldMapEntry): string {
  return entry.from.replace(/[^A-Za-z0-9]/gu, '_');
}

function readSource(entry: MdmFieldMapEntry): string {
  const to = storageTo(entry);
  if (!to.includes('.')) return `this.mdmKey(flat, ${quote(to)})`;
  const group = to.split('.')[0];
  const leaf = to.slice(group.length + 1);
  return `this.mdmBlock(this.mdmKey(flat, ${quote(group)})).${leaf}`;
}

function readAssign(entry: MdmFieldMapEntry, local: string, entity: string, group: string, portLeaf: PortLeaf | undefined): string {
  const leaf = entry.from.slice(entry.from.lastIndexOf('.') + 1);
  const literals = entry.type === 'string' ? portLeaf?.literals ?? null : null;
  const check = guard(local, entry.type, literals);
  const compound = entry.type === 'list' || entry.type === 'object';
  const model = `NonNullable<NonNullable<${rowTypeName(entity, false)}['details']>['${group}']>['${leaf}']`;
  const value = compound ? `${local} as ${model}` : local;
  const note = compound
    ? '// The value passed the list or object guard. The cast is this boundary, not any.\n        '
    : '';
  if (!entry.required) return `${note}...(${check} ? { ${leaf}: ${value} } : {}),`;
  return `${note}${leaf}: ${check} ? ${value} : this.missing(${quote(entry.to)}),`;
}

function quote(value: string): string {
  return `'${value.replace(/\\/gu, '\\\\').replace(/'/gu, "\\'")}'`;
}

function guard(source: string, type: MdmFieldMapEntry['type'], literals: string[] | null = null): string {
  if (type === 'string' && literals && literals.length > 0) {
    return literals.map(value => `${source} === ${quote(value)}`).join(' || ');
  }
  if (type === 'number') return `typeof ${source} === 'number'`;
  if (type === 'boolean') return `typeof ${source} === 'boolean'`;
  if (type === 'list') return `Array.isArray(${source})`;
  if (type === 'object') return `${source} !== null && typeof ${source} === 'object' && !Array.isArray(${source})`;
  return `typeof ${source} === 'string'`;
}

function emitToMdmDetails(entity: string, subtype: string, entries: readonly MdmFieldMapEntry[]): string {
  const locals: string[] = [];
  const fields: string[] = [`    subtype: ${quote(subtype)},`];
  const writable = entries.filter(entry => entry.readOnly !== true);
  const nested = new Map<string, MdmFieldMapEntry[]>();
  for (const entry of writable) {
    const local = localName(entry);
    locals.push(`  const ${local} = input.details${entry.from.split('.').map(part => `?.${part}`).join('')};`);
    const to = storageTo(entry);
    if (!to.includes('.')) {
      fields.push(`    ${writeValue(entry, local)}`);
      continue;
    }
    const [group] = splitTo(to);
    const list = nested.get(group) ?? [];
    list.push(entry);
    nested.set(group, list);
  }
  for (const [group, items] of nested) fields.push(writeGroup(group, items));
  return [
    `private toMdmDetails(input: ${rowTypeName(entity, false)}): MdmEntityCreateDetails {`,
    ...locals,
    '  return {',
    ...fields,
    '  };',
    '}',
  ].join('\n');
}

/** One module block. A single leaf keeps the old line. Several leaves share one object, so a later leaf does not replace the block. */
function writeGroup(group: string, items: readonly MdmFieldMapEntry[]): string {
  const first = items[0];
  if (!first) return '';
  if (items.length === 1) return `    ${writeValue(first, localName(first))}`;
  const parts = items.map(entry => {
    const local = localName(entry);
    const leaf = splitTo(storageTo(entry))[1];
    return `...(${local} !== undefined ? { ${leaf}: ${local} } : {})`;
  });
  const present = items.map(entry => `${localName(entry)} !== undefined`).join(' || ');
  return `    ...(${present} ? { ${group}: { ${parts.join(', ')} } } : {}),`;
}

function writeValue(entry: MdmFieldMapEntry, local: string): string {
  const to = storageTo(entry);
  if (to.includes('.')) {
    const [group, leaf] = splitTo(to);
    return `...(${local} !== undefined ? { ${group}: { ${leaf}: ${local} } } : {}),`;
  }
  if (!entry.required) return `...(${local} !== undefined ? { ${to}: ${local} } : {}),`;
  return `${to}: ${local} ?? this.missing(${quote(entry.from)}),`;
}

function emitToMdmPatch(entity: string, entries: readonly MdmFieldMapEntry[]): string {
  const writable = entries.filter(entry => entry.readOnly !== true);
  const params = [...groupEntries(writable).entries()]
    .map(([group, items]) => `${group}?: ${patchGroupType(entity, group, items)}`)
    .join('; ');
  const lines = [
    `private toMdmPatch(patch: { ${params} }, read: MdmEntityReadResult): Partial<MdmEntityCreateDetails> {`,
    '  return {',
  ];
  const blocks = new Map<string, MdmFieldMapEntry[]>();
  for (const entry of writable) {
    const to = storageTo(entry);
    if (!to.includes('.')) {
      lines.push(...writeLeaf(entry, 'patch', '    ', true));
      continue;
    }
    const [group] = splitTo(to);
    const list = blocks.get(group) ?? [];
    list.push(entry);
    blocks.set(group, list);
  }
  for (const [group, items] of blocks) {
    lines.push(`    ...this.patchedBlock(read, ${quote(group)}, {`);
    for (const entry of items) {
      const access = optionalAccess('patch', entry.from);
      const leaf = splitTo(storageTo(entry))[1];
      lines.push(`      ...(${access} !== undefined ? { ${leaf}: ${access} } : {}),`);
    }
    lines.push('    }),');
  }
  lines.push('  };', '}');
  return lines.join('\n');
}

/** One block of this entity: stored leaves, then the leaves the patch brought. `null` drops the key; a missing leaf is not in `leaves`. */
/** Table `update`: merge `details` with the row just read. Objects nest; arrays and scalars replace; `undefined` is omitted. */
function emitTablePatch(entity: string): string {
  const record = rowTypeName(entity, false);
  return [
    `private tablePatch(existing: ${record}, patch: { [key: string]: unknown }): Partial<${record}> {`,
    '  const mergeObject = (storedValue: unknown, brought: { [key: string]: unknown }): { [key: string]: unknown } => {',
    '    const stored = storedValue && typeof storedValue === \'object\' && !Array.isArray(storedValue)',
    '      ? { ...(storedValue as { [key: string]: unknown }) }',
    '      : {};',
    '    for (const key of Object.keys(brought)) {',
    '      const value = brought[key];',
    '      if (value === undefined) continue;',
    '      if (value === null) { delete stored[key]; continue; }',
    '      if (Array.isArray(value) || typeof value !== \'object\') { stored[key] = value; continue; }',
    '      stored[key] = mergeObject(stored[key], value as { [key: string]: unknown });',
    '    }',
    '    return stored;',
    '  };',
    '  const source = patch as { [key: string]: unknown };',
    '  const storedRecord = existing as unknown as { [key: string]: unknown };',
    '  const next: { [key: string]: unknown } = {};',
    '  for (const key of Object.keys(source)) {',
    '    if (key === \'details\') continue;',
    '    const value = source[key];',
    '    if (value !== undefined) next[key] = value;',
    '  }',
    '  if (Object.prototype.hasOwnProperty.call(source, \'details\') && source.details !== undefined) {',
    '    if (source.details === null) next.details = null;',
    '    else if (source.details && typeof source.details === \'object\' && !Array.isArray(source.details)) {',
    '      next.details = mergeObject(storedRecord.details, source.details as { [key: string]: unknown });',
    '    }',
    '  }',
    '  // The joined patch is complete for repo.update. The port patch carries null, which Partial<Record> rejects; the cast is this boundary, not any.',
    '  return next as Partial<' + record + '>;',
    '}',
  ].join('\n');
}

function emitPatchedBlock(): string {
  return [
    'private patchedBlock(read: MdmEntityReadResult, name: string, leaves: { [key: string]: unknown }): { [key: string]: unknown } {',
    '  const keys = Object.keys(leaves);',
    '  if (keys.length === 0) return {};',
    '  const block = { ...this.mdmBlock(this.mdmKey(read.details, name)) };',
    '  for (const key of keys) {',
    '    const value = leaves[key];',
    '    if (value === null) delete block[key];',
    '    else block[key] = value;',
    '  }',
    '  return { [name]: block };',
    '}',
  ].join('\n');
}

function passesReadRecord(node: ts.CallExpression): boolean {
  const second = node.arguments[1];
  return node.arguments.length === 2 && !!second && ts.isIdentifier(second);
}

/** `tablePatch(existing, { ...patch, <state>: status })`: the transition builds its patch in the call. */
function passesStatePatch(node: ts.CallExpression): boolean {
  const [first, second] = node.arguments;
  return node.arguments.length === 2 && !!first && ts.isIdentifier(first) && !!second && ts.isObjectLiteralExpression(second);
}

function writeLeaf(entry: MdmFieldMapEntry, root: string, pad: string, partial = false): string[] {
  const access = partial ? optionalAccess(root, entry.from) : `${root}${entry.from.split('.').map(part => `.${part}`).join('')}`;
  const to = storageTo(entry);
  if (to.includes('.')) {
    const [group, leaf] = splitTo(to);
    if (partial) return [`${pad}...(${access} !== undefined ? { ${group}: { ${leaf}: ${access} } } : {}),`];
    return [`${pad}${group}: { ...(${access} !== undefined ? { ${leaf}: ${access} } : {}) },`];
  }
  if (partial || !entry.required) return [`${pad}...(${access} !== undefined ? { ${to}: ${access} } : {}),`];
  return [`${pad}${to}: ${access},`];
}

function optionalAccess(root: string, from: string): string {
  return `${root}${from.split('.').map(part => `?.${part}`).join('')}`;
}

function splitTo(to: string): [string, string] {
  const dot = to.indexOf('.');
  return [to.slice(0, dot), to.slice(dot + 1)];
}

/**
 * Same shape as the port patch (s1ia): every leaf may be absent.
 * An optional leaf is `T | null`. A required leaf is not.
 * A group with only required leaves stays `Partial` of the record, which already says that.
 */
function patchGroupType(entity: string, group: string, items: readonly MdmFieldMapEntry[]): string {
  if (items.every(item => item.required)) return `Partial<${rowTypeName(entity, false)}['details']['${group}']>`;
  return renderPatchLeaves(entity, group, items.map(item => ({
    path: item.from.startsWith(`${group}.`) ? item.from.slice(group.length + 1) : item.from,
    required: item.required,
    type: item.type,
  })));
}

function renderPatchLeaves(entity: string, group: string, leaves: readonly { path: string; required: boolean; type: MdmFieldMapEntry['type'] }[]): string {
  const root = new Map<string, { leaf: { required: boolean; type: MdmFieldMapEntry['type'] } | null; children: { path: string; required: boolean; type: MdmFieldMapEntry['type'] }[] }>();
  for (const leaf of leaves) {
    const dot = leaf.path.indexOf('.');
    const head = dot < 0 ? leaf.path : leaf.path.slice(0, dot);
    const rest = dot < 0 ? '' : leaf.path.slice(dot + 1);
    let node = root.get(head);
    if (!node) {
      node = { leaf: null, children: [] };
      root.set(head, node);
    }
    if (!rest) node.leaf = leaf;
    else node.children.push({ ...leaf, path: rest });
  }
  const parts: string[] = [];
  for (const [name, node] of root) {
    if (node.children.length > 0) parts.push(`${name}?: ${renderPatchLeaves(entity, group, node.children)}`);
    else if (node.leaf) {
      const model = `NonNullable<NonNullable<${rowTypeName(entity, false)}['details']>['${group}']>['${name}']`;
      const type = node.leaf.type === 'list' || node.leaf.type === 'object' ? model : node.leaf.type;
      parts.push(`${name}?: ${node.leaf.required ? type : `${type} | null`}`);
    }
  }
  return `{ ${parts.join('; ')} }`;
}

function groupEntries(entries: readonly MdmFieldMapEntry[]): Map<string, MdmFieldMapEntry[]> {
  const groups = new Map<string, MdmFieldMapEntry[]>();
  for (const entry of entries) {
    const group = entry.from.split('.')[0];
    const list = groups.get(group) ?? [];
    list.push(entry);
    groups.set(group, list);
  }
  return groups;
}

/** Same map the join emits, so a test can run the translation without the class. */
export function projectToMdm(details: Record<string, unknown>, entries: readonly MdmFieldMapEntry[], subtype: string): Record<string, unknown> {
  const out: Record<string, unknown> = { subtype };
  for (const entry of entries) {
    const value = readRecordPath(details, entry.from);
    if (value === undefined) continue;
    writeRecordPath(out, entry.to, value);
  }
  return out;
}

export function projectFromMdm(flat: Record<string, unknown>, entries: readonly MdmFieldMapEntry[]): Record<string, unknown> {
  const details: Record<string, unknown> = {};
  for (const entry of entries) {
    const value = readRecordPath(flat, entry.to);
    if (value === undefined) continue;
    writeRecordPath(details, entry.from, value);
  }
  return details;
}

function readRecordPath(root: Record<string, unknown>, pathText: string): unknown {
  const parts = pathText.split('.');
  let current: unknown = root;
  for (const part of parts) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function writeRecordPath(root: Record<string, unknown>, pathText: string, value: unknown): void {
  const parts = pathText.split('.');
  let current = root;
  for (const part of parts.slice(0, -1)) {
    const next = current[part];
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      const created: Record<string, unknown> = {};
      current[part] = created;
      current = created;
    } else {
      current = next as Record<string, unknown>;
    }
  }
  current[parts[parts.length - 1]] = value;
}

/** Value import only when a method names `AppError`. `strict` does not flag an unused import. */
function contextImport(usesAppError: boolean): string {
  const names = usesAppError ? 'AppError, type RequestContext' : 'type RequestContext';
  return `import { ${names} } from '/_102034_/l1/server/layer_2_controllers/contracts.js';`;
}

function appErrorText(file: ts.SourceFile): string {
  const node = file.statements.find(item => ts.isClassDeclaration(item) && item.name?.text === 'AppError');
  return node ? node.getText() : '';
}

function printedTypes(file: ts.SourceFile, names: Set<string> | null): string[] {
  const chunks: string[] = [];
  for (const node of file.statements) {
    if (!ts.isInterfaceDeclaration(node) && !ts.isTypeAliasDeclaration(node)) continue;
    const exported = (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0;
    if (!exported) continue;
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      if (names && !names.has(node.name.text)) continue;
      chunks.push(node.getText());
    }
  }
  return chunks;
}

function printClass(node: ts.ClassDeclaration): string {
  const lines = [`export class ${node.name?.text ?? ''} {`];
  for (const member of node.members) {
    if (!ts.isMethodDeclaration(member) || !member.name) continue;
    if (member.modifiers?.some(mod => mod.kind === ts.SyntaxKind.PrivateKeyword || mod.kind === ts.SyntaxKind.ProtectedKeyword)) continue;
    const async = member.modifiers?.some(mod => mod.kind === ts.SyntaxKind.AsyncKeyword) ? 'async ' : '';
    const type = member.type ? member.type.getText() : 'unknown';
    lines.push(`  ${async}${member.name.getText()}(${member.parameters.map(param => param.getText()).join(', ')}): ${type};`);
  }
  lines.push('}');
  return lines.join('\n');
}

function parse(rel: string, text: string): ts.SourceFile {
  return ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function printedHead(method: ts.MethodDeclaration): string {
  if (!method.name) return '';
  const isAsync = method.modifiers?.some(mod => mod.kind === ts.SyntaxKind.AsyncKeyword) ?? false;
  const params = method.parameters.map(param => param.getText()).join(', ');
  const type = method.type ? method.type.getText() : '';
  if (!isAsync || !type) return '';
  return normalize(`async ${method.name.getText()}(${params}): ${type}`);
}

function callName(expression: ts.Expression): string | null {
  const parts: string[] = [];
  let node: ts.Expression | undefined = expression;
  while (node && ts.isPropertyAccessExpression(node)) {
    parts.unshift(node.name.text);
    node = node.expression;
  }
  if (node && ts.isIdentifier(node)) parts.unshift(node.text);
  if (parts[0] === 'this') parts.shift();
  if (parts.length < 2) return null;
  return parts.join('.');
}

/** A `transition` that takes `expectedVersion` is the same write as a table `update`. The form without it is not. */
function isVersionedWrite(fn: AdapterFunction): boolean {
  if (fn.capability === 'update') return true;
  return fn.capability === 'transition' && fn.params.some(param => param.name === 'expectedVersion');
}

/** Table `update`/`delete` and a versioned `transition` take `id`. The master-data `delete` takes `mdmId` and is not this shape. */
function writesById(fn: AdapterFunction): boolean {
  return (isVersionedWrite(fn) || fn.capability === 'delete')
    && fn.params.some(param => param.name === 'id')
    && !fn.params.some(param => param.name === 'where' || param.name === 'mdmId');
}

/** `repo.findOne` and `repo.delete` filter by `{ where: { id } }`. The `repo.update` of a versioned write also filters by the caller's `expectedVersion`. */
function repoWhereProblems(method: ts.MethodDeclaration, versioned: boolean): string[] {
  const versionName = method.parameters.map(param => param.name.getText()).find(name => name === 'expectedVersion') ?? 'expectedVersion';
  const problems: string[] = [];
  visit(method, node => {
    if (!ts.isCallExpression(node)) return;
    const qualified = callName(node.expression);
    if (qualified !== 'repo.findOne' && qualified !== 'repo.update' && qualified !== 'repo.delete') return;
    if (versioned && qualified === 'repo.update') {
      if (!whereSelectsIdAndCallerVersion(node.arguments[0], versionName)) {
        problems.push(`call repo.update filters by { where: { id, version: ${versionName} } }. version is the parameter the caller passed. Do not use the version of the row you read and do not use a literal. The engine returns 409 when that version is not current`);
      }
      return;
    }
    if (!whereSelectsId(node.arguments[0])) {
      problems.push(`call ${qualified} filters by id: { where: { id } }. A caller where, including {}, is not a filter`);
    }
  });
  return problems;
}

function whereSelectsIdAndCallerVersion(argument: ts.Expression | undefined, versionName: string): boolean {
  const where = whereObject(argument);
  if (!where || where.properties.length !== 2) return false;
  let idOk = false;
  let versionOk = false;
  for (const prop of where.properties) {
    if (ts.isShorthandPropertyAssignment(prop)) {
      if (prop.name.text === 'id') idOk = true;
      else return false;
      continue;
    }
    if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) return false;
    if (prop.name.text === 'id' && isIdValue(prop.initializer)) idOk = true;
    else if (prop.name.text === 'version' && ts.isIdentifier(prop.initializer) && prop.initializer.text === versionName) versionOk = true;
    else return false;
  }
  return idOk && versionOk;
}

function whereObject(argument: ts.Expression | undefined): ts.ObjectLiteralExpression | null {
  if (!argument || !ts.isObjectLiteralExpression(argument)) return null;
  const where = argument.properties.find(prop =>
    (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop))
    && ts.isIdentifier(prop.name) && prop.name.text === 'where');
  if (!where || !ts.isPropertyAssignment(where) || !ts.isObjectLiteralExpression(where.initializer)) return null;
  return where.initializer;
}

function whereSelectsId(argument: ts.Expression | undefined): boolean {
  const where = whereObject(argument);
  if (!where || where.properties.length !== 1) return false;
  const only = where.properties[0];
  if (!only) return false;
  if (ts.isShorthandPropertyAssignment(only)) return only.name.text === 'id';
  return ts.isPropertyAssignment(only)
    && ts.isIdentifier(only.name)
    && only.name.text === 'id'
    && isIdValue(only.initializer);
}

function isIdValue(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr)) return expr.text === 'id';
  return ts.isPropertyAccessExpression(expr) && expr.name.text === 'id';
}

function writtenFields(argument: ts.Expression | undefined): { names: string[]; hidden: boolean } {
  if (!argument || !ts.isObjectLiteralExpression(argument)) return { names: [], hidden: false };
  const names: string[] = [];
  let hidden = false;
  const walk = (literal: ts.ObjectLiteralExpression, prefix: string, unwrap: boolean) => {
    for (const prop of literal.properties) {
      if (ts.isSpreadAssignment(prop)) {
        hidden = true;
        continue;
      }
      if (!ts.isPropertyAssignment(prop) && !ts.isShorthandPropertyAssignment(prop)) continue;
      const raw = prop.name && ts.isIdentifier(prop.name) ? prop.name.text : prop.name?.getText().replace(/['"]/gu, '') ?? '';
      if (!raw) continue;
      const value = ts.isPropertyAssignment(prop) ? prop.initializer : null;
      if (CONTROL_KEYS.has(raw)) continue;
      if (unwrap && FIELD_CARRIERS.has(raw)) {
        if (value && ts.isObjectLiteralExpression(value)) walk(value, '', false);
        continue;
      }
      const pathName = prefix ? `${prefix}.${raw}` : raw;
      if (value && ts.isObjectLiteralExpression(value)) walk(value, pathName, false);
      else names.push(pathName);
    }
  };
  walk(argument, '', true);
  return { names, hidden };
}

function visit(node: ts.Node, onNode: (node: ts.Node) => void): void {
  onNode(node);
  ts.forEachChild(node, child => visit(child, onNode));
}

function normalize(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function indent(body: string): string {
  return body.split('\n').map(line => (line.length === 0 ? '' : `  ${line}`)).join('\n');
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(item => stable(item)).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stable(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
