/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/workflows45/d1_401.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { tablesHaveHumanStep, workflowTablesFromL4 } from '/_102021_/l2/agentMaterializeL1/emitters/workflowEmit.js';
import { engineUseRules, loadWorkflowContext } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/context.js';

const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompt.md'), 'utf8');

function source(kind: string): string {
  return 'export const workflows = ' + JSON.stringify({
    processes: [{
      processId: 'cycle',
      functions: [{ functionId: 'runStep', description: 'Runs the step.' }],
      tasks: [{ taskId: 'act', kind, title: 'Act', actorRef: 'clerk' }],
    }],
  }) + ' as const;';
}

function unit(): M12Unit {
  const data = { processId: 'cycle', trigger: { kind: 'event', event: 'started' }, functions: ['runStep'], operations: [] };
  return { unitId: 'cycle', definition: { artifactType: 'workflowProcess', artifactId: 'cycle', data, dependencies: [] }, declared: { data }, outputRef: '_102099_/l1/sample/layer_2_application/workflows/cycle.ts', defRef: 'def' } as unknown as M12Unit;
}

async function rendered(kind: string): Promise<string> {
  const text = source(kind);
  const read = async (ref: string) => ref.endsWith('/workflows.defs.ts') ? text : null;
  const loaded = await loadWorkflowContext({ run: { project: 102099, module: 'sample' }, units: [unit()], read } as never, unit());
  return loaded.human;
}

test('resolveStepPerson is in the rendered context only when a table has a human step', async () => {
  const alert = await rendered('alert');
  const human = await rendered('human');
  assert.equal(tablesHaveHumanStep(workflowTablesFromL4(source('alert'))), false);
  assert.equal(tablesHaveHumanStep(workflowTablesFromL4(source('human'))), true);
  assert.equal(alert.includes('resolveStepPerson'), false);
  assert.match(human, /resolveStepPerson\(ctx, \{ actorRef, step, history \}\)/);
  const rules = engineUseRules('sample', 'cycle', 'event', true);
  assert.ok(human.includes(rules));
  assert.equal(human.includes('tarefas'), false);
  assert.equal(human.includes('concluirAviso'), false);
  assert.equal(alert.includes('tarefas'), false);
  assert.equal(alert.includes('concluirAviso'), false);
  assert.equal(prompt.includes('resolveStepPerson'), false);
  assert.equal(prompt.includes('tarefas'), false);
  assert.equal(prompt.includes('concluirAviso'), false);
  assert.match(prompt, /success transition and `to: 'end'/);
});
