/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/shared/sessionPaths.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { SESSION_PATH_OMITTED, SESSION_PATHS } from '/_102021_/l2/agentDefsL1/steps/stages/shared/sessionPaths.js';

const CONTRACTS = new URL('../../../../../../mls-102034/l1/server/layer_2_controllers/contracts.ts', import.meta.url);

interface Field {
  name: string;
  type: string;
}

void test('d1_474 s2b: session paths match the runtime session interfaces', () => {
  const source = readFileSync(CONTRACTS, 'utf8');
  const interfaces = readInterfaces(source);
  const session = interfaces.get('RequestSessionContext');
  assert.ok(session, 'RequestSessionContext is missing');
  const leaves = new Map<string, string>();
  walk('RequestSessionContext', '', interfaces, new Set(), leaves);
  // the paths under session.organization are the organization of the request context (checked below), not leaves of the session
  for (const path of SESSION_PATHS.filter(item => !item.startsWith('session.organization.'))) {
    const relative = path.slice('session.'.length);
    assert.ok(leaves.has(relative), `${path} is not a field of RequestSessionContext`);
  }
  for (const [path, type] of leaves) {
    if (!isScalar(type) && !path.endsWith('actorScope') && !path.endsWith('scope')) continue;
    const listed = SESSION_PATHS.some(item => item === `session.${path}`);
    const why = SESSION_PATH_OMITTED[path];
    assert.ok(listed || (typeof why === 'string' && why.length > 0), `${path}: ${type} is neither a session path nor explained`);
  }
});

void test('d1_477 s1f: the organization paths are the scalar leaves of RequestOrganizationContext, none left out', () => {
  const interfaces = readInterfaces(readFileSync(CONTRACTS, 'utf8'));
  const organization = interfaces.get('RequestOrganizationContext');
  assert.ok(organization, 'RequestOrganizationContext is missing');
  const leaves = organization.filter(field => isScalar(field.type) || isScalar(field.type.replace(/\|\s*undefined/u, '')));
  assert.ok(leaves.length > 0);
  for (const leaf of leaves) assert.ok(SESSION_PATHS.some(item => item === `session.organization.${leaf.name}`), `session.organization.${leaf.name} is a leaf of the organization and not a session path`);
  const context = interfaces.get('RequestContext');
  assert.ok(context?.some(field => field.name === 'organization' && field.type.startsWith('RequestOrganizationContext')), 'the organization is a field of the request context, not of the session');
});

function walk(typeName: string, prefix: string, interfaces: ReadonlyMap<string, Field[]>, visiting: ReadonlySet<string>, out: Map<string, string>): void {
  if (visiting.has(typeName)) return;
  const fields = interfaces.get(typeName);
  if (!fields) return;
  for (const field of fields) {
    const path = prefix ? `${prefix}.${field.name}` : field.name;
    const named = interfaceName(field.type);
    if (named && interfaces.has(named)) walk(named, path, interfaces, new Set([...visiting, typeName]), out);
    else out.set(path, field.type);
  }
}

function interfaceName(type: string): string {
  const match = /^([A-Z][A-Za-z0-9]*)/u.exec(type.trim());
  return match?.[1] ?? '';
}

function isScalar(type: string): boolean {
  const text = type.replace(/\s+/gu, '');
  return /^(string|number|boolean)(\|undefined)?$/u.test(text) || /^('[^']*')(\|'[^']*')*$/u.test(text);
}

function readInterfaces(source: string): Map<string, Field[]> {
  const out = new Map<string, Field[]>();
  const start = /export interface ([A-Za-z0-9]+)[^{]*\{/gu;
  let match = start.exec(source);
  while (match) {
    const name = match[1] ?? '';
    const open = start.lastIndex - 1;
    const body = sliceBody(source, open);
    out.set(name, readFields(body));
    match = start.exec(source);
  }
  return out;
}

function sliceBody(source: string, open: number): string {
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (char === '{') depth += 1;
    if (char === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, index);
    }
  }
  return '';
}

function readFields(body: string): Field[] {
  const fields: Field[] = [];
  for (const line of body.split('\n')) {
    const text = line.replace(/\/\*.*\*\/|\/\/.*$/u, '').trim();
    const match = /^([A-Za-z_][\w]*)\??:\s*([^;]+);?$/u.exec(text);
    if (!match) continue;
    fields.push({ name: match[1] ?? '', type: (match[2] ?? '').trim() });
  }
  return fields;
}
