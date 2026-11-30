/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/processWrites.test.ts" enhancement="_blank"/>

// d1_369: the context of a `create` or `update` usecase lists the process tasks that write the entity through it (the def of a process: `operations: <Entity>.<operation> -> task:<id>`).

import assert from 'node:assert/strict';
import test from 'node:test';

import { processTasksOf, processWritesSection } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';

const MODULE = 'fila';
const L4 = `export const workflows = ${JSON.stringify({ processes: [
  { processId: 'closeTicket', tasks: [{ taskId: 'stampClosing', description: 'Records who closed the ticket and the closing note.' }, { taskId: 'notify', description: 'Tells the owner.' }] },
  { processId: 'other', tasks: [{ taskId: 'x', description: 'Unrelated.' }] },
] })} as const;\n`;

function unit(artifactType: string, unitId: string, data: Record<string, unknown>, dependencies: string[] = []): never {
  return { unitId, definition: { artifactType, artifactId: unitId, data, dependencies } } as never;
}

const process = unit('workflowProcess', 'closeTicket', { processId: 'closeTicket', operations: [{ operation: 'Ticket.update', steps: ['task:stampClosing', 'task:notify'] }, { operation: 'Ticket.create', steps: ['task:notify'] }] });
const ctx = (units: never[]) => ({ run: { project: 102099, module: MODULE }, units, read: async (ref: string) => (ref.endsWith(`/l4/${MODULE}/workflows.defs.ts`) ? L4 : null) }) as never;

void test('d1_369: an update usecase lists the process tasks that write through it, with their text; a create lists the ones for create', async () => {
  const update = unit('usecase', 'updateTicket', { entityId: 'Ticket', operation: 'update' });
  const text = await processWritesSection(ctx([process, update]), update);
  assert.match(text, /## Process tasks that write through this usecase/u);
  assert.match(text, /its input accepts the fields they write/u);
  assert.match(text, /- closeTicket \/ stampClosing: Records who closed the ticket and the closing note\./u);
  assert.match(text, /- closeTicket \/ notify: Tells the owner\./u);
  assert.equal(text.includes('Unrelated'), false);
  const create = unit('usecase', 'createTicket', { entityId: 'Ticket', operation: 'create' });
  const created = await processWritesSection(ctx([process, create]), create);
  assert.match(created, /closeTicket \/ notify/u);
  assert.equal(created.includes('stampClosing'), false, 'only the tasks of Ticket.create');
});

void test('d1_369: no section for another operation, another entity, or when no process writes through the usecase', async () => {
  const get = unit('usecase', 'getTicket', { entityId: 'Ticket', operation: 'get' });
  const other = unit('usecase', 'updateNote', { entityId: 'Note', operation: 'update' });
  assert.equal(await processWritesSection(ctx([process, get]), get), '');
  assert.equal(await processWritesSection(ctx([process, other]), other), '');
  const update = unit('usecase', 'updateTicket', { entityId: 'Ticket', operation: 'update' });
  assert.equal(await processWritesSection(ctx([update]), update), '');
});

void test('d1_369: the tasks of a process are read from the l4 source; a source that is not there gives none', () => {
  assert.deepEqual(processTasksOf(L4, 'closeTicket').map(task => task.taskId), ['stampClosing', 'notify']);
  assert.deepEqual(processTasksOf(L4, 'missing'), []);
  assert.deepEqual(processTasksOf(null, 'closeTicket'), []);
  assert.deepEqual(processTasksOf('not a source', 'closeTicket'), []);
});
