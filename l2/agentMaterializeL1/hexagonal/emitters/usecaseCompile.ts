/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.ts" enhancement="_blank"/>

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));

export interface UsecaseTreeInput {
  project: number;
  moduleName: string;
  /** Path of the use case under `l1/<module>/`. */
  usecaseRel: string;
  source: string;
  /** The ports, adapters, tables and the assembly, at the place they have in the module. */
  siblings: ReadonlyArray<{ rel: string; text: string }>;
}

/**
 * Typechecks a use case where the module paths are real (`/_<project>_/l1/<module>/...` points at the copy), with `strict`. Only the diagnostics of the use case file are returned
 * (the others are the files the code wrote); the temporary root is removed from the text.
 */
export function compileUsecaseTree(input: UsecaseTreeInput): string {
  const root = mkdtempSync(path.join(tmpdir(), 'l1-usecase-'));
  try {
    const moduleRoot = path.join(root, 'l1', input.moduleName);
    for (const file of [...input.siblings, { rel: input.usecaseRel, text: input.source }]) {
      const target = path.join(moduleRoot, file.rel);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, file.text);
    }
    const config = {
      compilerOptions: {
        strict: true, noEmit: true, target: 'ES2022', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, esModuleInterop: true, experimentalDecorators: true, baseUrl: MLS,
        paths: { '/_102034_/*': ['mls-102034/*'], '/_102036_/*': ['mls-102036/*'], '/_102027_/*': ['mls-102027/*'], '/_102029_/*': ['mls-102029/*'], [`/_${input.project}_/*`]: [`${root}/*`] },
        typeRoots: [path.join(MLS, 'node_modules/@types')], types: ['node'],
      },
      include: [`l1/${input.moduleName}/**/*.ts`],
    };
    const tsconfig = path.join(root, 'tsconfig.json');
    writeFileSync(tsconfig, JSON.stringify(config));
    let output = '';
    try { execFileSync(process.execPath, [path.join(MLS, 'node_modules/typescript/bin/tsc'), '-p', tsconfig, '--pretty', 'false'], { stdio: 'pipe' }); } catch (error) {
      const failed = error as { stdout?: Buffer; stderr?: Buffer };
      output = `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
    }
    const target = path.join(moduleRoot, input.usecaseRel);
    return output.split('\n').filter(line => line.includes(target) && line.includes('error TS')).map(line => line.split(root).join('')).join('\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
