/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/workflows45/openerForm.test.ts" enhancement="_blank"/>

// d1_418 s3: the function that opens a process has the header the defs fix (`opens.input`), up to its result type. Read from the defs, no list in the code.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { exportHeader, fixedFormProblem, fixedForms, openerForm, workflowFacts } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/context.js';

const OPENS = { event: 'Order.submit', function: 'openOrderReview', input: { id: 'Order.id', from: 'Order.stage' } };
const FORM = "export async function openOrderReview(input: { id: Order['id']; from: Order['stage'] }, ctx: RequestContext)";

function unitWith(data: Record<string, unknown>): M12Unit {
  return { definition: { artifactType: 'workflowProcess', artifactId: 'orderReview', moduleName: 'm', dependencies: [], data }, unitId: 'orderReview' } as unknown as M12Unit;
}

void test('the facts carry opens, with or without input, and nothing for a process without it', () => {
  const base = { processId: 'orderReview', trigger: { kind: 'event', event: 'Order.submit' }, functions: ['openOrderReview'], operations: [] };
  assert.deepEqual(workflowFacts(unitWith({ ...base, opens: OPENS })).opens, OPENS);
  assert.deepEqual(workflowFacts(unitWith({ ...base, opens: { event: 'Order.submit', function: 'openOrderReview' } })).opens, { event: 'Order.submit', function: 'openOrderReview' });
  assert.equal(workflowFacts(unitWith(base)).opens, undefined);
});

void test('the opener is a fixed form built from the input of the defs, and a process without it has none', () => {
  assert.equal(openerForm({ function: OPENS.function, input: OPENS.input }), FORM);
  assert.deepEqual(fixedForms('orderReview', [], false, OPENS), [{ name: 'openOrderReview', form: FORM, open: true }]);
  assert.deepEqual(fixedForms('orderReview', [], false, { event: 'Order.submit', function: 'openOrderReview' }), [], 'no input in the defs: no fixed form');
  assert.deepEqual(fixedForms('orderReview', [], false), []);
  assert.deepEqual(fixedForms('orderReview', [], true, OPENS).map(item => item.name), ['onTick', 'openOrderReview']);
});

void test('the header written for the opener must be the form up to the result type', () => {
  const item = fixedForms('orderReview', [], false, OPENS)[0];
  const header = (params: string, result = 'Promise<OpenOrderReviewOutput>') => exportHeader(`export async function openOrderReview(${params}): ${result} {\n  throw new Error('x');\n}\n`, 'openOrderReview');
  assert.equal(fixedFormProblem(item, header("input: { id: Order['id']; from: Order['stage'] }, ctx: RequestContext")), null);
  assert.equal(fixedFormProblem(item, header("input: {  id: Order['id'];\n from: Order['stage'] },\n ctx: RequestContext", 'Promise<{ task: string }>')), null, 'spacing is not part of the form');
  const wrong = header('input: { orderId: string }, ctx: RequestContext');
  assert.match(fixedFormProblem(item, wrong) ?? '', /`openOrderReview` must be exactly `export async function openOrderReview\(input: \{ id: Order\['id'\]; from: Order\['stage'\] \}, ctx: RequestContext\): Promise<…>`/u);
  assert.notEqual(fixedFormProblem(item, header("input: { id: Order['id']; from: Order['stage'] }, ctx: RequestContext", 'void')), null, 'the result is a Promise');
  assert.notEqual(fixedFormProblem(item, header("input: { id: Order['id'] }, ctx: RequestContext")), null, 'the state before is part of the input');
  assert.notEqual(fixedFormProblem(item, null), null, 'no function is no form');
});

void test('a form that is not open is still checked exactly', () => {
  const recover = { name: 'onTick', form: 'export async function onTick(ctx: RequestContext, now: Date): Promise<void>' };
  assert.equal(fixedFormProblem(recover, exportHeader(`${recover.form} {\n  return;\n}\n`, recover.name)), null);
  assert.notEqual(fixedFormProblem(recover, exportHeader(`${recover.form.replace('Promise<void>', 'Promise<string>')} {\n  return '';\n}\n`, recover.name)), null);
});
