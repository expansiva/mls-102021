/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/recordTarget.test.ts" enhancement="_blank"/>

// d1_436: a `record` field with no `to` and no `fields` gets one closed question (candidates = the targets of the other records of the entity, plus none); the answer is checked by code.

import assert from 'node:assert/strict';
import test from 'node:test';

import { recordTargetGaps, recordTargetRoute, recordTargetsOf, RECORD_TARGET_PATH } from '/_102021_/l2/agentDefsL1/steps/input20/recordTarget.js';
import { checkResolveReply, isArrivalValueUnit, recordTargetUnits, selectionAskedUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';

const TAREFA = {
  description: 'A task of a list.',
  record: {
    fields: {
      id: { type: 'uuid', derived: true },
      owner: { type: 'record', to: ['Participante'] },
      list: { type: 'record', to: ['Lista'] },
      details: {
        type: 'object',
        fields: {
          quemAgeAgora: { type: 'record', derived: true, description: 'Who acts now on the task.' },
          parent: { type: 'record', to: ['Tarefa'] },
          inline: { type: 'record', fields: { name: { type: 'string' } } },
        },
      },
    },
  },
};

void test('a record with no to and no fields is one gap, with the targets of the other records as candidates; the others ask nothing', () => {
  const gaps = recordTargetGaps({ Tarefa: TAREFA });
  assert.equal(gaps.length, 1);
  assert.deepEqual([gaps[0].entityId, gaps[0].path, gaps[0].candidates], ['Tarefa', 'details.quemAgeAgora', ['Lista', 'Participante', 'Tarefa']]);
  for (const text of ['A task of a list.', 'Who acts now on the task.', '- Participante']) assert.match(gaps[0].reason, new RegExp(text, 'u'));
  const units = recordTargetUnits(gaps);
  assert.deepEqual(units.map(unit => [unit.route, unit.pageId, unit.gaps[0].candidates, unit.gaps[0].kind]), [[recordTargetRoute('Tarefa', 'details.quemAgeAgora'), 'recordTarget', ['Lista', 'Participante', 'Tarefa', 'none'], 'recordTarget']]);
  assert.equal(isArrivalValueUnit(units[0]), true);
  assert.deepEqual(selectionAskedUnits({ recordTargetGaps: gaps }).map(unit => unit.route), [units[0].route]);
  assert.equal(checkResolveReply({ unitId: 'r0', ...units[0] }, { answers: { g0: 'Participante' } }).answers.g0, 'Participante');
  assert.equal(checkResolveReply({ unitId: 'r0', ...units[0] }, { answers: { g0: 'Invented' } }).problems.length, 1);
});

void test('no other record to choose from, or every record with a to: nothing is asked', () => {
  assert.deepEqual(recordTargetGaps({ Solo: { record: { fields: { x: { type: 'record' } } } } }), []);
  assert.deepEqual(recordTargetGaps({ Tarefa: { record: { fields: { owner: { type: 'record', to: ['Participante'] } } } } }), []);
});

void test('the answer is a candidate or none; anything else is absent', () => {
  const gaps = recordTargetGaps({ Tarefa: TAREFA });
  const route = recordTargetRoute('Tarefa', 'details.quemAgeAgora');
  const answer = (choice: string) => recordTargetsOf(gaps, new Map([[route, [{ path: RECORD_TARGET_PATH, choice }]]]));
  assert.deepEqual(answer('Participante'), { 'Tarefa.details.quemAgeAgora': 'Participante' });
  assert.deepEqual(answer('none'), { 'Tarefa.details.quemAgeAgora': 'none' });
  assert.deepEqual(answer('Other'), {});
  assert.deepEqual(recordTargetsOf(gaps, new Map()), {});
});
