/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/strictCompile.ts" enhancement="_blank"/>

/** d1_473 s2a. Typechecks one directory of emitted files with `tsc --strict`. Returns the compiler text. */

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MLS = fileURLToPath(new URL('../../../../', import.meta.url));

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
