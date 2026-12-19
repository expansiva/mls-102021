/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/emitBehavior.test.ts" enhancement="_blank"/>

// d1_412: the memory-port helper is f_table(), so a parameter named after the entity Table does not shadow it.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { emitBehavior } from '/_102021_/l2/agentMaterializeL1/emitters/emitBehavior.js';
import { scratchDir, scratchTsconfigExtends } from '/_102021_/l2/agentMaterializeL1/testing/scratchDir.js';
import { M1_DEFINITION_SCHEMA, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
const TSC = path.join(ROOT, 'node_modules', '.bin', 'tsc');

const PLACES = [
  'function f_table() { return rows; }',
  'await f_table().insert({ record })',
  'return f_table().findMany(',
  'await f_table().update(',
  'await f_table().findOne(',
  'await f_table().delete(',
];

function defSource(definition: M1Definition): string {
  return `export const definition = ${JSON.stringify(definition)} as const;\n`;
}

function entity(name: string): M1Definition {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'domainEntity',
    artifactId: name,
    moduleName: 'sample',
    status: 'pending',
    dependencies: [],
    data: {
      entityId: name,
      storageTarget: 'moduleDatabase',
      fields: [{ name: 'id', type: 'uuid', derived: true }],
      lifecycle: { states: [], transitions: [] },
      invariants: [],
      imports: [],
    },
  };
}

function port(name: string, entityPath: string): M1Definition {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'repositoryPort',
    artifactId: `${name}Repository`,
    moduleName: 'sample',
    status: 'pending',
    dependencies: [entityPath],
    data: {
      entityId: name,
      interfaceName: `${name}Repository`,
      methods: [
        { name: 'create', params: [name], returns: name },
        { name: 'list', params: [`${name}Filter`], returns: `${name}[]` },
        { name: 'update', params: [name], returns: name },
      ],
    },
  };
}

async function emitPort(name: string): Promise<string> {
  const entityPath = `_100001_/l1/sample/layer_3_domain/entities/${name.charAt(0).toLowerCase()}${name.slice(1)}.defs.ts`;
  const entityDef = entity(name);
  const result = await emitBehavior(
    'implement.repositoryPort',
    port(name, entityPath),
    `_100001_/l1/sample/layer_2_application/ports/${name.charAt(0).toLowerCase()}${name.slice(1)}Repository.ts`,
    async ref => (ref === entityPath ? defSource(entityDef) : null),
  );
  assert.equal('code' in result, false, 'code' in result ? result.detail : '');
  if ('code' in result) return '';
  return result.source;
}

function compile(name: string, source: string): string {
  const dir = scratchDir('f-table-');
  try {
    const entityImport = source.match(/import type \{ \w+ \} from '([^']+)';/u)?.[1] ?? '';
    const local = source.replace(entityImport, './entity.js');
    writeFileSync(path.join(dir, 'entity.ts'), `export interface ${name} { id: string }\n`);
    writeFileSync(path.join(dir, 'port.ts'), local);
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
      extends: scratchTsconfigExtends,
      compilerOptions: { noEmit: true, skipLibCheck: true },
      files: ['port.ts'],
    }));
    try {
      execFileSync(TSC, ['--pretty', 'false', '-p', path.join(dir, 'tsconfig.json')], { cwd: ROOT, encoding: 'utf8' });
      return '';
    } catch (error) {
      const failed = error as { stdout?: string; stderr?: string };
      return `${failed.stdout ?? ''}${failed.stderr ?? ''}`;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

void test('d1_412: a Table port calls f_table() and compiles', async () => {
  const source = await emitPort('Table');
  assert.equal(/\btable\(/u.test(source), false);
  for (const place of PLACES) assert.ok(source.includes(place), place);
  assert.equal(compile('Table', source), '');
});

void test('d1_412: a port of an ordinary entity calls f_table() in the same places', async () => {
  const source = await emitPort('Note');
  for (const place of PLACES) assert.ok(source.includes(place), place);
  assert.equal(compile('Note', source), '');
});
