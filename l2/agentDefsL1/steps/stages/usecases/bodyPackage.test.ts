/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { buildDomain } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import type { UsecaseAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { checkUsecaseBody } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.js';
import { bodyGateFacts, renderBodyPackage, unknownRuleIds, type BodyPackageInput, type BodySourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.js';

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
    routes: [{ route: 'shelf.bins.restock', actors: ['clerk'], needs: 'The clerk restocks a bin.' }],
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
      source('l4/shelf/module.defs.ts', { moduleName: 'shelf', sourcePrompt: 'MARK_REQUEST' }),
      source('l4/shelf/journeys/index.defs.ts', { journeys: [{ journeyId: 'restock', title: 'MARK_JOURNEY_INDEX' }] }),
      source('l4/shelf/journeys/restock.defs.ts', { journeyId: 'restock', business: { goal: 'MARK_JOURNEY_TEXT' } }),
      source('l4/shelf/integration.defs.ts', { outbound: [{ id: 'binRestocked', description: 'MARK_INTEGRATION' }] }),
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

function notebookNote(subject: string, where: string): NonNullable<BodyPackageInput['notebook']>[number] {
  return {
    subject,
    where,
    l4Names: ['Ticket'],
    l4Says: `MARK_SAYS_${subject}`,
    decided: `MARK_DECIDED_${subject}`,
    ifWrong: 'MARK_IF_WRONG',
    importance: 'should',
    l4ShouldSay: 'MARK_SHOULD_SAY',
  };
}

void test('d1_528 s1: the package shows the request, the journeys, the integration and the notebook of the other units', () => {
  const pkg: BodyPackageInput = {
    ...input(),
    notebook: [
      notebookNote('binOwner', 'auditBin'),
      notebookNote('ownCase', 'restockBin'),
      { ...notebookNote('titleColumn', 'table:Ticket'), l4Says: 'Nothing\nat all.' },
    ],
  };
  const text = renderBodyPackage(pkg);
  assert.match(text, /\n\nrequest\nMARK_REQUEST\n\n/u);
  assert.match(text, /\n\njourneys\n[^]*MARK_JOURNEY_TEXT[^]*\n\nintegration\n[^]*MARK_INTEGRATION/u);
  assert.equal(text.includes('MARK_JOURNEY_INDEX'), false);
  assert.match(text, /\n\nnotebook\nbinOwner \| auditBin \| MARK_SAYS_binOwner \| MARK_DECIDED_binOwner \| should\ntitleColumn \| table:Ticket \| Nothing at all\. \| MARK_DECIDED_titleColumn \| should\n\n/u);
  assert.equal(text.includes('ownCase'), false);
  assert.equal(text.includes('MARK_IF_WRONG'), false);
  assert.equal(text.includes('MARK_SHOULD_SAY'), false);
  assert.deepEqual(bodyGateFacts(pkg).noteSubjects, ['binOwner', 'titleColumn']);
});

void test('d1_528 s1: without notes the notebook section is empty, and no Improve suggestion enters', () => {
  for (const pkg of [input(), { ...input(), notebook: [] }]) {
    const text = renderBodyPackage(pkg);
    assert.match(text, /\n\nnotebook\n\nothers\n/u);
    assert.equal(/^improve$/mu.test(text), false);
    assert.equal(text.includes('MARK_SUGGESTION'), false);
    assert.deepEqual(bodyGateFacts(pkg).noteSubjects, []);
  }
});

void test('d1_530 s1b: a port param with a default shows it in the package', () => {
  const given = input();
  given.portFiles = [source('l1/shelf/layer_2_application/ports/TicketPort.defs.ts', {
    artifactType: 'l1Port',
    artifactId: 'TicketPort',
    data: {
      entity: 'Ticket',
      functions: [{
        name: 'locate_byColumn',
        params: [
          { name: 'where', type: 'string' },
          { name: 'limit', type: 'number', optional: true, default: 20 },
          { name: 'offset', type: 'number', optional: true },
        ],
        returns: 'Row[]',
      }],
    },
  })];
  assert.match(renderBodyPackage(given), /locate_byColumn\(where: string, limit\?: number = 20, offset\?: number\) -> Row\[\]/u);
});

void test('d1_491 s4b: the package shows the L4 text and the lean model', () => {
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
  assert.equal(text.includes('MARK_REPORT_HIDDEN'), false);
  assert.equal(text.includes('MARK_REPORT_MOTIVE'), false);
  assert.match(text, /auditBin \| The clerk audits a bin\./u);
  const facts = bodyGateFacts(input());
  assert.deepEqual(facts.entityIds, ['Ticket']);
  assert.deepEqual(facts.ruleIds, ['titlePresent']);
  assert.deepEqual(facts.actorIds, ['clerk']);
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
  assert.equal(text.includes('l4Gap.veiculoAlemKmProximaPreventiva'), false);
  assert.match(text, /\n\nrequest\nmanutencaoFrota, português\./u);
  assert.match(text, /\n\njourneys\n[^]*"journeyId": "registrarAbastecimento"/u);
  assert.equal(text.includes('manutencaoFrotaJourneyIndex'), false);
  assert.match(text, /\n\nintegration\n[^]*manutencaoFrotaIntegration/u);
  const facts = bodyGateFacts(pkg);
  assert.equal(facts.entityIds.length, 5);
  assert.equal(new Set(facts.ports.map(port => port.port)).size, 5);
  assert.equal(facts.actorIds.length > 0, true);
  assert.equal(facts.ruleIds.length > 0, true);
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

void test('d1_528 s6b: a rule an L4 entity lists is a known rule id, and an unlisted one is still refused', () => {
  const withEntityRules = (rules: unknown): BodyPackageInput => {
    const pkg = input();
    pkg.l4Files = pkg.l4Files.map(file => file.path.endsWith('/Ticket.defs.ts')
      ? source('l4/shelf/ontology/Ticket.defs.ts', {
        entityId: 'Ticket',
        description: 'MARK_ENTITY_TICKET',
        record: { fields: { title: { type: 'string' } } },
        rules,
      })
      : file);
    return pkg;
  };
  const facts = bodyGateFacts(withEntityRules(['rule-platform-shape', 'titlePresent']));
  assert.deepEqual(facts.ruleIds, ['rule-platform-shape', 'titlePresent']);
  const citing = (rule: string): UsecaseAnswer => ({
    input: [],
    output: 'export interface restockBinOutput {\n  title: string;\n}',
    reads: [],
    writes: [],
    rules: [{ rule, how: 'Applied here.' }],
    access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }],
    gaps: [],
    errors: [],
    notes: [],
  });
  assert.deepEqual(checkUsecaseBody(facts, citing('rule-platform-shape'), 'restockBin'), []);
  assert.deepEqual(checkUsecaseBody(facts, citing('rule-not-listed'), 'restockBin'), [
    'rules rule-not-listed is not a rule id, an L4 field or the subject of a note',
  ]);
  assert.throws(() => bodyGateFacts(withEntityRules('titlePresent')), /Ticket\.defs\.ts rules is not a list/u);
});

void test('d1_528 s6d.1: each field of record.fields, group or leaf, is a name that rules may cite', () => {
  const pkg = input();
  pkg.l4Files = pkg.l4Files.map(file => file.path.endsWith('/Ticket.defs.ts')
    ? source('l4/shelf/ontology/Ticket.defs.ts', {
      entityId: 'Ticket',
      description: 'MARK_ENTITY_TICKET',
      record: {
        fields: {
          title: { type: 'string' },
          details: {
            type: 'object',
            fields: {
              total: { type: 'money', derived: true, description: 'Sum of the price of every line.' },
              lines: { type: 'object', collection: true, fields: { price: { type: 'money' } } },
            },
          },
        },
      },
    })
    : file);
  const facts = bodyGateFacts(pkg);
  assert.deepEqual(facts.l4Fields, [
    'Ticket.details',
    'Ticket.details.lines',
    'Ticket.details.lines.price',
    'Ticket.details.total',
    'Ticket.title',
  ]);
  const citing = (rule: string): UsecaseAnswer => ({
    input: [],
    output: 'export interface restockBinOutput {\n  title: string;\n}',
    reads: [],
    writes: [],
    rules: [{ rule, how: 'Sums the price of every line.' }],
    access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }],
    gaps: [],
    errors: [],
    notes: [],
  });
  assert.deepEqual(checkUsecaseBody(facts, citing('Ticket.details.total'), 'restockBin'), []);
  assert.deepEqual(checkUsecaseBody(facts, citing('Ticket.details.subtotal'), 'restockBin'), [
    'rules Ticket.details.subtotal is not a rule id, an L4 field or the subject of a note',
  ]);
});

void test('d1_528 s6c.2: each route line names its actors, and a route with none has no actors part', () => {
  const pkg: BodyPackageInput = {
    ...input(),
    routes: [
      { route: 'shelf.bins.restock', actors: ['clerk', 'keeper'], needs: 'MARK_NEED_ONE' },
      { route: 'shelf.bins.count', actors: [], needs: 'MARK_NEED_TWO' },
    ],
  };
  assert.match(
    renderBodyPackage(pkg),
    /\n\nroutes\nshelf\.bins\.restock \| actors: clerk, keeper \| MARK_NEED_ONE\nshelf\.bins\.count \| MARK_NEED_TWO\n\n/u,
  );
  assert.deepEqual(bodyGateFacts(pkg).routeActors, [
    { route: 'shelf.bins.restock', actors: ['clerk', 'keeper'] },
    { route: 'shelf.bins.count', actors: [] },
  ]);
});

void test('d1_528 s6e: the derived fields of an entity leave out root id and version and the platform groups', () => {
  const pkg = input();
  const derived = { type: 'money', derived: true };
  pkg.l4Files = pkg.l4Files.map(file => file.path.endsWith('/Ticket.defs.ts')
    ? source('l4/shelf/ontology/Ticket.defs.ts', {
      entityId: 'Ticket',
      description: 'MARK_ENTITY_TICKET',
      record: {
        fields: {
          id: { type: 'uuid', derived: true },
          version: { type: 'integer', derived: true },
          title: { type: 'string' },
          late: { type: 'boolean', derived: true },
          base: { type: 'object', owner: 'platform', fields: { age: derived } },
          details: {
            type: 'object',
            owner: 'module',
            fields: { total: derived, version: derived, lines: { type: 'object', fields: { price: derived } } },
          },
        },
      },
    })
    : file);
  assert.deepEqual(bodyGateFacts(pkg).derivedFields, {
    Ticket: ['Ticket.details.lines.price', 'Ticket.details.total', 'Ticket.details.version', 'Ticket.late'],
  });
});

void test('d1_532 s1: the line under each port function is its sentence, whole, and a function with none has no such line', () => {
  const sentence = `Lists rows filtered by equality, ordered and paged · ${'the page is cut · '.repeat(30)}any list screen`;
  const given = input();
  given.portFiles = [source('l1/shelf/layer_2_application/ports/TicketPort.defs.ts', {
    artifactType: 'l1Port',
    artifactId: 'TicketPort',
    data: {
      entity: 'Ticket',
      functions: [
        { name: 'locate_byColumn', params: [{ name: 'where', type: 'string' }], returns: 'Row[]', sentence, writeFields: ['details.title'] },
        { name: 'count', params: [], returns: 'number' },
        { name: 'read_byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null', sentence: 'Reads one row.' },
      ],
    },
  })];
  assert.ok(renderBodyPackage(given).includes([
    '\n\nports\nTicketPort',
    'locate_byColumn(where: string) -> Row[]',
    `  ${sentence}`,
    'writeFields=[details.title]',
    'count() -> number',
    'read_byId(id: string) -> Row | null',
    '  Reads one row.\n\nnotebook',
  ].join('\n')));
});

void test('d1_532 s1: a case of two routes gets both contracts after routes, each interface once; a route with none has no part', () => {
  const line = { name: 'BinLine', jsdoc: 'One bin of the shelf.', body: '  id: string;\n  total: Money;' };
  const tag = { name: 'BinTag', jsdoc: '', body: '  label: string;' };
  const pkg: BodyPackageInput = {
    ...input(),
    routes: [
      { route: 'shelf.bins.list', actors: [], needs: 'MARK_NEED_ONE', contract: { input: '{}', output: '{ bins: BinLine[] }', interfaces: [line] } },
      { route: 'shelf.bins.count', actors: [], needs: 'MARK_NEED_TWO' },
      { route: 'shelf.bins.read', actors: [], needs: 'MARK_NEED_THREE', contract: { input: '{ id: string }', output: '{ bin: BinLine; tag: BinTag }', interfaces: [line, tag] } },
    ],
  };
  assert.ok(renderBodyPackage(pkg).includes([
    'shelf.bins.read | MARK_NEED_THREE',
    '',
    'contracts',
    'shelf.bins.list',
    'input: {}',
    'output: { bins: BinLine[] }',
    'interface BinLine',
    'One bin of the shelf.',
    '  id: string;',
    '  total: Money;',
    'shelf.bins.read',
    'input: { id: string }',
    'output: { bin: BinLine; tag: BinTag }',
    'interface BinTag',
    '  label: string;',
    '',
    'entities',
  ].join('\n')));
});

void test('d1_532 s1: two interfaces of one name with different fields are both written, and no contract leaves the section empty', () => {
  const route = (name: string, body: string): BodyPackageInput['routes'][number] => ({
    route: name, actors: [], needs: 'MARK_NEED', contract: { input: '{}', output: 'BinLine', interfaces: [{ name: 'BinLine', jsdoc: '', body }] },
  });
  const text = renderBodyPackage({ ...input(), routes: [route('shelf.bins.list', '  id: string;'), route('shelf.bins.read', '  code: string;')] });
  assert.equal(text.match(/^interface BinLine$/gmu)?.length, 2);
  assert.match(renderBodyPackage(input()), /\n\ncontracts\n\nentities\n/u);
});

void test('d1_544 s2: with a plan, operations and decisions come between integration and models; without one, nothing changes', () => {
  const operation = { operationId: 'web.bins.restock', kind: 'do' as const, basis: [], does: 'Restocks.', refuses: [], reads: [], writes: ['Ticket'] };
  const note = { subject: 'restockLimit', item: 'operation:web.bins.restock', l4Names: [], l4Says: 'Nothing.', decided: 'No limit.', ifWrong: 'x', importance: 'should' as const, l4ShouldSay: 'y' };
  const given: BodyPackageInput = { ...input(), plan: { operations: [operation], notes: [note] } };
  const text = renderBodyPackage(given);
  const added = `operations\n${JSON.stringify(operation)}\n\ndecisions\nrestockLimit | operation:web.bins.restock | Nothing. | No limit. | should\n\n`;
  assert.ok(text.includes(`MARK_INTEGRATION"}]} as const;\n\n${added}models\n`), text);
  assert.equal(text.replace(added, ''), renderBodyPackage(input()));
  assert.deepEqual(bodyGateFacts(given).noteSubjects, ['restockLimit']);
  const citing: UsecaseAnswer = {
    input: [],
    output: 'export interface restockBinOutput {\n  title: string;\n}',
    reads: [],
    writes: [],
    rules: [{ rule: 'restockLimit', how: 'Applied here.' }],
    access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }],
    gaps: [],
    errors: [],
    notes: [],
  };
  assert.deepEqual(checkUsecaseBody(bodyGateFacts(given), citing, 'restockBin'), []);
});

const CONSENT_RULE = 'rule-person-privacy-consent-required-br-eu';

/** The invented module with entities that cite platform rules and use platform objects. */
function withEntities(...entities: Array<{ entityId: string; rules?: string[]; fields?: Record<string, unknown> }>): BodyPackageInput {
  const base = input();
  base.l4Files.push(...entities.map(item => source(`l4/shelf/ontology/${item.entityId}.defs.ts`, {
    entityId: item.entityId,
    ...(item.rules ? { rules: item.rules } : {}),
    record: { fields: item.fields ?? {} },
  })));
  return base;
}

function sectionOf(text: string, name: string): string[] {
  const block = text.split('\n\n').find(item => item === name || item.startsWith(`${name}\n`));
  return block ? block.split('\n').slice(1) : [];
}

void test('d1_560: a cited platform rule follows the module rules with the catalog text', () => {
  const lines = sectionOf(renderBodyPackage(withEntities({ entityId: 'Guest', rules: ['titlePresent', CONSENT_RULE] })), 'rules');
  assert.match(lines[0] ?? '', /titlePresent/u);
  assert.equal(lines.at(-1), `${CONSENT_RULE} | ${mdm.rules[CONSENT_RULE]}`);
  assert.equal(lines.filter(line => line.startsWith('titlePresent |')).length, 0);
});

void test('d1_560: a platform rule two entities cite is one line, and the lines are ordered by id', () => {
  const other = 'rule-foreign-namespace-refused';
  const lines = sectionOf(renderBodyPackage(withEntities(
    { entityId: 'Guest', rules: [CONSENT_RULE] },
    { entityId: 'Member', rules: [CONSENT_RULE, other] },
  )), 'rules');
  assert.deepEqual(lines.filter(line => line.startsWith('rule-')).map(line => line.split(' | ')[0]), [other, CONSENT_RULE]);
});

void test('d1_560: a rule the catalog does not have gives no line and is reported by id', () => {
  const facts = withEntities({ entityId: 'Guest', rules: ['rule-nobody-knows', 'constructor'] });
  assert.deepEqual(sectionOf(renderBodyPackage(facts), 'rules'), sectionOf(renderBodyPackage(input()), 'rules'));
  assert.deepEqual(unknownRuleIds(facts), ['constructor', 'rule-nobody-knows']);
});

void test('d1_560: a platform object an entity uses gives its fields, with the objects they use', () => {
  const text = renderBodyPackage(withEntities({ entityId: 'Guest', fields: {
    details: { type: 'object', fields: {
      consent: { type: 'object', of: 'PrivacyConsent' },
      addresses: { type: 'object', of: 'Address', collection: true },
    } },
  } }));
  const lines = sectionOf(text, 'platform types');
  assert.ok(lines.includes('PrivacyConsent'));
  assert.ok(lines.includes(`channel | string | required | ${mdm.types.PrivacyConsent.channel.description}`));
  assert.ok(lines.includes('revokedAt | timestamp | optional'));
  assert.ok(lines.includes('GeoPoint'), 'an object used by a used object comes too');
  assert.equal(lines.includes('ContactSummary'), false);
});

void test('d1_560: a module with nothing of the platform gets the same package as before', () => {
  const text = renderBodyPackage(input());
  assert.deepEqual(sectionOf(text, 'rules'), [input().l4Files[2]?.text.trimEnd()]);
  assert.equal(text.includes('platform types'), false);
  assert.deepEqual(unknownRuleIds(input()), []);
});

void test('d1_553 s4: a rule the current def cites is known, and without the current def it is refused', () => {
  const answer: UsecaseAnswer = {
    input: [], output: 'export interface RestockBinOutput { done: boolean }', reads: [], writes: [],
    rules: [{ rule: 'oldDecision', how: 'Applied here.' }], access: [], gaps: [], errors: [], notes: [],
  };
  const unknown = 'rules oldDecision is not a rule id, an L4 field or the subject of a note';
  const current = wrap('definition', { name: 'restockBin', rules: [{ rule: 'oldDecision', how: 'Decided before.' }] });
  assert.ok(!checkUsecaseBody(bodyGateFacts({ ...input(), current }), answer, 'restockBin').includes(unknown));
  assert.ok(checkUsecaseBody(bodyGateFacts(input()), answer, 'restockBin').includes(unknown));
});

void test('d1_553 s5: a rule the release takes out is not known through the current def, and an older decision still is', () => {
  const current = wrap('definition', { name: 'restockBin', rules: [{ rule: 'oldDecision', how: 'Decided before.' }, { rule: 'retiredRule', how: 'Applied before.' }] });
  const facts = bodyGateFacts({ ...input(), current, retiredRules: ['retiredRule'] });
  assert.ok(facts.noteSubjects.includes('oldDecision'));
  assert.ok(!facts.noteSubjects.includes('retiredRule'));
});
