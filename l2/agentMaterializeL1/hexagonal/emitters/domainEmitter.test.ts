/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { parseDefObject, type DomainEntityData } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { emitDomainEntity } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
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
