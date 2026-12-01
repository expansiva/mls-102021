/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/secretSource.test.ts" enhancement="_blank"/>

// d1_351: the stored key goes from the record the owner usecase read into the call of the external usecase, and nowhere else.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { secretSourceProblems, secretSourceSection, secretSourcesOf } from '/_102021_/l2/agentMaterializeL1/helpers/secretSource.js';

const SOURCE = { route: 'telegram.bots.viewBotDeliveryStatus', usecase: 'getTelegramDeliveryStatus', field: 'accessKey', entity: 'TelegramBot', path: 'details.accessKey', idFrom: 'id', read: 'listTelegramBot' };

function file(body: string, extra = ''): string {
  return `export const requests: Requests = {\n  'telegram.bots.viewBotDeliveryStatus': async function (input, ctx) {\n${body}\n  },\n  'telegram.bots.other': async function () { return {}; },\n};\n${extra}\n// listTelegramBot is imported above\n`;
}

const READ = `    const bot = (await listTelegramBot({ page: 1, pageSize: 200 }, ctx)).items.find(item => item.id === input.id);\n    if (bot == null) throw new AppError('NOT_FOUND', 'Bot not found.', 404, { id: input.id });`;

void test('the def rows give the sources of a route, and the context says what to pass and what never to do', () => {
  const rows = [{ route: SOURCE.route, secretFrom: [{ usecase: SOURCE.usecase, field: 'accessKey', entity: 'TelegramBot', path: 'details.accessKey', idFrom: 'id', read: 'listTelegramBot' }, { usecase: 'x' }] }, { route: 'other' }];
  assert.deepEqual(secretSourcesOf(rows), [SOURCE]);
  const marked = { ...SOURCE, mark: 'onRequest' as const };
  assert.deepEqual(secretSourcesOf([{ route: SOURCE.route, secretFrom: [{ ...marked, mark: 'onRequest' }, { usecase: SOURCE.usecase, field: 'x', entity: 'TelegramBot', path: 'details.x', idFrom: 'id', read: 'listTelegramBot', mark: 'secret' }] }]), [marked, { ...SOURCE, field: 'x', path: 'details.x' }]);
  const text = secretSourceSection([SOURCE]);
  assert.match(text, /details\.accessKey/u);
  assert.match(text, /secret, onRequest, never/u);
  assert.match(text, /Never log it/u);
  assert.match(text, /never ask the screen/u);
  assert.match(text, /Never return it/u);
  assert.match(secretSourceSection([marked]), /Return it only from the route that shows it when the person asks/u);
});

void test('the key read from the record goes into the call and passes', () => {
  const code = file(`${READ}\n    const status = await getTelegramDeliveryStatus({ accessKey: bot.details.accessKey }, ctx);\n    return { deliveryStatus: status };`);
  assert.deepEqual(secretSourceProblems(code, [SOURCE]), []);
});

void test('an id, the input of the route, a literal or a shorthand in the place of the key is refused', () => {
  for (const value of ['input.id', "''", 'bot.id', 'key']) {
    const code = file(`${READ}\n    return { deliveryStatus: await getTelegramDeliveryStatus({ accessKey: ${value} }, ctx) };`);
    assert.match(secretSourceProblems(code, [SOURCE]).join('|'), /SECRET_SOURCE_NOT_READ/u, value);
  }
  const shorthand = file(`${READ}\n    const accessKey = 'x';\n    return { deliveryStatus: await getTelegramDeliveryStatus({ accessKey }, ctx) };`);
  assert.match(secretSourceProblems(shorthand, [SOURCE]).join('|'), /SECRET_SOURCE_NOT_READ/u);
});

void test('the key read outside the call (returned, in an error, in a log) is a leak', () => {
  const returned = file(`${READ}\n    const status = await getTelegramDeliveryStatus({ accessKey: bot.details.accessKey }, ctx);\n    return { deliveryStatus: status, echo: bot.details.accessKey };`);
  assert.match(secretSourceProblems(returned, [SOURCE]).join('|'), /SECRET_LEAKS/u);
  const logged = file(`${READ}\n    const status = await getTelegramDeliveryStatus({ accessKey: bot.details.accessKey }, ctx);\n    console.log(bot.details.accessKey);\n    return { deliveryStatus: status };`);
  assert.match(secretSourceProblems(logged, [SOURCE]).join('|'), /SECRET_LEAKS/u);
});

void test('the file must read the owner record; a helper outside the route body that does it counts; a route without sources and a missing call are not this gate\'s', () => {
  const noRead = `export const requests: Requests = {\n  'telegram.bots.viewBotDeliveryStatus': async function (input, ctx) {\n    return { deliveryStatus: await getTelegramDeliveryStatus({ accessKey: bot.details.accessKey }, ctx) };\n  },\n};\n`;
  assert.match(secretSourceProblems(noRead, [SOURCE]).join('|'), /never reads/u);
  const helper = `async function findBot(id: string, ctx: RequestContext) { return (await listTelegramBot({ page: 1, pageSize: 200 }, ctx)).items.find(item => item.id === id); }\nexport const requests: Requests = {\n  'telegram.bots.viewBotDeliveryStatus': async function (input, ctx) {\n    const bot = await findBot(input.id, ctx);\n    return { deliveryStatus: await getTelegramDeliveryStatus({ accessKey: bot!.details.accessKey }, ctx) };\n  },\n};\n`;
  assert.deepEqual(secretSourceProblems(helper, [SOURCE]), []);
  assert.deepEqual(secretSourceProblems(noRead, []), []);
  assert.deepEqual(secretSourceProblems(file(READ), [SOURCE]), []);
});

const DRAFT = readFileSync(fileURLToPath(new URL('./fixtures/l1_d1_376_bots_code.txt', import.meta.url)), 'utf8');
const DRAFT_SOURCE = { route: 'telegram.bots.viewBotDeliveryStatus', usecase: 'getDeliveryStatus', field: 'accessKey', entity: 'TelegramBot', path: 'details.accessKey', idFrom: 'id', read: 'listTelegramBot' };

void test('d1_377: the refused bots draft leaks a source with no mark, and the same draft with onRequest does not', () => {
  assert.match(secretSourceProblems(DRAFT, [DRAFT_SOURCE]).join('|'), /SECRET_LEAKS/u);
  assert.equal(/SECRET_LEAKS/u.test(secretSourceProblems(DRAFT, [{ ...DRAFT_SOURCE, mark: 'onRequest' }]).join('|')), false);
});
