/// <mls fileReference="_102021_/l2/agentDefsL1/steps/ports/buildPort.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { tableCapabilitySignatures } from '/_102021_/l2/helpers/l1Defs/portSignatures.js';
import { L1_PORT_ENVELOPE_KEYS, buildPort, capabilityMethod, portDependencyPaths, renderPort, tableCapabilityIds, writePort, type PortReason } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';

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

const L4 = fileURLToPath(new URL('../../../../../mls-102047/l4/', import.meta.url));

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

test('the signature map is exactly the table ids of the tdm and ddm catalogs', () => {
  assert.deepEqual(Object.keys(tableCapabilitySignatures).sort(), tableCapabilityIds());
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
    'read.mdmRecord': 'platformService',
    'uniqueKey': 'schemaConstraint',
    'transaction': 'runtimeService',
    'telegram.checkBot': 'integrationPort',
    'statusHistory.read': 'platformNotReady',
    'inventada': 'notInCatalog',
  });
  assert.deepEqual(port.data.functions, [
    { capability: 'create', method: 'create' },
    { capability: 'transition', method: 'transition' },
  ]);
  assert.equal(port.data.functions.length + port.data.notImplemented.length, Object.keys(entity.capabilities).length);
  assert.equal(capabilityMethod('read.byId'), 'readById');
  assert.equal(capabilityMethod('listByForeignKey'), 'listByForeignKey');
});

test('an mdm role takes the source of a capability from the catalog that names it (audit and status history are platform services)', () => {
  const role = {
    entityId: 'Pessoa',
    kind: 'role',
    capabilities: { 'audit': 'x', 'statusHistory.read': 'y', 'locate.byName': 'z' },
  };
  const port = buildPort('oficina', role);
  const reasons = Object.fromEntries(port.data.notImplemented.map(item => [item.capability, item.reason])) as Record<string, PortReason>;
  assert.deepEqual(reasons, { 'audit': 'platformService', 'statusHistory.read': 'platformService' });
  assert.deepEqual(port.data.functions, [{ capability: 'locate.byName', method: 'listByType' }]);
  assert.equal(port.data.family, 'mdm');
});

test('the writer refuses a file that this agent did not generate', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'l1port-'));
  const port = buildPort('oficina', { entityId: 'Peca', capabilities: { create: 'grava' } });
  const relative = writePort(root, port, 102099);
  assert.match(readFileSync(path.join(root, relative), 'utf8'), /"generatedBy": "agentDefsL1"/);
  writePort(root, port, 102099);
  const foreign = path.join(root, relative);
  writeFileSync(foreign, renderPort(port, 102099).replace('"generatedBy": "agentDefsL1"', '"generatedBy": "outro"'));
  assert.throws(() => writePort(root, port, 102099), /refuses to overwrite/);
});

test('the eleven modules close declared = functions + reasons', () => {
  const byReason: Record<string, number> = {};
  const notReadyById: Record<string, number> = {};
  const missing: string[] = [];
  let declared = 0;
  let functions = 0;
  let entities = 0;
  for (const moduleName of MODULES) {
    const ontology = path.join(L4, moduleName, 'ontology');
    const integration = readDef(path.join(L4, moduleName, 'integration.defs.ts'));
    const files = readdirSync(ontology).filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts');
    for (const file of files) {
      const entity = readDef(path.join(ontology, file));
      if (!entity || typeof entity.entityId !== 'string') continue;
      entities += 1;
      const port = buildPort(moduleName, entity, integration);
      const names = [
        ...port.data.functions.map(item => item.capability),
        ...port.data.notImplemented.map(item => item.capability),
      ];
      const declaredIds = Object.keys((entity.capabilities ?? {}) as Record<string, unknown>);
      assert.deepEqual(names.sort(), [...declaredIds].sort(), `${moduleName}.${entity.entityId}`);
      assert.equal(new Set(names).size, names.length, `${moduleName}.${entity.entityId}`);
      declared += names.length;
      functions += port.data.functions.length;
      for (const gap of port.data.notImplemented) {
        byReason[gap.reason] = (byReason[gap.reason] ?? 0) + 1;
        if (gap.reason === 'platformNotReady') notReadyById[gap.capability] = (notReadyById[gap.capability] ?? 0) + 1;
        if (gap.reason === 'notInCatalog') missing.push(`${moduleName} ${entity.entityId} ${gap.capability}`);
      }
    }
  }
  assert.equal(entities > 0, true);
  assert.equal(functions + Object.values(byReason).reduce((sum, n) => sum + n, 0), declared);
  console.log(JSON.stringify({ modules: MODULES.length, entities, declared, functions, byReason, notReadyById, notInCatalog: missing }, null, 2));
});

test('the rendered port is an envelope and the table dependency is only the path that was passed', () => {
  const entity = { entityId: 'Peca', class: 'event', capabilities: { create: 'grava' } };
  const project = 102099;
  const paths = portDependencyPaths(project, 'oficina', 'Peca');
  const withTable = buildPort('oficina', entity, null, { project, existing: [paths.table] });
  assert.deepEqual(Object.keys(withTable), [...L1_PORT_ENVELOPE_KEYS]);
  assert.equal(withTable.schemaVersion, '2026-09-24-d1-definition-v2');
  assert.equal(withTable.artifactType, 'l1Port');
  assert.equal(withTable.artifactId, 'PecaPort');
  assert.equal(withTable.status, 'pending');
  assert.deepEqual(withTable.dependencies, [paths.table]);
  assert.equal(withTable.data.generatedBy, 'agentDefsL1');
  assert.equal(withTable.data.family, 'tdm');
  assert.equal(withTable.data.entityType, 'event');
  const text = renderPort(withTable, project);
  assert.match(text, /export const definition = /);
  assert.match(text, /fileReference="_102099_\/l1\/oficina\/layer_2_application\/ports\/PecaPort.defs.ts"/);
  const without = buildPort('oficina', entity, null, { project, existing: [] });
  assert.deepEqual(without.dependencies, []);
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

test('an mdm role method comes from the facade map', () => {
  const role = {
    entityId: 'Pessoa',
    kind: 'role',
    subtype: 'Person',
    capabilities: { 'read.byId': 'a', 'inactivate': 'b', 'register.createOrAttach': 'c', 'locate.users': 'd' },
  };
  const port = buildPort('oficina', role);
  assert.equal(port.data.entityType, 'Person');
  assert.deepEqual(port.data.functions, [
    { capability: 'read.byId', method: 'entity.get' },
    { capability: 'inactivate', method: 'inactivate+reactivate' },
    { capability: 'register.createOrAttach', method: 'findByDocument+create+attachRole' },
    { capability: 'locate.users', method: 'identity.listUsers' },
  ]);
});
