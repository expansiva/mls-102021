/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildDomain } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { bodyGateFacts, renderBodyPackage, type BodyPackageInput, type BodySourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.js';

function wrap(name: string, object: unknown): string {
  return `export const ${name} = ${JSON.stringify(object)} as const;\n`;
}

function source(filePath: string, body: unknown, exportName = 'definition'): BodySourceFile {
  return { path: filePath, text: wrap(exportName, body) };
}

function input(): BodyPackageInput {
  return {
    moduleName: 'shelf',
    usecase: { name: 'restockBin', description: 'The clerk restocks a bin.' },
    routes: [{ route: 'shelf.bins.restock', needs: 'The clerk restocks a bin.' }],
    others: [{ name: 'auditBin', description: 'The clerk audits a bin.' }],
    l4Files: [
      source('l4/shelf/ontology/Ticket.defs.ts', {
        entityId: 'Ticket',
        description: 'MARK_ENTITY_TICKET',
        record: { fields: { title: { type: 'string' } } },
      }),
      source('l4/shelf/ontology/index.defs.ts', { entityId: 'Index', description: 'MARK_INDEX_HIDDEN' }),
      source('l4/shelf/rules.defs.ts', { rules: { titlePresent: 'The title is present.' } }),
      source('l4/shelf/access.defs.ts', {
        actors: [{ actorId: 'clerk', description: 'The clerk.' }],
      }),
      source('l4/shelf/improve.defs.ts', {
        reports: [{ title: 'MARK_REPORT_HIDDEN', motivation: 'MARK_REPORT_MOTIVE' }],
        suggestions: [
          { status: 'proposed', title: 'MARK_SUGGESTION_OPEN', priority: 'must', motivation: 'The title is missing.' },
          { status: 'accepted', title: 'MARK_SUGGESTION_CLOSED', priority: 'should', motivation: 'Already done.' },
        ],
      }),
    ],
    modelFiles: [
      source('l1/shelf/layer_3_domain/entities/Ticket.defs.ts', {
        artifactType: 'l1DomainEntity',
        artifactId: 'Ticket',
        data: {
          storage: 'mdm',
          fields: [
            { path: 'id', writtenBy: 'system' },
            { path: 'details.title', writtenBy: 'module' },
            { path: 'details.age', derived: true },
          ],
        },
      }),
    ],
    portFiles: [
      source('l1/shelf/layer_2_application/ports/TicketPort.defs.ts', {
        artifactType: 'l1Port',
        artifactId: 'TicketPort',
        data: {
          entity: 'Ticket',
          functions: [
            {
              name: 'locate_byOwner',
              params: [{ name: 'owner', type: 'string' }, { name: 'note', type: 'string', optional: true }],
              returns: 'Row[]',
              writeFields: ['details.title'],
              nullable: ['details.title'],
            },
          ],
        },
      }),
      source('l1/shelf/layer_2_application/ports/Ports.defs.ts', {
        artifactType: 'l1Ports',
        artifactId: 'Ports',
        data: { events: [] },
      }),
    ],
  };
}

void test('d1_496 s5: a suggestion recorded on another L4 id is left out, even a must, and without an id every open one enters', () => {
  const pkg = input();
  const improve = pkg.l4Files.find(file => file.path.endsWith('improve.defs.ts'));
  if (!improve) throw new Error('missing improve');
  improve.text = wrap('definition', {
    suggestions: [
      { status: 'proposed', title: 'MARK_CURRENT', priority: 'should', motivation: 'Still open.', baseRevision: 'base-bbbb' },
      { status: 'proposed', title: 'MARK_OLDER', priority: 'must', motivation: 'Maybe solved.', baseRevision: 'base-aaaa' },
    ],
  });
  pkg.l4Revision = 'base-bbbb';
  const text = renderBodyPackage(pkg);
  assert.match(text, /MARK_CURRENT \| should \| Still open\./u);
  assert.equal(text.includes('MARK_OLDER'), false);
  pkg.l4Revision = '';
  const all = renderBodyPackage(pkg);
  assert.match(all, /MARK_CURRENT \| should \| Still open\./u);
  assert.match(all, /MARK_OLDER \| must \| Maybe solved\./u);
});

void test('d1_491 s4b: the package shows the L4 text, the lean model and only open suggestions', () => {
  const text = renderBodyPackage(input());
  assert.match(text, /^usecase\nrestockBin \| The clerk restocks a bin\./u);
  assert.match(text, /MARK_ENTITY_TICKET/u);
  assert.equal(text.includes('MARK_INDEX_HIDDEN'), false);
  assert.match(text, /titlePresent/u);
  assert.match(text, /actorId/u);
  assert.match(text, /Ticket storage=mdm/u);
  assert.match(text, /id writtenBy=system/u);
  assert.match(text, /details\.age derived/u);
  assert.match(text, /TicketPort\nlocate_byOwner\(owner: string, note\?: string\) -> Row\[\]\nwriteFields=\[details\.title\]\nnullable=\[details\.title\]/u);
  assert.match(text, /MARK_SUGGESTION_OPEN \| must \| The title is missing\./u);
  assert.equal(text.includes('MARK_SUGGESTION_CLOSED'), false);
  assert.equal(text.includes('MARK_REPORT_HIDDEN'), false);
  assert.equal(text.includes('MARK_REPORT_MOTIVE'), false);
  assert.match(text, /auditBin \| The clerk audits a bin\./u);
  const facts = bodyGateFacts(input());
  assert.deepEqual(facts.entityIds, ['Ticket']);
  assert.deepEqual(facts.ruleIds, ['titlePresent']);
  assert.deepEqual(facts.actorIds, ['clerk']);
  assert.deepEqual(facts.derivedPaths, ['details.age']);
  assert.equal(facts.ports.length, 1);
  assert.equal(facts.ports[0].port, 'TicketPort');
  assert.equal(facts.ports[0].function, 'locate_byOwner');
  assert.deepEqual(facts.ports[0].params[1], { name: 'note', type: 'string', optional: true });
  assert.deepEqual(facts.ports[0].writeFields, ['details.title']);
  assert.equal(facts.ports[0].entity, 'Ticket');
});

void test('d1_491 s7c: optional leaves are derived or not required, by last segment', () => {
  const pkg = input();
  pkg.l4Files = pkg.l4Files.map(file => file.path.endsWith('/Ticket.defs.ts')
    ? source('l4/shelf/ontology/Ticket.defs.ts', {
      entityId: 'Ticket',
      description: 'MARK_ENTITY_TICKET',
      record: {
        fields: {
          title: { type: 'string', required: true },
          details: {
            type: 'object',
            required: true,
            fields: {
              age: { type: 'number', required: true },
              left: { type: 'object', fields: { note: { type: 'string' } } },
              right: { type: 'object', fields: { note: { type: 'string' } } },
            },
          },
        },
      },
    })
    : file);
  const facts = bodyGateFacts(pkg);
  assert.equal(facts.ports[0].entity, 'Ticket');
  assert.deepEqual(facts.optionalLeaves.Ticket, ['age', 'note']);
  assert.equal(facts.optionalLeaves.Ticket.includes('title'), false);
  assert.equal(facts.optionalLeaves.Ticket.includes('details'), false);
});

const FROTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '../endpoints/fixtures/frota');

function readDefs(dir: string): BodySourceFile[] {
  const out: BodySourceFile[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    if (name.isDirectory()) out.push(...readDefs(full));
    else if (name.name.endsWith('.defs.ts')) out.push({ path: full, text: readFileSync(full, 'utf8') });
  }
  return out;
}

void test('d1_491 s4b: the frota package loads five entities and the six port files', () => {
  const l4Root = path.join(FROTA, 'l4/manutencaoFrota');
  const l4Files = readDefs(l4Root).map(file => ({
    path: `l4/manutencaoFrota/${path.relative(l4Root, file.path).split(path.sep).join('/')}`,
    text: file.text,
  }));
  const domain = buildDomain(102047, 'manutencaoFrota', l4Files);
  const modelFiles = domain
    .filter(file => file.path.includes('/entities/'))
    .map(file => ({ path: `l1/manutencaoFrota/${file.path}`, text: file.content }));
  const portRoot = path.join(FROTA, 'l1/manutencaoFrota/layer_2_application/ports');
  const portFiles = readDefs(portRoot).map(file => ({
    path: `l1/manutencaoFrota/layer_2_application/ports/${path.basename(file.path)}`,
    text: file.text,
  }));
  const pkg: BodyPackageInput = {
    moduleName: 'manutencaoFrota',
    usecase: { name: 'restockBin', description: 'The clerk restocks a bin.' },
    routes: [],
    others: [],
    l4Files,
    modelFiles,
    portFiles,
  };
  const text = renderBodyPackage(pkg);
  assert.equal(portFiles.length, 6);
  assert.match(text, /Veiculo storage=mdm/u);
  assert.match(text, /locate_byName\(name: string\) -> Row\[\]/u);
  assert.match(text, /l4Gap\.veiculoAlemKmProximaPreventiva \| must \|/u);
  assert.equal(text.includes('Base da última preventiva e próximo vencimento no plano'), false);
  const facts = bodyGateFacts(pkg);
  assert.equal(facts.entityIds.length, 5);
  assert.equal(new Set(facts.ports.map(port => port.port)).size, 5);
  assert.equal(facts.actorIds.length > 0, true);
  assert.equal(facts.ruleIds.length > 0, true);
  assert.equal(facts.derivedPaths.length > 0, true);
});

void test('d1_519 g2: the package has a current section only when the accepted def of the use case exists', () => {
  const without = renderBodyPackage(input());
  assert.ok(!/^current$/m.test(without));
  const withCurrent = renderBodyPackage({ ...input(), current: 'export const definition = { name: "restockBin" };\n' });
  const lines = withCurrent.split('\n');
  const at = lines.indexOf('current');
  assert.ok(at >= 0);
  assert.equal(lines[at + 1], 'export const definition = { name: "restockBin" };');
  assert.ok(withCurrent.startsWith(without.trimEnd()));
});

void test('d1_527 s1: the facts carry the transition ids and the state field only for entities that have transitions', () => {
  const pkg = input();
  assert.deepEqual(bodyGateFacts(pkg).lifecycles, {});
  const ticket = (transitions: unknown[]): BodySourceFile => source('l4/shelf/ontology/Ticket.defs.ts', {
    entityId: 'Ticket',
    description: 'MARK_ENTITY_TICKET',
    record: {
      fields: {
        title: { type: 'string' },
        details: { type: 'object', fields: { status: { type: 'enum', values: ['open', 'closed'] } } },
      },
    },
    transitions,
  });
  const withTransitions = (transitions: unknown[]): BodyPackageInput => ({
    ...pkg,
    l4Files: pkg.l4Files.map(file => file.path.endsWith('/Ticket.defs.ts') ? ticket(transitions) : file),
  });
  const moving = withTransitions([
    { transitionId: 'close', from: ['open'], to: 'closed' },
    { transitionId: 'cancel', from: ['open'], to: 'closed' },
  ]);
  assert.deepEqual(bodyGateFacts(moving).lifecycles, {
    Ticket: { stateField: 'details.status', transitionIds: ['close', 'cancel'] },
  });
  assert.deepEqual(bodyGateFacts(withTransitions([])).lifecycles, {});
});
