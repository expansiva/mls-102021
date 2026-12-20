/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/ports05/agentM12Ports.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { planModules, planReport } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import { pendingModelWork, pendingText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Pending.js';
import { M12_PORTS_AGENT_NAME } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { loadRun, runDeterministicLayer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { readOptional, readUnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { writeModuleReport } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { createAgent } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/ports05/agentM12Ports.js';
import { runPortLayer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/ports05/runPorts.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('l1adapters06', readFileSync(fileURLToPath(new URL('../l1adapters06/prompt.md', import.meta.url)), 'utf8'));

const PROJECT = 1;
const MODULE = 'alpha';
const PLAIN = 'beta';
const FOLDER = `${MODULE}/layer_2_application/ports`;
const MLS = fileURLToPath(new URL('../../../../../../', import.meta.url));

interface FakeFile extends M12FileInfo {
  status: string;
  content: string;
  getContent(): Promise<string>;
  getValueInfo(): Promise<{ content: string }>;
}

const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function add(files: Record<string, FakeFile>, folder: string, shortName: string, extension: string, content: string): FakeFile {
  const info = { project: PROJECT, level: 1, folder, shortName, extension };
  const stored: FakeFile = {
    ...info, status: 'changed', content,
    getContent: async () => stored.content,
    getValueInfo: async () => ({ content: stored.content }),
  };
  files[keyOf(info)] = stored;
  return stored;
}

function portDef(artifactId: string, entityId: string, fn: string): string {
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Port',
    artifactId,
    moduleName: MODULE,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId,
      family: 'tdm',
      entityType: 'tdm',
      source: `l4/${MODULE}/ontology/${entityId}.defs.ts`,
      record: { fields: [{ name: 'id', type: 'string', required: true }] },
      functions: [{
        capability: 'read',
        function: fn,
        description: 'Reads one row',
        platform: { catalog: 'tdm', promise: 'one · two · three', how: 'two', calls: [] },
        params: ['id'],
        returns: 'Row',
      }],
      notImplemented: [],
    },
  };
  const ref = `_${PROJECT}_/l1/${FOLDER}/${artifactId}.defs.ts`;
  const rendered = renderDefinition(definition, ref);
  assert.ok('source' in rendered, JSON.stringify(rendered));
  return rendered.source;
}

function valueDef(): string {
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'valueObject',
    artifactId: 'Label',
    moduleName: PLAIN,
    status: 'pending',
    dependencies: [],
    data: { valueObjectId: 'Label', fields: [], referencedBy: ['note'] },
  };
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${PLAIN}/layer_3_domain/values/Label.defs.ts`);
  assert.ok('source' in rendered, JSON.stringify(rendered));
  return rendered.source;
}

function install(): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  add(files, FOLDER, 'OnePort', '.defs.ts', portDef('OnePort', 'One', 'read_one'));
  add(files, FOLDER, 'TwoPort', '.defs.ts', portDef('TwoPort', 'Two', 'read_two'));
  add(files, `${PLAIN}/layer_3_domain/values`, 'Label', '.defs.ts', valueDef());
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        return add(files, info.folder, info.shortName, info.extension, info.source ?? '');
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

test('ports layer plans two units and zero model calls, writes once, and keeps a hand edit', async () => {
  const files = install();
  const request = { scope: MODULE, target: '', force: false };
  const plan = await planModules(PROJECT, request);
  assert.equal(plan.refusal, '');
  const item = plan.modules[0];
  assert.equal(item.module, MODULE);
  assert.deepEqual(item.layers, ['ports']);
  const units = item.units.filter(unit => unit.layer === 'ports');
  assert.deepEqual(units.map(unit => unit.unitId), ['OnePort', 'TwoPort']);
  const work = await pendingModelWork(PROJECT, MODULE, request);
  const report = [planReport(request, plan.modules), '', '## Model work of this run', ...pendingText([work])].join('\n');
  assert.match(report, /- ports: OnePort, TwoPort$/m);
  assert.equal(report.includes('(LLM:'), false);
  assert.match(report, /Model calls: 0 unit\(s\) from scratch\. This run calls no model\./);

  const plain = await planModules(PROJECT, { scope: PLAIN, target: '', force: false });
  assert.deepEqual(plain.modules, []);
  assert.match(plain.refusal, /^L1_OLD_FORM: module .* is in the old L1 form; run @@agentDefsL1 .* \/rebuild$/u);

  assert.equal(createAgent().agentName, M12_PORTS_AGENT_NAME);
  const run = { project: PROJECT, module: MODULE, scope: MODULE, target: '', force: true };
  const first = await runDeterministicLayer(run, 'ports');
  assert.equal(first.filter(line => line.includes(':')).length, 2);
  for (const id of ['OnePort', 'TwoPort']) {
    const text = files[`${PROJECT}_1_${FOLDER}/${id}.ts`].content;
    assert.match(text, new RegExp(`\\b${id === 'OnePort' ? 'read_one' : 'read_two'}\\(`));
    const dir = mkdtempSync(path.join(tmpdir(), 'port-layer-'));
    try {
      writeFileSync(path.join(dir, `${id}.ts`), text);
      writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
        compilerOptions: { strict: true, noEmit: true, target: 'ES2022', module: 'nodenext', moduleResolution: 'nodenext', skipLibCheck: true },
        files: [`${id}.ts`],
      }));
      execFileSync(process.execPath, [path.join(MLS, 'node_modules/typescript/bin/tsc'), '-p', path.join(dir, 'tsconfig.json')], { stdio: 'pipe' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const before = files[`${PROJECT}_1_${FOLDER}/OnePort.ts`].content;
  const selected = (await loadRun(run)).selected;
  const written = await writeModuleReport(run, selected, []);
  assert.equal(written.report.counts.done, 2);
  assert.equal(written.report.counts.reused, 0);
  assert.deepEqual(written.report.byLayer.ports, { done: 2 });
  assert.equal(written.report.missing.some(item => item.startsWith('ports/')), false);
  for (const id of ['OnePort', 'TwoPort']) {
    const status = await readUnitStatus(PROJECT, MODULE, 'ports', id);
    assert.equal(status?.status, 'done');
    assert.equal(status?.inputParts, undefined);
    assert.equal(Object.keys(status?.outputs ?? {}).length, 1);
  }
  const second = await runDeterministicLayer(run, 'ports');
  assert.deepEqual(second, ['OnePort: kept: already exists', 'TwoPort: kept: already exists']);
  assert.equal(files[`${PROJECT}_1_${FOLDER}/OnePort.ts`].content, before);
  const again = await writeModuleReport(run, (await loadRun(run)).selected, []);
  assert.equal(again.report.counts.done, 0);
  assert.equal(again.report.counts.reused, 2);
  assert.deepEqual(again.report.byLayer.ports, { reused: 2 });
  assert.equal(again.report.missing.some(item => item.startsWith('ports/')), false);

  files[`${PROJECT}_1_${FOLDER}/OnePort.ts`].content = 'export interface HandEdit { id: string }\n';
  const kept = await runDeterministicLayer({ ...run, force: true }, 'ports');
  assert.match(kept[0], /kept: already exists/);
  assert.equal(files[`${PROJECT}_1_${FOLDER}/OnePort.ts`].content, 'export interface HandEdit { id: string }\n');
  const hand = await readUnitStatus(PROJECT, MODULE, 'ports', 'OnePort');
  assert.equal(hand?.status, 'reused');
  assert.equal(await readOptional({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'TwoPort', extension: '.ts' }) !== null, true);
});

test('d1_477 s4a: refresh rewrites the port whose text moved and keeps the other; dry lists and does not write', async () => {
  const files = install();
  const run = { project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false as const };
  await runPortLayer(run);
  const two = files[`${PROJECT}_1_${FOLDER}/TwoPort.ts`].content;
  const oneDef = files[`${PROJECT}_1_${FOLDER}/OnePort.defs.ts`];
  oneDef.content = oneDef.content.replace('Reads one row', 'Reads one shelf');
  const listed = await runPortLayer({ ...run, refresh: true, dry: true });
  assert.match(listed.join('\n'), /OnePort\.ts: would redo: the def moved/u);
  assert.match(listed.join('\n'), /TwoPort\.ts: kept/u);
  assert.equal(files[`${PROJECT}_1_${FOLDER}/OnePort.ts`].content.includes('Reads one shelf'), false);
  const written = await runPortLayer({ ...run, refresh: true });
  assert.match(written.join('\n'), /OnePort\.ts: written/u);
  assert.match(written.join('\n'), /TwoPort\.ts: kept/u);
  assert.match(files[`${PROJECT}_1_${FOLDER}/OnePort.ts`].content, /Reads one shelf/u);
  assert.equal(files[`${PROJECT}_1_${FOLDER}/TwoPort.ts`].content, two);
  const again = await runPortLayer({ ...run, refresh: true });
  assert.match(again.join('\n'), /OnePort\.ts: kept/u);
  assert.equal(files[`${PROJECT}_1_${FOLDER}/TwoPort.ts`].content, two);
});
