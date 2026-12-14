/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/readFixture.ts" enhancement="_blank"/>

import { type TestHost, seed } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1TestHost.js';
import { fileInfoFromDisplay } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Io.js';
import { fixtureLogicalRel } from '/_102021_/l2/helpers/l1Fixtures/fixtureDisk.js';
import { existsSync, readdirSync, statSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Logical path (`.defs.ts`, `.json`) to the stored bytes. `SOURCE.md` is omitted. */
export function loadD1Fixture(id: string): Readonly<Record<string, string>> {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('bad fixture id.');
  const root = path.join(HERE, id);
  if (!existsSync(root)) throw new Error(`missing D1 fixture ${id}.`);
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const abs = path.join(dir, name);
      if (statSync(abs).isDirectory()) {
        walk(abs);
        continue;
      }
      if (name === 'SOURCE.md' || name === 'DERIVED.md') continue;
      const rel = path.relative(root, abs).split(path.sep).join('/');
      files[fixtureLogicalRel(rel)] = readFileSync(abs, 'utf8');
    }
  };
  walk(root);
  return files;
}

/** Writes a stored seed into the in-memory Studio host at its logical paths. */
export function seedD1Fixture(host: TestHost, id: string, project: number): string[] {
  const seeded: string[] = [];
  for (const [file, text] of Object.entries(loadD1Fixture(id))) {
    const platform = /^_(\d+)_\/(.+)$/.exec(file);
    const info = platform ? fileInfoFromDisplay(Number(platform[1]), platform[2]) : fileInfoFromDisplay(project, file);
    // Call receipts are archived next to the seed. Their names are not Studio paths and carry no plan body.
    if (!info) {
      if (file.includes('/pipeline/agentDefsL1/calls/')) continue;
      throw new Error(`fixture ${id}: ${file} has no Studio path.`);
    }
    seed(host, info, text, `fixture-${id}`);
    seeded.push(file);
  }
  return seeded.sort();
}
