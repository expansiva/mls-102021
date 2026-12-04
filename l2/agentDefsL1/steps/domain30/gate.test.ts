/// <mls fileReference="_102021_/l2/agentDefsL1/steps/domain30/gate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  definitionIssues,
  domainImportIssues,
  type D1Field,
} from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { parseRendered, renderDefinition } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { lowerFirst, type D1InputArtifacts, type D1InputSnapshot, type D1SourceDigest } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { buildD1InputSnapshot } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { parseD1Source, sha256Text } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import type { D1DomainBuild, D1DomainEntityPlan } from '/_102021_/l2/agentDefsL1/steps/domain30/contracts.js';
import { buildD1Domain, type D1DomainRequest } from '/_102021_/l2/agentDefsL1/steps/domain30/gate.js';
import { catalogInfo } from '/_102021_/l2/agentDefsL1/steps/domain30/io.js';
import {
  ambiguousRefEntity,
  cycleEntities,
  fieldCollisionEntity,
  missingRefEntity,
  moduleRulesWithCamelTwin,
  nestedEnumEntity,
  ns4Entity,
  optionalCycleEntities,
  platformRole,
  selfReferenceEntity,
  sharedCatalog,
  suffixEntities,
  timeEntity,
  timeKeptEntity,
} from '/_102021_/l2/agentDefsL1/steps/domain30/fixtures/cases.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, '../input20/fixtures/head');
const MODULE = 'agendaClinica';
const PROJECT = 102047;

interface EntityData {
  storageTarget: string;
  fields: D1Field[];
  lifecycle: {
    states: Array<{ state: string; reachedBy: string }>;
    transitions: Array<{ transitionId: string; from: string[]; to: string; by: string[]; ruleRefs: string[] }>;
  };
  invariants: string[];
  imports: string[];
}

function walk(dir: string, prefix: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(abs).isDirectory()) out.push(...walk(abs, rel));
    else out.push(rel);
  }
  return out;
}

function logical(rel: string): string {
  return rel.endsWith('.defs.txt') ? `${rel.slice(0, -4)}.ts` : rel;
}

async function loadHead(): Promise<D1InputArtifacts> {
  const sources: D1SourceDigest[] = [];
  const parsed = new Map<string, unknown>();
  for (const rel of walk(FIXTURE, '')) {
    const file = logical(rel);
    const text = readFileSync(path.join(FIXTURE, rel), 'utf8');
    const kind = file.endsWith('.defs.ts') ? 'defs' : 'json';
    const value = parseD1Source(text, kind);
    sources.push({
      path: file,
      sha256: await sha256Text(text),
      bytes: new TextEncoder().encode(text).length,
      schemaVersion: value && typeof value === 'object' && !Array.isArray(value) ? String((value as { schemaVersion?: string }).schemaVersion || '') : '',
      state: value ? 'present' : 'invalid',
    });
    parsed.set(file, value);
  }
  const journeys: Record<string, unknown> = {};
  const entities: Record<string, unknown> = {};
  for (const [file, value] of parsed) {
    if (file.includes('/journeys/') && !file.endsWith('/index.defs.ts')) journeys[path.basename(file, '.defs.ts')] = value;
    if (file.includes('/ontology/') && !file.endsWith('/index.defs.ts')) entities[path.basename(file, '.defs.ts')] = value;
  }
  const root = `l4/${MODULE}`;
  return {
    sources,
    module: parsed.get(`${root}/module.defs.ts`) ?? null,
    journeyIndex: parsed.get(`${root}/journeys/index.defs.ts`) ?? null,
    journeys,
    ontologyIndex: parsed.get(`${root}/ontology/index.defs.ts`) ?? null,
    entities,
    rules: parsed.get(`${root}/rules.defs.ts`) ?? null,
    workflows: parsed.get(`${root}/workflows.defs.ts`) ?? null,
    access: parsed.get(`${root}/access.defs.ts`) ?? null,
    integration: parsed.get(`${root}/integration.defs.ts`) ?? null,
    menu: parsed.get(`${root}/pool/l2/web/menu.json`) ?? null,
    needs: parsed.get(`${root}/pool/l1/web/needs.json`) ?? null,
    backend: parsed.get(`${root}/pool/l2/web/backend.json`) ?? null,
    effort: parsed.get(`${root}/pool/l2/web/effort.json`) ?? null,
    planner: parsed.get(`l4/${MODULE}/pool/l1/pipeline.json`) ?? null,
    contracts: {},
    presentDefs: [],
  };
}

function requestFrom(entities: Record<string, unknown>, rules: unknown = { rules: {} }, catalogs: Record<string, unknown> = {}): D1DomainRequest {
  const ids = Object.keys(entities);
  return {
    project: PROJECT,
    moduleName: 'sampleModule',
    selection: {
      entities: ids,
      tables: [],
      files: ids.map(id => ({
        artifactType: 'domainEntity',
        identity: id,
        defPath: `l1/sampleModule/layer_3_domain/entities/${lowerFirst(id)}.defs.ts`,
        action: 'create',
      })),
    },
    entities,
    ontologyIndex: {
      entities: ids.map(id => ({ entityId: id, kind: (entities[id] as { kind?: string }).kind || '' })),
    },
    rules,
    catalogs,
  };
}

function dataOf(plan: D1DomainEntityPlan): EntityData {
  return plan.definition!.data as unknown as EntityData;
}

function codes(build: D1DomainBuild, severity: 'error' | 'review'): string[] {
  return build.problems.filter(problem => problem.severity === severity).map(problem => problem.code);
}

void test('Consulta keeps the unique key, four states and three named transitions', async () => {
  const artifacts = await loadHead();
  const snapshot = buildD1InputSnapshot({ project: PROJECT, moduleName: MODULE }, artifacts, null);
  const first = agendaBuild(artifacts, snapshot);
  const second = agendaBuild(artifacts, snapshot);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(first.llmCalls, 0);
  assert.equal(first.ok, true, JSON.stringify(first.problems.filter(problem => problem.severity === 'error')));
  assert.deepEqual(codes(first, 'error'), []);

  const consulta = first.entities.find(entity => entity.entityId === 'Consulta');
  assert.ok(consulta?.definition);
  const data = dataOf(consulta);
  assert.equal(data.storageTarget, 'moduleDatabase');
  assert.deepEqual(consulta.uniqueKeys, [['professionalId', 'scheduledAt']]);
  assert.deepEqual(data.invariants, ['uniqueProfessionalSchedule', 'consultationTransitionFlow']);
  assert.equal(consulta.derivedInitial, 'scheduled');
  assert.deepEqual(data.lifecycle.states, [
    { state: 'scheduled', reachedBy: 'actor' },
    { state: 'confirmed', reachedBy: 'actor' },
    { state: 'noShow', reachedBy: 'actor' },
    { state: 'attended', reachedBy: 'actor' },
  ]);
  assert.deepEqual(data.lifecycle.transitions.map(transition => transition.transitionId), [
    'confirmarConsulta',
    'registrarFalta',
    'registrarAtendimento',
  ]);
  assert.equal(data.lifecycle.transitions.some(transition => transition.transitionId === 'setStatus'), false);
  assert.deepEqual(data.lifecycle.transitions[0], {
    transitionId: 'confirmarConsulta',
    from: ['scheduled'],
    to: 'confirmed',
    by: ['recepcionista'],
    ruleRefs: ['consultationTransitionFlow'],
  });
  assert.deepEqual(data.lifecycle.transitions[2].ruleRefs, [
    'consultationTransitionFlow',
    'attendanceNoteRequired',
    'professionalOwnAppointment',
  ]);
  const placed = consulta.rules.filter(rule => rule.placement === 'application').map(rule => rule.ruleId);
  assert.deepEqual(placed, ['attendanceNoteRequired', 'professionalOwnAppointment']);
  assert.equal(data.imports.length, 0);

  const roles = first.entities.filter(entity => entity.storageTarget === 'mdm');
  assert.deepEqual(roles.map(entity => entity.entityId), ['ContatoPaciente', 'Paciente', 'Profissional', 'Recepcionista']);
  assert.equal(roles.every(entity => entity.emitsLocalPersistence === false), true);
  assert.equal(first.emit.some(part => part.definition.artifactType === 'table'), false);
  assert.equal(first.emit.some(part => part.pipeline[0].defPath.includes('/persistence/') || part.pipeline[0].defPath.includes('Repository')), false);
  for (const role of roles) {
    const invariants = (role.definition!.data as unknown as EntityData).invariants;
    assert.equal(invariants.includes('rule-foreign-namespace-refused'), false);
    assert.equal(invariants.includes('ruleForeignNamespaceRefused'), false);
    assert.equal(role.rules.some(rule => rule.ruleId === 'rule-foreign-namespace-refused' && rule.owner === 'platform' && rule.placement === 'platform'), true);
    assert.equal(role.rules.some(rule => rule.ruleId === 'ruleForeignNamespaceRefused'), false);
  }

  const consultaFields = data.fields;
  assert.equal(consultaFields.some(field => field.name === 'attendanceNote'), false);
  assert.equal(consultaFields.some(field => field.name === 'details'), true);
  assert.deepEqual(consultaFields.find(field => field.name === 'details.attendanceNote'), { name: 'details.attendanceNote', type: 'text' });
  assert.deepEqual(consultaFields.find(field => field.name === 'patientId'), { name: 'patientId', type: 'record', ref: 'Paciente' });
  assert.equal(first.normalizations.some(item => item.code === 'FIELD_OF_NOT_REFERENCE' && item.path === 'Consulta.record.fields.patientId'), true);
  assert.notEqual((consultaFields.find(field => field.name === 'patientId') as { ref?: string }).ref, 'Address');

  const paciente = first.entities.find(entity => entity.entityId === 'Paciente');
  const subtype = (paciente!.definition!.data as unknown as EntityData).fields.find(field => field.name === 'details.identification.subtype');
  assert.deepEqual(subtype, { name: 'details.identification.subtype', type: 'enum', derived: true });
  assert.equal(Object.hasOwn(subtype || {}, 'values'), false);
  assert.deepEqual(paciente?.enumerations.find(item => item.path === 'details.identification.subtype')?.values, ['Person']);
  assert.equal(first.valueObjects.length, 0);
  assert.equal(first.normalizations.some(item => item.code === 'NESTED_KEPT'), true);

  for (const part of first.emit) {
    const rendered = renderDefinition(part.definition, part.pipeline[0]?.defPath || '');
    assert.equal('issues' in rendered, false);
    if ('issues' in rendered) continue;
    assert.equal(definitionIssues(part.definition).length, 0);
    assert.deepEqual(domainImportIssues(MODULE, (part.definition.data as unknown as EntityData).imports || [], rendered.source), []);
    const parsed = parseRendered(rendered.source);
    assert.deepEqual(parsed?.definition, part.definition);
    assert.equal(rendered.source.includes('import '), false);
    assert.equal(/\bctx\b|runtime|\bhttp\b|\bSQL\b|SELECT /.test(rendered.source), false);
    assert.equal(rendered.source.includes('setStatus'), false);
    assert.equal(rendered.source.includes('agentChangeBackend'), false);
  }
});

void test('the definition field schema did not grow a singleton for a one-value enum', () => {
  const schema = JSON.parse(readFileSync(path.join(HERE, '../../schemas/definition-v1.schema.json'), 'utf8')) as {
    $defs: { field: { properties: Record<string, unknown> } };
  };
  assert.deepEqual(Object.keys(schema.$defs.field.properties).sort(), ['derived', 'name', 'ref', 'type']);
});

void test('a missing reference, an ambiguous target, a structural cycle and a name collision are refused', () => {
  const missing = buildD1Domain(requestFrom(missingRefEntity));
  assert.equal(missing.ok, false);
  assert.equal(missing.emit.length, 0);
  assert.equal(codes(missing, 'error').includes('REFERENCE_MISSING'), true);
  assert.match(missing.problems.find(problem => problem.code === 'REFERENCE_MISSING')?.path || '', /Holder\.record\.fields\.other\.to/);

  const ambiguous = buildD1Domain(requestFrom(ambiguousRefEntity));
  assert.equal(codes(ambiguous, 'error').includes('AMBIGUOUS_REFERENCE'), true);
  assert.equal(ambiguous.emit.length, 0);

  const cycle = buildD1Domain(requestFrom(cycleEntities));
  assert.equal(codes(cycle, 'error').includes('STRUCTURAL_CYCLE'), true);
  assert.equal(cycle.emit.length, 0);

  const collision = buildD1Domain(requestFrom({
    Consulta: { entityId: 'Consulta', kind: 'entity', storage: { target: 'moduleDatabase' }, record: { fields: { id: { type: 'uuid', derived: true } } } },
    consulta: { entityId: 'consulta', kind: 'entity', storage: { target: 'moduleDatabase' }, record: { fields: { id: { type: 'uuid', derived: true } } } },
  }));
  assert.equal(codes(collision, 'error').includes('NAME_COLLISION'), true);
  assert.equal(collision.emit.length, 0);

  const fields = buildD1Domain(requestFrom(fieldCollisionEntity));
  assert.equal(codes(fields, 'error').includes('NAME_COLLISION'), true);
});

void test('an optional record that closes a cycle is not an order edge', () => {
  const built = buildD1Domain(requestFrom(optionalCycleEntities));
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  assert.equal(codes(built, 'error').includes('STRUCTURAL_CYCLE'), false);
  const option = built.emit.find(item => item.pipeline.some(row => row.id.endsWith('/domainEntity/OpcaoCotacao')));
  const request = built.emit.find(item => item.pipeline.some(row => row.id.endsWith('/domainEntity/SolicitacaoCompra')));
  assert.ok(option);
  assert.ok(request);
  const chosen = (request.definition.data as unknown as EntityData).fields.find(field => field.name === 'opcaoEscolhidaId');
  assert.deepEqual(chosen, { name: 'opcaoEscolhidaId', type: 'record', ref: 'OpcaoCotacao' });
  assert.deepEqual(option.pipeline[0]?.dependsOn, ['102047/sampleModule/domainEntity/SolicitacaoCompra']);
  assert.equal(option.definition.dependencies.some(file => file.endsWith('/solicitacaoCompra.defs.ts')), true);
  assert.deepEqual(request.pipeline[0]?.dependsOn, []);
  assert.equal(request.definition.dependencies.some(file => file.endsWith('/opcaoCotacao.defs.ts')), false);
});

void test('a record that names its own entity is not a structural cycle', () => {
  const built = buildD1Domain(requestFrom(selfReferenceEntity));
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  assert.equal(codes(built, 'error').includes('STRUCTURAL_CYCLE'), false);
  const part = built.emit.find(item => item.pipeline.some(row => row.id.endsWith('/domainEntity/Tarefa')));
  assert.ok(part);
  const fields = (part.definition.data as unknown as EntityData).fields;
  assert.deepEqual(fields.find(field => field.name === 'tarefaPaiId'), { name: 'tarefaPaiId', type: 'record', ref: 'Tarefa' });
  assert.equal(part.definition.dependencies.some(file => file.endsWith('/lista.defs.ts')), true);
  assert.equal(part.definition.dependencies.some(file => file.endsWith('/tarefa.defs.ts')), false);
  const dependsOn = part.pipeline[0]?.dependsOn || [];
  assert.deepEqual(dependsOn, ['102047/sampleModule/domainEntity/Lista']);
});

void test('a nested record stays nested, a one-value enum stays an enum, and Id is not a reference', () => {
  const nested = buildD1Domain(requestFrom(nestedEnumEntity));
  assert.equal(nested.ok, true, JSON.stringify(nested.problems));
  const holder = dataOf(nested.entities[0]);
  assert.deepEqual(holder.fields.map(field => field.name), ['details', 'details.note', 'details.subtype']);
  assert.equal(holder.fields.some(field => field.name === 'note' || field.name === 'subtype'), false);
  const subtype = holder.fields.find(field => field.name === 'details.subtype');
  assert.deepEqual(Object.keys(subtype || {}).sort(), ['name', 'type']);
  assert.equal(subtype?.type, 'enum');
  assert.deepEqual(nested.entities[0].enumerations, [{ path: 'details.subtype', values: ['Only'] }]);
  assert.equal(nested.valueObjects.length, 0);

  const suffix = buildD1Domain(requestFrom(suffixEntities));
  assert.equal(suffix.ok, true, JSON.stringify(suffix.problems));
  const linkOwner = dataOf(suffix.entities.find(entity => entity.entityId === 'Holder')!);
  assert.deepEqual(linkOwner.fields.find(field => field.name === 'targetId'), { name: 'targetId', type: 'string' });
  assert.deepEqual(linkOwner.fields.find(field => field.name === 'link'), { name: 'link', type: 'record', ref: 'Target' });
  assert.equal(suffix.entities.find(entity => entity.entityId === 'Target')?.storageTarget, 'mdm');
  assert.equal(suffix.emit.some(part => part.definition.artifactType === 'table'), false);
});

void test('a referenced nested object is a value object; an NS4 list and a time write are not rewritten', () => {
  const extracted = buildD1Domain(requestFrom({
    Invoice: {
      entityId: 'Invoice',
      kind: 'entity',
      storage: { target: 'moduleDatabase' },
      record: { fields: { price: { type: 'object', fields: { amount: { type: 'integer' }, currency: { type: 'string' } } } } },
    },
    Line: {
      entityId: 'Line',
      kind: 'entity',
      storage: { target: 'moduleDatabase' },
      record: { fields: { unitPrice: { type: 'record', to: ['price'] } } },
    },
  }));
  assert.equal(extracted.ok, true, JSON.stringify(extracted.problems));
  assert.equal(extracted.valueObjects.length, 1);
  const invoice = dataOf(extracted.entities.find(entity => entity.entityId === 'Invoice')!);
  assert.deepEqual(invoice.fields, [{ name: 'price', type: 'record', ref: 'price' }]);
  assert.equal(invoice.fields.some(field => field.name.includes('amount')), false);
  const value = extracted.valueObjects[0].definition!.data as { fields: D1Field[]; referencedBy: string[] };
  assert.deepEqual(value.fields.map(field => field.name), ['amount', 'currency']);
  assert.deepEqual(value.referencedBy, ['Line.unitPrice']);

  const legacy = buildD1Domain(requestFrom(ns4Entity));
  assert.equal(codes(legacy, 'error').includes('RECORD_SHAPE'), true);
  assert.equal(JSON.stringify(legacy).includes('fieldId'), false);

  const written = buildD1Domain(requestFrom(timeEntity, { rules: { expireByTime: 'time' } }));
  assert.equal(codes(written, 'error').includes('TIME_NOT_PERSISTED'), true);
  assert.equal(written.emit.length, 0);

  const kept = buildD1Domain(requestFrom(timeKeptEntity, { rules: { openOnly: 'one record' } }));
  assert.equal(kept.ok, true, JSON.stringify(kept.problems));
  const keptData = dataOf(kept.entities[0]);
  assert.deepEqual(keptData.lifecycle.states[1], { state: 'expired', reachedBy: 'time' });
  assert.equal(keptData.lifecycle.transitions.length, 0);
  assert.equal(kept.entities[0].derivedInitial, 'open');
  assert.equal(kept.normalizations.some(item => item.code === 'TIME_STATE_NOT_A_WRITE'), true);
});

void test('platform rules keep the catalog spelling and a local table for a role is refused', () => {
  const source = '/_9_/l4/ontology/mdm.defs.ts';
  const confirmed = buildD1Domain(requestFrom(platformRole, moduleRulesWithCamelTwin, { [source]: sharedCatalog }));
  assert.equal(confirmed.ok, true, JSON.stringify(confirmed.problems));
  assert.equal(codes(confirmed, 'review').includes('CATALOG_UNREAD'), false);
  const role = confirmed.entities[0];
  assert.deepEqual((role.definition!.data as unknown as EntityData).invariants, []);
  assert.equal(role.rules[0]?.ruleId, 'rule-foreign-namespace-refused');
  assert.equal(role.rules[0]?.placement, 'platform');
  assert.equal(role.rules.some(rule => rule.ruleId === 'ruleForeignNamespaceRefused'), false);

  const unread = buildD1Domain(requestFrom(platformRole, moduleRulesWithCamelTwin, {}));
  assert.equal(codes(unread, 'review').includes('CATALOG_UNREAD'), true);
  assert.equal(unread.entities[0].rules[0]?.ruleId, 'rule-foreign-namespace-refused');

  const unknown = buildD1Domain(requestFrom(platformRole, { rules: {} }, { [source]: { rules: { other: 'x' } } }));
  assert.equal(codes(unknown, 'error').includes('RULE_UNKNOWN'), true);

  const again = buildD1Domain({
    ...requestFrom(platformRole, moduleRulesWithCamelTwin, { [source]: sharedCatalog }),
    selection: {
      ...requestFrom(platformRole).selection,
      tables: [{ tableId: 'personRole', entity: 'PersonRole' }],
    },
  });
  assert.equal(codes(again, 'error').includes('MDM_LOCAL_TABLE'), true);
  assert.equal(again.emit.length, 0);
});

void test('a preserved domain file is not part of the write set', () => {
  const base = requestFrom(nestedEnumEntity);
  base.selection.files[0].action = 'preserve';
  const build = buildD1Domain(base);
  assert.equal(build.ok, true, JSON.stringify(build.problems));
  assert.deepEqual(build.emit, []);
  assert.deepEqual(build.preserved, ['l1/sampleModule/layer_3_domain/entities/holder.defs.ts']);
  assert.ok(build.entities[0].definition);
});

void test('a cycle takes the first declared non-time state; one free state stays derived', () => {
  const rules = { rules: {} };
  const base = {
    entityId: 'Country',
    kind: 'entity',
    storage: { target: 'moduleDatabase' },
    record: { fields: { id: { type: 'uuid', derived: true } } },
  };
  const cycled = buildD1Domain(requestFrom({
    Country: {
      ...base,
      lifecycleStates: [
        { state: 'active', reachedBy: 'command' },
        { state: 'inactive', reachedBy: 'command' },
      ],
      transitions: [
        { transitionId: 'deactivate', from: ['active'], to: 'inactive', by: ['admin'], ruleRefs: [] as string[] },
        { transitionId: 'activate', from: ['inactive'], to: 'active', by: ['admin'], ruleRefs: [] as string[] },
      ],
    },
  }, rules));
  assert.equal(cycled.ok, true, JSON.stringify(cycled.problems));
  assert.equal(codes(cycled, 'error').includes('INITIAL_STATE'), false);
  assert.equal(cycled.entities[0].derivedInitial, 'active');
  assert.equal(
    cycled.normalizations.some(item => item.code === 'INITIAL_STATE_FROM_ORDER' && item.path === 'Country' && item.detail === 'active'),
    true,
  );
  assert.equal(cycled.normalizations.some(item => item.code === 'INITIAL_STATE_DERIVED'), false);

  const twoFree = buildD1Domain(requestFrom({
    Country: {
      ...base,
      lifecycleStates: [
        { state: 'active', reachedBy: 'command' },
        { state: 'inactive', reachedBy: 'command' },
      ],
      transitions: [],
    },
  }, rules));
  assert.equal(codes(twoFree, 'error').includes('INITIAL_STATE'), true);
  assert.equal(twoFree.entities[0].derivedInitial, null);
  assert.equal(twoFree.entities[0].definition, null);

  const oneFree = buildD1Domain(requestFrom({
    Country: {
      ...base,
      lifecycleStates: [
        { state: 'draft', reachedBy: 'command' },
        { state: 'sent', reachedBy: 'command' },
      ],
      transitions: [
        { transitionId: 'send', from: ['draft'], to: 'sent', by: ['admin'], ruleRefs: [] as string[] },
      ],
    },
  }, rules));
  assert.equal(oneFree.ok, true, JSON.stringify(oneFree.problems));
  assert.equal(oneFree.entities[0].derivedInitial, 'draft');
  assert.equal(
    oneFree.normalizations.some(item => item.code === 'INITIAL_STATE_DERIVED' && item.path === 'Country' && item.detail === 'draft'),
    true,
  );
  assert.equal(oneFree.normalizations.some(item => item.code === 'INITIAL_STATE_FROM_ORDER'), false);
});

void test('d1_259 s1b: the initial state is the one the NS5 reader gives: explicit, derived, or an error; never chosen by order', () => {
  const rules = { rules: {} };
  const base = {
    entityId: 'Country',
    kind: 'entity',
    storage: { target: 'moduleDatabase' },
    record: { fields: { id: { type: 'uuid', derived: true } } },
  };
  const states3 = [
    { state: 'preparing', reachedBy: 'command' },
    { state: 'ready', reachedBy: 'command' },
    { state: 'refused', reachedBy: 'command' },
    { state: 'activated', reachedBy: 'actor' },
  ];
  const draftTransitions = [
    { transitionId: 'markReady', from: ['preparing'], to: 'ready', by: [] as string[], ruleRefs: [] as string[] },
    { transitionId: 'markRefused', from: ['preparing'], to: 'refused', by: [] as string[], ruleRefs: [] as string[] },
    { transitionId: 'activate', from: ['ready'], to: 'activated', by: ['admin'], ruleRefs: [] as string[] },
  ];
  // The AgentDraft of the agents (L4 v3.1): three command states and a transition for each that is moved to; only `preparing` has no entry.
  const derived = buildD1Domain(requestFrom({ Country: { ...base, lifecycleStates: states3, transitions: draftTransitions } }, rules));
  assert.equal(derived.entities[0].derivedInitial, 'preparing');
  assert.equal(derived.normalizations.some(item => item.code === 'INITIAL_STATE_DERIVED' && item.detail === 'preparing'), true);
  // Without the transitions into `ready` and `refused` (the L4 of before) three states have no entry: refused, as before.
  const ambiguous = buildD1Domain(requestFrom({ Country: { ...base, lifecycleStates: states3, transitions: [draftTransitions[2]] } }, rules));
  assert.equal(codes(ambiguous, 'error').includes('INITIAL_STATE'), true);
  assert.equal(ambiguous.entities[0].derivedInitial, null);
  assert.match(ambiguous.problems.find(item => item.code === 'INITIAL_STATE')!.message, /say which one a new record starts in with initialState/u);
  // initialState says it: it wins, with no transition into the other states.
  const explicit = buildD1Domain(requestFrom({ Country: { ...base, lifecycleStates: states3, transitions: [draftTransitions[2]], initialState: 'preparing' } }, rules));
  assert.equal(explicit.entities[0].derivedInitial, 'preparing');
  assert.equal(explicit.normalizations.some(item => item.code === 'INITIAL_STATE_EXPLICIT' && item.detail === 'preparing'), true);
  assert.equal(codes(explicit, 'error').includes('INITIAL_STATE'), false);
  // An initialState that is no state of the entity is an error on the entity.
  const unknown = buildD1Domain(requestFrom({ Country: { ...base, lifecycleStates: states3, transitions: draftTransitions, initialState: 'nowhere' } }, rules));
  assert.equal(codes(unknown, 'error').includes('INITIAL_STATE'), true);
  assert.match(unknown.problems.find(item => item.code === 'INITIAL_STATE')!.message, /nowhere/u);
  // An entity with only actor-like states and no initialState keeps the old result (the module without the field).
  const plain = buildD1Domain(requestFrom({ Country: { ...base, lifecycleStates: [{ state: 'draft', reachedBy: 'command' }, { state: 'sent', reachedBy: 'command' }], transitions: [{ transitionId: 'send', from: ['draft'], to: 'sent', by: ['admin'], ruleRefs: [] as string[] }] } }, rules));
  assert.equal(plain.entities[0].derivedInitial, 'draft');
});


void test('a system transition keeps an empty by and an empty from stays TRANSITION_SHAPE', () => {
  const rules = { rules: { ordemChegadaListaEspera: 'queue', promoverPrimeiroListaEsperaAoCancelar: 'promote' } };
  const body = {
    entityId: 'Inscricao',
    kind: 'entity',
    storage: { target: 'moduleDatabase' },
    record: { fields: { id: { type: 'uuid', derived: true } } },
    lifecycleStates: [
      { state: 'waitlisted', reachedBy: 'command' },
      { state: 'confirmed', reachedBy: 'command' },
    ],
    transitions: [{
      transitionId: 'promover',
      from: ['waitlisted'],
      to: 'confirmed',
      by: [] as string[],
      ruleRefs: ['ordemChegadaListaEspera', 'promoverPrimeiroListaEsperaAoCancelar'],
    }],
  };
  const kept = buildD1Domain(requestFrom({ Inscricao: body }, rules));
  assert.equal(codes(kept, 'error').includes('TRANSITION_SHAPE'), false);
  assert.equal(kept.ok, true, JSON.stringify(kept.problems));
  assert.ok(kept.entities[0].definition);
  assert.deepEqual(dataOf(kept.entities[0]).lifecycle.transitions[0].by, []);

  const emptyFrom = buildD1Domain(requestFrom({
    Inscricao: { ...body, transitions: [{ ...body.transitions[0], from: [] }] },
  }, rules));
  assert.equal(codes(emptyFrom, 'error').includes('TRANSITION_SHAPE'), true);
  assert.equal(emptyFrom.entities[0].definition, null);
});

void test('a transition without ruleRefs is valid: the L4 cites rules only when it wants to', () => {
  const body = {
    entityId: 'Inscricao',
    kind: 'entity',
    storage: { target: 'moduleDatabase' },
    record: { fields: { id: { type: 'uuid', derived: true } } },
    lifecycleStates: [
      { state: 'waitlisted', reachedBy: 'command' },
      { state: 'confirmed', reachedBy: 'command' },
    ],
    transitions: [{ transitionId: 'promover', from: ['waitlisted'], to: 'confirmed', by: [] as string[] }],
  };
  const built = buildD1Domain(requestFrom({ Inscricao: body }, { rules: {} }));
  assert.equal(codes(built, 'error').includes('TRANSITION_SHAPE'), false);
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  assert.deepEqual(dataOf(built.entities[0]).lifecycle.transitions[0].ruleRefs, []);

  const notAList = buildD1Domain(requestFrom({
    Inscricao: { ...body, transitions: [{ ...body.transitions[0], ruleRefs: 'ordem' }] },
  }, { rules: {} }));
  assert.equal(codes(notAList, 'error').includes('TRANSITION_SHAPE'), true);
});

void test('a connection catalog typed `export const cm: ConnectionCatalog = {…}` is read and needs no rules', () => {
  const source = '/_102034_/l2/shared/contracts/connections/cm.ts';
  const text = 'import type { ConnectionCatalog } from "/_102034_/l2/shared/contracts/connections/types.js";\n'
    + 'export const cm: ConnectionCatalog = {\n  "operations": [{ "operationId": "readAgent", "direction": "call" }]\n};\n';
  const catalog = parseD1Source(text, 'defs');
  assert.ok(catalog);
  const built = buildD1Domain(requestFrom({
    RemoteAgent: { entityId: 'RemoteAgent', kind: 'external', connectionId: 'cm', record: { fields: { name: { type: 'string' } } } },
  }, { rules: {} }, { [source]: catalog }));
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  assert.equal(built.problems.some(problem => problem.code === 'CATALOG_UNREAD'), false);
});

void test('d1_197: an external entity names its connection by connectionId only; a source with no connectionId is a review, and the entity is still emitted (d1_396 s5)', () => {
  const source = '/_102034_/l2/shared/contracts/connections/cm.ts';
  const catalog = { operations: [{ operationId: 'readAgent', direction: 'call' }] };
  const body = { entityId: 'RemoteAgent', kind: 'external', source, record: { fields: { name: { type: 'string' } } } };
  const old = buildD1Domain(requestFrom({ RemoteAgent: body }, { rules: {} }, { [source]: catalog }));
  assert.equal(old.ok, true, JSON.stringify(old.problems));
  assert.equal(codes(old, 'review').includes('EXTERNAL_ENTITY_WITHOUT_CONNECTION'), true);
  assert.equal(codes(old, 'error').includes('EXTERNAL_ENTITY_WITHOUT_CONNECTION'), false);
  assert.notEqual(old.entities[0].definition, null);
  const bad = buildD1Domain(requestFrom({ RemoteAgent: { ...body, source: undefined, connectionId: 'not a name' } }, { rules: {} }, {}));
  assert.equal(codes(bad, 'review').includes('EXTERNAL_ENTITY_WITHOUT_CONNECTION'), true);
  assert.equal(bad.ok, true, JSON.stringify(bad.problems));
});

void test('d1_197: catalogInfo reads the connection catalog only at the path of the single helper', () => {
  const real = '/_102034_/l2/shared/contracts/connections/cm.ts';
  assert.deepEqual(catalogInfo(real), { project: 102034, level: 2, folder: 'shared/contracts/connections', shortName: 'cm', extension: '.ts' });
  assert.equal(catalogInfo('/_102034_/l2/shared/contracts/connections/Cm.ts'), null);
  assert.equal(catalogInfo('/_102034_/l1/other/catalogs/cm.ts'), null);
  assert.equal(catalogInfo('/_102034_/l4/ontology/mdm.defs.ts')?.extension, '.defs.ts');
});

void test('an object of a platform type keeps of; a name that is not of the platform is dropped', () => {
  const built = buildD1Domain(requestFrom({
    Member: {
      entityId: 'Member',
      kind: 'role',
      source: '/_102034_/l4/ontology/mdm.defs.ts',
      record: {
        fields: {
          privacyConsent: { type: 'object', of: 'PrivacyConsent' },
          bogus: { type: 'object', of: 'Foo' },
        },
      },
    },
  }));
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  const fields = dataOf(built.entities[0]).fields;
  assert.deepEqual(fields.find(field => field.name === 'privacyConsent'), { name: 'privacyConsent', type: 'object', of: 'PrivacyConsent' });
  assert.deepEqual(fields.find(field => field.name === 'bogus'), { name: 'bogus', type: 'object' });
  assert.equal(built.normalizations.some(item => item.code === 'FIELD_OF_NOT_REFERENCE' && item.path === 'Member.record.fields.bogus' && item.detail === 'Foo'), true);
  assert.equal(built.normalizations.some(item => item.code === 'FIELD_OF_NOT_REFERENCE' && item.path === 'Member.record.fields.privacyConsent'), false);
  assert.equal(definitionIssues(built.entities[0].definition!).length, 0, definitionIssues(built.entities[0].definition!).join('\n'));
});

void test('an external entity has no local table and a connection catalog needs no rules', () => {
  const source = '/_102034_/l2/shared/contracts/connections/cm.ts';
  const body = {
    entityId: 'RemoteAgent',
    kind: 'external',
    connectionId: 'cm',
    record: { fields: { name: { type: 'string' } } },
  };
  const built = buildD1Domain(requestFrom({ RemoteAgent: body }, { rules: {} }, {
    [source]: { operations: [{ operationId: 'readAgent', direction: 'call' }] },
  }));
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  assert.equal(built.entities[0].storageTarget, 'external');
  assert.equal(codes(built, 'error').includes('KIND_UNKNOWN'), false);
  assert.equal(codes(built, 'error').includes('CATALOG_SHAPE'), false);
  assert.equal(built.normalizations.some(item => item.code === 'EXTERNAL_STORAGE'), true);

  const mdm = buildD1Domain(requestFrom({
    Member: {
      entityId: 'Member',
      kind: 'role',
      source: '/_102034_/l4/ontology/mdm.defs.ts',
      record: { fields: { name: { type: 'string' } } },
    },
  }, { rules: {} }, { '/_102034_/l4/ontology/mdm.defs.ts': { groups: {} } }));
  assert.equal(codes(mdm, 'error').includes('CATALOG_SHAPE'), true);
});

void test('an object of a platform type keeps of with its leaves; without of the nested fields do not change', () => {
  const built = buildD1Domain(requestFrom({
    Member: {
      entityId: 'Member',
      kind: 'role',
      source: '/_102034_/l4/ontology/mdm.defs.ts',
      record: {
        fields: {
          privacyConsent: { type: 'object', of: 'PrivacyConsent', fields: { accepted: { type: 'boolean' }, version: { type: 'string' } } },
          address: { type: 'object', fields: { city: { type: 'string' } } },
        },
      },
    },
  }));
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  const fields = dataOf(built.entities[0]).fields;
  assert.deepEqual(fields.filter(field => field.name.startsWith('privacyConsent')), [
    { name: 'privacyConsent', type: 'object', of: 'PrivacyConsent' },
    { name: 'privacyConsent.accepted', type: 'boolean' },
    { name: 'privacyConsent.version', type: 'string' },
  ]);
  assert.deepEqual(fields.filter(field => field.name.startsWith('address')), [
    { name: 'address', type: 'object' },
    { name: 'address.city', type: 'string' },
  ]);
  assert.equal(built.normalizations.some(item => item.code === 'FIELD_OF_NOT_REFERENCE'), false);
  assert.equal(definitionIssues(built.entities[0].definition!).length, 0, definitionIssues(built.entities[0].definition!).join('\n'));
});

function agendaBuild(artifacts: D1InputArtifacts, snapshot: D1InputSnapshot): D1DomainBuild {
  return buildD1Domain({
    project: PROJECT,
    moduleName: MODULE,
    selection: {
      entities: snapshot.selection.entities,
      tables: snapshot.selection.tables.map(table => ({ tableId: table.tableId, entity: table.entity })),
      files: snapshot.files.map(file => ({
        artifactType: file.artifactType,
        identity: file.identity,
        defPath: file.defPath,
        action: file.action,
      })),
    },
    entities: artifacts.entities,
    ontologyIndex: artifacts.ontologyIndex,
    rules: artifacts.rules,
    catalogs: {},
  });
}

void test('d1_398 s1: filledBy system is derived only for a timestamp or a reference to a platform role; derived true alone stays', () => {
  const built = buildD1Domain(requestFrom({
    Person: {
      entityId: 'Person',
      kind: 'role',
      record: { fields: { id: { type: 'uuid', derived: true } } },
    },
    Item: {
      entityId: 'Item',
      kind: 'entity',
      storage: { target: 'moduleDatabase' },
      record: {
        fields: {
          id: { type: 'uuid', derived: true },
          name: { type: 'string' },
          openedAt: { type: 'timestamp', filledBy: 'system' },
          notedAt: { type: 'datetime', filledBy: 'system' },
          score: { type: 'number', derived: true },
          rank: { type: 'number', derived: false, filledBy: 'system' },
          note: { type: 'string', filledBy: 'someone' },
          ownerId: { type: 'record', to: ['Person'], filledBy: 'system' },
          peerId: { type: 'record', to: ['Item'], filledBy: 'system' },
        },
      },
    },
  }));
  assert.equal(built.ok, true, JSON.stringify(built.problems));
  const fields = dataOf(built.entities.find(entity => entity.entityId === 'Item')!).fields;
  assert.deepEqual(fields, [
    { name: 'id', type: 'uuid', derived: true },
    { name: 'name', type: 'string' },
    { name: 'openedAt', type: 'timestamp', derived: true },
    { name: 'notedAt', type: 'datetime' },
    { name: 'score', type: 'number', derived: true },
    { name: 'rank', type: 'number' },
    { name: 'note', type: 'string' },
    { name: 'ownerId', type: 'record', ref: 'Person', derived: true },
    { name: 'peerId', type: 'record', ref: 'Item' },
  ]);
  assert.equal(fields.some(field => Object.hasOwn(field, 'filledBy')), false);
  assert.equal(built.normalizations.some(item => item.code === 'FIELD_KEYS_OMITTED' && item.detail.includes('filledBy')), false);
});
