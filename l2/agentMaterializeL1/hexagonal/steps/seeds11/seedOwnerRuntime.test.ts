/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/seedOwnerRuntime.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const base = fileURLToPath(new URL('../../../../../../', import.meta.url));

const expectedRows = {
  manutencaoFrota: 3,
  compras: 6,
} as const;

function workspaceFor(moduleId: string): string {
  const root = mkdtempSync(join(tmpdir(), 'd1510-seed-owner-'));
  writeFileSync(join(root, 'config.json'), JSON.stringify({
    defaultProjectId: '102047',
    projects: {
      '102029': { root: './fe', type: 'master frontend' },
      '102034': {
        type: 'master backend',
        persistenceModules: [{
          moduleId: 'mdm',
          persistenceEntrypoint: './_102034_/l1/mdm/persistence.js',
        }],
      },
      '102047': {
        root: './client',
        type: 'client',
        persistenceModules: [{
          moduleId,
          tableDefsDir: `/_102047_/l1/${moduleId}/layer_1_external/persistence`,
        }],
      },
    },
  }));
  symlinkSync(join(base, 'mls-102034'), join(root, 'mls-102034'));
  symlinkSync(join(base, 'mls-102047'), join(root, 'mls-102047'));
  return root;
}

test('d1_510 s2y: the real loader accepts each module seed and keeps MDM rows in test mode only', () => {
  for (const [moduleId, rows] of Object.entries(expectedRows)) {
    const root = workspaceFor(moduleId);
    const probe = join(root, 'probe.mts');
    writeFileSync(probe, `
import { chdir } from 'node:process';
chdir(process.argv[2]);
const registry = await import('/_102034_/l1/server/layer_1_external/persistence/registry.js');
const policy = await import('/_102034_/l1/server/layer_1_external/persistence/seedPolicy.js');
const config = await import('/_102034_/l1/server/layer_1_external/config/projectConfig.js');
config.resetProjectsConfigCache();
registry.resetResolvedTableDefinitionsCache();
const names = ['mdmEntityIndex', 'mdmDocumentCache'];
try {
  const definitions = await registry.loadResolvedTableDefinitions({ appEnv: 'development' });
  const counts = {};
  for (const name of names) {
    const table = definitions.find((item) => item.repositoryName === name);
    if (!table) {
      throw new Error('missing ' + name);
    }
    const input = {
      tableName: table.tableName,
      logicalTableName: table.logicalTableName,
      projectMode: 'production',
    };
    counts[name] = {
      presentation: policy.selectEligibleSeedRows(table, { ...input, serverMode: 'presentation' }).length,
      production: policy.selectEligibleSeedRows(table, { ...input, serverMode: 'production' }).length,
    };
  }
  process.stdout.write(JSON.stringify({ ok: true, counts }));
} catch (error) {
  const failed = error;
  process.stdout.write(JSON.stringify({
    ok: false,
    code: failed.code ?? null,
    message: failed.message ?? String(error),
  }));
}
`);
    try {
      const result = spawnSync(join(base, 'node_modules', '.bin', 'tsx'), [
        '--import', join(base, 'test', 'register-hooks.mjs'),
        '--import', join(base, 'test', 'setup-l2.ts'),
        probe,
        root,
      ], {
        cwd: join(base, 'mls-102021', 'l2'),
        encoding: 'utf8',
        env: { ...process.env, TSX_TSCONFIG_PATH: join(base, 'test', 'tsconfig.runtime.json') },
      });
      const line = (result.stdout ?? '').trim().split('\n').at(-1) ?? '';
      const parsed = JSON.parse(line) as {
        ok: boolean;
        code?: string | null;
        message?: string;
        counts?: Record<string, { presentation: number; production: number }>;
      };
      assert.equal(parsed.ok, true, `${moduleId} ${parsed.code ?? ''} ${parsed.message ?? result.stderr ?? ''}`);
      for (const name of ['mdmEntityIndex', 'mdmDocumentCache']) {
        assert.equal(parsed.counts?.[name]?.presentation, rows, `${moduleId} ${name} presentation`);
        assert.equal(parsed.counts?.[name]?.production, 0, `${moduleId} ${name} production`);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
