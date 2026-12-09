/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/staleDefMdm.test.ts" enhancement="_blank"/>

// d1_448 s1b: a preserved usecase def whose `data.mdm.calls` is not the one the plan gives now is written again; the same plan, or none on both sides, leaves it as it is.

import assert from 'node:assert/strict';
import test from 'node:test';

import { installStudio, seed } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { artifactFile, renderDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { pendingDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { dependenciesStale } from '/_102021_/l2/agentDefsL1/steps/usecases50/io.js';

const PROJECT = 102097;
const DEF_PATH = `_${PROJECT}_/l1/moduloTeste/layer_2_application/usecases/createOrden.defs.ts`;
const DEPENDENCIES = [`_${PROJECT}_/l1/moduloTeste/layer_3_domain/entities/orden.defs.ts`];
const CALLS = [{ call: 'a.b', input: [{ field: 'x', from: { kind: 'input', field: 'y' } }] }];
const MDM = [{
  id: 'find',
  method: 'findByDocument',
  target: 'mdm',
  shape: 'read',
  capabilities: ['register.createOrAttach'],
  alternative: false,
  when: [],
  arguments: [{ name: 'docId', role: 'parameter', origin: { kind: 'contract', path: 'docId' } }],
  result: ['mdmId'],
}];

function onDisk(mdmCalls?: unknown): void {
  const definition = pendingDefinition('usecase', 'createOrden', 'moduloTeste', {
    usecaseId: 'createOrden', entityId: 'Orden', operation: 'create', rulesApplied: [], effects: [], calls: CALLS,
    ...(mdmCalls ? { mdm: { namespace: 'mdm', role: 'Cliente', atomic: true, calls: mdmCalls } } : {}),
  });
  definition.dependencies = [...DEPENDENCIES];
  const rendered = renderDefinition(definition, DEF_PATH);
  assert.ok('source' in rendered, JSON.stringify(rendered));
  seed(installStudio(PROJECT), artifactFile(PROJECT, DEF_PATH)!, (rendered as { source: string }).source, 'm');
}

void test('a preserved def with the same dependencies and calls and another mdm.calls is written again', async () => {
  onDisk();
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, CALLS, undefined, MDM), true);
  onDisk(MDM);
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, CALLS, undefined, [{ ...MDM[0], method: 'create' }]), true);
});

void test('the same mdm.calls leaves the def untouched; so does none on both sides', async () => {
  onDisk(MDM);
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, CALLS, undefined, JSON.parse(JSON.stringify(MDM))), false);
  onDisk();
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, CALLS, undefined, undefined), false);
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, CALLS, undefined), false);
});
