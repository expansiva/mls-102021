/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.ts" enhancement="_blank"/>

/** d1_473 s2a. Typechecks one directory of emitted files with `tsc --strict`. Returns the compiler text. */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));

export function typecheckStrict(dir: string): string {
  const config = {
    extends: path.join(MLS, 'tsconfig.base.json'),
    compilerOptions: {
      strict: true,
      noEmit: true,
      target: 'ES2022',
      module: 'esnext',
      moduleResolution: 'bundler',
      skipLibCheck: true,
      typeRoots: [path.join(MLS, 'node_modules/@types')],
      types: ['node'],
    },
    include: [`${dir.replace(/\\/gu, '/')}/**/*.ts`],
  };
  const file = path.join(dir, 'tsconfig.json');
  writeFileSync(file, JSON.stringify(config));
  const tsc = path.join(MLS, 'node_modules/typescript/bin/tsc');
  try {
    execFileSync(process.execPath, [tsc, '-p', file], { stdio: 'pipe' });
    return '';
  } catch (error) {
    const failed = error as { stdout?: Buffer; stderr?: Buffer };
    return `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
  }
}

export interface AdapterTreeFile {
  /** Path under `l1/<module>/`, for example `layer_2_application/ports/BoxPort.ts`. */
  rel: string;
  text: string;
}

export interface AdapterTreeInput {
  moduleName: string;
  /** Path of the adapter under `l1/<module>/`. */
  adapterRel: string;
  source: string;
  /** Ports and tables, at the same relative place they have in the module. */
  siblings: readonly AdapterTreeFile[];
}

/**
 * Typechecks an adapter where the module paths are real: the adapter, the copied ports and tables,
 * and `/_102034_/*` pointed at the runtime. Diagnostics of any other file are dropped, so what remains
 * is the adapter. The temporary root is removed from the text.
 */
export function compileAdapterTree(input: AdapterTreeInput): string {
  const root = mkdtempSync(path.join(tmpdir(), 'l1-adapter-'));
  try {
    const moduleRoot = path.join(root, 'l1', input.moduleName);
    const files = [...input.siblings, { rel: input.adapterRel, text: input.source }];
    for (const file of files) {
      const target = path.join(moduleRoot, file.rel);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, file.text);
    }
    const config = {
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: 'ES2022',
        module: 'esnext',
        moduleResolution: 'bundler',
        skipLibCheck: true,
        esModuleInterop: true,
        experimentalDecorators: true,
        baseUrl: MLS,
        paths: { '/_102034_/*': ['mls-102034/*'] },
        typeRoots: [path.join(MLS, 'node_modules/@types')],
        types: ['node'],
      },
      include: [`l1/${input.moduleName}/**/*.ts`],
    };
    const tsconfig = path.join(root, 'tsconfig.json');
    writeFileSync(tsconfig, JSON.stringify(config));
    const tsc = path.join(MLS, 'node_modules/typescript/bin/tsc');
    let output = '';
    try {
      execFileSync(process.execPath, [tsc, '-p', tsconfig, '--pretty', 'false'], { stdio: 'pipe' });
    } catch (error) {
      const failed = error as { stdout?: Buffer; stderr?: Buffer };
      output = `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
    }
    const adapterPath = path.join(moduleRoot, input.adapterRel);
    const kept = output.split('\n').filter(line => line.includes(adapterPath) && line.includes('error TS'));
    return kept.map(line => line.split(root).join('')).join('\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
