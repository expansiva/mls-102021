/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseDeclarations.ts" enhancement="_blank"/>

/** Declarations of the use cases, for the route step. They stay in memory: nothing is written next to the module. */

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));

export interface UsecaseDeclarationSource {
  /** Path of the use case under `l1/<module>/`, ending in `.ts`. */
  rel: string;
  text: string;
}

export interface UsecaseDeclaration {
  rel: string;
  /** The `.d.ts` text, with the signature and the JSDoc of the function. */
  dts: string;
}

export interface UsecaseDeclarationsInput {
  project: number;
  moduleName: string;
  usecases: readonly UsecaseDeclarationSource[];
  /** Ports, entities and the other files the use cases import, at their place under `l1/<module>/`. */
  siblings: readonly UsecaseDeclarationSource[];
}

/** The opening JSDoc of the body sits inside the function. Declaration emit keeps it only when it is on the signature. */
function jsDocOnSignature(source: string): string {
  const found = /export async function [A-Za-z0-9_]+\([\s\S]*?\)\s*:\s*Promise<[^>]+>\s*\{\n(\/\*\*[\s\S]*?\*\/)\n/u.exec(source);
  if (!found || found.index === undefined) return source;
  const doc = found[1] ?? '';
  const without = source.slice(0, found.index) + source.slice(found.index).replace(`\n${doc}\n`, '\n');
  return without.replace(/export async function /u, `${doc}\nexport async function `);
}

/**
 * `tsc --declaration --emitDeclarationOnly` of the use cases, in a temporary tree.
 * Returns one `.d.ts` per use case. The temporary tree is removed. The module on disk is not written.
 */
export function emitUsecaseDeclarations(input: UsecaseDeclarationsInput): UsecaseDeclaration[] {
  if (input.usecases.length === 0) return [];
  const root = mkdtempSync(path.join(tmpdir(), 'l1-usecase-dts-'));
  try {
    const moduleRoot = path.join(root, 'l1', input.moduleName);
    for (const file of input.siblings) {
      const target = path.join(moduleRoot, file.rel);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, file.text);
    }
    // A use case imports `money.js`. A copy inside the tree keeps the `rootDir` guard: any other file outside it still throws.
    const money = path.join(root, '_102034_', 'l2', 'shared', 'money.ts');
    mkdirSync(path.dirname(money), { recursive: true });
    copyFileSync(path.join(MLS, 'mls-102034/l2/shared/money.ts'), money);
    for (const file of input.usecases) {
      const target = path.join(moduleRoot, file.rel);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, jsDocOnSignature(file.text));
    }
    const outDir = path.join(root, 'dts');
    const config = {
      compilerOptions: {
        strict: true,
        declaration: true,
        emitDeclarationOnly: true,
        noEmitOnError: true,
        removeComments: false,
        outDir,
        rootDir: root,
        target: 'ES2022',
        module: 'esnext',
        moduleResolution: 'bundler',
        skipLibCheck: true,
        esModuleInterop: true,
        experimentalDecorators: true,
        baseUrl: MLS,
        paths: {
          '/_102034_/l2/shared/money.js': [money],
          '/_102034_/*': ['mls-102034/*'],
          '/_102036_/*': ['mls-102036/*'],
          '/_102027_/*': ['mls-102027/*'],
          '/_102029_/*': ['mls-102029/*'],
          [`/_${input.project}_/*`]: [`${root}/*`],
        },
        typeRoots: [path.join(MLS, 'node_modules/@types')],
        types: ['node'],
      },
      files: input.usecases.map(file => `l1/${input.moduleName}/${file.rel.split('\\').join('/')}`),
    };
    const tsconfig = path.join(root, 'tsconfig.json');
    writeFileSync(tsconfig, JSON.stringify(config));
    let output = '';
    try {
      execFileSync(process.execPath, [path.join(MLS, 'node_modules/typescript/bin/tsc'), '-p', tsconfig, '--pretty', 'false'], { stdio: 'pipe' });
    } catch (error) {
      const failed = error as { stdout?: Buffer; stderr?: Buffer };
      output = `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
    }
    if (output.includes('error TS')) {
      throw new Error(`use case declarations did not compile:\n${output.split(root).join('')}`);
    }
    return input.usecases.map(file => {
      const dtsPath = path.join(outDir, 'l1', input.moduleName, file.rel.replace(/\.ts$/u, '.d.ts'));
      return { rel: file.rel, dts: readFileSync(dtsPath, 'utf8') };
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
