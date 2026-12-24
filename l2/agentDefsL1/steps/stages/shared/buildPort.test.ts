/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { emitPort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { L1_PORT_ENVELOPE_KEYS, assemblePort, buildPort, catalogMethodParams, functionName, portSentence, refusePortFunctionNames, refuseSharedFunctionName, renderPort, tableCapabilityIds, type PortReason } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';

/** The eleven modules that already have an L1. agendaClinica stays out. */
const MODULES = [
  'agents',
  'comandaRestaurante',
  'compras',
  'conteudo',
  'inscricaoEvento',
  'manutencaoFrota',
  'reembolsoDespesas',
  'repoHost',
  'slack',
  'tarefas',
  'telegram',
];

const L4 = fileURLToPath(new URL('../../../../../../mls-102047/l4/', import.meta.url));

function parseDefinition(text: string): Record<string, unknown> {
  const marker = text.indexOf('export const ');
  const start = text.indexOf('{', marker);
  let depth = 0;
  let end = -1;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const value: unknown = JSON.parse(text.slice(start, end + 1));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('definition is not an object');
  return value as Record<string, unknown>;
}

function readDef(file: string): Record<string, unknown> | null {
  try {
    return parseDefinition(readFileSync(file, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error(`${file}: ${(error as Error).message}`);
  }
}

test('d1_479 s5: each catalog id exposes the catalog parameters, and boundBy role stays off the method', () => {
  const catalogs = { mdm, tdm, ddm } as const;
  for (const family of ['mdm', 'tdm', 'ddm'] as const) {
    const signatures = catalogs[family].signatures;
    if (family === 'mdm') {
      assert.deepEqual(Object.keys(signatures).sort(), Object.keys(catalogs[family].capabilities).sort(), family);
    } else {
      for (const id of Object.keys(signatures)) assert.ok(id in catalogs[family].capabilities, `${family} ${id}`);
      for (const [id, hit] of Object.entries(catalogs[family].capabilities)) {
        if (hit.source === 'table' || id === 'read.mdmRecord') assert.ok(id in signatures, `${family} ${id}`);
      }
    }
    for (const [id, signature] of Object.entries(signatures)) {
      const exposed = catalogMethodParams(family, id);
      assert.ok(exposed, id);
      const expected = signature.params.filter(item => item.boundBy !== 'role').map(item => item.name);
      assert.deepEqual(exposed.map(item => item.name), expected, `${family} ${id}`);
      for (const param of exposed) assert.equal(param.boundBy, undefined, `${family} ${id} ${param.name}`);
    }
    assert.equal(catalogMethodParams(family, 'inventada'), null, family);
  }
  assert.deepEqual(catalogMethodParams('mdm', 'locate.byTag'), []);
  assert.deepEqual(catalogMethodParams('tdm', 'update')?.map(item => item.name), ['id', 'expectedVersion', 'patch']);
  assert.equal(catalogMethodParams('mdm', 'delete')?.map(item => item.name).join(','), 'mdmId');
  const tableIds = tableCapabilityIds();
  for (const id of tableIds) {
    assert.ok(catalogMethodParams('tdm', id) ?? catalogMethodParams('ddm', id), id);
  }
});

test('one synthetic capability for each closed reason, and the account closes', () => {
  const entity = {
    entityId: 'Peca',
    kind: 'entity',
    class: 'event',
    capabilities: {
      'create': 'grava',
      'transition': 'parcial e tabela',
      'read.mdmRecord': 'fachada',
      'uniqueKey': 'indice',
      'transaction': 'runtime',
      'telegram.checkBot': 'fora',
      'statusHistory.read': 'faltando',
      'inventada': 'nao existe',
    },
  };
  const port = buildPort('oficina', entity, { externalSystems: [{ id: 'telegram' }] });
  const reasons = Object.fromEntries(port.data.notImplemented.map(item => [item.capability, item.reason])) as Record<string, PortReason>;
  assert.deepEqual(reasons, {
    'uniqueKey': 'schemaConstraint',
    'transaction': 'runtimeService',
    'telegram.checkBot': 'integrationPort',
    'statusHistory.read': 'platformNotReady',
    'inventada': 'notInCatalog',
  });
  const byName = Object.fromEntries(port.data.functions.map(item => [item.function, item]));
  assert.deepEqual(Object.keys(byName).sort(), ['create', 'read_mdmRecord', 'transition']);
  assert.equal(byName.read_mdmRecord.description, 'fachada');
  assert.equal('platform' in byName.read_mdmRecord, false);
  assert.equal(port.data.functions.length + port.data.notImplemented.length, Object.keys(entity.capabilities).length);
  assert.equal(functionName('locate.byTag'), 'locate_byRole');
  assert.equal(functionName('locate.byName'), 'locate_byName');
  assert.equal(functionName('read.byId'), 'read_byId');
  assert.equal(functionName('edit.platformFields'), 'edit_platformFields');
});

test('an mdm role keeps partial catalog ids as functions and stores no platform block', () => {
  const role = {
    entityId: 'Pessoa',
    kind: 'role',
    capabilities: { 'audit': 'x', 'statusHistory.read': 'y', 'locate.byName': 'z' },
  };
  const port = buildPort('oficina', role);
  assert.deepEqual(port.data.notImplemented, []);
  assert.deepEqual(port.data.functions.map(item => item.function), ['audit', 'statusHistory_read', 'locate_byName']);
  for (const item of port.data.functions) assert.equal('platform' in item, false, item.function);
  assert.equal(port.data.functions[0].description, 'x');
  assert.equal(port.data.family, 'mdm');
  assert.deepEqual(port.dependencies, []);
});

test('writeFields names the write params and ignores the L4 phrase and fields the module does not write', () => {
  const table = assemblePort('workshop', {
    entityId: 'Receipt',
    capabilities: { create: 'writes the row', update: 'patches the row' },
    record: {
      fields: {
        amount: { type: 'number', required: true },
        note: { type: 'string', required: false },
        ownerOrg: { type: 'string', required: true },
        total: { type: 'number', required: false, derived: true },
      },
    },
  }, null, { writeFields: ['amount', 'note'] }).port;
  for (const name of ['create', 'update']) {
    const fn = table.data.functions.find(item => item.function === name);
    assert.deepEqual(fn?.writes, ['amount', 'note']);
    const typed = JSON.stringify(fn?.params);
    assert.match(typed, /amount/);
    assert.match(typed, /note/);
    assert.equal(typed.includes('ownerOrg'), false);
    assert.equal(typed.includes('total'), false);
  }
  const created = table.data.functions.find(item => item.function === 'create')?.params[0]?.type;
  assert.equal(created, '{ amount: number; note?: string }');
  const patch = table.data.functions.find(item => item.function === 'update')?.params.find(item => item.name === 'patch')?.type;
  assert.equal(patch, '{ amount?: number; note?: string | null }');

  const member = assemblePort('workshop', {
    entityId: 'Member',
    kind: 'role',
    subtype: 'Member',
    roleTag: 'member',
    capabilities: {
      'register.createOrAttach': 'registers the person',
      'edit.platformFields': 'changes the plate and the nickname',
      'edit.moduleNamespace': 'changes the badge',
    },
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            identification: {
              type: 'object',
              fields: {
                name: { type: 'string', required: true, title: 'Name' },
                plate: { type: 'string', required: false, title: 'Plate' },
              },
            },
            member: {
              type: 'object',
              fields: {
                nickname: { type: 'string', required: false, title: 'Nickname' },
              },
            },
            general: {
              type: 'object',
              fields: {
                organization: { type: 'string', required: true, title: 'Organization' },
              },
            },
            workshop: {
              type: 'object',
              fields: {
                badge: { type: 'string', required: false },
                score: { type: 'number', required: false, derived: true },
              },
            },
          },
        },
      },
    },
  }, null, {
    writeFields: ['details.identification.plate', 'details.workshop.badge'],
  }).port;
  const platform = member.data.functions.find(item => item.function === 'edit_platformFields');
  const platformPatch = platform?.params.find(item => item.name === 'patch')?.type ?? '';
  assert.deepEqual(platform?.writes, ['identification.plate']);
  assert.match(platformPatch, /plate/);
  assert.equal(platformPatch.includes('nickname'), false);
  assert.equal(platformPatch.includes('name'), false);
  const written = JSON.stringify(member.data.functions.map(item => ({ params: item.params, writes: item.writes })));
  assert.equal(written.includes('organization'), false);
  assert.equal(written.includes('score'), false);
  assert.equal(written.includes('nickname'), false);
  const registered = member.data.functions.find(item => item.function === 'register_createOrAttach');
  assert.deepEqual(registered?.writes, ['identification.plate']);
  assert.match(JSON.stringify(registered?.params), /plate/);
  assert.equal(JSON.stringify(registered?.params).includes('nickname'), false);
  const namespace = member.data.functions.find(item => item.function === 'edit_moduleNamespace');
  assert.deepEqual(namespace?.writes, ['details.workshop.badge']);
  assert.match(namespace?.params.find(item => item.name === 'patch')?.type ?? '', /badge/);
  assert.equal((namespace?.params.find(item => item.name === 'patch')?.type ?? '').includes('score'), false);
});

test('the eleven modules close declared = functions + reasons', () => {
  const byReason: Record<string, number> = {};
  const notReadyById: Record<string, number> = {};
  const missing: string[] = [];
  const unnamedPlatform: string[] = [];
  let declared = 0;
  let functions = 0;
  let entities = 0;
  for (const moduleName of MODULES) {
    const ontology = path.join(L4, moduleName, 'ontology');
    const integration = readDef(path.join(L4, moduleName, 'integration.defs.ts'));
    const files = readdirSync(ontology).filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts');
    const moduleEntities = files.map(file => readDef(path.join(ontology, file))).filter((entity): entity is Record<string, unknown> => !!entity && typeof entity.entityId === 'string');
    for (const entity of moduleEntities) {
      entities += 1;
      const built = assemblePort(moduleName, entity, integration, { entities: moduleEntities });
      const port = built.port;
      for (const gap of built.genericSignatures) {
        if (gap.missing === 'platformFields') unnamedPlatform.push(`${moduleName}.${gap.entityId}`);
      }
      const names = [
        // `assign_role` and `list_contacts` are second functions of one declared capability (d1_559).
        ...port.data.functions.filter(item => item.function !== 'assign_role' && item.function !== 'list_contacts').map(item => item.capability),
        ...port.data.notImplemented.map(item => item.capability),
      ];
      const declaredIds = Object.keys((entity.capabilities ?? {}) as Record<string, unknown>);
      assert.deepEqual(names.sort(), [...declaredIds].sort(), `${moduleName}.${entity.entityId}`);
      assert.equal(new Set(names).size, names.length, `${moduleName}.${entity.entityId}`);
      declared += names.length;
      functions += port.data.functions.filter(item => item.function !== 'assign_role' && item.function !== 'list_contacts').length;
      for (const gap of port.data.notImplemented) {
        byReason[gap.reason] = (byReason[gap.reason] ?? 0) + 1;
        if (gap.reason === 'platformNotReady') notReadyById[gap.capability] = (notReadyById[gap.capability] ?? 0) + 1;
        if (gap.reason === 'notInCatalog') missing.push(`${moduleName} ${entity.entityId} ${gap.capability}`);
      }
    }
  }
  assert.equal(entities > 0, true);
  assert.equal(functions + Object.values(byReason).reduce((sum, n) => sum + n, 0), declared);
  assert.deepEqual(unnamedPlatform, ['reembolsoDespesas.GestorEquipe']);
  console.log(JSON.stringify({ modules: MODULES.length, entities, declared, functions, byReason, notReadyById, notInCatalog: missing }, null, 2));
});

test('the rendered port is an envelope and dependencies stay empty', () => {
  const entity = { entityId: 'Peca', class: 'event', capabilities: { create: 'grava' } };
  const project = 102099;
  const withTable = buildPort('oficina', entity, null, { project, sourceFile: 'l4/oficina/ontology/Peca.defs.ts' });
  assert.deepEqual(Object.keys(withTable), [...L1_PORT_ENVELOPE_KEYS]);
  assert.equal(withTable.schemaVersion, '2026-09-24-d1-definition-v2');
  assert.equal(withTable.artifactType, 'l1Port');
  assert.equal(withTable.artifactId, 'PecaPort');
  assert.equal(withTable.status, 'pending');
  assert.deepEqual(withTable.dependencies, []);
  assert.equal(withTable.data.source, '_102099_/l4/oficina/ontology/Peca.defs.ts');
  assert.equal(withTable.data.generatedBy, 'agentDefsL1');
  assert.equal(withTable.data.family, 'tdm');
  assert.equal(withTable.data.entityType, 'event');
  const text = renderPort(withTable, project);
  assert.match(text, /export const definition = /);
  assert.match(text, /fileReference="_102099_\/l1\/oficina\/layer_2_application\/ports\/PecaPort.defs.ts"/);
});

test('a ddm table declaration is a schema constraint and read.window stays a function', () => {
  const entity = {
    entityId: 'Serie',
    class: 'derived',
    source: '/_102034_/l4/ontology/ddm.defs.ts',
    capabilities: {
      'aggregate.byWindow': 'vista',
      'store.timeSeries': 'serie',
      'refresh': 'politica',
      'rebuild': 'recria',
      'resample': 'outra',
      'retain': 'retencao',
      'backfill': 'faltando no catalogo e ainda assim declaracao',
      'read.window': 'leitura',
      'count': 'contagem',
    },
  };
  const port = buildPort('oficina', entity);
  const reasons = Object.fromEntries(port.data.notImplemented.map(item => [item.capability, item.reason]));
  assert.equal(reasons['aggregate.byWindow'], 'schemaConstraint');
  assert.equal(reasons['store.timeSeries'], 'schemaConstraint');
  assert.equal(reasons['refresh'], 'schemaConstraint');
  assert.equal(reasons['rebuild'], 'schemaConstraint');
  assert.equal(reasons['resample'], 'schemaConstraint');
  assert.equal(reasons['retain'], 'schemaConstraint');
  assert.equal(reasons.backfill, 'schemaConstraint');
  assert.deepEqual(port.data.functions.map(item => item.capability), ['read.window', 'count']);
  assert.equal(port.data.family, 'ddm');
});

test('an mdm role names one function per declared capability and stores no platform block', () => {
  const role = {
    entityId: 'Pessoa',
    kind: 'role',
    subtype: 'Person',
    capabilities: { 'read.byId': 'a', 'inactivate': 'b', 'register.createOrAttach': 'c', 'locate.users': 'd' },
  };
  const port = buildPort('oficina', role);
  assert.equal(port.data.entityType, 'Person');
  assert.deepEqual(port.data.functions.map(item => item.function), [
    'read_byId',
    'inactivate',
    'register_createOrAttach',
    'locate_users',
  ]);
  for (const item of port.data.functions) assert.equal('platform' in item, false, item.function);
});

test('two capabilities that share a function name are refused and nothing is named twice', () => {
  assert.throws(() => refuseSharedFunctionName('Peca', ['a.b', 'a_b']), /a_b names both a\.b and a_b/);
  assert.throws(
    () => refusePortFunctionNames('Peca', [{ capability: 'edit.update', function: 'update' }]),
    /update is not edit\.update with '\.' replaced by '_'/u,
  );
});

function fixtureEntity(file: string): Record<string, unknown> {
  const text = readFileSync(fileURLToPath(new URL(`../../../fixtures/manutencaoFrota/input/l4/manutencaoFrota/ontology/${file}`, import.meta.url)), 'utf8');
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function frotaEntities(): Record<string, unknown>[] {
  const ontology = fileURLToPath(new URL('../../../fixtures/manutencaoFrota/input/l4/manutencaoFrota/ontology/', import.meta.url));
  return readdirSync(ontology)
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .map(name => fixtureEntity(name));
}

test('d1_472 s5c: the record keeps to, min and derived from the L4, and nothing else', () => {
  const entities = frotaEntities();
  const port = buildPort('manutencaoFrota', fixtureEntity('Abastecimento.defs.ts'), null, { entities });
  const byName = Object.fromEntries(port.data.record.fields.map(field => [field.name, field]));
  assert.deepEqual(byName.veiculoId.to, ['Veiculo']);
  assert.equal(byName['details.litros'].min, 0);
  assert.equal(byName.id.derived, true);
  assert.equal('to' in byName.id, false);
  assert.equal('min' in byName.id, false);
  assert.equal('max' in byName.id, false);
  assert.equal('derived' in byName.data, false);
  assert.equal('to' in byName.data, false);
});

test('d1_472 s5b: frota functions carry typed params and returns', () => {
  const entities = frotaEntities();
  const built = entities.map(entity => assemblePort('manutencaoFrota', entity, null, { entities }));
  const ports = built.map(item => item.port);
  const gaps = ports.flatMap(port => port.data.functions
    .filter(fn => (fn.params.length === 0 && fn.capability !== 'register.self' && fn.capability !== 'locate.byTag') || !fn.returns || /\bunknown\b/u.test(`${fn.returns} ${fn.params.map(param => param.type).join(' ')}`))
    .map(fn => `${port.data.entityId}.${fn.capability}`));
  assert.deepEqual(gaps, []);
  assert.deepEqual(built.flatMap(item => item.genericSignatures), [
    {
      entityId: 'OrdemManutencao',
      capability: 'locate.byText',
      missing: 'searchFields',
      reason: 'the L4 does not carry the search fields structured (only prose in the description)',
    },
  ]);
  const abastecimento = ports.find(port => port.data.entityId === 'Abastecimento');
  const readMdm = abastecimento?.data.functions.find(fn => fn.function === 'read_mdmRecord');
  assert.deepEqual(readMdm?.params, [{ name: 'veiculoId', type: 'string' }]);
  assert.equal(readMdm?.returns, 'VeiculoRecord | null');
  const ordem = ports.find(port => port.data.entityId === 'OrdemManutencao');
  const list = ordem?.data.functions.find(fn => fn.function === 'listByForeignKey');
  assert.equal(list?.params.find(param => param.name === 'field')?.type, '"veiculoId" | "planoManutencaoId"');
  const generic = ports.flatMap(port => port.data.functions.filter(fn => fn.capability === 'locate.byText').map(() => 'locate.byText'));
  assert.deepEqual(generic, ['locate.byText']);
});

test('d1_472 s5e: locate.byText says the L4 has no structured search fields', () => {
  const ontology = fileURLToPath(new URL('../../../fixtures/manutencaoFrota/input/l4/manutencaoFrota/ontology/', import.meta.url));
  const files = readdirSync(ontology).filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts');
  const entities = frotaEntities();
  const built = files.map(name => {
    const sourceText = readFileSync(path.join(ontology, name), 'utf8');
    return assemblePort('manutencaoFrota', fixtureEntity(name), null, {
      sourceFile: `l4/manutencaoFrota/ontology/${name}`,
      sourceText,
      entities,
    });
  });
  const marked = built.flatMap(item => item.port.data.functions.filter(fn => fn.missingFromL4).map(fn => `${item.port.data.entityId}.${fn.function}`));
  assert.deepEqual(marked, ['OrdemManutencao.locate_byText']);
  const ordem = built.find(item => item.port.data.entityId === 'OrdemManutencao');
  const fn = ordem?.port.data.functions.find(item => item.function === 'locate_byText');
  assert.ok(fn);
  assert.deepEqual(fn.missingFromL4, ['searchFields']);
  assert.deepEqual(fn.params.map(param => param.name), ['text']);
  assert.equal(fn.params[0]?.type, 'string');
  assert.equal(fn.returns, 'Row[]');
  assert.equal(fn.description.includes('descrição'), true);
  const sourceText = readFileSync(path.join(ontology, 'OrdemManutencao.defs.ts'), 'utf8');
  const line = sourceText.slice(0, sourceText.indexOf('"locate.byText"')).split('\n').length;
  assert.deepEqual(ordem?.genericSignatures, [{
    entityId: 'OrdemManutencao',
    capability: 'locate.byText',
    missing: 'searchFields',
    reason: 'the L4 does not carry the search fields structured (only prose in the description)',
    file: 'l4/manutencaoFrota/ontology/OrdemManutencao.defs.ts',
    line,
  }]);
  const listed = assemblePort('sample', {
    entityId: 'Nota',
    capabilities: { 'locate.byText': 'Finds a note by the words of its title.' },
    storage: { searchFields: ['title', 'body'] },
    record: { fields: {} },
  });
  const found = listed.port.data.functions.find(item => item.function === 'locate_byText');
  assert.equal(found?.missingFromL4, undefined);
  assert.equal(found?.params.find(param => param.name === 'fields')?.type, '"title" | "body"');
  assert.deepEqual(listed.genericSignatures, []);
});

test('d1_472 s6a: read.mdmRecord takes the mdm key value and returns null', () => {
  const entities = frotaEntities();
  const built = entities.map(entity => assemblePort('manutencaoFrota', entity, null, { entities }));
  const read = (entityId: string) => {
    const port = built.find(item => item.port.data.entityId === entityId);
    return port?.port.data.functions.find(fn => fn.function === 'read_mdmRecord');
  };
  const abastecimento = read('Abastecimento');
  assert.deepEqual(abastecimento?.params, [{ name: 'veiculoId', type: 'string' }]);
  assert.equal(abastecimento?.returns, 'VeiculoRecord | null');
  for (const entityId of ['OrdemManutencao', 'PlanoManutencao']) {
    const fn = read(entityId);
    assert.deepEqual(fn?.params, [{ name: 'veiculoId', type: 'string' }]);
    assert.equal(fn?.returns, 'VeiculoRecord | null');
    assert.equal(JSON.stringify(fn).includes('planoManutencaoId'), false);
    assert.equal(JSON.stringify(fn).includes('PlanoManutencaoRecord'), false);
  }
  const two = assemblePort('sample', {
    entityId: 'Nota',
    capabilities: { 'read.mdmRecord': 'Reads both master records.' },
    relationships: {
      pessoa: { mode: 'fk', to: 'Pessoa', via: 'Nota.pessoaId', direction: 'to' },
      veiculo: { mode: 'fk', to: 'Veiculo', via: 'Nota.veiculoId', direction: 'to' },
      plano: { mode: 'fk', to: 'Plano', via: 'Nota.planoId', direction: 'to' },
    },
  }, null, {
    entities: [
      { entityId: 'Nota' },
      { entityId: 'Pessoa', kind: 'role', source: '/_102034_/l4/ontology/mdm.defs.ts' },
      { entityId: 'Veiculo', source: '/_102034_/l4/ontology/mdm.defs.ts' },
      { entityId: 'Plano', class: 'event' },
    ],
  });
  const both = two.port.data.functions.find(fn => fn.function === 'read_mdmRecord');
  assert.deepEqual(both?.params, [
    { name: 'field', type: '"pessoaId" | "veiculoId"' },
    { name: 'value', type: 'string' },
  ]);
  assert.equal(both?.returns, 'PessoaRecord | VeiculoRecord | null');
  const none = assemblePort('sample', {
    entityId: 'Nota',
    capabilities: { 'read.mdmRecord': 'No master record.' },
    relationships: {
      plano: { mode: 'fk', to: 'Plano', via: 'Nota.planoId', direction: 'to' },
    },
  }, null, {
    entities: [
      { entityId: 'Nota' },
      { entityId: 'Plano', class: 'event' },
    ],
  });
  const dropped = none.port.data.functions.find(fn => fn.function === 'read_mdmRecord');
  assert.deepEqual(dropped?.params, []);
  assert.equal(dropped?.returns, 'null');
  assert.equal(dropped?.returns.includes('unknown'), false);
  assert.deepEqual(dropped?.missingFromL4, ['the L4 declares read.mdmRecord and no fk reaches an mdm entity']);
  assert.equal(none.genericSignatures[0]?.reason, 'the L4 declares read.mdmRecord and no fk reaches an mdm entity');
  assert.throws(
    () => assemblePort('sample', {
      entityId: 'Nota',
      capabilities: { 'read.mdmRecord': 'Missing target.' },
      relationships: {
        ghost: { mode: 'fk', to: 'Ghost', via: 'Nota.ghostId', direction: 'to' },
      },
    }, null, { entities: [{ entityId: 'Nota' }] }),
    /cannot tell the family of Ghost/,
  );
});

test('d1_472 s6b: derived fields stay out of create and of the update patch', () => {
  const entities = frotaEntities();
  const options = { entities };
  const abastecimento = assemblePort('manutencaoFrota', fixtureEntity('Abastecimento.defs.ts'), null, options).port;
  const plano = assemblePort('manutencaoFrota', fixtureEntity('PlanoManutencao.defs.ts'), null, options).port;
  const ordem = assemblePort('manutencaoFrota', fixtureEntity('OrdemManutencao.defs.ts'), null, options).port;
  const omit = 'Omit<Row, "id" | "version">';
  for (const port of [abastecimento, plano]) {
    const create = port.data.functions.find(fn => fn.function === 'create');
    assert.equal(create?.params.find(param => param.name === 'record')?.type, omit, port.artifactId);
  }
  for (const port of [plano, ordem]) {
    const update = port.data.functions.find(fn => fn.function === 'update');
    const patch = update?.params.find(param => param.name === 'patch')?.type ?? '';
    assert.equal(patch.startsWith('Partial<'), false, port.artifactId);
    assert.equal(patch.includes('"id"'), false, port.artifactId);
    assert.equal(patch.includes('version'), false, port.artifactId);
  }
  const synthetic = assemblePort('sample', {
    entityId: 'Nota',
    class: 'table',
    capabilities: { create: 'Creates a note.', update: 'Patches a note.' },
    record: {
      fields: {
        id: { type: 'uuid', derived: true },
        stamp: { type: 'string', derived: true },
        title: { type: 'string', required: true },
      },
    },
  }).port;
  const created = synthetic.data.functions.find(fn => fn.function === 'create');
  assert.equal(created?.params[0]?.type, 'Omit<Row, "id" | "stamp">');
  const patched = synthetic.data.functions.find(fn => fn.function === 'update');
  assert.equal(patched?.params.find(param => param.name === 'patch')?.type, '{ title?: string }');
});

test('d1_472 s1r2: the two edits of Veiculo write different fields', () => {
  const entity = fixtureEntity('Veiculo.defs.ts');
  const port = buildPort('manutencaoFrota', entity);
  const edits = Object.fromEntries(port.data.functions.filter(item => item.writes).map(item => [item.function, item.writes]));
  assert.deepEqual(edits.edit_platformFields, [
    'identification.name',
    'assetVehicle.plate',
    'assetVehicle.model',
    'assetVehicle.year',
  ]);
  assert.deepEqual(edits.edit_moduleNamespace, [
    'details[manutencaoFrota]',
    'details.manutencaoFrota.motoristaId',
  ]);
  assert.notDeepEqual(edits.edit_platformFields, edits.edit_moduleNamespace);
});

test('d1_472 s6c: platform edit and register follow the fields the record declares', () => {
  const entities = frotaEntities();
  const veiculo = assemblePort('manutencaoFrota', fixtureEntity('Veiculo.defs.ts'), null, { entities }).port;
  const edit = veiculo.data.functions.find(fn => fn.function === 'edit_platformFields');
  const writes = [
    'identification.name',
    'assetVehicle.plate',
    'assetVehicle.model',
    'assetVehicle.year',
  ];
  assert.deepEqual(edit?.writes, writes);
  const patch = edit?.params.find(param => param.name === 'patch')?.type ?? '';
  assert.match(patch, /identification\?: \{ name\?: string \}/u);
  assert.equal(patch.includes('countryCode'), false);
  assert.match(patch, /assetVehicle\?: \{ plate\?: string; model\?: string; year\?: number \}/u);
  assert.equal(patch.includes('addresses'), false);
  assert.equal(patch.includes('consent'), false);
  assert.equal(patch.includes('document'), false);
  const created = veiculo.data.functions.find(fn => fn.function === 'register_createOrAttach');
  assert.deepEqual(created?.params.map(param => param.name), ['identification', 'assetVehicle']);
  assert.match(created?.params[0]?.type ?? '', /name: string; countryCode: string/u);
  assert.match(created?.params[1]?.type ?? '', /plate: string; model: string; year: number/u);
  assert.equal(created?.params.some(param => param.name === 'document' || param.name === 'docType' || param.name === 'docId'), false);

  const person = fixtureEntity('Motorista.defs.ts');
  person.capabilities = {
    ...(person.capabilities as Record<string, string>),
    'edit.platformFields': 'Edits the person fields the record declares.',
    'register.createOrAttach': 'Registers the person from the record.',
  };
  const motorista = assemblePort('manutencaoFrota', person, null, { entities });
  const personEdit = motorista.port.data.functions.find(fn => fn.function === 'edit_platformFields');
  assert.deepEqual(personEdit?.writes, []);
  assert.deepEqual(personEdit?.missingFromL4, ['platformFields']);
  assert.equal(personEdit?.params.find(param => param.name === 'patch')?.type, 'Record<string, never>');
  assert.equal(JSON.stringify(personEdit?.writes).includes('addresses'), false);
  assert.equal(JSON.stringify(personEdit?.writes).includes('person.'), false);
  const personRegister = motorista.port.data.functions.find(fn => fn.function === 'register_createOrAttach');
  assert.match(personRegister?.params.find(param => param.name === 'identification')?.type ?? '', /name: string/u);
  assert.equal(personRegister?.params.find(param => param.name === 'document')?.optional, true);
});

test('d1_472 s7: edit.platformFields writes only the fields the L4 phrase names', () => {
  // Match rule: one word of the clause before " · " (lower case, accents removed, no stop-word list)
  // equals the field's own name, the whole title, or the first word of the title.
  // "nome" matches the first word of "Nome do veículo"; "país" is not in the phrase, so countryCode stays out.
  const entities = frotaEntities();
  const veiculo = assemblePort('manutencaoFrota', fixtureEntity('Veiculo.defs.ts'), null, { entities }).port;
  const edit = veiculo.data.functions.find(fn => fn.function === 'edit_platformFields');
  const writes = [
    'identification.name',
    'assetVehicle.plate',
    'assetVehicle.model',
    'assetVehicle.year',
  ];
  assert.deepEqual(edit?.writes, writes);
  const patch = edit?.params.find(param => param.name === 'patch')?.type ?? '';
  assert.match(patch, /name\?: string/u);
  assert.match(patch, /plate\?: string/u);
  assert.match(patch, /model\?: string/u);
  assert.match(patch, /year\?: number/u);
  assert.equal(patch.includes('countryCode'), false);
  const created = veiculo.data.functions.find(fn => fn.function === 'register_createOrAttach');
  assert.match(created?.params.find(param => param.name === 'identification')?.type ?? '', /countryCode: string/u);

  const synthetic = assemblePort('sample', {
    entityId: 'Peca',
    kind: 'role',
    subtype: 'AssetVehicle',
    capabilities: { 'edit.platformFields': 'Altera só a placa do item.' },
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            assetVehicle: {
              type: 'object',
              fields: {
                plate: { type: 'string', title: 'Placa' },
                model: { type: 'string', title: 'Modelo' },
                year: { type: 'integer', title: 'Ano' },
              },
            },
          },
        },
      },
    },
  }).port;
  const one = synthetic.data.functions.find(fn => fn.function === 'edit_platformFields');
  assert.deepEqual(one?.writes, ['assetVehicle.plate']);
  assert.equal((one?.params.find(param => param.name === 'patch')?.type ?? '').includes('model'), false);

  const gestorFile = path.join(L4, 'reembolsoDespesas/ontology/GestorEquipe.defs.ts');
  const gestorText = readFileSync(gestorFile, 'utf8');
  const gestorEntity = parseDefinition(gestorText);
  const ontology = path.join(L4, 'reembolsoDespesas/ontology');
  const gestorPeers = readdirSync(ontology)
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .map(name => readDef(path.join(ontology, name)))
    .filter((entity): entity is Record<string, unknown> => !!entity);
  const gestor = assemblePort('reembolsoDespesas', gestorEntity, null, {
    entities: gestorPeers,
    sourceFile: 'l4/reembolsoDespesas/ontology/GestorEquipe.defs.ts',
    sourceText: gestorText,
  });
  const phrase = (gestorEntity.capabilities as Record<string, string>)['edit.platformFields'];
  const editGestor = gestor.port.data.functions.find(fn => fn.function === 'edit_platformFields');
  assert.deepEqual(editGestor?.writes, []);
  assert.deepEqual(editGestor?.missingFromL4, ['platformFields']);
  assert.equal(editGestor?.params.find(param => param.name === 'patch')?.type, 'Record<string, never>');
  assert.equal(editGestor?.description, phrase);
  const line = gestorText.slice(0, gestorText.indexOf('"edit.platformFields"')).split('\n').length;
  assert.deepEqual(gestor.genericSignatures.filter(gap => gap.capability === 'edit.platformFields'), [{
    entityId: 'GestorEquipe',
    capability: 'edit.platformFields',
    missing: 'platformFields',
    reason: `platform fields are not named in the L4: ${phrase}`,
    file: 'l4/reembolsoDespesas/ontology/GestorEquipe.defs.ts',
    line,
  }]);

  const namedPerson = fixtureEntity('Motorista.defs.ts');
  namedPerson.capabilities = {
    ...(namedPerson.capabilities as Record<string, string>),
    'edit.platformFields': 'Altera subtipo, nome e status.',
  };
  const named = assemblePort('manutencaoFrota', namedPerson, null, { entities }).port;
  assert.deepEqual(
    named.data.functions.find(fn => fn.function === 'edit_platformFields')?.writes,
    ['identification.subtype', 'identification.name', 'identification.status'],
  );
});

test('d1_473 s4d1: orderBy is the runtime object of indexed columns', () => {
  const entities = frotaEntities();
  const options = { entities };
  const expected: Record<string, string> = {
    'Abastecimento.defs.ts': '{ field: "id" | "veiculoId" | "data"; direction: "asc" | "desc" }',
    'OrdemManutencao.defs.ts': '{ field: "id" | "veiculoId" | "planoManutencaoId" | "motivo" | "dataEntrada" | "dataSaida"; direction: "asc" | "desc" }',
    'PlanoManutencao.defs.ts': '{ field: "id" | "veiculoId"; direction: "asc" | "desc" }',
  };
  for (const [name, type] of Object.entries(expected)) {
    const port = assemblePort('manutencaoFrota', fixtureEntity(name), null, options).port;
    const fn = port.data.functions.find(item => item.function === 'locate_byColumn');
    assert.equal(fn?.params.find(param => param.name === 'orderBy')?.type, type, name);
    assert.equal(fn?.params.find(param => param.name === 'orderBy')?.optional, true, name);
  }
  for (const name of ['Veiculo.defs.ts', 'Motorista.defs.ts']) {
    const port = assemblePort('manutencaoFrota', fixtureEntity(name), null, options).port;
    for (const fn of port.data.functions) {
      assert.equal(fn.params.some(param => param.name === 'orderBy'), false, `${name} ${fn.function}`);
    }
  }
});

test('d1_472 s6d: column locate returns the page envelope and user locate returns nextCursor', () => {
  const entities = frotaEntities();
  const options = { entities };
  const envelope = '{ items: Row[]; pageSize: number }';
  for (const name of ['Abastecimento.defs.ts', 'OrdemManutencao.defs.ts']) {
    const port = assemblePort('manutencaoFrota', fixtureEntity(name), null, options).port;
    const fn = port.data.functions.find(item => item.function === 'locate_byColumn');
    assert.equal(fn?.returns, envelope, name);
    assert.equal(fn?.missingFromCatalog, undefined, name);
  }
  const motorista = assemblePort('manutencaoFrota', fixtureEntity('Motorista.defs.ts'), null, options).port;
  const users = motorista.data.functions.find(item => item.function === 'locate_users');
  assert.equal(users?.returns, '{ items: Array<Row & { loginEmail?: string }>; nextCursor?: string }');
  assert.equal(users?.params.find(param => param.name === 'roleTagMode')?.type, '"with" | "without"');
  assert.equal(users?.params.find(param => param.name === 'status')?.type, '"Active" | "Inactive" | "Merged" | "Blocked" | "all"');
  assert.equal(users?.missingFromCatalog, undefined);
  assert.equal(ddm.signatures['read.window'].returns, 'Row[]');
  assert.equal(tdm.signatures['locate.byText'].returns, 'Row[]');
  assert.equal(mdm.signatures['locate.byName'].returns, 'Row[]');
});

test('d1_472 s8: derived stays out of every write, a catalog field the record does not declare stays out, and a role with nothing to store assigns the tag', () => {
  const entities = frotaEntities();
  const options = { entities };
  const names = ['Abastecimento.defs.ts', 'Motorista.defs.ts', 'OrdemManutencao.defs.ts', 'PlanoManutencao.defs.ts', 'Veiculo.defs.ts'];
  const writeIds = new Set(['create', 'update']);
  for (const name of names) {
    const port = assemblePort('manutencaoFrota', fixtureEntity(name), null, options).port;
    const derived = port.data.record.fields.filter(field => field.derived === true).map(field => field.name);
    for (const fn of port.data.functions) {
      const writes = fn.capability.startsWith('edit.') || fn.capability.startsWith('register.') || writeIds.has(fn.capability);
      if (!writes) continue;
      for (const path of derived) {
        assert.equal(fn.writes?.includes(path) ?? false, false, `${name} ${fn.function} writes ${path}`);
        const leaf = path.split('.').pop() ?? path;
        for (const param of fn.params) {
          if (param.name === 'where' || param.name === 'id' || param.name === 'mdmId') continue;
          if (param.type.startsWith('Omit<')) continue;
          assert.equal(new RegExp(`\\b${leaf}\\??:`).test(param.type), false, `${name} ${fn.function} ${param.name} ${path}`);
        }
      }
    }
  }

  const veiculo = assemblePort('manutencaoFrota', fixtureEntity('Veiculo.defs.ts'), null, options).port;
  const veiculoNamespace = veiculo.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.deepEqual(veiculoNamespace?.writes, ['details[manutencaoFrota]', 'details.manutencaoFrota.motoristaId']);
  assert.match(veiculoNamespace?.params.find(param => param.name === 'patch')?.type ?? '', /motoristaId\?: string/u);
  assert.equal((veiculoNamespace?.params.find(param => param.name === 'patch')?.type ?? '').includes('quilometragemAtual'), false);
  const veiculoRegister = veiculo.data.functions.find(fn => fn.function === 'register_createOrAttach');
  assert.equal(veiculoRegister?.params.some(param => param.name === 'document'), false);

  const motorista = assemblePort('manutencaoFrota', fixtureEntity('Motorista.defs.ts'), null, options).port;
  const role = motorista.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.deepEqual(role?.params.map(param => param.name), ['mdmId', 'assign']);
  assert.equal(role?.params.find(param => param.name === 'assign')?.type, 'boolean');
  assert.equal(role?.params.some(param => param.name === 'patch'), false);
  assert.deepEqual(role?.writes, ['roleTag:manutencaoFrota.Motorista']);
  assert.deepEqual(role?.missingFromCatalog, ['removeRole']);

  const agentOntology = path.join(L4, 'agents/ontology');
  const agentEntities = readdirSync(agentOntology)
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .map(name => readDef(path.join(agentOntology, name)))
    .filter((entity): entity is Record<string, unknown> => !!entity);
  const agentTool = assemblePort('agents', agentEntities.find(entity => entity.entityId === 'AgentTool') ?? {}, null, { entities: agentEntities }).port;
  const created = agentTool.data.functions.find(fn => fn.function === 'create');
  const recordType = created?.params.find(param => param.name === 'record')?.type ?? '';
  assert.match(recordType, /Omit<Row\["details"\], "decidedAt" \| "toolName" \| "toolRemoved">/u);
  assert.equal(/\bdecidedAt\??:/u.test(recordType), false);
  assert.equal(/\btoolName\??:/u.test(recordType), false);
  assert.equal(/\btoolRemoved\??:/u.test(recordType), false);

  assert.throws(
    () => assemblePort('sample', {
      entityId: 'Nota',
      kind: 'role',
      capabilities: { 'edit.moduleNamespace': 'Changes the namespace.' },
      record: { fields: { details: { type: 'object', fields: { sample: { type: 'object', fields: { score: { type: 'integer', derived: true } } } } } } },
    }),
    /no roleTag/,
  );
});

test('d1_477 s1ia: an altering patch adds null only on optional leaves inside details', () => {
  const fields = {
    details: {
      type: 'object',
      required: true,
      fields: {
        note: { type: 'string' },
        tag: { type: 'string' },
        code: { type: 'string', required: true },
        total: { type: 'number', derived: true },
      },
    },
  };
  const table = assemblePort('ledger', {
    entityId: 'Entry',
    class: 'table',
    capabilities: { create: 'Creates an entry.', update: 'Patches an entry.' },
    record: { fields },
  }).port;
  const patch = table.data.functions.find(fn => fn.function === 'update')?.params.find(param => param.name === 'patch')?.type;
  assert.equal(patch, '{ details?: { note?: string | null; tag?: string | null; code?: string } }');
  const created = table.data.functions.find(fn => fn.function === 'create')?.params[0]?.type ?? '';
  assert.equal(created, 'Row & { details: Omit<Row["details"], "total"> }');
  assert.equal(created.includes('| null'), false);

  const role = assemblePort('ledger', {
    entityId: 'Clerk',
    kind: 'role',
    capabilities: { 'edit.moduleNamespace': 'Changes the namespace.' },
    record: { fields: { details: { type: 'object', fields: { ledger: { type: 'object', fields: fields.details.fields } } } } },
  }).port;
  const edit = role.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.equal(
    edit?.params.find(param => param.name === 'patch')?.type,
    '{ details: { ledger?: { note?: string | null; tag?: string | null; code?: string } } }',
  );
  const recordSource = emitPort(table, 102099);
  const recordBlock = recordSource.split('export interface EntryPort')[0] ?? '';
  assert.match(recordBlock, /note\?: string;/u);
  assert.equal(recordBlock.includes('| null'), false);
  assert.match(recordSource, /note\?: string \| null/u);
  const dir = mkdtempSync(path.join(tmpdir(), 's1ia-'));
  try {
    writeFileSync(path.join(dir, 'EntryPort.ts'), recordSource);
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, target: 'ES2022', module: 'nodenext', moduleResolution: 'nodenext', skipLibCheck: true },
      include: ['*.ts'],
    }));
    const tsc = fileURLToPath(new URL('../../../../../../node_modules/typescript/bin/tsc', import.meta.url));
    execFileSync(process.execPath, [tsc, '-p', dir], { stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('d1_498 s4: a platform-owned base branch types a string collection, and a missing or organization path is a gap', () => {
  const beacon = {
    entityId: 'HarborBeacon',
    kind: 'role',
    subtype: 'Beacon',
    roleTag: 'harbor.beacon',
    capabilities: { 'register.createOrAttach': 'Registers the beacon.' },
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            base: {
              type: 'object',
              owner: 'platform',
              fields: {
                aliases: { type: 'string', collection: true, required: true },
                computed: { type: 'string', derived: true },
              },
            },
            quay: {
              type: 'object',
              owner: 'organization',
              fields: {
                berth: { type: 'string', required: true },
              },
            },
          },
        },
      },
    },
  };
  const registered = assemblePort('harbor', beacon, null, {
    writeFields: ['details.base.aliases'],
  });
  const create = registered.port.data.functions.find(item => item.function === 'register_createOrAttach');
  const base = create?.params.find(item => item.name === 'base');
  assert.equal(base?.type, '{ aliases: string[] }');
  assert.equal(JSON.stringify(create?.params).includes('berth'), false);
  assert.equal(JSON.stringify(create?.params).includes('computed'), false);
  assert.equal(registered.genericSignatures.length, 0);

  const missing = assemblePort('harbor', beacon, null, {
    writeFields: ['details.base.absent'],
  });
  assert.deepEqual(missing.genericSignatures.map(item => item.missing), ['writeType:base.absent']);

  const organization = assemblePort('harbor', beacon, null, {
    writeFields: ['details.quay.berth'],
  });
  assert.deepEqual(organization.genericSignatures.map(item => item.missing), ['writeType:quay.berth']);
  assert.equal(JSON.stringify(organization.port.data.functions.find(item => item.function === 'register_createOrAttach')?.params).includes('berth'), false);
});

test('d1_498 s8b: a register leaf without required stays optional and a required leaf does not', () => {
  const slip = {
    entityId: 'DockSlip',
    kind: 'role',
    subtype: 'Slip',
    roleTag: 'harbor.slip',
    capabilities: {
      'register.createOrAttach': 'Registers the slip.',
      'edit.platformFields': 'Patches the company names.',
    },
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            company: {
              type: 'object',
              owner: 'platform',
              fields: {
                legalName: { type: 'string', required: true },
                tradeName: { type: 'string' },
              },
            },
          },
        },
      },
    },
  };
  const built = assemblePort('harbor', slip, null, {
    writeFields: ['details.company.legalName', 'details.company.tradeName'],
  });
  const register = built.port.data.functions.find(item => item.function === 'register_createOrAttach');
  assert.equal(register?.params.find(item => item.name === 'company')?.type, '{ legalName: string; tradeName?: string }');
  const edit = built.port.data.functions.find(item => item.function === 'edit_platformFields');
  assert.equal(
    edit?.params.find(item => item.name === 'patch')?.type,
    '{ company?: { legalName?: string; tradeName?: string | null } }',
  );
});

test('d1_500 s4: a namespace list or object is one model-typed property, and a missing segment stays missing', () => {
  const clerk = {
    entityId: 'Clerk',
    kind: 'role',
    capabilities: { 'edit.moduleNamespace': 'Changes the namespace.' },
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            ledger: {
              type: 'object',
              fields: {
                rates: {
                  type: 'object',
                  collection: true,
                  fields: {
                    itemId: { type: 'record', required: true },
                    amount: { type: 'money', required: true },
                    currency: { type: 'enum', required: true },
                  },
                },
                settings: {
                  fields: { mode: { type: 'string' } },
                },
                note: { type: 'string' },
              },
            },
          },
        },
      },
    },
  };
  const built = assemblePort('ledger', clerk);
  const edit = built.port.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.equal(
    edit?.params.find(param => param.name === 'patch')?.type,
    "{ details: { ledger?: { rates?: NonNullable<Row['details']['ledger']>['rates'] | null; settings?: NonNullable<Row['details']['ledger']>['settings'] | null; note?: string | null } } }",
  );
  assert.equal(built.genericSignatures.some(item => item.missing.startsWith('namespace:')), false);

  const nested = assemblePort('ledger', clerk, null, {
    writeFields: ['details.ledger.rates.itemId', 'details.ledger.rates.amount', 'details.ledger.note'],
  });
  const nestedEdit = nested.port.data.functions.find(fn => fn.function === 'edit_moduleNamespace');
  assert.equal(
    nestedEdit?.params.find(param => param.name === 'patch')?.type,
    "{ details: { ledger?: { rates?: NonNullable<Row['details']['ledger']>['rates'] | null; note?: string | null } } }",
  );

  const absent = assemblePort('ledger', clerk, null, {
    writeFields: ['details.ledger.absent'],
  });
  assert.deepEqual(absent.genericSignatures.map(item => item.missing), ['namespace:absent']);
});

test('d1_559 s1: a role with its own field and no register gives the role by assign_role, and link_contact takes the type', () => {
  const role = (capabilities: Record<string, string>, extra: Record<string, unknown> = {}) => ({
    entityId: 'Keeper',
    kind: 'role',
    subtype: 'Person',
    roleTag: 'harbor.Keeper',
    capabilities,
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            harbor: {
              type: 'object',
              fields: {
                grade: { type: 'string', required: true },
                note: { type: 'string' },
                shifts: { type: 'object', collection: true, fields: { day: { type: 'date' } } },
                score: { type: 'number', derived: true },
              },
            },
          },
        },
      },
    },
    ...extra,
  });
  const edit = { 'edit.moduleNamespace': 'Gives the role and changes the grade.' };
  const built = assemblePort('harbor', role(edit));
  const [namespace, assign] = built.port.data.functions;
  assert.equal(built.port.data.functions.length, 2);
  assert.equal(namespace?.function, 'edit_moduleNamespace');
  assert.deepEqual(assign, {
    capability: 'edit.moduleNamespace',
    function: 'assign_role',
    description: 'Gives the role to a person that already exists, with the fields of the module · entity.attachRole(mdmId, role, namespace) · who already has the role is refused with an error whose code is ALREADY_REGISTERED',
    params: [
      { name: 'mdmId', type: 'string' },
      { name: 'fields', type: "{ grade: string; note?: string; shifts?: NonNullable<Row['details']['harbor']>['shifts'] }" },
    ],
    returns: 'Row',
    writes: namespace?.writes,
  });
  assert.deepEqual(built.genericSignatures, []);

  const written = assemblePort('harbor', role(edit), null, { writeFields: ['details.harbor.note'] }).port.data.functions;
  assert.equal(written[1]?.params[1]?.type, '{ note?: string }');
  assert.deepEqual(written[1]?.writes, ['details.harbor.note']);

  const names = (entity: Record<string, unknown>, writeFields?: string[]) =>
    assemblePort('harbor', entity, null, { writeFields }).port.data.functions.map(item => item.function);
  assert.equal(names(role({ ...edit, 'register.createOrAttach': 'Registers.' }), ['details.harbor.note']).includes('assign_role'), false);
  assert.equal(names(role({ ...edit, 'register.asProspect': 'Registers.' })).includes('assign_role'), false);
  assert.equal(names(role(edit), []).includes('assign_role'), false);
  assert.equal(names(role(edit, { roleTag: '' })).includes('assign_role'), false);

  const contact = assemblePort('harbor', role({ 'link.contact': 'Links the phone.' })).port.data.functions[0];
  assert.equal(contact?.description, 'Links the phone. · the value appears afterwards in details.base.contacts, in title');
  assert.deepEqual(contact?.params, [
    { name: 'mdmId', type: 'string' },
    { name: 'value', type: 'string' },
    { name: 'contactType', type: '"Phone" | "Email" | "WhatsApp" | "Instagram" | "LinkedIn" | "X" | "Other"', optional: true, default: 'Phone' },
  ]);
});

test('d1_559 s1b: link.contact of an mdm record also gives list_contacts, with the type of each contact', () => {
  const entity = (capabilities: Record<string, string>) => ({
    entityId: 'Keeper',
    kind: 'role',
    subtype: 'Person',
    roleTag: 'harbor.Keeper',
    capabilities,
    record: { fields: { details: { type: 'object', fields: {} } } },
  });
  const [link, list, ...rest] = assemblePort('harbor', entity({ 'link.contact': 'Links the phone.' })).port.data.functions;
  assert.equal(rest.length, 0);
  assert.equal(link?.function, 'link_contact');
  assert.deepEqual(list, {
    capability: 'link.contact',
    function: 'list_contacts',
    description: 'The active contacts of the given records, with the type and the value of each. One call for a whole page; mdmId is what unlink takes · collection.relatedOfMany(HasContact) and collection.getMany',
    params: [{ name: 'mdmIds', type: 'string[]' }],
    returns: 'Array<{ ownerId: string; mdmId: string; contactType: "Phone" | "Email" | "WhatsApp" | "Instagram" | "LinkedIn" | "X" | "Other"; value: string }>',
  });
  const links = assemblePort('harbor', entity({ listLinks: 'Shows the links.' })).port.data.functions;
  assert.deepEqual(links.map(item => item.function), ['listLinks']);
  assert.throws(() => refusePortFunctionNames('Keeper', [{ capability: 'listLinks', function: 'list_contacts' }]), /is not listLinks/u);
});

test('d1_561 s1: the port says who does not have the role yet', () => {
  const keeper = (capabilities: Record<string, string>, extra: Record<string, unknown> = {}, email = true) => ({
    entityId: 'Keeper',
    kind: 'role',
    subtype: 'Person',
    roleTag: 'harbor.Keeper',
    capabilities,
    record: {
      fields: {
        details: {
          type: 'object',
          fields: {
            harbor: { type: 'object', fields: email ? { loginEmail: { type: 'string', derived: true } } : {} },
          },
        },
      },
    },
    ...extra,
  });
  const say = (name: string, capability: string, entity: Record<string, unknown>) =>
    portSentence(name, capability, 'mdm', { moduleName: 'harbor', entity, written: [] });
  const only = ' · only records that already have the role of this module: any other record is not returned';
  for (const [name, capability] of [['read_byId', 'read.byId'], ['locate_byName', 'locate.byName'], ['locate_byDocument', 'locate.byDocument']] as const) {
    const plain = say(name, capability, keeper({ [capability]: 'Reads.' }, { roleTag: '' }));
    assert.equal(say(name, capability, keeper({ [capability]: 'Reads.' })), `${plain}${only}`);
    assert.equal(say(name, capability, keeper({ [capability]: 'Reads.', 'locate.users': 'Lists.' })), `${plain}${only}; locate_users reads who does not have it yet`);
  }
  const attach = keeper({ 'register.createOrAttach': 'Registers.' });
  assert.equal(
    say('register_createOrAttach', 'register.createOrAttach', attach),
    `${say('register_createOrAttach', 'register.createOrAttach', { ...attach, roleTag: '' })} · a record that already exists keeps the stored data: what was sent is not written, only the role is given`,
  );

  const users = (entity: Record<string, unknown>) => assemblePort('harbor', entity).port.data.functions.find(item => item.function === 'locate_users');
  const list = { 'locate.users': 'Lists.' };
  const plain = say('locate_users', 'locate.users', keeper(list, { roleTag: '' }));
  assert.equal(users(keeper(list))?.returns, '{ items: Array<Row & { loginEmail?: string }>; nextCursor?: string }');
  assert.equal(say('locate_users', 'locate.users', keeper(list)), `${plain} · each item brings loginEmail; a person without the role has no details.harbor`);
  for (const entity of [keeper(list, {}, false), keeper(list, { roleTag: '' })]) {
    assert.equal(users(entity)?.returns, '{ items: Row[]; nextCursor?: string }');
    assert.equal(say('locate_users', 'locate.users', entity), plain);
  }
});
