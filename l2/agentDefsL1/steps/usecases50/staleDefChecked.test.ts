/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/staleDefChecked.test.ts" enhancement="_blank"/>

// d1_423 s1b: a preserved usecase def whose `checkedByRequest` is not the one the plan gives now is written again; the same mark, or none on both sides, leaves it as it is.

import assert from 'node:assert/strict';
import test from 'node:test';

import { installStudio, seed } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { artifactFile, renderDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { pendingDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { dependenciesStale } from '/_102021_/l2/agentDefsL1/steps/usecases50/io.js';

const PROJECT = 102098;
const DEF_PATH = `_${PROJECT}_/l1/moduloTeste/layer_2_application/usecases/updateBot.defs.ts`;
const DEPENDENCIES = [`_${PROJECT}_/l1/moduloTeste/layer_3_domain/entities/bot.defs.ts`];
const MARK = [{ field: 'agentId', entity: 'Agent', usecase: 'listAgent' }];

function onDisk(checked?: unknown): void {
  const definition = pendingDefinition('usecase', 'updateBot', 'moduloTeste', {
    usecaseId: 'updateBot', entityId: 'Bot', operation: 'update', rulesApplied: [], effects: [], ...(checked ? { checkedByRequest: checked } : {}),
  });
  definition.dependencies = [...DEPENDENCIES];
  const rendered = renderDefinition(definition, DEF_PATH);
  assert.ok('source' in rendered, JSON.stringify(rendered));
  seed(installStudio(PROJECT), artifactFile(PROJECT, DEF_PATH)!, (rendered as { source: string }).source, 'm');
}

void test('a preserved def without the mark and a plan with it is written again', async () => {
  onDisk();
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, undefined, MARK), true);
});

void test('the same mark leaves the def untouched; so does no mark on both sides', async () => {
  onDisk(MARK);
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, undefined, JSON.parse(JSON.stringify(MARK))), false);
  onDisk();
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, undefined, undefined), false);
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, undefined), false, 'the other preserved defs: same answer as before');
});

void test('a mark that differs, or that the plan no longer gives, is written again', async () => {
  onDisk(MARK);
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, undefined, [{ ...MARK[0], usecase: 'listOther' }]), true);
  assert.equal(await dependenciesStale(PROJECT, DEF_PATH, DEPENDENCIES, undefined, undefined), true);
});
