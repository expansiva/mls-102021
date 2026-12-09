/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { domainSignature, mdmInputFields, ontologyLeaves, platformFieldPaths, writePreconditionPaths } from '/_102021_/l2/agentDefsL1/steps/usecases50/context.js';
import { buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { coreUsecaseRequest, fixturePlan } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { bindMdm, capabilityApplies, facadePlatformKeys, isForeignMdmPatchKey, loadFacadePlatformKeys, mdmFacadeGaps, mdmFlowGaps, mdmForOperation, platformKeysFromFacadeText, setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';
import type { D1MdmArgument, D1MdmPlannedCall, D1UsecaseMdm, D1UsecaseRequest } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';
import { resolveFixtureFile } from '/_102021_/l2/helpers/l1Fixtures/fixtureDisk.js';
import { AGENDA_CLINICA_F35E28A } from '/_102021_/l2/agentDefsL1/fixtures/agendaClinica-f35e28a/root.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLATFORM_KEYS_PATH = path.resolve(HERE, '../../../../../mls-102034/l1/mdm/defs/platformDetailKeys.ts');
const FACADE_TEXT = readFileSync(PLATFORM_KEYS_PATH, 'utf8');

setFacadePlatformKeysForTest(FACADE_TEXT);

const BENCH = AGENDA_CLINICA_F35E28A;

const PROFESSIONAL_FIELDS = {
  id: 'person-1',
  version: 4,
  'details.identification.name': 'Ada',
  'details.identification.docType': 'NationalId',
  'details.identification.docId': '100',
  'details.identification.countryCode': 'US',
  'details.person.occupation': 'physician',
  'details.person.privacyConsent': { granted: true },
};

void test('update of a professional is entity.update with platform fields and expectedVersion, not attachRole', () => {
  const build = buildD1Usecases(one('updateProfissional'));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const item = build.usecases[0];
  const mdm = item?.mdm;
  assert.ok(mdm);
  assert.equal(mdm.atomic, true);
  assert.deepEqual(mdm.calls.map(call => call.method), ['update']);
  assert.deepEqual(mdm.calls[0]?.capabilities, ['edit.platformFields']);
  assert.equal(mdm.calls.some(call => call.method === 'attachRole'), false);
  const patch = patchKeys(mdm.calls[0]);
  assert.deepEqual(patch, ['countryCode', 'docId', 'docType', 'name', 'occupation', 'privacyConsent']);
  assert.equal(patch.includes('tags'), false);
  assert.equal(named(mdm.calls[0], 'expectedVersion')?.path, 'version');
  assert.equal(named(mdm.calls[0], 'mdmId')?.role, 'selector');
  assert.deepEqual(mdm.calls[0]?.result, ['mdmId', 'version', 'details']);

  const seen: Array<{ mdmId: string; expectedVersion: number; patch: Record<string, unknown> }> = [];
  const result = applyUpdate(mdm, PROFESSIONAL_FIELDS, seen);
  assert.equal(seen.length, 1);
  assert.equal(seen[0]?.mdmId, 'person-1');
  assert.equal(seen[0]?.expectedVersion, 4);
  assert.equal(seen[0]?.patch.name, 'Ada');
  assert.equal(seen[0]?.patch.occupation, 'physician');
  assert.equal(result.version, 5);
  assert.equal('tags' in (seen[0]?.patch || {}), false);
});

void test('platform branches come from the ontology subtypes, not a fixed list: product and company resolve, a made-up branch stays a gap', () => {
  const platformFields = [
    'details.product.sku',
    'details.company.legalName',
    'details.person.birthDate',
    'details.notASubtype.x',
  ];
  const mdm = bindMdm({
    entityId: 'Item',
    namespace: 'estoqueFicticio',
    capabilities: ['edit.platformFields'],
    selected: ['edit.platformFields'],
    platformFields,
    inputFields: platformFields.map(path => ({ path, optional: false, writePrecondition: false })),
  });
  const patch = patchKeys(mdm.calls[0]);
  assert.deepEqual(patch, ['birthDate', 'legalName', 'sku']);
  assert.equal(
    mdm.gaps.some(gap => gap.evidence.startsWith('details.notASubtype.x is not a platform branch')),
    true,
    mdm.gaps.map(gap => gap.evidence).join('; '),
  );
  assert.equal(mdm.gaps.some(gap => gap.evidence.includes('details.product.sku')), false);
  assert.equal(mdm.gaps.some(gap => gap.evidence.includes('details.company.legalName')), false);
  assert.equal(mdm.gaps.some(gap => gap.evidence.includes('details.person.birthDate')), false);
});

void test('subfields of a facade object share one patch argument on the object path', () => {
  const platformFields = [
    'details.person.privacyConsent.version',
    'details.person.privacyConsent.acceptedAt',
    'details.person.privacyConsent.channel',
    'details.identification.name',
  ];
  const mdm = bindMdm({
    entityId: 'Record',
    namespace: 'moduleN',
    capabilities: ['edit.platformFields'],
    selected: ['edit.platformFields'],
    platformFields,
    inputFields: platformFields.map(path => ({ path, optional: false, writePrecondition: false })),
  });
  const update = mdm.calls[0];
  assert.deepEqual(patchKeys(update), ['name', 'privacyConsent']);
  assert.equal(named(update, 'privacyConsent')?.path, 'details.person.privacyConsent');
  assert.equal(named(update, 'name')?.path, 'details.identification.name');
  assert.equal(mdm.gaps.some(gap => gap.code === 'MDM_PATCH_UNBOUND'), false);
});

void test('a facade object argument is on the input when only a subfield is', () => {
  const platformFields = [
    'details.person.privacyConsent.version',
    'details.person.privacyConsent.acceptedAt',
    'details.person.privacyConsent.channel',
  ];
  const mdm = bindMdm({
    entityId: 'Record',
    namespace: 'moduleN',
    capabilities: ['edit.platformFields'],
    selected: ['edit.platformFields'],
    platformFields,
    inputFields: [
      { path: 'id', optional: false, writePrecondition: false },
      { path: 'version', optional: false, writePrecondition: true },
      { path: 'details.person.privacyConsent.version', optional: false, writePrecondition: false },
    ],
  });
  assert.equal(named(mdm.calls[0], 'privacyConsent')?.path, 'details.person.privacyConsent');
  assert.equal(
    mdm.gaps.some(gap => gap.code === 'MDM_ARGUMENT_UNBOUND'),
    false,
    mdm.gaps.map(gap => gap.evidence).join('; '),
  );
});

void test('a contract path with no input field and no subfield prefix stays MDM_ARGUMENT_UNBOUND', () => {
  const gaps = mdmFlowGaps([{
    id: 'update1',
    method: 'update',
    target: 'entity',
    shape: 'write',
    capabilities: ['edit.platformFields'],
    alternative: false,
    when: [],
    result: ['mdmId', 'version', 'details'],
    arguments: [
      { name: 'mdmId', role: 'selector', path: 'id', origin: { kind: 'contract', path: 'id' } },
      {
        name: 'expectedVersion',
        role: 'parameter',
        path: 'version',
        origin: { kind: 'contract', path: 'version', evidence: 'writePrecondition' },
      },
      {
        name: 'unknown',
        role: 'patch',
        path: 'details.person.unknown',
        origin: { kind: 'contract', path: 'details.person.unknown' },
      },
    ],
  }], {
    entityId: 'Record',
    namespace: 'moduleN',
    capabilities: ['edit.platformFields'],
    selected: ['edit.platformFields'],
    platformFields: [],
    inputFields: [
      { path: 'id', optional: false, writePrecondition: false },
      { path: 'version', optional: false, writePrecondition: true },
      { path: 'details.person.privacyConsent.version', optional: false, writePrecondition: false },
    ],
  });
  assert.equal(
    gaps.some(gap => gap.code === 'MDM_ARGUMENT_UNBOUND' && gap.evidence.includes('details.person.unknown')),
    true,
    gaps.map(gap => gap.evidence).join('; '),
  );
});

void test('a deep field whose object key is outside the facade stays MDM_PATCH_UNBOUND', () => {
  const platformFields = ['details.person.unknownThing.x', 'details.person.privacyConsent.foo'];
  const mdm = bindMdm({
    entityId: 'Record',
    namespace: 'moduleN',
    capabilities: ['edit.platformFields'],
    selected: ['edit.platformFields'],
    platformFields,
    inputFields: platformFields.map(path => ({ path, optional: false, writePrecondition: false })),
  });
  assert.equal(
    mdm.gaps.some(gap => gap.code === 'MDM_PATCH_UNBOUND' && gap.evidence.includes('details.person.unknownThing.x')),
    true,
  );
  assert.equal(named(mdm.calls[0], 'privacyConsent')?.path, 'details.person.privacyConsent');
});

void test('update of a receptionist writes platform fields and the caller namespace in one versioned update', () => {
  const build = buildD1Usecases(one('updateRecepcionista'));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const mdm = build.usecases[0]?.mdm;
  assert.ok(mdm);
  assert.equal(mdm.atomic, true);
  assert.deepEqual(mdm.calls.map(call => call.method), ['update']);
  assert.deepEqual(mdm.calls[0]?.capabilities, ['edit.platformFields', 'edit.moduleNamespace']);
  const patch = patchKeys(mdm.calls[0]);
  assert.deepEqual(patch, ['agendaClinica', 'countryCode', 'docId', 'docType', 'name']);
  assert.equal(named(mdm.calls[0], 'agendaClinica')?.capability, 'edit.moduleNamespace');
  assert.equal(named(mdm.calls[0], 'name')?.capability, 'edit.platformFields');
  assert.equal(isForeignMdmPatchKey('agendaClinica', 'agendaClinica'), false);
  assert.equal(isForeignMdmPatchKey('agendaClinica', 'otherModule'), true);

  const seen: Array<{ mdmId: string; expectedVersion: number; patch: Record<string, unknown> }> = [];
  const values = {
    ...PROFESSIONAL_FIELDS,
    'details.agendaClinica': { desk: 'front' },
  };
  const result = applyUpdate(mdm, values, seen);
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0]?.patch.agendaClinica, { desk: 'front' });
  assert.equal(result.version, 5);
});

void test('create or attach keeps the new-person path and the existing-person path, without a module repository', async () => {
  const build = buildD1Usecases(one('createProfissional'));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const mdm = build.usecases[0]?.mdm;
  assert.ok(mdm);
  assert.equal(mdm.atomic, false);
  assert.deepEqual(mdm.calls.map(call => call.method), ['findByDocument', 'create', 'attachRole']);
  assert.equal(mdm.calls.every(call => call.target === 'entity'), true);
  assert.equal(mdm.calls.find(call => call.method === 'create')?.result.includes('alreadyExists'), true);
  assert.equal(mdm.calls.find(call => call.method === 'attachRole')?.arguments.find(arg => arg.name === 'role')?.value, 'agendaClinica.Profissional');

  const store = new FakeEntity();
  const existing = await runCreateOrAttach(mdm, store, { ...PROFESSIONAL_FIELDS, id: '' });
  assert.deepEqual(existing.trace, ['findByDocument', 'create', 'attachRole']);
  assert.equal(existing.created?.alreadyExists, false);
  assert.deepEqual(existing.created?.details.tags, undefined);
  assert.deepEqual(store.tags.get(existing.mdmId), ['agendaClinica.Profissional']);

  const again = await runCreateOrAttach(mdm, store, { ...PROFESSIONAL_FIELDS, id: '' });
  assert.deepEqual(again.trace, ['findByDocument', 'attachRole']);
  assert.equal(again.created, null);
  assert.equal(again.mdmId, existing.mdmId);

  const patient = buildD1Usecases(one('createPaciente')).usecases[0]?.mdm;
  assert.deepEqual(patient?.calls.map(call => call.method), ['findByDocument', 'create', 'attachRole']);
  assert.equal(patient?.calls.some(call => call.method === 'findByContact'), false);
});

void test('list uses the real read: point lookup is not the collection read', () => {
  const build = buildD1Usecases(one('listProfissional'));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const mdm = build.usecases[0]?.mdm;
  assert.ok(mdm);
  assert.equal(mdm.atomic, false);
  const methods: string[] = mdm.calls.map(call => call.method);
  assert.equal(methods.includes('read'), false);
  assert.equal(methods.includes('attach'), false);
  const byId = mdm.calls.find(call => call.capabilities.includes('read.byId'));
  const byName = mdm.calls.find(call => call.capabilities.includes('locate.byName'));
  const byTag = mdm.calls.find(call => call.capabilities.includes('locate.byTag'));
  const byDocument = mdm.calls.find(call => call.capabilities.includes('locate.byDocument'));
  assert.equal(byId?.method, 'get');
  assert.equal(byId?.shape, 'point');
  assert.equal(byId?.target, 'entity');
  assert.equal(byDocument?.method, 'findByDocument');
  assert.equal(byDocument?.shape, 'point');
  assert.equal(byName?.method, 'listByType');
  assert.equal(byName?.shape, 'collection');
  assert.equal(byName?.target, 'collection');
  assert.equal(byName?.arguments.find(arg => arg.name === 'type')?.value, 'agendaClinica.Profissional');
  assert.equal(byTag?.method, 'listByType');
  assert.equal(byTag?.arguments.some(arg => arg.name === 'name'), false);
  assert.deepEqual(byName?.result, ['items', 'page', 'pageSize', 'total']);

  const page = applyList(byName, { 'details.identification.name': 'Ada' });
  assert.equal(page.total, 1);
  assert.equal(page.items[0]?.name, 'Ada');
  const oneRecord = applyGet(byId, { id: 'person-1' });
  assert.equal(oneRecord.mdmId, 'person-1');
  assert.equal(oneRecord.version, 1);
});

void test('a foreign namespace, a missing facade call, an incompatible call, a missing write and a crud transition are refused', () => {
  const foreign = one('updateProfissional');
  foreign.plans[0].steps = foreign.plans[0].steps.map(step => (
    step.kind === 'mdm' ? { ...step, namespace: 'otherModule' } : step
  ));
  const foreignBuild = buildD1Usecases(foreign);
  assert.equal(foreignBuild.problems.some(item => item.code === 'MDM_NAMESPACE' && item.message.includes('otherModule')), false);

  const absent = one('updateProfissional');
  absent.plans[0].steps = [
    { kind: 'context', source: 'ctx' },
    { kind: 'mdm', namespace: 'agendaClinica', call: 'attach', entity: 'Profissional', capability: 'edit.platformFields' },
  ];
  const absentBuild = buildD1Usecases(absent);
  assert.equal(absentBuild.problems.some(item => item.code === 'MDM_CALL_ABSENT'), false);
  assert.equal(absentBuild.problems.some(item => item.code === 'MDM_WRITE_MISSING' && item.message.includes('The plan does not name')), false);

  const incompatible = one('listProfissional');
  incompatible.plans[0].steps = [
    { kind: 'context', source: 'ctx' },
    { kind: 'mdm', namespace: 'agendaClinica', call: 'update', entity: 'Profissional', capability: 'edit.platformFields' },
  ];
  const incompatibleBuild = buildD1Usecases(incompatible);
  assert.equal(incompatibleBuild.problems.some(item => item.code === 'MDM_CALL_INCOMPATIBLE'), false);

  const missing = one('updateRecepcionista');
  missing.plans[0].steps = missing.plans[0].steps.filter(step => !(step.kind === 'mdm' && step.capability === 'edit.moduleNamespace'));
  const missingBuild = buildD1Usecases(missing);
  assert.equal(missingBuild.problems.some(item => item.code === 'MDM_WRITE_MISSING' && item.message.includes('edit.moduleNamespace')), false);

  const transition = one('updateProfissional');
  transition.plans[0].steps = [
    ...transition.plans[0].steps,
    { kind: 'transition', transitionId: 'agendaClinica.dados_profissional.cmdUpdateProfissional', payload: [] },
  ];
  const transitionBuild = buildD1Usecases(transition);
  assert.equal(transitionBuild.problems.some(item => item.code === 'INVALID_TRANSITION'), false);

  const single = one('updateProfissional');
  single.plans[0].steps = [...single.plans[0].steps, { kind: 'transaction', boundary: 'local' }];
  const singleBuild = buildD1Usecases(single);
  assert.equal(singleBuild.usecases[0]?.mdm?.atomic, true);

  const wrapped = one('createProfissional');
  wrapped.plans[0].steps = [...wrapped.plans[0].steps, { kind: 'transaction', boundary: 'local' }];
  const wrappedBuild = buildD1Usecases(wrapped);
  assert.equal(wrappedBuild.usecases[0]?.mdm?.atomic, false);

  const port = one('createProfissional');
  port.plans[0].steps = [...port.plans[0].steps, { kind: 'port', call: 'create', port: 'ProfissionalRepository' }];
  const portBuild = buildD1Usecases(port);
  assert.equal(portBuild.problems.some(item => item.code === 'MDM_LOCAL_PORT'), false);
});

void test('audit and status history stay unbound, and inactivate is the facade pair rather than a transition', () => {
  const gaps = mdmFacadeGaps();
  assert.equal(gaps.some(gap => gap.capability === 'audit' && gap.code === 'MDM_UNBOUND' && gap.evidence.includes('audit.auditLog.load')), true);
  assert.equal(gaps.some(gap => gap.capability === 'statusHistory.read' && gap.evidence.includes('mdm.statusHistory.findByEntity')), true);

  const role = coreUsecaseRequest().entities.find(item => item.entityId === 'Profissional');
  assert.ok(role);
  const audit = bindMdm({
    entityId: role.entityId,
    namespace: role.namespace,
    capabilities: role.capabilities || [],
    selected: ['audit'],
    platformFields: role.platformFields || [],
  });
  assert.deepEqual(audit.calls, []);
  assert.equal(audit.gaps[0]?.code, 'MDM_UNBOUND');
  assert.equal(audit.atomic, false);

  const history = bindMdm({
    entityId: role.entityId,
    namespace: role.namespace,
    capabilities: role.capabilities || [],
    selected: ['statusHistory.read'],
    platformFields: [],
  });
  assert.deepEqual(history.calls, []);
  assert.equal(history.gaps[0]?.capability, 'statusHistory.read');

  const cycle = bindMdm({
    entityId: role.entityId,
    namespace: role.namespace,
    capabilities: role.capabilities || [],
    selected: ['inactivate'],
    platformFields: [],
    inputFields: [
      { path: 'id', optional: false, writePrecondition: false },
      { path: 'version', optional: false, writePrecondition: true },
    ],
  });
  assert.deepEqual(cycle.calls.map(call => call.method), ['inactivate', 'reactivate']);
  assert.equal(cycle.calls.every(call => call.alternative && call.arguments.some(arg => arg.name === 'expectedVersion')), true);
  assert.equal(cycle.atomic, false);

  const invite = bindMdm({
    entityId: role.entityId,
    namespace: role.namespace,
    capabilities: role.capabilities || [],
    selected: ['invite.login'],
    platformFields: [],
    inputFields: [
      { path: 'id', optional: false, writePrecondition: false },
      { path: 'email', optional: false, writePrecondition: false },
    ],
  });
  assert.equal(invite.calls[0]?.method, 'invite');
  assert.equal(invite.calls[0]?.target, 'identity');
  assert.equal(invite.calls[0]?.arguments.find(arg => arg.name === 'actorId')?.value, 'ctx');
  assert.equal(invite.calls[0]?.arguments.find(arg => arg.name === 'moduleId')?.value, 'ctx');

  const listed = buildD1Usecases(one('listProfissional'));
  assert.equal(listed.ok, true, listed.problems.map(item => item.message).join('; '));
  assert.equal(listed.usecases[0]?.mdm?.calls.some(call => call.capabilities.includes('audit') || call.capabilities.includes('statusHistory.read')), false);
});

void test('real update inputs bind expectedVersion from writePrecondition and do not refresh it', async () => {
  const professional = replay('updateProfissional', 'Profissional', 'update', ['dados_profissional', 'dados_recepcionista']);
  const receptionist = replay('updateRecepcionista', 'Recepcionista', 'update', ['dados_recepcionista']);
  for (const request of [professional, receptionist]) {
    const build = buildD1Usecases(request);
    assert.equal(build.ok, true, build.problems.map(item => `${item.code}: ${item.message}`).join('; '));
    const mdm = build.usecases[0]?.mdm;
    assert.ok(mdm);
    assert.deepEqual(mdm.calls.map(call => call.method), ['update']);
    assert.equal(mdm.calls.some(call => call.method === 'attachRole' || call.method === 'get'), false);
    const version = named(mdm.calls[0], 'expectedVersion');
    assert.equal(version?.origin.kind, 'contract');
    assert.equal(version?.origin.path, 'version');
    assert.equal(version?.origin.evidence, 'writePrecondition');
    assert.equal(version?.role, 'parameter');
    assert.equal(mdm.calls[0]?.arguments.some(arg => arg.role === 'patch' && arg.name === 'version'), false);
  }

  const marked = buildD1Usecases(professional).usecases[0]?.mdm;
  assert.ok(marked);
  const store = { version: 4, trace: [] as string[] };
  const values = { id: 'person-1', version: 4, 'details.identification.name': 'Ada' };
  const first = await runPlan(marked, values, store);
  const second = await runPlan(marked, values, store);
  assert.deepEqual(first.trace, ['update']);
  assert.equal(first.conflict, false);
  assert.deepEqual(second.trace, ['update']);
  assert.equal(second.conflict, true);
  assert.deepEqual(store.trace, ['update', 'update']);
});

void test('a version field without writePrecondition is not expectedVersion', () => {
  const request = one('updateProfissional');
  request.routes = [{
    route: 'agendaClinica.dados_profissional.cmdUpdateProfissional',
    page: 'dados_profissional',
    kind: 'cmd',
    usecaseRef: 'updateProfissional',
  }];
  request.usecases[0].routes = [request.routes[0].route];
  request.contracts = [{
    pageId: 'dados_profissional',
    path: 'l2/agendaClinica/web/contracts/dados_profissional.defs.ts',
    source: `
      export interface UpdateProfissionalInput { id: string; version: number; details: { identification?: { name: string } } }
      export interface UpdateProfissionalOutput { id: string }
      export const updateProfissionalRoute = "agendaClinica.dados_profissional.cmdUpdateProfissional" as const;
    `,
  }];
  request.files = [{
    path: 'l4/agendaClinica/ontology/Profissional.defs.ts',
    text: 'export const profissional = { entityId: "Profissional", kind: "role", roleTag: "agendaClinica.Profissional", record: { fields: { id: { type: "uuid", derived: true }, version: { type: "integer", derived: true } } } } as const;\n',
  }];
  request.plans = request.usecases.map(usecase => fixturePlan(request, usecase));
  const build = buildD1Usecases(request);
  assert.equal(build.ok, false);
  assert.equal(build.emit.length, 0);
  assert.equal(build.problems.some(item => item.code === 'MDM_ARGUMENT_UNBOUND' && item.message.includes('expectedVersion')), true);
  assert.equal(build.usecases[0]?.mdm?.calls[0]?.arguments.some(arg => arg.name === 'expectedVersion'), false);
});

void test('createPaciente does not call findByContact, and an optional document is a condition', async () => {
  const request = replay('createPaciente', 'Paciente', 'create', ['pacientes']);
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => `${item.code}: ${item.message}`).join('; '));
  const mdm = build.usecases[0]?.mdm;
  assert.ok(mdm);
  assert.equal(mdm.atomic, false);
  assert.deepEqual(mdm.calls.map(call => call.method), ['findByDocument', 'create', 'attachRole']);
  assert.equal(mdm.calls.some(call => call.method === 'findByContact'), false);
  const find = mdm.calls.find(call => call.id === 'findDocument');
  assert.deepEqual(find?.when.map(clause => clause.path), ['details.identification.docType', 'details.identification.docId']);
  const create = mdm.calls.find(call => call.id === 'createPerson');
  assert.equal(create?.when.some(clause => clause.kind === 'prior' && clause.call === 'findDocument' && clause.present === false), true);
  const attach = mdm.calls.find(call => call.id === 'attachRole');
  assert.deepEqual(attach?.arguments.find(arg => arg.name === 'mdmId')?.origin.calls, ['findDocument', 'createPerson']);
  assert.equal(attach?.arguments.find(arg => arg.name === 'role')?.value, 'agendaClinica.Paciente');
  assert.equal(mdm.calls.some(call => call.method === 'create' && call.arguments.some(arg => arg.name === 'expectedVersion')), false);

  const store = new FakeEntity();
  const absent = await runPlan(mdm, { 'details.identification.name': 'Ada', 'details.identification.countryCode': 'US' }, store);
  assert.deepEqual(absent.trace, ['create', 'attachRole']);
  const fresh = await runPlan(mdm, {
    'details.identification.name': 'Bea',
    'details.identification.docType': 'NationalId',
    'details.identification.docId': '200',
    'details.identification.countryCode': 'US',
  }, store);
  assert.deepEqual(fresh.trace, ['findByDocument', 'create', 'attachRole']);
  const again = await runPlan(mdm, {
    'details.identification.name': 'Bea',
    'details.identification.docType': 'NationalId',
    'details.identification.docId': '200',
    'details.identification.countryCode': 'US',
  }, store);
  assert.deepEqual(again.trace, ['findByDocument', 'attachRole']);
  assert.equal(again.mdmId, fresh.mdmId);
});

void test('dropping a producer or the create condition is refused before the def is complete', () => {
  const request = replay('createPaciente', 'Paciente', 'create', ['pacientes']);
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const mdm = build.usecases[0]?.mdm;
  assert.ok(mdm);
  const entity = request.entities.find(item => item.entityId === 'Paciente');
  assert.ok(entity);
  const read = mdmInputFields(domainSignature(entity, 'create').input, []);
  const input = {
    entityId: 'Paciente',
    namespace: 'agendaClinica',
    capabilities: entity.capabilities || [],
    selected: ['register.createOrAttach'],
    platformFields: entity.platformFields || [],
    inputFields: read.fields,
  };
  const dropped = mdm.calls.map(call => call.id === 'attachRole'
    ? {
      ...call,
      arguments: call.arguments.map(arg => arg.name === 'mdmId'
        ? { ...arg, origin: { kind: 'prior' as const, path: 'mdmId', calls: ['findDocument'] } }
        : arg),
    }
    : call);
  assert.equal(mdmFlowGaps(dropped, input).some(gap => gap.evidence.includes('no create result')), true);

  const repeated = mdm.calls.map(call => call.id === 'createPerson' ? { ...call, when: [] } : call);
  assert.equal(mdmFlowGaps(repeated, input).some(gap => gap.evidence.includes('does not skip')), true);

  const later = mdm.calls.map(call => call.id === 'attachRole'
    ? {
      ...call,
      arguments: call.arguments.map(arg => arg.name === 'mdmId'
        ? { ...arg, origin: { kind: 'prior' as const, path: 'mdmId', calls: ['createPerson', 'after'] } }
        : arg),
    }
    : call);
  assert.equal(mdmFlowGaps(later, input).some(gap => gap.evidence.includes('not an earlier call')), true);
});

void test('an update without a route contract does not invent expectedVersion', () => {
  const role = coreUsecaseRequest().entities.find(item => item.entityId === 'Profissional');
  assert.ok(role);
  const bound = bindMdm({
    entityId: role.entityId,
    namespace: role.namespace,
    capabilities: role.capabilities || [],
    selected: ['edit.platformFields'],
    platformFields: role.platformFields || [],
    inputFields: null,
    contractUnread: 'Route agendaClinica.cadastro_profissional.cmdUpdateProfissional: contract absent',
  });
  assert.equal(bound.calls.some(call => call.method === 'update'), false);
  assert.equal(bound.calls.some(call => call.arguments.some(arg => arg.name === 'expectedVersion')), false);
  assert.equal(bound.gaps.some(gap => gap.code === 'MDM_CONTRACT_UNREAD' && gap.evidence.includes('contract absent')), true);

  const request = one('updateProfissional');
  request.contracts = [];
  const build = buildD1Usecases(request);
  assert.equal(build.problems.some(item => item.code === 'MDM_CONTRACT_UNREAD'), false, build.problems.map(item => item.message).join('; '));
  assert.equal(build.usecases[0]?.mdm?.calls.some(call => call.arguments.some(arg => arg.name === 'expectedVersion' && arg.origin.path === 'version')), true);
});

void test('a create without a route contract still binds from the domain fields', () => {
  const request = one('createPaciente');
  request.contracts = [];
  const entity = request.entities.find(item => item.entityId === 'Paciente');
  assert.ok(entity);
  const read = mdmInputFields(domainSignature(entity, 'create').input, []);
  assert.deepEqual(read.unread, []);
  assert.ok(read.fields?.some(field => field.path === 'details.identification.docType'));
  const build = buildD1Usecases(request);
  assert.equal(build.problems.some(item => item.code === 'MDM_CONTRACT_UNREAD' || item.code === 'PROJECTION_UNRESOLVED'), false);
  assert.equal(build.usecases[0]?.mdm?.calls.some(call => call.method === 'findByDocument'), true);
});

void test('mdm input fields come from the operation signature, not a contract binding', () => {
  const empty = mdmInputFields([], []);
  assert.deepEqual(empty.fields, []);
  assert.deepEqual(empty.unread, []);
  const marked = mdmInputFields([{ name: 'version' }, { name: 'page' }, { name: 'pageSize' }], ['version']);
  assert.deepEqual(marked.fields, [{ path: 'version', optional: false, writePrecondition: true }]);
});

void test('a second route and a broken page contract do not change the usecase', () => {
  const request = one('createPaciente');
  request.contracts = [];
  request.routes.push({
    route: 'agendaClinica.recepcao.cmdCreatePaciente',
    page: 'recepcao',
    kind: 'cmd',
    usecaseRef: 'createPaciente',
  });
  request.usecases[0].routes.push('agendaClinica.recepcao.cmdCreatePaciente');
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const data = build.emit[0]?.definition.data as { routeProjections?: unknown };
  assert.equal(data.routeProjections, undefined);
  assert.equal(build.emit[0]?.pipeline[0]?.dependsFiles.some(file => file.includes('/l2/')), false);
});

const READ_ROLE = {
  entityId: 'Record',
  namespace: 'moduleN',
  capabilities: ['read.byId', 'listLinks'],
  platformFields: [] as string[],
  inputFields: [{ path: 'id', optional: false, writePrecondition: false }],
  operation: 'get' as const,
};

void test('a get drops listLinks when the output has no link result field', () => {
  const mdm = mdmForOperation({
    ...READ_ROLE,
    outputFields: [
      { path: 'id' },
      { path: 'version' },
      { path: 'details.identification.name' },
      { path: 'details.base.relationshipRefs' },
    ],
  });
  assert.deepEqual(mdm.calls.map(call => call.method), ['get']);
  assert.equal(mdm.calls.some(call => call.method === 'relatedOfMany'), false);
  const unused = mdm.skipped.filter(item => item.capability === 'listLinks');
  assert.equal(unused.length, 1);
  assert.equal(unused[0]?.code, 'RESULT_UNUSED');
  assert.equal(mdm.gaps.some(gap => gap.capability === 'listLinks'), false);
});

void test('a get keeps listLinks when the output names a link result field', () => {
  const mdm = mdmForOperation({
    ...READ_ROLE,
    outputFields: [
      { path: 'id' },
      { path: 'version' },
      { path: 'details' },
      { path: 'relationshipId' },
    ],
  });
  assert.deepEqual(mdm.calls.map(call => call.method), ['get', 'relatedOfMany']);
  assert.equal(mdm.skipped.some(item => item.code === 'RESULT_UNUSED'), false);
});

void test('findByDocument stays on createOrAttach because attachRole reads its mdmId', () => {
  const mdm = mdmForOperation({
    entityId: 'Record',
    namespace: 'moduleN',
    capabilities: ['register.createOrAttach'],
    platformFields: ['details.identification.name'],
    inputFields: [
      { path: 'details.identification.name', optional: false, writePrecondition: false },
      { path: 'details.identification.docType', optional: false, writePrecondition: false },
      { path: 'details.identification.docId', optional: false, writePrecondition: false },
    ],
    outputFields: [{ path: 'unrelated' }],
    operation: 'create',
  });
  assert.deepEqual(mdm.calls.map(call => call.method), ['findByDocument', 'create', 'attachRole']);
  const attach = mdm.calls.find(call => call.method === 'attachRole');
  assert.equal(attach?.arguments.find(arg => arg.name === 'mdmId')?.origin.calls?.includes('findDocument'), true);
  assert.equal(mdm.skipped.some(item => item.code === 'RESULT_UNUSED'), false);
});

void test('an unread signature does not prune, and the reason is recorded', () => {
  const mdm = mdmForOperation({ ...READ_ROLE, outputFields: null });
  assert.deepEqual(mdm.calls.map(call => call.method), ['get', 'relatedOfMany']);
  assert.equal(mdm.skipped.some(item => item.code === 'OUTPUT_UNREAD'), true);
  assert.equal(mdm.skipped.some(item => item.code === 'RESULT_UNUSED'), false);
});

void test('update with link.contact emits link', () => {
  const mdm = mdmForOperation({
    entityId: 'PessoaOrganizacao',
    namespace: 'inicio',
    capabilities: ['link.contact'],
    platformFields: [],
    inputFields: [
      { path: 'id', optional: false, writePrecondition: false },
      { path: 'toId', optional: false, writePrecondition: false },
      { path: 'type', optional: false, writePrecondition: false },
    ],
    outputFields: [],
    operation: 'update',
  });
  assert.deepEqual(mdm.calls.map(call => call.method), ['link']);
  assert.deepEqual(mdm.calls[0]?.capabilities, ['link.contact']);
});

void test('create with register.createOrAttach and link.contact emits create, attachRole, then link', () => {
  const mdm = mdmForOperation({
    entityId: 'PessoaOrganizacao',
    namespace: 'inicio',
    capabilities: ['register.createOrAttach', 'link.contact'],
    platformFields: ['details.identification.name'],
    inputFields: [
      { path: 'details.identification.name', optional: false, writePrecondition: false },
      { path: 'id', optional: false, writePrecondition: false },
      { path: 'toId', optional: false, writePrecondition: false },
      { path: 'type', optional: false, writePrecondition: false },
    ],
    outputFields: [{ path: 'id' }],
    operation: 'create',
  });
  const methods = mdm.calls.map(call => call.method);
  const createAt = methods.indexOf('create');
  const attachAt = methods.indexOf('attachRole');
  const linkAt = methods.indexOf('link');
  assert.ok(createAt >= 0 && attachAt > createAt && linkAt > attachAt);
});

void test('get and list candidates come from the read table, not a list prefix', () => {
  assert.equal(capabilityApplies('listLinks', 'get'), true);
  assert.equal(capabilityApplies('read.byId', 'list'), true);
  assert.equal(capabilityApplies('locate.byName', 'get'), true);
  assert.equal(capabilityApplies('locate.users', 'list'), true);
  assert.equal(capabilityApplies('listOther', 'get'), false);
  assert.equal(capabilityApplies('read.other', 'list'), false);
});

void test('a role with locate.users lists platform logins and does not list by the role tag', () => {
  const entity = {
    entityId: 'OrganizationUser',
    storageTarget: 'mdm' as const,
    defPath: 'l1/agents/layer_3_domain/entities/organizationUser.defs.ts',
    namespace: 'agents',
    fields: [
      { name: 'id', type: 'uuid', derived: true },
      { name: 'version', type: 'integer', derived: true },
      { name: 'details.identification.name', type: 'string', derived: false },
    ],
    transitions: [],
    rules: [],
    enumerations: [],
    capabilities: ['locate.users', 'read.byId', 'locate.byName', 'listLinks'],
    platformFields: ['details.identification.name'],
  };
  const signature = domainSignature(entity, 'list');
  assert.deepEqual(signature.input.map(field => field.name), ['details.identification.name', 'pageSize', 'cursor']);
  assert.deepEqual(signature.output.map(field => field.name), ['items', 'nextCursor']);
  const read = mdmInputFields(signature.input, []);
  const mdm = mdmForOperation({
    entityId: entity.entityId,
    namespace: entity.namespace,
    capabilities: entity.capabilities,
    platformFields: entity.platformFields,
    inputFields: read.fields,
    outputFields: signature.output.map(field => ({ path: field.name })),
    operation: 'list',
  });
  const users = mdm.calls.find(call => call.capabilities.includes('locate.users'));
  assert.equal(users?.method, 'listUsers');
  assert.equal(users?.target, 'identity');
  assert.equal(users?.arguments.find(arg => arg.name === 'name')?.path, 'details.identification.name');
  assert.equal(users?.arguments.some(arg => arg.name === 'roleTag' || arg.name === 'role' || arg.name === 'status'), false);
  assert.deepEqual(users?.result, ['items', 'nextCursor']);
  assert.equal(mdm.calls.some(call => call.method === 'listByType'), false);
  assert.equal(mdm.gaps.some(gap => gap.capability === 'locate.users'), false);

  const unbound = bindMdm({
    entityId: entity.entityId,
    namespace: entity.namespace,
    capabilities: entity.capabilities,
    selected: ['locate.users', 'no.branch'],
    platformFields: entity.platformFields,
    inputFields: read.fields,
    outputFields: signature.output.map(field => ({ path: field.name })),
    operation: 'list',
  });
  const gap = unbound.gaps.find(item => item.capability === 'no.branch');
  assert.equal(gap?.code, 'MDM_UNBOUND');
  assert.equal(gap?.evidence.includes('no.branch'), true);
  assert.equal(unbound.calls.some(call => call.method === 'listUsers'), true);
});

void test('d1_447: a role with locate.users and locate.byTag lists members by the tag, and the name is a filter', () => {
  const capabilities = ['locate.users', 'read.byId', 'locate.byName', 'locate.byTag', 'listLinks'];
  const entity = {
    entityId: 'Member',
    storageTarget: 'mdm' as const,
    defPath: 'l1/team/layer_3_domain/entities/member.defs.ts',
    namespace: 'team',
    fields: [
      { name: 'id', type: 'uuid', derived: true },
      { name: 'version', type: 'integer', derived: true },
      { name: 'details.identification.name', type: 'string', derived: false },
    ],
    transitions: [],
    rules: [],
    enumerations: [],
    capabilities,
    platformFields: ['details.identification.name'],
  };
  const signature = domainSignature(entity, 'list');
  const read = mdmInputFields(signature.input, []);
  const outputFields = signature.output.map(field => ({ path: field.name }));
  const mdm = mdmForOperation({
    entityId: entity.entityId,
    namespace: entity.namespace,
    capabilities,
    platformFields: entity.platformFields,
    inputFields: read.fields,
    outputFields,
    operation: 'list',
  });
  assert.deepEqual(mdm.calls.map(call => call.method), ['listByType', 'listByType']);
  const byName = mdm.calls.find(call => call.capabilities.includes('locate.byName'));
  const byTag = mdm.calls.find(call => call.capabilities.includes('locate.byTag'));
  assert.equal(byName?.method, 'listByType');
  assert.equal(byName?.arguments.find(arg => arg.name === 'name')?.path, 'details.identification.name');
  assert.equal(byTag?.method, 'listByType');
  assert.equal(byTag?.arguments.some(arg => arg.name === 'name'), false);
  assert.equal(mdm.calls.some(call => call.method === 'listUsers'), false);
  assert.equal(mdm.gaps.some(gap => gap.capability === 'locate.users' || gap.capability === 'locate.byTag'), false);

  const choose = mdmForOperation({
    entityId: entity.entityId,
    namespace: entity.namespace,
    capabilities,
    platformFields: entity.platformFields,
    inputFields: [
      { path: 'id', optional: false, writePrecondition: false },
      { path: 'details.identification.name', optional: false, writePrecondition: false },
    ],
    outputFields: [{ path: 'id' }],
    operation: 'create',
  });
  assert.deepEqual(choose.calls.map(call => call.method), ['get', 'attachRole']);
  assert.equal(choose.calls.find(call => call.method === 'attachRole')?.capabilities.includes('locate.users'), true);
  assert.equal(choose.calls.some(call => call.method === 'listUsers'), false);
});

void test('a role with locate.users is read by id and the get def does not check the role tag', () => {
  const mdm = mdmForOperation({
    entityId: 'OrganizationUser',
    namespace: 'agents',
    capabilities: ['locate.users', 'read.byId', 'locate.byName', 'listLinks'],
    platformFields: ['details.identification.name'],
    inputFields: [{ path: 'id', optional: false, writePrecondition: false }],
    outputFields: [{ path: 'id' }, { path: 'version' }, { path: 'details' }],
    operation: 'get',
  });
  const read = mdm.calls.find(call => call.capabilities.includes('read.byId'));
  assert.equal(read?.method, 'get');
  assert.equal(read?.target, 'entity');
  assert.equal(read?.arguments.find(arg => arg.name === 'mdmId')?.path, 'id');
  assert.equal(read?.arguments.some(arg => arg.name === 'roleTag' || arg.name === 'role' || arg.name === 'type'), false);
  assert.equal(JSON.stringify(read).includes('agents.OrganizationUser'), false);
  assert.equal(mdm.gaps.some(gap => gap.capability === 'read.byId'), false);
});

function one(usecaseId: string): D1UsecaseRequest {
  const request = coreUsecaseRequest();
  request.usecases = request.usecases.filter(item => item.usecaseId === usecaseId);
  request.routes = request.routes.filter(item => item.usecaseRef === usecaseId);
  request.plans = request.plans.filter(item => item.usecaseId === usecaseId);
  return request;
}

function named(call: D1MdmPlannedCall | undefined, name: string): D1MdmArgument | undefined {
  return call?.arguments.find(arg => arg.name === name);
}

function patchKeys(call: D1MdmPlannedCall | undefined): string[] {
  return (call?.arguments || []).filter(arg => arg.role === 'patch').map(arg => arg.name).sort();
}

function valueOf(arg: D1MdmArgument, values: Record<string, unknown>): unknown {
  if (arg.path) return values[arg.path];
  return arg.value;
}

function applyUpdate(
  mdm: D1UsecaseMdm,
  values: Record<string, unknown>,
  seen: Array<{ mdmId: string; expectedVersion: number; patch: Record<string, unknown> }>,
): { mdmId: string; version: number } {
  const call = mdm.calls[0];
  assert.equal(call?.method, 'update');
  const patch: Record<string, unknown> = {};
  for (const arg of call?.arguments || []) {
    if (arg.role === 'patch') patch[arg.name] = valueOf(arg, values);
  }
  const input = {
    mdmId: String(valueOf(named(call, 'mdmId')!, values)),
    expectedVersion: Number(valueOf(named(call, 'expectedVersion')!, values)),
    patch,
  };
  seen.push(input);
  return { mdmId: input.mdmId, version: input.expectedVersion + 1 };
}

function applyList(
  call: D1MdmPlannedCall | undefined,
  values: Record<string, unknown>,
): { items: Array<{ name: string }>; page: number; pageSize: number; total: number } {
  assert.equal(call?.method, 'listByType');
  const type = String(call?.arguments.find(arg => arg.name === 'type')?.value);
  const name = String(valueOf(call!.arguments.find(arg => arg.name === 'name')!, values));
  assert.equal(type, 'agendaClinica.Profissional');
  const items = [{ name }].filter(item => item.name.toLowerCase().includes(name.toLowerCase()));
  return { items, page: 1, pageSize: items.length || 1, total: items.length };
}

function applyGet(call: D1MdmPlannedCall | undefined, values: Record<string, unknown>): { mdmId: string; version: number; details: Record<string, unknown> } {
  assert.equal(call?.method, 'get');
  assert.equal(call?.shape, 'point');
  return { mdmId: String(valueOf(named(call, 'mdmId')!, values)), version: 1, details: {} };
}

class FakeEntity {
  private readonly byDocument = new Map<string, { mdmId: string; version: number }>();
  readonly tags = new Map<string, string[]>();
  private next = 1;

  async findByDocument(docType: string, docId: string): Promise<{ mdmId: string; version: number } | null> {
    return this.byDocument.get(`${docType}\u0000${docId}`) || null;
  }

  async create(details: Record<string, unknown>): Promise<{ mdmId: string; version: number; alreadyExists: boolean; details: Record<string, unknown> }> {
    const key = `${String(details.docType)}\u0000${String(details.docId)}`;
    const found = this.byDocument.get(key);
    if (found) return { mdmId: found.mdmId, version: found.version, alreadyExists: true, details };
    const mdmId = `new-${this.next}`;
    this.next += 1;
    this.byDocument.set(key, { mdmId, version: 1 });
    return { mdmId, version: 1, alreadyExists: false, details };
  }

  async attachRole(mdmId: string, role: string): Promise<{ mdmId: string; version: number }> {
    const tags = this.tags.get(mdmId) || [];
    if (!tags.includes(role)) tags.push(role);
    this.tags.set(mdmId, tags);
    return { mdmId, version: 2 };
  }
}

function replay(usecaseId: string, entityId: string, operation: string, pages: readonly string[]): D1UsecaseRequest {
  const request = coreUsecaseRequest();
  request.contracts = pages.map(pageId => ({
    pageId,
    path: `l2/agendaClinica/web/contracts/${pageId}.defs.ts`,
    source: readFileSync(resolveFixtureFile(path.join(BENCH, `l2/agendaClinica/web/contracts/${pageId}.defs.ts`)), 'utf8'),
  }));
  const ontology = parseD1Source(
    readFileSync(resolveFixtureFile(path.join(BENCH, `l4/agendaClinica/ontology/${entityId}.defs.ts`)), 'utf8'),
    'defs',
  );
  assert.ok(ontology, entityId);
  const entity = request.entities.find(item => item.entityId === entityId);
  assert.ok(entity, entityId);
  const leaves = ontologyLeaves(ontology);
  if (leaves.length) {
    entity.fields = leaves;
    entity.platformFields = platformFieldPaths(ontology);
  }
  for (const marked of writePreconditionPaths(ontology)) {
    const field = entity.fields.find(item => item.name === marked);
    if (field) field.writePrecondition = true;
    else entity.fields.push({ name: marked, type: 'integer', derived: true, writePrecondition: true });
  }
  const routes: D1UsecaseRequest['routes'] = [];
  for (const contract of request.contracts) {
    const matcher = /export const (\w+Route) = ["']([^"']+)["']/g;
    let match: RegExpExecArray | null;
    while ((match = matcher.exec(contract.source))) {
      const route = match[2];
      const tail = route.split('.').pop() || '';
      const raw = tail.slice(3);
      const id = `${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
      if (id !== usecaseId) continue;
      routes.push({ route, page: contract.pageId, kind: tail.startsWith('cmd') ? 'cmd' : 'qry', usecaseRef: usecaseId });
    }
  }
  request.routes = routes;
  request.usecases = [{
    usecaseId,
    entity: entityId,
    operation,
    routes: routes.map(item => item.route),
    defPath: `l1/agendaClinica/layer_2_application/usecases/${usecaseId}.defs.ts`,
  }];
  request.plans = request.usecases.map(usecase => fixturePlan(request, usecase));
  return request;
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

function resolveArg(
  arg: D1MdmArgument,
  values: Record<string, unknown>,
  results: Map<string, Record<string, unknown>>,
): unknown {
  if (arg.origin.kind === 'literal' || arg.origin.kind === 'context') return arg.value;
  if (arg.origin.kind === 'contract') return values[arg.origin.path || ''];
  for (const id of arg.origin.calls || []) {
    const value = results.get(id)?.[arg.origin.path || ''];
    if (hasValue(value)) return value;
  }
  return undefined;
}

function callRuns(
  call: D1MdmPlannedCall,
  values: Record<string, unknown>,
  results: Map<string, Record<string, unknown>>,
): boolean {
  return call.when.every(clause => {
    const value = clause.kind === 'contract'
      ? values[clause.path]
      : results.get(clause.call || '')?.[clause.path];
    return hasValue(value) === clause.present;
  });
}

async function runPlan(
  mdm: D1UsecaseMdm,
  values: Record<string, unknown>,
  store: FakeEntity | { version: number; trace: string[] },
): Promise<{ trace: string[]; mdmId: string; created: { alreadyExists: boolean; details: Record<string, unknown> } | null; conflict: boolean }> {
  const trace: string[] = [];
  const results = new Map<string, Record<string, unknown>>();
  let mdmId = '';
  let created: { alreadyExists: boolean; details: Record<string, unknown> } | null = null;
  let conflict = false;
  for (const call of mdm.calls) {
    if (!callRuns(call, values, results)) continue;
    const args: Record<string, unknown> = {};
    for (const arg of call.arguments) args[arg.name] = resolveArg(arg, values, results);
    trace.push(call.method);
    if (call.method === 'findByDocument' && store instanceof FakeEntity) {
      const found = await store.findByDocument(String(args.docType), String(args.docId));
      results.set(call.id, found ? { mdmId: found.mdmId, version: found.version } : {});
    } else if (call.method === 'create' && store instanceof FakeEntity) {
      const details: Record<string, unknown> = {};
      for (const arg of call.arguments) {
        if (arg.role !== 'patch') continue;
        const value = args[arg.name];
        if (value !== undefined) details[arg.name] = value;
      }
      const row = await store.create(details);
      created = { alreadyExists: row.alreadyExists, details: row.details };
      results.set(call.id, { mdmId: row.mdmId, version: row.version, alreadyExists: row.alreadyExists });
    } else if (call.method === 'attachRole' && store instanceof FakeEntity) {
      mdmId = String(args.mdmId);
      await store.attachRole(mdmId, String(args.role));
      results.set(call.id, { mdmId, version: 2 });
    } else if (call.method === 'update' && !(store instanceof FakeEntity)) {
      store.trace.push('update');
      const expected = Number(args.expectedVersion);
      if (expected !== store.version) conflict = true;
      else store.version += 1;
      results.set(call.id, { mdmId: String(args.mdmId), version: store.version });
    }
  }
  return { trace, mdmId, created, conflict };
}

void test('platform patch keys are MDM_PLATFORM_DETAIL_KEYS minus the engine keys', () => {
  const source = readFileSync(PLATFORM_KEYS_PATH, 'utf8');
  const block = /const\s+MDM_PLATFORM_DETAIL_KEYS\b[\s\S]*?new\s+Set(?:<[^>]*>)?\s*\(\s*\[([\s\S]*?)\]\s*\)/.exec(source);
  assert.ok(block);
  const engine = new Set(['mdmId', 'subtype', 'status', 'moduleTypes', 'tags', 'relationshipRefs', 'mergedInto', 'createdAt', 'updatedAt', 'namespaces']);
  const names = [...block[1].matchAll(/\.\.\.\s*([A-Za-z_][A-Za-z0-9_]*)/g)].map(match => match[1]);
  assert.ok(names.length > 0);
  const quoted: string[] = [];
  for (const name of names) {
    const array = new RegExp(`export\\s+const\\s+${name}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as\\s+const\\b`).exec(source);
    assert.ok(array, name);
    quoted.push(...[...array[1].matchAll(/'([^']+)'/g)].map(match => match[1]));
  }
  const expected = quoted.filter(key => !engine.has(key)).sort();
  assert.ok(expected.length > 0);
  assert.deepEqual([...facadePlatformKeys()].sort(), expected);
  assert.equal(facadePlatformKeys().has('mdmId'), false);
  assert.equal(facadePlatformKeys().has('namespaces'), false);
  assert.equal(facadePlatformKeys().has('privacyConsent'), true);
  assert.equal(facadePlatformKeys().has('registrationDraft'), true);
});

void test('a classification source without a recognizable set fails with the file name', () => {
  assert.throws(
    () => platformKeysFromFacadeText('export const MDM_PLATFORM_DETAIL_KEYS = ["name"];\n'),
    /platformDetailKeys\.ts/,
  );
  assert.throws(
    () => platformKeysFromFacadeText('const MDM_PLATFORM_DETAIL_KEYS = new Set<string>([]);\n'),
    /platformDetailKeys\.ts/,
  );
  assert.throws(
    () => platformKeysFromFacadeText(
      'export const MDM_PLATFORM_DETAIL_KEYS = new Set<string>([...MISSING_KEYS]);\n',
    ),
    /MISSING_KEYS/,
  );
});

void test('a missing classification file fails with the file name', async () => {
  setFacadePlatformKeysForTest(null);
  try {
    assert.throws(() => bindMdm({
      entityId: 'Item',
      namespace: 'estoqueFicticio',
      capabilities: [],
      selected: [],
      platformFields: [],
    }), /platform keys not loaded/);
    await assert.rejects(
      () => loadFacadePlatformKeys(async () => null),
      /platformDetailKeys\.ts/,
    );
    await assert.rejects(
      () => loadFacadePlatformKeys(async () => 'export const MDM_PLATFORM_DETAIL_KEYS = ["name"];\n'),
      /platformDetailKeys\.ts/,
    );
  } finally {
    setFacadePlatformKeysForTest(FACADE_TEXT);
  }
});

async function runCreateOrAttach(
  mdm: D1UsecaseMdm,
  store: FakeEntity,
  values: Record<string, unknown>,
): Promise<{ trace: string[]; mdmId: string; created: { alreadyExists: boolean; details: Record<string, unknown> } | null }> {
  return runPlan(mdm, values, store);
}

// d1_435: the `create` of a role that people are chosen into (locate.users) and that nothing registers (no register.*) gives the role to the user the route chose: read by the id of the input, then attachRole. No person is created.
void test('d1_435: the create of a role with locate.users and no register.* reads the chosen user by id and attaches the role', () => {
  const base = {
    entityId: 'Member',
    namespace: 'team',
    capabilities: ['locate.users', 'read.byId', 'edit.moduleNamespace'],
    platformFields: [] as string[],
    operation: 'create',
    outputFields: [{ path: 'id' }],
  };
  const fields = [{ path: 'id', type: 'uuid', optional: false }, { path: 'details.team.accepts', type: 'boolean', optional: true }];
  const mdm = mdmForOperation({ ...base, inputFields: fields } as never);
  assert.deepEqual(mdm.calls.map(call => call.method), ['get', 'attachRole']);
  assert.equal(mdm.calls.some(call => call.method === 'create' || call.method === 'findByDocument' || call.method === 'findByContact'), false, 'no person is created or searched');
  const attach = mdm.calls[1];
  assert.deepEqual(attach.arguments.map(arg => [arg.name, arg.origin.kind]), [['mdmId', 'prior'], ['role', 'literal']]);
  assert.equal(attach.arguments.find(arg => arg.name === 'role')?.value, 'team.Member');
  assert.deepEqual(mdm.gaps, []);
  // The input has no id: no call is invented, and the gap says why.
  const noId = mdmForOperation({ ...base, inputFields: [{ path: 'details.team.accepts', type: 'boolean', optional: true }] } as never);
  assert.deepEqual(noId.calls, []);
  assert.deepEqual(noId.gaps.map(gap => gap.code), ['MDM_ARGUMENT_UNBOUND']);
  // The contract was not read: the unread gap, no call.
  const unread = mdmForOperation({ ...base, inputFields: null, contractUnread: 'no contract' } as never);
  assert.deepEqual(unread.calls, []);
  assert.deepEqual(unread.gaps.map(gap => gap.code), ['MDM_CONTRACT_UNREAD']);
});

void test('d1_446: an arrival role key is get plus attachRole, and register.createOrAttach is not planned', () => {
  const fields = [{ path: 'Invoice.payerId', type: 'uuid', optional: false }, { path: 'details.identification.name', type: 'string', optional: false }];
  const base = {
    entityId: 'Payer',
    namespace: 'finance',
    capabilities: ['read.byId', 'register.createOrAttach'],
    platformFields: ['details.identification.name'],
    operation: 'create',
    outputFields: [{ path: 'id' }],
    arrivalRoleKey: 'Invoice.payerId',
  };
  const mdm = mdmForOperation({ ...base, inputFields: fields } as never);
  assert.deepEqual(mdm.calls.map(call => call.method), ['get', 'attachRole']);
  assert.equal(mdm.calls.some(call => call.method === 'create' || call.capabilities.includes('register.createOrAttach')), false);
  assert.equal(mdm.calls[0].arguments.find(arg => arg.name === 'mdmId')?.path, 'Invoice.payerId');
  assert.deepEqual(mdm.calls[1]?.when, []);
  assert.deepEqual(mdm.gaps, []);
  const organization = mdmForOperation({ ...base, arrivalRoleKey: 'mdmId', roleSubtype: 'Product', inputFields: [{ path: 'mdmId', type: 'uuid', optional: false }] } as never);
  assert.deepEqual(organization.calls[1]?.when, [{ kind: 'prior', call: 'get', path: 'subtype', present: true, equals: 'Product' }]);
  const noRead = mdmForOperation({ ...base, capabilities: ['register.createOrAttach'], inputFields: fields } as never);
  assert.deepEqual(noRead.calls, []);
  assert.deepEqual(noRead.gaps.map(gap => gap.code), ['MDM_ARGUMENT_UNBOUND']);
});

void test('d1_435: a role with register.createOrAttach keeps its plan, and a role with neither locate.users nor register.* stays with no call', () => {
  const fields = [{ path: 'id', type: 'uuid', optional: false }, { path: 'details.identification.name', type: 'string', optional: false }];
  const registers = mdmForOperation({ entityId: 'Member', namespace: 'team', capabilities: ['locate.users', 'read.byId', 'register.createOrAttach'], platformFields: ['details.identification.name'], operation: 'create', inputFields: fields, outputFields: [{ path: 'id' }] } as never);
  assert.equal(registers.calls.some(call => call.method === 'get'), false, 'the register branch is not the attach-a-user branch');
  assert.equal(registers.calls.some(call => call.method === 'create'), true);
  const without = mdmForOperation({ entityId: 'Member', namespace: 'team', capabilities: ['read.byId', 'edit.moduleNamespace'], platformFields: [], operation: 'create', inputFields: fields, outputFields: [{ path: 'id' }] } as never);
  assert.deepEqual(without.calls, []);
  // The other operations of the same role are not touched.
  const update = mdmForOperation({ entityId: 'Member', namespace: 'team', capabilities: ['locate.users', 'read.byId', 'edit.moduleNamespace'], platformFields: [], operation: 'update', inputFields: fields, outputFields: [{ path: 'id' }] } as never);
  assert.equal(update.calls.some(call => call.method === 'attachRole'), false);
});
