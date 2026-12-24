/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { catalogSentence } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { DOMAIN_SCHEMA, buildDomain, parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { checkLayerDirection } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import {
  buildStagePorts,
  STAGE_PORT_SCHEMA,
  type StagePortDefinition,
  type StagePortsIndex,
} from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';

const PROJECT = 102099;
const MODULE = 'shelf';

function wrap(name: string, object: string): string {
  return `import type { Ns5Thing } from '/_102035_/l2/solution/types.js';\n\nexport const ${name} = ${object} as const;\n\nexport default ${name};\n`;
}

function entityDef(id: string, storage: 'mdm' | 'table', fields: string): string {
  return wrap('definition', `{
    "schemaVersion": "2026-12-17-l1-domain-v2",
    "artifactType": "l1DomainEntity",
    "artifactId": ${JSON.stringify(id)},
    "moduleName": ${JSON.stringify(MODULE)},
    "status": "pending",
    "dependencies": [],
    "data": { "storage": ${JSON.stringify(storage)}, "groups": [], "fields": ${fields} }
  }`);
}

const TICKET_L4 = wrap('shelfTicket', `{
  "entityId": "Ticket",
  "kind": "entity",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system" },
      "title": { "type": "string", "required": true },
      "note": { "type": "string" },
      "owner": { "type": "string", "required": true },
      "stamp": { "type": "string", "derived": true }
    }
  },
  "capabilities": {
    "create": "Cria um ticket.",
    "update": "Atualiza o titulo.",
    "read.byId": "Le pelo id.",
    "locate.byText": "Busca pelo texto.",
    "ghost.cap": "Nao existe no catalogo."
  }
}`);

const TICKET_FIELDS = `[
  { "path": "id", "type": "string", "required": true, "writtenBy": "system" },
  { "path": "title", "type": "string", "required": true, "writtenBy": "module" },
  { "path": "note", "type": "string", "required": false, "writtenBy": "module" },
  { "path": "owner", "type": "string", "required": true, "writtenBy": "organization" },
  { "path": "stamp", "type": "string", "required": false, "derived": true }
]`;

const CLERK_L4 = wrap('shelfClerk', `{
  "entityId": "Clerk",
  "kind": "role",
  "roleTag": "clerk",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system" },
      "details": {
        "type": "object",
        "fields": {
          "identification": {
            "type": "object",
            "fields": {
              "title": { "type": "string", "required": true },
              "code": { "type": "string" }
            }
          },
          "shelf": { "type": "object", "fields": { "note": { "type": "string" } } },
          "general": { "type": "object", "fields": { "label": { "type": "string", "required": true } } }
        }
      },
      "clock": { "type": "string", "required": true, "filledBy": "system" },
      "loginEmail": { "type": "string", "derived": true }
    }
  },
  "capabilities": {
    "locate.byTag": "Acha pelo papel.",
    "read.byId": "Le pelo id.",
    "edit.platformFields": "Grava o crachá.",
    "edit.moduleNamespace": "Grava a nota do módulo."
  }
}`);

const CLERK_FIELDS = `[
  { "path": "id", "type": "string", "required": true, "writtenBy": "system" },
  { "path": "details.identification.title", "type": "string", "required": true, "writtenBy": "module" },
  { "path": "details.identification.code", "type": "string", "required": false, "writtenBy": "module" },
  { "path": "details.shelf.note", "type": "string", "required": false, "writtenBy": "module" },
  { "path": "details.general.label", "type": "string", "required": true, "writtenBy": "organization" },
  { "path": "clock", "type": "string", "required": true, "writtenBy": "system" },
  { "path": "loginEmail", "type": "string", "required": false, "derived": true }
]`;

const INTEGRATION = wrap('shelfIntegration', `{
  "moduleName": "shelf",
  "outbound": [
    { "kind": "event", "event": "ticketOpened", "on": "Ticket.create", "entityRefs": ["Ticket"] },
    { "kind": "command", "event": "ignored", "on": "Ticket.create", "entityRefs": ["Ticket"] }
  ]
}`);

const DRIFT_L4 = wrap('shelfDrift', `{
  "entityId": "Drift",
  "kind": "entity",
  "class": "derived",
  "record": { "fields": { "id": { "type": "uuid", "required": true } } },
  "capabilities": { "read.byId": "Le." }
}`);

function sources(withIntegration: boolean) {
  const l4 = [
    { path: `l4/${MODULE}/ontology/Ticket.defs.ts`, text: TICKET_L4 },
    { path: `l4/${MODULE}/ontology/Clerk.defs.ts`, text: CLERK_L4 },
    { path: `l4/${MODULE}/ontology/index.defs.ts`, text: wrap('shelfIndex', `{ "entities": ["Ticket"] }`) },
  ];
  if (withIntegration) l4.push({ path: `l4/${MODULE}/integration.defs.ts`, text: INTEGRATION });
  const entities = [
    { path: `l1/${MODULE}/layer_3_domain/entities/Ticket.defs.ts`, text: entityDef('Ticket', 'table', TICKET_FIELDS) },
    { path: `l1/${MODULE}/layer_3_domain/entities/Clerk.defs.ts`, text: entityDef('Clerk', 'mdm', CLERK_FIELDS) },
    { path: `l1/${MODULE}/layer_3_domain/errors.defs.ts`, text: wrap('definition', `{ "artifactType": "l1DomainErrors", "artifactId": "errors", "data": { "errors": [] } }`) },
  ];
  return { l4, entities };
}

function load(content: string, path: string): StagePortDefinition | StagePortsIndex {
  return parseDefObject(content, path) as StagePortDefinition | StagePortsIndex;
}

void test('d1_498 s8: a module field enters table create and a platform field stays out', () => {
  const crateL4 = wrap('shelfCrate', `{
    "entityId": "Crate",
    "kind": "entity",
    "record": {
      "fields": {
        "id": { "type": "uuid", "required": true, "filledBy": "system" },
        "tally": { "type": "string", "required": true, "filledBy": "module" },
        "seal": { "type": "string", "filledBy": "platform" }
      }
    },
    "capabilities": { "create": "Writes a row." }
  }`);
  const domain = buildDomain(PROJECT, MODULE, [
    { path: `l4/${MODULE}/ontology/Crate.defs.ts`, text: crateL4 },
  ]);
  const entity = domain.find(file => file.path.endsWith('/Crate.defs.ts'));
  assert.ok(entity);
  const built = buildStagePorts(
    PROJECT,
    MODULE,
    [{ path: `l4/${MODULE}/ontology/Crate.defs.ts`, text: crateL4 }],
    [{ path: `l1/${MODULE}/${entity.path}`, text: entity.content }],
  );
  const port = built.files.find(file => file.path.endsWith('/CratePort.defs.ts'));
  assert.ok(port);
  const def = load(port.content, port.path) as StagePortDefinition;
  const create = def.data.functions.find(fn => fn.name === 'create');
  assert.ok(create);
  assert.deepEqual(create.writeFields, ['tally']);
  assert.equal(create.params.find(item => item.name === 'record')?.type, '{ tally: string }');
});

void test('d1_481 s2: ports take catalog signatures, module write fields and an index', () => {
  const input = sources(true);
  const built = buildStagePorts(PROJECT, MODULE, input.l4, input.entities);
  const byPath = new Map(built.files.map(file => [file.path, file.content]));
  assert.deepEqual([...byPath.keys()].sort(), [
    'layer_2_application/ports/ClerkPort.defs.ts',
    'layer_2_application/ports/Ports.defs.ts',
    'layer_2_application/ports/TicketPort.defs.ts',
  ]);

  const ticket = load(byPath.get('layer_2_application/ports/TicketPort.defs.ts') ?? '', 'ticket') as StagePortDefinition;
  assert.equal(ticket.schemaVersion, STAGE_PORT_SCHEMA);
  assert.equal(ticket.artifactType, 'l1Port');
  assert.equal(ticket.artifactId, 'TicketPort');
  assert.equal(ticket.data.family, 'tdm');
  assert.equal(ticket.data.entity, 'Ticket');
  assert.equal(ticket.data.entityDef, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/Ticket.defs.ts`);
  assert.deepEqual(Object.keys(ticket.data).sort(), ['entity', 'entityDef', 'family', 'functions', 'notImplemented']);
  assert.deepEqual(ticket.dependencies.sort(), [
    `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/Ticket.defs.ts`,
    `_${PROJECT}_/l4/${MODULE}/ontology/Ticket.defs.ts`,
    '_102034_/l4/ontology/tdm.defs.ts',
  ].sort());

  const byName = new Map(ticket.data.functions.map(fn => [fn.name, fn]));
  const create = byName.get('create');
  assert.ok(create);
  assert.equal(create.sentence, catalogSentence('create', 'tdm'));
  assert.match(create.sentence, /Writes a new row/);
  assert.equal(create.params.find(item => item.name === 'record')?.type, '{ title: string; note?: string }');
  assert.deepEqual(create.writeFields, ['title', 'note']);
  assert.equal(create.nullable, undefined);
  assert.equal('description' in create, false);

  const update = byName.get('update');
  assert.ok(update);
  assert.deepEqual(update.writeFields, ['title', 'note']);
  assert.deepEqual(update.nullable, ['note']);
  assert.match(update.params.find(item => item.name === 'patch')?.type ?? '', /title\?: string/);
  assert.match(update.params.find(item => item.name === 'patch')?.type ?? '', /note\?: string \| null/);
  assert.equal((update.params.find(item => item.name === 'patch')?.type ?? '').includes('owner'), false);
  assert.equal((update.params.find(item => item.name === 'patch')?.type ?? '').includes('stamp'), false);

  const read = byName.get('read_byId');
  assert.ok(read);
  assert.deepEqual(read.params, [{ name: 'id', type: 'string' }]);
  assert.equal(read.returns, 'Row | null');
  assert.equal(read.writeFields, undefined);

  assert.equal(byName.has('ghost_cap'), false);
  assert.deepEqual(ticket.data.notImplemented, [{ capability: 'ghost.cap', reason: 'notInCatalog' }]);
  assert.ok(built.gaps.some(gap => gap.entity === 'Ticket' && gap.capability === 'locate.byText' && gap.missingFromL4?.[0] === 'searchFields'));
  assert.equal(JSON.stringify(ticket).includes('searchFields'), false);
  assert.equal(JSON.stringify(ticket).includes('Cria um ticket'), false);

  const clerk = load(byPath.get('layer_2_application/ports/ClerkPort.defs.ts') ?? '', 'clerk') as StagePortDefinition;
  assert.equal(clerk.data.family, 'mdm');
  const locate = clerk.data.functions.find(fn => fn.name === 'locate_byRole');
  assert.ok(locate);
  assert.equal(locate.capability, 'locate.byTag');
  assert.deepEqual(locate.params, []);
  assert.equal(locate.sentence, catalogSentence('locate.byTag', 'mdm'));
  assert.match(locate.sentence, /Finds every record/);

  const platform = clerk.data.functions.find(fn => fn.name === 'edit_platformFields');
  const namespace = clerk.data.functions.find(fn => fn.name === 'edit_moduleNamespace');
  const clerkFieldPaths = new Set(JSON.parse(CLERK_FIELDS).map((field: { path: string }) => field.path));
  assert.deepEqual(platform?.writeFields, ['details.identification.title', 'details.identification.code']);
  assert.deepEqual(platform?.nullable, ['details.identification.code']);
  for (const path of clerk.data.functions.flatMap(fn => fn.writeFields ?? [])) {
    assert.equal(clerkFieldPaths.has(path), true);
    assert.equal(path.startsWith('details.'), true);
  }
  assert.equal(platform?.params.find(item => item.name === 'patch')?.type, '{ identification?: { title?: string; code?: string | null } }');
  assert.deepEqual(namespace?.writeFields, ['details.shelf.note']);
  assert.deepEqual(namespace?.nullable, ['details.shelf.note']);
  const clerkWrites = clerk.data.functions.flatMap(fn => fn.writeFields ?? []);
  assert.equal(clerkWrites.includes('details.general.label'), false);
  assert.equal(clerkWrites.includes('clock'), false);
  assert.equal(clerkWrites.includes('loginEmail'), false);
  assert.equal(clerkWrites.includes('id'), false);

  const index = load(byPath.get('layer_2_application/ports/Ports.defs.ts') ?? '', 'ports') as StagePortsIndex;
  assert.equal(index.artifactType, 'l1Ports');
  assert.deepEqual(index.data.ports, [
    { field: 'clerk', port: 'ClerkPort', def: `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/ClerkPort.defs.ts` },
    { field: 'ticket', port: 'TicketPort', def: `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/TicketPort.defs.ts` },
  ]);
  assert.equal(Object.hasOwn(index.data, 'sessionActor'), false);
  assert.deepEqual(index.data.events, [{ name: 'ticketOpened', on: 'Ticket.create', entity: 'Ticket' }]);
  assert.ok(index.dependencies.includes(`_${PROJECT}_/l4/${MODULE}/integration.defs.ts`));

  const refs = built.files.map(file => {
    const def = load(file.content, file.path) as { dependencies?: string[] };
    return { path: `l1/${MODULE}/${file.path}`, dependencies: def.dependencies ?? [] };
  });
  assert.deepEqual(checkLayerDirection(refs), []);
});

void test('d1_484 s0: Ports.defs.ts declares transaction and the entity ports stay', () => {
  const input = sources(true);
  const built = buildStagePorts(PROJECT, MODULE, input.l4, input.entities);
  const byPath = new Map(built.files.map(file => [file.path, file.content]));
  const index = load(byPath.get('layer_2_application/ports/Ports.defs.ts') ?? '', 'ports') as StagePortsIndex;
  assert.deepEqual(index.data.transaction, {
    name: 'transaction',
    params: [{ name: 'cb', type: '(ports: Ports) => Promise<T>' }],
    returns: 'Promise<T>',
  });
  assert.deepEqual(index.data.ports, [
    { field: 'clerk', port: 'ClerkPort', def: `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/ClerkPort.defs.ts` },
    { field: 'ticket', port: 'TicketPort', def: `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/TicketPort.defs.ts` },
  ]);
  const ticket = load(byPath.get('layer_2_application/ports/TicketPort.defs.ts') ?? '', 'ticket') as StagePortDefinition;
  const clerk = load(byPath.get('layer_2_application/ports/ClerkPort.defs.ts') ?? '', 'clerk') as StagePortDefinition;
  assert.deepEqual(ticket.data.functions.map(fn => fn.name).sort(), ['create', 'locate_byText', 'read_byId', 'update']);
  assert.deepEqual(ticket.data.notImplemented, [{ capability: 'ghost.cap', reason: 'notInCatalog' }]);
  assert.deepEqual(clerk.data.functions.map(fn => fn.name).sort(), ['assign_role', 'edit_moduleNamespace', 'edit_platformFields', 'locate_byRole', 'read_byId']);
  assert.equal(JSON.stringify(ticket).includes('transaction'), false);
  assert.equal(JSON.stringify(clerk).includes('transaction'), false);
});

void test('d1_481 s2: no integration file leaves events empty', () => {
  const input = sources(false);
  const built = buildStagePorts(PROJECT, MODULE, input.l4, input.entities);
  const indexFile = built.files.find(file => file.path.endsWith('Ports.defs.ts'));
  assert.ok(indexFile);
  const index = load(indexFile.content, indexFile.path) as StagePortsIndex;
  assert.deepEqual(index.data.events, []);
  assert.equal(index.dependencies.some(item => item.endsWith('integration.defs.ts')), false);
});

void test('d1_481 s2: a family that disagrees with stage 1 storage fails', () => {
  const l4 = [{ path: `l4/${MODULE}/ontology/Drift.defs.ts`, text: DRIFT_L4 }];
  const entities = [{
    path: `l1/${MODULE}/layer_3_domain/entities/Drift.defs.ts`,
    text: entityDef('Drift', 'table', '[{ "path": "id", "type": "string", "required": true, "writtenBy": "system" }]'),
  }];
  assert.throws(
    () => buildStagePorts(PROJECT, MODULE, l4, entities),
    /Drift family is ddm, stage 1 storage says tdm/,
  );
});

const BADGE_L4 = wrap('shelfBadge', `{
  "entityId": "Badge",
  "kind": "role",
  "roleTag": "badge",
  "record": {
    "fields": {
      "details": {
        "type": "object",
        "fields": {
          "identification": { "type": "object", "fields": { "title": { "type": "string", "required": true } } }
        }
      }
    }
  },
  "capabilities": {
    "edit.platformFields": "Grava o titulo.",
    "edit.moduleNamespace": "Atribui o papel."
  }
}`);

void test('d1_481 s5: a role assignment writes no stage 1 path', () => {
  const l4 = [{ path: `l4/${MODULE}/ontology/Badge.defs.ts`, text: BADGE_L4 }];
  const entities = [{
    path: `l1/${MODULE}/layer_3_domain/entities/Badge.defs.ts`,
    text: entityDef('Badge', 'mdm', `[
      { "path": "details.identification.title", "type": "string", "required": true, "writtenBy": "module" }
    ]`),
  }];
  const built = buildStagePorts(PROJECT, MODULE, l4, entities);
  const file = built.files.find(item => item.path.endsWith('BadgePort.defs.ts'));
  assert.ok(file);
  const port = load(file.content, file.path) as StagePortDefinition;
  const namespace = port.data.functions.find(fn => fn.name === 'edit_moduleNamespace');
  assert.ok(namespace);
  assert.equal(namespace.params.some(param => param.name === 'assign'), true);
  assert.deepEqual(namespace.writeFields, []);
  assert.deepEqual(namespace.nullable, []);
  const platform = port.data.functions.find(fn => fn.name === 'edit_platformFields');
  assert.deepEqual(platform?.writeFields, ['details.identification.title']);
  assert.deepEqual(platform?.nullable, []);
});

void test('d1_491 s1: a v1 model is refused', () => {
  const input = sources(false);
  const ticket = input.entities[0].text.replace(DOMAIN_SCHEMA, '2026-12-16-l1-domain-v1');
  assert.throws(
    () => buildStagePorts(PROJECT, MODULE, input.l4, [{ ...input.entities[0], text: ticket }, input.entities[1]]),
    /model schema is 2026-12-16-l1-domain-v1, expected 2026-12-17-l1-domain-v2/,
  );
});

const FROTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '../endpoints/fixtures/frota');
const DROPPED = ['type', 'required', 'indexed', 'pattern', 'default', 'min', 'max', 'maxLength', 'enum', 'to', 'open', 'collection', 'of', 'unique'];

function readDefs(dir: string): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    if (name.isDirectory()) out.push(...readDefs(full));
    else if (name.name.endsWith('.defs.ts')) out.push({ path: full, text: readFileSync(full, 'utf8') });
  }
  return out;
}

void test('d1_491 s1: the frota model is lean and the six port defs match the fixture', () => {
  const l4Root = path.join(FROTA, 'l4/manutencaoFrota');
  const l4 = readDefs(l4Root).map(file => ({
    path: `l4/manutencaoFrota/${path.relative(l4Root, file.path).split(path.sep).join('/')}`,
    text: file.text,
  }));
  const domain = buildDomain(102047, 'manutencaoFrota', l4);
  const entities = domain.filter(file => file.path.includes('/entities/'));
  assert.equal(entities.length, 5);
  for (const file of entities) {
    const value = parseDefObject(file.content, file.path) as { schemaVersion: string; data: { groups?: unknown; fields: Array<Record<string, unknown>> } };
    assert.equal(value.schemaVersion, DOMAIN_SCHEMA);
    assert.equal(value.data.groups, undefined);
    for (const field of value.data.fields) {
      for (const key of DROPPED) assert.equal(key in field, false, `${file.path} ${String(field.path)} has ${key}`);
    }
  }
  const built = buildStagePorts(102047, 'manutencaoFrota', l4, entities.map(file => ({ path: `l1/manutencaoFrota/${file.path}`, text: file.content })));
  assert.equal(built.files.length, 6);
  const golden = path.join(FROTA, 'l1/manutencaoFrota/layer_2_application/ports');
  for (const file of built.files) {
    const expected = readFileSync(path.join(golden, path.basename(file.path)), 'utf8');
    assert.equal(file.content, expected, file.path);
  }
});


interface CatalogSignature {
  params: Array<{ name: string; type: string; optional?: boolean }>;
  returns: string;
}

const VERSIONED_TRANSITION: CatalogSignature = {
  params: [
    { name: 'id', type: 'string' },
    { name: 'expectedVersion', type: 'number' },
    { name: 'status', type: 'Status' },
    { name: 'patch', type: 'Partial<Row>', optional: true },
  ],
  returns: 'Row',
};

const UNVERSIONED_TRANSITION: CatalogSignature = {
  params: [{ name: 'id', type: 'string' }, { name: 'status', type: 'Status' }],
  returns: 'Row',
};

/** Runs `run` with a stand-in `transition` signature, so the test does not depend on the shape the platform has today. */
function withTransitionSignature<T>(signature: CatalogSignature, run: () => T): T {
  const table = tdm.signatures as unknown as Record<string, CatalogSignature>;
  const saved = table.transition;
  table.transition = signature;
  try {
    return run();
  } finally {
    table.transition = saved;
  }
}

/** The `transition` function stage 2 builds for one entity whose L4 has these fields and transition payload. */
function transitionOf(fields: string, payload: readonly string[]) {
  const l4Path = `l4/${MODULE}/ontology/Parcel.defs.ts`;
  const l4Text = wrap('shelfParcel', `{
    "entityId": "Parcel",
    "kind": "entity",
    "record": {
      "fields": {
        "id": { "type": "uuid", "required": true, "filledBy": "system" },
        "version": { "type": "integer", "required": true, "derived": true },
        "status": { "type": "enum", "required": true, "filledBy": "module", "values": ["open", "held"] },
        ${fields}
      }
    },
    "capabilities": { "transition": "Moves the parcel." },
    "transitions": [{ "transitionId": "hold", "from": ["open"], "to": "held", "payload": ${JSON.stringify(payload)} }]
  }`);
  const domain = buildDomain(PROJECT, MODULE, [{ path: l4Path, text: l4Text }]);
  const built = buildStagePorts(
    PROJECT,
    MODULE,
    [{ path: l4Path, text: l4Text }],
    domain.map(file => ({ path: `l1/${MODULE}/${file.path}`, text: file.content })),
  );
  const port = built.files.find(file => file.path.endsWith('/ParcelPort.defs.ts'));
  assert.ok(port);
  const def = load(port.content, port.path) as StagePortDefinition;
  const fn = def.data.functions.find(item => item.name === 'transition');
  assert.ok(fn);
  return fn;
}

const MARKED_FIELDS = `
  "stampedAt": { "type": "timestamp", "filledBy": "module" },
  "stampedBy": { "type": "record", "to": ["Clerk"], "filledBy": "module" },
  "remark": { "type": "string" },
  "sealCode": { "type": "string", "required": true, "filledBy": "module" },
  "shelfRef": { "type": "string", "owner": "organization" },
  "details": {
    "type": "object",
    "fields": {
      "reason": { "type": "text" },
      "closedAt": { "type": "timestamp", "filledBy": "module" }
    }
  }
`;

void test('d1_529 s1: an empty payload still patches the optional module fields, and only those', () => {
  const fn = withTransitionSignature(VERSIONED_TRANSITION, () => transitionOf(MARKED_FIELDS, []));
  assert.deepEqual(fn.params.map(param => param.name), ['id', 'expectedVersion', 'status', 'patch']);
  assert.equal(fn.params.find(param => param.name === 'status')?.type, '"open" | "held"');
  assert.equal(
    fn.params.find(param => param.name === 'patch')?.type,
    '{ stampedAt?: string | null; stampedBy?: string | null; details?: { closedAt?: string | null } }',
  );
  assert.deepEqual(fn.writeFields, ['status', 'stampedAt', 'stampedBy', 'details.closedAt']);
});

void test('d1_529 s1: a payload field a person fills enters the patch in L4 order, the state never does', () => {
  const fn = withTransitionSignature(
    VERSIONED_TRANSITION,
    () => transitionOf(MARKED_FIELDS, ['details.reason', 'stampedAt', 'shelfRef', 'status', 'remark']),
  );
  assert.equal(
    fn.params.find(param => param.name === 'patch')?.type,
    '{ stampedAt?: string | null; stampedBy?: string | null; remark?: string | null; details?: { reason?: string | null; closedAt?: string | null } }',
  );
  assert.deepEqual(fn.writeFields, ['status', 'stampedAt', 'stampedBy', 'remark', 'details.reason', 'details.closedAt']);
});

void test('d1_529 s1: with no field besides the state the transition has no patch', () => {
  const fn = withTransitionSignature(VERSIONED_TRANSITION, () => transitionOf('"remark": { "type": "string" }', []));
  assert.deepEqual(fn.params.map(param => param.name), ['id', 'expectedVersion', 'status']);
  assert.deepEqual(fn.writeFields, ['status']);
});

void test('d1_529 s1: a catalog transition without expectedVersion stays as before', () => {
  const fn = withTransitionSignature(UNVERSIONED_TRANSITION, () => transitionOf(MARKED_FIELDS, ['remark']));
  assert.deepEqual(fn.params, [{ name: 'id', type: 'string' }, { name: 'status', type: '"open" | "held"' }]);
  assert.equal(fn.writeFields, undefined);
});

test('d1_559 s1: the stage port carries assign_role, link_contact and list_contacts with their own sentences', () => {
  const l4 = wrap('harborKeeper', `{
    "entityId": "Keeper",
    "kind": "role",
    "subtype": "Person",
    "roleTag": "${MODULE}.Keeper",
    "record": { "fields": { "details": { "type": "object", "fields": { "${MODULE}": { "type": "object", "fields": {
      "grade": { "type": "string", "required": true },
      "note": { "type": "string" }
    } } } } } },
    "capabilities": { "edit.moduleNamespace": "Gives the role.", "link.contact": "Links the phone." }
  }`);
  const domain = entityDef('Keeper', 'mdm', `[
    { "path": "details.${MODULE}.grade", "writtenBy": "module" },
    { "path": "details.${MODULE}.note", "writtenBy": "module" }
  ]`);
  const built = buildStagePorts(PROJECT, MODULE, [{ path: `l4/${MODULE}/ontology/Keeper.defs.ts`, text: l4 }], [
    { path: `l1/${MODULE}/layer_3_domain/entities/Keeper.defs.ts`, text: domain },
  ]);
  const file = built.files.find(item => item.path.endsWith('KeeperPort.defs.ts'));
  assert.ok(file);
  const def = parseDefObject(file.content, file.path) as unknown as StagePortDefinition;
  console.log(JSON.stringify(def.data.functions.filter(fn => fn.name !== 'edit_moduleNamespace')));
  const byName = Object.fromEntries(def.data.functions.map(fn => [fn.name, fn]));
  assert.deepEqual(Object.keys(byName), ['edit_moduleNamespace', 'assign_role', 'link_contact', 'list_contacts']);
  assert.match(byName.list_contacts?.sentence ?? '', /^The active contacts of the given records.*relatedOfMany\(HasContact\)/u);
  assert.equal(byName.list_contacts?.writeFields, undefined);
  assert.match(byName.assign_role?.sentence ?? '', /^Gives the role to a person that already exists.*entity\.attachRole/u);
  assert.ok(byName.assign_role?.sentence.endsWith(' · who already has the role is refused with an error whose code is ALREADY_REGISTERED'));
  assert.deepEqual(byName.assign_role?.writeFields, [`details.${MODULE}.grade`, `details.${MODULE}.note`]);
  assert.equal(byName.assign_role?.nullable, undefined);
  assert.equal(byName.edit_moduleNamespace?.sentence, catalogSentence('edit.moduleNamespace', 'mdm'));
  assert.equal(byName.link_contact?.sentence, `${catalogSentence('link.contact', 'mdm')} · the value appears afterwards in details.base.contacts, in title`);
});

/** Sentence of each function of the one port built from `l4`. */
function sentencesOf(entityId: string, storage: 'mdm' | 'table', l4: string, fields: string): Record<string, string> {
  const built = buildStagePorts(PROJECT, MODULE, [{ path: `l4/${MODULE}/ontology/${entityId}.defs.ts`, text: wrap(`harbor${entityId}`, l4) }], [
    { path: `l1/${MODULE}/layer_3_domain/entities/${entityId}.defs.ts`, text: entityDef(entityId, storage, fields) },
  ]);
  const file = built.files.find(item => item.path.endsWith(`${entityId}Port.defs.ts`));
  assert.ok(file);
  const def = parseDefObject(file.content, file.path) as unknown as StagePortDefinition;
  return Object.fromEntries(def.data.functions.map(fn => [fn.name, fn.sentence]));
}

function berth(uniqueKeys: string): Record<string, string> {
  return sentencesOf('Berth', 'table', `{
    "entityId": "Berth",
    "kind": "entity",
    ${uniqueKeys}
    "record": { "fields": {
      "id": { "type": "uuid", "required": true, "derived": true },
      "code": { "type": "string", "required": true },
      "note": { "type": "string" }
    } },
    "capabilities": { "create": "Writes.", "update": "Changes.", "read.byId": "Reads." }
  }`, '[{ "path": "code", "writtenBy": "module" }, { "path": "note", "writtenBy": "module" }]');
}

test('d1_559 s1c: a function that writes a unique key says the code of the repeated row', () => {
  const repeated = ' · a row that repeats code throws an error whose code is 23505';
  const keyed = berth('"uniqueKeys": [["code"]],');
  assert.equal(keyed.create, `${catalogSentence('create', 'tdm')}${repeated}`);
  assert.equal(keyed.update, `${catalogSentence('update', 'tdm')}${repeated}`);
  assert.equal(keyed.read_byId, catalogSentence('read.byId', 'tdm'));
  const plain = berth('');
  assert.equal(plain.create, catalogSentence('create', 'tdm'));
  assert.equal(plain.update, catalogSentence('update', 'tdm'));
});

function skipper(platformPath: string, capabilities: string): Record<string, string> {
  return sentencesOf('Skipper', 'mdm', `{
    "entityId": "Skipper",
    "kind": "role",
    "subtype": "Person",
    "roleTag": "${MODULE}.Skipper",
    "record": { "fields": { "details": { "type": "object", "fields": { "person": { "type": "object", "fields": {
      "docId": { "type": "string", "title": "Document" },
      "nickname": { "type": "string", "title": "Nickname" }
    } } } } } },
    "capabilities": ${capabilities}
  }`, `[{ "path": "${platformPath}", "writtenBy": "module" }]`);
}

test('d1_559 s1c: edit_platformFields that writes the document says the code of a repeated one', () => {
  const edit = '{ "edit.platformFields": "Changes the document and the nickname." }';
  const catalog = catalogSentence('edit.platformFields', 'mdm');
  assert.equal(
    skipper('details.person.docId', edit).edit_platformFields,
    `${catalog} · a document that another record already holds throws an error whose code is DUPLICATE_RECORD`,
  );
  assert.equal(skipper('details.person.nickname', edit).edit_platformFields, catalog);
});

test('d1_559 s1c: listLinks of a record with link.contact points to list_contacts', () => {
  const catalog = catalogSentence('listLinks', 'mdm');
  const both = skipper('details.person.nickname', '{ "link.contact": "Links the phone.", "listLinks": "Shows the contacts." }');
  assert.equal(both.listLinks, `${catalog} · contacts are not read here: list_contacts reads them`);
  assert.equal(skipper('details.person.nickname', '{ "listLinks": "Shows the links." }').listLinks, catalog);
});

