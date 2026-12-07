/// <mls fileReference="_102021_/l2/agentDefsL1/steps/domain30/recordTarget.test.ts" enhancement="_blank"/>

// d1_436: the domain step takes the target of a record with no `to` from the answer of resolve25; `none` keeps the refusal; a record that states `to` is untouched.

import assert from 'node:assert/strict';
import test from 'node:test';

import { lowerFirst } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { buildD1Domain, type D1DomainRequest } from '/_102021_/l2/agentDefsL1/steps/domain30/gate.js';

const entity = (id: string, fields: Record<string, unknown>) => ({ entityId: id, kind: 'entity', storage: { target: 'moduleDatabase' }, record: { fields: { id: { type: 'uuid', derived: true }, ...fields } } });

function entities(withTo: boolean): Record<string, unknown> {
  return {
    Participante: entity('Participante', {}),
    Tarefa: entity('Tarefa', {
      owner: { type: 'record', to: ['Participante'] },
      details: { type: 'object', fields: { quemAgeAgora: withTo ? { type: 'record', to: ['Participante'], derived: true } : { type: 'record', derived: true } } },
    }),
  };
}

function request(ents: Record<string, unknown>, recordTargets?: Record<string, string>): D1DomainRequest {
  const ids = Object.keys(ents);
  return {
    project: 102047,
    moduleName: 'sampleModule',
    selection: {
      entities: ids,
      tables: [],
      files: ids.map(id => ({ artifactType: 'domainEntity', identity: id, defPath: `l1/sampleModule/layer_3_domain/entities/${lowerFirst(id)}.defs.ts`, action: 'create' })),
      ...(recordTargets ? { recordTargets } : {}),
    },
    entities: ents,
    ontologyIndex: { entities: ids.map(id => ({ entityId: id, kind: 'entity' })) },
    rules: { rules: {} },
    catalogs: {},
  } as D1DomainRequest;
}

const KEY = 'Tarefa.details.quemAgeAgora';
const codes = (build: ReturnType<typeof buildD1Domain>) => build.problems.map(item => item.code);

void test('the answer that is an entity is the target of the record', () => {
  const build = buildD1Domain(request(entities(false), { [KEY]: 'Participante' }));
  assert.equal(codes(build).includes('REFERENCE_SHAPE'), false);
  assert.equal(build.ok, true);
  assert.match(JSON.stringify(build.emit), /Participante/u);
});

void test('none or no answer keeps the refusal REFERENCE_SHAPE; none adds the review RECORD_TARGET_UNSTATED', () => {
  const none = buildD1Domain(request(entities(false), { [KEY]: 'none' }));
  assert.equal(codes(none).includes('REFERENCE_SHAPE'), true);
  assert.equal(codes(none).includes('RECORD_TARGET_UNSTATED'), true);
  assert.equal(none.ok, false);
  const bare = buildD1Domain(request(entities(false)));
  assert.equal(codes(bare).includes('REFERENCE_SHAPE'), true);
  assert.equal(bare.ok, false);
});

void test('a record that states to is byte-identical with or without answers', () => {
  const plain = buildD1Domain(request(entities(true)));
  const answered = buildD1Domain(request(entities(true), { [KEY]: 'Participante' }));
  assert.equal(plain.ok, true);
  assert.equal(JSON.stringify(answered), JSON.stringify(plain));
});
