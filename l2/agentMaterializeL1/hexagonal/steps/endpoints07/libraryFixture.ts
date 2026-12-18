/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.ts" enhancement="_blank"/>

import { buildAssemblyDef, renderAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';

// A library (books in a table, members in the MDM, loans that publish an event): the module the tests of the hexagonal path run on, in memory. Not a module of a product.
export const PROJECT = 9002;
export const MODULE = 'library';
const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
export const ADAPTERS = [`${MODULE}/layer_1_external/adapters/BookAdapter.defs.ts`, `${MODULE}/layer_1_external/adapters/MemberAdapter.defs.ts`];

const call = (as: string, name: string, args: Record<string, string>) => ({ as, needId: as, usecase: { name, file: `${MODULE}/layer_2_application/usecases/${name}.defs.ts` }, args, want: [] });
const route = (name: string, patch: Record<string, unknown>) => ({ route: `${MODULE}.loans.${name}`, kind: 'qry', status: 'ready', actors: ['member'], needs: [], calls: [], authority: [], gaps: [], ...patch });
const need = (needId: string, from: string[]) => ({ needId, purpose: needId, params: from.map(item => ({ name: item.split('.').pop(), type: 'string', from: item })), wants: [], writes: false, rules: [], interpretations: [], paging: null });

const ENDPOINT = {
  artifactType: 'l1Endpoint', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', page: 'loans', contract: `_${PROJECT}_/l2/${MODULE}/web/contracts/loans.defs.ts`,
  routes: [
    route('lend', { kind: 'cmd', needs: [need('lend', ['input.bookId'])], calls: [call('lend', 'LendBook', { bookId: 'input.bookId', actor: 'session.actor' })], output: { 'loan.id': 'lend.loan.id' } }),
    route('history', { needs: [need('list', ['input.memberId'])], calls: [call('list', 'ListLoans', { memberId: 'input.memberId', actor: 'session.actor' })], output: { 'loans[].id': 'list.rows[].id' } }),
    route('fine', { status: 'unavailable', unavailable: { code: 'MODULE_DEFINITION_MISSING', status: 501, message: 'internal', details: { missing: [{ cause: 'l4Gap.fineRule', what: 'no fine', words: 'The fine of a late loan.' }] }, improve: 'l4Gap.fineRule', convention: '37' } }),
  ],
};

const usecase = (usecaseId: string, input: Record<string, unknown>, writes: boolean) => ({
  artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId, purpose: usecaseId, input, output: {}, actor: { from: 'input.actor' },
  reads: [], checks: [], computes: [], events: [], authority: [], serves: [],
  writes: writes ? [{ entity: 'Book', store: 'table', operation: 'update', fields: [], port: 'BookPort', function: 'update' }] : [],
});

export function libraryFiles(): Record<string, string> {
  const facts = { adapterDefs: ADAPTERS, grantIds: ['browse', 'lend'], eventIds: ['bookLent'], derivedDefs: [] };
  return {
    [`${MODULE}/layer_2_application/endpoints/loans.defs.ts`]: defs(ENDPOINT),
    [`${MODULE}/layer_2_application/usecases/LendBook.defs.ts`]: defs(usecase('LendBook', { bookId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, true)),
    [`${MODULE}/layer_2_application/usecases/ListLoans.defs.ts`]: defs(usecase('ListLoans', { memberId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, false)),
    [`${MODULE}/layer_1_external/assembly.defs.ts`]: renderAssemblyDef(PROJECT, buildAssemblyDef(MODULE, facts)),
    [ADAPTERS[0] as string]: defs({ data: { entityId: 'Book', family: 'tdm' } }),
    [ADAPTERS[1] as string]: defs({ data: { entityId: 'Member', family: 'mdm' } }),
    [`${MODULE}/layer_1_external/persistence/BookTable.defs.ts`]: defs({ data: { tableId: 'BookTable' } }),
    [`${MODULE}/layer_1_external/persistence/BookTable.ts`]: 'export const tableDefinition = { repositoryName: "book" } as const;\n',
    [`l4/${MODULE}/access.defs.ts`]: defs({ grants: [{ grantId: 'browse', actorRef: 'member', dataScope: { mode: 'organization' } }, { grantId: 'lend', actorRef: 'member', dataScope: { mode: 'own' } }] }),
    [`l4/${MODULE}/integration.defs.ts`]: defs({ outbound: [{ id: 'bookLent', kind: 'event', event: 'bookLent', on: 'Book.update' }] }),
    [`l4/${MODULE}/module.defs.ts`]: defs({ userLanguage: 'pt-BR' }),
  };
}

/** An in-memory module: refs are `<module>/...` for the l1 and `l4/<module>/...` for the L4. */
export function memoryIo(files: Record<string, string>): EndpointsIo & { files: Record<string, string> } {
  return {
    files,
    read: async ref => files[ref] ?? null,
    write: async (ref, text) => { files[ref] = text; },
    list: async folder => Object.keys(files).filter(ref => ref.startsWith(`${folder}/`) && !ref.slice(folder.length + 1).includes('/') && ref.endsWith('.defs.ts')).sort(),
  };
}
