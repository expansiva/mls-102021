/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseDeclarations.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import type { DomainEntityData } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { StagePortDefinition, StagePortsIndex } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { emitDomainEntity } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { emitStagePort, emitStagePortsIndex } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { emitUsecaseDeclarations } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseDeclarations.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { STAGE_USECASE_SCHEMA, emitStageUsecaseFile, type StageUsecaseDef } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

const PROJECT = 102096;

const ONTOLOGY = {
  entityId: 'Ticket',
  record: { fields: {
    id: { type: 'uuid', required: true, description: 'Identifier.' },
    version: { type: 'integer', required: true, description: 'Version.' },
    title: { type: 'string', required: true, description: 'Title.' },
  } },
};

function parse(content: string): Record<string, unknown> {
  const start = content.indexOf('= {');
  const end = content.lastIndexOf(' as const');
  return JSON.parse(content.slice(start + 2, end)) as Record<string, unknown>;
}

const BODY = `/**
 * Reads one ticket by id. It does not change the ticket.
 */
const found = await ports.ticket.read_byId(input.id);
if (!found) throw Object.assign(new Error('Not found.'), { code: 'NOT_FOUND' });
return { ticket: found };`;

void test('d1_495 s2: the declaration of one fixture use case keeps the signature and the JSDoc, and the module disk gains no .d.ts', () => {
  const stored = new Map(ticketDeskFiles(PROJECT).map(file => [`${file.folder}/${file.shortName}.defs.ts`, file.content]));
  const entity = parse(stored.get(`${STAGE_MODULE}/layer_3_domain/entities/Ticket.defs.ts`) ?? '') as { moduleName: string; artifactId: string; data: DomainEntityData };
  const port = parse(stored.get(`${STAGE_MODULE}/layer_2_application/ports/TicketPort.defs.ts`) ?? '') as unknown as StagePortDefinition;
  const index = parse(stored.get(`${STAGE_MODULE}/layer_2_application/ports/Ports.defs.ts`) ?? '') as unknown as StagePortsIndex;
  const def: StageUsecaseDef = {
    schemaVersion: STAGE_USECASE_SCHEMA,
    artifactType: 'l1Usecase',
    name: 'ReadTicket',
    description: 'Read one ticket.',
    input: [{ name: 'id', type: 'string', required: true }],
    output: [{ name: 'ticket', type: 'Ticket', required: true }],
    reads: [{ port: 'TicketPort', function: 'read_byId', args: ['input.id'] }],
    writes: [],
    rules: [],
    access: [{ actor: 'clerk', how: 'The clerk comes from the session.' }],
    gaps: [],
    errors: [],
    events: [],
    transaction: false,
  };
  const rel = 'layer_2_application/usecases/ReadTicket.ts';
  const source = emitStageUsecaseFile(def, PROJECT, STAGE_MODULE, BODY, '');
  const moduleDisk = path.join(tmpdir(), `l1-module-disk-${process.pid}`);
  const written = path.join(moduleDisk, 'l1', STAGE_MODULE, rel);
  mkdirSync(path.dirname(written), { recursive: true });
  writeFileSync(written, source);
  try {
    const [declared] = emitUsecaseDeclarations({
      project: PROJECT,
      moduleName: STAGE_MODULE,
      usecases: [{ rel, text: source }],
      siblings: [
        { rel: 'layer_3_domain/entities/Ticket.ts', text: emitDomainEntity({ project: PROJECT, moduleName: entity.moduleName, artifactId: entity.artifactId, data: entity.data, ontology: ONTOLOGY }) },
        { rel: 'layer_2_application/ports/TicketPort.ts', text: emitStagePort(port, PROJECT) },
        { rel: 'layer_2_application/ports/Ports.ts', text: emitStagePortsIndex(index, PROJECT) },
      ],
    });
    assert.ok(declared);
    assert.match(declared.dts, /export declare function readTicket\(input: ReadTicketInput, ports: Ports\): Promise<ReadTicketOutput>/u);
    assert.match(declared.dts, /Reads one ticket by id\. It does not change the ticket\./u);
    const walked: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        const next = path.join(dir, name.name);
        if (name.isDirectory()) walk(next);
        else walked.push(next);
      }
    };
    walk(moduleDisk);
    assert.deepEqual(walked.filter(file => file.endsWith('.d.ts')), []);
    assert.equal(walked.length, 1);
  } finally {
    rmSync(moduleDisk, { recursive: true, force: true });
  }
});

void test('d1_495 s7: an assembly file that imports outside the tree does not stop the use case declarations', () => {
  const stored = new Map(ticketDeskFiles(PROJECT).map(file => [`${file.folder}/${file.shortName}.defs.ts`, file.content]));
  const entity = parse(stored.get(`${STAGE_MODULE}/layer_3_domain/entities/Ticket.defs.ts`) ?? '') as { moduleName: string; artifactId: string; data: DomainEntityData };
  const port = parse(stored.get(`${STAGE_MODULE}/layer_2_application/ports/TicketPort.defs.ts`) ?? '') as unknown as StagePortDefinition;
  const index = parse(stored.get(`${STAGE_MODULE}/layer_2_application/ports/Ports.defs.ts`) ?? '') as unknown as StagePortsIndex;
  const def: StageUsecaseDef = {
    schemaVersion: STAGE_USECASE_SCHEMA,
    artifactType: 'l1Usecase',
    name: 'ReadTicket',
    description: 'Read one ticket.',
    input: [{ name: 'id', type: 'string', required: true }],
    output: [{ name: 'ticket', type: 'Ticket', required: true }],
    reads: [{ port: 'TicketPort', function: 'read_byId', args: ['input.id'] }],
    writes: [],
    rules: [],
    access: [{ actor: 'clerk', how: 'The clerk comes from the session.' }],
    gaps: [],
    errors: [],
    events: [],
    transaction: false,
  };
  const rel = 'layer_2_application/usecases/ReadTicket.ts';
  const source = emitStageUsecaseFile(def, PROJECT, STAGE_MODULE, BODY, '');
  const [declared] = emitUsecaseDeclarations({
    project: PROJECT,
    moduleName: STAGE_MODULE,
    usecases: [{ rel, text: source }],
    siblings: [
      { rel: 'layer_3_domain/entities/Ticket.ts', text: emitDomainEntity({ project: PROJECT, moduleName: entity.moduleName, artifactId: entity.artifactId, data: entity.data, ontology: ONTOLOGY }) },
      { rel: 'layer_2_application/ports/TicketPort.ts', text: emitStagePort(port, PROJECT) },
      { rel: 'layer_2_application/ports/Ports.ts', text: emitStagePortsIndex(index, PROJECT) },
      { rel: 'layer_1_external/assembly.ts', text: 'import { missing } from \'/_102034_/l1/notAFile.js\';\nexport const assembly = missing;\n' },
    ],
  });
  assert.ok(declared);
  assert.match(declared.dts, /export declare function readTicket/u);
});

void test('d1_498 s8c: a sibling that imports a file outside rootDir throws and writes no .d.ts beside that file', () => {
  const outside = path.join(tmpdir(), `l1-s8c-outside-${process.pid}`);
  const outsideFile = path.join(outside, 'lib.ts');
  mkdirSync(outside, { recursive: true });
  writeFileSync(outsideFile, 'export function tag(id: string): string { return id; }\n');
  const moduleName = 'shelfMarks';
  const bridge = 'layer_2_application/bridge.ts';
  const usecase = 'layer_2_application/usecases/ReadMark.ts';
  try {
    assert.throws(
      () => emitUsecaseDeclarations({
        project: PROJECT,
        moduleName,
        usecases: [{
          rel: usecase,
          text: `import { mark } from '/_${PROJECT}_/l1/${moduleName}/layer_2_application/bridge.js';\nexport async function readMark(input: { id: string }, ports: Record<string, never>): Promise<{ id: string }> {\n  return { id: mark(input.id) };\n}\n`,
        }],
        siblings: [{
          rel: bridge,
          text: `import { tag } from '../../../../${path.basename(outside)}/lib.js';\nexport function mark(id: string): string { return tag(id); }\n`,
        }],
      }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /error TS6059/u);
        return true;
      },
    );
    const walked: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        const next = path.join(dir, name.name);
        if (name.isDirectory()) walk(next);
        else walked.push(next);
      }
    };
    walk(outside);
    assert.deepEqual(walked.filter(file => file.endsWith('.d.ts')), []);
    assert.equal(existsSync(outsideFile), true);
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
});

void test('d1_547: a use case that imports the platform money functions still declares', () => {
  const built = emitUsecaseDeclarations({
    project: 102096, moduleName: 'shelf', siblings: [],
    usecases: [{ rel: 'layer_2_application/usecases/sum.ts', text: "import { moneyAdd } from '/_102034_/l2/shared/money.js';\n/** Sums. */\nexport async function sum(a: string): Promise<string> {\n  return moneyAdd(a, a, 2);\n}\n" }],
  });
  assert.match(built[0]?.dts ?? '', /function sum\(a: string\): Promise<string>/u);
});
