/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/portEmitter.ts" enhancement="_blank"/>

/**
 * d1_472 s3. Emits the port interfaces from an l1Port def. No model, no adapter.
 * The ports05 step calls `emitPort` from the materializer loop. This file does not start that loop.
 */

import type { L1PortDef, PortField, PortFunction } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';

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
    `export interface ${recordName} {`,
    ...port.data.record.fields.map(field => `  ${fieldLine(field)}`),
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

function fieldLine(field: PortField): string {
  const optional = field.required ? '' : '?';
  return `${property(field.name)}${optional}: ${fieldType(field)};`;
}

function property(name: string): string {
  return IDENT.test(name) ? name : JSON.stringify(name);
}

function fieldType(field: PortField): string {
  if (field.enum && field.enum.length > 0) return field.enum.map(value => JSON.stringify(value)).join(' | ');
  switch (field.type) {
    case 'string':
    case 'uuid':
    case 'date':
    case 'datetime':
    case 'text':
      return 'string';
    case 'number':
    case 'integer':
    case 'money':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      return 'unknown';
  }
}

function jsDoc(fn: PortFunction): string {
  const body = [fn.description, '', fn.platform.promise].join('\n').replace(/\*\//gu, '* /');
  const inner = body.split('\n').map(line => `   * ${line}`.trimEnd());
  return ['  /**', ...inner, '   */'].join('\n');
}

function methodLine(fn: PortFunction, recordName: string): string {
  const params = fn.params.map((token, index) => paramOf(token, index, recordName)).join(', ');
  return `${fn.function}(${params}): ${returnOf(fn.returns, recordName)};`;
}

function paramOf(token: string, index: number, recordName: string): string {
  const colon = token.indexOf(':');
  if (colon > 0 && IDENT.test(token.slice(0, colon))) {
    const name = token.slice(0, colon);
    const detail = token.slice(colon + 1);
    return `${name}: ${detailType(detail)}`;
  }
  const name = IDENT.test(token) ? token : `arg${index}`;
  if (token === 'id') return `${name}: string`;
  if (token === 'record') return `${name}: ${recordName}`;
  if (token === 'limit' || token === 'offset') return `${name}: number`;
  return `${name}: unknown`;
}

function detailType(detail: string): string {
  if (!detail) return 'unknown';
  if (detail.includes('|')) return detail.split('|').map(part => JSON.stringify(part)).join(' | ');
  if (detail.includes(',')) {
    const names = detail.split(',').filter(name => IDENT.test(name));
    if (names.length === 0) return 'unknown';
    return `{ ${names.map(name => `${name}?: unknown`).join('; ')} }`;
  }
  return JSON.stringify(detail);
}

function returnOf(returns: string, recordName: string): string {
  if (!returns) return 'unknown';
  return returns.replace(/\bRow\b/gu, recordName);
}
