/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/seedRows25/roleRef.test.ts" enhancement="_blank"/>

// d1_440 s1: a scenario row that cites a role of the MDM (`ref:<field>:<Role>`) points at the example person of the actor that declares the role.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { M12Context } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { seedOntologyRef, stableActorMdmId } from '/_102021_/l2/agentMaterializeL1/hexagonal/shared/seedRowsContext.js';
import { scenarioSeedOutcome } from '/_102021_/l2/agentMaterializeL1/steps/seedRows25/agentM12SeedRows.js';

const PROJECT = 102999;
const MODULE = 'demoShop';

const literal = (name: string, body: Record<string, unknown>): string => `export const demoShop${name} = ${JSON.stringify({ moduleName: MODULE, entityId: name, description: name, ...body }, null, 2)} as const;\n`;

const ONTOLOGY: Record<string, string> = {
  Buyer: literal('Buyer', { kind: 'role', roleTag: 'demoShop.Buyer' }),
  Order: literal('Order', { kind: 'entity', record: { fields: { id: { type: 'uuid', required: true, derived: true, indexed: true }, buyerId: { type: 'record', required: true }, note: { type: 'string', required: true } } } }),
  Line: literal('Line', { kind: 'entity', record: { fields: { id: { type: 'uuid', required: true, derived: true, indexed: true }, orderId: { type: 'record', required: true }, note: { type: 'string', required: true } } } }),
};

const access = (actors: Array<{ actorId: string; personEntity: string }>): string => `export const demoShopAccess = ${JSON.stringify({ moduleName: MODULE, actors: actors.map(actor => ({ ...actor, title: actor.actorId })), grants: [] })} as const;\n`;

const tableUnit = (tableId: string, entityId: string, fields: string[]) => ([
  { definition: { artifactType: 'table', artifactId: tableId, moduleName: MODULE, dependencies: [`_${PROJECT}_/l1/${MODULE}/entities/${tableId}.defs.ts`], data: { tableId, entityId, physicalName: tableId, primaryKey: ['id'], uniqueKeys: [], indexes: [] } } },
  { defRef: `_${PROJECT}_/l1/${MODULE}/entities/${tableId}.defs.ts`, definition: { artifactType: 'entity', artifactId: entityId, moduleName: MODULE, dependencies: [], data: { entityId, storageTarget: 'moduleDatabase', fields: ['id', ...fields].map(name => ({ name, type: 'string', ...(name.endsWith('Id') ? { indexed: true } : {}) })) } } },
]);

function context(actors: Array<{ actorId: string; personEntity: string }>): M12Context {
  const scenarios = [
    { scenarioId: 'orderOne', tableId: 'order', entityId: 'Order', states: [], constraints: ['ref:buyerId:Buyer'] },
    { scenarioId: 'lineOne', tableId: 'line', entityId: 'Line', states: [], constraints: ['ref:orderId:Order'] },
  ];
  const units = [
    { definition: { artifactType: 'persistenceSeeds', artifactId: 'seeds', moduleName: MODULE, dependencies: [], data: { datasets: [], scenarios } } },
    ...tableUnit('order', 'Order', ['buyerId', 'note']),
    ...tableUnit('line', 'Line', ['orderId', 'note']),
  ];
  const files: Record<string, string> = { [`_${PROJECT}_/l4/${MODULE}/access.defs.ts`]: access(actors) };
  for (const [entity, source] of Object.entries(ONTOLOGY)) files[seedOntologyRef(PROJECT, MODULE, entity)] = source;
  return { run: { project: PROJECT, module: MODULE }, units, appEnv: 'presentation', read: async (ref: string) => files[ref] ?? null, referenceSeeds: [] } as unknown as M12Context;
}

void test('d1_440: a ref to a role points at the example person of the actor that declares it', async () => {
  const outcome = await scenarioSeedOutcome(context([{ actorId: 'buyerB', personEntity: 'Buyer' }, { actorId: 'buyerA', personEntity: 'Buyer' }, { actorId: 'staff', personEntity: '' }]));
  assert.deepEqual(outcome.dropped, []);
  const order = outcome.datasets.find(item => item.seedFor === 'order')?.rows[0];
  assert.ok(order);
  assert.equal(order.buyerId, await stableActorMdmId(MODULE, 'buyerA'), 'the first actor by actorId, the id `actorMdmSeedRows` gives that actor');
});

void test('d1_440: a ref to a role no actor declares leaves the row out, with the reason; the child row that cites it goes with it', async () => {
  const outcome = await scenarioSeedOutcome(context([{ actorId: 'staff', personEntity: '' }]));
  const dropped = outcome.dropped.find(item => item.scenarioId === 'orderOne');
  assert.ok(dropped);
  assert.equal(dropped.reason, 'Buyer is a role of the MDM and no actor of access.defs.ts declares it as personEntity: the row has no person to point at');
  assert.equal(outcome.datasets.some(item => item.seedFor === 'order'), false);
  assert.ok(outcome.dropped.some(item => item.scenarioId === 'lineOne'), 'the cascade is named by the gate that already exists');
});

void test('d1_440: a ref to an entity of the module is the id of its row, as before', async () => {
  const outcome = await scenarioSeedOutcome(context([{ actorId: 'buyer', personEntity: 'Buyer' }]));
  const order = outcome.datasets.find(item => item.seedFor === 'order')?.rows[0];
  const line = outcome.datasets.find(item => item.seedFor === 'line')?.rows[0];
  assert.ok(order && line);
  assert.equal(line.orderId, order.id);
});
