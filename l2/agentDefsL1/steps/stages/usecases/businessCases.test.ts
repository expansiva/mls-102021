/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/businessCases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import {
  WRITE_BUSINESS_CASES_PARAMETERS,
  buildBusinessCasesPackage,
  checkBusinessCases,
  parseBusinessCases,
  renderBusinessCasesPackage,
  type BusinessCasesAnswer,
  type BusinessCasesPackage,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/businessCases.js';
import { USECASE_SCHEMA } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function wrap(name: string, object: string): string {
  return `export const ${name} = ${object} as const;\n`;
}

function controller(page: string, routes: Array<{ route: string; needs: string[] }>): StageUsecaseSourceFile {
  return {
    path: `l1/shelf/layer_1_external/http_controllers/${page}.defs.ts`,
    text: wrap('definition', JSON.stringify({ page, routes })),
  };
}

function usecase(fileName: string, body: Record<string, unknown>): StageUsecaseSourceFile {
  return {
    path: `l1/shelf/layer_2_application/usecases/${fileName}.defs.ts`,
    text: wrap('definition', JSON.stringify({ artifactType: 'l1Usecase', ...body })),
  };
}

function entity(entityId: string, fields: Record<string, unknown>, description = `${entityId} record`): { path: string; text: string } {
  return {
    path: `l4/shelf/ontology/${entityId}.defs.ts`,
    text: wrap('definition', JSON.stringify({
      entityId,
      description,
      record: { fields },
    })),
  };
}

const PAGES = ['shelf'];

function pkg(): BusinessCasesPackage {
  return buildBusinessCasesPackage(
    [controller('shelf', [
      { route: 'shelf.bins.restock', needs: ['The clerk restocks a bin.'] },
      { route: 'shelf.bins.audit', needs: ['The clerk audits a bin.'] },
    ])],
    [usecase('countStock', {
      usecaseId: 'countStock',
      description: 'The clerk counts the stock of a bin.',
      purpose: 'MARK_PURPOSE_HIDDEN',
      interpretations: 'MARK_INTERPRETATIONS_HIDDEN',
      rules: 'MARK_RULES_HIDDEN',
      serves: 'MARK_SERVES_HIDDEN',
      input: [{ name: 'bin', type: 'Ticket' }],
      output: [{ name: 'count', type: 'number' }],
    })],
    [
      entity('Ticket', {
        id: { type: 'uuid' },
        details: { type: 'object', fields: { title: { type: 'string' } } },
      }),
      {
        path: 'l4/shelf/ontology/index.defs.ts',
        text: wrap('definition', JSON.stringify({ entityId: 'Index', description: 'not an entity' })),
      },
      {
        path: 'l4/shelf/access.defs.ts',
        text: wrap('definition', JSON.stringify({
          actors: [{ actorId: 'clerk', description: 'Clerk of the shelf.' }],
        })),
      },
    ],
  );
}

function answer(partial: Partial<BusinessCasesAnswer> = {}): BusinessCasesAnswer {
  return {
    create: [{ name: 'placeUnits', description: 'The clerk puts units on a bin.' }],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['placeUnits'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
    ...partial,
  };
}

void test('the tool schema requires create and candidates', () => {
  assert.equal(WRITE_BUSINESS_CASES_PARAMETERS.additionalProperties, false);
  assert.deepEqual(WRITE_BUSINESS_CASES_PARAMETERS.required, ['create', 'candidates']);
});

void test('a valid list is accepted, including one that only reuses existing use cases', () => {
  const built = pkg();
  assert.deepEqual(checkBusinessCases(built, PAGES, answer()), []);
  assert.deepEqual(checkBusinessCases(built, PAGES, answer({
    create: [],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['countStock'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  })), []);
});

void test('parseBusinessCases reads the tool payload and rejects a bad shape', () => {
  const parsed = parseBusinessCases({
    type: 'flexible',
    result: { toolName: 'writeBusinessCases', arguments: JSON.stringify(answer()) },
  });
  assert.equal(parsed.create[0]?.name, 'placeUnits');
  assert.throws(
    () => parseBusinessCases({ type: 'flexible', result: { toolName: 'writeNeeds', arguments: answer() } }),
    /writeBusinessCases/,
  );
  assert.throws(() => parseBusinessCases({ candidates: [] }), /create and candidates/);
  assert.throws(() => parseBusinessCases({ create: [{ name: 1, description: 'x' }], candidates: [] }), /create 0/);
});

void test('the gate refuses a name that is not camelCase', () => {
  const errors = checkBusinessCases(pkg(), PAGES, answer({
    create: [{ name: 'Restock', description: 'The clerk puts units on a bin.' }],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['Restock'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('not camelCase')));
});

void test('the gate refuses a duplicated create name', () => {
  const errors = checkBusinessCases(pkg(), PAGES, answer({
    create: [
      { name: 'restockBin', description: 'The clerk puts units on a bin.' },
      { name: 'restockBin', description: 'The clerk puts units on a bin again.' },
    ],
  }));
  assert.ok(errors.some(error => error.includes('duplicated')));
});

void test('the gate refuses a create name that collides with an existing use case', () => {
  const errors = checkBusinessCases(pkg(), PAGES, answer({
    create: [{ name: 'CountStock', description: 'The clerk counts again.' }],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['CountStock'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('collides')));
});

void test('the gate refuses a create name that contains a page id', () => {
  const errors = checkBusinessCases(pkg(), PAGES, answer({
    create: [{ name: 'openShelf', description: 'The clerk opens the shelf.' }],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['openShelf'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('page id')));
});

void test('the gate refuses a create name that contains a route action', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [{ name: 'auditBins', description: 'The clerk audits the bins.' }],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['countStock'] },
      { route: 'shelf.bins.audit', usecases: ['auditBins'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('route action')));
});

void test('the gate refuses a create name equal to an L4 field', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [{ name: 'title', description: 'The clerk sets the title.' }],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['title'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('L4 field')));
});

void test('the gate refuses an empty description', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [{ name: 'noteGap', description: '   ' }],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['noteGap'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('empty')));
});

void test('the gate refuses a route with no candidate', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [],
    candidates: [{ route: 'shelf.bins.restock', usecases: ['countStock'] }],
  }));
  assert.ok(errors.some(error => error.includes('shelf.bins.audit') && error.includes('missing')));
});

void test('the gate refuses a repeated route', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['countStock'] },
      { route: 'shelf.bins.restock', usecases: ['countStock'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('repeated')));
});

void test('the gate refuses an unknown route', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['countStock'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
      { route: 'shelf.bins.missing', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('unknown route')));
});

void test('the gate refuses a candidate outside existing and create', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [],
    candidates: [
      { route: 'shelf.bins.restock', usecases: ['ghostOp'] },
      { route: 'shelf.bins.audit', usecases: ['countStock'] },
    ],
  }));
  assert.ok(errors.some(error => error.includes('ghostOp')));
});

void test('the gate refuses a create name that no route uses', () => {
  const errors = checkBusinessCases(pkg(), ['desk'], answer({
    create: [
      { name: 'placeUnits', description: 'The clerk puts units on a bin.' },
      { name: 'noteGap', description: 'The clerk notes a gap.' },
    ],
  }));
  assert.ok(errors.some(error => error.includes('noteGap') && error.includes('unused')));
});

void test('d1_530 s1: a def of the current form shows its interfaces in the output column, in one line', () => {
  const current: StageUsecaseSourceFile = {
    path: 'l1/shelf/layer_2_application/usecases/listTickets.defs.ts',
    text: `import type { Ticket } from '/_102021_/l1/shelf/layer_3_domain/entities/Ticket.js';\n\n/** Returned. */\nexport interface listTicketsOutput {\n  /** Found. */\n  items: Ticket[];\n}\n\n${wrap('definition', JSON.stringify({
      schemaVersion: USECASE_SCHEMA, artifactType: 'l1Usecase', name: 'listTickets', description: 'Lists tickets.', input: [], output: 'listTicketsOutput',
    }))}`,
  };
  const built = buildBusinessCasesPackage([], [current], []);
  assert.equal(built.usecases[0]?.output, '/** Returned. */ export interface listTicketsOutput { /** Found. */ items: Ticket[]; }');
  assert.match(renderBusinessCasesPackage(built), /^listTickets \| Lists tickets\. \|  \| \/\*\* Returned\. \*\/ export interface/mu);
});

void test('the rendered package keeps name, description, input and output and drops the other def text', () => {
  const text = renderBusinessCasesPackage(pkg());
  assert.match(text, /countStock/);
  assert.match(text, /The clerk counts the stock of a bin\./);
  assert.match(text, /bin: Ticket/);
  assert.match(text, /count: number/);
  assert.equal(text.includes('MARK_PURPOSE_HIDDEN'), false);
  assert.equal(text.includes('MARK_INTERPRETATIONS_HIDDEN'), false);
  assert.equal(text.includes('MARK_RULES_HIDDEN'), false);
  assert.equal(text.includes('MARK_SERVES_HIDDEN'), false);
  assert.equal(text.includes('interpretations'), false);
  assert.match(text, /^routes\n/u);
  assert.match(text, /\nusecases\n/u);
  assert.match(text, /\nentities\n/u);
  assert.match(text, /\nactors\n/u);
});

function readTree(dir: string): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...readTree(full));
    else if (entry.name.endsWith('.defs.ts')) out.push({ path: full, text: readFileSync(full, 'utf8') });
  }
  return out;
}

void test('the recorded module L4 builds five entities and the actors of access', () => {
  const root = path.join(HERE, '../endpoints/fixtures/frota/l4');
  const l4 = readTree(root).map(file => ({
    path: path.relative(path.join(root, '..'), file.path).split(path.sep).join('/'),
    text: file.text,
  }));
  const built = buildBusinessCasesPackage(
    [controller('desk', [
      { route: 'shelf.desk.restock', needs: ['The clerk restocks one bin.'] },
      { route: 'shelf.desk.audit', needs: ['The clerk audits one bin.'] },
    ])],
    [],
    l4,
  );
  assert.equal(built.entities.length, 5);
  assert.deepEqual(built.actors.map(actor => actor.actorId), ['motorista', 'gestor']);
  assert.ok(built.fieldNames.includes('plate'));
  assert.ok(built.fieldNames.includes('details'));
});
