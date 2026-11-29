/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/sourceGap.test.ts" enhancement="_blank"/>

// d1_354 s2: a usecase that refuses at run time with a SOURCE_GAP is refused by the gate (the model lists what is missing in `sourceGaps`, as the workflow service does).
// The file below is the getDeliveryStatus the telegram had on 28/11 (its helper threw SOURCE_GAP for the key the def now says is a field of the input).

import assert from 'node:assert/strict';
import test from 'node:test';

import { sourceGapThrownProblems, usecaseGate } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import type { M12CodeGateInput } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { M12_CODE_WITH_GAPS_SCHEMA } from '/_102021_/l2/agentMaterializeL1/helpers/m12ModelUnits.js';
import { USECASE_SPEC } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/agentM12UsecaseUnit.js';

const HEADER = '/// <mls fileReference="_102047_/l1/telegram/layer_2_application/usecases/getDeliveryStatus.ts" enhancement="_blank"/>';

const HEAD = `${HEADER}
import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { resolveRepository } from '/_102034_/l1/server/layer_2_application/repositoryRegistry.js';
import type { TelegramGateway } from '/_102047_/l1/telegram/layer_1_external/adapters/integration/outbound.js';

export interface GetDeliveryStatusOutput {
  deliveryAddressRegistered: boolean;
  waitingMessageCount: number;
}
`;

const SHIPPED = `${HEAD}
export interface GetDeliveryStatusInput extends Record<string, unknown> {}

function getBotAccessKey(input: GetDeliveryStatusInput, ctx: RequestContext): string {
  void input;
  void ctx;
  throw new AppError('SOURCE_GAP', 'The TelegramBot repository contract and the opened bot reference field are not provided; the stored access key cannot be read.', 500);
}

export async function getDeliveryStatus(input: GetDeliveryStatusInput, ctx: RequestContext): Promise<GetDeliveryStatusOutput> {
  const accessKey = getBotAccessKey(input, ctx);
  const gateway = resolveRepository<TelegramGateway>(ctx, 'TelegramGateway');
  const status = await gateway.getDeliveryStatus({ accessKey }, ctx);
  return { deliveryAddressRegistered: status.deliveryAddressRegistered, waitingMessageCount: status.pendingMessageCount };
}
`;

const FIXED = `${HEAD}
export interface GetDeliveryStatusInput {
  accessKey: string;
}

export async function getDeliveryStatus(input: GetDeliveryStatusInput, ctx: RequestContext): Promise<GetDeliveryStatusOutput> {
  const gateway = resolveRepository<TelegramGateway>(ctx, 'TelegramGateway');
  const status = await gateway.getDeliveryStatus({ accessKey: input.accessKey }, ctx);
  return { deliveryAddressRegistered: status.deliveryAddressRegistered, waitingMessageCount: status.pendingMessageCount };
}
`;

const INPUT: M12CodeGateInput = {
  header: HEADER,
  functionName: 'getDeliveryStatus',
  project: 102047,
  moduleName: 'telegram',
  ruleIds: [],
  operation: 'get',
  ports: ['TelegramGateway'],
  gateways: ['TelegramGateway'],
  consumerCalls: [{ connectionId: 'telegram', operationId: 'getDeliveryStatus' }],
  callInputs: [{ call: 'telegram.getDeliveryStatus', input: [{ field: 'accessKey', from: { kind: 'input', field: 'accessKey' } }] }],
};

void test('the getDeliveryStatus of 28/11, whose helper throws SOURCE_GAP, is refused by the gate of the usecase', () => {
  const problems = usecaseGate(SHIPPED, INPUT);
  assert.equal(problems.filter(problem => problem.startsWith('SOURCE_GAP_THROWN')).length, 1, problems.join('\n'));
  assert.match(problems.find(problem => problem.startsWith('SOURCE_GAP_THROWN')) ?? '', /\(line \d+\).*list what is missing in `sourceGaps`/u);
});

void test('the file that takes the key from its input passes, and a SOURCE_GAP in a comment or in prose is not a throw', () => {
  assert.deepEqual(usecaseGate(FIXED, INPUT).filter(problem => problem.startsWith('SOURCE_GAP_THROWN')), []);
  assert.deepEqual(sourceGapThrownProblems(`// throw new AppError('SOURCE_GAP', 'x', 500);\nconst note = 'SOURCE_GAP is not thrown here';`), []);
  assert.equal(sourceGapThrownProblems("throw new AppError(\"SOURCE_GAP\", 'x', 500);").length, 1, 'double quotes too');
});

void test('the answer of a usecase also lists sourceGaps: the schema asks for them, each as { needs, why }', () => {
  assert.equal(USECASE_SPEC.schema, M12_CODE_WITH_GAPS_SCHEMA);
  const schema = M12_CODE_WITH_GAPS_SCHEMA as { required: string[]; properties: Record<string, { type: string; items: { required: string[] } }> };
  assert.deepEqual(schema.required, ['code', 'notApplicable', 'sourceGaps']);
  assert.equal(schema.properties.sourceGaps.type, 'array');
  assert.deepEqual(schema.properties.sourceGaps.items.required, ['needs', 'why']);
});
