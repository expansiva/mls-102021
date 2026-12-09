/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/workflows45/d1_458.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { loadWorkflowContext, scheduledHelpers } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/context.js';

const prompt = readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8');

function unit(): M12Unit {
  const data = {
    processId: 'cycle',
    trigger: { kind: 'scheduled', schedule: 'every day at 08:00' },
    functions: ['openCycle'],
    occurrence: { entityId: 'Cycle' },
    operations: [],
  };
  return {
    unitId: 'cycle',
    definition: { artifactType: 'workflowProcess', artifactId: 'cycle', data, dependencies: [] },
    declared: { data },
    outputRef: '_102099_/l1/sample/layer_2_application/workflows/cycle.ts',
  } as unknown as M12Unit;
}

test('d1_458 s2: the scheduled context finds and opens with the same periodSeed', async () => {
  const helpers = scheduledHelpers('cycle', 'Cycle', 102099, 'sample');
  const lastRunOf = helpers.slice(helpers.indexOf('async function lastRunOf'));
  assert.match(lastRunOf, /periodSeed\(period, recipient\)/);
  assert.equal(lastRunOf.includes('toISOString'), false);
  assert.match(helpers, /export function periodSeed/);

  const l4 = `export const workflows = ${JSON.stringify({ processes: [{ processId: 'cycle', functions: [{ functionId: 'openCycle', description: 'Opens the occurrence.' }] }] })} as const;`;
  const read = async (ref: string) => ref.endsWith('/workflows.defs.ts') ? l4 : null;
  const loaded = await loadWorkflowContext({ run: { project: 102099, module: 'sample' }, units: [unit()], read } as never, unit());
  assert.ok(loaded.human.includes(helpers));
  assert.match(loaded.human, /const period = evaluateSchedule\(SCHEDULE, now, null\)/);
  assert.match(loaded.human, /lastRunOf\(ctx, period, recipient\?\)/);
  assert.match(loaded.human, /occurrenceRecordId\(ctx, 'cycle', periodSeed\(period, recipient\?\)\)/);

  assert.match(prompt, /`lastRun` is `lastRunOf`/);
  assert.match(prompt, /`periodSeed\(period, recipient\?\)` when the process is scheduled/);
  assert.equal(prompt.includes('cycle'), false);
  assert.equal(prompt.includes('sample'), false);
});
