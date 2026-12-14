/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/ports/buildPort.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { tableCapabilitySignatures } from '/_102021_/l2/agentDefsL1v2/helpers/portSignatures.js';
import { buildPort, capabilityMethod, renderPort, tableCapabilityIds, writePort, type PortReason } from '/_102021_/l2/agentDefsL1v2/steps/ports/buildPort.js';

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
  const reasons = Object.fromEntries(port.notImplemented.map(item => [item.capability, item.reason])) as Record<string, PortReason>;
  assert.deepEqual(reasons, {
    'read.mdmRecord': 'platformService',
    'uniqueKey': 'schemaConstraint',
    'transaction': 'runtimeService',
    'telegram.checkBot': 'integrationPort',
    'statusHistory.read': 'platformNotReady',
    'inventada': 'notInCatalog',
  });
  assert.deepEqual(port.functions, [
    { capability: 'create', method: 'create' },
    { capability: 'transition', method: 'transition' },
  ]);
  assert.equal(port.functions.length + port.notImplemented.length, Object.keys(entity.capabilities).length);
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
  const reasons = Object.fromEntries(port.notImplemented.map(item => [item.capability, item.reason])) as Record<string, PortReason>;
  assert.deepEqual(reasons, { 'audit': 'platformService', 'statusHistory.read': 'platformService' });
  assert.deepEqual(port.functions.map(item => item.capability), ['locate.byName']);
});

test('the writer refuses a file that this agent did not generate', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'l1port-'));
  const port = buildPort('oficina', { entityId: 'Peca', capabilities: { create: 'grava' } });
  const relative = writePort(root, port);
  assert.match(readFileSync(path.join(root, relative), 'utf8'), /"generatedBy": "agentDefsL1v2"/);
  writePort(root, port);
  const foreign = path.join(root, relative);
  writeFileSync(foreign, renderPort(port).replace('"generatedBy": "agentDefsL1v2"', '"generatedBy": "outro"'));
  assert.throws(() => writePort(root, port), /refuses to overwrite/);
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
        ...port.functions.map(item => item.capability),
        ...port.notImplemented.map(item => item.capability),
      ];
      const declaredIds = Object.keys((entity.capabilities ?? {}) as Record<string, unknown>);
      assert.deepEqual(names.sort(), [...declaredIds].sort(), `${moduleName}.${entity.entityId}`);
      assert.equal(new Set(names).size, names.length, `${moduleName}.${entity.entityId}`);
      declared += names.length;
      functions += port.functions.length;
      for (const gap of port.notImplemented) {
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
