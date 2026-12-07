/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/checkedByRequest.test.ts" enhancement="_blank"/>

// d1_423 s1: the write usecase carries `checkedByRequest` when every route that reaches it reads the list of the external target and receives the field.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { checkedByRequestOf, type CheckedRequest, type CheckedUsecase } from '/_102021_/l2/agentDefsL1/steps/usecases50/checkedByRequest.js';
import { coreUsecaseRequest, fixturePlan } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';

setFacadePlatformKeysForTest(readFileSync(new URL('../../../../../mls-102034/l1/mdm/defs/platformDetailKeys.ts', import.meta.url), 'utf8'));

const BOT = { relationships: { agent: { relationshipId: 'botAgent', to: 'Agent', via: 'Bot.agentId', cardinality: 'N:1', mode: 'fk', required: true } } };
const AGENT = { kind: 'external' };
const update: CheckedUsecase = { usecaseId: 'updateBot', entity: 'Bot', operation: 'update', routes: ['m.p.changeAgent'] };
const listAgent: CheckedUsecase = { usecaseId: 'listAgent', entity: 'Agent', operation: 'list', routes: [], call: 'cm.listAgents' };
const route = (uses: string[], extra: Partial<CheckedRequest> = {}): CheckedRequest => ({ route: 'm.p.changeAgent', uses, ...extra });

function marks(over: { usecase?: CheckedUsecase; requests?: CheckedRequest[]; bot?: unknown; agent?: unknown; inputs?: string[] | null; others?: CheckedUsecase[] } = {}) {
  const usecase = over.usecase ?? update;
  return checkedByRequestOf({
    usecase,
    usecases: [usecase, listAgent, ...(over.others ?? [])],
    requests: over.requests ?? [route(['updateBot', 'listAgent'])],
    bodyOf: entityId => (entityId === 'Bot' ? over.bot ?? BOT : entityId === 'Agent' ? ('agent' in over ? over.agent : AGENT) : null),
    routeInput: () => (over.inputs === undefined ? ['id', 'agentId', 'version'] : over.inputs),
  });
}

void test('(a) fk to an external entity, one route that reads the list and receives the field: the mark', () => {
  assert.deepEqual(marks(), [{ field: 'agentId', entity: 'Agent', usecase: 'listAgent' }]);
  assert.deepEqual(marks({ usecase: { ...update, usecaseId: 'createBot', operation: 'create' }, requests: [route(['createBot', 'listAgent'])] }).map(item => item.field), ['agentId']);
});

void test('(b) one of two routes does not read the list: no mark', () => {
  const two = { ...update, routes: ['m.p.changeAgent', 'm.p.other'] };
  assert.equal(marks({ usecase: two, requests: [route(['updateBot', 'listAgent']), { route: 'm.p.other', uses: ['updateBot'] }] }).length, 0);
});

void test('(c) a process, an inbound event or a serve also reaches the usecase: no mark', () => {
  assert.equal(marks({ usecase: { ...update, processes: ['botReview'] } }).length, 0);
  assert.equal(marks({ requests: [route(['updateBot', 'listAgent']), { route: 'm.p.arrival', uses: ['updateBot', 'listAgent'], consumes: 'x.Event' }] }).length, 0);
  assert.equal(marks({ requests: [route(['updateBot', 'listAgent'], { serves: 'cm.op' })] }).length, 0);
  assert.equal(marks({ usecase: { ...update, routes: [] } }).length, 0, 'no route calls it');
});

void test('(d) the target is not external (MDM, or kept by the module): no mark', () => {
  assert.equal(marks({ agent: { kind: 'entity' } }).length, 0);
  assert.equal(marks({ agent: { kind: 'role' } }).length, 0);
  assert.equal(marks({ agent: null }).length, 0);
});

void test('(e) the route does not receive the field, or its contract is not read: no mark', () => {
  assert.equal(marks({ inputs: ['id', 'version'] }).length, 0);
  assert.equal(marks({ inputs: null }).length, 0);
  assert.equal(marks({ inputs: ['agent.agentId'] }).length, 0, 'a nested path is not the field');
});

void test('only a create or an update, a fk N:1 that leaves the entity, and a usecase that does not read the target itself', () => {
  assert.equal(marks({ usecase: { ...update, operation: 'transition' } }).length, 0);
  assert.equal(marks({ usecase: { ...update, operation: 'get' } }).length, 0);
  const inbound = { relationships: { agent: { ...BOT.relationships.agent, direction: 'to' } } };
  assert.equal(marks({ bot: inbound }).length, 0, 'direction to');
  assert.equal(marks({ bot: { relationships: { agent: { ...BOT.relationships.agent, cardinality: '1:N' } } } }).length, 0);
  assert.equal(marks({ bot: { relationships: { agent: { ...BOT.relationships.agent, mode: 'embedded' } } } }).length, 0);
  assert.equal(marks({ bot: { relationships: { agent: { ...BOT.relationships.agent, via: 'Other.agentId' } } } }).length, 0);
  assert.equal(marks({ usecase: { ...update, call: 'cm.listAgents' } }).length, 0, 'the usecase calls what reads the target: it checks it itself');
  assert.equal(marks({ usecase: { ...update, calls: ['t.setWebhook'] } }).length, 1, 'a call that does not read the target changes nothing');
  assert.equal(marks({ agent: { kind: 'external', relationships: {} }, bot: { kind: 'external', ...BOT } }).length, 0, 'the entity of the usecase is not external');
});

void test('(f) the mark is the only thing the def gains: rulesApplied and the rest stay equal', () => {
  const plain = coreUsecaseRequest();
  plain.files = [];
  plain.plans = plain.usecases.map(item => fixturePlan(plain, item));
  const marked = coreUsecaseRequest();
  marked.files = [];
  for (const item of marked.usecases) if (item.operation === 'create' || item.operation === 'update') item.checkedByRequest = [{ field: 'x', entity: 'Y', usecase: 'listY' }];
  marked.plans = marked.usecases.map(item => fixturePlan(marked, item));
  const base = buildD1Usecases(plain);
  const withMark = buildD1Usecases(marked);
  assert.equal(base.ok, true, base.problems.map(item => item.message).join('; '));
  assert.equal(withMark.ok, true, withMark.problems.map(item => item.message).join('; '));
  let seen = 0;
  for (const part of base.emit) {
    const other = withMark.emit.find(item => item.definition.artifactId === part.definition.artifactId)!;
    const data = part.definition.data as Record<string, unknown>;
    const { checkedByRequest, ...rest } = other.definition.data as Record<string, unknown>;
    assert.deepEqual(rest, data, `${part.definition.artifactId}: only the mark differs`);
    assert.equal(data.checkedByRequest, undefined);
    if (data.operation === 'create' || data.operation === 'update') {
      seen += 1;
      assert.deepEqual(checkedByRequest, [{ field: 'x', entity: 'Y', usecase: 'listY' }]);
    } else assert.equal(checkedByRequest, undefined);
  }
  assert.ok(seen > 0);
});

void test('a mark on an operation that is not a create or an update, or an ill-formed one, is a problem of the def', () => {
  const request = coreUsecaseRequest();
  request.files = [];
  const transition = request.usecases.find(item => item.operation === 'transition')!;
  transition.checkedByRequest = [{ field: 'x', entity: 'Y', usecase: 'listY' }];
  request.plans = request.usecases.map(item => fixturePlan(request, item));
  const build = buildD1Usecases(request);
  assert.equal(build.ok, false);
  assert.match(build.problems.map(item => item.message).join('; '), /checkedByRequest is only valid on a create or an update/u);
});
