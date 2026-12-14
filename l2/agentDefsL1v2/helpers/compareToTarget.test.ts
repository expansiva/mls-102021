/// <mls fileReference="_102021_/l2/agentDefsL1v2/helpers/compareToTarget.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compareToTarget } from '/_102021_/l2/agentDefsL1v2/helpers/compareToTarget.js';
import type { RouteAnswer, UsecaseDef } from '/_102021_/l2/agentDefsL1v2/helpers/defsTypes.js';

const TARGET = fileURLToPath(new URL('../fixtures/manutencaoFrota/target/', import.meta.url));

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  const value: unknown = JSON.parse(text.slice(start + 2, end));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('definition is not an object');
  return value as Record<string, unknown>;
}

function loadDir(dir: string): Array<Record<string, unknown>> {
  return readdirSync(dir).filter(name => name.endsWith('.defs.ts')).map(name => parseDefinition(readFileSync(path.join(dir, name), 'utf8')));
}

const endpoints = loadDir(path.join(TARGET, 'endpoints'));
const usecases = new Map(loadDir(path.join(TARGET, 'usecases')).map(item => [String(item.usecaseId), item]));

function answers(): RouteAnswer[] {
  const out: RouteAnswer[] = [];
  for (const endpoint of endpoints) {
    for (const route of (endpoint.routes as Array<Record<string, unknown>>)) {
      const calls = Array.isArray(route.calls) ? route.calls as Array<Record<string, unknown>> : [];
      const seen = new Set<string>();
      const used: UsecaseDef[] = [];
      for (const call of calls) {
        const nome = String((call.usecase as { nome?: string } | undefined)?.nome ?? '');
        const def = usecases.get(nome);
        if (!def) throw new Error(`missing use case ${nome}`);
        if (seen.has(nome)) continue;
        seen.add(nome);
        used.push(structuredClone(def) as unknown as UsecaseDef);
      }
      out.push({
        route: String(route.route),
        endpoint: structuredClone(route) as unknown as RouteAnswer['endpoint'],
        usecases: used,
        contractIssues: [],
      });
    }
  }
  return out;
}

void test('d1_468 s5: the target matches itself on all 15 routes', () => {
  const built = answers();
  assert.equal(built.length, 15);
  for (const answer of built) {
    assert.deepEqual(compareToTarget(answer, structuredClone(answer)), [], answer.route);
  }
});

void test('d1_468 s5: a dropped rule, a changed read capability and a dropped unavailable are named', () => {
  const built = answers();
  const withCheck = built.find(answer => answer.usecases.some(usecase => usecase.checks.some(check => check.ruleId)));
  const withRead = built.find(answer => answer.usecases.some(usecase => usecase.reads.length > 0));
  const unavailable = built.find(answer => answer.endpoint.unavailable);
  if (!withCheck || !withRead || !unavailable) throw new Error('fixture is missing a check, a read or an unavailable route');

  const droppedRule = structuredClone(withCheck);
  const usecase = droppedRule.usecases.find(item => item.checks.some(check => check.ruleId));
  if (!usecase) throw new Error('check missing after clone');
  const ruleId = usecase.checks.find(check => check.ruleId)?.ruleId ?? '';
  usecase.checks = usecase.checks.filter(check => check.ruleId !== ruleId);
  const ruleDiffs = compareToTarget(droppedRule, withCheck);
  assert.ok(ruleDiffs.some(diff => diff.item.includes(ruleId)), ruleDiffs.map(diff => diff.item).join(', '));

  const changedRead = structuredClone(withRead);
  const read = changedRead.usecases.find(usecase => usecase.reads.length > 0);
  if (!read) throw new Error('read missing after clone');
  const previous = read.reads[0].capability;
  read.reads[0].capability = 'otherCapability';
  const readDiffs = compareToTarget(changedRead, withRead);
  assert.ok(readDiffs.some(diff => diff.item.includes('otherCapability') || diff.item.includes(previous)), readDiffs.map(diff => diff.item).join(', '));

  const droppedUnavailable = structuredClone(unavailable);
  delete droppedUnavailable.endpoint.unavailable;
  const unavailableDiffs = compareToTarget(droppedUnavailable, unavailable);
  assert.ok(unavailableDiffs.some(diff => diff.item === 'unavailable'), unavailableDiffs.map(diff => diff.item).join(', '));
});
