/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/secretSources.test.ts" enhancement="_blank"/>

// d1_351: the secret input of an external usecase comes from the entity that owns it, read by the id of the route.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1SelectedRequest, D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { requestServiceIssues } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { callInputsOf } from '/_102021_/l2/agentDefsL1/steps/input20/callInputs.js';
import { callInputUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { applySecretSources, secretPathsOf, type SecretSourcesInput } from '/_102021_/l2/agentDefsL1/steps/input20/secretSources.js';

const CATALOG = `export type GetDeliveryStatusInput = {
  accessKey: string;
  note?: string;
};
export type GetDeliveryStatusOutput = { registered: boolean };
const declaration = {
  "systemId": "telegram",
  "operations": [
    { "operationId": "getDeliveryStatus", "inputType": "GetDeliveryStatusInput", "outputType": "GetDeliveryStatusOutput", "direction": "call", "kind": "operation", "uses": { "settings": [], "secrets": [], "inputSecrets": ["accessKey"] } }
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

const CALLED = ['getTelegramDeliveryStatus', 'listTelegramBot'];
const ROW = 'telegram.bots.viewBotDeliveryStatus';
const SOURCE = { usecase: 'getTelegramDeliveryStatus', field: 'accessKey', entity: 'TelegramBot', path: 'details.accessKey', idFrom: 'id', read: 'listTelegramBot' };
const OTHER = { record: { fields: { token: { type: 'string', secret: true } } } };
const KIND = (...entries: Array<[string, string]>) => new Map<string, string>([...entries, ['TelegramDeliveryStatus', 'external']]);

/** The result of applySecretSources without the inputs it hands to the usecases (checked on their own). */
function withoutCallInputs(result: { problems: unknown[]; gaps: unknown[] }): { problems: unknown[]; gaps: unknown[] } {
  return { problems: result.problems, gaps: result.gaps };
}

void test('the secret field of the call comes from the stored entity that owns it by name: the request reads it by id and its uses grow', () => {
  const source = input();
  const result = applySecretSources(source);
  assert.deepEqual(withoutCallInputs(result), { problems: [], gaps: [] });
  // d1_354: the key the request passes is a field of the INPUT of the usecase that makes the call: the def of that usecase says so.
  assert.deepEqual(result.callInputs, [{ usecaseId: 'getTelegramDeliveryStatus', input: { call: 'telegram.getDeliveryStatus', field: 'accessKey', from: { kind: 'input', field: 'accessKey' } } }]);
  const [row] = source.requests;
  assert.deepEqual(row.uses, ['getTelegramDeliveryStatus', 'listTelegramBot']);
  assert.deepEqual(row.secretFrom, [SOURCE]);
});

void test('a get usecase of the owner is read before a list, and a second pass changes nothing', () => {
  const source = input({ usecases: [usecase('getTelegramDeliveryStatus', 'TelegramDeliveryStatus', 'get', 'telegram.getDeliveryStatus'), usecase('listTelegramBot', 'TelegramBot', 'list'), usecase('getTelegramBot', 'TelegramBot', 'get')] });
  applySecretSources(source);
  applySecretSources(source);
  assert.deepEqual(source.requests[0].uses, ['getTelegramDeliveryStatus', 'getTelegramBot']);
  assert.equal(source.requests[0].secretFrom?.length, 1);
  assert.equal(source.requests[0].secretFrom?.[0].read, 'getTelegramBot');
});

void test('no name matches: every secret field of the stored entities is a candidate; one is the source (the name is not the only bridge)', () => {
  const source = input({ entities: { TelegramBot: { record: { fields: { details: { type: 'object', fields: { token: { type: 'string', secret: true } } } } } }, TelegramDeliveryStatus: {} } });
  assert.deepEqual(withoutCallInputs(applySecretSources(source)), { problems: [], gaps: [] });
  assert.deepEqual(source.requests[0].secretFrom, [{ ...SOURCE, path: 'details.token' }]);
});

void test('several candidates are a closed choice for resolve25 until answered; the answer picks the source; none is registered, never silent', () => {
  const entities = { TelegramBot: bot, Other: OTHER, TelegramDeliveryStatus: {} };
  const entityKind = KIND(['TelegramBot', 'stored'], ['Other', 'stored']);
  const first = input({ entities, entityKind });
  // a name matches only TelegramBot.details.accessKey: it is the source without asking
  assert.deepEqual(applySecretSources(first).gaps, []);
  assert.equal(first.requests[0].secretFrom?.[0].entity, 'TelegramBot');
  // no name matches, two candidates: a gap that names both
  const catalog = CATALOG.replaceAll('accessKey', 'apiToken');
  const two = input({ entities: { TelegramBot: bot, Other: OTHER, TelegramDeliveryStatus: {} }, entityKind, catalogTexts: { telegram: catalog } });
  const asked = applySecretSources(two);
  assert.equal(two.requests[0].secretFrom, undefined);
  assert.deepEqual(asked.gaps.map(gap => `${gap.usecaseId}|${gap.call}|${gap.field}|${gap.candidates.join(',')}`), ['getTelegramDeliveryStatus|telegram.getDeliveryStatus|apiToken|secret:Other.token,secret:TelegramBot.details.accessKey']);
  const answered = input({ entities, entityKind, catalogTexts: { telegram: catalog }, answers: new Map([['usecase:getTelegramDeliveryStatus', [{ path: 'telegram.getDeliveryStatus.apiToken', choice: 'secret:Other.token' }]]]) });
  answered.routeInputs = new Map([[ROW, ['otherId']]]);
  answered.usecases = [...answered.usecases, usecase('listOther', 'Other', 'list')];
  assert.deepEqual(withoutCallInputs(applySecretSources(answered)), { problems: [], gaps: [] });
  assert.deepEqual(answered.requests[0].secretFrom, [{ usecase: 'getTelegramDeliveryStatus', field: 'apiToken', entity: 'Other', path: 'token', idFrom: 'otherId', read: 'listOther' }]);
  const none = input({ entities, entityKind, catalogTexts: { telegram: catalog }, answers: new Map([['usecase:getTelegramDeliveryStatus', [{ path: 'telegram.getDeliveryStatus.apiToken', choice: 'none' }]]]) });
  const refused = applySecretSources(none);
  assert.deepEqual(refused.gaps, []);
  assert.deepEqual(refused.problems.map(problem => `${problem.code}|${problem.severity}`), ['INPUT_SECRET_WITHOUT_SOURCE|review']);
  assert.equal(none.requests[0].secretFrom, undefined);
});

void test('an inputSecret with no secret field in the module is registered as a review, and the request is left as it is', () => {
  const source = input({ entities: { TelegramBot: { record: { fields: { details: { type: 'object', fields: { accessKey: { type: 'string' } } } } } }, TelegramDeliveryStatus: {} } });
  const result = applySecretSources(source);
  assert.deepEqual(result.problems.map(problem => `${problem.code}|${problem.severity}`), ['INPUT_SECRET_WITHOUT_SOURCE|review']);
  assert.deepEqual(source.requests[0].uses, ['getTelegramDeliveryStatus']);
  assert.equal(source.requests[0].secretFrom, undefined);
  // no inputSecrets declared and no secret field: nothing to say
  const quiet = input({ catalogTexts: { telegram: CATALOG.replace(', "uses": { "settings": [], "secrets": [], "inputSecrets": ["accessKey"] }', '') }, entities: { TelegramBot: {}, TelegramDeliveryStatus: {} } });
  assert.deepEqual(withoutCallInputs(applySecretSources(quiet)), { problems: [], gaps: [] });
});

void test('the id of the record is the route input that names the owner (`id` or `<entity>Id`); none, two, or no read usecase is a named error and the request is not changed', () => {
  const byName = input({ routeInputs: new Map([[ROW, ['telegramBotId']]]) });
  assert.deepEqual(applySecretSources(byName).problems, []);
  assert.equal(byName.requests[0].secretFrom?.[0].idFrom, 'telegramBotId');
  for (const names of [['botName'], ['id', 'telegramBotId']]) {
    const bad = input({ routeInputs: new Map([[ROW, names]]) });
    const result = applySecretSources(bad);
    assert.deepEqual(result.problems.map(problem => `${problem.code}|${problem.severity}`), ['SECRET_OWNER_NOT_READABLE|error'], names.join());
    assert.deepEqual(bad.requests[0].uses, ['getTelegramDeliveryStatus']);
  }
  const noRead = input({ usecases: [usecase('getTelegramDeliveryStatus', 'TelegramDeliveryStatus', 'get', 'telegram.getDeliveryStatus')] });
  assert.deepEqual(applySecretSources(noRead).problems.map(problem => problem.code), ['SECRET_OWNER_NOT_READABLE']);
});

void test('an entity of kind external or role is not an owner, and a usecase of a stored entity is not looked at', () => {
  const external = input({ entityKind: new Map([['TelegramBot', 'external'], ['TelegramDeliveryStatus', 'external']]) });
  assert.deepEqual(applySecretSources(external).gaps, []);
  assert.equal(external.requests[0].secretFrom, undefined);
  assert.deepEqual(applySecretSources(external).problems.map(problem => problem.code), ['INPUT_SECRET_WITHOUT_SOURCE']);
  const stored = input({ requests: [request('telegram.bots.checkBot', ['listTelegramBot'])] });
  assert.deepEqual(withoutCallInputs(applySecretSources(stored)), { problems: [], gaps: [] });
  assert.equal(stored.requests[0].secretFrom, undefined);
  assert.deepEqual(secretPathsOf(bot.record.fields), ['details.accessKey']);
  assert.deepEqual(secretPathsOf({ key: { type: 'string', display: 'onRequest' }, quiet: { type: 'string', display: 'never' }, name: { type: 'string' } }), ['key', 'quiet']);
  assert.deepEqual(CALLED, ['getTelegramDeliveryStatus', 'listTelegramBot']);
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

void test('the gap of several owners is a unit of resolve25 like any call input (none added by the unit), and its answer is not taken as a usecase input', () => {
  const catalog = CATALOG.replaceAll('accessKey', 'apiToken');
  const source = input({ entities: { TelegramBot: bot, Other: OTHER, TelegramDeliveryStatus: {} }, entityKind: KIND(['TelegramBot', 'stored'], ['Other', 'stored']), catalogTexts: { telegram: catalog } });
  const { gaps } = applySecretSources(source);
  const [unit] = callInputUnits(gaps);
  assert.equal(unit.route, 'usecase:getTelegramDeliveryStatus');
  assert.deepEqual(unit.gaps.map(gap => [gap.path, gap.kind, gap.candidates]), [['telegram.getDeliveryStatus.apiToken', 'callInput', ['secret:Other.token', 'secret:TelegramBot.details.accessKey', 'none']]]);
  const answers = new Map([['usecase:getTelegramDeliveryStatus', [{ path: 'telegram.getDeliveryStatus.apiToken', choice: 'secret:Other.token' }]]]);
  assert.deepEqual(callInputsOf('getTelegramDeliveryStatus', gaps, answers), []);
});

void test('d1_377 s2: a field marked onRequest or never is the source with its mark; `secret` carries no mark key', () => {
  const marked = (display: string) => ({ record: { fields: { name: { type: 'string' }, details: { type: 'object', fields: { accessKey: { type: 'string', display } } } } } });
  for (const display of ['onRequest', 'never'] as const) {
    const source = input({ entities: { TelegramBot: marked(display), TelegramDeliveryStatus: { record: { fields: {} } } } });
    assert.deepEqual(withoutCallInputs(applySecretSources(source)), { problems: [], gaps: [] });
    assert.deepEqual(source.requests[0].secretFrom, [{ ...SOURCE, mark: display }]);
  }
  const plain = input();
  applySecretSources(plain);
  assert.equal('mark' in (plain.requests[0].secretFrom?.[0] ?? {}), false);
});
