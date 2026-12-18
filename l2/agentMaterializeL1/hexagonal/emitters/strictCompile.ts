/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.ts" enhancement="_blank"/>

/** d1_473 s2a. Typechecks one directory of emitted files with `tsc --strict`. Returns the compiler text. */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));

/** Maps `/_<project>_/l1/<module>/` onto a bench whose files sit at the module root. */
function absoluteModulePaths(dir: string): Record<string, string[]> {
  const paths: Record<string, string[]> = {};
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    if (!current) break;
    for (const name of readdirSync(current)) {
      const full = path.join(current, name);
      if (statSync(full).isDirectory()) { stack.push(full); continue; }
      if (!name.endsWith('.ts')) continue;
      const text = readFileSync(full, 'utf8');
      for (const match of text.matchAll(/\/_(\d+)_\/l1\/([A-Za-z0-9_]+)\//gu)) {
        if (match[1] === '102034' || match[1] === '102029' || match[1] === '102036' || match[1] === '102027' || match[1] === '102021') continue;
        paths[`/_${match[1]}_/l1/${match[2]}/*`] = [`${dir}/*`];
      }
      // A page imports its L2 contract. The proof copies that contract under __l2.
      for (const match of text.matchAll(/\/_(\d+)_\/l2\/([A-Za-z0-9_]+)\//gu)) {
        if (match[1] === '102034' || match[1] === '102029' || match[1] === '102036' || match[1] === '102027' || match[1] === '102021') continue;
        paths[`/_${match[1]}_/l2/${match[2]}/*`] = [`${dir}/__l2/*`];
      }
    }
  }
  return paths;
}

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
      baseUrl: MLS,
      paths: {
        '/_102034_/*': [path.join(MLS, 'mls-102034/*')],
        '/_102029_/*': [path.join(MLS, 'mls-102029/*')],
        '/_102036_/*': [path.join(MLS, 'mls-102036/*')],
        '/_102027_/*': [path.join(MLS, 'mls-102027/*')],
        '/_102021_/*': [path.join(MLS, 'mls-102021/*')],
        ...absoluteModulePaths(dir),
      },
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
        paths: { '/_102034_/*': [path.join(MLS, 'mls-102034/*')], [`/_${new RegExp(`/_(\\d+)_/l1/${input.moduleName}/`).exec(input.source)?.[1] ?? '0'}_/*`]: [`${root}/*`] },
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
