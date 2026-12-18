/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildDomain, DOMAIN_SCHEMA, type DomainEntityData, type DomainField } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';

/** A real L4 def: an import line with braces, the object, a type and a default export. */
function wrap(name: string, object: string): string {
  return `import type { Ns5Thing, Ns5Readonly } from '/_102035_/l2/solution/types.js';\n\nexport const ${name} = ${object} as const;\n\nexport type ${name}Type = typeof ${name};\n\nexport default ${name};\n`;
}

const PROJECT = 102099;
const MODULE = 'shelf';

const NOTE = wrap('shelfEntityNote', `{
  "entityId": "Note",
  "kind": "entity",
  "description": "Uma nota com acento que nao pode sair no def.",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system", "derived": true, "description": "Identificador" },
      "title": { "type": "string", "required": true, "maxLength": 80 },
      "score": { "type": "number", "min": 0, "max": 10 },
      "label": { "type": "enum", "values": ["open", { "value": "closed", "title": "Fechado" }] },
      "parentId": { "type": "uuid", "to": "Note" },
      "ownerIds": { "type": "uuid", "to": ["Clerk"] },
      "code": { "type": "string", "indexed": true, "pattern": "^N-", "default": "N-0" },
      "tags": { "type": "string", "collection": true, "of": "string", "unique": true },
      "meta": { "type": "object", "open": true },
      "details": {
        "type": "object",
        "required": true,
        "fields": {
          "identity": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "code": { "type": "string", "required": true, "description": "Codigo da plataforma" }
            }
          },
          "extra": {
            "type": "object",
            "owner": "organization",
            "fields": {
              "note": { "type": "string" },
              "clock": { "type": "string", "filledBy": "system" }
            }
          },
          "stamp": { "type": "string", "derived": true, "description": "Calculado depois" }
        }
      }
    }
  }
}`);

const ROLE = wrap('shelfEntityClerk', `{
  "entityId": "Clerk",
  "kind": "role",
  "description": "Papel da plataforma.",
  "record": { "fields": { "id": { "type": "uuid", "required": true, "filledBy": "system" } } }
}`);

const RULES = wrap('shelfRules', `{
  "moduleName": "shelf",
  "rules": { "scoreStaysInRange": "Score stays between the bounds.", "titlePresent": "A title is present." }
}`);

const INDEX = wrap('shelfIndex', `{ "entities": ["Note"] }`);

function files() {
  return [
    { path: `l4/${MODULE}/ontology/index.defs.ts`, text: INDEX },
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: NOTE },
    { path: `l4/${MODULE}/rules.defs.ts`, text: RULES },
    { path: `l4/${MODULE}/ontology/Clerk.defs.ts`, text: ROLE },
  ];
}

void test('d1_480 s3a: types, groups, writtenBy and dependencies come from the L4 fixture', () => {
  const written = buildDomain(PROJECT, MODULE, files());
  const paths = written.map(file => file.path).sort();
  assert.deepEqual(paths, [
    'layer_3_domain/entities/Clerk.defs.ts',
    'layer_3_domain/entities/Note.defs.ts',
    'layer_3_domain/errors.defs.ts',
  ]);
  const note = definition(written.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const data = note.data as DomainEntityData;
  assert.equal(note.artifactType, 'l1DomainEntity');
  assert.equal(note.schemaVersion, DOMAIN_SCHEMA);
  assert.equal(note.status, 'pending');
  assert.equal(data.storage, 'table');
  assert.equal('rules' in data, false);
  assert.equal('groups' in data, false);
  const byPath = new Map(data.fields.map(field => [field.path, field]));
  for (const field of data.fields) assertLean(field);
  assert.equal(byPath.has('details'), false);
  assert.equal(byPath.has('details.identity'), false);
  assert.equal(byPath.get('id')?.writtenBy, 'system');
  assert.equal(byPath.get('id')?.derived, undefined);
  assert.equal(byPath.get('details.stamp')?.writtenBy, undefined);
  assert.equal(byPath.get('details.stamp')?.derived, true);
  assert.equal(byPath.get('details.identity.code')?.writtenBy, 'module');
  assert.equal(byPath.get('details.identity.code')?.derived, undefined);
  assert.equal(byPath.get('details.extra.note')?.writtenBy, 'organization');
  assert.equal(byPath.get('title')?.writtenBy, 'module');
  assert.equal(byPath.get('title')?.derived, undefined);
  assert.deepEqual(note.dependencies, [
    '_102034_/l4/ontology/tdm.defs.ts',
    `_102099_/l4/${MODULE}/ontology/Note.defs.ts`,
  ]);
  const clerk = definition(written.find(file => file.path.endsWith('/Clerk.defs.ts'))?.content ?? '');
  assert.deepEqual(clerk.dependencies, [
    '_102034_/l4/ontology/mdm.defs.ts',
    `_102099_/l4/${MODULE}/ontology/Clerk.defs.ts`,
  ]);
  assert.equal((clerk.data as DomainEntityData).storage, 'mdm');
  const errors = definition(written.find(file => file.path.endsWith('/errors.defs.ts'))?.content ?? '');
  assert.equal(errors.schemaVersion, '2026-12-16-l1-domain-v1');
  assert.deepEqual(errors.dependencies, []);
  assert.equal(errors.artifactType, 'l1DomainErrors');
  assert.deepEqual(errors.data, {
    errors: [
      { code: 'NOT_FOUND', category: 'notFound', i18nKey: 'shelf.errors.NOT_FOUND', defaultTextEn: 'Not found.' },
      { code: 'VERSION_CONFLICT', category: 'conflict', i18nKey: 'shelf.errors.VERSION_CONFLICT', defaultTextEn: 'The record changed since it was read.' },
      { code: 'FORBIDDEN_ACTOR', category: 'forbidden', i18nKey: 'shelf.errors.FORBIDDEN_ACTOR', defaultTextEn: 'The actor is not allowed.' },
    ],
  });
  const joined = written.map(file => file.content).join('\n');
  assert.equal(/[áàâãéêíóôõúç]/iu.test(joined), false);
  assert.equal(joined.includes('description'), false);
  assert.equal(joined.includes('Fechado'), false);
});

void test('d1_480 s5d: a table entity with no filledBy takes id and version from the tdm catalog', () => {
  const card = wrap('shelfEntityCard', `{
    "entityId": "Card",
    "kind": "entity",
    "record": {
      "fields": {
        "id": { "type": "uuid", "required": true, "derived": true },
        "version": { "type": "integer", "required": true, "derived": true },
        "title": { "type": "string", "required": true },
        "details": { "type": "object", "fields": { "note": { "type": "string" } } }
      }
    }
  }`);
  const written = buildDomain(PROJECT, MODULE, [
    { path: `l4/${MODULE}/ontology/Card.defs.ts`, text: card },
    { path: `l4/${MODULE}/rules.defs.ts`, text: RULES },
  ]);
  const cardDef = definition(written.find(file => file.path.endsWith('/Card.defs.ts'))?.content ?? '');
  const byPath = new Map((cardDef.data as DomainEntityData).fields.map(field => [field.path, field]));
  assert.equal(byPath.get('id')?.writtenBy, 'system');
  assert.equal(byPath.get('id')?.derived, undefined);
  assert.equal(byPath.get('version')?.writtenBy, 'system');
  assert.equal(byPath.get('version')?.derived, undefined);
  assert.equal(byPath.get('title')?.writtenBy, 'module');
  assert.equal(byPath.get('title')?.derived, undefined);
  assert.equal(byPath.get('details.note')?.writtenBy, 'module');
  assert.deepEqual(cardDef.dependencies, [
    '_102034_/l4/ontology/tdm.defs.ts',
    `_102099_/l4/${MODULE}/ontology/Card.defs.ts`,
  ]);
});

void test('d1_480 s10: organization owner and copied shape', () => {
  const written = buildDomain(PROJECT, MODULE, files());
  const note = definition(written.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const byPath = new Map((note.data as DomainEntityData).fields.map(field => [field.path, field]));
  assert.equal(byPath.get('details.extra.note')?.writtenBy, 'organization');
  assert.equal(byPath.get('details.extra.note')?.derived, undefined);
  assert.equal(byPath.get('details.identity.code')?.writtenBy, 'module');
  assert.equal(byPath.get('details.extra.clock')?.writtenBy, 'system');
  assert.equal(byPath.get('details.extra.clock')?.derived, undefined);
  for (const field of byPath.values()) assertLean(field);
});

void test('d1_498 s8: filledBy module stays module; platform and system are system', () => {
  const crate = wrap('shelfEntityCrate', `{
    "entityId": "Crate",
    "kind": "entity",
    "record": {
      "fields": {
        "id": { "type": "uuid", "required": true, "filledBy": "system" },
        "tally": { "type": "string", "required": true, "filledBy": "module" },
        "seal": { "type": "string", "filledBy": "platform" },
        "mark": { "type": "string", "filledBy": "system" }
      }
    }
  }`);
  const written = buildDomain(PROJECT, MODULE, [
    { path: `l4/${MODULE}/ontology/Crate.defs.ts`, text: crate },
  ]);
  const crateDef = definition(written.find(file => file.path.endsWith('/Crate.defs.ts'))?.content ?? '');
  const byPath = new Map((crateDef.data as DomainEntityData).fields.map(field => [field.path, field]));
  assert.equal(byPath.get('tally')?.writtenBy, 'module');
  assert.equal(byPath.get('seal')?.writtenBy, 'system');
  assert.equal(byPath.get('mark')?.writtenBy, 'system');
  assert.equal(byPath.get('id')?.writtenBy, 'system');
});

void test('d1_480 s9a: buildDomain ignores a missing rules.defs.ts', () => {
  const written = buildDomain(PROJECT, MODULE, [
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: NOTE },
    { path: `l4/${MODULE}/ontology/Clerk.defs.ts`, text: ROLE },
  ]);
  const paths = written.map(file => file.path).sort();
  assert.deepEqual(paths, [
    'layer_3_domain/entities/Clerk.defs.ts',
    'layer_3_domain/entities/Note.defs.ts',
    'layer_3_domain/errors.defs.ts',
  ]);
});

const DROPPED = ['type', 'required', 'indexed', 'pattern', 'default', 'min', 'max', 'maxLength', 'enum', 'to', 'open', 'collection', 'of', 'unique', 'groups'];

function assertLean(field: DomainField): void {
  for (const key of DROPPED) assert.equal(key in field, false, `${field.path} still has ${key}`);
  const keys = Object.keys(field).sort();
  assert.deepEqual(keys, field.derived === true ? ['derived', 'path'] : ['path', 'writtenBy']);
}

function definition(content: string): { artifactType: string; schemaVersion: string; status: string; dependencies: string[]; data: unknown } {
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  return JSON.parse(content.slice(start, end + 1)) as { artifactType: string; schemaVersion: string; status: string; dependencies: string[]; data: unknown };
}
