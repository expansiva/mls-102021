/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { parseDefObject, type DomainEntityData } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { emitDomainEntity, ontologyFieldType } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { fieldsFromDomainText } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';

const PROJECT = 102096;

const ONTOLOGY = `export const ticketDeskEntityTicket = {
  "entityId": "Ticket",
  "kind": "entity",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true },
      "version": { "type": "integer", "required": true },
      "title": { "type": "string", "required": true },
      "note": { "type": "string" },
      "agentId": { "type": "record", "to": ["Agent"] },
      "watcherIds": { "type": "record", "to": ["Agent"], "collection": true }
    }
  }
} as const;
`;

void test('d1_494 s2: an optional L4 field stays optional, id and version are present, and the type compiles', () => {
  const entity = ticketDeskFiles(PROJECT).find(file => file.shortName === 'Ticket');
  assert.ok(entity);
  const definition = parseDefObject(entity.content, 'Ticket.defs.ts') as { moduleName: string; artifactId: string; data: DomainEntityData };
  assert.equal(definition.moduleName, STAGE_MODULE);
  const source = emitDomainEntity({
    project: PROJECT,
    moduleName: definition.moduleName,
    artifactId: definition.artifactId,
    data: definition.data,
    ontology: parseDefObject(ONTOLOGY, 'Ticket.defs.ts'),
  });
  assert.match(source, /^ {2}note\?: string;$/m);
  assert.match(source, /^ {2}id: string;$/m);
  assert.match(source, /^ {2}version: number;$/m);
  assert.match(source, /\/\*\* id of Agent \*\/\n {2}agentId\?: string;/u);
  assert.match(source, /^ {2}watcherIds\?: string\[\];$/m);
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-domain-'));
  try {
    writeFileSync(path.join(dir, 'Ticket.ts'), source);
    assert.equal(typecheckStrict(dir), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const LEDGER = {
  entityId: 'Company',
  kind: 'entity',
  record: {
    fields: {
      id: { type: 'uuid', required: true },
      version: { type: 'integer', required: true },
      details: {
        type: 'object',
        required: true,
        fields: {
          base: {
            type: 'object',
            fields: {
              contacts: { type: 'object', collection: true, required: true, filledBy: 'platform' },
              relationshipRefs: { type: 'object', required: true, filledBy: 'platform' },
            },
          },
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
              settings: { fields: { mode: { type: 'string' } } },
              note: { type: 'string' },
            },
          },
        },
      },
    },
  },
};

void test('d1_500 s2: a collection group is one list, and the port field is the group', () => {
  const source = emitDomainEntity({
    project: PROJECT,
    moduleName: 'desk',
    artifactId: 'Company',
    data: {
      storage: 'mdm',
      fields: [
        { path: 'id', writtenBy: 'system' },
        { path: 'version', writtenBy: 'system' },
        { path: 'details.base.contacts', writtenBy: 'system' },
        { path: 'details.base.relationshipRefs', writtenBy: 'system' },
        { path: 'details.ledger.rates.itemId', writtenBy: 'module' },
        { path: 'details.ledger.rates.amount', writtenBy: 'module' },
        { path: 'details.ledger.rates.currency', writtenBy: 'module' },
        { path: 'details.ledger.settings.mode', writtenBy: 'module' },
        { path: 'details.ledger.note', writtenBy: 'module' },
      ],
    },
    ontology: { record: LEDGER.record },
  });
  assert.match(source, /rates\?: \{\n {8}\/\*\* writtenBy: module \*\/\n {8}itemId: string;\n {8}\/\*\* writtenBy: module \*\/\n {8}amount: string;\n {8}\/\*\* writtenBy: module \*\/\n {8}currency: string;\n {6}\}\[\];/u);
  assert.match(source, /settings\?: \{\n {8}\/\*\* writtenBy: module \*\/\n {8}mode\?: string;\n {6}\};/u);
  const ontologyText = `export const company = ${JSON.stringify(LEDGER)} as const;\n`;
  const entityText = `export const definition = ${JSON.stringify({
    data: {
      fields: [
        { path: 'details.ledger.rates.itemId' },
        { path: 'details.ledger.rates.amount' },
        { path: 'details.ledger.rates.currency' },
        { path: 'details.ledger.settings.mode' },
        { path: 'details.ledger.note' },
      ],
    },
  })} as const;\n`;
  const fields = fieldsFromDomainText(entityText, ontologyText);
  const rates = fields.find(field => field.name === 'details.ledger.rates');
  assert.equal(rates?.type.includes('[]'), true);
  assert.equal(rates?.type.includes('itemId'), true);
  assert.equal(fields.some(field => field.name === 'details.ledger.rates.itemId'), false);
  assert.equal(fields.filter(field => field.name.startsWith('details.ledger.rates')).length, 1);
  const settings = fields.find(field => field.name === 'details.ledger.settings');
  assert.equal(settings?.type.includes('mode'), true);
  assert.equal(fields.some(field => field.name === 'details.ledger.settings.mode'), false);
  assert.equal(fields.find(field => field.name === 'details.ledger.note')?.type, 'string');
  const leaves = fieldsFromDomainText(entityText);
  assert.equal(leaves.some(field => field.name === 'details.ledger.rates.itemId'), true);
});

function branchEntity(fields: Record<string, unknown>) {
  return emitDomainEntity({
    project: PROJECT,
    moduleName: 'desk',
    artifactId: 'Item',
    data: { storage: 'mdm', fields: [{ path: 'id', writtenBy: 'system' }, { path: 'version', writtenBy: 'system' }] },
    ontology: { record: { fields: { id: { type: 'uuid', required: true }, version: { type: 'integer', required: true }, ...fields } } },
  });
}

void test('d1_513 e2: a platform group with a required field is required; module, ownerless, and empty platform stay optional', () => {
  const platform = {
    type: 'object',
    owner: 'platform',
    fields: { name: { type: 'string', required: true } },
  };
  const source = branchEntity({
    identification: platform,
    emptyPlatform: { type: 'object', owner: 'platform', fields: { note: { type: 'string' } } },
    moduleBranch: { type: 'object', owner: 'module', fields: { code: { type: 'string', required: true } } },
    afterEvent: { type: 'object', fields: { when: { type: 'string', required: true } } },
    marked: { type: 'object', required: true, fields: { label: { type: 'string' } } },
  });
  assert.match(source, /^ {2}identification: \{\n {4}name: string;\n {2}\};$/m);
  assert.match(source, /^ {2}emptyPlatform\?: \{\n {4}note\?: string;\n {2}\};$/m);
  assert.match(source, /^ {2}moduleBranch\?: \{\n {4}code: string;\n {2}\};$/m);
  assert.match(source, /^ {2}afterEvent\?: \{\n {4}when: string;\n {2}\};$/m);
  assert.match(source, /^ {2}marked: \{\n {4}label\?: string;\n {2}\};$/m);
  const typed = ontologyFieldType({
    type: 'object',
    fields: { identification: platform },
  });
  assert.equal(typed, '{\n  identification: {\n    name: string;\n  };\n}');
});
