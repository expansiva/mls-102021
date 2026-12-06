/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/workflows45/operationUsecaseGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { loadWorkflowContext, workflowAnswerProblems } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/context.js';
import { operationUsecaseProblems } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/operationUsecaseGate.js';

const USECASE_SOURCE = [
  'export interface SealNoteInput { id: string }',
  'export interface SealNoteOutput { id: string }',
  'export async function sealNote(input: SealNoteInput, ctx: RequestContext): Promise<SealNoteOutput> {',
  '  return input;',
  '}',
].join('\n');

function processUnit(operations: Array<{ operation: string; steps: string[] }>): M12Unit {
  const data = {
    processId: 'flow',
    trigger: { kind: 'actor', actorRef: 'clerk' },
    functions: ['run'],
    operations,
  };
  return {
    unitId: 'flow',
    definition: { artifactType: 'workflowProcess', artifactId: 'flow', data, dependencies: [] },
    declared: { data },
    outputRef: '_102047_/l1/pedido/layer_2_application/workflows/flow.ts',
  } as unknown as M12Unit;
}

function usecaseUnit(): M12Unit {
  const data = { entityId: 'Note', operation: 'transition', transitionRef: 'sealNote', functions: [{ functionName: 'sealNote' }] };
  return {
    unitId: 'sealNote',
    defRef: '_102047_/l1/pedido/layer_2_application/usecases/sealNote.defs.ts',
    definition: { artifactType: 'usecase', artifactId: 'sealNote', data, dependencies: [] },
    outputRef: '_102047_/l1/pedido/layer_2_application/usecases/sealNote.ts',
  } as unknown as M12Unit;
}

function l4(): string {
  return `export const workflows = ${JSON.stringify({ processes: [{ processId: 'flow', tasks: [], functions: [{ functionId: 'run', description: 'runs' }] }] })} as const;`;
}

test('the prompt tells a covered operation to call the usecase and not the port, and keeps the old line without one', async () => {
  const read = async (ref: string) => {
    if (ref.endsWith('/workflows.defs.ts')) return l4();
    if (ref.endsWith('/usecases/sealNote.ts')) return USECASE_SOURCE;
    return null;
  };
  const ctx = { run: { project: 102047, module: 'pedido' }, units: [usecaseUnit()], read } as never;
  const covered = await loadWorkflowContext(ctx, processUnit([
    { operation: 'Note.sealNote', steps: ['close'] },
    { operation: 'Task.ping', steps: ['ping'] },
  ]));
  assert.match(covered.human, /call `sealNote\(input, ctx\)` inside the transition of the step \(`close`\), with the entity data the step has; the rule and the events of this operation are in the usecase: do not write the entity through its port for this operation/);
  assert.match(covered.human, /## Usecase sealNote/);
  assert.match(covered.human, /export async function sealNote\(input: SealNoteInput, ctx: RequestContext\): Promise<SealNoteOutput>/);
  const uncovered = covered.human.match(/- Task\.ping \(ping\):[^\n]*/u)?.[0] ?? '';
  assert.equal(uncovered, '- Task.ping (ping): no usecase: the function applies it through the entity port (POOL_ABSENT)');
});

test('the gate refuses a port write and a missing usecase call, and accepts the call without the port', () => {
  const covered = [{ operation: 'Note.sealNote', steps: ['close'], names: ['sealNote'], portWrite: 'sealNote', upsert: false }];
  const direct = 'export async function run() { await positions.transition({ ...position, status: "closed" }, \'sealNote\'); }';
  const refused = operationUsecaseProblems(direct, covered);
  assert.ok(refused.some(item => item.startsWith('WORKFLOW_PORT_WRITE_WITH_USECASE')));
  assert.ok(refused.some(item => item.startsWith('WORKFLOW_OPERATION_WITHOUT_USECASE_CALL')));
  const comment = 'export async function run() { /* sealNote(input, ctx) */ await positions.transition(position, "sealNote"); }';
  assert.equal(operationUsecaseProblems(comment, covered).length, 2);
  const good = 'export async function run() { await sealNote(input, ctx); await positions.list(); await positions.get(id); }';
  assert.deepEqual(operationUsecaseProblems(good, covered), []);
  const open = [{ operation: 'Item.spawn', steps: ['make'], names: [], portWrite: '', upsert: false }];
  assert.deepEqual(operationUsecaseProblems('await items.create(row); await items.transition(row, \'spawn\');', open), []);
  const bare = [{ operation: 'Item.spawn', steps: ['make'], names: ['spawnItem'], portWrite: 'create', upsert: false }];
  assert.deepEqual(operationUsecaseProblems('await spawnItem(input, ctx);', bare), []);
  assert.ok(operationUsecaseProblems('await items.create(row);', bare).some(item => item.startsWith('WORKFLOW_PORT_WRITE_WITH_USECASE')));
  const arrival = [{ ...bare[0], upsert: true }];
  assert.deepEqual(operationUsecaseProblems('await spawnItem(input, ctx); await items.create(row); await items.update(row);', arrival), []);
});

test('the repair returns the port and the missing-call messages', async () => {
  const read = async (ref: string) => ref.endsWith('/workflows.defs.ts') ? l4() : null;
  const unit = processUnit([{ operation: 'Note.sealNote', steps: ['close'] }]);
  const code = 'export async function run() { await positions.transition({ status: "closed" }, \'sealNote\'); }';
  const problems = await workflowAnswerProblems({ run: { project: 102047, module: 'pedido' }, units: [usecaseUnit()], read } as never, unit, code, []);
  assert.ok(problems.some(item => item.startsWith('WORKFLOW_PORT_WRITE_WITH_USECASE')), problems.join('\n'));
  assert.ok(problems.some(item => item.startsWith('WORKFLOW_OPERATION_WITHOUT_USECASE_CALL')), problems.join('\n'));
  const accepted = await workflowAnswerProblems({ run: { project: 102047, module: 'pedido' }, units: [usecaseUnit()], read } as never, unit, 'export async function run() { await sealNote(input, ctx); }', []);
  assert.equal(accepted.some(item => item.startsWith('WORKFLOW_PORT_WRITE_WITH_USECASE') || item.startsWith('WORKFLOW_OPERATION_WITHOUT_USECASE_CALL')), false);
  const open = processUnit([{ operation: 'Item.spawn', steps: ['make'] }]);
  const portOk = await workflowAnswerProblems({ run: { project: 102047, module: 'pedido' }, units: [], read } as never, open, 'export async function run() { await items.create(row); }', []);
  assert.equal(portOk.some(item => item.startsWith('WORKFLOW_PORT_WRITE_WITH_USECASE') || item.startsWith('WORKFLOW_OPERATION_WITHOUT_USECASE_CALL')), false);
});
