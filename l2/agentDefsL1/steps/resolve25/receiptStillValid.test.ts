/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/receiptStillValid.test.ts" enhancement="_blank"/>

// d1_414 s2e: a receipt that answers the first round does not stay when its answers open mdmArgument units.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1FieldOriginGap, D1MdmArgumentGap } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { D1_RESOLVE_VERSION, type D1ResolveAttempt } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { buildResolveReceipt, fieldOriginUnits, mdmArgumentUnits, receiptStillValid } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';

const artifacts = { contractTexts: {}, entities: [] as [] };

function originUnit() {
  const gap: D1FieldOriginGap = {
    entityId: 'Registration',
    field: 'registrantId',
    candidates: ['resolve:register.createOrAttach', 'none'],
    description: 'who registers',
  };
  return fieldOriginUnits([gap]).map((unit, index) => ({ unitId: `r${index}`, ...unit }));
}

function argumentUnits(): ReturnType<typeof mdmArgumentUnits> {
  const fields = ['email', 'event.id', 'name'] as const;
  const gaps: D1MdmArgumentGap[] = fields.map(field => ({
    route: 'registerToEvent',
    field,
    candidates: ['contact:email', 'name', 'none'],
    description: field,
  }));
  return mdmArgumentUnits(gaps);
}

function receiptOf(units: Array<{ unitId: string; route: string; pageId: string; gaps: Array<{ gapId: string; path: string; kind: string; reason: string; candidates: string[] }> }>, choices: Record<string, string>) {
  const attempts: D1ResolveAttempt[] = units.map(unit => ({
    unitId: unit.unitId,
    status: 'parsed',
    trace: '',
    unitAttempts: 1,
    planId: 'p',
    calls: 1,
    answers: Object.fromEntries(unit.gaps.map(gap => [gap.gapId, choices[gap.path] || choices[unit.route] || 'none'])),
  }));
  return buildResolveReceipt(
    { schemaVersion: D1_RESOLVE_VERSION, project: 1, moduleName: 'm', sourceKey: 'k', units, repairs: 0 },
    attempts,
  );
}

void test('a receipt without the mdmArgument units its answers open does not stay', () => {
  const listed = originUnit();
  const opened = argumentUnits();
  const kept = receiptOf(listed, { registrantId: 'resolve:register.createOrAttach' });
  assert.equal(opened.map(unit => unit.route).sort().join(','), 'mdmArgument:registerToEvent.email,mdmArgument:registerToEvent.event.id,mdmArgument:registerToEvent.name');
  assert.equal(receiptStillValid({ kept, sourceKey: 'k', artifacts, units: listed, openedByAnswers: [] }), true);
  assert.equal(receiptStillValid({ kept, sourceKey: 'k', artifacts, units: listed, openedByAnswers: opened }), false);
  const answered = opened.map((unit, index) => ({ unitId: `m${index}`, ...unit }));
  const choices: Record<string, string> = {
    'mdmArgument:registerToEvent.email': 'contact:email',
    'mdmArgument:registerToEvent.name': 'name',
    'mdmArgument:registerToEvent.event.id': 'none',
  };
  const full = receiptOf([...listed, ...answered], choices);
  assert.equal(receiptStillValid({ kept: full, sourceKey: 'k', artifacts, units: listed, openedByAnswers: opened }), true);
});
