/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.ts" enhancement="_blank"/>

// d1_494 s1. Neutral module in the stage format (stages 1, 2, 5 and 6). The library fixture stays as it is.

import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';

export const STAGE_MODULE = 'ticketDesk';

export interface StageFixtureFile {
  folder: string;
  shortName: string;
  content: string;
}

const plain = (body: Record<string, unknown>): string => `export const definition = ${JSON.stringify(body)} as const;\n`;

/** Stages 1, 2, 5 and 6 for `ticketDesk`. Tables and adapters stay on the v2 envelope stage 5 writes. */
export function ticketDeskFiles(project: number): StageFixtureFile[] {
  const moduleName = STAGE_MODULE;
  const entityDef = `_${project}_/l1/${moduleName}/layer_3_domain/entities/Ticket.defs.ts`;
  const portDef = `_${project}_/l1/${moduleName}/layer_2_application/ports/TicketPort.defs.ts`;
  const table = renderDefinition(tableDef(project, moduleName), `_${project}_/l1/${moduleName}/layer_1_external/persistence/TicketTable.defs.ts`);
  const adapter = renderDefinition(adapterDef(project, moduleName), `_${project}_/l1/${moduleName}/layer_1_external/persistence/TicketAdapter.defs.ts`);
  if (!('source' in table) || !('source' in adapter)) throw new Error('ticketDesk fixture did not render');
  return [
    { folder: `${moduleName}/layer_3_domain/entities`, shortName: 'Ticket', content: plain({
      schemaVersion: '2026-12-17-l1-domain-v2', artifactType: 'l1DomainEntity', artifactId: 'Ticket', moduleName, status: 'pending', dependencies: [`_${project}_/l4/ontology/tdm.defs.ts`, `_${project}_/l4/${moduleName}/ontology/Ticket.defs.ts`],
      data: { storage: 'table', fields: [{ path: 'id', writtenBy: 'system' }, { path: 'version', writtenBy: 'system' }, { path: 'title', writtenBy: 'module' }] },
    }) },
    { folder: `${moduleName}/layer_3_domain`, shortName: 'errors', content: plain({
      schemaVersion: '2026-12-16-l1-domain-v1', artifactType: 'l1DomainErrors', artifactId: 'errors', moduleName, status: 'pending', dependencies: [],
      data: { errors: [{ code: 'NOT_FOUND', category: 'notFound', i18nKey: `${moduleName}.errors.NOT_FOUND`, defaultTextEn: 'Not found.' }] },
    }) },
    { folder: `${moduleName}/layer_2_application/ports`, shortName: 'TicketPort', content: plain({
      schemaVersion: '2026-12-16-l1-port-v1', artifactType: 'l1Port', artifactId: 'TicketPort', moduleName, status: 'pending', dependencies: [entityDef],
      data: {
        entity: 'Ticket', entityDef, family: 'tdm',
        functions: [{ name: 'read_byId', capability: 'read.byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null', sentence: 'Reads one ticket by id.' }],
        notImplemented: [],
      },
    }) },
    { folder: `${moduleName}/layer_2_application/ports`, shortName: 'Ports', content: plain({
      schemaVersion: '2026-12-16-l1-port-v1', artifactType: 'l1Ports', artifactId: 'Ports', moduleName, status: 'pending', dependencies: [portDef],
      data: {
        ports: [{ field: 'ticket', port: 'TicketPort', def: portDef }],
        sessionActor: { mdmId: 'string | null', organization: 'string', roles: 'string[]' },
        events: [],
        transaction: { name: 'transaction', params: [{ name: 'cb', type: '(ports: Ports) => Promise<T>' }], returns: 'Promise<T>' },
      },
    }) },
    { folder: `${moduleName}/layer_1_external/persistence`, shortName: 'TicketTable', content: table.source },
    { folder: `${moduleName}/layer_1_external/persistence`, shortName: 'TicketAdapter', content: adapter.source },
    { folder: `${moduleName}/layer_1_external/integration`, shortName: 'outbound', content: plain({
      schemaVersion: '2026-12-17-l1-outbound-v1', artifactType: 'l1Outbound', artifactId: 'outbound', moduleName, status: 'pending', dependencies: [],
      data: { events: [{ id: 'ticketOpened', on: 'create', entity: 'Ticket' }] },
    }) },
    { folder: `${moduleName}/layer_1_external`, shortName: 'assembly', content: plain({ artifactType: 'l1Assembly', moduleName }) },
  ];
}

function tableDef(project: number, moduleName: string): M1Definition {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'l1Table', artifactId: 'TicketTable', moduleName, status: 'pending', dependencies: [],
    data: {
      generatedBy: 'agentDefsL1', entityId: 'Ticket', source: `_${project}_/l4/${moduleName}/ontology/Ticket.defs.ts`, tableName: 'ticket',
      columns: [{ name: 'id', type: 'uuid', required: true }], primaryKey: ['id'], foreignKeys: [], indexes: [], uniqueKeys: [],
    },
  };
}

function adapterDef(project: number, moduleName: string): M1Definition {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'l1Adapter', artifactId: 'TicketAdapter', moduleName, status: 'pending', dependencies: [],
    data: {
      generatedBy: 'agentDefsL1', entityId: 'Ticket', family: 'tdm', source: `_${project}_/l4/${moduleName}/ontology/Ticket.defs.ts`,
      binding: { kind: 'table', artifactId: 'TicketTable' },
      functions: [{ capability: 'read.byId', function: 'read_byId', params: [{ name: 'id', type: 'string', optional: false }], returns: 'Row | null', catalog: 'Reads one ticket by id.' }],
    },
  };
}
