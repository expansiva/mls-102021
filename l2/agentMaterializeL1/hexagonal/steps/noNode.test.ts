/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/noNode.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('./', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) return sources(file);
    if (!name.endsWith('.ts') || name.endsWith('.test.ts')) return [];
    return [file];
  });
}

void test('hexagonal steps do not import node: outside tests', () => {
  const found: string[] = [];
  for (const file of sources(HERE)) {
    const text = readFileSync(file, 'utf8');
    if (text.includes("from 'node:") || text.includes("require('node:")) found.push(path.relative(HERE, file));
  }
  assert.deepEqual(found, []);
});
