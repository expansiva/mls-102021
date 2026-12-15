/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/hexagonalImports.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('./', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) return sources(file);
    return name.endsWith('.ts') && !name.endsWith('.test.ts') ? [file] : [];
  });
}

// d1_477: the new path of the materializer (the defs of the hexagonal architecture) does not import a step or an emitter of the old one. What both use is in `helpers/`.
void test('the code of the hexagonal path imports only itself and the common helpers of the agent', () => {
  const found: string[] = [];
  for (const file of sources(HERE)) {
    for (const match of readFileSync(file, 'utf8').matchAll(/from '(\/_102021_\/l2\/agentMaterializeL1\/[^']+)'/gu)) {
      const target = match[1] as string;
      if (target.includes('/agentMaterializeL1/hexagonal/') || target.includes('/agentMaterializeL1/helpers/')) continue;
      found.push(`${path.relative(HERE, file)} imports ${target}`);
    }
  }
  assert.deepEqual(found, []);
});
