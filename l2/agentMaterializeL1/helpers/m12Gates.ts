/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12Gates.ts" enhancement="_blank"/>

// Deterministic gates on what a model returns, before anything is written. Each problem is one line the
// repair prompt can act on.

import { MONEY_IMPORT } from '/_102021_/l2/agentMaterializeL1/helpers/moneyContext.js';
import { callerModuleProblems } from '/_102021_/l2/agentMaterializeL1/helpers/callerModule.js';
import { isCatalogImport } from '/_102021_/l2/agentMaterializeL1/helpers/catalogSource.js';
import { maskCode } from '/_102021_/l2/agentMaterializeL1/helpers/codeScan.js';
import { codeOnly, withoutComments } from '/_102021_/l2/agentMaterializeL1/helpers/codeTokens.js';
import { MDM_LIST_USERS_PAGE_SIZE_MAX } from '/_102021_/l2/agentMaterializeL1/helpers/mdmPlatformLimits.js';
import type { M12InputField } from '/_102021_/l2/agentMaterializeL1/helpers/m12Required.js';

export interface M12CodeGateInput {
  /** Declarations of sibling systems this module's connections name: the only files of a sibling an import may name (d1_208). */
  siblingImports?: readonly string[];
  header: string;
  functionName: string;
  project: number;
  moduleName: string;
  ruleIds: readonly string[];
  /** Record paths the l4 marks derived (`details.disponivel`); a usecase calculates them, never reads them. */
  derivedPaths?: readonly string[];
  /** d1_426: the plugins of the L4 the platform does not implement that the def leads this usecase to. The file refuses the part that needs one with `PLUGIN_UNAVAILABLE` (4xx) before it writes. */
  pluginsUnavailable?: readonly string[];
  /** The def's operation (`list`, `create`, …): a list applies every filter its input declares. */
  operation?: string;
  /** Module rules about the state of a parent record of this entity, with the port that reads that parent. */
  parentRules?: readonly M12ParentRule[];
  /** For a transition usecase: its id and the state it leads to, from the l4 lifecycle. */
  transition?: { transitionId: string; to: string };
  /**
   * An `update` a `serve` arrival calls on an entity with a lifecycle (d1_259 s1c): the process transitions the def lists, and the field that holds the
   * state. The file moves the record only through them: it writes each state they lead to, and never takes the state from the input.
   */
  arrival?: { transitions: ReadonlyArray<{ transitionId: string; to: string; from?: readonly string[] }>; stateField: string; stateFrom?: string };
  /** The repository ports of the module (`DespesaRepository`); a name outside them is refused. */
  ports?: readonly string[];
  /** Connection gateways of the module (`<Connection>Gateway`), from `integrationOutbound` `connections`. */
  gateways?: readonly string[];
  /** `<Entity>Repository` of an `external` entity: refused, the usecase uses the gateway. */
  externalPort?: string;
  /** The usecase writes an external entity: the system outside meets its rules through the call (d1_196). */
  externalEntity?: boolean;
  /** d1_276: the catalog types the `expectVersion` of this call as `string` (`externalCall.versionType` of the def): the file never converts it to a number. */
  stringVersion?: boolean;
  /** Calls the def of the integration gives this usecase as consumer (`connections[].consumer`): the file must make each one (d1_219). */
  consumerCalls?: readonly M12ConsumerCall[];
  /** Per call the usecase makes: the field names every member of the output type the catalog declares has (d1_313). Absent when the type is not read. */
  gatewayOutputs?: readonly M12GatewayOutput[];
  /** Where the required fields of those calls that no field of the usecase names come from (`data.calls` of the def, d1_269): the file must build each one. */
  callInputs?: readonly M12CallInputs[];
  /** Events the def lists as effects of this usecase and binds to the platform publisher (d1_216): the file must publish each one. */
  publishers?: readonly M12EventPublisher[];
  /** Entities the L4 says this usecase's parent entity records (d1_221): the file must `create` each one through its port, after the calls above. */
  childRecords?: readonly M12ChildRecord[];
  /** The input fields of the usecases of the module, by function name (d1_224): a call may not fill a required one with an empty literal. */
  usecaseInputs?: ReadonlyMap<string, readonly M12InputField[]>;
  /** MDM calls the usecase def binds (`data.mdm.calls`): the file calls each `ctx.mdm.<target>.<method>(` (d1_242). */
  mdmCalls?: readonly { target: string; method: string; alternative?: boolean }[];
}

/** The text with every comment blanked and every line break kept, so an offset still names its line. */
function blankComments(code: string): string {
  const blank = (text: string): string => text.replace(/[^\n]/gu, ' ');
  return code.replace(/\/\*[\s\S]*?\*\//gu, blank).replace(/(^|[^:\\])(\/\/[^\n]*)/gu, (_all, before: string, comment: string) => `${before}${blank(comment)}`);
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

/**
 * d1_224: an empty object cast to a record type (`{} as Record`, `Object.assign({} as Record, fields)`) makes the compiler accept a value whose
 * fields are missing or named otherwise. `as const` is not one. The message says how to build the record, and what to do for a field with no source.
 */
export function emptyCastProblems(code: string): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  for (const match of clean.matchAll(/\{\s*\}\s+as\s+([A-Za-z_$][\w$.]*)/gu)) {
    if (match[1] === 'const') continue;
    problems.push(`CAST_EMPTY_RECORD (line ${lineOf(clean, match.index ?? 0)}): \`{} as ${match[1]}\` makes an empty object pass for a record, so the compiler cannot see that fields are missing or named otherwise. Build the record as \`const record: ${match[1]} = { … }\` with every field the type declares, each from the input, the context or the answer of an earlier call. A field with no source is not made up: throw an error that names it.`);
  }
  return problems;
}

/**
 * d1_227: a cast on the record the code saves. The record passed to `create`/`update` of a repository (or of the platform) is built as the type of
 * the port and passed as it is: `x as Type`, `x as Parameters<Port['create']>[0]` hide a field that is missing or named otherwise, and `x as Type['field']`
 * turns a free text into a closed value without checking it. A widening that checks nothing wrong (`as string[]`, `as const`) is not the class.
 */
export function recordCastProblems(code: string): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  const advice = 'Build the record as `const record: <Type of the port> = { … }` with every field of the type (the identity and the version included, each from its origin) and pass it as it is. A text that must be a closed value is checked (`if (value !== \'a\' && value !== \'b\') throw …`) and then has the type, or comes typed from the input.';
  for (const match of clean.matchAll(/\bas\s+(?!const\b)[A-Za-z_$][\w$.]*(?:<[^>\n]*>)?\[\s*(?:'[^']*'|"[^"]*"|\d+)\s*\]/gu)) {
    problems.push(`CAST_ON_RECORD (line ${lineOf(clean, match.index ?? 0)}): \`${match[0].trim()}\` casts a value to the type of a field of a record. ${advice}`);
  }
  for (const call of clean.matchAll(/\.(?:create|update)\s*\(/gu)) {
    const open = (call.index ?? 0) + call[0].length - 1;
    const first = callArguments(clean, open).args[0] ?? '';
    const cast = /\bas\s+(?!const\b)([A-Za-z_$][\w$.]*(?:<[\s\S]*>)?(?:\[[^\]]*\])?)\s*$/u.exec(first);
    if (cast && !/\[\s*(?:'[^']*'|"[^"]*"|\d+)\s*\]\s*$/u.test(first)) {
      problems.push(`CAST_ON_RECORD (line ${lineOf(clean, call.index ?? 0)}): the record passed to \`${call[0].slice(0, -1).trim()}\` is cast with \`as ${cast[1]}\`. ${advice}`);
    }
  }
  // d1_229: the whole literal cast to the type (`const record = { … } as Type;`, a `satisfies` before the `as` included), saved by the name it was given.
  const saved = new Set<string>();
  for (const call of clean.matchAll(/\.(?:create|update)\s*\(\s*([A-Za-z_$][\w$]*)\s*[,)]/gu)) saved.add(call[1]);
  for (const declaration of clean.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;\n]+)?=\s*\{/gu)) {
    if (!saved.has(declaration[1])) continue;
    const open = (declaration.index ?? 0) + declaration[0].length - 1;
    const after = clean.slice(blockEnd(clean, open));
    const cast = /^\s*(?:satisfies\s+[^;\n]+?\s+)?as\s+(?!const\b)([A-Za-z_$][\w$.]*(?:<[^;\n]*>)?(?:\[[^\]\n]*\])?)\s*;/u.exec(after);
    if (cast) problems.push(`CAST_ON_RECORD (line ${lineOf(clean, declaration.index ?? 0)}): the record \`${declaration[1]}\` is a literal cast with \`as ${cast[1]}\` and then saved. ${advice}`);
  }
  return problems;
}

/**
 * d1_227: a request service never saves or reads a table: it calls the usecase of its route, which is where the module writes (and where the records
 * the L4 says go with the entity are written too). A repository port in a request is refused, and the repair names the usecases to call.
 */
export function requestRepositoryProblems(code: string, ports: readonly string[], usecases: readonly string[]): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  for (const port of ports) {
    const at = new RegExp(String.raw`\bresolveRepository\b[^;]*?\(\s*[A-Za-z_$][\w$]*\s*,\s*['"]${port}['"]`, 'u').exec(clean);
    if (!at) continue;
    problems.push(`REQUEST_USES_REPOSITORY (line ${lineOf(clean, at.index)}): a request service does not use \`${port}\`: it writes and reads through the usecases of the module${usecases.length ? ` (${usecases.join(', ')})` : ''}. Call the usecase of the route with its input and return its output. If the text of the contract says this route records something, the usecase it calls does it: do not record it here.`);
  }
  return problems;
}

/**
 * d1_251: a request service imports only usecases that are defs of the module. A usecase that left the plan (the def is gone) can still have its code
 * on disk, and a model that saw it imported it (my_conduct → listPersonalConduct). The module's own usecases are the ones in `usecases`; one the def does
 * not link to the route is still fine (many routes call a usecase the def does not name), one with no def is not. A usecase of another module is not looked at.
 */
export function unknownUsecaseImportProblems(code: string, usecases: readonly string[], ownPrefix: string): string[] {
  if (!usecases.length) return [];
  const known = new Set(usecases);
  const problems: string[] = [];
  for (const specifier of importSpecifiers(code)) {
    const match = specifier.startsWith(ownPrefix) ? /\/layer_2_application\/usecases\/([A-Za-z][A-Za-z0-9]*)\.js$/u.exec(specifier) : null;
    if (match && !known.has(match[1])) problems.push(`USECASE_NOT_IN_MODULE: \`${match[1]}\` is imported from ${specifier}, but the module has no usecase def of that name (its code may be left over from a plan that dropped it). Use a usecase of the module, or build the value from the ones the routes already call.`);
  }
  return problems;
}

const EMPTY_LITERAL = /^(?:''|""|``|\[\s*\]|\{\s*\})$/u;

/**
 * d1_224: a call to a usecase of the module (imported from `usecases/`) fills a required field of its input with an empty literal. An empty
 * string for a string, an empty list for a list, `{}` for an object that has required members: the value was missing and the code made one
 * up (a file written with no text). `{}` for an object of optional members is a value, not a gap, and `0` and `false` are not asked about.
 */
export function emptyRequiredProblems(code: string, inputs: ReadonlyMap<string, readonly M12InputField[]>): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  for (const [fn, fields] of inputs) {
    if (!new RegExp(String.raw`import\s*(?:type\s*)?\{[^}]*\b${fn}\b[^}]*\}\s*from\s*['"][^'"]*/usecases/`, 'u').test(clean)) continue;
    for (const call of clean.matchAll(new RegExp(String.raw`(?<![\w$.])${fn}\s*\(`, 'gu'))) {
      const open = (call.index ?? 0) + call[0].length - 1;
      const first = callArguments(clean, open).args[0] ?? '';
      if (!first.startsWith('{')) continue;
      const inner = first.slice(1, first.lastIndexOf('}'));
      let depth = 0;
      let quote = '';
      let start = 0;
      const properties: string[] = [];
      for (let index = 0; index <= inner.length; index += 1) {
        const char = inner[index];
        if (index < inner.length && quote) {
          if (char === '\\') index += 1;
          else if (char === quote) quote = '';
          continue;
        }
        if (char === '"' || char === "'" || char === '`') quote = char;
        else if (char === '{' || char === '(' || char === '[') depth += 1;
        else if (char === '}' || char === ')' || char === ']') depth -= 1;
        else if ((char === ',' && depth === 0) || index === inner.length) {
          properties.push(inner.slice(start, index));
          start = index + 1;
        }
      }
      for (const property of properties) {
        const pair = /^\s*([A-Za-z_$][\w$]*)\s*:\s*([\s\S]*?)\s*$/u.exec(property);
        if (!pair || !EMPTY_LITERAL.test(pair[2])) continue;
        const field = fields.find(item => item.name === pair[1]);
        if (!field || field.optional) continue;
        const literal = pair[2].replace(/\s+/gu, '');
        const empty = (literal === '[]' && field.kind === 'array')
          || (literal === '{}' && field.kind === 'object' && field.requiredMembers > 0)
          || (['\'\'', '""', '``'].includes(literal) && field.kind === 'string');
        if (!empty) continue;
        const at = new RegExp(String.raw`\b${field.name}\s*:\s*${literal.replace(/[[\]{}()]/gu, '\\$&')}`, 'u').exec(clean.slice(call.index ?? 0));
        problems.push(`EMPTY_REQUIRED_VALUE (line ${lineOf(clean, (call.index ?? 0) + (at?.index ?? 0))}): \`${fn}\` is called with \`${field.name}: ${literal}\`, but \`${field.name}\` is a required field of its input and an empty value is not a value of the field. Do not make one up: if the input of this function does not carry \`${field.name}\`, throw a distinct error that names it (\`throw new AppError('INVALID_INPUT', '${field.name} is missing', 400)\`) and write nothing.`);
      }
    }
  }
  return problems;
}

/** One entity the usecase records with the entity it writes, and the port that creates it. */
export interface M12ChildRecord {
  entityId: string;
  port: string;
  /** d1_413 s6b: the parent owns this child (`def.data.children`). Absent or false: the operation adds the record (`affects`). */
  owned?: boolean;
}

/**
 * d1_221: the usecase records each added record (`affects`, `owned` not set) with the entity it writes, on every operation: the repository
 * of the port is resolved and `<repository>.create(` is called, and when the usecase makes calls of a connection (an outside parent) the
 * record comes after the last of them, since the L4 says it is written once the outside system accepts. Reading the port, importing it or
 * naming it does not count. The same rule holds for an owned child on `create`, on any other operation, and when the operation is absent.
 * d1_413 s6b: an owned child (`def.data.children`) on `update` or `transition` stays stored. The only refusal is `<repository>.create(`
 * (`CHILD_CREATED_ON_UPDATE`). Resolving the port, or reading it, is allowed and not required.
 */
export function childRecordProblems(code: string, records: readonly M12ChildRecord[], afterOperations: readonly string[], operation?: string): string[] {
  const clean = withoutComments(code);
  const problems: string[] = [];
  const laterWrite = operation === 'update' || operation === 'transition';
  for (const record of records) {
    const bound = new RegExp(String.raw`(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*(?:await\s+)?resolveRepository\s*<\s*${record.port}\s*>`, 'u').exec(clean)?.[1] ?? '';
    const create = bound ? new RegExp(String.raw`\b${bound}\s*\.\s*create\s*\(`, 'u').exec(clean) : null;
    if (laterWrite && record.owned === true) {
      if (create) {
        problems.push(`CHILD_CREATED_ON_UPDATE: ${record.entityId} is created only by the usecase that creates its parent. The stored child records stay as they are, unless the L4 says this operation changes them. Never create a child record.`);
      }
      continue;
    }
    if (!create) {
      problems.push(`CHILD_RECORD_MISSING: the usecase must record ${record.entityId} with the entity it writes: \`const repository = resolveRepository<${record.port}>(ctx, '${record.port}')\` (with the \`bound\` context when in a transaction) and \`await repository.create(…)\`. Reading it, or importing the port, is not recording.`);
      continue;
    }
    const last = Math.max(-1, ...afterOperations.map(operation => {
      let at = -1;
      for (const match of clean.matchAll(new RegExp(String.raw`\.${operation}\s*\(`, 'gu'))) at = match.index ?? at;
      return at;
    }));
    if (last >= 0 && create.index < last) {
      problems.push(`CHILD_RECORD_BEFORE_CALL: ${record.entityId} is recorded only after the outside system accepts: move \`create\` after the call to ${afterOperations.join(', ')}.`);
    }
  }
  return problems;
}

/** The fields the output type of one operation has, over every member of a union (d1_313). */
export interface M12GatewayOutput {
  operationId: string;
  fields: readonly string[];
}

/** Member names of a one-line object type or union of object types (`{ success: true; name: string } | { success: false; reason: string }`). Null when a member is not a plain object type. */
export function typeMemberNames(body: string): string[] | null {
  const names = new Set<string>();
  let depth = 0;
  let current = '';
  const flush = (): boolean => {
    const text = current.trim();
    current = '';
    if (!text) return true;
    const match = /^(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*(?::|$)/u.exec(text);
    if (!match) return false;
    names.add(match[1]);
    return true;
  };
  for (const char of body) {
    if (char === '{') {
      depth += 1;
      if (depth > 2) return null;
      if (depth === 1) current = '';
      else current += char;
    } else if (char === '}') {
      if (depth === 2) current += char;
      depth -= 1;
      if (depth === 0) { if (!flush()) return null; }
      else if (depth < 0) return null;
    } else if ((char === ';' || char === ',') && depth === 1) {
      if (!flush()) return null;
    } else if (depth >= 1) {
      current += char;
    } else if (char !== '|' && !/\s/u.test(char)) {
      return null;
    }
  }
  return depth === 0 && names.size > 0 ? [...names] : null;
}

/**
 * d1_347: the receivers of a connection call in the file. The old ones are the port `gateway` / `<X>Gateway`; the platform client `cm(ctx)` (P:l1/server/layer_1_external/connections/cm) is
 * either called in place (`cm(ctx).op(`) or held in a variable (`const client = cm(ctx)`). A gate that looks for the call looks through all of them.
 */
export function connectionReceivers(clean: string): string {
  const held = [...clean.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*cm\s*\(/gu)].map(match => match[1].replace(/\$/gu, '\\$'));
  return ['gateway', '[A-Za-z_$][\\w$]*Gateway', 'cm\\s*\\([^()]*\\)', ...held].join('|');
}

/** The members of the `ConnectionResult` the platform client returns (`cm(ctx).op()` never throws). */
const CONNECTION_RESULT_MEMBERS = new Set(['ok', 'output', 'code', 'message', 'missing']);

/**
 * d1_313: a field read from the answer of a gateway call that no member of the catalog's output type has: `'result' in identity`, `identity.reportedName`. The `in` form
 * compiles whatever the name is, and the usecase then fails at run time on every answer (updateTelegramBot threw 502 on every check).
 */
export function gatewayOutputFieldProblems(code: string, outputs: readonly M12GatewayOutput[]): string[] {
  const clean = withoutComments(code);
  const problems: string[] = [];
  for (const output of outputs) {
    const known = new Set(output.fields);
    const assigned = [...clean.matchAll(new RegExp(`\\b(?:const|let)\\s+([A-Za-z_$][\\w$]*)(?:\\s*:[^=]+)?\\s*=\\s*await\\s+(?:gateway|[A-Za-z_$][\\w$]*Gateway)\\s*\\.${output.operationId}\\s*\\(`, 'gu'))].map(match => match[1]);
    for (const variable of new Set(assigned)) {
      const read = new Set<string>();
      for (const match of clean.matchAll(new RegExp(`['"]([A-Za-z_$][\\w$]*)['"]\\s+in\\s+${variable.replace(/\$/gu, '\\$')}\\b`, 'gu'))) read.add(match[1]);
      for (const match of clean.matchAll(new RegExp(`(?<![\\w$.])${variable.replace(/\$/gu, '\\$')}\\s*\\??\\.([A-Za-z_$][\\w$]*)`, 'gu'))) read.add(match[1]);
      for (const match of clean.matchAll(new RegExp(`(?<![\\w$.])${variable.replace(/\$/gu, '\\$')}\\s*\\[\\s*['"]([A-Za-z_$][\\w$]*)['"]\\s*\\]`, 'gu'))) read.add(match[1]);
      for (const field of [...read].sort()) {
        if (!known.has(field)) problems.push(`GATEWAY_OUTPUT_FIELD: \`${variable}\` is the answer of \`gateway.${output.operationId}\`; its type has only ${[...known].map(name => `\`${name}\``).join(', ')}, and the file reads \`${field}\`. Read the fields the catalog type names (each member of a union is an answer the call can give).`);
      }
    }
    // d1_347: the answer of `cm(ctx).<op>(…)` is a `ConnectionResult`: the output is under `.output`, and the result has only ok, output, code, message.
    const results = [...clean.matchAll(new RegExp(`\\b(?:const|let)\\s+([A-Za-z_$][\\w$]*)(?:\\s*:[^=]+)?\\s*=\\s*await\\s+(?:${connectionReceivers(clean)})\\s*\\.${output.operationId}\\s*\\(`, 'gu'))].map(match => match[1]).filter(variable => !assigned.includes(variable));
    for (const variable of new Set(results)) {
      const name = variable.replace(/\$/gu, '\\$');
      for (const match of clean.matchAll(new RegExp(`(?<![\\w$.])${name}\\s*\\??\\.([A-Za-z_$][\\w$]*)`, 'gu'))) {
        if (!CONNECTION_RESULT_MEMBERS.has(match[1])) problems.push(`GATEWAY_RESULT_FIELD: \`${variable}\` is the \`ConnectionResult\` of \`cm(ctx).${output.operationId}\`: it has \`ok\`, \`output\`, \`code\` and \`message\`, and the file reads \`${variable}.${match[1]}\`. The answer of the operation is under \`${variable}.output\`.`);
      }
      const read = new Set<string>();
      for (const match of clean.matchAll(new RegExp(`(?<![\\w$.])${name}\\s*\\??\\.output\\s*\\??\\.([A-Za-z_$][\\w$]*)`, 'gu'))) read.add(match[1]);
      for (const match of clean.matchAll(new RegExp(`['"]([A-Za-z_$][\\w$]*)['"]\\s+in\\s+${name}\\s*\\.output\\b`, 'gu'))) read.add(match[1]);
      for (const field of [...read].sort()) {
        if (!known.has(field)) problems.push(`GATEWAY_OUTPUT_FIELD: \`${variable}.output\` is the answer of \`cm(ctx).${output.operationId}\`; its type has only ${[...known].map(name => `\`${name}\``).join(', ')}, and the file reads \`${field}\`.`);
      }
    }
  }
  return problems;
}

/**
 * d1_318: `null!` and `undefined!` assert a value the type does not allow: the compiler accepts it and the value is still missing at run time (a screen that read
 * `null` broke; a create wrote `lastCheck: undefined!` to satisfy a required type). Measured on every generated module of the repository (s0): 7 occurrences, all
 * leaks, none legitimate; `!=`/`!==` comparisons are not matched. For the files the model writes (usecase, request service, process).
 */
export function typeLeakProblems(code: string): string[] {
  const hits = [...codeOnly(code).matchAll(/\b(null|undefined)\s*!(?!=)/gu)].map(match => match[1]);
  if (!hits.length) return [];
  return [`TYPE_LEAK: \`${[...new Set(hits)].map(word => `${word}!`).join('`, `')}\` asserts a value the type does not allow. Give the field the shape its type has: an optional field is left out, a required text is '', and a required object with no empty form is a gap of the source (say it), never \`null!\` or \`undefined!\`.`];
}

/** One call of a connection that the usecase consumes. */
export interface M12ConsumerCall {
  connectionId: string;
  operationId: string;
}

/**
 * d1_219: the usecase the def names `consumer` of a call makes it: `gateway.<operation>(` is in the file. An import, a comment or the
 * name of the gateway does not count (the mold of `WORKFLOW_STEP_WITHOUT_CALL`, d1_204).
 */
export function consumerCallProblems(code: string, calls: readonly M12ConsumerCall[]): string[] {
  const clean = withoutComments(code);
  return calls
    .filter(call => !new RegExp(`\\.${call.operationId}\\s*\\(`, 'u').test(clean))
    .map(call => `GATEWAY_CALL_MISSING: the def names this usecase the consumer of ${call.connectionId}.${call.operationId}: the file must call \`gateway.${call.operationId}(input, ctx)\` on the \`${gatewayNameOf(call.connectionId)}\`. Importing the gateway type is not a call.`);
}

/** `data.calls` of the usecase def: for one call, where each required field of its input comes from. */
export interface M12CallInputs {
  call: string;
  input: ReadonlyArray<{ field: string; from: { kind: 'input'; field: string } | { kind: 'entity'; entity: string; field: string; idFrom: string } }>;
}

/** The sentence the context gives for one source, and the gate repeats. */
export function callInputSourceText(from: M12CallInputs['input'][number]['from']): string {
  return from.kind === 'input'
    ? `the field \`${from.field}\` of the usecase input`
    : `the field \`${from.field}\` of the ${from.entity} record that the id \`${from.idFrom}\` of the input points to (read that record through its port; when \`${from.idFrom}\` is absent the value is the empty text \`''\`)`;
}

/**
 * d1_269: each field the def says the call needs from a source is built by the file: the name is a key of an object, or assigned, and a source that reads a
 * record shows the id it reads by and the port of that entity. The compiler checks the name against the operation (d1_268); this checks the file does not leave the
 * field to the type of the usecase input, which the route cannot fill.
 */
export function gatewayInputFieldProblems(code: string, calls: readonly M12CallInputs[]): string[] {
  const clean = withoutComments(code);
  const problems: string[] = [];
  for (const call of calls) {
    const operation = call.call.split('.')[1] ?? call.call;
    for (const item of call.input) {
      const set = new RegExp(`(?:[{,]\\s*|\\.)${item.field}\\s*(?::|=[^=])|[{,]\\s*${item.field}\\s*[,}]`, 'u').test(clean);
      const reads = item.from.kind !== 'entity'
        || (new RegExp(`\\b${item.from.idFrom}\\b`, 'u').test(clean) && new RegExp(`Repository\\s*>\\s*\\(`, 'u').test(clean) && clean.includes(`${item.from.entity}Repository`));
      if (set && reads) continue;
      problems.push(`GATEWAY_INPUT_FIELD_MISSING: the def says \`${item.field}\` of ${call.call} comes from ${callInputSourceText(item.from)}: the file must build \`${item.field}\` for \`gateway.${operation}(\` from it, and not leave it to the type of the usecase input.`);
    }
  }
  return problems;
}

/**
 * d1_268: the input of a call to an outside operation is typed by the operation (`<Op>Input` of the declaration), and the compiler checks its fields; a cast
 * of the argument (`request as GatewayListInput`) switches that check off. listRepositoryEntry built `{}`, set `path` where the operation asks `caminho`, cast it, and
 * it compiled. A top-level `as` in the first argument of `gateway.<operation>(` is refused: build the input as the type, field by field.
 */
export function gatewayInputCastProblems(code: string, operations: readonly string[]): string[] {
  const clean = withoutComments(code);
  const problems: string[] = [];
  for (const operation of operations) {
    for (const match of clean.matchAll(new RegExp(`(?<![\\w$.])(?:${connectionReceivers(clean)})\\s*\\.${operation}\\s*\\(`, 'gu'))) {
      let depth = 0;
      let argument = '';
      for (let at = (match.index ?? 0) + match[0].length; at < clean.length; at += 1) {
        const char = clean[at];
        if (char === '(' || char === '{' || char === '[') depth += 1;
        else if (char === ')' || char === '}' || char === ']') { if (depth === 0) break; depth -= 1; }
        else if (char === ',' && depth === 0) break;
        if (depth === 0) argument += char;
      }
      if (/(?:^|[\s)\]}])as\s+[A-Za-z_$]/u.test(argument)) {
        problems.push(`GATEWAY_INPUT_CAST: the input of \`gateway.${operation}(\` is cast (\`as\`): the cast hides a field the operation does not have. Build the input as the type of the operation (\`const request: <Op>Input = { ... }\`, or pass a value that already has it) so the compiler checks every name.`);
        break;
      }
    }
  }
  return problems;
}

/** One event a usecase publishes, and the function of the generated `outbound.ts` that does it. */
export interface M12EventPublisher {
  eventId: string;
  fn: string;
}

/** The arguments of the call whose `(` is at `open`, split at the top level, and the index after its `)`. */
function callArguments(text: string, open: number): { args: string[]; end: number } {
  const args: string[] = [];
  let depth = 0;
  let quote = '';
  let start = open + 1;
  for (let index = open; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') {
      depth -= 1;
      if (depth === 0) {
        const last = text.slice(start, index).trim();
        if (last) args.push(last);
        return { args, end: index + 1 };
      }
    } else if (char === ',' && depth === 1) {
      args.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  return { args, end: text.length };
}

/** Index after the `}` that closes the block opened at `open`, with strings skipped. */
function blockEnd(text: string, open: number): number {
  let depth = 0;
  let quote = '';
  for (let index = open; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return text.length;
}

/** The position sits in a `try { … }` block that has a `catch`: the catch would hold a refusal the transaction must see. */
function insideTryWithCatch(text: string, position: number): boolean {
  for (const match of text.matchAll(/\btry\s*\{/gu)) {
    const open = (match.index ?? 0) + match[0].length - 1;
    if (open > position) break;
    const end = blockEnd(text, open);
    if (position < end && /^\s*catch\b/u.test(text.slice(end))) return true;
  }
  return false;
}

/** `const bound: RequestContext = { ...ctx, data: { ...ctx.data, moduleData: tx } }`: the context a transaction binds, with nothing else changed. */
function boundContextDeclared(code: string, name: string): boolean {
  const escaped = name.replace(/\$/gu, '\\$');
  return new RegExp(`(?:const|let)\\s+${escaped}\\b[^=]*=\\s*\\{\\s*\\.\\.\\.ctx\\s*,\\s*data\\s*:\\s*\\{\\s*\\.\\.\\.ctx\\.data\\s*,\\s*moduleData\\s*:\\s*[\\w$]+\\s*\\}\\s*\\}`, 'u').test(code);
}

/**
 * d1_216: the usecase that does the `on` of an event publishes it. The call must be in the file (an import does not count), awaited and
 * not caught, with the context the transaction binds. The platform refuses an event whose module is not the one running, and queues it
 * in the transaction of that context: `ctx` outside the transaction, a literal or a copy that sets `moduleId` would break one or the other.
 */
export function eventPublishProblems(code: string, publishers: readonly M12EventPublisher[]): string[] {
  const clean = withoutComments(code);
  const problems: string[] = [];
  const inTransaction = /\.runInTransaction\s*\(/u.test(clean);
  for (const publisher of publishers) {
    const calls = [...clean.matchAll(new RegExp(`(?<![\\w$.])${publisher.fn}\\s*\\(`, 'gu'))];
    if (calls.length === 0) {
      problems.push(`EVENT_NOT_PUBLISHED: the usecase must publish ${publisher.eventId}: call \`await ${publisher.fn}(record, bound)\` after the write, inside \`ctx.data.moduleData.runInTransaction\`. Importing ${publisher.fn} is not a call.`);
      continue;
    }
    for (const match of calls) {
      const open = (match.index ?? 0) + match[0].length - 1;
      const { args, end } = callArguments(clean, open);
      if (!/\bawait\s+$/u.test(clean.slice(0, match.index)) || /^\s*\.\s*(catch|then)\b/u.test(clean.slice(end)) || insideTryWithCatch(clean, match.index ?? 0)) {
        problems.push(`EVENT_PUBLISH_SWALLOWED: ${publisher.fn} must be awaited and its error must go through: a refused event throws and the transaction rolls back. No .catch, no .then, no try/catch around the call, no call without await.`);
      }
      const context = args[1] ?? '';
      if (context === 'ctx') {
        problems.push(`EVENT_OUTSIDE_TRANSACTION: ${publisher.fn} must receive the \`bound\` context of the transaction, not \`ctx\`: the event commits or rolls back with the write only through it.`);
      } else if (!/^[A-Za-z_$][\w$]*$/u.test(context) || !boundContextDeclared(clean, context)) {
        problems.push(`EVENT_CONTEXT_FORGED: the context argument of ${publisher.fn} must be the variable \`const bound: RequestContext = { ...ctx, data: { ...ctx.data, moduleData: tx } }\` of the runInTransaction callback. Not a literal, not a copy that sets moduleId.`);
      } else if (!inTransaction) {
        problems.push(`EVENT_OUTSIDE_TRANSACTION: ${publisher.fn} runs outside ctx.data.moduleData.runInTransaction.`);
      }
    }
  }
  return [...new Set(problems)];
}

/**
 * A transition usecase that never writes the state it leads to. The repository's `transition(record, id)` stores the
 * record as given (the id is a label), so a usecase that passes the read record unchanged bumps the version and
 * leaves the state where it was (confirmarConsulta kept `scheduled`, agendaClinica 07/10).
 */
export function transitionTargetProblems(code: string, transition?: { transitionId: string; to: string }): string[] {
  if (!transition || !transition.to) return [];
  if (code.includes(`'${transition.to}'`) || code.includes(`"${transition.to}"`)) return [];
  return [`Transition ${transition.transitionId} leads to '${transition.to}', and the file never writes that state: set it on the record (\`status: '${transition.to}'\`, with the payload fields) before \`repository.transition(record, '${transition.transitionId}')\`, which stores the record as given.`];
}

/**
 * d1_259 s1c: the arrival of a message from outside moves a record only through the process transitions the def lists. What the file assigns to the
 * state field must be one of the states they lead to, as a literal chosen by the state the arrival names: not a value read from the input, not a state the
 * transitions start from, not an expression with no such literal (d1_272: unless the def says the message carries the state, `stateFrom`, and the expression
 * writes every state as a literal, choosing by that field). A state no transition leads to is not written. An arrival that does not move the state
 * assigns nothing to the field, and passes.
 */
export function arrivalTransitionProblems(
  code: string,
  arrival?: { transitions: ReadonlyArray<{ transitionId: string; to: string; from?: readonly string[] }>; stateField: string; stateFrom?: string },
): string[] {
  if (!arrival || arrival.transitions.length === 0) return [];
  const problems: string[] = [];
  // d1_264: a message from outside carries no version of the record: the input has none, and the arrival acts on the record the file reads.
  const inputBody = /\binterface\s+\w*Input\b[^{]*\{([^}]*)\}/u.exec(codeOnly(code))?.[1] ?? '';
  if (/\binput\s*\.\s*version\b/u.test(codeOnly(code)) || /(?:^|[;\n{,])\s*version\s*\??\s*:/u.test(inputBody)) {
    problems.push('ARRIVAL_VERSION_IN_INPUT: the arrival of a message from outside carries no version of the record, so the input declares no `version` and the file never reads `input.version`. Read the record, apply the transition to it and let the repository keep the version.');
  }
  const targets = [...new Set(arrival.transitions.map(item => item.to))];
  const starts = new Set(arrival.transitions.flatMap(item => item.from ?? []).filter(state => !targets.includes(state)));
  const field = arrival.stateField;
  if (!field || !/^[A-Za-z_$][\w$]*$/u.test(field)) return problems;
  const structure = codeOnly(code);
  for (const match of structure.matchAll(new RegExp(`(?<![\\w$.])${field}\\s*:`, 'gu'))) {
    const from = (match.index ?? 0) + match[0].length;
    let depth = 0;
    let end = from;
    for (; end < structure.length; end += 1) {
      const char = structure[end];
      if (char === '{' || char === '(' || char === '[') depth += 1;
      else if (char === '}' || char === ')' || char === ']') { if (depth === 0) break; depth -= 1; }
      else if (char === ',' && depth === 0) break;
    }
    const expression = code.slice(from, end);
    const names = [...expression.matchAll(/(['"])([^'"]*)\1/gu)].map(item => item[2]);
    const readsInput = new RegExp(`\\binput\\s*(?:\\.|\\[\\s*['"])\\s*${field}\\b`, 'u').test(expression);
    // d1_272: when the message carries the state it names (`stateFrom`), reading that field is how the transition is chosen, as long as the expression
    // writes every state the transitions lead to as a literal (`input.status === 'ready' ? 'ready' : 'refused'`). The field alone (`status: input.status`) writes none.
    const choosesByMessage = !!arrival.stateFrom && targets.every(name => names.includes(name));
    if ((readsInput && !choosesByMessage) || !names.some(name => targets.includes(name)) || names.some(name => starts.has(name))) {
      problems.push(`ARRIVAL_STATE_SET_DIRECTLY: \`${field}:${expression.trim() ? ` ${expression.trim().slice(0, 80)}` : ''}\` does not set the state through a transition: the arrival moves the record only through ${arrival.transitions.map(item => item.transitionId).join(', ')}, so ${field} is set to one of '${targets.join("', '")}' as a literal, never read from the input and never to a state the transitions start from.`);
    }
  }
  return problems;
}

/** A rule whose text names a parent of the usecase entity (`itensSomenteEmComandaAberta` → the Comanda of an item). */
export interface M12ParentRule {
  ruleId: string;
  /** Parent entity → its repository port (`Comanda` → `ComandaRepository`). */
  parents: ReadonlyArray<{ entityId: string; port: string }>;
}

/**
 * A rule about a parent record that the file names but does not enforce: its ruleId is there, the parent is never
 * read. createItemComanda put `ruleId: 'itensSomenteEmComandaAberta'` on a "comanda and item are required" check and
 * never read the comanda, so an item was launched in a closed comanda. Naming the rule obliges reading the parent.
 */
export function parentRuleProblems(code: string, parentRules: readonly M12ParentRule[]): string[] {
  const problems: string[] = [];
  for (const rule of parentRules) {
    if (!code.includes(`'${rule.ruleId}'`) && !code.includes(`"${rule.ruleId}"`)) continue;
    for (const parent of rule.parents) {
      if (new RegExp(`\\bresolveRepository\\s*<\\s*${parent.port}\\s*>`, 'u').test(code)) continue;
      problems.push(`Rule ${rule.ruleId} is about the ${parent.entityId} of this record, and the file never reads it: resolve \`resolveRepository<${parent.port}>(ctx, '${parent.port}')\`, read that ${parent.entityId} and check its state. A ruleId put on another check does not enforce the rule.`);
    }
  }
  return problems;
}

/** Top-level members of the exported `…Input` interface of a usecase file; empty when there is none. */
export function inputMembers(code: string): string[] {
  const at = /export\s+interface\s+\w+Input\b[^{]*\{/u.exec(code);
  if (!at) return [];
  const out: string[] = [];
  let depth = 1;
  let lineDepth = 1;
  let line = '';
  const take = (): void => {
    const member = lineDepth === 1 ? /^\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*:/u.exec(line) : null;
    if (member) out.push(member[1]);
  };
  for (let index = (at.index ?? 0) + at[0].length; index < code.length && depth > 0; index += 1) {
    const char = code[index];
    if (char === '\n') {
      take();
      line = '';
      lineDepth = depth;
      continue;
    }
    line += char;
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
  }
  take();
  return out;
}

/**
 * A usecase that reads an input member its own `…Input` interface does not declare. The interface extends
 * `Record<string, unknown>`, so the read compiles and is `undefined` at run time: createComanda declared only
 * `mesaId` (the number is the system's) and then required `input.number`, so no comanda could be opened (07/10).
 * Reads through a name bound to the input (`const raw = input;`) count too.
 */
export function undeclaredInputProblems(source: string): string[] {
  // A comment that ends a sentence with `input.` and is followed by code read as a member access (`input.const`, d1_196).
  const code = source.replace(/\/\*[\s\S]*?\*\//gu, ' ').replace(/(^|[^:'"`])\/\/[^\n]*/gu, '$1');
  const declared = new Set(inputMembers(source));
  if (declared.size === 0) return [];
  const roots = new Set(['input']);
  for (const match of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*input\b\s*(?:as\s+[^;\n]+)?;/gu)) roots.add(match[1]);
  const rootList = [...roots].join('|');
  const read = new Set<string>();
  for (const match of code.matchAll(new RegExp(`\\b(?:${rootList})\\s*\\??\\.\\s*([A-Za-z_$][\\w$]*)`, 'gu'))) read.add(match[1]);
  for (const match of code.matchAll(new RegExp(`\\b(?:${rootList})\\s*\\[\\s*['"]([A-Za-z_$][\\w$]*)['"]\\s*\\]`, 'gu'))) read.add(match[1]);
  const extra = [...read].filter(name => !declared.has(name));
  return extra.length
    ? [`The file reads ${extra.map(name => `\`input.${name}\``).join(', ')}, which its input interface does not declare: no caller sends it, so it is always undefined. A value the system sets (a number from a sequence, the initial state) is calculated here (for a sequence: list the records and take the highest number plus one), never read from the input.`]
    : [];
}

/**
 * A list usecase that declares a filter in its input and never reads it (listItemComanda took `comandaId` and
 * returned the items of every comanda). A member counts as read through `input.<name>`, through a name bound to the
 * input (`const raw: Record<string, unknown> = input; raw.<name>`), or by destructuring one of them.
 */
export function listFilterProblems(code: string): string[] {
  const roots = new Set(['input']);
  for (const match of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*input\b\s*(?:as\s+[^;\n]+)?;/gu)) roots.add(match[1]);
  const rootList = [...roots].join('|');
  const unread: string[] = [];
  for (const member of inputMembers(code)) {
    if (member === 'page' || member === 'pageSize') continue;
    const property = new RegExp(`\\b(?:${rootList})\\s*\\??\\.\\s*${member}\\b|\\b(?:${rootList})\\s*\\[\\s*['"]${member}['"]\\s*\\]`, 'u');
    const destructured = new RegExp(`\\{[^}]*\\b${member}\\b[^}]*\\}\\s*(?::[^=;]+)?=\\s*(?:${rootList})\\b`, 'u');
    if (!property.test(code) && !destructured.test(code)) unread.push(member);
  }
  return unread.length
    ? [`The list declares the filter(s) ${unread.map(name => `\`${name}\``).join(', ')} in its input and never applies them: a caller that passes one gets every record. Apply each filter the input declares (a filter that is absent from the call does not narrow), or drop it from the input when the l4 capabilities do not list it.`]
    : [];
}

const IMPORT_SPECIFIER = /\b(?:import|export)\s[^'"]*?\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\bimport\s+['"]([^'"]+)['"]/gu;

/**
 * A Node built-in reached from the file (`import … from 'node:fs'`, `import('node:fs')`, `require('node:fs')`). Only
 * a module specifier counts: a local named `node` (`let node: unknown`, as the MDM recipe writes) is not an import.
 */
export function usesNodeBuiltin(code: string): boolean {
  return importSpecifiers(code).some(specifier => specifier.startsWith('node:')) || /\brequire\s*\(\s*['"]node:/u.test(code);
}

export function importSpecifiers(code: string): string[] {
  const out: string[] = [];
  for (const match of code.matchAll(IMPORT_SPECIFIER)) out.push(match[1] ?? match[2] ?? match[3] ?? '');
  return out;
}

/** Parameters of the exported usecase function, counted at depth 0 of its parameter list; -1 when not found. */
export function usecaseParameterCount(code: string, functionName: string): number {
  const at = new RegExp(`export\\s+async\\s+function\\s+${functionName}\\s*\\(`, 'u').exec(code);
  if (!at) return -1;
  let depth = 0;
  let count = 0;
  let seen = false;
  for (let index = (at.index ?? 0) + at[0].length; index < code.length; index += 1) {
    const char = code[index];
    if (char === '(' || char === '{' || char === '[' || char === '<') depth += 1;
    else if (char === ')' && depth === 0) return seen ? count + 1 : 0;
    else if (char === ')' || char === '}' || char === ']' || (char === '>' && code[index - 1] !== '=')) depth -= 1;
    else if (char === ',' && depth === 0) {
      // A trailing comma before `)` is not a parameter.
      const rest = code.slice(index + 1).trimStart();
      if (rest.startsWith(')')) continue;
      count += 1;
    } else if (!/\s/u.test(char)) seen = true;
  }
  return -1;
}

const OUTBOUND_GATEWAY = '/layer_1_external/adapters/integration/outbound.js';

/** `<connectionId>` with the first letter upper, plus `Gateway`. */
export function gatewayNameOf(connectionId: string): string {
  return `${connectionId.charAt(0).toUpperCase()}${connectionId.slice(1)}Gateway`;
}

export interface M12ConnectionRow {
  connectionId: string;
  operationId: string;
  consumer: string;
  effect?: string;
  entityRefs: string[];
}

/** Rows of `integrationOutbound.data.connections` that name a connection and an operation. */
export function connectionRowsOf(data: unknown): M12ConnectionRow[] {
  if (!data || typeof data !== 'object') return [];
  const rows = (data as { connections?: unknown }).connections;
  if (!Array.isArray(rows)) return [];
  const out: M12ConnectionRow[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const record = row as { connectionId?: unknown; operationId?: unknown; consumer?: unknown; effect?: unknown; entityRefs?: unknown };
    const connectionId = typeof record.connectionId === 'string' ? record.connectionId : '';
    const operationId = typeof record.operationId === 'string' ? record.operationId : '';
    const consumer = typeof record.consumer === 'string' ? record.consumer : '';
    if (!/^[A-Za-z_$][\w$]*$/u.test(connectionId) || !/^[A-Za-z_$][\w$]*$/u.test(operationId)) continue;
    const entityRefs = Array.isArray(record.entityRefs) ? record.entityRefs.filter((item): item is string => typeof item === 'string') : [];
    const effect = typeof record.effect === 'string' && record.effect ? record.effect : undefined;
    out.push({ connectionId, operationId, consumer, effect, entityRefs });
  }
  return out;
}

type M12PortUnit = { definition: { artifactType: string; artifactId: string; data: unknown } };

/** Entity ids whose `domainEntity` has `storageTarget: 'external'`. */
export function externalEntityIds(units: readonly M12PortUnit[]): Set<string> {
  const ids = new Set<string>();
  for (const unit of units) {
    if (unit.definition.artifactType !== 'domainEntity') continue;
    const data = unit.definition.data as { storageTarget?: unknown; entityId?: unknown };
    if (data.storageTarget === 'external' && typeof data.entityId === 'string' && data.entityId) ids.add(data.entityId);
  }
  return ids;
}

/**
 * Repository port names of the module. A port of an `external` entity is omitted: that entity has no local port.
 */
export function repositoryPortNames(units: readonly M12PortUnit[], nameOf: (unit: M12PortUnit) => string): string[] {
  const external = externalEntityIds(units);
  const names: string[] = [];
  for (const unit of units) {
    if (unit.definition.artifactType !== 'repositoryPort') continue;
    const entityId = String((unit.definition.data as { entityId?: unknown }).entityId ?? '');
    if (external.has(entityId)) continue;
    const name = nameOf(unit);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** `<Entity>Repository` when the usecase entity is `external`; otherwise undefined. */
export function externalRepositoryPort(units: readonly M12PortUnit[], entityId: string): string | undefined {
  return entityId && externalEntityIds(units).has(entityId) ? `${entityId}Repository` : undefined;
}

/** Gateway names of the module, one per `connectionId` on its `integrationOutbound` defs. */
export function moduleGatewayNames(units: readonly { definition: { artifactType: string; data: unknown } }[]): string[] {
  const names: string[] = [];
  for (const unit of units) {
    if (unit.definition.artifactType !== 'integrationOutbound') continue;
    for (const row of connectionRowsOf(unit.definition.data)) {
      const name = gatewayNameOf(row.connectionId);
      if (!names.includes(name)) names.push(name);
    }
  }
  return names;
}

/** Names a file imports from a repository port or from a known connection gateway. */
export function portImports(code: string, knownGateways?: readonly string[]): Set<string> {
  const out = new Set<string>();
  const allowed = new Set(knownGateways ?? []);
  for (const match of code.matchAll(/\bimport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/gu)) {
    const fromPort = match[2].includes('/layer_2_application/ports/');
    const fromGateway = match[2].includes(OUTBOUND_GATEWAY);
    if (!fromPort && !fromGateway) continue;
    for (const part of match[1].split(',')) {
      const name = part.replace(/^\s*type\s+/u, '').split(/\s+as\s+/u).pop()?.trim();
      if (!name) continue;
      if (fromGateway && !allowed.has(name)) continue;
      out.add(name);
    }
  }
  return out;
}

/**
 * A usecase, request or workflow that reaches a connection outside its gateway.
 * The message names the gateway the file should resolve.
 */
export function gatewayBypassProblems(code: string): string[] {
  const names = new Set<string>();
  for (const match of code.matchAll(/\bimport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/gu)) {
    if (match[2].includes('callConnection')) names.add('callConnection');
    for (const part of match[1].split(',')) {
      const name = part.replace(/^\s*type\s+/u, '').split(/\s+as\s+/u).pop()?.trim();
      if (name === 'callConnection' || name === 'fetch' || name === 'XMLHttpRequest') names.add(name);
    }
  }
  for (const match of code.matchAll(/\bimport\s+(?:type\s+)?([A-Za-z_$][\w$]*)\s*from\s*['"]([^'"]+)['"]/gu)) {
    if (match[1] === 'callConnection' || match[1] === 'fetch' || match[1] === 'XMLHttpRequest' || match[2].includes('callConnection')) names.add(match[1]);
  }
  if (/\bcallConnection\s*\(/u.test(code)) names.add('callConnection');
  if (/\bfetch\s*\(/u.test(code)) names.add('fetch');
  if (/\bXMLHttpRequest\b/u.test(code)) names.add('XMLHttpRequest');
  if (names.size === 0) return [];
  const listed = [...names].map(name => `\`${name}\``).join(', ');
  return [`GATEWAY_BYPASS: ${listed} reaches a connection outside its gateway. For the cm connection the call is \`cm(ctx).<operation>(input)\` of the platform client (it returns a ConnectionResult, it never throws). Otherwise resolve the gateway (\`resolveRepository<<Connection>Gateway>(ctx, '<Connection>Gateway')\`, imported from \`layer_1_external/adapters/integration/outbound.js\`) and call its method. Do not write HTTP.`];
}

/**
 * Repository problems: a repository type declared in the file, or a `resolveRepository<X>` whose X is not imported
 * from a port. Either one hides the entity's field names from the compiler (fecharComanda read `item.quantity`
 * through its own `ItemComandaRepository`; the field is `details.quantidade`).
 */
export function repositoryProblems(code: string, knownPorts?: readonly string[], knownGateways?: readonly string[], externalPort?: string): string[] {
  const problems: string[] = [];
  const externalRefusal = (name: string): string => `\`${name}\` is not a repository of this module. The entity is kept outside the module: read and write it only through the connection gateway (\`resolveRepository<<Connection>Gateway>(ctx, '<Connection>Gateway')\`, imported from \`layer_1_external/adapters/integration/outbound.js\`). Do not use a table or \`ctx.mdm\` for it.`;
  // aprovarDespesa typed `resolveRepository<{ get(id: string): … }>(ctx, 'ColaboradorRepository')`: an inline type
  // escapes the port check below, and that port does not exist (Colaborador lives in the MDM), so every call threw.
  if (/\bresolveRepository\s*<\s*\{/u.test(code)) {
    problems.push('Do not type a repository inline (`resolveRepository<{ … }>`): use a port of this module, imported from layer_2_application/ports. An entity kept in the platform MDM has no port: read it with `ctx.mdm.entity.get`.');
  }
  if (knownPorts) {
    // Lazy up to the call: the type argument may itself hold `<…>` (`Promise<Colaborador>`).
    for (const match of code.matchAll(/\bresolveRepository\b[^;]*?\(\s*[A-Za-z_$][\w$]*\s*,\s*['"]([^'"]+)['"]/gu)) {
      if (externalPort && match[1] === externalPort) {
        problems.push(externalRefusal(match[1]));
        continue;
      }
      if (!knownPorts.includes(match[1])) problems.push(`\`resolveRepository(ctx, '${match[1]}')\`: ${match[1]} is not a repository port of this module (its ports: ${knownPorts.join(', ') || 'none'}). An entity kept in the platform MDM is read with \`ctx.mdm.entity.get\`.`);
    }
  }
  for (const match of code.matchAll(/^\s*(?:export\s+)?(?:interface|type)\s+([A-Za-z0-9_]*Repository)\b/gmu)) {
    if (externalPort && match[1] === externalPort) {
      problems.push(externalRefusal(match[1]));
      continue;
    }
    problems.push(`Do not declare the repository type \`${match[1]}\`: import the port from \`/_<project>_/l1/<module>/layer_2_application/ports/…\` and type the records with its entity.`);
  }
  const ports = portImports(code, knownGateways);
  for (const match of code.matchAll(/\bresolveRepository\s*<\s*([A-Za-z0-9_]+)\s*>/gu)) {
    if (externalPort && match[1] === externalPort) {
      problems.push(externalRefusal(match[1]));
      continue;
    }
    if (!ports.has(match[1])) problems.push(`\`resolveRepository<${match[1]}>\`: ${match[1]} must be imported from a port of this module (layer_2_application/ports).`);
  }
  return [...new Set(problems)];
}

/**
 * A version the usecase increments before a write. The repository adapter compares the incoming version with the
 * stored one and increments it itself, so `version: current.version + 1` is always refused with
 * CONCURRENCY_CONFLICT (fecharComanda and cancelarItemComanda did this).
 */
/**
 * d1_276: the version of an entity kept outside is typed by the catalog (`string` in the cm), and the call takes it as it is. `Number(...)` (or `parseInt`,
 * `parseFloat`, a unary `+`) over `expectVersion` or a `version` turns the string into a number the system refuses (`Number(input.expectVersion)` of
 * agent_behavior and my_conduct). Only for a version the catalog types as `string`: the version of a record the module stores stays a number.
 */
export function externalVersionConversionProblems(code: string): string[] {
  const clean = withoutComments(code);
  // `Number(…)`, `parseInt(…)` and `parseFloat(…)` over either name; the `Number.isInteger(…)` family and a `typeof … 'number'` check over `expectVersion` only
  // (the `version` next to it can be the number of a record the module stores, d1_277).
  const converted = /\b(?:Number|parseInt|parseFloat)\s*\(\s*[^()]*\b(?:expectVersion|version)\b[^()]*\)/u.test(clean)
    || /\bNumber\s*\.\s*\w+\s*\(\s*[^()]*\bexpectVersion\b[^()]*\)/u.test(clean)
    || /\btypeof\s+[^;\n]*\bexpectVersion\b[^;\n]*(?:===|!==|==|!=)\s*['"]number['"]/u.test(clean);
  return converted
    ? ['VERSION_CONVERTED: the version of an entity kept outside is a string, as the catalog types it: pass `expectVersion` and `version` as they come, without `Number(...)`, `Number.isInteger(...)`, `parseInt`, `parseFloat` or a `typeof … "number"` check; validate it as a non-empty string. The system refuses a number.']
    : [];
}

/**
 * d1_278: the result of a call keeps the type the call returns. `const reading: unknown = await gateway.readAgent(...)` (updatePersonalConduct) and
 * `const listing: unknown = await listAgent(...)` (toolCatalogRefresh) hid the answer from the compiler, so a field the contract does not have
 * (`agent`, `person`, `definition` of a card) was read and failed in the field. Not for `catch (e: unknown)`, a parameter or a helper that takes `unknown`.
 */
export function typedResultDiscardedProblems(code: string): string[] {
  const clean = withoutComments(code);
  const callee = String.raw`(?:[A-Za-z_$][\w$]*\s*\.\s*)*(?!import\b|json\b)[A-Za-z_$][\w$]*\s*\(`;
  const annotated = new RegExp(String.raw`\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*:\s*unknown\s*=\s*await\s+${callee}`, 'u').test(clean);
  const cast = /\(\s*await\s+[^()]*\([^;]*\)\s*\)\s*as\s+unknown\b(?!\s+as\b)/u.test(clean);
  let late = false;
  for (const match of clean.matchAll(/\blet\s+([A-Za-z_$][\w$]*)\s*:\s*unknown\s*;/gu)) {
    const name = match[1].replace(/\$/gu, '\\$');
    if (new RegExp(String.raw`\b${name}\s*=\s*await\s+${callee}`, 'u').test(clean.slice((match.index ?? 0) + match[0].length))) late = true;
  }
  return annotated || cast || late
    ? ['TYPED_RESULT_DISCARDED: use the type the call returns; do not annotate the result of a call `unknown` (nor cast it to `unknown`). The compiler then shows the fields the contract has: a field it does not have does not exist. The free answer of an AI prompt is the field `result` of `runAiPrompt`: `const { result } = await gateway.runAiPrompt(...)`.']
    : [];
}

export function versionProblems(code: string): string[] {
  const increments = /\bversion\s*:\s*[^,\n;}]*\+\s*1\b|\.version\s*\+\s*1\b|\.version\s*\+\+|\.version\s*\+=/u;
  return increments.test(code)
    ? ['Do not add 1 to the version: a write carries the version that was read, unchanged; the repository compares it with the stored row and increments it (a record with version + 1 is refused with CONCURRENCY_CONFLICT).']
    : [];
}

interface M12Binding { name: string; at: number; source: 'repository' | 'other' | { from: string } }

/** Where each local name is bound, in source order: a repository read, a slice of another name, or anything else. */
function bindings(code: string): M12Binding[] {
  const out: M12Binding[] = [];
  const name = '[A-Za-z_$][\\w$]*';
  const declared = new RegExp(`\\b(?:const|let|var)\\s+(${name}|\\[\\s*${name}\\s*\\])\\s*(?::[^=;]+)?=\\s*([^;\\n]*)`, 'gu');
  for (const match of code.matchAll(declared)) {
    const bound = match[1].replace(/^\[\s*|\s*\]$/gu, '');
    const value = match[2];
    let source: M12Binding['source'] = 'other';
    if (/^await\s+[\w$.]+\.\s*(?:get|list|findOne|findMany)\s*\(/u.test(value)) source = 'repository';
    else {
      const slice = /^(?:await\s+)?([A-Za-z_$][\w$]*)\s*(?:\?\.)?\s*(?:\[|\.\s*(?:find|filter|at|slice|sort|toSorted)\s*\()/u.exec(value);
      if (slice) source = { from: slice[1] };
    }
    out.push({ name: bound, at: match.index ?? 0, source });
  }
  for (const match of code.matchAll(new RegExp(`\\bfor\\s*\\(\\s*(?:const|let|var)\\s+(${name})\\s+of\\s+(${name})`, 'gu'))) {
    out.push({ name: match[1], at: match.index ?? 0, source: { from: match[2] } });
  }
  const callback = new RegExp(`(${name})\\s*\\.\\s*(?:find|filter|map|some|every|forEach|flatMap|findIndex|sort|toSorted)\\s*\\(\\s*(?:async\\s*)?\\(?\\s*(${name})`, 'gu');
  for (const match of code.matchAll(callback)) out.push({ name: match[2], at: (match.index ?? 0) + match[0].length, source: { from: match[1] } });
  return out.sort((a, b) => a.at - b.at);
}

/** True when `name`, as bound just before `at`, holds records read from a repository. */
function fromRepository(all: readonly M12Binding[], name: string, at: number, depth = 0): boolean {
  if (depth > 8) return false;
  const binding = [...all].reverse().find(item => item.name === name && item.at < at);
  if (!binding) return false;
  if (binding.source === 'repository') return true;
  if (binding.source === 'other') return false;
  return fromRepository(all, binding.source.from, binding.at, depth + 1);
}

/**
 * d1_426 (decision 132): a usecase whose def says the platform lacks a plugin refuses the part that needs it with `AppError('PLUGIN_UNAVAILABLE', <reason>, 4xx)`, and does not answer that case with a 5xx or with the code of a
 * field origin (`MISSING_FIELD_ORIGIN`). Empty when the def names no plugin: the gate is the one of every other usecase.
 */
export function pluginUnavailableProblems(code: string, pluginIds: readonly string[]): string[] {
  if (pluginIds.length === 0) return [];
  const problems: string[] = [];
  const refusal = /AppError\(\s*(['"])PLUGIN_UNAVAILABLE\1\s*,[^;]*?,\s*(\d{3})\b/u.exec(code);
  if (!refusal) {
    problems.push(`PLUGIN_UNAVAILABLE_MISSING: the def says the platform does not have the plugin ${pluginIds.map(id => `\`${id}\``).join(', ')}. The part of the operation that needs it must throw \`new AppError('PLUGIN_UNAVAILABLE', <a reason that names the plugin>, 422)\` before anything is written.`);
  } else if (!refusal[2].startsWith('4')) {
    problems.push(`PLUGIN_UNAVAILABLE_STATUS: \`PLUGIN_UNAVAILABLE\` is a refusal of the request, a 4xx (422), not ${refusal[2]}.`);
  }
  if (/AppError\(\s*(['"])MISSING_FIELD_ORIGIN\1\s*,[^;]*?,\s*5\d\d\b/u.test(code)) {
    problems.push('PLUGIN_UNAVAILABLE_AS_ORIGIN: do not answer the case of the missing plugin with a 5xx `MISSING_FIELD_ORIGIN`: it is a refusal with the code `PLUGIN_UNAVAILABLE` and a 4xx.');
  }
  return problems;
}

/**
 * A derived field read from a record the usecase got from a repository (`mesa.details.disponivel` after
 * `const mesa = await mesaRepository.get(id)`). The l4 says it is calculated every time; a stored copy is absent or
 * stale (createComanda refused every mesa: createMesa does not store `disponivel`). A value the usecase calculated
 * itself, or the caller's filter (`input.details?.disponivel`), is not a stored record and passes. Only dotted paths
 * are checked: a bare name would match any `input.<name>`.
 */
export function derivedReadProblems(code: string, derivedPaths: readonly string[]): string[] {
  const problems: string[] = [];
  const all = bindings(code);
  for (const path of derivedPaths) {
    if (!path.includes('.')) continue;
    const tail = path.split('.').map(part => part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('\\s*\\??\\.\\s*');
    const pattern = new RegExp(`([A-Za-z_$][\\w$]*)\\s*\\??\\.\\s*${tail}\\b`, 'gu');
    if ([...code.matchAll(pattern)].some(match => fromRepository(all, match[1], match.index ?? 0))) {
      problems.push(`Do not read the derived field \`${path}\` from a record the repository returned: the l4 marks it derived, so it is not stored (or is stale). Calculate it from its description (its rule) into a local value and use that.`);
    }
  }
  return problems;
}

const MDM_CALL_TARGETS = new Set(['entity', 'collection', 'identity']);

/**
 * d1_242: each MDM method the def binds is called as `ctx.mdm.<target>.<method>(`.
 * A different call (`listByType` where the def binds `identity.listUsers`) does not count.
 */
export function mdmBoundCallProblems(code: string, calls: readonly { target: string; method: string; alternative?: boolean }[]): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const call of calls) {
    if (call.alternative || !MDM_CALL_TARGETS.has(call.target)) continue;
    if (!/^[A-Za-z][A-Za-z0-9]*$/u.test(call.method)) continue;
    const key = `${call.target}.${call.method}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!clean.includes(`ctx.mdm.${key}(`)) {
      problems.push(`MDM_CALL_MISSING: the definition binds \`ctx.mdm.${key}(\`. Call that method. Another MDM call does not stand in for it.`);
    }
  }
  return problems;
}

/**
 * d1_414 s2g2: `findByContact` returns the channel. The code reads `contactOwners` and does not pass that channel's
 * `mdmId` to `attachRole`. `findByDocument` is not this check.
 */
export function mdmContactChannelProblems(code: string, calls: readonly { method: string }[]): string[] {
  if (!calls.some(call => call.method === 'findByContact')) return [];
  const clean = blankComments(code);
  if (!clean.includes('ctx.mdm.entity.findByContact(')) return [];
  const problems: string[] = [];
  if (!clean.includes('contactOwners')) {
    problems.push('MDM_CONTACT_OWNERS_UNREAD: `findByContact` returns the ContactChannel. Read `details.relationshipRefs.contactOwners` and use the single owner as the person. Do not use the channel `mdmId` as the person id.');
  }
  const channels = new Set<string>();
  const channelIds = new Set<string>();
  const name = String.raw`[A-Za-z_$][\w$]*`;
  for (const match of clean.matchAll(new RegExp(String.raw`(?:const|let|var)?\s*(${name})\s*=\s*(?:await\s+)?ctx\.mdm\.entity\.findByContact\s*\(`, 'gu'))) {
    channels.add(match[1]);
  }
  for (const match of clean.matchAll(new RegExp(String.raw`(?:const|let|var)?\s*(${name})\s*=\s*(${name})\s*\??\.\s*mdmId\b`, 'gu'))) {
    if (channels.has(match[2])) channelIds.add(match[1]);
  }
  for (const match of clean.matchAll(/ctx\.mdm\.entity\.attachRole\s*\(\s*([^,)]+)/gu)) {
    const arg = match[1].trim();
    const dotted = new RegExp(String.raw`^(${name})\s*\??\.\s*mdmId$`, 'u').exec(arg);
    const passed = (dotted && channels.has(dotted[1])) || channelIds.has(arg);
    if (passed) {
      problems.push('MDM_CONTACT_CHANNEL_AS_PERSON: `attachRole` receives the `mdmId` of the `findByContact` result. That result is the ContactChannel. Pass the single owner from `contactOwners`, or the person `create` returned.');
    }
  }
  return problems;
}

/**
 * d1_245: `identity.listUsers` takes `pageSize` from 1 to the MDM cap and answers 400 above it. A literal above the cap
 * inside the call (a ternary or a spread of options included) is refused. A number that is not a literal is not read.
 */
export function listUsersPageSizeProblems(code: string): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  const opener = 'ctx.mdm.identity.listUsers(';
  for (let at = clean.indexOf(opener); at >= 0; at = clean.indexOf(opener, at + opener.length)) {
    let depth = 1;
    let end = at + opener.length;
    while (end < clean.length && depth > 0) {
      const ch = clean[end];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      end += 1;
    }
    for (const match of clean.slice(at, end).matchAll(/\bpageSize\s*:\s*(\d+)\b/gu)) {
      if (Number(match[1]) > MDM_LIST_USERS_PAGE_SIZE_MAX) {
        problems.push(`LIST_USERS_PAGE_SIZE: \`identity.listUsers\` takes \`pageSize\` from 1 to ${MDM_LIST_USERS_PAGE_SIZE_MAX} (PAGE_SIZE_MAX of identityUsersContracts.ts); the MDM answers 400 for ${match[1]}. Ask for at most ${MDM_LIST_USERS_PAGE_SIZE_MAX} and follow \`nextCursor\` to read the rest.`);
      }
    }
  }
  return problems;
}

/**
 * d1_248: a request that throws a plain `Error` with a fixed text (`throw new Error('Cannot return the list: …conflict with a rule')`)
 * declares itself impossible, and the page gets a 500 (agents, reteste 2). A conflict between the def and the contract is a refusal at
 * the gate, not code that refuses to run. A plain `Error` whose message carries a value (`\`unsupported status: ${value}\``) is a guard on
 * data, not a decision made in advance: it passes. So does a fixed text that validates an input (`'releaseId is required'`: the recorded cm and
 * platform routes). Only a fixed text that says the request cannot be done is refused. A throw the request means to make carries an `AppError` code and a ruleId.
 */
export function staticPlainErrorProblems(code: string): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  const pattern = /\bnew\s+Error\s*\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`$\\]*)`)\s*[,)]/gu;
  for (const match of clean.matchAll(pattern)) {
    const text = match[1] ?? match[2] ?? match[3] ?? '';
    if (!/^\s*(?:cannot|can't|can not|unable to|not possible|impossible)\b/iu.test(text)) continue;
    problems.push(`PLAIN_ERROR_STATIC: line ${lineOf(clean, match.index ?? 0)} throws \`new Error(${JSON.stringify(text.slice(0, 80))})\`. A request returns what the contract asks, or throws \`AppError\` with a ruleId. A conflict between the definition and the contract is not solved by refusing to run: return every field the contract requires.`);
  }
  return problems;
}

/**
 * d1_254: a route that throws `AppError` with status 501, 502 or 503 before any `await` declares "the data is not available" without having read anything
 * (agents: `UPSTREAM_DATA_UNAVAILABLE` 502 in loadAgentsPage and listRequestHistory, for the company admin). Bench of the recorded requests: 2 real, 0 false.
 * A 5xx after a read (the cm answered badly) and a 500 for invalid data are not this.
 */
export function upstreamThrowWithoutReadProblems(code: string): string[] {
  const clean = blankComments(code);
  const handlers = [...clean.matchAll(/^ {2}['"][\w.]+['"]\s*:\s*(?:async\s+function|async\s*\(|\()/gmu)].map(match => match.index ?? 0);
  const problems: string[] = [];
  for (const match of clean.matchAll(/\bthrow\s+new\s+AppError\s*\(/gu)) {
    const at = match.index ?? 0;
    const open = at + match[0].length - 1;
    const args = callArguments(clean, open).args;
    const status = (args[2] ?? '').trim();
    if (!/^50[123]$/u.test(status)) continue;
    const start = handlers.filter(index => index <= at).pop();
    if (start === undefined || /\bawait\b/u.test(clean.slice(start, at))) continue;
    problems.push(`UPSTREAM_THROW_WITHOUT_READ (line ${lineOf(clean, at)}): the route throws AppError ${status} before it reads anything. "The data is not available" is not known without asking: read through a usecase of the module or a gateway, and fail only if that read fails.`);
  }
  return problems;
}

/** The text of the block that opens at `open` (a `{`), without the braces; strings are not looked into. Null when it is not closed. */
function blockBody(text: string, open: number): string | null {
  let depth = 0;
  let quote = '';
  for (let at = open; at < text.length; at += 1) {
    const char = text[at];
    if (quote) {
      if (char === '\\') at += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(open + 1, at);
    }
  }
  return null;
}

/**
 * d1_354 s2c: a `catch` that throws a NEW error in place of the one it caught must record the cause on the server (`ctx.log.error(message, { cause })`) and show the client only the
 * safe message: the binding of the catch is read by the log call and by nothing in the arguments of the `AppError` (its message and its details reach the person). A catch that
 * rethrows what it caught, or throws nothing, is not looked at here. The caller gives the body of a route (`ctx` is in scope there; a helper of the file may have none).
 */
export function catchCauseProblems(code: string, where = ''): string[] {
  const clean = blankComments(code);
  const problems: string[] = [];
  for (const match of clean.matchAll(/\bcatch\s*(?:\(\s*([A-Za-z_$][\w$]*)\s*(?::[^)]*)?\))?\s*\{/gu)) {
    const at = match.index ?? 0;
    const body = blockBody(clean, at + match[0].length - 1);
    if (body === null || !/\bthrow\s+new\s/u.test(body)) continue;
    const binding = match[1] ?? '';
    const named = binding ? new RegExp(`(?<![\\w$.])${binding.replace(/\$/gu, '\\$')}(?![\\w$])`, 'u') : null;
    const logged = !!named && [...body.matchAll(/\.log\.error\s*\(/gu)].some(call => named.test(callArguments(body, (call.index ?? 0) + call[0].length - 1).args.join(',')));
    if (!logged) {
      problems.push(`CATCH_CAUSE_NOT_RECORDED (${where}line ${lineOf(clean, at)}): this catch throws a new error and the cause is lost. Bind it (\`catch (error)\`) and record it on the server before the throw, \`ctx.log.error('<what failed>', { cause: error })\`: the log is where the cause goes.`);
      continue;
    }
    for (const thrown of body.matchAll(/\bthrow\s+new\s+AppError\s*\(/gu)) {
      const args = callArguments(body, (thrown.index ?? 0) + thrown[0].length - 1).args.join(',');
      if (named!.test(args)) problems.push(`CATCH_CAUSE_SHOWN (${where}line ${lineOf(clean, at)}): the AppError thrown in this catch uses \`${binding}\` (its message or details). The client sees only the safe message; the cause goes to \`ctx.log.error\` and nowhere else.`);
    }
  }
  return problems;
}

/** Problems of a model-written usecase file. Empty = the gate passes. */
export function usecaseGate(code: string, input: M12CodeGateInput): string[] {
  const problems: string[] = [];
  const firstLine = code.split('\n')[0]?.trim() ?? '';
  if (firstLine !== input.header.trim()) problems.push(`The first line must be exactly: ${input.header.trim()}`);
  const exported = new RegExp(`export\\s+async\\s+function\\s+${input.functionName}\\s*\\(`, 'u');
  if (!exported.test(code)) problems.push(`The file must export \`async function ${input.functionName}(input, ctx)\`.`);
  else if (usecaseParameterCount(code, input.functionName) !== 2) {
    problems.push(`\`${input.functionName}\` takes exactly two parameters, \`(input, ctx: RequestContext)\`: every usecase of the module is called that way. Resolve repositories inside with \`resolveRepository<Port>(ctx, '<Port>')\`; drop the \`ports\` parameter of the scaffold.`);
  }
  problems.push(...callerModuleProblems(code, input.moduleName));
  const ownModule = `/_${input.project}_/l1/${input.moduleName}/`;
  for (const specifier of importSpecifiers(code)) {
    if (!specifier.startsWith('/') || !specifier.endsWith('.js')) {
      problems.push(`Import "${specifier}" must start with / and end with .js.`);
      continue;
    }
    if (!specifier.startsWith('/_102034_/l1/') && specifier !== MONEY_IMPORT && !isCatalogImport(specifier) && !specifier.startsWith(ownModule) && !(input.siblingImports ?? []).includes(specifier)) {
      problems.push(`Import "${specifier}" is outside the platform (/_102034_/l1/) and this module (${ownModule}).`);
    }
  }
  if (usesNodeBuiltin(code)) problems.push('No node: import.');
  if (/\bfetch\s*\(/u.test(code)) problems.push('No fetch().');
  if (/\blocalStorage\b|\bsessionStorage\b/u.test(code)) problems.push('No browser storage.');
  if (/catch\s*(\([^)]*\))?\s*\{\s*\}/u.test(code)) problems.push('No empty catch: an error names its cause.');
  if (/\bas\s+unknown\s+as\b/u.test(code) || /\bas\s+any\b/u.test(code)) {
    problems.push('No `as unknown as` and no `as any`: they hide from the compiler an output that differs from the declared type (a list usecase returned a bare array while declaring { items, hasMore }). Return a value built with the declared type.');
  }
  problems.push(...repositoryProblems(code, input.ports, input.gateways, input.externalPort));
  problems.push(...gatewayBypassProblems(code));
  problems.push(...versionProblems(code));
  problems.push(...typedResultDiscardedProblems(code));
  if (input.stringVersion) problems.push(...externalVersionConversionProblems(code));
  problems.push(...derivedReadProblems(code, input.derivedPaths ?? []));
  problems.push(...pluginUnavailableProblems(code, input.pluginsUnavailable ?? []));
  if (input.operation === 'list') problems.push(...listFilterProblems(code));
  problems.push(...parentRuleProblems(code, input.parentRules ?? []));
  problems.push(...transitionTargetProblems(code, input.transition));
  problems.push(...arrivalTransitionProblems(code, input.arrival));
  problems.push(...undeclaredInputProblems(code));
  problems.push(...eventPublishProblems(code, input.publishers ?? []));
  problems.push(...consumerCallProblems(code, input.consumerCalls ?? []));
  problems.push(...gatewayOutputFieldProblems(code, input.gatewayOutputs ?? []));
  problems.push(...typeLeakProblems(code));
  problems.push(...gatewayInputCastProblems(code, (input.consumerCalls ?? []).map(call => call.operationId)));
  problems.push(...gatewayInputFieldProblems(code, input.callInputs ?? []));
  problems.push(...childRecordProblems(code, input.childRecords ?? [], (input.consumerCalls ?? []).map(call => call.operationId), input.operation));
  problems.push(...emptyCastProblems(code));
  problems.push(...recordCastProblems(code));
  problems.push(...emptyRequiredProblems(code, input.usecaseInputs ?? new Map()));
  problems.push(...mdmBoundCallProblems(code, input.mdmCalls ?? []));
  problems.push(...mdmContactChannelProblems(code, input.mdmCalls ?? []));
  problems.push(...listUsersPageSizeProblems(code));
  // The rules of a write on an external entity are met by the external system: the call answers (or refuses) with them.
  for (const ruleId of input.externalEntity ? [] : input.ruleIds) {
    if (!code.includes(`'${ruleId}'`) && !code.includes(`"${ruleId}"`)) problems.push(`Rule ${ruleId} is not enforced: no AppError carries ruleId '${ruleId}'.`);
  }
  return problems;
}

/** The marker values a generated case may carry (skills/monitorTests.md); the frontend never sees a row value. */
export const M12_SEED_MARKERS = ['<seedRef>', '<seedValue>'] as const;
const SEED_SPARE = '<seedSpare>';

export interface M12TestCase {
  id: string;
  routine: string;
  params: Record<string, unknown>;
  paramFieldRefs?: Record<string, string>;
  expect: { ok: boolean; errorCode?: string; minItems?: number; shape?: 'object' | 'array' | 'paginated'; itemsKey?: string };
  mutating: boolean;
}

export interface M12TestsGateInput {
  routes: ReadonlyArray<{ route: string; kind: 'qry' | 'cmd'; inputFields: readonly string[] }>;
  entities: readonly string[];
}

function walkParams(params: Record<string, unknown>, prefix = ''): Array<{ path: string; value: string }> {
  const out: Array<{ path: string; value: string }> = [];
  for (const [key, value] of Object.entries(params)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out.push({ path, value });
    else if (value && typeof value === 'object' && !Array.isArray(value)) out.push(...walkParams(value as Record<string, unknown>, path));
  }
  return out;
}

function markerParams(params: Record<string, unknown>): string[] {
  return walkParams(params)
    .filter(item => (M12_SEED_MARKERS as readonly string[]).includes(item.value))
    .map(item => item.path);
}

/** Problems of the monitor cases a model proposed for one page. Empty = the gate passes. */
export function testsGate(cases: readonly M12TestCase[], input: M12TestsGateInput): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const byRoute = new Map(input.routes.map(route => [route.route, route]));
  for (const item of cases) {
    if (!item.id || !/^[A-Za-z0-9_.-]+$/u.test(item.id)) problems.push(`Case id "${item.id}" must be letters, digits, ".", "_" or "-".`);
    if (ids.has(item.id)) problems.push(`Case id ${item.id} is repeated.`);
    ids.add(item.id);
    const route = byRoute.get(item.routine);
    if (!route) { problems.push(`Case ${item.id}: routine ${item.routine} is not a route of this page's contract.`); continue; }
    if (item.mutating !== (route.kind === 'cmd')) problems.push(`Case ${item.id}: mutating must be ${route.kind === 'cmd'} for a ${route.kind} route.`);
    if (item.id.endsWith('.required')) {
      const field = item.id.split('.').slice(-2, -1)[0] ?? '';
      if (!route.inputFields.includes(field)) problems.push(`Case ${item.id}: a ".required" id names an input field of the route; ${field} is not one.`);
      if (item.expect.ok) problems.push(`Case ${item.id}: a ".required" case expects ok: false.`);
    }
    for (const param of walkParams(item.params)) {
      if (param.value === SEED_SPARE) {
        problems.push(`Case ${item.id}: param ${param.path} uses ${SEED_SPARE}; use <seedRef> of an existing record.`);
      }
    }
    for (const path of markerParams(item.params)) {
      const ref = item.paramFieldRefs?.[path];
      if (!ref) { problems.push(`Case ${item.id}: param ${path} carries a seed marker and needs paramFieldRefs.${path} = "<Entity>.<field>".`); continue; }
      const entity = ref.split('.')[0];
      if (!input.entities.includes(entity)) problems.push(`Case ${item.id}: paramFieldRefs.${path} names ${entity}, which is not an entity of this module.`);
    }
  }
  for (const route of input.routes) {
    if (!cases.some(item => item.routine === route.route && item.expect.ok)) problems.push(`Route ${route.route} has no positive case (expect.ok: true).`);
  }
  return problems;
}

/**
 * d1_232: the code of an upsert (an arrival that creates and updates an entity by its key) finds the record first, through the port. A route
 * calls the create and the update usecase (the "each usecase" gate), so it is checked for the lookup; a process writes through the port, so its
 * file must also call `create` (a record that is not there is created, not written by `update`).
 */
export function arrivalUpsertProblems(
  code: string,
  upserts: ReadonlyArray<{ entityId: string; key: readonly string[]; keyKind: string }>,
  mode: 'route' | 'process',
  where: string,
  usecases: ReadonlyArray<{ entityId: string; operation: string; names: readonly string[] }> = [],
): string[] {
  if (!upserts.length) return [];
  const masked = maskCode(code);
  // The calls are the ones on the port of the entity (`const x = resolveRepository<<Entity>Repository>(...)`); a file that names no port variable is read loosely.
  const called = (entityId: string, methods: string): boolean => {
    const names = [...masked.matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*=\\s*(?:await\\s+)?resolveRepository\\s*<\\s*${entityId}Repository\\s*>`, 'gu'))].map(match => match[1]);
    return (names.length ? names : ['[A-Za-z_$][\\w$]*']).some(name => new RegExp(`(?<![\\w$])${name}\\.(?:${methods})\\s*\\(`, 'u').test(masked));
  };
  // d1_282: a process also writes through the usecases the def lists (`createTool`, imported from the module): calling the usecase of the operation is the other way
  // to look up (`list`/`get`) or to create. The gate accepts both; it only asks that the record is looked up and that a record that is not there is created.
  const viaUsecase = (entityId: string, operations: readonly string[]): boolean => mode === 'process'
    && usecases.some(item => item.entityId === entityId && operations.includes(item.operation)
      && item.names.some(name => new RegExp(`(?<![\\w$.])${name}\\s*\\(`, 'u').test(masked)));
  const createNames = (entityId: string): string => {
    const names = [...new Set(usecases.filter(item => mode === 'process' && item.entityId === entityId && item.operation === 'create').flatMap(item => item.names.slice(0, 1)))];
    return names.length ? ` or the usecase \`${names.join('`, `')}\` that the def lists` : '';
  };
  const problems: string[] = [];
  for (const upsert of upserts) {
    const key = upsert.keyKind === 'id' ? `its id (${upsert.key[0]})` : `its unique key (${upsert.key.join(', ')})`;
    if (!called(upsert.entityId, 'list|get') && !viaUsecase(upsert.entityId, ['list', 'get'])) problems.push(`ARRIVAL_UPSERT_WITHOUT_LOOKUP: ${where} creates or updates ${upsert.entityId} found by ${key}, and does not look the record up: call the port \`${upsert.keyKind === 'id' ? 'get' : 'list'}\` first, update it when it is there and create it when it is not.`);
    if (mode === 'process' && !called(upsert.entityId, 'create') && !viaUsecase(upsert.entityId, ['create'])) problems.push(`ARRIVAL_UPSERT_NEVER_CREATES: ${where} creates or updates ${upsert.entityId}, and the file never creates it: call \`create\` on its port${createNames(upsert.entityId)}. A record that is not there is created, not written by \`update\`.`);
  }
  return problems;
}
