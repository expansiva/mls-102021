/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/d1_414.test.ts" enhancement="_blank"/>

// d1_414 s1: a rule no transition binds still cites another entity, so that entity's port and file reach the model.

import assert from 'node:assert/strict';
import test from 'node:test';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { loadUsecaseContext } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';

const PROJECT = 102099;
const MODULE = 'zzcite';

function keyOf(info: M12FileInfo): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function ontology(title: string): string {
  return `export const definition = ${JSON.stringify({ title, record: { fields: { id: { type: 'uuid' } } } })} as const;\n`;
}

function unit(artifactType: string, artifactId: string, data: Record<string, unknown>, outputRef: string, dependencies: string[] = []): M12Unit {
  const definition = { artifactType, artifactId, moduleName: MODULE, data, dependencies };
  return { definition, declared: definition, outputRef, defRef: outputRef.replace(/\.ts$/u, '.defs.ts'), output: { project: PROJECT, level: 1, folder: '', shortName: artifactId, extension: '.ts' } } as unknown as M12Unit;
}

const RULES = `export const rules = ${JSON.stringify({ rules: {
  spotsUnbound: 'When the venue is full the write waits.',
  spotsLocal: 'When the venue is full the write refuses.',
  plainUnbound: 'Each record stays unique by itself.',
} })} as const;\n`;

const A_ONTOLOGY = `_${PROJECT}_/l4/${MODULE}/ontology/A.defs.ts`;
const B_ONTOLOGY = `_${PROJECT}_/l4/${MODULE}/ontology/B.defs.ts`;

function row(ruleId: string, unbound: boolean): Record<string, string> {
  return unbound
    ? { ruleId, enforcement: 'pending', gap: 'RULE_UNBOUND', origin: `l4/${MODULE}/rules.defs.ts#${ruleId}` }
    : { ruleId, enforcement: 'local', origin: `l4/${MODULE}/rules.defs.ts#${ruleId}` };
}

async function humanOf(ruleId: string, unbound: boolean): Promise<string> {
  const previous = globalThis.mls;
  const rulesInfo: M12FileInfo = { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' };
  const rulesFile = { ...rulesInfo, status: 'changed', getContent: async () => RULES, getValueInfo: async () => ({ content: RULES }) };
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: { [keyOf(rulesInfo)]: rulesFile }, getKeyToFile: keyOf } };
  const files = new Map<string, string>([[A_ONTOLOGY, ontology('Alpha')], [B_ONTOLOGY, ontology('Venue')]]);
  const usecase = unit('usecase', 'createA', {
    usecaseId: 'createA',
    entityId: 'A',
    operation: 'create',
    rulesApplied: [ruleId],
    functions: [{ functionName: 'createA', input: [{ name: 'name', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
    rulePlan: [row(ruleId, unbound)],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createA.ts`, [A_ONTOLOGY]);
  const entityA = unit('domainEntity', 'A', { entityId: 'A', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/a.ts`, [A_ONTOLOGY]);
  const entityB = unit('domainEntity', 'B', { entityId: 'B', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/b.ts`, [B_ONTOLOGY]);
  const portB = unit('repositoryPort', 'B', { entityId: 'B', interfaceName: 'BRepository' }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/bRepository.ts`);
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [usecase, entityA, entityB, portB], read: async (ref: string) => files.get(ref) ?? null };
  try {
    return (await loadUsecaseContext(ctx as never, usecase)).human;
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
}

function cited(human: string, kind: string): string {
  return human.split(`## Entity cited by a rule: ${kind} `).slice(1).join('\n');
}

void test('d1_414 s1: an unbound rule that names another entity puts that entity and its port in the context', async () => {
  const human = await humanOf('spotsUnbound', true);
  assert.match(human, /## Entity cited by a rule: repositoryPort B \(spotsUnbound\)/u);
  assert.match(human, /## Entity cited by a rule: domainEntity B \(spotsUnbound\)/u);
  assert.match(cited(human, 'repositoryPort'), /Read its records through this port/u);
  assert.match(cited(human, 'domainEntity'), /Read its records through this port/u);
});

void test('d1_414 s1: a rule that names the other entity and is enforced still cites it', async () => {
  const human = await humanOf('spotsLocal', false);
  assert.match(human, /## Entity cited by a rule: repositoryPort B \(spotsLocal\)/u);
  assert.match(human, /## Entity cited by a rule: domainEntity B \(spotsLocal\)/u);
});

void test('d1_414 s1: an unbound rule that names no entity adds no cited-entity section', async () => {
  const human = await humanOf('plainUnbound', true);
  assert.equal(human.includes('## Entity cited by a rule:'), false);
  assert.match(human, /## Rules of this entity that no transition binds/u);
  assert.match(human, /plainUnbound: Each record stays unique by itself/u);
});
