/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12Units.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModuleUnits, type M12StorEntry } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { buildM12Report } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';

const PROJECT = 9552;
const MODULE = 'ticketDesk';

void test('d1_552 s1: improve.defs.ts at the root of the layer does not change the report', async () => {
  const entry: M12StorEntry & { getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> } = {
    project: PROJECT, level: 1, folder: MODULE, shortName: 'improve', extension: '.defs.ts',
    getContent: async () => 'export const definition = { "notes": [] } as const;\n',
    getValueInfo: async () => ({ content: 'export const definition = { "notes": [] } as const;\n' }),
  };
  const key = (info: M12StorEntry): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: { [key(entry)]: entry }, getKeyToFile: key } };
  const loaded = await loadModuleUnits(PROJECT, MODULE, [entry]);
  assert.deepEqual(loaded.problems, []);
  assert.deepEqual(loaded.units, []);
  const report = buildM12Report(PROJECT, MODULE, [], [], loaded.problems, null);
  assert.equal(report.status, 'complete');
});
