/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.ts" enhancement="_blank"/>

/**
 * d1_472 s3. Emits the port interfaces from an l1Port def. No model, no adapter.
 * The ports05 step calls `emitPort` from the materializer loop. This file does not start that loop.
 */

import type { L1PortDef, PortField, PortFunction, PortParam } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { STAGE_PORT_SCHEMA, type StagePortDefinition, type StagePortsIndex } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';

const IDENT = /^[A-Za-z_$][\w$]*$/u;

export interface PortPresence {
  defsExists: boolean;
  tsExists: boolean;
}

/** Write only where the `.defs.ts` exists and the `.ts` does not. Anything else writes nothing. */
export function shouldWritePort(presence: PortPresence): boolean {
  return presence.defsExists && !presence.tsExists;
}

/** Puts `source` at the `.ts` next to `defsPath` when `shouldWritePort` says so. Returns whether a file was written. */
export function materializePortFile(files: Map<string, string>, defsPath: string, source: string): boolean {
  if (!defsPath.endsWith('.defs.ts')) return false;
  const tsPath = defsPath.replace(/\.defs\.ts$/u, '.ts');
  if (!shouldWritePort({ defsExists: files.has(defsPath), tsExists: files.has(tsPath) })) return false;
  files.set(tsPath, source);
  return true;
}

export function emitPort(port: L1PortDef, project: number): string {
  const recordName = `${port.data.entityId}Record`;
  const lines = [
    `/// <mls fileReference="_${project}_/l1/${port.moduleName}/layer_2_application/ports/${port.artifactId}.ts" enhancement="_blank"/>`,
    '',
    ...foreignRecordImports(port, recordName, project),
    `export interface ${recordName} {`,
    ...renderFields(port.data.record.fields, '  ', port.data.family),
    '}',
    '',
    `export interface ${port.artifactId} {`,
  ];
  for (const fn of port.data.functions) {
    lines.push(jsDoc(fn), `  ${methodLine(fn, recordName)}`);
  }
  lines.push('}', '');
  return lines.join('\n');
}

/** The record and the named functions, built like `emitPort`. The package reads this, not the `.ts` text. */
export function emitPortExcerpt(port: L1PortDef, functions: readonly string[], project = 0): string {
  const recordName = `${port.data.entityId}Record`;
  const wanted = new Set(functions);
  const lines = [
    ...foreignRecordImports(port, recordName, project),
    `export interface ${recordName} {`,
    ...renderFields(port.data.record.fields, '  ', port.data.family),
    '}',
    '',
    `export interface ${port.artifactId} {`,
  ];
  for (const fn of port.data.functions) {
    if (!wanted.has(fn.function)) continue;
    lines.push(jsDoc(fn), `  ${methodLine(fn, recordName)}`);
  }
  lines.push('}', '');
  return lines.join('\n');
}

/** Three parts split by ` · `: the first and the third. One or two parts stay whole. The def keeps the full sentence. */
export function businessPhrase(description: string): string {
  const parts = description.split(' · ');
  if (parts.length === 3) return `${parts[0]} · ${parts[2]}`;
  return description;
}

/** A dotted L4 path is one nested object. A parent with children is that object, not a scalar beside it. */
interface TypeNode {
  optional: boolean;
  leaf: string | null;
  children: Map<string, TypeNode>;
}

function renderFields(fields: readonly PortField[], indent: string, family?: 'tdm' | 'ddm' | 'mdm'): string[] {
  const root: TypeNode = { optional: false, leaf: null, children: new Map() };
  for (const field of fields) {
    const parts = field.name.split('.').filter(Boolean);
    let node = root;
    parts.forEach((part, index) => {
      let child = node.children.get(part);
      if (!child) {
        child = { optional: false, leaf: null, children: new Map() };
        node.children.set(part, child);
      }
      if (index === parts.length - 1) {
        child.optional = !field.required;
        child.leaf = scalarType(field);
      }
      node = child;
    });
  }
  // The adapter writes every details group and throws when a required leaf is missing, so that group is present.
  if (family === 'mdm') {
    const details = root.children.get('details');
    if (details) {
      for (const node of details.children.values()) {
        if (hasRequiredDescendant(node)) node.optional = false;
      }
    }
  }
  return renderNodes(root.children, indent);
}

/** A declared field (`leaf` set) that the L4 marks required, anywhere under this node. */
function hasRequiredDescendant(node: TypeNode): boolean {
  for (const child of node.children.values()) {
    if (child.leaf !== null && !child.optional) return true;
    if (hasRequiredDescendant(child)) return true;
  }
  return false;
}

function renderNodes(nodes: Map<string, TypeNode>, indent: string): string[] {
  const lines: string[] = [];
  for (const [name, node] of nodes) {
    const optional = node.optional ? '?' : '';
    const type = node.children.size > 0
      ? `{\n${renderNodes(node.children, `${indent}  `).join('\n')}\n${indent}}`
      : (node.leaf ?? 'unknown');
    lines.push(`${indent}${property(name)}${optional}: ${type};`);
  }
  return lines;
}

function property(name: string): string {
  return IDENT.test(name) ? name : JSON.stringify(name);
}

/** Platform scalars. An object with no children is an open record. A type outside this list is a stop, not `unknown`. */
function scalarType(field: PortField): string {
  if (field.enum && field.enum.length > 0) return field.enum.map(value => JSON.stringify(value)).join(' | ');
  switch (field.type) {
    case 'string':
    case 'text':
    case 'uuid':
    case 'date':
    case 'datetime':
    case 'money':
    case 'record':
      return 'string';
    case 'number':
    case 'integer':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'object':
      return 'Record<string, unknown>';
    default:
      throw new Error(`port record field type is not mapped: ${field.type}`);
  }
}

function jsDoc(fn: PortFunction): string {
  const body = businessPhrase(fn.description).replace(/\*\//gu, '* /');
  const lines = body.split('\n');
  if (fn.missingFromL4?.includes('searchFields')) lines.push('search columns are not structured in the L4');
  if (fn.missingFromL4?.includes('platformFields')) lines.push('platform fields are not named in the L4');
  const inner = lines.map(line => `   * ${line}`.trimEnd());
  return ['  /**', ...inner, '   */'].join('\n');
}

function moduleJs(project: number, moduleName: string, rel: string): string {
  return `/_${project}_/l1/${moduleName}/${rel}.js`;
}

function foreignRecordImports(port: L1PortDef, recordName: string, project: number): string[] {
  const blob = port.data.functions.map(fn => `${fn.returns} ${fn.params.map(param => typeof param === 'string' ? param : param.type).join(' ')}`).join(' ');
  const names = [...new Set([...blob.matchAll(/\b([A-Z][A-Za-z0-9]*Record)\b/gu)].map(match => match[1]))]
    .filter(name => name !== recordName);
  if (names.length === 0) return [];
  return [...names.map(name => `import type { ${name} } from '${moduleJs(project, port.moduleName, `layer_2_application/ports/${name.slice(0, -'Record'.length)}Port`)}';`), ''];
}

function methodLine(fn: PortFunction, recordName: string): string {
  const params = fn.params.map(param => paramOf(param, recordName)).join(', ');
  return `${fn.function}(${params}): ${returnOf(fn.returns, recordName)};`;
}

function paramOf(param: PortParam | string, recordName: string): string {
  if (typeof param === 'string') {
    const name = IDENT.test(param) ? param : 'arg';
    if (param === 'id') return `${name}: string`;
    if (param === 'record') return `${name}: ${recordName}`;
    if (param === 'limit' || param === 'offset') return `${name}: number`;
    return `${name}: unknown`;
  }
  const name = IDENT.test(param.name) ? param.name : 'arg';
  return `${name}${param.optional ? '?' : ''}: ${param.type.replace(/\bRow\b/gu, recordName)}`;
}

function returnOf(returns: string, recordName: string): string {
  const inner = returns ? returns.replace(/\bRow\b/gu, recordName) : 'unknown';
  return `Promise<${inner}>`;
}

const STAGE_PORT_SCHEMA_MARK: string = STAGE_PORT_SCHEMA;

/** A stage-2 port (`entity`, `sentence`, `name`). The v2 envelope stays on `emitPort`. */
export function isStagePort(port: { schemaVersion?: string; data?: { entity?: unknown } }): boolean {
  return port.schemaVersion === STAGE_PORT_SCHEMA_MARK && typeof port.data?.entity === 'string';
}

/**
 * d1_494 s3. One `<Entity>Port.ts` from a stage port.
 * `Row` is the M1 type of the entity. The JSDoc of each function is its `sentence`.
 */
export function emitStagePort(port: StagePortDefinition, project: number): string {
  const entity = port.data.entity;
  if (!IDENT.test(entity) || !IDENT.test(port.artifactId)) throw new Error(`stage port name is not an identifier: ${port.artifactId}`);
  const foreign = new Set<string>();
  const methods: string[] = [];
  for (const fn of port.data.functions) {
    if (!IDENT.test(fn.name)) throw new Error(`stage port function is not an identifier: ${fn.name}`);
    const params = fn.params.map(param => stageParam(param, entity, foreign)).join(', ');
    const returns = stageType(fn.returns || 'unknown', entity, foreign);
    methods.push(stageJsDoc(fn.sentence), `  ${fn.name}(${params}): Promise<${returns}>;`);
  }
  const folder = `${port.moduleName}/layer_2_application/ports`;
  return [
    `/// <mls fileReference="_${project}_/l1/${folder}/${port.artifactId}.ts" enhancement="_blank"/>`,
    '',
    ...domainImports(project, port.moduleName, [entity, ...foreign]),
    `export interface ${port.artifactId} {`,
    ...methods,
    '}',
    '',
  ].join('\n');
}

/** One publisher per outbound event. No events still leave `events: {}`, so every module has the same field. */
function eventPublishers(index: StagePortsIndex): { lines: string[]; entities: string[] } {
  if (index.data.events.length === 0) return { lines: ['  readonly events: {};'], entities: [] };
  const lines = ['  readonly events: {'];
  const entities: string[] = [];
  for (const event of index.data.events) {
    if (!IDENT.test(event.name) || !IDENT.test(event.entity)) throw new Error(`stage ports event is not an identifier: ${event.name}`);
    entities.push(event.entity);
    lines.push(`    ${event.name}(payload: ${event.entity}): Promise<{ eventId: string }>;`);
  }
  lines.push('  };');
  return { lines, entities };
}

/** The session actor lives on the use-case input. One shape, written here, not on the ports index. */
export const SESSION_ACTOR = [
  'export interface SessionActor {',
  '  mdmId: string | null;',
  '  organization: string;',
  '  roles: string[];',
  '}',
].join('\n');

/** d1_494 s3. `Ports.ts` from the stage index. One defs file, one ts file. */
export function emitStagePortsIndex(index: StagePortsIndex, project: number): string {
  const fields = index.data.ports.map(entry => {
    if (!IDENT.test(entry.field) || !IDENT.test(entry.port)) throw new Error(`stage ports entry is not an identifier: ${entry.field}`);
    return `  ${entry.field}: ${entry.port};`;
  });
  const publishers = eventPublishers(index);
  const imports = [
    ...index.data.ports.map(entry => `import type { ${entry.port} } from '${moduleJs(project, index.moduleName, `layer_2_application/ports/${entry.port}`)}';`),
    ...domainImports(project, index.moduleName, publishers.entities),
  ];
  const events = index.data.events.map(event => `  { name: ${JSON.stringify(event.name)}, on: ${JSON.stringify(event.on)}, entity: ${JSON.stringify(event.entity)} },`);
  const folder = `${index.moduleName}/layer_2_application/ports`;
  return [
    `/// <mls fileReference="_${project}_/l1/${folder}/${index.artifactId}.ts" enhancement="_blank"/>`,
    '',
    ...imports,
    '',
    SESSION_ACTOR,
    '',
    'export interface Ports {',
    ...fields,
    ...publishers.lines,
    '  /** Runs the callback inside the transaction recorded on the context, or opens one. */',
    '  transaction<T>(cb: (ports: Ports) => Promise<T>): Promise<T>;',
    '}',
    '',
    'export const events = [',
    ...events,
    '] as const;',
    '',
  ].join('\n');
}

function domainImports(project: number, moduleName: string, names: readonly string[]): string[] {
  const unique = [...new Set(names)].sort();
  return unique.map(name => `import type { ${name} } from '${moduleJs(project, moduleName, `layer_3_domain/entities/${name}`)}';`);
}

function stageType(text: string, entity: string, foreign: Set<string>): string {
  const named = text.replace(/\b([A-Z][A-Za-z0-9]*)Record\b/gu, (_match, name: string) => {
    foreign.add(name);
    return name;
  });
  return named.replace(/\bRow\b/gu, entity);
}

function stageParam(param: PortParam, entity: string, foreign: Set<string>): string {
  const name = IDENT.test(param.name) ? param.name : 'arg';
  return `${name}${param.optional ? '?' : ''}: ${stageType(param.type, entity, foreign)}`;
}

function stageJsDoc(sentence: string): string {
  const body = (sentence || '').replace(/\*\//gu, '* /');
  const inner = body.split('\n').map(line => `   * ${line}`.trimEnd());
  return ['  /**', ...inner, '   */'].join('\n');
}
