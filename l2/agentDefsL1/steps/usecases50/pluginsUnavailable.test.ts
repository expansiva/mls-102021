/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/pluginsUnavailable.test.ts" enhancement="_blank"/>

// d1_426 s1: the def of the usecase a plugin the platform lacks is led to carries `pluginsUnavailable`; nothing else of the def changes, and a usecase with no plugin has none.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { coreUsecaseRequest, fixturePlan } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import { pluginsUnavailableIssues } from '/_102021_/l2/helpers/l1Defs/definition.js';

setFacadePlatformKeysForTest(readFileSync(new URL('../../../../../mls-102034/l1/mdm/defs/platformDetailKeys.ts', import.meta.url), 'utf8'));

const MARK = [{ pluginId: 'stripe', steps: ['pagarTitulo.pagarComCartao', 'receberTitulo.registrarRecebimento'] }];

void test('the mark goes to the def of the usecase and to no other; the rest of every def is what it was', () => {
  const plain = coreUsecaseRequest();
  plain.files = [];
  plain.plans = plain.usecases.map(item => fixturePlan(plain, item));
  const marked = coreUsecaseRequest();
  marked.files = [];
  const target = marked.usecases.find(item => item.operation === 'create')!;
  target.pluginsUnavailable = MARK;
  marked.plans = marked.usecases.map(item => fixturePlan(marked, item));
  const base = buildD1Usecases(plain);
  const withMark = buildD1Usecases(marked);
  assert.equal(base.ok, true, base.problems.map(item => item.message).join('; '));
  assert.equal(withMark.ok, true, withMark.problems.map(item => item.message).join('; '));
  let seen = 0;
  for (const part of base.emit) {
    const other = withMark.emit.find(item => item.definition.artifactId === part.definition.artifactId)!;
    const { pluginsUnavailable, ...rest } = other.definition.data as Record<string, unknown>;
    assert.deepEqual(rest, part.definition.data, `${part.definition.artifactId}: only the mark differs`);
    assert.equal((part.definition.data as Record<string, unknown>).pluginsUnavailable, undefined);
    if (part.definition.artifactId === target.usecaseId) {
      seen += 1;
      assert.deepEqual(pluginsUnavailable, MARK);
    } else assert.equal(pluginsUnavailable, undefined);
  }
  assert.equal(seen, 1);
});

void test('the mark is well formed or the def is refused by name', () => {
  const issues = (value: unknown): string[] => { const out: string[] = []; pluginsUnavailableIssues({ pluginsUnavailable: value }, out); return out; };
  assert.deepEqual(issues(MARK), []);
  assert.deepEqual(issues(undefined), []);
  assert.ok(issues([]).some(item => /non-empty list/u.test(item)));
  assert.ok(issues([{ pluginId: '', steps: ['a.b'] }]).some(item => /pluginId/u.test(item)));
  assert.ok(issues([{ pluginId: 'stripe', steps: [] }]).some(item => /steps/u.test(item)));
  assert.ok(issues([{ pluginId: 'stripe', steps: ['a.b'], extra: 1 }]).some(item => /Unknown field data\.pluginsUnavailable\.0\.extra/u.test(item)));
});
