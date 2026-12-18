/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.ts" enhancement="_blank"/>

import { readOptional, removeStorFile, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { projectLockRef, type L5CommitIo } from '/_102021_/l2/agentMaterializeL1/helpers/reconcileL5.js';
import { storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { infoOfRef, type M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';

const DOUBLE_EXTENSIONS = ['.defs.ts', '.test.ts', '.d.ts'];

/** Level of a module ref. Only a prefix `l2/` or `l4/` leaves level 1; `l2abc/…` stays on level 1. */
function levelOfModuleRef(ref: string): { level: number; path: string } {
  if (ref.startsWith('l4/')) return { level: 4, path: ref.slice('l4/'.length) };
  if (ref.startsWith('l2/')) return { level: 2, path: ref.slice('l2/'.length) };
  return { level: 1, path: ref };
}

/** `<module>/layer_1_external/assembly.ts` is a file of the l1; `l4/<module>/access.defs.ts` is one of the l4; `l2/<module>/web/contracts/…` is one of the l2. A pipeline `.json` keeps its extension. */
export function infoOfModuleRef(project: number, ref: string): M12FileInfo {
  const { level, path } = levelOfModuleRef(ref);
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
      const { level, path: where } = levelOfModuleRef(folder);
      const prefix = level === 4 ? 'l4/' : level === 2 ? 'l2/' : '';
      return storEntries()
        .filter(file => file.project === project && file.level === level && file.folder === where && file.extension === '.defs.ts' && file.status !== 'deleted')
        .map(file => `${prefix}${where}/${file.shortName}.defs.ts`)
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
