/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/portEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildPort, type L1PortDef } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';
import { handlerFor } from '/_102021_/l2/agentMaterializeL1/emitters/registry.js';
import { emitPort, materializePortFile, shouldWritePort } from '/_102021_/l2/agentMaterializeL1/emitters/portEmitter.js';

const INPUT = fileURLToPath(new URL('../../agentDefsL1/fixtures/manutencaoFrota/input/l4/manutencaoFrota/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const MLS = fileURLToPath(new URL('../../../../', import.meta.url));

function parseDefs(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function portsOfFixture(): L1PortDef[] {
  const integrationPath = path.join(INPUT, 'integration.defs.ts');
  const integration = parseDefs(readFileSync(integrationPath, 'utf8'));
  return readdirSync(path.join(INPUT, 'ontology'))
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .sort()
    .map(name => buildPort(MODULE, parseDefs(readFileSync(path.join(INPUT, 'ontology', name), 'utf8')), integration, {
      project: PROJECT,
      sourceFile: `l4/${MODULE}/ontology/${name}`,
    }));
}

test('d1_472 s5a: no port function carries a platform block, and the call map file is gone', () => {
  const map = fileURLToPath(new URL(`../../helpers/l1Defs/${'mdm' + 'Port' + 'Map'}.ts`, import.meta.url));
  assert.equal(existsSync(map), false);
  for (const port of portsOfFixture()) {
    for (const fn of port.data.functions) assert.equal('platform' in fn, false, `${port.artifactId}.${fn.function}`);
    const source = emitPort(port, PROJECT);
    assert.equal(/\bplatform\b/u.test(source), false, port.artifactId);
    assert.equal(/\bpromise\b/u.test(source), false, port.artifactId);
    assert.equal(/\bcalls\b/u.test(source), false, port.artifactId);
  }
});

test('l1Port is a known type and its structure handler calls no model', () => {
  const handler = handlerFor('l1Port', 'structure');
  assert.equal(handler?.artifactType, 'l1Port');
  assert.equal(handler?.needsLlm, false);
  assert.equal(handlerFor('l1Port', 'implement'), null);
});

test('a port file is written only when the defs file exists and the ts file does not', () => {
  assert.equal(shouldWritePort({ defsExists: true, tsExists: false }), true);
  assert.equal(shouldWritePort({ defsExists: true, tsExists: true }), false);
  assert.equal(shouldWritePort({ defsExists: false, tsExists: false }), false);
  const files = new Map<string, string>([['a.defs.ts', 'def']]);
  assert.equal(materializePortFile(files, 'a.defs.ts', 'first'), true);
  assert.equal(files.get('a.ts'), 'first');
  assert.equal(materializePortFile(files, 'a.defs.ts', 'second'), false);
  assert.equal(files.get('a.ts'), 'first');
  assert.equal(materializePortFile(files, 'missing.defs.ts', 'no'), false);
});

test('each fixture port compiles, names every function, and a second run writes nothing', () => {
  const dir = mkdtempSync(path.join(MLS, '.port-emit-'));
  const tsc = path.join(MLS, 'node_modules/typescript/bin/tsc');
  try {
    const files = new Map<string, string>();
    for (const port of portsOfFixture()) {
      const defs = `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/${port.artifactId}.defs.ts`;
      const source = emitPort(port, PROJECT);
      files.set(defs, 'def');
      assert.equal(materializePortFile(files, defs, source), true, port.artifactId);
      for (const fn of port.data.functions) {
        assert.match(source, new RegExp(`\\b${fn.function}\\(`), `${port.artifactId} ${fn.function}`);
      }
      assert.match(source, new RegExp(`export interface ${port.artifactId}`));
      assert.equal(/\bplatform\b/u.test(source), false, port.artifactId);
      assert.equal(/\bpromise\b/u.test(source), false, port.artifactId);
      assert.equal(/\bcalls\b/u.test(source), false, port.artifactId);
      for (const fn of port.data.functions) assert.equal('platform' in fn, false, fn.function);
      const file = path.join(dir, `${port.artifactId}.ts`);
      writeFileSync(file, source);
      writeFileSync(path.join(dir, `${port.artifactId}.json`), JSON.stringify({
        compilerOptions: { strict: true, noEmit: true, target: 'ES2022', module: 'nodenext', moduleResolution: 'nodenext', skipLibCheck: true },
        files: [`${port.artifactId}.ts`],
      }));
      execFileSync(process.execPath, [tsc, '-p', path.join(dir, `${port.artifactId}.json`)], { stdio: 'pipe' });
      assert.equal(materializePortFile(files, defs, 'again'), false, port.artifactId);
      assert.equal(files.get(defs.replace(/\.defs\.ts$/u, '.ts')), source);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
