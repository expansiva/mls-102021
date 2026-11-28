/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/secretSources.test.ts" enhancement="_blank"/>

// d1_351: the secret input of an external usecase comes from the entity that owns it, read by the id of the route.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1SelectedRequest, D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { requestServiceIssues } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { applySecretSources, secretPathsOf, type SecretSourcesInput } from '/_102021_/l2/agentDefsL1/steps/input20/secretSources.js';

const CATALOG = `export type GetDeliveryStatusInput = {
  accessKey: string;
  note?: string;
};
export type GetDeliveryStatusOutput = { registered: boolean };
const declaration = {
  "systemId": "telegram",
  "operations": [
    { "operationId": "getDeliveryStatus", "inputType": "GetDeliveryStatusInput", "outputType": "GetDeliveryStatusOutput", "direction": "call", "kind": "operation" }
  ]
};
export default declaration;
`;

function usecase(usecaseId: string, entity: string, operation: string, call = ''): D1SelectedUsecase {
  return { usecaseId, entity, operation, status: 'toCreate', existing: '', identity: '', routes: [], ...(call ? { call } : {}) } as unknown as D1SelectedUsecase;
}

function request(route: string, uses: string[]): D1SelectedRequest {
  return { route, pageId: 'bots', kind: 'qry', writes: '', outputs: [], params: [], uses };
}

const bot = { record: { fields: { name: { type: 'string' }, details: { type: 'object', fields: { accessKey: { type: 'string', secret: true } } } } } };

function input(overrides: Partial<SecretSourcesInput> = {}): SecretSourcesInput {
  return {
    usecases: [usecase('getTelegramDeliveryStatus', 'TelegramDeliveryStatus', 'get', 'telegram.getDeliveryStatus'), usecase('listTelegramBot', 'TelegramBot', 'list')],
    requests: [request('telegram.bots.viewBotDeliveryStatus', ['getTelegramDeliveryStatus'])],
    catalogTexts: { telegram: CATALOG },
    entities: { TelegramBot: bot, TelegramDeliveryStatus: { record: { fields: {} } } },
    entityKind: new Map([['TelegramBot', 'stored'], ['TelegramDeliveryStatus', 'external']]),
    routeInputs: new Map([['telegram.bots.viewBotDeliveryStatus', ['id']]]),
    ...overrides,
  };
}

void test('the secret field of the call comes from the stored entity that owns it: the request reads it by id and its uses grow', () => {
  const source = input();
  assert.deepEqual(applySecretSources(source), []);
  const [row] = source.requests;
  assert.deepEqual(row.uses, ['getTelegramDeliveryStatus', 'listTelegramBot']);
  assert.deepEqual(row.secretFrom, [{ usecase: 'getTelegramDeliveryStatus', field: 'accessKey', entity: 'TelegramBot', path: 'details.accessKey', idFrom: 'id', read: 'listTelegramBot' }]);
});

void test('a get usecase of the owner is read before a list, and a second pass changes nothing', () => {
  const source = input({ usecases: [usecase('getTelegramDeliveryStatus', 'TelegramDeliveryStatus', 'get', 'telegram.getDeliveryStatus'), usecase('listTelegramBot', 'TelegramBot', 'list'), usecase('getTelegramBot', 'TelegramBot', 'get')] });
  applySecretSources(source);
  applySecretSources(source);
  assert.deepEqual(source.requests[0].uses, ['getTelegramDeliveryStatus', 'getTelegramBot']);
  assert.equal(source.requests[0].secretFrom?.length, 1);
  assert.equal(source.requests[0].secretFrom?.[0].read, 'getTelegramBot');
});

void test('no owner: the request is left as it is; an optional field of the call is not looked at', () => {
  const source = input({ entities: { TelegramBot: { record: { fields: { details: { type: 'object', fields: { accessKey: { type: 'string' } } } } } }, TelegramDeliveryStatus: {} } });
  assert.deepEqual(applySecretSources(source), []);
  assert.deepEqual(source.requests[0].uses, ['getTelegramDeliveryStatus']);
  assert.equal(source.requests[0].secretFrom, undefined);
  const optional = input({ entities: { TelegramBot: { record: { fields: { note: { type: 'string', secret: true } } } }, TelegramDeliveryStatus: {} } });
  assert.deepEqual(applySecretSources(optional), []);
  assert.equal(optional.requests[0].secretFrom, undefined);
});

void test('two owners are never chosen by code; no id in the route input, or no read usecase, is said and the request is not changed', () => {
  const two = input({ entities: { TelegramBot: bot, Other: { record: { fields: { accessKey: { type: 'string', secret: true } } } }, TelegramDeliveryStatus: {} }, entityKind: new Map([['TelegramBot', 'stored'], ['Other', 'stored'], ['TelegramDeliveryStatus', 'external']]) });
  assert.deepEqual(applySecretSources(two).map(problem => problem.code), ['SECRET_OWNER_AMBIGUOUS']);
  assert.equal(two.requests[0].secretFrom, undefined);
  const noId = input({ routeInputs: new Map([['telegram.bots.viewBotDeliveryStatus', ['botName']]]) });
  assert.deepEqual(applySecretSources(noId).map(problem => problem.code), ['SECRET_OWNER_NOT_READABLE']);
  assert.deepEqual(noId.requests[0].uses, ['getTelegramDeliveryStatus']);
  const noRead = input({ usecases: [usecase('getTelegramDeliveryStatus', 'TelegramDeliveryStatus', 'get', 'telegram.getDeliveryStatus')] });
  assert.deepEqual(applySecretSources(noRead).map(problem => problem.code), ['SECRET_OWNER_NOT_READABLE']);
});

void test('an entity of kind external or role is not an owner, and a usecase of a stored entity is not looked at', () => {
  const external = input({ entityKind: new Map([['TelegramBot', 'external'], ['TelegramDeliveryStatus', 'external']]) });
  assert.deepEqual(applySecretSources(external), []);
  assert.equal(external.requests[0].secretFrom, undefined);
  const stored = input({ requests: [request('telegram.bots.checkBot', ['listTelegramBot'])] });
  assert.deepEqual(applySecretSources(stored), []);
  assert.equal(stored.requests[0].secretFrom, undefined);
  assert.deepEqual(secretPathsOf(bot.record.fields), ['details.accessKey']);
});

void test('the def row accepts a well formed secretFrom and refuses an empty list, a missing key and an unknown one', () => {
  const row = (secretFrom: unknown) => ({
    pageId: 'bots',
    requests: [{ route: 'telegram.bots.viewBotDeliveryStatus', kind: 'qry', uses: ['getTelegramDeliveryStatus', 'listTelegramBot'], transaction: 'none', output: [{ kind: 'unresolved', path: 'telegram.bots.viewBotDeliveryStatus', reason: 'x' }], params: [], rules: [], secretFrom }],
  });
  const good = [{ usecase: 'getTelegramDeliveryStatus', field: 'accessKey', entity: 'TelegramBot', path: 'details.accessKey', idFrom: 'id', read: 'listTelegramBot' }];
  const issues = (secretFrom: unknown) => requestServiceIssues(row(secretFrom)).filter(issue => issue.includes('secretFrom'));
  assert.deepEqual(issues(good), []);
  assert.equal(issues([]).length, 1);
  assert.ok(issues([{ ...good[0], read: undefined }]).length >= 1);
  assert.ok(issues([{ ...good[0], extra: 'x' }]).length >= 1);
});
