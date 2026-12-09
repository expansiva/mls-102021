/// <mls fileReference="_102021_/l2/agentDefsL1/steps/support70/gate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { D1_MEASURED_PUBLISH, D1_MODULE_EVENT_PUBLISH, integrationMechanismIssues, reconstructAccessPolicy, seedScenarioIssues, type D1PolicyUnit } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { readFixturePlan } from '/_102021_/l2/helpers/l1Defs/fixture.js';
import { M1_DEFINITION_SCHEMA, renderDefinition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { sourceIdentityHash } from '/_102021_/l2/helpers/l1Defs/identity.js';
import { draftFile, inputFile } from '/_102021_/l2/agentDefsL1/helpers/d1Core.js';
import { writeJson } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { D1_INPUT_VERSION } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { D1_CONTROLLER_VERSION } from '/_102021_/l2/agentDefsL1/steps/controllers60/contracts.js';
import { D1_DOMAIN_VERSION } from '/_102021_/l2/agentDefsL1/steps/domain30/contracts.js';
import { D1_PERSISTENCE_VERSION } from '/_102021_/l2/agentDefsL1/steps/persistence40/contracts.js';
import { cycleIssues, pipelineId, qualifyDefPath } from '/_102021_/l2/agentDefsL1/helpers/d1Refs.js';
import { buildD1Controllers } from '/_102021_/l2/agentDefsL1/steps/controllers60/gate.js';
import { coreControllerRequest } from '/_102021_/l2/agentDefsL1/steps/controllers60/fixtures/cases.js';
import { fileKey, installStudio, seed } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import type { D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { fileInfoFromDisplay, sha256Text } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { adapterPipelineId, agendaSeedRequest, coreSupportRequest } from '/_102021_/l2/agentDefsL1/steps/support70/fixtures/cases.js';
import { assembleD1Support, catalogOperationsOf, connectionCatalogs, inboundOperation } from '/_102021_/l2/agentDefsL1/steps/support70/io.js';
import { parseD1Source as parseSource } from '/_102021_/l2/agentDefsL1/steps/input20/source.js';
import { definitionIssues } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { buildD1Support, emitEffects, emitExternalConnections, emitRegistry, emitScope, emitSeeds } from '/_102021_/l2/agentDefsL1/steps/support70/gate.js';
import { supportFilesToRemove } from '/_102021_/l2/agentDefsL1/steps/support70/io.js';
import { fixtureLogicalRel } from '/_102021_/l2/helpers/l1Fixtures/fixtureDisk.js';
import type { D1EffectOperation, D1SupportEmit, D1SupportProblem, D1SupportRequest } from '/_102021_/l2/agentDefsL1/steps/support70/contracts.js';

interface SerializedGrant {
  grantId: string;
  actorRef: string;
  anchorEntity?: string;
  entityRefs: string[];
  disclosure: string;
  scopeMode: string;
  session: string;
  path: Array<{
    entityId: string;
    steps: Array<{ relationshipId: string; from: string; to: string; field: string }>;
    pending: string;
  }>;
  pending: string;
}

function hopIds(path: SerializedGrant['path'] | undefined): string[] {
  return (path || []).flatMap(entry => entry.steps.map(step => step.relationshipId));
}

void test('the frozen fixture emits scope, authority and the live registry', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = coreSupportRequest();
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(build.llmCalls, 0);
  assert.equal(build.resolutions.length, 7);
  assert.equal(build.emit.length, 3);
  const types = build.emit.map(item => item.definition.artifactType).sort();
  assert.deepEqual(types, ['accessScope', 'authorityMap', 'repositoryRegistration']);
  assert.equal(build.emit.every(item => !(item.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/usecase/'))), true);

  const scope = build.emit.find(item => item.definition.artifactType === 'accessScope');
  const grants = (scope?.definition.data as { grants: SerializedGrant[] }).grants;
  const daily = grants.find(item => item.grantId === 'profissionalAgendaDiaria');
  assert.equal(daily?.anchorEntity, 'Paciente');
  assert.equal(daily?.scopeMode, 'own');
  assert.equal(daily?.session, 'verified');
  assert.equal(daily?.pending, 'ACCESS_ANCHOR');
  assert.deepEqual(hopIds(daily?.path), ['appointmentPatient']);
  assert.notEqual(daily?.scopeMode, 'organization');
  assert.notEqual(daily?.scopeMode, 'public');
  const authority = build.emit.find(item => item.definition.artifactType === 'authorityMap');
  const entries = (authority?.definition.data as { entries: Array<{ grantId: string }> }).entries;
  assert.deepEqual(entries.map(item => item.grantId).sort(), grants.map(item => item.grantId).sort());

  const registration = build.emit.find(item => item.definition.artifactType === 'repositoryRegistration');
  const adapters = (registration?.definition.data as { adapters: Array<{ portId: string; adapterArtifactId: string }> }).adapters;
  assert.deepEqual(adapters, [{ portId: 'ConsultaRepository', adapterArtifactId: 'ConsultaRepository' }]);
  const depends = registration?.pipeline[0]?.dependsOn || [];
  assert.deepEqual(depends, [adapterPipelineId(request.project, request.moduleName, 'ConsultaRepository')]);
  assert.equal(JSON.stringify(registration).includes('GhostRepository'), false);

  const nodes = build.emit.map(item => ({ id: item.pipeline[0]?.id || '', dependsOn: [...(item.pipeline[0]?.dependsOn || [])] }));
  nodes.push({ id: adapterPipelineId(request.project, request.moduleName, 'ConsultaRepository'), dependsOn: [] });
  assert.deepEqual(cycleIssues(nodes), []);
  assert.equal(build.problems.some(item => item.code === 'CYCLE'), false);
  assert.equal(build.emit.filter(item => item.definition.artifactType !== 'repositoryRegistration')
    .every(item => !(item.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/repositoryAdapter/') || dep.includes('/repositoryRegistration/'))), true);

  const resolved = build.resolutions.find(item => item.grantId === 'profissionalAgendaDiaria');
  assert.equal(resolved?.pending, 'ACCESS_ANCHOR');
  assert.equal(resolved?.anchorEntity, 'Paciente');
  assert.equal(resolved?.session, 'verified');
  assert.deepEqual(hopIds(resolved?.path), ['appointmentPatient']);
  assert.equal(build.problems.some(item => item.code === 'ACCESS_ANCHOR' && item.severity === 'review'), true);
  assert.equal(build.enumerations.every(item => item.consumed === false && item.source === 'domain30.enumerations'), true);
  assert.equal(build.normalizations.some(item => item.code === 'ENUMERATIONS_NOT_CONSUMED'), true);
  assert.equal(build.publication.stillToRegister.length, 3);
  assert.equal(build.publication.stillToRegister.every(item => item.outputPath.endsWith('.ts') && !item.outputPath.endsWith('.defs.ts')), true);
  assert.equal(JSON.stringify(build).includes('l5/'), false);
  assert.equal(build.publication.later.map(item => item.artifactType).sort().join(), 'integrationOutbound,persistenceSeeds');
  assert.equal(build.emit.some(item => item.definition.artifactType === 'persistenceSeeds'), false);
});

void test('registry and scope are separate emitters', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = coreSupportRequest();
  const problems: D1SupportProblem[] = [];
  const scope = emitScope(request, problems);
  const registry = emitRegistry(request, problems, []);
  assert.equal(scope.emit.every(item => item.definition.artifactType !== 'repositoryRegistration'), true);
  assert.equal(registry.emit.every(item => item.definition.artifactType === 'repositoryRegistration'), true);
  assert.equal(registry.adapters.length, 1);
  assert.equal(scope.resolutions.length, 7);
});

void test('a dead adapter is not registered and one removed consumer keeps the helper', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = coreSupportRequest();
  const daily = request.grants.find(item => item.grantId === 'profissionalAgendaDiaria');
  assert.ok(daily);
  request.grants.push({ ...daily, grantId: 'profissionalAgendaExtra', entityRefs: [...daily.entityRefs], allowedFields: [...daily.allowedFields] });
  request.adapters.push({
    portId: 'GhostRepository',
    entityId: 'Ghost',
    tableId: 'ghost',
    artifactId: 'GhostRepository',
    action: 'remove',
    defPath: `l1/${request.moduleName}/layer_1_external/adapters/persistence/ghostRepositoryAdapter.defs.ts`,
  });
  const shared = buildD1Support(request);
  assert.equal(shared.ok, true, shared.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.deepEqual(shared.registry.map(item => item.portId), ['ConsultaRepository']);
  const helper = shared.helpers.find(item => item.helperId === 'join:appointmentPatient');
  assert.ok(helper);
  assert.deepEqual(helper.consumers, ['profissionalAgendaDiaria', 'profissionalAgendaExtra']);

  const removed = buildD1Support({
    ...request,
    grants: request.grants.filter(item => item.grantId !== 'profissionalAgendaExtra'),
    existingHelpers: shared.helpers,
  });
  assert.equal(removed.ok, true, removed.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const kept = removed.helpers.find(item => item.helperId === 'join:appointmentPatient');
  assert.deepEqual(kept?.consumers, ['profissionalAgendaDiaria']);
  assert.equal(removed.removedHelpers.includes('join:appointmentPatient'), false);

  const gone = buildD1Support({
    ...request,
    grants: request.grants.filter(item => item.grantId !== 'profissionalAgendaDiaria' && item.grantId !== 'profissionalAgendaExtra'),
    scopePlans: request.scopePlans.filter(item => item.grantId !== 'profissionalAgendaDiaria'),
    existingHelpers: shared.helpers,
  });
  assert.equal(gone.helpers.some(item => item.helperId === 'join:appointmentPatient'), false);
  assert.equal(gone.removedHelpers.includes('join:appointmentPatient'), true);
});

void test('a missing grant and an anchor without a path stay diagnoses', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = coreSupportRequest();
  request.citedGrantIds.push('missingGrant');
  request.grants.push({
    grantId: 'orphanAnchor',
    actorRef: 'profissional',
    entityRefs: ['Consulta'],
    disclosure: 'fullRecord',
    allowedFields: [],
    anchorEntity: 'Unrelated',
    scopeMode: 'own',
  });
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(build.emit.length, 3);
  assert.equal(build.problems.some(item => item.code === 'GRANT_ABSENT' && item.path === 'missingGrant'), true);
  assert.equal(build.problems.some(item => item.code === 'ANCHOR_UNRESOLVED' && item.path === 'orphanAnchor'), true);
  const orphan = build.resolutions.find(item => item.grantId === 'orphanAnchor');
  assert.equal(orphan?.scopeMode, 'own');
  assert.equal(orphan?.anchorEntity, 'Unrelated');
  assert.deepEqual(orphan?.path, [{ entityId: 'Consulta', steps: [], pending: 'ANCHOR_UNRESOLVED' }]);
  assert.equal(orphan?.session, 'verified');
  const scope = build.emit.find(item => item.definition.artifactType === 'accessScope');
  const grants = (scope?.definition.data as { grants: Array<{ grantId: string; anchorEntity?: string }> }).grants;
  assert.equal(grants.some(item => item.grantId === 'missingGrant'), false);
  assert.equal(grants.find(item => item.grantId === 'orphanAnchor')?.anchorEntity, 'Unrelated');
  assert.equal(JSON.stringify(orphan).includes('"public"'), false);
  assert.equal(JSON.stringify(orphan).includes('"organization"'), false);
  const daily = build.resolutions.find(item => item.grantId === 'profissionalAgendaDiaria');
  assert.equal(daily?.anchorEntity, 'Paciente');
  assert.equal(daily?.pending, 'ACCESS_ANCHOR');
  const serialized = (scope?.definition.data as { grants: SerializedGrant[] }).grants.find(item => item.grantId === 'orphanAnchor');
  assert.equal(serialized?.scopeMode, 'own');
  assert.equal(serialized?.session, 'verified');
  assert.deepEqual(serialized?.path, [{ entityId: 'Consulta', steps: [], pending: 'ANCHOR_UNRESOLVED' }]);
  assert.equal(serialized?.pending, 'ACCESS_ANCHOR');
  assert.notEqual(serialized?.scopeMode, 'organization');
  assert.notEqual(serialized?.scopeMode, 'public');
});

void test('an own grant reaches the anchor through one reverse relationship that names a field', () => {
  const request = effectsRequest();
  request.grants.push({
    grantId: 'publicoMinhasInscricoes',
    actorRef: 'participante',
    entityRefs: ['Inscricao', 'Evento'],
    disclosure: 'fullRecord',
    allowedFields: [],
    anchorEntity: 'Participante',
    scopeMode: 'own',
  });
  request.relationships.push(
    {
      relationshipId: 'inscricaoEvento',
      from: 'Inscricao',
      to: 'Evento',
      field: 'Inscricao.eventoId',
      required: true,
    },
    {
      relationshipId: 'inscricaoParticipante',
      from: 'Inscricao',
      to: 'Participante',
      field: 'Inscricao.participanteId',
      required: true,
    },
    {
      relationshipId: 'catalogoSemCampo',
      from: 'Inscricao',
      to: 'Participante',
      field: '',
      required: false,
    },
  );
  const build = buildD1Support(request);
  const grant = (build.emit.find(item => item.definition.artifactType === 'accessScope')?.definition.data as { grants: SerializedGrant[] }).grants
    .find(item => item.grantId === 'publicoMinhasInscricoes');
  const inscricao = grant?.path.find(item => item.entityId === 'Inscricao');
  const evento = grant?.path.find(item => item.entityId === 'Evento');
  assert.deepEqual(inscricao?.steps, [{
    relationshipId: 'inscricaoParticipante',
    from: 'Inscricao',
    to: 'Participante',
    field: 'Inscricao.participanteId',
  }]);
  assert.equal(inscricao?.pending, '');
  assert.deepEqual(evento?.steps, [
    {
      relationshipId: 'inscricaoEvento',
      from: 'Evento',
      to: 'Inscricao',
      field: 'Inscricao.eventoId',
    },
    {
      relationshipId: 'inscricaoParticipante',
      from: 'Inscricao',
      to: 'Participante',
      field: 'Inscricao.participanteId',
    },
  ]);
  assert.equal(evento?.pending, '');
  const helper = build.helpers.find(item => item.helperId === 'join:inscricaoEvento>inscricaoParticipante');
  assert.ok(helper);
  assert.deepEqual(helper.consumers, ['publicoMinhasInscricoes']);
  assert.equal(build.helpers.some(item => item.helperId.includes('catalogoSemCampo')), false);
});

void test('own and organization stay distinct and a multi-hop path is not just the anchor name', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const controllers = buildD1Controllers(coreControllerRequest());
  const request = coreSupportRequest();
  request.grants.push(
    {
      grantId: 'organizacaoConsulta',
      actorRef: 'recepcionista',
      entityRefs: ['Consulta'],
      disclosure: 'fullRecord',
      allowedFields: [],
      anchorEntity: 'Consulta',
      scopeMode: 'organization',
    },
    {
      grantId: 'propriaConsulta',
      actorRef: 'profissional',
      entityRefs: ['Consulta'],
      disclosure: 'fullRecord',
      allowedFields: [],
      anchorEntity: 'Consulta',
      scopeMode: 'own',
    },
  );
  const hops = [
    { relationshipId: 'appointmentRecord', from: 'Consulta', to: 'Atendimento', field: 'Consulta.recordId', required: true },
    { relationshipId: 'recordPatient', from: 'Atendimento', to: 'Paciente', field: 'Atendimento.patientId', required: true },
    { relationshipId: 'appointmentProfessional', from: 'Consulta', to: 'Profissional', field: 'Consulta.professionalId', required: true },
    { relationshipId: 'nameOnly', from: 'Consulta', to: 'Paciente', field: '', required: true },
  ];
  request.relationships = hops;
  const dailyPlan = request.scopePlans.find(item => item.grantId === 'profissionalAgendaDiaria');
  assert.ok(dailyPlan);
  dailyPlan.relationships = hops.map(item => ({
    relationshipId: item.relationshipId,
    from: item.from,
    to: item.to,
    field: item.field,
  }));
  dailyPlan.pending = 'ACCESS_ANCHOR';

  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const scope = build.emit.find(item => item.definition.artifactType === 'accessScope');
  assert.ok(scope);
  const grants = (scope.definition.data as { grants: SerializedGrant[] }).grants;
  const organization = grants.find(item => item.grantId === 'organizacaoConsulta');
  const own = grants.find(item => item.grantId === 'propriaConsulta');
  assert.ok(organization && own);
  assert.deepEqual(organization.entityRefs, own.entityRefs);
  assert.equal(organization.disclosure, own.disclosure);
  assert.equal(organization.scopeMode, 'organization');
  assert.equal(own.scopeMode, 'own');
  assert.equal(organization.session, 'verified');
  assert.equal(own.session, 'verified');
  assert.deepEqual(organization.path, [{ entityId: 'Consulta', steps: [], pending: '' }]);
  assert.equal(organization.scopeMode, 'organization');
  assert.equal(JSON.stringify(own).includes('actorId'), false);
  assert.notDeepEqual(
    { mode: organization.scopeMode, path: organization.path, pending: organization.pending },
    { mode: own.scopeMode, path: own.path, pending: own.pending },
  );

  const daily = grants.find(item => item.grantId === 'profissionalAgendaDiaria');
  assert.equal(daily?.anchorEntity, 'Paciente');
  assert.equal(daily?.scopeMode, 'own');
  assert.equal(daily?.pending, 'ACCESS_ANCHOR');
  assert.deepEqual(hopIds(daily?.path), ['appointmentRecord', 'recordPatient']);
  assert.equal(daily?.path.some(entry => entry.steps.some(step => step.relationshipId === 'nameOnly')), false);
  assert.equal(daily?.path.some(entry => entry.steps.some(step => step.field === 'actorId' || step.field === 'sessionId')), false);

  const units = [...build.emit.map(policyUnit), ...controllers.emit.map(policyUnit)];
  const reconstructed = reconstructAccessPolicy(units);
  assert.deepEqual(reconstructed.issues, []);
  const policy = reconstructed.policies.find(item => item.route === 'agendaClinica.agenda.qryListConsulta' && item.grantId === 'profissionalAgendaDiaria');
  assert.deepEqual(hopIds(policy?.path), ['appointmentRecord', 'recordPatient']);
  assert.equal(policy?.scopeMode, 'own');
  assert.equal(policy?.pending, 'ACCESS_ANCHOR');
  assert.equal(policy?.session, 'verified');
  const reception = reconstructed.policies.find(item => item.route === 'agendaClinica.consultas.qryListConsulta');
  assert.equal(reception?.grantId, 'recepcionistaAgendaConsultas');
  assert.equal(reception?.scopeMode, 'organization');
  assert.notDeepEqual(policy?.path, reception?.path);

  const scopeUnit = policyUnit(scope);
  const dropped = reconstructAccessPolicy([
    scopeUnit,
    {
      defPath: policyUnit(controllers.emit[0]).defPath,
      artifactType: 'httpController',
      data: policyUnit(controllers.emit[0]).data,
      dependencies: [],
    },
  ]);
  assert.equal(dropped.issues.some(item => item.code === 'POLICY_UNBOUND'), true);
  assert.equal(dropped.policies.length, 0);
});

void test('a connection caller grant with no entity is a complete policy and a normal actor still needs one', () => {
  const grant = (actorRef: string): Record<string, unknown> => ({
    grantId: 'cmCaller',
    actorRef,
    entityRefs: [],
    disclosure: 'fullRecord',
    allowedFields: [],
    anchorEntity: '',
    scopeMode: 'organization',
    session: 'verified',
    path: [],
    pending: '',
  });
  const units = (actorRef: string): D1PolicyUnit[] => [
    { defPath: 'l1/zzMod/scope/accessScope.defs.ts', artifactType: 'accessScope', data: { grants: [grant(actorRef)] }, dependencies: [] },
    {
      defPath: 'l1/zzMod/controllers/page.defs.ts',
      artifactType: 'httpController',
      data: { pageId: 'page', handlers: [{ route: 'zzMod.page.read', grantIds: ['cmCaller'] }] },
      dependencies: ['l1/zzMod/scope/accessScope.defs.ts'],
    },
  ];
  const technical = reconstructAccessPolicy(units('connection:cm'));
  assert.deepEqual(technical.issues, []);
  assert.equal(technical.policies.length, 1);
  assert.equal(technical.policies[0].actorRef, 'connection:cm');
  assert.deepEqual(technical.policies[0].entityRefs, []);
  const normal = reconstructAccessPolicy(units('profissional'));
  assert.equal(normal.policies.length, 0);
  assert.equal(normal.issues.some(item => item.code === 'POLICY_UNBOUND' && item.message.includes('is not a complete policy')), true, JSON.stringify(normal.issues));
});

void test('a receipt mismatch and a form identity do not emit', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = coreSupportRequest();
  const scopePath = `l1/${request.moduleName}/layer_2_application/scope/accessScope.defs.ts`;
  request.files = [{
    artifactType: 'accessScope',
    defPath: scopePath,
    action: 'update',
    contentHash: 'sha256:aaa',
    currentHash: 'sha256:bbb',
  }];
  const mismatched = buildD1Support(request);
  assert.equal(mismatched.ok, false);
  assert.equal(mismatched.emit.length, 0);
  assert.equal(mismatched.problems.some(item => item.code === 'RECEIPT_MISMATCH' && item.path === scopePath), true);

  const form = coreSupportRequest();
  form.formFields = ['actorId'];
  const formed = buildD1Support(form);
  assert.equal(formed.ok, false);
  assert.equal(formed.emit.length, 0);
  assert.equal(formed.problems.some(item => item.code === 'FORM_IDENTITY' && item.message.includes('actorId')), true);
  assert.equal(JSON.stringify(formed.emit).includes('actorId'), false);
});

void test('an inverted application edge is refused', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = coreSupportRequest();
  request.applicationEdges = [{
    id: pipelineId(request.project, request.moduleName, 'usecase', 'listConsulta'),
    type: 'usecase',
    dependsOn: [pipelineId(request.project, request.moduleName, 'repositoryRegistration', 'registerRepositories')],
  }];
  const build = buildD1Support(request);
  assert.equal(build.ok, false);
  assert.equal(build.emit.length, 0);
  assert.equal(build.problems.some(item => item.code === 'INVERTED_IMPORT'), true);
});

void test('removing one adapter keeps the shared registry', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = coreSupportRequest();
  request.adapters.push({
    portId: 'PacienteRepository',
    entityId: 'Paciente',
    tableId: 'paciente',
    artifactId: 'PacienteRepository',
    action: 'create',
    defPath: `l1/${request.moduleName}/layer_1_external/adapters/persistence/pacienteRepositoryAdapter.defs.ts`,
  });
  request.files = [{
    artifactType: 'repositoryRegistration',
    defPath: `l1/${request.moduleName}/layer_1_external/adapters/persistence/registerRepositories.defs.ts`,
    action: 'remove',
    contentHash: '',
    currentHash: '',
  }];
  const both = buildD1Support(request);
  assert.equal(both.ok, true, both.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.deepEqual(both.registry.map(item => item.portId), ['ConsultaRepository', 'PacienteRepository']);
  assert.equal(both.normalizations.some(item => item.code === 'REGISTRY_KEPT'), true);
  assert.equal(both.emit.some(item => item.definition.artifactType === 'repositoryRegistration'), true);

  request.adapters = request.adapters.map(adapter => adapter.portId === 'PacienteRepository' ? { ...adapter, action: 'remove' } : adapter);
  const one = buildD1Support(request);
  assert.deepEqual(one.registry.map(item => item.portId), ['ConsultaRepository']);
  assert.equal(one.emit.some(item => item.definition.artifactType === 'repositoryRegistration'), true);
  assert.deepEqual(supportFilesToRemove(one, request.files), []);

  request.adapters = [];
  const none = buildD1Support(request);
  assert.equal(none.emit.some(item => item.definition.artifactType === 'repositoryRegistration'), false);
  assert.deepEqual(supportFilesToRemove(none, request.files).map(file => file.artifactType), ['repositoryRegistration']);
});

void test('the frozen fixture plans consulta seeds and does not write rows', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = agendaSeedRequest();
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(build.llmCalls, 0);
  assert.equal(build.seedPlan.phase, 'plan');
  assert.equal(build.seedPlan.materialized, false);
  assert.equal(build.seedPlan.rowCount, 0);
  assert.equal(build.publication.later.map(item => item.artifactType).join(), '');
  const seeds = build.emit.find(item => item.definition.artifactType === 'persistenceSeeds');
  assert.ok(seeds);
  assert.equal(seeds.pipeline[0]?.defPath.endsWith('/seeds.defs.ts'), true);
  assert.equal(seeds.pipeline[0]?.outputPath.endsWith('/seeds.ts'), true);
  assert.equal((seeds.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/usecase/') || dep.includes('/repositoryRegistration/')), false);
  assert.equal((seeds.pipeline[0]?.dependsOn || []).some(dep => dep.endsWith('/table/consulta')), true);
  const data = seeds.definition.data as {
    phase: string;
    scenarios: Array<{ scenarioId: string; tableId: string; constraints: string[]; refs: Array<{ field: string; entityId: string }>; states: string[]; requires?: string[] }>;
    dependencies: Array<{ entityId: string; kind: string; seeded: boolean }>;
    datasets: Array<{ datasetId: string; owners: string[] }>;
  };
  assert.equal(data.phase, 'plan');
  assert.equal(JSON.stringify(data).includes('"rows"'), false);
  assert.deepEqual(data.scenarios.map(item => item.scenarioId), [
    'agendarConsulta', 'confirmarConsulta', 'consultarAgendaDiaria', 'registrarAtendimento', 'registrarFalta',
  ]);
  assert.equal(data.scenarios.every(item => item.tableId === 'consulta'), true);
  const schedule = data.scenarios.find(item => item.scenarioId === 'agendarConsulta');
  assert.ok(schedule);
  assert.equal(schedule.constraints.includes('uniqueKeys:professionalId+scheduledAt'), true);
  assert.equal(schedule.constraints.includes('ref:patientId:Paciente'), true);
  assert.equal(schedule.constraints.includes('ref:professionalId:Profissional'), true);
  assert.deepEqual(schedule.states, ['scheduled']);
  assert.deepEqual(schedule.refs.map(ref => ref.entityId), ['Paciente', 'Profissional']);
  const attended = data.scenarios.find(item => item.scenarioId === 'registrarAtendimento');
  assert.deepEqual(attended?.states, ['attended']);
  assert.deepEqual(attended?.requires, ['details.attendanceNote']);
  assert.equal(attended?.constraints.includes('noteRequired:details.attendanceNote:attended'), true);
  assert.equal(data.scenarios.find(item => item.scenarioId === 'consultarAgendaDiaria')?.states.length, 0);
  assert.deepEqual(data.datasets[0]?.owners, [
    'agendarConsulta', 'confirmarConsulta', 'consultarAgendaDiaria', 'registrarAtendimento', 'registrarFalta',
  ]);
  const roles = data.dependencies.filter(item => item.kind === 'mdm');
  assert.deepEqual(roles.map(item => item.entityId), ['ContatoPaciente', 'Paciente', 'Profissional', 'Recepcionista']);
  assert.equal(roles.every(item => item.seeded === false), true);
  assert.equal(data.dependencies.some(item => item.entityId === 'paciente' || item.entityId === 'recepcionista'), false);
  const status = build.enumerations.find(item => item.entityId === 'Consulta' && item.path === 'status');
  assert.equal(status?.consumed, true);
  assert.equal(build.enumerations.find(item => item.path === 'details.identification.subtype')?.consumed, false);
  assert.equal(build.normalizations.some(item => item.code === 'ENUMERATIONS_CONSUMED'), true);
  assert.equal(build.normalizations.some(item => item.code === 'ENUMERATIONS_NOT_CONSUMED'), true);
  assert.equal(JSON.stringify(build).includes('l5/'), false);
});

void test('a ref on a structured field without a column relationship is refused', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = agendaSeedRequest();
  request.seedRefs = [{ field: 'details.attendanceNote', relationshipId: 'appointmentPatient', entityId: 'Paciente' }];
  const build = buildD1Support(request);
  assert.equal(build.ok, false);
  assert.equal(build.emit.length, 0);
  assert.equal(build.seedPlan.phase, 'absent');
  assert.equal(build.seedPlan.materialized, false);
  assert.equal(build.problems.some(item => item.code === 'SEED_REF_UNRELATED' && item.path === 'details.attendanceNote'), true);
  assert.equal(JSON.stringify(build.emit).includes('details.attendanceNote'), false);
});

void test('a role tag is not an MDM entity id and an MDM table is not seeded', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = agendaSeedRequest();
  request.seedRefs = [{ field: 'patientId', relationshipId: 'appointmentPatient', entityId: 'paciente' }];
  const tagged = buildD1Support(request);
  assert.equal(tagged.ok, false);
  assert.equal(tagged.problems.some(item => item.code === 'SEED_ROLE_TAG' && item.path === 'paciente'), true);
  assert.equal(JSON.stringify(tagged.seedPlan).includes('paciente'), false);

  const mdm = agendaSeedRequest();
  mdm.tables.push({
    tableId: 'paciente',
    entityId: 'Paciente',
    action: 'create',
    defPath: `l1/${mdm.moduleName}/layer_1_external/adapters/persistence/paciente.defs.ts`,
    uniqueKeys: [],
  });
  const seeded = buildD1Support(mdm);
  assert.equal(seeded.ok, false);
  assert.equal(seeded.problems.some(item => item.code === 'SEED_MDM' && item.path === 'paciente'), true);
  assert.equal(seeded.emit.some(item => JSON.stringify(item).includes('paciente')), false);

  const foreign = agendaSeedRequest();
  foreign.models = foreign.models.map(model => model.entityId === 'Consulta' ? { ...model, namespace: 'mdmSeed' } : model);
  const namespaced = buildD1Support(foreign);
  assert.equal(namespaced.ok, false);
  assert.equal(namespaced.problems.some(item => item.code === 'SEED_NAMESPACE' && item.path === 'mdmSeed'), true);
  assert.equal(JSON.stringify(namespaced.emit).includes('mdmSeed'), false);
  assert.equal(JSON.stringify(namespaced.seedPlan).includes('mdmSeed'), false);
});

void test('maintenance does not reseed and one removed owner keeps the shared dataset', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const reset = agendaSeedRequest();
  reset.maintenance = { action: 'reseed', ownerId: '' };
  const refused = buildD1Support(reset);
  assert.equal(refused.ok, false);
  assert.equal(refused.emit.length, 0);
  assert.equal(refused.seedPlan.rowCount, 0);
  assert.equal(refused.problems.some(item => item.code === 'MAINTENANCE_RESEED'), true);

  const shared = agendaSeedRequest();
  shared.existingDatasets = [{
    datasetId: 'consulta',
    tableId: 'consulta',
    owners: ['agendarConsulta', 'registrarAtendimento'],
  }];
  shared.maintenance = { action: 'removeOwner', ownerId: 'registrarAtendimento' };
  const kept = buildD1Support(shared);
  assert.equal(kept.ok, true, kept.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(kept.normalizations.some(item => item.code === 'DATASET_KEPT'), true);
  const dataset = kept.seedPlan.datasets.find(item => item.datasetId === 'consulta');
  assert.ok(dataset);
  assert.equal(dataset.owners.includes('agendarConsulta'), true);
  assert.equal(dataset.owners.includes('registrarAtendimento'), false);
  assert.equal(kept.emit.some(item => item.definition.artifactType === 'persistenceSeeds'), true);
});

void test('the three clinic events stay linked and unbound, and the note payload is not invented', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = agendaSeedRequest();
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(build.effectPlan.phase, 'plan');
  assert.equal(build.effectPlan.executed, false);
  assert.equal(build.effectPlan.capability.bound, false);
  assert.equal(build.effectPlan.capability.requestContextPublish, false);
  assert.equal(build.effectPlan.capability.symbol, D1_MEASURED_PUBLISH.symbol);
  assert.equal(build.effectPlan.capability.path, D1_MEASURED_PUBLISH.path);
  assert.equal(build.effectPlan.capability.owner, 'RequestContext.data.pgQueue');
  const outbound = build.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  assert.ok(outbound);
  const data = outbound.definition.data as {
    events: Array<{ eventId: string; on: string; entityId: string; mechanism: string; consumer: string; payload?: string; mechanismRef?: string }>;
  };
  assert.deepEqual(data.events.map(item => item.eventId), ['atendimentoRegistrado', 'consultaConfirmada', 'faltaPacienteRegistrada']);
  assert.deepEqual(data.events.map(item => item.consumer), ['registrarAtendimento', 'confirmarConsulta', 'registrarFalta']);
  assert.deepEqual(data.events.map(item => item.on), ['Consulta.registrarAtendimento', 'Consulta.confirmarConsulta', 'Consulta.registrarFalta']);
  assert.equal(data.events.every(item => item.entityId === 'Consulta' && item.mechanism === '' && item.mechanismRef === undefined && item.payload === undefined), true);
  assert.equal(build.problems.filter(item => item.code === 'INTEGRATION_UNBOUND').length, 3);
  assert.equal(build.problems.some(item => item.code === 'PAYLOAD_UNDECLARED' && item.path === 'registrarAtendimento'), true);
  assert.equal(build.problems.some(item => item.code === 'PAYLOAD_UNDECLARED' && item.path !== 'registrarAtendimento'), false);
  assert.equal(JSON.stringify(outbound).includes('publishEvent'), false);
  assert.equal(JSON.stringify(outbound).includes('emitEvent'), false);
  assert.equal(JSON.stringify(outbound).includes('scheduler'), false);
  assert.equal(build.emit.some(item => item.definition.artifactType === 'httpController'), false);
  const depends = outbound.pipeline[0]?.dependsOn || [];
  assert.equal(depends.some(dep => dep.endsWith('/usecase/registrarAtendimento')), true);
  assert.equal(depends.some(dep => dep.includes('/repositoryRegistration/') || dep.includes('/httpController/')), false);
  assert.equal(existsSync(fileURLToPath(new URL('./prompt.md', import.meta.url))), false);
});

void test('an omitted event stops the step and a fictional publish name is refused', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const omitted = agendaSeedRequest();
  omitted.outbound = omitted.outbound.filter(event => event.eventId !== 'faltaPacienteRegistrada');
  const missing = buildD1Support(omitted);
  assert.equal(missing.ok, false);
  assert.equal(missing.emit.length, 0);
  assert.equal(missing.effectPlan.phase, 'absent');
  assert.equal(missing.problems.some(item => item.code === 'INTEGRATION_OMITTED' && item.path === 'faltaPacienteRegistrada'), true);

  const invented = agendaSeedRequest();
  invented.outbound = invented.outbound.map(event => event.eventId === 'consultaConfirmada' ? { ...event, mechanism: 'ctx.publishEvent' } : event);
  const refused = buildD1Support(invented);
  assert.equal(refused.ok, false);
  assert.equal(refused.emit.length, 0);
  assert.equal(refused.problems.some(item => item.code === 'FICTIONAL_API' && item.path === 'consultaConfirmada'), true);
  assert.equal(JSON.stringify(refused.emit).includes('publishEvent'), false);
});

void test('naming the measured MDM queue is not a module binding', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = agendaSeedRequest();
  request.outbound = request.outbound.map(event => event.eventId === 'consultaConfirmada'
    ? { ...event, mechanism: D1_MEASURED_PUBLISH.symbol }
    : event);
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(build.effectPlan.executed, false);
  assert.equal(build.effectPlan.capability.bound, false);
  assert.equal(build.problems.some(item => item.code === 'MECHANISM_INCOMPATIBLE' && item.path === 'consultaConfirmada'), true);
  assert.equal(build.problems.some(item => item.code === 'FICTIONAL_API'), false);
  assert.equal(build.problems.filter(item => item.code === 'INTEGRATION_UNBOUND').length, 2);
  const data = build.emit.find(item => item.definition.artifactType === 'integrationOutbound')?.definition.data as {
    events: Array<{ eventId: string; mechanism: string; mechanismRef?: string; consumer: string }>;
  };
  const confirmed = data.events.find(item => item.eventId === 'consultaConfirmada');
  assert.equal(confirmed?.mechanism, D1_MEASURED_PUBLISH.symbol);
  assert.equal(confirmed?.mechanismRef, D1_MEASURED_PUBLISH.path);
  assert.equal(confirmed?.consumer, 'confirmarConsulta');
  const others = data.events.filter(item => item.eventId !== 'consultaConfirmada');
  assert.equal(others.every(item => item.mechanism === '' && item.mechanismRef === undefined), true);
  assert.equal(build.emit.some(item => item.definition.artifactType === 'table'), false);
  assert.equal(JSON.stringify(build.emit).includes('publishEvent'), false);
});

void test('inbound and plugins stay operations and a missing pool item stays a gap', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const request = agendaSeedRequest();
  request.operations = [
    { id: 'lembrete', kind: 'plugin', operations: ['confirmarConsulta.ligar'], mechanism: '', consumer: 'confirmarConsulta', scheduled: false },
    { id: 'retorno', kind: 'inbound', operations: ['registrarFalta'], mechanism: '', consumer: 'registrarFalta', scheduled: false },
    { id: 'cobranca', kind: 'inbound', operations: ['cobrar'], mechanism: '', consumer: 'cobranca', scheduled: true },
  ];
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const data = build.emit.find(item => item.definition.artifactType === 'integrationOutbound')?.definition.data as {
    plugins: Array<{ pluginId: string; operations: string[] }>;
    inbound: Array<{ inboundId: string; operations: string[] }>;
    gaps: Array<{ itemId: string; kind: string; code: string }>;
    processes?: unknown;
  };
  assert.equal(data.processes, undefined);
  assert.deepEqual(data.plugins.map(item => item.pluginId), ['lembrete']);
  assert.deepEqual(data.inbound.map(item => item.inboundId), ['cobranca', 'retorno']);
  assert.deepEqual(data.gaps, [{ itemId: 'cobranca', kind: 'inbound', code: 'POOL_ABSENT' }]);
  assert.equal(build.problems.some(item => item.code === 'POOL_ABSENT' && item.path === 'cobranca'), true);
  assert.equal(build.problems.some(item => item.code === 'SCHEDULER_NOT_WRITTEN'), false);
  assert.equal(build.emit.some(item => item.definition.artifactType === 'httpController'), false);
  assert.equal(JSON.stringify(build.emit).includes('scheduler'), false);
  assert.equal(build.effectPlan.executed, false);
});

void test('inbound create and update follow writes and effect, not a name or transitionRef', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const pool = [
    usecase('qx7', 'Quark', 'create'),
    usecase('createQuark', 'Nope', 'archive'),
    usecase('flipZz', 'Quark', 'transition', 'flipZz'),
  ];
  const created = inboundOperation({
    id: 'alphaIn',
    kind: 'event',
    from: 'zeta',
    writes: ['Quark'],
    effect: 'create',
    mechanism: 'moduleBus',
    transitionRef: 'flipZz',
  }, pool);
  assert.deepEqual(created?.operations, ['qx7']);
  assert.equal(created?.consumer, 'qx7');
  assert.equal(created?.mechanism, '');

  const namedOnly = inboundOperation({ id: 'alphaIn', writes: ['Quark'], effect: 'create' }, [usecase('createQuark', 'Nope', 'archive')]);
  assert.deepEqual(namedOnly?.operations, []);
  assert.equal(namedOnly?.consumer, 'alphaIn');

  const absent = inboundOperation({ id: 'alphaIn', writes: ['Quark'], effect: 'create' }, []);
  assert.deepEqual(absent?.operations, []);

  const transition = inboundOperation({ id: 'betaIn', effect: 'transition', transitionRef: 'flipZz', writes: ['Quark'] }, pool);
  assert.deepEqual(transition?.operations, ['flipZz']);
  assert.equal(transition?.consumer, 'flipZz');
  assert.equal(transition?.mechanism, '');

  const present = agendaSeedRequest();
  present.outbound = [];
  present.selectedEventIds = [];
  present.usecaseIds = pool.map(item => item.usecaseId);
  present.operations = [created!];
  const withUsecase = buildD1Support(present);
  assert.equal(withUsecase.ok, true);
  const filled = withUsecase.emit.find(item => item.definition.artifactType === 'integrationOutbound')?.definition.data as {
    inbound: Array<{ inboundId: string; operations: string[]; mechanism: string; consumer: string }>;
    gaps?: Array<{ itemId: string; code: string }>;
  };
  assert.deepEqual(filled.inbound, [{ inboundId: 'alphaIn', operations: ['qx7'], mechanism: '', consumer: 'qx7' }]);
  assert.equal(filled.gaps, undefined);
  assert.equal(withUsecase.problems.some(item => item.code === 'POOL_ABSENT'), false);
  assert.equal(withUsecase.problems.some(item => item.code === 'INTEGRATION_UNBOUND' && item.path === 'alphaIn'), true);

  const missing = agendaSeedRequest();
  missing.outbound = [];
  missing.selectedEventIds = [];
  missing.usecaseIds = ['createQuark'];
  missing.operations = [absent!];
  const without = buildD1Support(missing);
  const gaps = without.emit.find(item => item.definition.artifactType === 'integrationOutbound')?.definition.data as {
    gaps: Array<{ itemId: string; kind: string; code: string }>;
  };
  assert.deepEqual(gaps.gaps, [{ itemId: 'alphaIn', kind: 'inbound', code: 'POOL_ABSENT' }]);
});

function connectionOp(partial: Partial<D1EffectOperation> & Pick<D1EffectOperation, 'connectionId' | 'operationId'>): D1EffectOperation {
  return {
    id: `${partial.connectionId}.${partial.operationId}`,
    kind: 'connection',
    operations: [],
    mechanism: '',
    consumer: partial.consumer ?? '',
    scheduled: false,
    catalogOps: partial.catalogOps,
    ...partial,
  };
}

function connectionRequest(operations: D1EffectOperation[]): D1SupportRequest {
  return {
    project: 102021,
    moduleName: 'inicio',
    grants: [],
    relationships: [],
    scopePlans: [],
    citedGrantIds: [],
    adapters: [],
    files: [],
    existingHelpers: [],
    applicationEdges: [],
    formFields: [],
    enumerations: [],
    tables: [],
    models: [],
    journeys: [],
    missingJourneys: [],
    roleTags: [],
    seedRefs: [],
    existingDatasets: [],
    maintenance: null,
    outbound: [],
    selectedEventIds: [],
    usecaseIds: ['registrarAtendimento'],
    transitionUsecases: [],
    operations,
    processes: [],
  };
}

void test('a catalog call becomes a connections row', async () => {
  const catalog = await catalogOperationsOf(readFileSync(path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../../../mls-102034/l2/shared/contracts/connections/cm.ts',
  ), 'utf8'));
  assert.ok(catalog);
  const request = connectionRequest([connectionOp({
    connectionId: 'cm',
    operationId: 'readAgent',
    consumer: 'registrarAtendimento',
    entityRefs: ['Agent'],
    effect: 'read',
    catalogOps: catalog,
  }), connectionOp({
    connectionId: 'cm',
    operationId: 'listAgents',
    consumer: 'registrarAtendimento',
    catalogOps: catalog,
  })]);
  const problems: D1SupportProblem[] = [];
  const { emit } = emitEffects(request, problems);
  assert.deepEqual(problems.filter(item => item.severity === 'error'), []);
  const data = emit.find(item => item.definition.artifactType === 'integrationOutbound')?.definition.data as {
    connections: Array<{ connectionId: string; operationId: string; consumer: string; entityRefs?: string[]; effect?: string }>;
  };
  assert.deepEqual(data.connections, [
    { connectionId: 'cm', operationId: 'listAgents', consumer: 'registrarAtendimento' },
    { connectionId: 'cm', operationId: 'readAgent', consumer: 'registrarAtendimento', entityRefs: ['Agent'], effect: 'read' },
  ]);
  assert.equal(problems.some(item => item.code === 'INTEGRATION_UNBOUND'), false);
});

void test('a call outside the catalog, a missing catalog and an unresolved consumer are diagnosed as reviews and left out (d1_396 s5)', async () => {
  const catalog = await catalogOperationsOf(readFileSync(path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../../../mls-102034/l2/shared/contracts/connections/cm.ts',
  ), 'utf8'));
  assert.ok(catalog);
  const request = connectionRequest([
    connectionOp({ connectionId: 'cm', operationId: 'notInCatalog', consumer: 'registrarAtendimento', catalogOps: catalog }),
    connectionOp({ connectionId: 'absent', operationId: 'readAgent', consumer: 'registrarAtendimento', catalogOps: null }),
    connectionOp({ connectionId: 'cm', operationId: 'simulateAgent', consumer: '', catalogOps: catalog }),
    connectionOp({ connectionId: 'cm', operationId: 'describe', consumer: 'registrarAtendimento', catalogOps: catalog }),
  ]);
  const problems: D1SupportProblem[] = [];
  const { emit } = emitEffects(request, problems);
  assert.equal(emit.some(item => item.definition.artifactType === 'integrationOutbound'), false);
  assert.equal(problems.some(item => item.code === 'OPERATION_NOT_IN_CATALOG'), true);
  assert.equal(problems.some(item => item.code === 'CONNECTION_CATALOG_MISSING'), true);
  assert.equal(problems.some(item => item.code === 'OPERATION_NOT_CALL'), true);
  assert.equal(problems.some(item => item.code === 'CONNECTION_CONSUMER_UNRESOLVED' && item.severity === 'review'), false);
  // d1_396 s5: none of them stops the step; each is a review in the report. A call that nothing consumes is still never silent (d1_195).
  assert.equal(problems.some(item => item.severity === 'error'), false, JSON.stringify(problems));
  for (const code of ['OPERATION_NOT_IN_CATALOG', 'CONNECTION_CATALOG_MISSING', 'OPERATION_NOT_CALL']) assert.equal(problems.find(item => item.code === code)?.severity, 'review');
  const noConsumer = problems.filter(item => item.code === 'EXTERNAL_CALL_WITHOUT_CONSUMER');
  assert.equal(noConsumer.length, 1, JSON.stringify(problems));
  assert.equal(noConsumer[0].severity, 'review');
  assert.equal(noConsumer[0].path, 'cm.simulateAgent');
});

const OTHER_CALL = [{ operationId: 'ping', direction: 'call' }];

function repoAdapter(moduleName: string): D1SupportRequest['adapters'][number] {
  return {
    portId: 'ItemRepository',
    entityId: 'Item',
    tableId: 'item',
    artifactId: 'ItemRepository',
    action: 'create',
    defPath: `l1/${moduleName}/layer_1_external/adapters/persistence/itemRepositoryAdapter.defs.ts`,
  };
}

void test('one connection adds one gateway row and the registry depends on outbound', async () => {
  const catalog = await catalogOperationsOf(readFileSync(path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../../../mls-102034/l2/shared/contracts/connections/cm.ts',
  ), 'utf8'));
  assert.ok(catalog);
  const request = connectionRequest([
    connectionOp({ connectionId: 'cm', operationId: 'readAgent', consumer: 'registrarAtendimento', catalogOps: catalog }),
    connectionOp({ connectionId: 'cm', operationId: 'listAgents', consumer: 'registrarAtendimento', catalogOps: catalog }),
  ]);
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const registration = build.emit.find(item => item.definition.artifactType === 'repositoryRegistration');
  const adapters = (registration?.definition.data as { adapters: Array<{ portId: string; adapterArtifactId: string }> }).adapters;
  assert.deepEqual(adapters, [{ portId: 'CmGateway', adapterArtifactId: 'outbound' }]);
  const outboundId = pipelineId(request.project, request.moduleName, 'integrationOutbound', 'outbound');
  const outboundFile = qualifyDefPath(request.project, `l1/${request.moduleName}/layer_1_external/adapters/integration/outbound.defs.ts`);
  assert.deepEqual(registration?.pipeline[0]?.dependsOn, [outboundId]);
  assert.deepEqual(registration?.pipeline[0]?.dependsFiles, [outboundFile]);
  assert.equal(registration?.definition.dependencies.includes(outboundFile), true);
  const outbound = build.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  assert.equal((outbound?.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/repositoryRegistration/')), false);
});

void test('two connections add two gateway rows', () => {
  const request = connectionRequest([
    connectionOp({ connectionId: 'cm', operationId: 'readAgent', consumer: 'registrarAtendimento', catalogOps: [{ operationId: 'readAgent', direction: 'call' }] }),
    connectionOp({ connectionId: 'beta', operationId: 'ping', consumer: 'registrarAtendimento', catalogOps: OTHER_CALL }),
  ]);
  const problems: D1SupportProblem[] = [];
  const registry = emitRegistry(request, problems, []);
  const adapters = (registry.emit[0]?.definition.data as { adapters: Array<{ portId: string; adapterArtifactId: string }> }).adapters;
  assert.deepEqual(adapters, [
    { portId: 'BetaGateway', adapterArtifactId: 'outbound' },
    { portId: 'CmGateway', adapterArtifactId: 'outbound' },
  ]);
  assert.equal(registry.emit[0]?.pipeline[0]?.dependsOn.length, 1);
});

void test('without an accepted connection the registry matches the repository-only registration', () => {
  const plain = connectionRequest([]);
  plain.adapters = [repoAdapter(plain.moduleName)];
  const refused = connectionRequest([
    connectionOp({ connectionId: 'cm', operationId: 'missing', consumer: 'registrarAtendimento', catalogOps: [{ operationId: 'readAgent', direction: 'call' }] }),
    connectionOp({ connectionId: 'cm', operationId: 'describe', consumer: 'registrarAtendimento', catalogOps: [{ operationId: 'describe', direction: 'serve' }] }),
  ]);
  refused.adapters = [repoAdapter(refused.moduleName)];
  const left = emitRegistry(plain, [], []);
  const right = emitRegistry(refused, [], []);
  assert.deepEqual(left, right);
  const adapters = (left.emit[0]?.definition.data as { adapters: Array<{ portId: string; adapterArtifactId: string }> }).adapters;
  assert.deepEqual(adapters, [{ portId: 'ItemRepository', adapterArtifactId: 'ItemRepository' }]);
  assert.equal((left.emit[0]?.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/integrationOutbound/')), false);
});

function usecase(usecaseId: string, entity: string, operation: string, transitionRef = ''): D1SelectedUsecase {
  return { usecaseId, entity, operation, ...(transitionRef ? { transitionRef } : {}), status: 'toCreate', existing: '', identity: usecaseId, routes: [] };
}

const FIXTURE_3F4F677 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../fixtures/agendaClinica-3f4f677');
const REL = /\n\s*\{\n\s*"relationshipId": "consultaProfissional",[\s\S]*?\n\s*\},/;

function dropProfissionalRelationship(rel: string, text: string): string {
  if (!rel.endsWith('/ontology/index.defs.ts') && !rel.endsWith('/drafts/controllers60.json')) return text;
  if (rel.endsWith('.json')) {
    const parsed = JSON.parse(text) as unknown;
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) {
        for (let index = node.length - 1; index >= 0; index -= 1) {
          const item = node[index] as { relationshipId?: string };
          if (item && item.relationshipId === 'consultaProfissional') node.splice(index, 1);
          else walk(node[index]);
        }
        return;
      }
      if (node && typeof node === 'object') {
        for (const value of Object.values(node)) walk(value);
      }
    };
    walk(parsed);
    return JSON.stringify(parsed);
  }
  return text.replace(REL, '');
}

function walkFixture(dir: string, prefix: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(abs).isDirectory()) out.push(...walkFixture(abs, rel));
    else out.push(rel);
  }
  return out;
}

function seedFixture(rewrite: (rel: string, text: string) => string): void {
  const host = installStudio(102047);
  for (const rel of walkFixture(FIXTURE_3F4F677, '')) {
    const logical = fixtureLogicalRel(rel);
    const info = fileInfoFromDisplay(102047, logical);
    if (!info) continue;
    seed(host, info, rewrite(logical, readFileSync(path.join(FIXTURE_3F4F677, rel), 'utf8')), 'frozen');
  }
  assert.ok(host.files[fileKey({ project: 102047, level: 1, folder: 'agendaClinica/pipeline/agentDefsL1', shortName: 'input', extension: '.json' })]);
}

function entryOf(grants: SerializedGrant[], grantId: string, entityId: string): SerializedGrant['path'][number] | undefined {
  return grants.find(item => item.grantId === grantId)?.path.find(item => item.entityId === entityId);
}

/** p1_12 testSupport for the frozen module, as the planner derives it (plan20 testSupport.test). */
const FROZEN_TEST_SUPPORT = [
  { id: 'data:Consulta', actorRefs: ['profissional', 'recepcionista'], entityRefs: ['Consulta', 'Paciente', 'Profissional'], sourceRefs: ['ontology:Consulta/lifecycleStates/scheduled'], status: 'toCreate', owner: 'L1', executorRef: '', cleanupRef: '', gap: 'FIXTURE_EXECUTOR_UNREFERENCED: no executor' },
  { id: 'identity:profissional', actorRefs: ['profissional'], entityRefs: ['Profissional'], sourceRefs: ['access:actors/profissional'], status: 'toCreate', owner: 'runtime', executorRef: '', cleanupRef: '', gap: 'RUNTIME_TEST_IDENTITY_UNREFERENCED: no runtime API' },
  { id: 'mdm:Paciente', actorRefs: ['recepcionista'], entityRefs: ['Paciente'], sourceRefs: ['ontology:Consulta/relationships'], status: 'toCreate', owner: 'runtime', executorRef: '', cleanupRef: '', gap: 'RUNTIME_MDM_FIXTURE_UNREFERENCED: no runtime API' },
];

void test('m1_28: a v1.2 backend puts the certification fixture on the seeds def; v1.1 leaves the def as it was', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  const seedsOf = async () => {
    const built = await assembleD1Support(102047, 'agendaClinica');
    assert.equal('build' in built, true, 'refusal' in built ? built.refusal : '');
    if (!('build' in built)) throw new Error('refused');
    return built.build.emit.find(item => item.definition.artifactType === 'persistenceSeeds')?.definition.data as Record<string, unknown> | undefined;
  };
  seedFixture((_rel, text) => text);
  const plain = await seedsOf();
  assert.ok(plain);
  assert.equal('fixture' in plain, false);

  const backendPath = 'l4/agendaClinica/pool/l2/web/backend.json';
  const original = readFileSync(path.join(FIXTURE_3F4F677, backendPath), 'utf8');
  const upgraded = JSON.stringify({ ...JSON.parse(original) as Record<string, unknown>, schemaVersion: '2026-09-21-p1-backend-v1.2', testSupport: FROZEN_TEST_SUPPORT }, null, 2);
  const digest = await sha256Text(upgraded);
  const bytes = new TextEncoder().encode(upgraded).length;
  seedFixture((rel, text) => {
    if (rel === backendPath) return upgraded;
    if (!rel.endsWith('pipeline/agentDefsL1/input.json')) return text;
    const snapshot = JSON.parse(text) as { sources: Array<{ path: string; sha256: string; bytes: number; schemaVersion: string }> };
    for (const source of snapshot.sources) {
      if (source.path !== backendPath) continue;
      Object.assign(source, { sha256: digest, bytes, schemaVersion: '2026-09-21-p1-backend-v1.2' });
    }
    return JSON.stringify(snapshot);
  });
  const withFixture = await seedsOf();
  assert.ok(withFixture);
  const fixture = readFixturePlan(withFixture.fixture);
  assert.equal('issues' in fixture, false, JSON.stringify(fixture));
  if ('issues' in fixture) return;
  assert.deepEqual(fixture.datasets.map(item => [item.supportId, item.tableId, item.dependsOn]), [['data:Consulta', 'consulta', []]]);
  assert.deepEqual(fixture.runtime.map(item => [item.supportId, item.kind, item.entityId]), [['identity:profissional', 'identity', 'Profissional'], ['mdm:Paciente', 'mdm', 'Paciente']]);
  // Everything else on the def is byte-identical to the v1.1 output.
  const { fixture: _dropped, ...rest } = withFixture;
  assert.equal(JSON.stringify(rest), JSON.stringify(plain));
  assert.deepEqual(seedScenarioIssues(withFixture), []);

  // Backend bytes changed after input20: no fixture, and a review names the file.
  seedFixture((rel, text) => rel === backendPath ? upgraded : text);
  const stale = await assembleD1Support(102047, 'agendaClinica');
  assert.equal('build' in stale, true);
  if (!('build' in stale)) return;
  const seeds = stale.build.emit.find(item => item.definition.artifactType === 'persistenceSeeds')?.definition.data as Record<string, unknown> | undefined;
  assert.equal(seeds && 'fixture' in seeds, false);
  const unread = stale.build.problems.find(item => item.code === 'TEST_SUPPORT_UNREAD');
  assert.equal(unread?.severity, 'review');
  assert.match(unread?.message ?? '', new RegExp(`^${backendPath.replace(/[.]/g, '\\.')} changed after input20`));
});

void test('3f4f677 keeps a path per entity and a removed relationship leaves only that entity pending', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, async () => {
  seedFixture((_rel, text) => text);
  const built = await assembleD1Support(102047, 'agendaClinica');
  assert.equal('build' in built, true, 'refusal' in built ? built.refusal : '');
  if (!('build' in built)) return;
  const scope = built.build.emit.find(item => item.definition.artifactType === 'accessScope');
  const grants = (scope?.definition.data as { grants: SerializedGrant[] }).grants;
  const consulta = entryOf(grants, 'profissionalAgendaPropria', 'Consulta');
  const profissional = entryOf(grants, 'profissionalAgendaPropria', 'Profissional');
  assert.deepEqual(consulta?.steps.map(step => step.field), ['Consulta.profissionalId']);
  assert.equal(consulta?.pending, '');
  assert.deepEqual(profissional?.steps, []);
  assert.equal(profissional?.pending, '');
  const organization = grants.find(item => item.grantId === 'recepcionistaGestaoAgenda');
  assert.equal(organization?.scopeMode, 'organization');
  assert.equal(organization?.pending, '');
  assert.equal(organization?.path.every(item => item.steps.length === 0 && item.pending === ''), true);

  seedFixture(dropProfissionalRelationship);
  const stripped = await assembleD1Support(102047, 'agendaClinica');
  assert.equal('build' in stripped, true, 'refusal' in stripped ? stripped.refusal : '');
  if (!('build' in stripped)) return;
  const again = (stripped.build.emit.find(item => item.definition.artifactType === 'accessScope')?.definition.data as { grants: SerializedGrant[] }).grants;
  const pending = entryOf(again, 'profissionalAgendaPropria', 'Consulta');
  const anchor = entryOf(again, 'profissionalAgendaPropria', 'Profissional');
  assert.deepEqual(pending?.steps, []);
  assert.equal(pending?.pending, 'ANCHOR_UNRESOLVED');
  assert.deepEqual(anchor?.steps, []);
  assert.equal(anchor?.pending, '');
  const still = again.find(item => item.grantId === 'recepcionistaGestaoAgenda');
  assert.equal(still?.scopeMode, 'organization');
  assert.equal(still?.pending, '');

  seedFixture((rel, text) => rel.endsWith('/ontology/index.defs.ts') || rel.endsWith('/access.defs.ts') || rel.endsWith('/drafts/controllers60.json')
    ? text.replaceAll('"Consulta"', '"Visita"').replaceAll('"Profissional"', '"Marcador"').replaceAll('Consulta.profissionalId', 'Visita.marcadorId')
    : text);
  const renamed = await assembleD1Support(102047, 'agendaClinica');
  assert.equal('build' in renamed, true, 'refusal' in renamed ? renamed.refusal : '');
  if (!('build' in renamed)) return;
  const moved = (renamed.build.emit.find(item => item.definition.artifactType === 'accessScope')?.definition.data as { grants: SerializedGrant[] }).grants;
  const visita = entryOf(moved, 'profissionalAgendaPropria', 'Visita');
  const marcador = entryOf(moved, 'profissionalAgendaPropria', 'Marcador');
  assert.deepEqual(visita?.steps.map(step => step.field), ['Visita.marcadorId']);
  assert.deepEqual(marcador?.steps, []);
  assert.equal(marcador?.pending, '');
});

function policyUnit(part: D1SupportEmit): D1PolicyUnit {
  return {
    defPath: part.pipeline[0]?.defPath || '',
    artifactType: part.definition.artifactType,
    data: part.definition.data,
    dependencies: part.pipeline[0]?.dependsFiles || [],
  };
}

function effectsRequest(): D1SupportRequest {
  return {
    project: 102047, moduleName: 'zzMod', grants: [], relationships: [], scopePlans: [], citedGrantIds: [], adapters: [],
    files: [], existingHelpers: [], applicationEdges: [], formFields: [], enumerations: [], tables: [], models: [],
    journeys: [], missingJourneys: [], roleTags: [], seedRefs: [], existingDatasets: [], maintenance: null,
    outbound: [], selectedEventIds: [], usecaseIds: [], transitionUsecases: [], operations: [], processes: [],
  };
}

void test('a manual process with a create journey writes occurrence, functions and a pool gap only on the unselected operation', () => {
  const request = effectsRequest();
  request.moduleName = 'tarefas';
  request.operationUsecases = [{ entity: 'Tarefa', operation: 'create', usecaseId: 'criarTarefaUc' }];
  request.transitionUsecases = [
    { entity: 'Tarefa', transitionRef: 'iniciar', usecaseId: 'iniciarUc' },
    { entity: 'Tarefa', transitionRef: 'aceitar', usecaseId: 'aceitarUc' },
  ];
  request.processes = [{
    processId: 'cicloTarefa',
    trigger: { kind: 'manual', actorRef: 'membroEquipe' },
    occurrence: 'Tarefa',
    functions: ['abrirOcorrenciaTarefa', 'avancarEtapaTarefa', 'reatribuirQuemAge', 'resolverQuemAgeAgora'],
    humanJourneys: ['executarTarefa', 'criarTarefa'],
    operations: [
      { operation: 'Tarefa.create', steps: ['journey:criarTarefa/preencherTarefa'], selected: true },
      { operation: 'Tarefa.iniciar', steps: ['journey:executarTarefa/iniciarTarefa'], selected: true },
      { operation: 'Tarefa.aceitar', steps: ['journey:revisarTarefa/aceitarTarefa'], selected: true },
      { operation: 'ItemChecklist.update', steps: ['journey:executarTarefa/marcarChecklist'], selected: false },
    ],
  }];
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(build.problems.some(item => item.severity === 'error'), false);
  const part = build.emit.find(item => item.definition.artifactType === 'workflowProcess');
  assert.equal(part?.definition.artifactId, 'cicloTarefa');
  assert.equal(part?.definition.status, 'pending');
  assert.equal(part?.pipeline[0]?.defPath, '_102047_/l1/tarefas/layer_2_application/workflows/cicloTarefa.defs.ts');
  const data = part?.definition.data as {
    processId: string;
    trigger: { kind: string; actorRef?: string };
    occurrence?: { entityId: string };
    functions: string[];
    operations: Array<{ operation: string; steps: string[] }>;
  };
  assert.equal(data.processId, 'cicloTarefa');
  assert.deepEqual(data.trigger, { kind: 'manual', actorRef: 'membroEquipe' });
  assert.deepEqual(data.occurrence, { entityId: 'Tarefa' });
  assert.deepEqual(data.functions, ['abrirOcorrenciaTarefa', 'avancarEtapaTarefa', 'reatribuirQuemAge', 'resolverQuemAgeAgora']);
  assert.deepEqual(data.operations, [
    { operation: 'Tarefa.create', steps: ['journey:criarTarefa/preencherTarefa'] },
    { operation: 'Tarefa.iniciar', steps: ['journey:executarTarefa/iniciarTarefa'] },
    { operation: 'Tarefa.aceitar', steps: ['journey:revisarTarefa/aceitarTarefa'] },
    { operation: 'ItemChecklist.update', steps: ['journey:executarTarefa/marcarChecklist'] },
  ]);
  const pool = build.problems.filter(item => item.code === 'POOL_ABSENT');
  assert.deepEqual(pool.map(item => item.path), ['ItemChecklist.update']);
  assert.equal(pool.every(item => item.severity === 'review'), true);
  assert.equal(build.problems.some(item => item.code === 'PROCESS_OCCURRENCE_UNDECLARED'), false);
  assert.deepEqual(part?.pipeline[0]?.dependsOn, [
    pipelineId(102047, 'tarefas', 'usecase', 'aceitarUc'),
    pipelineId(102047, 'tarefas', 'usecase', 'criarTarefaUc'),
    pipelineId(102047, 'tarefas', 'usecase', 'iniciarUc'),
  ]);
  assert.deepEqual(part?.definition.dependencies, [
    '_102047_/l1/tarefas/layer_2_application/usecases/aceitarUc.defs.ts',
    '_102047_/l1/tarefas/layer_2_application/usecases/criarTarefaUc.defs.ts',
    '_102047_/l1/tarefas/layer_2_application/usecases/iniciarUc.defs.ts',
    '_102047_/l4/tarefas/journeys/criarTarefa.defs.ts',
    '_102047_/l4/tarefas/journeys/executarTarefa.defs.ts',
    '_102047_/l4/tarefas/ontology/Tarefa.defs.ts',
    '_102047_/l4/tarefas/workflows.defs.ts',
  ]);
});

void test('a scheduled process with only an alert omits occurrence and stays pending', () => {
  const request = effectsRequest();
  request.processes = [{
    processId: 'avisoDiario',
    trigger: { kind: 'scheduled', schedule: '0 8 * * *' },
    occurrence: '',
    functions: ['gerarAvisosDiarios'],
    operations: [],
    humanJourneys: [],
  }];
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const part = build.emit.find(item => item.definition.artifactType === 'workflowProcess');
  assert.equal(part?.definition.status, 'pending');
  const data = part?.definition.data as { trigger: { kind: string; schedule?: string }; occurrence?: unknown; functions: string[] };
  assert.deepEqual(data.trigger, { kind: 'scheduled', schedule: '0 8 * * *' });
  assert.equal(data.occurrence, undefined);
  assert.deepEqual(data.functions, ['gerarAvisosDiarios']);
  assert.equal(build.problems.some(item => item.code === 'PROCESS_OCCURRENCE_UNDECLARED' && item.severity === 'review' && item.path === 'avisoDiario'), true);
  assert.equal(build.problems.some(item => item.code === 'SCHEDULER_NOT_WRITTEN'), false);
  assert.equal(build.problems.some(item => item.severity === 'error'), false);
});

// d1_418 s2: the function that opens the process is written by code from the resolve25 answer; no answer is a finding.
function openerRequest(plan: { opens?: { event: string; function: string }; opensUnanswered?: boolean }) {
  const request = effectsRequest();
  request.processes = [{
    processId: 'orderReview',
    trigger: { kind: 'event', event: 'Order.submit' },
    occurrence: '',
    functions: ['openOrderReview', 'advanceOrderReview'],
    operations: [],
    humanJourneys: [],
    ...plan,
  }];
  return buildD1Support(request);
}

void test('d1_418 s2: the def of a process carries opens when the receipt answered, and nothing else changes', () => {
  const build = openerRequest({ opens: { event: 'Order.submit', function: 'openOrderReview' } });
  assert.equal(build.problems.some(item => item.severity === 'error'), false, build.problems.map(item => item.message).join('; '));
  assert.equal(build.problems.some(item => item.code === 'PROCESS_OPENER_UNANSWERED'), false);
  const data = build.emit.find(item => item.definition.artifactType === 'workflowProcess')?.definition.data as { opens?: unknown; functions: string[] };
  assert.deepEqual(data.opens, { event: 'Order.submit', function: 'openOrderReview' });
  assert.deepEqual(data.functions, ['openOrderReview', 'advanceOrderReview']);
});

void test('d1_418 s2b: the def carries opens.input, and an opens without input is a finding', () => {
  const withInput = openerRequest({ opens: { event: 'Order.submit', function: 'openOrderReview', input: { id: 'Order.id', from: 'Order.stage' } } });
  const data = withInput.emit.find(item => item.definition.artifactType === 'workflowProcess')?.definition.data as { opens?: unknown };
  assert.deepEqual(data.opens, { event: 'Order.submit', function: 'openOrderReview', input: { id: 'Order.id', from: 'Order.stage' } });
  assert.equal(withInput.problems.some(item => item.code === 'PROCESS_OPENER_INPUT_UNDERIVED'), false);
  const without = openerRequest({ opens: { event: 'Order.submit', function: 'openOrderReview' } });
  const finding = without.problems.find(item => item.code === 'PROCESS_OPENER_INPUT_UNDERIVED');
  assert.equal(finding?.severity, 'review');
  assert.equal(finding?.path, 'orderReview');
});

void test('d1_418 s2: a process with an internal trigger and no answer has no opens and the report carries PROCESS_OPENER_UNANSWERED', () => {
  const build = openerRequest({ opensUnanswered: true });
  const finding = build.problems.find(item => item.code === 'PROCESS_OPENER_UNANSWERED');
  assert.equal(finding?.severity, 'review');
  assert.equal(finding?.path, 'orderReview');
  assert.equal(build.problems.some(item => item.severity === 'error'), false);
  const data = build.emit.find(item => item.definition.artifactType === 'workflowProcess')?.definition.data as Record<string, unknown>;
  assert.equal('opens' in data, false);
});

void test('d1_418 s2: a process of the other triggers has neither opens nor the finding', () => {
  const build = openerRequest({});
  assert.equal(build.problems.some(item => item.code === 'PROCESS_OPENER_UNANSWERED'), false);
  const data = build.emit.find(item => item.definition.artifactType === 'workflowProcess')?.definition.data as Record<string, unknown>;
  assert.equal('opens' in data, false);
});

void test('a module with a process and an event keeps only events on the outbound def', () => {
  const request = effectsRequest();
  request.usecaseIds = ['approveQx'];
  request.transitionUsecases = [{ entity: 'Qx', transitionRef: 'approve', usecaseId: 'approveQx' }];
  request.selectedEventIds = ['qxApproved'];
  request.outbound = [{ eventId: 'qxApproved', on: 'Qx.approve', mechanism: '', payloadDeclared: false }];
  request.processes = [{
    processId: 'ciclo',
    trigger: { kind: 'event', event: 'Qx.approve' },
    occurrence: 'Qx',
    functions: [],
    operations: [{ operation: 'Qx.approve', steps: ['task:aprovar'], selected: true }],
    humanJourneys: [],
  }];
  const build = buildD1Support(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const outbound = build.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  assert.equal(outbound?.pipeline[0]?.defPath, '_102047_/l1/zzMod/layer_1_external/adapters/integration/outbound.defs.ts');
  const data = outbound?.definition.data as { events: Array<{ eventId: string }>; processes?: unknown; gaps?: unknown };
  assert.deepEqual(data.events.map(item => item.eventId), ['qxApproved']);
  assert.equal(data.processes, undefined);
  assert.equal(data.gaps, undefined);
  assert.equal(Object.keys(data).includes('processes'), false);
  const process = build.emit.find(item => item.definition.artifactType === 'workflowProcess');
  assert.equal(process?.definition.artifactId, 'ciclo');
  assert.deepEqual((process?.definition.data as { occurrence: { entityId: string } }).occurrence, { entityId: 'Qx' });
});

void test('an outbound event binds the usecase of its entity transition, not a usecase named like the transition (t1_09 r3)', () => {
  const request = effectsRequest();
  request.usecaseIds = ['approveQx', 'approveZy'];
  request.transitionUsecases = [
    { entity: 'Qx', transitionRef: 'approve', usecaseId: 'approveQx' },
    { entity: 'Zy', transitionRef: 'approve', usecaseId: 'approveZy' },
  ];
  request.selectedEventIds = ['qxApproved', 'zyApproved'];
  request.outbound = [
    { eventId: 'qxApproved', on: 'Qx.approve', mechanism: '', payloadDeclared: false },
    { eventId: 'zyApproved', on: 'Zy.approve', mechanism: '', payloadDeclared: false },
  ];
  const problems: D1SupportProblem[] = [];
  const result = emitEffects(request, problems);
  assert.equal(problems.some(item => item.code === 'INTEGRATION_LINK'), false, JSON.stringify(problems));
  const outbound = result.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  const events = (outbound?.definition.data as { events: Array<{ eventId: string; consumer: string }> }).events;
  assert.deepEqual(events.map(item => `${item.eventId}:${item.consumer}`), ['qxApproved:approveQx', 'zyApproved:approveZy']);
  assert.deepEqual(outbound?.pipeline.flatMap(item => item.dependsOn), [
    pipelineId(request.project, request.moduleName, 'usecase', 'approveQx'),
    pipelineId(request.project, request.moduleName, 'usecase', 'approveZy'),
  ]);

  const unknown = effectsRequest();
  unknown.usecaseIds = ['approve'];
  unknown.transitionUsecases = [{ entity: 'Qx', transitionRef: 'approve', usecaseId: 'approve' }];
  unknown.selectedEventIds = ['zyApproved'];
  unknown.outbound = [{ eventId: 'zyApproved', on: 'Zy.approve', mechanism: '', payloadDeclared: false }];
  const unknownProblems: D1SupportProblem[] = [];
  emitEffects(unknown, unknownProblems);
  assert.equal(unknownProblems.some(item => item.code === 'INTEGRATION_LINK' && item.path === 'zyApproved'), true);

  const system = effectsRequest();
  system.models = [{
    entityId: 'Inscricao', storageTarget: 'local', kind: 'entity', namespace: '', fields: [],
    states: [], initialState: '', uniqueKeys: [], noteField: '',
    transitions: [{ transitionId: 'promover', to: 'confirmed', ruleRefs: [] }],
  }];
  system.selectedEventIds = ['inscricaoPromovida'];
  system.outbound = [{ eventId: 'inscricaoPromovida', on: 'Inscricao.promover', mechanism: '', payloadDeclared: false }];
  const systemProblems: D1SupportProblem[] = [];
  const kept = emitEffects(system, systemProblems);
  assert.equal(systemProblems.some(item => item.code === 'INTEGRATION_LINK'), false, JSON.stringify(systemProblems));
  assert.equal(systemProblems.some(item => item.code === 'EVENT_WITHOUT_USECASE' && item.severity === 'review'), true);
  const keptOutbound = kept.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  const keptEvents = (keptOutbound?.definition.data as { events: Array<{ consumer: string }> }).events;
  assert.deepEqual(keptEvents.map(item => item.consumer), ['Inscricao.promover']);
  const depends = keptOutbound?.pipeline.flatMap(item => item.dependsFiles) || [];
  assert.equal(depends.some(item => item.includes('promover.defs.ts')), false);
  assert.deepEqual(keptOutbound?.pipeline.flatMap(item => item.dependsOn), []);

  const missing = effectsRequest();
  missing.models = [{
    entityId: 'Inscricao', storageTarget: 'local', kind: 'entity', namespace: '', fields: [],
    states: [], initialState: '', uniqueKeys: [], noteField: '', transitions: [],
  }];
  missing.selectedEventIds = ['inscricaoPromovida'];
  missing.outbound = [{ eventId: 'inscricaoPromovida', on: 'Inscricao.promover', mechanism: '', payloadDeclared: false }];
  const missingProblems: D1SupportProblem[] = [];
  emitEffects(missing, missingProblems);
  assert.equal(missingProblems.some(item => item.code === 'INTEGRATION_LINK' && item.path === 'inscricaoPromovida'), true);
});

void test('an outbound event on an entity operation binds that usecase, or keeps the operation name', () => {
  const model = {
    entityId: 'X', storageTarget: 'local' as const, kind: 'entity' as const, namespace: '', fields: [],
    states: [], initialState: '', uniqueKeys: [], noteField: '', transitions: [],
  };

  const linked = effectsRequest();
  linked.models = [model];
  linked.usecaseIds = ['createX'];
  linked.operationUsecases = [{ entity: 'X', operation: 'create', usecaseId: 'createX' }];
  linked.selectedEventIds = ['xCreated'];
  linked.outbound = [{ eventId: 'xCreated', on: 'X.create', mechanism: '', payloadDeclared: false }];
  const linkedProblems: D1SupportProblem[] = [];
  const linkedResult = emitEffects(linked, linkedProblems);
  assert.equal(linkedProblems.some(item => item.severity === 'error'), false, JSON.stringify(linkedProblems));
  const linkedOutbound = linkedResult.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  const linkedEvents = (linkedOutbound?.definition.data as { events: Array<{ consumer: string }> }).events;
  assert.deepEqual(linkedEvents.map(item => item.consumer), ['createX']);
  const linkedDepends = linkedOutbound?.pipeline.flatMap(item => item.dependsFiles) || [];
  assert.equal(linkedDepends.some(item => item.includes('usecases/createX.defs.ts')), true);

  const absent = effectsRequest();
  absent.models = [model];
  absent.selectedEventIds = ['xCreated'];
  absent.outbound = [{ eventId: 'xCreated', on: 'X.create', mechanism: '', payloadDeclared: false }];
  const absentProblems: D1SupportProblem[] = [];
  const absentResult = emitEffects(absent, absentProblems);
  assert.equal(absentProblems.some(item => item.code === 'INTEGRATION_LINK'), false, JSON.stringify(absentProblems));
  assert.equal(absentProblems.some(item => item.code === 'EVENT_WITHOUT_USECASE' && item.severity === 'review'), true);
  const absentOutbound = absentResult.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  const absentEvents = (absentOutbound?.definition.data as { events: Array<{ consumer: string }> }).events;
  assert.deepEqual(absentEvents.map(item => item.consumer), ['X.create']);
  const absentDepends = absentOutbound?.pipeline.flatMap(item => item.dependsFiles) || [];
  assert.equal(absentDepends.some(item => item.includes('.defs.ts')), false);
  assert.deepEqual(absentOutbound?.pipeline.flatMap(item => item.dependsOn), []);

  const unknown = effectsRequest();
  unknown.models = [model];
  unknown.selectedEventIds = ['xFoo'];
  unknown.outbound = [{ eventId: 'xFoo', on: 'X.foo', mechanism: '', payloadDeclared: false }];
  const unknownProblems: D1SupportProblem[] = [];
  emitEffects(unknown, unknownProblems);
  assert.equal(unknownProblems.some(item => item.code === 'INTEGRATION_LINK' && item.path === 'xFoo'), true);

  const ambiguous = effectsRequest();
  ambiguous.models = [model];
  ambiguous.usecaseIds = ['createX', 'createXAgain'];
  ambiguous.operationUsecases = [
    { entity: 'X', operation: 'create', usecaseId: 'createX' },
    { entity: 'X', operation: 'create', usecaseId: 'createXAgain' },
  ];
  ambiguous.selectedEventIds = ['xCreated'];
  ambiguous.outbound = [{ eventId: 'xCreated', on: 'X.create', mechanism: '', payloadDeclared: false }];
  const ambiguousProblems: D1SupportProblem[] = [];
  emitEffects(ambiguous, ambiguousProblems);
  assert.equal(ambiguousProblems.some(item => item.code === 'INTEGRATION_LINK' && item.path === 'xCreated'), true);
});

void test('a local table outside every journey owns its dataset by a token scenario id (t1_09 r3)', () => {
  const request = effectsRequest();
  request.tables = [{ tableId: 'qxRow', entityId: 'Qx', action: 'create', defPath: 'l1/zzMod/layer_3_infra/tables/qxRow.defs.ts', uniqueKeys: [] }];
  request.models = [{
    entityId: 'Qx', storageTarget: 'local', kind: 'entity', namespace: '', fields: [{ name: 'id', type: 'string' }],
    states: [], initialState: '', uniqueKeys: [], transitions: [], noteField: '',
  }];
  const problems: D1SupportProblem[] = [];
  const seeds = emitSeeds(request, problems, []);
  assert.equal(problems.some(item => item.code === 'DEFINITION'), false, JSON.stringify(problems));
  const data = seeds.emit[0]?.definition.data as { datasets: Array<{ owners: string[] }>; scenarios: Array<{ scenarioId: string }> };
  assert.equal(data.datasets.length, 1);
  assert.deepEqual(data.datasets[0]?.owners, data.scenarios.map(item => item.scenarioId));
  for (const owner of data.datasets[0]?.owners || []) assert.match(owner, /^[A-Za-z][A-Za-z0-9_]*$/);
});

void test('a column that points at an external entity is not a seed ref and not a role tag', () => {
  const seedsFor = (target: 'external' | 'local') => {
    const request = effectsRequest();
    request.tables = [{ tableId: 'qxRow', entityId: 'Qx', action: 'create', defPath: 'l1/zzMod/layer_3_infra/tables/qxRow.defs.ts', uniqueKeys: [] }];
    request.models = [
      {
        entityId: 'Qx', storageTarget: 'local', kind: 'entity', namespace: '', fields: [{ name: 'id', type: 'string' }, { name: 'zyId', type: 'string' }],
        states: [], initialState: '', uniqueKeys: [], transitions: [], noteField: '',
      },
      {
        entityId: 'Zy', storageTarget: target, kind: 'entity', namespace: '', fields: [{ name: 'id', type: 'string' }],
        states: [], initialState: '', uniqueKeys: [], transitions: [], noteField: '',
      },
    ];
    request.relationships = [{ relationshipId: 'qxZy', from: 'Qx', to: 'Zy', field: 'Qx.zyId', required: true }];
    const problems: D1SupportProblem[] = [];
    const seeds = emitSeeds(request, problems, []);
    return { problems, text: JSON.stringify(seeds.emit.map(item => item.definition.data)) };
  };
  const external = seedsFor('external');
  assert.equal(external.problems.some(item => item.code === 'SEED_ROLE_TAG'), false, JSON.stringify(external.problems));
  assert.equal(external.problems.some(item => item.severity === 'error'), false, JSON.stringify(external.problems));
  assert.notEqual(external.text, '[]');
  assert.equal(external.text.includes('zyId'), false);
  assert.equal(external.text.includes('qxZy'), false);

  const local = seedsFor('local');
  assert.equal(local.text.includes('qxZy'), true);
});

void test('d1_440 s1b: the table of the occurrence of a process has no scenario; the plan names it with the process; the other tables keep theirs', () => {
  const seedsFor = (occurrence: string) => {
    const request = effectsRequest();
    request.tables = [
      { tableId: 'qxRow', entityId: 'Qx', action: 'create', defPath: 'l1/zzMod/layer_3_infra/tables/qxRow.defs.ts', uniqueKeys: [] },
      { tableId: 'wvRow', entityId: 'Wv', action: 'create', defPath: 'l1/zzMod/layer_3_infra/tables/wvRow.defs.ts', uniqueKeys: [] },
    ];
    request.models = ['Qx', 'Wv'].map(entityId => ({
      entityId, storageTarget: 'local' as const, kind: 'entity' as const, namespace: '', fields: [{ name: 'id', type: 'string' }],
      states: [], initialState: '', uniqueKeys: [], transitions: [], noteField: '',
    }));
    request.processes = [{ processId: 'flowQx', trigger: { kind: 'manual' }, occurrence, functions: [], operations: [], humanJourneys: [] }];
    const problems: D1SupportProblem[] = [];
    const seeds = emitSeeds(request, problems, []);
    const data = seeds.emit[0]?.definition.data as { scenarios: Array<{ tableId: string }> };
    return { problems, plan: seeds.plan, tables: (data?.scenarios || []).map(item => item.tableId) };
  };
  const withOccurrence = seedsFor('Qx');
  assert.deepEqual(withOccurrence.tables, ['wvRow']);
  assert.deepEqual(withOccurrence.plan.leftOut, [{ tableId: 'qxRow', entityId: 'Qx', processId: 'flowQx', scenarioIds: ['model_qxRow'] }]);
  const named = withOccurrence.problems.find(item => item.code === 'SEED_PROCESS_OCCURRENCE');
  assert.equal(named?.severity, 'review');
  assert.match(named?.message || '', /flowQx/u);
  assert.equal(withOccurrence.problems.some(item => item.severity === 'error'), false, JSON.stringify(withOccurrence.problems));
  // a process that names no occurrence leaves every table as before
  const without = seedsFor('');
  assert.deepEqual(without.tables, ['qxRow', 'wvRow']);
  assert.equal('leftOut' in without.plan, false);
  assert.equal(without.problems.some(item => item.code === 'SEED_PROCESS_OCCURRENCE'), false);
});

void test('d1_440 s1b: a module whose only table is the occurrence of a process keeps the seeds def when it has an actor (the people of the actors are born there), and has none otherwise', () => {
  const seedsFor = (actorIds: string[] | undefined) => {
    const request = effectsRequest();
    request.tables = [{ tableId: 'qxRow', entityId: 'Qx', action: 'create', defPath: 'l1/zzMod/layer_3_infra/tables/qxRow.defs.ts', uniqueKeys: [] }];
    request.models = [{
      entityId: 'Qx', storageTarget: 'local', kind: 'entity', namespace: '', fields: [{ name: 'id', type: 'string' }],
      states: [], initialState: '', uniqueKeys: [], transitions: [], noteField: '',
    }];
    request.processes = [{ processId: 'flowQx', trigger: { kind: 'manual' }, occurrence: 'Qx', functions: [], operations: [], humanJourneys: [] }];
    if (actorIds) request.actorIds = actorIds;
    const problems: D1SupportProblem[] = [];
    const seeds = emitSeeds(request, problems, []);
    return { problems, seeds };
  };
  const withActor = seedsFor(['someActor']);
  assert.equal(withActor.problems.some(item => item.severity === 'error'), false, JSON.stringify(withActor.problems));
  assert.equal(withActor.seeds.emit.length, 1);
  const data = withActor.seeds.emit[0]?.definition.data as { scenarios: unknown[]; datasets: unknown[] };
  assert.deepEqual([data.scenarios, data.datasets], [[], []]);
  assert.equal(withActor.seeds.plan.leftOut?.length, 1);
  const without = seedsFor(undefined);
  assert.equal(without.seeds.emit.length, 0);
  assert.equal(without.seeds.plan.leftOut?.length, 1);
});

void test('an inbound transition binds the usecase of its entity transitionRef (t1_09 r3)', () => {
  const pool = [
    usecase('approveQx', 'Qx', 'transition', 'approve'),
    usecase('approveZy', 'Zy', 'transition', 'approve'),
    usecase('approve', 'Wv', 'create'),
  ];
  const inbound = inboundOperation({ id: 'zyIn', effect: 'transition', transitionRef: 'approve', writes: ['Zy'] }, pool);
  assert.deepEqual(inbound?.operations, ['approveZy']);
  assert.equal(inbound?.consumer, 'approveZy');

  const absent = inboundOperation({ id: 'wvIn', effect: 'transition', transitionRef: 'approve', writes: ['Wv'] }, pool);
  assert.deepEqual(absent?.operations, ['Wv.approve']);
  assert.equal(absent?.consumer, 'wvIn');
  const request = effectsRequest();
  request.usecaseIds = pool.map(item => item.usecaseId);
  request.operations = [absent!];
  const problems: D1SupportProblem[] = [];
  emitEffects(request, problems);
  assert.equal(problems.some(item => item.code === 'POOL_ABSENT' && item.path === 'wvIn'), true);
});

void test('a support receipt matches the identity hash of the bytes on disk', async () => {
  const project = 102066;
  const moduleName = 'zzReceipt';
  const logical = `l1/${moduleName}/layer_1_external/adapters/persistence/registerRepositories.defs.ts`;
  const rendered = renderDefinition({
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'repositoryRegistration',
    artifactId: 'registerRepositories',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      registrationId: 'registerRepositories',
      adapters: [{ portId: 'ItemRepository', adapterArtifactId: 'ItemRepositoryAdapter' }],
    },
  }, `_${project}_/${logical}`);
  assert.equal('source' in rendered, true, 'issues' in rendered ? rendered.issues.join('; ') : '');
  if (!('source' in rendered)) return;
  const host = installStudio(project);
  const info = fileInfoFromDisplay(project, logical);
  assert.ok(info);
  seed(host, info, rendered.source);
  const contentHash = await sourceIdentityHash(rendered.source);
  const snapshot = {
    schemaVersion: D1_INPUT_VERSION,
    project,
    moduleName,
    device: 'web' as const,
    plannerRun: null,
    sources: [],
    selection: { pages: [], requests: [], usecases: [], ports: [], tables: [], entities: [], outbound: [] },
    files: [{
      id: 'registerRepositories',
      artifactType: 'repositoryRegistration',
      defPath: logical,
      action: 'preserve',
      identity: 'registerRepositories',
      ownerRefs: [],
      dependsOn: [],
      contentHash,
    }],
    removed: [],
    problems: [],
    consumersReleased: true,
    snapshotHash: 'sha256:test',
  };
  await writeJson(inputFile(project, moduleName), snapshot);
  for (const [step, schemaVersion] of [
    ['controllers60', D1_CONTROLLER_VERSION],
    ['persistence40', D1_PERSISTENCE_VERSION],
    ['domain30', D1_DOMAIN_VERSION],
  ] as const) {
    await writeJson(draftFile(project, moduleName, step), { schemaVersion, project, moduleName });
  }
  const matched = await assembleD1Support(project, moduleName);
  assert.equal('build' in matched, true, 'refusal' in matched ? matched.refusal : '');
  if (!('build' in matched)) return;
  assert.equal(matched.files[0]?.currentHash, contentHash);
  assert.equal(matched.build.problems.some(item => item.code === 'RECEIPT_MISMATCH'), false);

  const changed = rendered.source.replace('ItemRepository', 'ItemRepositoryB');
  seed(host, info, changed);
  const drifted = await assembleD1Support(project, moduleName);
  assert.equal('build' in drifted, true, 'refusal' in drifted ? drifted.refusal : '');
  if (!('build' in drifted)) return;
  assert.notEqual(await sourceIdentityHash(changed), contentHash);
  assert.equal(drifted.build.problems.some(item => item.code === 'RECEIPT_MISMATCH' && item.path === logical), true);
});

void test('d1_208: one externalConnection def per declared system, a copy of what the L4 says', () => {
  const request = connectionRequest([]);
  request.externalSystems = [{
    id: 'repoHost',
    title: 'Repository host',
    description: 'Where the code lives.',
    settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads the repository.', secret: true }],
    operations: [{ operationId: 'listChanges', direction: 'call', description: 'The latest changes.' }, { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' }],
  }];
  const problems: D1SupportProblem[] = [];
  const { emit } = emitExternalConnections(request, problems);
  assert.deepEqual(problems, []);
  assert.equal(emit.length, 1);
  const part = emit[0];
  assert.equal(part.definition.artifactType, 'externalConnection');
  assert.equal(part.definition.artifactId, 'repoHost');
  assert.equal(part.pipeline[0].defPath, qualifyDefPath(102021, 'l1/inicio/layer_1_external/connections/repoHost.defs.ts'));
  assert.equal(part.pipeline[0].outputPath.endsWith('/connections/repoHost.ts'), true);
  assert.deepEqual(part.definition.data, {
    systemId: 'repoHost',
    title: 'Repository host',
    description: 'Where the code lives.',
    settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads the repository.', secret: true }],
    operations: [{ operationId: 'listChanges', direction: 'call', description: 'The latest changes.' }, { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' }],
  });
  assert.equal('issues' in renderDefinition(part.definition, part.pipeline[0].defPath), false);
  // A module with no declared system writes none, and a def the inventory did not plan is not emitted.
  assert.deepEqual(emitExternalConnections(connectionRequest([]), []).emit, []);
  const unplanned = connectionRequest([]);
  unplanned.externalSystems = request.externalSystems;
  unplanned.files = [{ defPath: 'l1/inicio/layer_2_application/ports/xRepository.defs.ts', artifactType: 'repositoryPort', action: 'create' } as never];
  assert.deepEqual(emitExternalConnections(unplanned, []).emit, []);
});

void test('d1_208: a call of a system a sibling declares whose declaration is not generated is refused naming the module', () => {
  const request = connectionRequest([connectionOp({
    connectionId: 'zipLookup',
    operationId: 'findAddress',
    consumer: 'registrarAtendimento',
    catalogOps: [{ operationId: 'findAddress', direction: 'call' }],
    catalogProblem: { code: 'SIBLING_DECLARATION_MISSING', detail: 'Generate module integrations first.' },
  })]);
  const problems: D1SupportProblem[] = [];
  const { emit } = emitEffects(request, problems);
  assert.equal(emit.some(item => item.definition.artifactType === 'integrationOutbound'), false);
  const found = problems.filter(item => item.code === 'SIBLING_DECLARATION_MISSING');
  assert.equal(found.length, 1);
  assert.match(found[0].message, /integrations/u);
  assert.equal(problems.some(item => item.code === 'CONNECTION_CATALOG_MISSING'), false);
});

void test('d1_208: the catalog of a call resolves on the platform, in this module and in a sibling; a sibling needs its declaration', async () => {
  const project = 102047;
  const host = installStudio(project);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
  const info = (display: string, projectId = project) => fileInfoFromDisplay(projectId, display)!;
  const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../helpers/connections/fixtures');
  const recorded = (name: string) => readFileSync(path.join(fixtures, `${name}.integration.recorded.txt`), 'utf8');
  seed(host, info('l2/shared/contracts/connections/cm.ts', 102034), readFileSync(path.join(root, 'mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8'));
  seed(host, info('l4/organization/registry.defs.ts'), 'export const solutionRegistry = {"modules":[{"moduleName":"codeReview"},{"moduleName":"customers"},{"moduleName":"integrations"}]} as const;');
  seed(host, info('l4/integrations/integration.defs.ts'), recorded('integrationModule'));
  const own = parseSource(recorded('repoInsideModule'), 'defs');
  const rows = [
    { connectionId: 'cm', operationId: 'listAgents', direction: 'call' },
    { connectionId: 'repoHost', operationId: 'listChanges', direction: 'call' },
    { connectionId: 'zipLookup', operationId: 'findAddress', direction: 'call' },
    { connectionId: 'nowhere', operationId: 'x', direction: 'call' },
  ];
  const first = await connectionCatalogs(project, 'codeReview', rows, own);
  assert.equal(first.catalogs.cm?.some(item => item.operationId === 'listAgents'), true, 'the platform file');
  assert.deepEqual(first.catalogs.repoHost, [{ operationId: 'listChanges', direction: 'call' }, { operationId: 'changePushed', direction: 'serve' }], 'this module L4');
  assert.deepEqual(first.catalogs.zipLookup?.map(item => item.operationId), ['findAddress', 'addressFound'], 'the sibling L4');
  assert.equal(first.catalogs.nowhere, null);
  assert.equal(first.problems.zipLookup?.code, 'SIBLING_DECLARATION_MISSING');
  assert.match(first.problems.zipLookup?.detail ?? '', /Generate module integrations first/u);
  assert.equal(first.problems.repoHost, undefined);
  assert.equal(first.problems.nowhere, undefined);
  // Once the sibling is generated, the same call is clean.
  seed(host, info('l1/integrations/layer_1_external/connections/zipLookup.ts'), 'export default {};');
  const second = await connectionCatalogs(project, 'codeReview', rows, own);
  assert.equal(second.problems.zipLookup, undefined);
});

// d1_216 s1: an outbound event the L4 leaves unbound takes the platform module-event publisher (E2) and is linked to the usecase that does the `on`.
void test('an unbound outbound event takes the module-event publisher and an event no usecase runs is its own problem (d1_216 s1)', () => {
  const created = effectsRequest();
  created.moduleName = 'repoHost';
  created.models = [{
    entityId: 'RepositoryChange', storageTarget: 'local', kind: 'entity', namespace: '', fields: [],
    states: [], initialState: '', uniqueKeys: [], noteField: '', transitions: [],
  }];
  created.usecaseIds = ['createRepositoryChange'];
  created.operationUsecases = [{ entity: 'RepositoryChange', operation: 'create', usecaseId: 'createRepositoryChange' }];
  created.selectedEventIds = ['repositorioAlterado'];
  created.outbound = [{ eventId: 'repositorioAlterado', on: 'RepositoryChange.create', mechanism: '', payloadDeclared: false }];
  const createdProblems: D1SupportProblem[] = [];
  const createdResult = emitEffects(created, createdProblems);
  assert.equal(createdProblems.some(item => item.code === 'INTEGRATION_UNBOUND' || item.code === 'EVENT_WITHOUT_USECASE'), false, JSON.stringify(createdProblems));
  const createdOutbound = createdResult.emit.find(item => item.definition.artifactType === 'integrationOutbound');
  const createdData = createdOutbound?.definition.data as { events: Array<Record<string, string>> };
  assert.deepEqual(createdData.events, [{
    eventId: 'repositorioAlterado',
    on: 'RepositoryChange.create',
    entityId: 'RepositoryChange',
    mechanism: D1_MODULE_EVENT_PUBLISH.symbol,
    consumer: 'createRepositoryChange',
    mechanismRef: D1_MODULE_EVENT_PUBLISH.path,
  }]);
  assert.deepEqual(integrationMechanismIssues(createdData), []);
  assert.equal(createdOutbound?.definition.status, 'pending');
  assert.equal((createdOutbound?.pipeline.flatMap(item => item.dependsFiles) || []).includes(D1_MODULE_EVENT_PUBLISH.path), false);

  const wrongRef = { events: [{ eventId: 'repositorioAlterado', on: 'RepositoryChange.create', entityId: 'RepositoryChange', mechanism: D1_MODULE_EVENT_PUBLISH.symbol, consumer: 'createRepositoryChange', mechanismRef: 'mls-102034/l1/other.ts' }] };
  assert.equal(integrationMechanismIssues(wrongRef).some(item => item.startsWith('MECHANISM_REF: repositorioAlterado')), true);

  const transition = effectsRequest();
  transition.moduleName = 'compras';
  transition.models = [{
    entityId: 'PedidoCompra', storageTarget: 'local', kind: 'entity', namespace: '', fields: [],
    states: [], initialState: '', uniqueKeys: [], noteField: '',
    transitions: [{ transitionId: 'concluirRecebimento', to: 'recebido', ruleRefs: [] }],
  }];
  transition.selectedEventIds = ['pedidoCompraRecebido'];
  transition.outbound = [{ eventId: 'pedidoCompraRecebido', on: 'PedidoCompra.concluirRecebimento', mechanism: '', payloadDeclared: false }];
  const alone: D1SupportProblem[] = [];
  emitEffects(transition, alone);
  const named = alone.filter(item => item.code === 'EVENT_WITHOUT_USECASE');
  assert.deepEqual(named.map(item => item.path), ['pedidoCompraRecebido']);
  assert.equal(named[0]?.message.includes('pedidoCompraRecebido'), true);
  assert.equal(named[0]?.severity, 'review');

  transition.usecaseIds = ['concluirRecebimento'];
  transition.transitionUsecases = [{ entity: 'PedidoCompra', transitionRef: 'concluirRecebimento', usecaseId: 'concluirRecebimento' }];
  const bound: D1SupportProblem[] = [];
  const boundResult = emitEffects(transition, bound);
  assert.equal(bound.some(item => item.code === 'EVENT_WITHOUT_USECASE'), false);
  const boundData = boundResult.emit.find(item => item.definition.artifactType === 'integrationOutbound')?.definition.data as { events: Array<Record<string, string>> };
  assert.deepEqual(boundData.events.map(item => `${item.consumer}:${item.mechanism}`), [`concluirRecebimento:${D1_MODULE_EVENT_PUBLISH.symbol}`]);
});

// d1_355: a setting the L4 marks `generated: true` reaches the def of the connection (the platform reads the mark in the declaration, and only there). A setting without the mark
// is the row of before: no `generated: false`, so the def of a module without it is byte for byte the same.
void test('d1_355: generated on the setting of the L4 reaches the def row and the validator accepts it; only true, and absent is absent', async () => {
  const { withGeneratedSettings } = await import('/_102021_/l2/agentDefsL1/steps/support70/generatedSettings.js');
  const { declaredSystemsOf } = await import('/_102021_/l2/helpers/connections/catalogResolve.js');
  const integration = { externalSystems: [{ id: 'telegram', title: 'Telegram', description: 'Bots.', settings: [
    { id: 'incomingMessageSecret', title: 'Secret', description: 'Checks incoming messages.', secret: true, generated: true },
    { id: 'region', title: 'Region', description: 'Where.', secret: false },
  ], operations: [{ operationId: 'sendText', direction: 'call', description: 'Sends.' }] }] };
  const plain = declaredSystemsOf(integration);
  const systems = withGeneratedSettings(plain, integration);
  assert.deepEqual(systems[0].settings, [
    { id: 'incomingMessageSecret', title: 'Secret', description: 'Checks incoming messages.', secret: true, generated: true },
    { id: 'region', title: 'Region', description: 'Where.', secret: false },
  ]);
  const request = connectionRequest([]);
  request.externalSystems = systems;
  const problems: D1SupportProblem[] = [];
  const { emit } = emitExternalConnections(request, problems);
  assert.deepEqual(problems, []);
  assert.deepEqual((emit[0].definition.data as { settings: unknown[] }).settings, [
    { id: 'incomingMessageSecret', title: 'Secret', description: 'Checks incoming messages.', secret: true, generated: true },
    { id: 'region', title: 'Region', description: 'Where.', secret: false },
  ]);
  assert.deepEqual(definitionIssues(emit[0].definition), [], 'the validator accepts generated: true');
  // Without the mark in the L4 the result is the resolver's own, key for key.
  const bare = { externalSystems: [{ id: 'repoHost', title: 'R', description: 'D.', settings: [{ id: 'accessKey', title: 'A', description: 'B.', secret: true }], operations: [{ operationId: 'x', direction: 'call', description: 'y' }] }] };
  assert.equal(JSON.stringify(withGeneratedSettings(declaredSystemsOf(bare), bare)), JSON.stringify(declaredSystemsOf(bare)));
  // Only `true`: the def of `generated: false` (or anything else) is refused, as the declaration of the platform refuses it.
  const refused = JSON.parse(JSON.stringify(emit[0].definition)) as { data: { settings: Array<Record<string, unknown>> } };
  refused.data.settings[0].generated = false;
  assert.equal(definitionIssues(refused as never).some(issue => /settings\.0\.generated must be true/u.test(issue)), true);
});
