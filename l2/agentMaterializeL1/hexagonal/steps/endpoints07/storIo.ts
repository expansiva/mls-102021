/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.ts" enhancement="_blank"/>

import { readOptional, removeStorFile, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { projectLockRef, type L5CommitIo } from '/_102021_/l2/agentMaterializeL1/helpers/reconcileL5.js';
import { storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { infoOfRef, type M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';

const DOUBLE_EXTENSIONS = ['.defs.ts', '.test.ts', '.d.ts'];

/** `<module>/layer_1_external/assembly.ts` is a file of the l1; `l4/<module>/access.defs.ts` is one of the l4. A pipeline `.json` keeps its extension. */
export function infoOfModuleRef(project: number, ref: string): M12FileInfo {
  const level = ref.startsWith('l4/') ? 4 : 1;
  const path = level === 4 ? ref.slice('l4/'.length) : ref;
  const slash = path.lastIndexOf('/');
  const folder = slash < 0 ? '' : path.slice(0, slash);
  const name = path.slice(slash + 1);
  const doubled = DOUBLE_EXTENSIONS.find(item => name.endsWith(item));
  const dot = doubled ? name.length - doubled.length : name.lastIndexOf('.');
  const extension = dot <= 0 ? '.ts' : (doubled || name.slice(dot));
  const shortName = dot <= 0 ? name : name.slice(0, dot);
  return { project, level, folder, shortName, extension };
}

/** The stor of the Studio as the step sees it. */
export function storEndpointsIo(project: number): EndpointsIo {
  return {
    read: ref => readOptional(infoOfModuleRef(project, ref)),
    write: async (ref, text) => { await writeText(infoOfModuleRef(project, ref), text); },
    list: async folder => {
      const level = folder.startsWith('l4/') ? 4 : 1;
      const where = level === 4 ? folder.slice('l4/'.length) : folder;
      return storEntries()
        .filter(file => file.project === project && file.level === level && file.folder === where && file.extension === '.defs.ts' && file.status !== 'deleted')
        .map(file => `${level === 4 ? 'l4/' : ''}${where}/${file.shortName}.defs.ts`)
        .sort();
    },
  };
}

/** The l5 as the step sees it: the lock, the read and the write that only happens when the bytes are still the ones read. */
export function storCommitIo(project: number): L5CommitIo {
  const lock = infoOfRef(projectLockRef(project), project);
  return {
    claim: async () => {
      if (!lock || (await readOptional(lock)) !== null) return false;
      await writeText(lock, `${JSON.stringify({ holder: 'agentMaterializeL1', at: new Date().toISOString() })}\n`);
      return true;
    },
    release: async () => { if (lock) await removeStorFile(lock); },
    read: async ref => { const info = infoOfRef(ref, project); return info ? readOptional(info) : null; },
    compareAndSwap: async (ref, expected, next) => {
      const info = infoOfRef(ref, project);
      if (!info || (await readOptional(info)) !== expected) return 'conflict';
      await writeText(info, next);
      return 'ok';
    },
  };
}
