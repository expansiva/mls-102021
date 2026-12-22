/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/seedOwnerRuntime.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const base = fileURLToPath(new URL('../../../../../../', import.meta.url));
/** Frozen copy of one module: the real one is rebuilt at any time. */
const COPY = fileURLToPath(new URL('../../../fixtures/comprasCopy', import.meta.url));

// Persons of the l4 actors sit on the same two tables: Frota +2, Compras +3.
// The seeds.ts on disk still have only the entity rows, so these counts fail until that file is rewritten.
const expectedRows = {
  manutencaoFrota: 3 + 2,
  compras: 6 + 3,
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
  symlinkSync(moduleId === 'compras' ? COPY : join(base, 'mls-102047'), join(root, 'mls-102047'));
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
const context = await import('/_102021_/l2/agentMaterializeL1/hexagonal/shared/seedRowsContext.js');
try {
  const definitions = await registry.loadResolvedTableDefinitions({ appEnv: 'development' });
  const counts = {};
  const byName = {};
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
    const presentation = policy.selectEligibleSeedRows(table, { ...input, serverMode: 'presentation' });
    byName[name] = presentation;
    counts[name] = {
      presentation: presentation.length,
      production: policy.selectEligibleSeedRows(table, { ...input, serverMode: 'production' }).length,
    };
  }
  const index = byName.mdmEntityIndex ?? [];
  const cache = byName.mdmDocumentCache ?? [];
  const nulls = [];
  for (const name of names) {
    const table = definitions.find((item) => item.repositoryName === name);
    for (const row of byName[name] ?? []) {
      for (const column of table.columns) {
        if (column.nullable === true) continue;
        if (row[column.name] === null) nulls.push(name + '.' + column.name + '=' + row.mdmId);
      }
    }
  }
  const motoristaIds = index
    .filter((row) => row.subtype === 'AssetVehicle')
    .map((row) => {
      const doc = cache.find((item) => item.mdmId === row.mdmId);
      const details = doc && doc.details && doc.details.manutencaoFrota;
      return details ? details.motoristaId ?? null : null;
    });
  const expectedMotorista = await context.stableActorMdmId('manutencaoFrota', 'motorista');
  process.stdout.write(JSON.stringify({ ok: true, counts, motoristaIds, expectedMotorista, nulls }));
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
        motoristaIds?: Array<string | null>;
        expectedMotorista?: string;
        nulls?: string[];
      };
      assert.equal(parsed.ok, true, `${moduleId} ${parsed.code ?? ''} ${parsed.message ?? result.stderr ?? ''}`);
      for (const name of ['mdmEntityIndex', 'mdmDocumentCache']) {
        assert.equal(parsed.counts?.[name]?.presentation, rows, `${moduleId} ${name} presentation`);
        assert.equal(parsed.counts?.[name]?.production, 0, `${moduleId} ${name} production`);
      }
      if (moduleId === 'manutencaoFrota') {
        assert.equal(parsed.motoristaIds?.length, 3, 'seeded vehicles');
        for (const motoristaId of parsed.motoristaIds ?? []) {
          assert.equal(motoristaId, parsed.expectedMotorista, 'motoristaId of each seeded vehicle');
        }
      }
      assert.deepEqual(parsed.nulls ?? [], [], `${moduleId} null on a NOT NULL MDM column`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
