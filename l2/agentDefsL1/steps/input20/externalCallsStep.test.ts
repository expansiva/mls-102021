/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/externalCallsStep.test.ts" enhancement="_blank"/>

// d1_352: a step of an entity the module stores that cites several calls is ONE usecase with the calls in the order of the lines of the L4 (the transition `activate` that
// checks the bot and registers the delivery; the update of the step that changes the key), never one usecase per call.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { externalCallsOf, splitExternalUsecases } from '/_102021_/l2/agentDefsL1/steps/input20/externalCalls.js';

function usecase(usecaseId: string, entity: string, operation: string, transitionRef = ''): D1SelectedUsecase {
  return { usecaseId, entity, operation, ...(transitionRef ? { transitionRef } : {}), status: 'toCreate', existing: '', identity: usecaseId, routes: [] };
}

const journeys = {
  checkAndActivateBot: { journeyId: 'checkAndActivateBot', business: { steps: [
    { stepId: 'checkBot', kind: 'act', entity: 'TelegramBot', effect: 'update' },
    { stepId: 'activateBot', kind: 'act', entity: 'TelegramBot', effect: 'transition', transitionRef: 'activate' },
  ] } },
  changeBotAccessKey: { journeyId: 'changeBotAccessKey', business: { steps: [
    { stepId: 'changeKey', kind: 'act', entity: 'TelegramBot', effect: 'update' },
  ] } },
  changeBotAgent: { journeyId: 'changeBotAgent', business: { steps: [
    { stepId: 'changeAgent', kind: 'act', entity: 'TelegramBot', effect: 'update' },
  ] } },
};

const checkLine = { connectionId: 'telegram', operationId: 'checkBotIdentity', direction: 'call', effect: 'update', entityRefs: ['TelegramBot'], usedBy: ['changeBotAccessKey.changeKey', 'checkAndActivateBot.checkBot', 'checkAndActivateBot.activateBot'] };
const deliveryLine = { connectionId: 'telegram', operationId: 'setMessageDelivery', direction: 'call', effect: 'update', entityRefs: ['TelegramBot'], usedBy: ['changeBotAccessKey.changeKey', 'checkAndActivateBot.activateBot'] };

const entityKind = new Map([['TelegramBot', 'stored']]);
const usecases = () => [usecase('activate', 'TelegramBot', 'transition', 'activate'), usecase('updateTelegramBot', 'TelegramBot', 'update')];
const split = (connections: unknown[]) => splitExternalUsecases({ journeys, connections, usecases: usecases(), entityKind, taken: new Set(), splitStored: true });
const shape = (items: readonly D1SelectedUsecase[]) => items.map(item => `${item.usecaseId}|${item.operation}${item.transitionRef ? `/${item.transitionRef}` : ''}|${item.call ?? ''}|${(item.calls ?? []).join('+')}`);

void test('a transition that cites two calls is one usecase with both, in the order of the lines; nothing is born per call', () => {
  const result = split([checkLine, deliveryLine]);
  const activate = result.usecases.find(item => item.usecaseId === 'activate');
  assert.deepEqual(activate?.calls, ['telegram.checkBotIdentity', 'telegram.setMessageDelivery']);
  assert.equal(activate?.call, undefined);
  assert.equal(result.usecases.some(item => item.operation === 'transition' && item.usecaseId !== 'activate'), false);
  assert.equal(result.splits.some(item => item.from === 'activate'), false);
  // the order is the order of the lines of the L4, not the order of the names
  assert.deepEqual(split([deliveryLine, checkLine]).usecases.find(item => item.usecaseId === 'activate')?.calls, ['telegram.setMessageDelivery', 'telegram.checkBotIdentity']);
});

void test('the update step that cites two calls is one usecase of the step with both; the step that cites one keeps its own; the plain update stays', () => {
  const result = split([checkLine, deliveryLine]);
  assert.deepEqual(shape(result.usecases).filter(line => line.includes('|update|')).sort(), [
    'changeKey|update||telegram.checkBotIdentity+telegram.setMessageDelivery',
    'checkBot|update|telegram.checkBotIdentity|',
    'updateTelegramBot|update||',
  ]);
});

void test('each usecase is the consumer of exactly its calls, and the plain update of none', () => {
  const result = split([checkLine, deliveryLine]);
  const matches = externalCallsOf({ journeys, connections: [checkLine, deliveryLine], usecases: result.usecases, entityKind, allEntities: true });
  const callsOf = (id: string) => matches.find(match => match.usecaseId === id)?.calls.map(call => call.operationId);
  assert.deepEqual(callsOf('activate'), ['checkBotIdentity', 'setMessageDelivery']);
  assert.deepEqual(callsOf('changeKey'), ['checkBotIdentity', 'setMessageDelivery']);
  assert.deepEqual(callsOf('checkBot'), ['checkBotIdentity']);
  assert.deepEqual(callsOf('updateTelegramBot'), []);
});

void test('one call for the step is as before: the transition keeps no call, the update step names its one call', () => {
  const oneCall = [{ ...checkLine, usedBy: ['checkAndActivateBot.checkBot'] }];
  const result = split(oneCall);
  assert.deepEqual(shape(result.usecases).sort(), ['activate|transition/activate||', 'checkBot|update|telegram.checkBotIdentity|', 'updateTelegramBot|update||']);
});

void test('an entity that is not stored still divides a step that cites several calls by call', () => {
  const agents = { edit: { journeyId: 'edit', business: { steps: [{ stepId: 'saveConfiguration', kind: 'act', entity: 'Agent', effect: 'update' }] } } };
  const lines = [
    { connectionId: 'cm', operationId: 'readAgent', direction: 'call', effect: 'read', entityRefs: ['Agent'], usedBy: ['edit.saveConfiguration'] },
    { connectionId: 'cm', operationId: 'updateAgent', direction: 'call', effect: 'update', entityRefs: ['Agent'], usedBy: ['edit.saveConfiguration'] },
  ];
  const result = splitExternalUsecases({ journeys: agents, connections: lines, usecases: [usecase('updateAgent', 'Agent', 'update')], entityKind: new Map([['Agent', 'external']]), taken: new Set(), splitStored: true });
  assert.deepEqual(shape(result.usecases).sort(), ['getAgent|get|cm.readAgent|', 'updateAgent|update|cm.updateAgent|']);
});

void test('a write of a stored entity never divides by call, whatever its operation (create, update, transition); a read still does', () => {
  const lines = [
    { connectionId: 'x', operationId: 'first', direction: 'call', effect: 'create', entityRefs: ['Note'], usedBy: ['j.save'] },
    { connectionId: 'x', operationId: 'second', direction: 'call', effect: 'create', entityRefs: ['Note'], usedBy: ['j.save'] },
  ];
  const notes = { j: { journeyId: 'j', business: { steps: [{ stepId: 'save', kind: 'act', entity: 'Note', effect: 'create' }] } } };
  const kinds = new Map([['Note', 'stored']]);
  const written = splitExternalUsecases({ journeys: notes, connections: lines, usecases: [usecase('createNote', 'Note', 'create')], entityKind: kinds, taken: new Set(), splitStored: true });
  assert.deepEqual(shape(written.usecases), ['createNote|create||x.first+x.second']);
  const reading = { j: { journeyId: 'j', business: { steps: [{ stepId: 'find', kind: 'locate', entity: 'Note' }, { stepId: 'open', kind: 'inspect', entity: 'Note' }] } } };
  const readLines = [
    { connectionId: 'x', operationId: 'listing', direction: 'call', effect: 'list', entityRefs: ['Note'], usedBy: ['j.find'] },
    { connectionId: 'x', operationId: 'reading', direction: 'call', effect: 'read', entityRefs: ['Note'], usedBy: ['j.open'] },
  ];
  const read = splitExternalUsecases({ journeys: reading, connections: readLines, usecases: [usecase('listNote', 'Note', 'list')], entityKind: kinds, taken: new Set(), splitStored: true });
  assert.deepEqual(shape(read.usecases).sort(), ['getNote|get|x.reading|', 'listNote|list|x.listing|']);
});
