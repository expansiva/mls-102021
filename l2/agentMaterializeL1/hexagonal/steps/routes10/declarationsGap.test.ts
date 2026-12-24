/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/declarationsGap.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { prepareDeclarations, routeWork, useDeclarationBuilder, useRealDeclarationBuilder } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';

const PROJECT = 102096;
const MODULE = 'ticketDesk';

function page(name: string, fn: string, usecase: string): string {
  return `export const definition = ${JSON.stringify({
    artifactType: 'l1Endpoint',
    page: name,
    routes: [{ route: `${name}.read`, function: fn, contract: `l2/${MODULE}/web/contracts/desk.ts`, needs: ['The page asks for one row.'], usecases: [usecase] }],
  })} as const;\n`;
}

void test('d1_495 s6: a use case without a .ts does not stop the declarations, and its route is notGenerated', async () => {
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel.replace(/\.ts$/u, '.d.ts'), dts: `export {};\n` })));
  const files: Record<string, string> = {
    [`l2/${MODULE}/web/contracts/desk.ts`]: `export const desk = {
  "one.read": { "access": { "actors": ["clerk"], "grants": ["read"] } },
  "two.read": { "access": { "actors": ["clerk"], "grants": ["read"] } },
  "three.read": { "access": { "actors": ["clerk"], "grants": ["read"] } }
} as const;
export interface DeskRoutes {
  'one.read': { input: Record<string, never> };
  'two.read': { input: Record<string, never> };
  'three.read': { input: Record<string, never> };
}\n`,
    [`${MODULE}/layer_1_external/auth/authorityMap.defs.ts`]: 'export const entries = [{ "grantId": "read", "actorRef": "clerk" }] as const;\n',
    [`${MODULE}/layer_1_external/assembly.ts`]: 'export function authorizeRoute(): string[] { return []; }\n',
    [`${MODULE}/layer_1_external/http_controllers/one.defs.ts`]: page('one', 'readOne', 'ReadOne'),
    [`${MODULE}/layer_1_external/http_controllers/two.defs.ts`]: page('two', 'readTwo', 'ReadTwo'),
    [`${MODULE}/layer_1_external/http_controllers/three.defs.ts`]: page('three', 'readThree', 'ReadThree'),
    [`${MODULE}/layer_2_application/usecases/ReadOne.ts`]: 'export async function readOne(): Promise<{ id: string }> { return { id: "" }; }\n',
    [`${MODULE}/layer_2_application/usecases/ReadTwo.ts`]: 'export async function readTwo(): Promise<{ id: string }> { return { id: "" }; }\n',
    [`${MODULE}/pipeline/agentMaterializeL1/usecases/ReadThree.json`]: JSON.stringify({ status: 'stopped', problems: ['STOPPED ReadThree: the def does not explain shelf'] }),
  };
  const io = memoryIo(files);
  const report = await prepareDeclarations(io, PROJECT, MODULE);
  assert.match(report, /ReadThree: STOPPED ReadThree/);
  assert.match(io.files[`${MODULE}/pipeline/agentMaterializeL1/declarations/ReadOne.d.ts`] ?? '', /export \{\}/);
  assert.match(io.files[`${MODULE}/pipeline/agentMaterializeL1/declarations/ReadTwo.d.ts`] ?? '', /export \{\}/);
  assert.equal(io.files[`${MODULE}/pipeline/agentMaterializeL1/declarations/ReadThree.d.ts`], undefined);
  const work = await routeWork(io, MODULE);
  assert.equal(work.find(row => row.name === 'three.readThree')?.pending, false);
  assert.match(work.find(row => row.name === 'three.readThree')?.reason ?? '', /notGenerated: three\.readThree: use case ReadThree not generated/);
  assert.equal(work.find(row => row.name === 'one.readOne')?.pending, true);
  assert.equal(work.find(row => row.name === 'two.readTwo')?.pending, true);
  useRealDeclarationBuilder();
});
