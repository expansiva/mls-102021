/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/registerHexagonal.ts" enhancement="_blank"/>

import { commitL5Registration, loadRegistrationFiles, reconcileL5Backend, type L5CommitIo, type L5FileFact } from '/_102021_/l2/agentMaterializeL1/helpers/reconcileL5.js';
import type { ModuleReader } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';

export interface RegisterDeps {
  project: number;
  moduleName: string;
  allowStructureStub: boolean;
  reader: ModuleReader;
  /** A qualified ref `_N_/lK/...`. */
  read(ref: string): Promise<string | null>;
  commit: L5CommitIo;
}

/**
 * d1_477 s3. The registration of a module of the hexagonal path in the l5, by the type of the def: an endpoint (`l1Endpoint`) is the controller, an `l1Table` is a table, the
 * assembly binds the ports (it is the composition root). The reconcile of the old path is the same one; what it learned is the roles. A page whose imports are not all in place
 * withholds the registration of the module (the runtime loads the whole folder: one controller importing a file that is not there breaks the boot).
 */
export async function registerHexagonal(deps: RegisterDeps): Promise<string> {
  const { project, moduleName } = deps;
  const base = `_${project}_/l1`;
  // The new path is one page file under http_controllers. A module that still has only the old folder keeps that folder.
  const pages = (await deps.reader.list(`${moduleName}/layer_1_external/http_controllers`)).filter(ref => ref.endsWith('.defs.ts'));
  const endpoints = pages.length > 0 ? pages : (await deps.reader.list(`${moduleName}/layer_2_application/endpoints`)).filter(ref => ref.endsWith('.defs.ts'));
  const tables = (await deps.reader.list(`${moduleName}/layer_1_external/persistence`)).filter(ref => ref.endsWith('Table.defs.ts'));
  const units = [
    ...endpoints.map(ref => ({ defPath: `${base}/${ref}`, artifactType: 'l1Endpoint' })),
    // the table of the new path is a `table` for the l5; the old types keep their roles
    ...tables.map(ref => ({ defPath: `${base}/${ref}`, artifactType: 'table' })),
  ];
  const files: L5FileFact[] = await loadRegistrationFiles(project, moduleName, units, deps.read);
  const assemblyRef = `${base}/${moduleName}/layer_1_external/assembly.ts`;
  const assemblySource = await deps.read(assemblyRef);
  const at = files.findIndex(file => file.ref === assemblyRef);
  if (at >= 0) files[at] = { ref: assemblyRef, source: assemblySource, role: 'repositoryRegistration' };
  else files.push({ ref: assemblyRef, source: assemblySource, role: 'repositoryRegistration' });
  const input = { project, moduleName, allowStructureStub: deps.allowStructureStub, phase: 'structure' as const, files, catalogRef: null, localTables: tables.length > 0, assemblyRef };
  // A dry run on an empty document only to read what the files say; nothing is written.
  const probe = reconcileL5Backend({ ...input, projectJson: '{}' });
  const absent = probe.pendings.filter(item => item.reason === 'ROUTE_DEPENDENCY_ABSENT');
  if (absent.length) return `pending: a page imports a file that was not generated (${[...new Set(absent.map(item => item.origin))].join(', ')}); the module was not registered.`;
  const result = await commitL5Registration(input, deps.commit, `agentMaterializeL1:${moduleName}`);
  const pendings = result.pendings.map(item => `${item.reason} ${item.origin}`);
  return `${result.action}: ${result.detail}${pendings.length ? `\n${pendings.join('\n')}` : ''}`;
}
