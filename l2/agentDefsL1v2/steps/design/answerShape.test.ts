/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/design/answerShape.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { usecaseInterpretations } from '/_102021_/l2/agentDefsL1v2/steps/routeGate.js';

const DOCS = fileURLToPath(new URL('../../docs/', import.meta.url));
const TARGET = fileURLToPath(new URL('../../fixtures/manutencaoFrota/target/', import.meta.url));
const MODULE_WORD = /manutencaoFrota|frota|veiculo|abastecimento|motorista/iu;

const STOP: Record<'endpoint' | 'usecase', Set<string>> = {
  endpoint: new Set(['calls[].args', 'output', 'rulesCovered']),
  usecase: new Set(['reads[].where', 'writes[].fields']),
};
const FREE: Record<'endpoint' | 'usecase', Set<string>> = {
  endpoint: new Set<string>(),
  usecase: new Set(['input', 'output']),
};

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function jsonFences(markdown: string): string[] {
  return [...markdown.matchAll(/```json\n([\s\S]*?)```/gu)].map(match => match[1]);
}

function segment(key: string): string {
  return /^<[^>\n]+>$/u.test(key) ? '*' : key;
}

function collect(value: unknown, prefix: string, paths: Set<string>, kind: 'endpoint' | 'usecase'): void {
  if (Array.isArray(value)) {
    for (const item of value) collect(item, prefix, paths, kind);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const stop = STOP[kind].has(prefix);
  const free = FREE[kind].has(prefix);
  for (const key of Object.keys(value as Record<string, unknown>)) {
    const piece = stop || free ? '*' : segment(key);
    const next = prefix ? `${prefix}.${piece}` : piece;
    paths.add(next);
    if (stop) continue;
    const child = (value as Record<string, unknown>)[key];
    if (Array.isArray(child)) collect(child, `${next}[]`, paths, kind);
    else collect(child, next, paths, kind);
  }
}

function pathsOf(value: unknown, kind: 'endpoint' | 'usecase'): Set<string> {
  const paths = new Set<string>();
  collect(value, '', paths, kind);
  return paths;
}

function diff(left: Set<string>, right: Set<string>): string[] {
  return [...left].filter(item => !right.has(item)).sort();
}

void test('d1_468 s4 r3: answerShape key paths match the target both ways', () => {
  const shape = readFileSync(path.join(DOCS, 'answerShape.md'), 'utf8');
  const prompt = readFileSync(path.join(DOCS, '../steps/design/prompt.md'), 'utf8');
  const conventions = readFileSync(path.join(DOCS, 'conventions.md'), 'utf8');
  assert.equal(MODULE_WORD.test(shape), false, 'answerShape names a module');
  assert.equal(MODULE_WORD.test(prompt), false, 'prompt names a module');
  assert.match(conventions, /^43\. \*\*An interpretation does not invent data/mu, 'convention 43 missing');
  assert.match(prompt, /convention 43/u, 'route prompt does not cite convention 43');
  assert.match(readFileSync(path.join(DOCS, '../steps/blind/prompt.md'), 'utf8'), /convention 43/u, 'blind prompt does not cite convention 43');

  const fences = jsonFences(shape);
  const endpointShape = fences.find(text => text.includes('"qry | cmd"'));
  const usecaseShape = fences.find(text => text.includes('"l1Usecase"'));
  assert.ok(endpointShape, 'endpoint json fence missing');
  assert.ok(usecaseShape, 'usecase json fence missing');

  const endpointPaths = pathsOf(JSON.parse(endpointShape), 'endpoint');
  const usecasePaths = pathsOf(JSON.parse(usecaseShape), 'usecase');
  const targetEndpoints = new Set<string>();
  const targetUsecases = new Set<string>();
  for (const name of readdirSync(path.join(TARGET, 'endpoints'))) {
    const file = parseDefinition(readFileSync(path.join(TARGET, 'endpoints', name), 'utf8'));
    for (const route of file.routes as unknown[]) collect(route, '', targetEndpoints, 'endpoint');
  }
  for (const name of readdirSync(path.join(TARGET, 'usecases'))) {
    collect(parseDefinition(readFileSync(path.join(TARGET, 'usecases', name), 'utf8')), '', targetUsecases, 'usecase');
  }

  assert.deepEqual(diff(endpointPaths, targetEndpoints), [], 'shape endpoint keys absent from the target');
  assert.deepEqual(diff(targetEndpoints, endpointPaths), [], 'target endpoint keys absent from the shape');
  assert.deepEqual(diff(usecasePaths, targetUsecases), [], 'shape usecase keys absent from the target');
  assert.deepEqual(diff(targetUsecases, usecasePaths), [], 'target usecase keys absent from the shape');

  const numbered = new Set([...conventions.matchAll(/^(\d+)\. /gmu)].map(match => Number(match[1])));
  for (const line of shape.split('\n')) {
    if (!line.startsWith('|') || line.includes('---') || line.includes('Convention |')) continue;
    const cells = line.split('|').map(cell => cell.trim());
    const convention = cells[3] || '';
    if (convention === '—' || convention === '-' || convention === '') continue;
    const numbers = [...convention.matchAll(/\d+/gu)].map(match => Number(match[0]));
    assert.ok(numbers.length > 0, line);
    for (const number of numbers) {
      assert.ok(number >= 1 && number <= 41 && numbered.has(number), `${number} in ${line}`);
    }
  }
});

void test('d1_469 s4: the target words each ambiguity cause once (convention 44)', () => {
  const wordings = new Map<string, Set<string>>();
  for (const name of readdirSync(path.join(TARGET, 'usecases'))) {
    const usecase = parseDefinition(readFileSync(path.join(TARGET, 'usecases', name), 'utf8'));
    for (const entry of usecaseInterpretations(usecase)) {
      const set = wordings.get(entry.cause) ?? new Set<string>();
      set.add(entry.reading.trim());
      wordings.set(entry.cause, set);
    }
  }
  assert.ok(wordings.size > 0);
  for (const [cause, set] of wordings) assert.equal(set.size, 1, `${cause} has ${set.size} wordings`);
});
