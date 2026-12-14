/// <mls fileReference="_102021_/l2/agentDefsL1v2/helpers/compareToTarget.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compareToTarget, compareToTargetReport } from '/_102021_/l2/agentDefsL1v2/helpers/compareToTarget.js';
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
  const withCheck = built.find(answer => answer.usecases.some(usecase => usecase.checks.some(check => check.ruleId && check.ruleId in (answer.endpoint.rulesCovered ?? {}))));
  const unavailable = built.find(answer => answer.endpoint.unavailable);
  if (!withCheck || !unavailable) throw new Error('fixture is missing a check, a read or an unavailable route');

  const droppedRule = structuredClone(withCheck);
  const covered = droppedRule.endpoint.rulesCovered ?? {};
  const usecase = droppedRule.usecases.find(item => item.checks.some(check => check.ruleId && check.ruleId in covered));
  if (!usecase) throw new Error('check missing after clone');
  const ruleId = usecase.checks.find(check => check.ruleId && check.ruleId in covered)?.ruleId ?? '';
  usecase.checks = usecase.checks.filter(check => check.ruleId !== ruleId);
  const ruleDiffs = compareToTarget(droppedRule, withCheck);
  assert.ok(ruleDiffs.some(diff => diff.item.includes(ruleId)), ruleDiffs.map(diff => diff.item).join(', '));

  const named = built.some(answer => answer.usecases.some((usecase, at) => usecase.reads.some((read, index) => {
    const changed = structuredClone(answer);
    const previous = read.capability;
    changed.usecases[at].reads[index].capability = 'otherCapability';
    return compareToTarget(changed, answer).some(diff => diff.item.includes('otherCapability') || diff.item.includes(previous));
  })));
  assert.ok(named, 'no changed read capability is named');

  const droppedUnavailable = structuredClone(unavailable);
  delete droppedUnavailable.endpoint.unavailable;
  const unavailableDiffs = compareToTarget(droppedUnavailable, unavailable);
  assert.ok(unavailableDiffs.some(diff => diff.item === 'unavailable'), unavailableDiffs.map(diff => diff.item).join(', '));
});

void test('d1_469 s0: interpretation matches on the calculated cause; basedOn and contractIssues are notes', () => {
  const built = answers();
  const load = built.find(answer => answer.route === 'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido');
  if (!load) throw new Error('load route missing');

  const otherCause = structuredClone(load);
  const compute = otherCause.usecases[0].computes?.[0];
  if (!compute?.interpretation) throw new Error('interpretation missing');
  compute.interpretation.improve = 'ambiguity.otherName';
  compute.interpretation.basedOn = ['l4/manutencaoFrota/rules.defs.ts#quilometragemAtualIgualKmPainelAbastecimentoMaisRecente'];
  const sameCause = compareToTargetReport(otherCause, load);
  assert.equal(sameCause.diffs.some(diff => diff.item.startsWith('interpretation:')), false, sameCause.diffs.map(diff => diff.item).join(', '));
  assert.ok(sameCause.notes.some(note => note.item.startsWith('basedOn:')), sameCause.notes.map(note => note.item).join(', '));

  const otherRule = structuredClone(load);
  const moved = otherRule.usecases[0].computes?.[0];
  if (!moved) throw new Error('compute missing');
  moved.ruleId = 'abastecimentoKmMonotono';
  const causeDiff = compareToTargetReport(otherRule, load);
  assert.ok(causeDiff.diffs.some(diff => diff.item.startsWith('interpretation:')), causeDiff.diffs.map(diff => diff.item).join(', '));

  const roleFilter = structuredClone(load);
  const read = roleFilter.usecases[0].reads.find(item => item.capability === 'read.byId');
  if (!read?.where) throw new Error('byId read missing');
  const roleTag = read.where.roleTag;
  delete read.where.roleTag;
  roleFilter.usecases[0].checks.push({ kind: 'roleFilter', roleTag, order: 2 });
  const roleDiffs = compareToTarget(roleFilter, load);
  assert.ok(roleDiffs.some(diff => diff.item.startsWith('check:')), roleDiffs.map(diff => diff.item).join(', '));

  const extraIssue = structuredClone(load);
  extraIssue.contractIssues = [{ kind: 'contract', what: 'input type string where the L4 id is uuid', effect: 'the route does not check the format' }];
  const issues = compareToTargetReport(extraIssue, load);
  assert.equal(issues.diffs.some(diff => diff.item.startsWith('contractIssue:')), false);
  assert.equal(issues.notes.filter(note => note.item.startsWith('contractIssue:')).length, 1);

  const recorded = JSON.parse(readFileSync(path.join(TARGET, '../recorded/s6_carregarVeiculoAtribuido.json'), 'utf8')) as { answer: RouteAnswer };
  const recordedReport = compareToTargetReport(recorded.answer, load);
  assert.equal(recordedReport.diffs.some(diff => diff.item.startsWith('interpretation:')), false, recordedReport.diffs.map(diff => diff.item).join(', '));
});

void test('d1_469 s4: a transaction note and a rule split into variants are not differences', () => {
  const built = answers();
  const answer = built.find(item => item.usecases.some(usecase => usecase.transaction && usecase.checks.some(check => check.ruleId)));
  if (!answer) throw new Error('fixture has no use case with a transaction and a check');
  const noted = structuredClone(answer);
  const usecase = noted.usecases.find(item => item.transaction && item.checks.some(check => check.ruleId));
  if (!usecase) throw new Error('use case missing after clone');
  usecase.transaction = `${usecase.transaction} (a note after the word)`;
  assert.deepEqual(compareToTarget(noted, answer), []);

  const split = structuredClone(answer);
  const target = split.usecases.find(item => item.checks.some(check => check.ruleId && !check.variant));
  if (!target) throw new Error('no check without variant');
  const original = target.checks.find(check => check.ruleId && !check.variant);
  if (!original) throw new Error('check missing');
  target.checks = target.checks.flatMap(check => check === original ? [{ ...check, variant: 'a' }, { ...check, variant: 'b' }] : [check]);
  assert.deepEqual(compareToTarget(split, answer), []);
  assert.deepEqual(compareToTarget(answer, split), []);
});

void test('d1_469 s4: the root of an array output next to its leaves is not a difference', () => {
  const built = answers();
  const answer = built.find(item => Object.keys(item.endpoint.output ?? {}).some(key => key.includes('[]')));
  if (!answer) throw new Error('fixture has no array output');
  const leaf = Object.keys(answer.endpoint.output ?? {}).find(key => key.includes('[]'));
  if (!leaf) throw new Error('leaf missing');
  const root = leaf.slice(0, leaf.indexOf('[]'));
  const withRoot = structuredClone(answer);
  withRoot.endpoint.output = { ...(withRoot.endpoint.output ?? {}), [root]: 'any.origin' };
  assert.deepEqual(compareToTarget(withRoot, answer), []);
  assert.deepEqual(compareToTarget(answer, withRoot), []);
});

void test('d1_469 s4: a route is compared on its contract rules and its want, and a read feeding a shared interpretation is not compared', () => {
  const built = answers();
  const answer = built.find(item => item.usecases.some(usecase => usecase.checks.some(check => check.ruleId && check.ruleId in (item.endpoint.rulesCovered ?? {}))));
  if (!answer) throw new Error('fixture has no route with a covered check');

  const extra = structuredClone(answer);
  extra.usecases[0].checks.push({ ruleId: 'ruleOutsideTheContract', kind: 'filter' });
  assert.deepEqual(compareToTarget(extra, answer), []);

  const covered = Object.keys(answer.endpoint.rulesCovered ?? {});
  const usecase = answer.usecases.find(item => item.checks.some(check => check.ruleId && covered.includes(check.ruleId)));
  if (!usecase) throw new Error('use case missing');
  const rule = usecase.checks.find(check => check.ruleId && covered.includes(check.ruleId))?.ruleId ?? '';
  const asFilter = structuredClone(answer);
  const own = asFilter.usecases.find(item => item.usecaseId === usecase.usecaseId);
  if (!own || !own.reads[0]) throw new Error('read missing');
  own.checks = own.checks.filter(check => check.ruleId !== rule);
  (own.reads[0] as unknown as { for: string[] }).for = [rule];
  assert.deepEqual(compareToTarget(asFilter, answer), [], 'a rule placed as the filter of a read counts as its check');
});

void test('d1_469 s4: the route input a call passes is compared (convention 46)', () => {
  const built = answers();
  const answer = built.find(item => item.endpoint.calls.some(call => Object.values(call.args ?? {}).some(value => typeof value === 'string' && value.startsWith('input.'))));
  if (!answer) throw new Error('fixture has no call with a route input');
  const bare = structuredClone(answer);
  for (const call of bare.endpoint.calls) delete call.args;
  const diffs = compareToTarget(bare, answer);
  assert.ok(diffs.some(diff => diff.item.startsWith('args:input.')), diffs.map(diff => diff.item).join(', '));
  assert.deepEqual(compareToTarget(answer, structuredClone(answer)), []);
});
