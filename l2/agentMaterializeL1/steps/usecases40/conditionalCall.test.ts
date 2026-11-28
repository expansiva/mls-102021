/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/conditionalCall.test.ts" enhancement="_blank"/>

// d1_352: a usecase of a step that cites two calls lists both in the def and the condition stays in the prose of the step ("when the bot is active, register the delivery again").
// The gates of the usecase read the text of the file, not its paths: the call to the second operation INSIDE an `if` passes; what they ask is that each call is made somewhere in the file.

import assert from 'node:assert/strict';
import test from 'node:test';

import { usecaseGate } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import type { M12CodeGateInput } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';

const HEADER = '/// <mls fileReference="_102047_/l1/telegram/layer_2_application/usecases/changeKey.ts" enhancement="_blank"/>';

function file(body: string): string {
  return `${HEADER}
import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { resolveRepository } from '/_102034_/l1/server/layer_2_application/repositoryRegistry.js';
import type { TelegramBotRepository } from '/_102047_/l1/telegram/layer_2_application/ports/telegramBotRepository.js';
import type { TelegramGateway } from '/_102047_/l1/telegram/layer_1_external/adapters/integration/outbound.js';

export interface ChangeKeyInput {
  id: string;
  details: { accessKey: string };
}

export interface ChangeKeyOutput {
  id: string;
}

export async function changeKey(input: ChangeKeyInput, ctx: RequestContext): Promise<ChangeKeyOutput> {
  const repository = resolveRepository<TelegramBotRepository>(ctx, 'TelegramBotRepository');
  const gateway = resolveRepository<TelegramGateway>(ctx, 'TelegramGateway');
  const bot = await repository.get(input.id);
  if (bot == null) throw new AppError('NOT_FOUND', 'Bot not found.', 404, { id: input.id });
${body}
  return { id: bot.id };
}
`;
}

const INPUT: M12CodeGateInput = {
  header: HEADER,
  functionName: 'changeKey',
  project: 102047,
  moduleName: 'telegram',
  ruleIds: [],
  operation: 'update',
  ports: ['TelegramBotRepository', 'TelegramGateway'],
  gateways: ['TelegramGateway'],
  consumerCalls: [{ connectionId: 'telegram', operationId: 'checkBotIdentity' }, { connectionId: 'telegram', operationId: 'setMessageDelivery' }],
  callInputs: [{ call: 'telegram.setMessageDelivery', input: [{ field: 'botId', from: { kind: 'input', field: 'id' } }] }],
};

const CHECK = `  const checked = await gateway.checkBotIdentity({ accessKey: input.details.accessKey }, ctx);
  if (!checked.success) throw new AppError('CONFLICT', 'The new key did not pass the check.', 409);`;
const DELIVERY = `await gateway.setMessageDelivery({ botId: input.id, accessKey: input.details.accessKey }, ctx);`;

const relevant = (problems: readonly string[]): string[] => problems.filter(problem => /^GATEWAY_|^CHILD_RECORD/u.test(problem));

void test('both calls made, the second inside an `if` on the situation of the bot: the gates of the calls pass', () => {
  const code = file(`${CHECK}\n  if (bot.situation === 'active') {\n    ${DELIVERY}\n  }\n  await repository.update({ ...bot, details: { ...bot.details, accessKey: input.details.accessKey } });`);
  assert.deepEqual(usecaseGate(code, INPUT), [], 'no gate of the usecase refuses a call inside an if');
});

void test('both calls made one after the other, with no condition, pass as well (activate)', () => {
  const code = file(`${CHECK}\n  ${DELIVERY}\n  await repository.update(bot);`);
  assert.deepEqual(relevant(usecaseGate(code, INPUT)), []);
});

void test('the gate asks that each call is made somewhere in the file, not that it is made on every path: a call never made is refused, one made only under a condition is not', () => {
  const never = file(`${CHECK}\n  await repository.update(bot);`);
  assert.match(relevant(usecaseGate(never, INPUT)).join('|'), /GATEWAY_CALL_MISSING.*setMessageDelivery/u);
  const conditional = file(`${CHECK}\n  if (bot.situation === 'active') ${DELIVERY}\n  await repository.update(bot);`);
  assert.deepEqual(relevant(usecaseGate(conditional, INPUT)), []);
});

void test('the field of the second call that the def binds to the input is still asked inside the `if`', () => {
  const missingField = file(`${CHECK}\n  if (bot.situation === 'active') {\n    await gateway.setMessageDelivery({ accessKey: input.details.accessKey }, ctx);\n  }\n  await repository.update(bot);`);
  assert.match(relevant(usecaseGate(missingField, INPUT)).join('|'), /GATEWAY_INPUT_FIELD_MISSING.*botId/u);
});
