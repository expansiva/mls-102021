/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/childRecord.test.ts" enhancement="_blank"/>

// d1_221 s2: the usecase that writes the parent records the child the L4 says it writes, after the outside call. The answers are the one of
// the T1 for `createContentFile` (mls-102047@6b31bb06, which calls the gateway and records nothing: refused) and the same file with the
// record added after the call (derived by hand from it: no model ran), which is accepted and compiles against the port.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { childRecordProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { childRecordFieldsOf, childRecordSection, childRecordsOf, loadUsecaseContext, systemFieldsOf, systemFieldsSection, usecaseAnswerProblems } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';
import { scratchDir, scratchTsconfigExtends } from '/_102021_/l2/agentMaterializeL1/testing/scratchDir.js';

const PROJECT = 102099;
const MODULE = 'conteudo';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const fixture = (name: string): string => readFileSync(path.join(HERE, 'fixtures', name), 'utf8');
const CALLS_ONLY = fixture('createContentFileCallsGateway.recorded.txt').replace(/_102047_/gu, '_102099_');
const RECORDS = fixture('createContentFileRecordsPublication.recorded.txt').replace(/_102047_/gu, '_102099_');
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function unit(artifactType: string, artifactId: string, data: Record<string, unknown>, outputRef: string, dependencies: string[] = []): M12Unit {
  const definition = { artifactType, artifactId, moduleName: MODULE, data, dependencies };
  return { definition, declared: definition, outputRef, defRef: outputRef.replace(/\.ts$/u, '.defs.ts'), output: { project: PROJECT, level: 1, folder: '', shortName: artifactId, extension: '.ts' } } as unknown as M12Unit;
}

const portRef = (token: string): string => `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/${token}Repository.ts`;
const CONNECTIONS = [{ connectionId: 'github', operationId: 'gravarArquivo', consumer: 'createContentFile', entityRefs: ['ContentFile'], effect: 'update' }];
const L4 = `export const x = ${JSON.stringify({ modules: [{ moduleName: 'repoHost' }, { moduleName: MODULE }] })} as const;`;
const REPO_L4 = `export const repoHostIntegration = ${JSON.stringify({ externalSystems: [{ id: 'github', title: 'GitHub', description: 'Repository', settings: [], operations: [{ operationId: 'gravarArquivo', direction: 'call' }] }] })} as const;`;

function setup(withChild: boolean) {
  const outbound = unit('integrationOutbound', 'outbound', { connections: CONNECTIONS }, `_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/integration/outbound.defs.ts`);
  const parentEntity = unit('domainEntity', 'ContentFile', { entityId: 'ContentFile', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/contentFile.ts`);
  const parentPort = unit('repositoryPort', 'ContentFileRepository', { entityId: 'ContentFile', interfaceName: 'ContentFileRepository' }, portRef('contentFile'));
  const childPort = unit('repositoryPort', 'PublicationRepository', { entityId: 'Publication', interfaceName: 'PublicationRepository' }, portRef('publication'));
  const childEntity = unit('domainEntity', 'Publication', { entityId: 'Publication', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/publication.ts`);
  const dependencies = [parentPort.defRef, ...(withChild ? [childPort.defRef] : [])];
  const create = unit('usecase', 'createContentFile', {
    usecaseId: 'createContentFile', entityId: 'ContentFile', operation: 'create', rulesApplied: [], effects: [],
    ...(withChild ? { writes: ['ContentFile', 'Publication'] } : {}),
    functions: [{ functionName: 'createContentFile', input: [{ name: 'path', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createContentFile.ts`, dependencies);
  const files: Record<string, string> = {
    [`_${PROJECT}_/l4/organization/registry.defs.ts`]: L4,
    [`_${PROJECT}_/l4/repoHost/integration.defs.ts`]: REPO_L4,
    [`_${PROJECT}_/l1/repoHost/layer_1_external/connections/github.ts`]: fixture('githubDeclaration.recorded.txt'),
  };
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [create, outbound, parentEntity, parentPort, childPort, childEntity], read: async (ref: string) => files[ref.replace(/^\//u, '')] ?? null } as never;
  return { ctx, create };
}

async function withHost<T>(run: () => Promise<T>): Promise<T> {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  try { return await run(); } finally { (globalThis as { mls: unknown }).mls = previous; }
}

void test('d1_433: a port among the dependencies that the def does not list in `writes` is a read, and a def without `writes` records its entity and its children', () => {
  const read = setup(true);
  const data = read.create.definition.data as Record<string, unknown>;
  delete data.writes;
  assert.deepEqual(childRecordsOf(read.ctx, read.create), [], 'no writes, no children: the port of another entity is read');
  data.children = [{ childId: 'Publication', relationshipId: 'contentFilePublications', cardinality: 'many' }];
  assert.deepEqual(childRecordsOf(read.ctx, read.create), [{ entityId: 'Publication', port: 'PublicationRepository', owned: true }], 'the child the def names is recorded');
  data.children = [];
  data.writes = ['ContentFile'];
  assert.deepEqual(childRecordsOf(read.ctx, read.create), [], 'writes without it: a read');
});

void test('d1_221 s2: the entities a usecase records are the ports of its def that are not its own entity, and only those', () => {
  const withChild = setup(true);
  assert.deepEqual(childRecordsOf(withChild.ctx, withChild.create), [{ entityId: 'Publication', port: 'PublicationRepository', owned: false }]);
  const alone = setup(false);
  assert.deepEqual(childRecordsOf(alone.ctx, alone.create), []);
});

void test('d1_221 s2: the section names the port and the order, with the outside call when there is one, and says nothing when there is no record', () => {
  const records = [{ entityId: 'Publication', port: 'PublicationRepository' }];
  const outside = childRecordSection(records, ['gravarArquivo']);
  assert.match(outside, /resolveRepository<PublicationRepository>\(ctx, 'PublicationRepository'\)/u);
  assert.match(outside, /only once the call to `gravarArquivo` has answered with success/u);
  const inside = childRecordSection(records, []);
  assert.match(inside, /same transaction/u);
  assert.equal(inside.includes('gravarArquivo'), false);
  assert.equal(childRecordSection([], ['gravarArquivo']), '');
});

void test('d1_221 s2: the answer that calls the gateway and records nothing is refused; recording after the call passes', async () => {
  await withHost(async () => {
    const { ctx, create } = setup(true);
    const loaded = await loadUsecaseContext(ctx, create);
    const header = loaded.header;
    assert.match(loaded.human, /Records this usecase writes with its entity/u, 'the prompt carries the section');
    assert.match(loaded.human, /only once the call to `gravarArquivo` has answered with success/u);
    const withHeader = (code: string): string => `${header}\n${code.split('\n').slice(1).join('\n')}`;
    const refused = (await usecaseAnswerProblems(ctx, create, withHeader(CALLS_ONLY), [])).filter(item => item.startsWith('CHILD_RECORD'));
    assert.equal(refused.length, 1);
    assert.match(refused[0], /^CHILD_RECORD_MISSING: .*Publication/u);
    const accepted = (await usecaseAnswerProblems(ctx, create, withHeader(RECORDS), [])).filter(item => item.startsWith('CHILD_RECORD'));
    assert.deepEqual(accepted, []);
    // Another usecase of a def without the child port is not asked for it.
    const none = setup(false);
    const noLoaded = await loadUsecaseContext(none.ctx, none.create);
    assert.equal(noLoaded.human.includes('Records this usecase writes'), false);
    const noHeader = noLoaded.header;
    assert.deepEqual((await usecaseAnswerProblems(none.ctx, none.create, `${noHeader}\n${CALLS_ONLY.split('\n').slice(1).join('\n')}`, [])).filter(item => item.startsWith('CHILD_RECORD')), []);
  });
});

void test('d1_221 s2: an import, a comment, a read of the port or a record before the call are not the record', () => {
  const records = [{ entityId: 'Publication', port: 'PublicationRepository' }];
  const after = ['gravarArquivo'];
  assert.deepEqual(childRecordProblems(RECORDS, records, after), []);
  const importOnly = CALLS_ONLY;
  assert.match(childRecordProblems(importOnly, records, after)[0], /^CHILD_RECORD_MISSING/u);
  const commented = RECORDS.replace('await publications.create(publication);', '// await publications.create(publication);');
  assert.match(childRecordProblems(commented, records, after)[0], /^CHILD_RECORD_MISSING/u);
  const reading = RECORDS.replace('await publications.create(publication);', 'await publications.list({});');
  assert.match(childRecordProblems(reading, records, after)[0], /^CHILD_RECORD_MISSING/u);
  const unbound = RECORDS.replace("const publications = resolveRepository<PublicationRepository>(ctx, 'PublicationRepository');", '');
  assert.match(childRecordProblems(unbound, records, after)[0], /^CHILD_RECORD_MISSING/u);
  const ownCreate = RECORDS.replace('await publications.create(publication);', 'await repository.create(publication as never);');
  assert.match(childRecordProblems(ownCreate, records, after)[0], /^CHILD_RECORD_MISSING/u, 'the create of another port is not it');
  const before = RECORDS
    .replace(/\n  \/\/ The repository accepted the file[\s\S]*?await publications\.create\(publication\);\n/u, '\n')
    .replace('  const created = await repository.create(record);', "  const publication = { id: 'p' };\n  await publications.create(publication as never);\n  const created = await repository.create(record);");
  assert.match(childRecordProblems(before, records, after)[0], /^CHILD_RECORD_BEFORE_CALL/u);
  assert.deepEqual(childRecordProblems(before, records, []), [], 'with no outside call the order is the transaction, not a call');
});

void test('d1_221 s2: the usecase that records the publication compiles against the ports', async () => {
  const root = path.resolve(HERE, '../../../../..');
  const dir = scratchDir('child-proof-');
  try {
    const flat = (source: string): string => source
      .replace(/\/_102099_\/l1\/repoHost\/layer_1_external\/connections\/github\.js/gu, './github.js')
      .replace(/\/_102099_\/l1\/conteudo\/layer_1_external\/adapters\/integration\/outbound\.js/gu, './outbound.js')
      .replace(/\/_102099_\/l1\/conteudo\/layer_2_application\/ports\/contentFileRepository\.js/gu, './port.js')
      .replace(/\/_102099_\/l1\/conteudo\/layer_2_application\/ports\/publicationRepository\.js/gu, './publicationPort.js')
      .replace(/\/_102099_\/l1\/conteudo\/layer_3_domain\/entities\/contentFile\.js/gu, './entity.js')
      .replace(/\/_102099_\/l1\/conteudo\/layer_3_domain\/entities\/publication\.js/gu, './publication.js');
    writeFileSync(path.join(dir, 'github.ts'), fixture('githubDeclaration.recorded.txt'));
    writeFileSync(path.join(dir, 'outbound.ts'), "import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\nexport interface GithubGateway { gravarArquivo(input: { caminho: string; conteudo: string; mensagemRegistro: string }, ctx: RequestContext): Promise<{ revisao: string }>; }\n");
    writeFileSync(path.join(dir, 'entity.ts'), "export interface ContentFile { id: string; version: number; folderId: string; path: string; title: string; lastChangedAt?: string; details: { fileName: string; repositoryRevision?: string; changeOrigin?: 'module' | 'external'; lastPublishedAt?: string } }\n");
    writeFileSync(path.join(dir, 'publication.ts'), 'export interface Publication { id: string; version: number; contentFileId: string; publishedAt: string; changeKind: \'created\' | \'changed\' }\n');
    writeFileSync(path.join(dir, 'port.ts'), "import type { ContentFile } from './entity.js';\nexport interface ContentFileRepository { create(record: ContentFile): Promise<ContentFile>; list(filter: { path?: string }): Promise<ContentFile[]>; }\n");
    writeFileSync(path.join(dir, 'publicationPort.ts'), "import type { Publication } from './publication.js';\nexport interface PublicationRepository { create(record: Publication): Promise<Publication>; list(filter: object): Promise<Publication[]>; }\n");
    writeFileSync(path.join(dir, 'usecase.ts'), flat(RECORDS));
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ extends: scratchTsconfigExtends, compilerOptions: { noEmit: true, skipLibCheck: true }, files: ['usecase.ts'] }));
    let diagnostics = '';
    try {
      execFileSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['--pretty', 'false', '-p', path.join(dir, 'tsconfig.json')], { cwd: root, encoding: 'utf8' });
    } catch (error) {
      const failed = error as { stdout?: string; stderr?: string };
      diagnostics = `${failed.stdout ?? ''}${failed.stderr ?? ''}`;
    }
    assert.equal(diagnostics, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

void test('d1_224 s2: the section lists the fields of the child from the def and the type of its entity, with where each one comes from', async () => {
  const publicationDef = (JSON.parse(/definition = (\{[\s\S]*\}) as const;/u.exec(fixture('conteudo1ed8ee26/publication.defs.recorded.txt'))![1]) as { data: Record<string, unknown> }).data;
  const publicationTs = fixture('conteudo1ed8ee26/publication.recorded.txt');
  const { ctx: base, create } = setup(true);
  const entityUnit = unit('domainEntity', 'Publication', publicationDef, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/publication.ts`);
  const baseUnits = (base as unknown as { units: M12Unit[]; read: (ref: string) => Promise<string | null>; run: unknown }).units.filter(item => !(item.definition.artifactType === 'domainEntity' && item.definition.artifactId === 'Publication'));
  const editorUnit = unit('domainEntity', 'Editor', { entityId: 'Editor', storageTarget: 'mdm', fields: [] }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/editor.ts`);
  const ctx = { ...(base as object), units: [...baseUnits, entityUnit, editorUnit] } as never;
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: { [keyOf(entityUnit.output as M12FileInfo)]: { getContent: async () => publicationTs } }, getKeyToFile: keyOf } };
  try {
    const [records] = [await childRecordFieldsOf(ctx, create)];
    assert.equal(records.length, 1);
    const byPath = new Map(records[0].fields.map(field => [field.path, field]));
    // The object that only holds the members below it is not listed; the identity, the version and the moment are, each with the origin of the module.
    assert.deepEqual([...byPath.keys()].sort(), ['contentPath', 'details.operation', 'details.revision', 'details.title', 'editorId', 'folder', 'id', 'publishedAt', 'version']);
    assert.deepEqual([byPath.get('id')?.origin, byPath.get('id')?.required], ['the identity of a new record: `ctx.idGenerator.newId()`', true]);
    assert.equal(byPath.get('version')?.origin, 'the version of a new record: `1`');
    assert.equal(byPath.get('publishedAt')?.origin, 'the moment of the write: `ctx.clock.nowIso()`');
    assert.deepEqual([byPath.get('contentPath')?.required, byPath.get('contentPath')?.type], [true, 'reference to ContentFile']);
    assert.match(byPath.get('contentPath')?.origin ?? '', /^the identity of the ContentFile this usecase writes$/u);
    // d1_413 s4: without `origins`, a reference is not the person of the session. It comes from the input.
    assert.match(byPath.get('editorId')?.origin ?? '', /^Editor: the id of that record, from the input; if the input does not carry it, throw an error that names the field$/u);
    assert.equal(byPath.get('folder')?.required, true);
    assert.equal(byPath.get('details.operation')?.required, true);
    assert.equal(byPath.get('details.title')?.required, false);
    assert.equal(byPath.get('details.revision')?.required, false);
    assert.match(byPath.get('folder')?.origin ?? '', /^a value of the step: the input of this usecase or the answer of the outside call, never a default$/u);
    const text = childRecordSection(records, ['gravarArquivo']);
    assert.match(text, /Fields of Publication \(a missing one is an error that names it, not a value made up\):/u);
    assert.match(text, /- editorId \(reference to Editor, required\): Editor: the id of that record, from the input/u);
    assert.match(text, /- details\.title \(string, optional\): a value of the step/u);
    assert.match(text, /- id \(uuid, required\): the identity of a new record: `ctx\.idGenerator\.newId\(\)`/u);
    assert.match(text, /- version \(integer, required\): the version of a new record: `1`/u);
    assert.match(text, /- publishedAt \(timestamp, required\): the moment of the write/u);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

// d1_396 s3: a field the system fills is not the screen's. A reference to a person of the MDM is the person of the session, a moment is `nowIso`, and the value of the input is ignored.
const PERSON_ORIGIN = /person\.mdmId/u;
const IGNORED = /ignore/iu;

async function publicationWith(mutate: (fields: Array<Record<string, unknown>>) => Array<Record<string, unknown>>, extraEntities: string[] = []) {
  const publicationDef = (JSON.parse(/definition = (\{[\s\S]*\}) as const;/u.exec(fixture('conteudo1ed8ee26/publication.defs.recorded.txt'))![1]) as { data: Record<string, unknown> }).data;
  const data = { ...publicationDef, fields: mutate(publicationDef.fields as Array<Record<string, unknown>>) };
  const publicationTs = fixture('conteudo1ed8ee26/publication.recorded.txt');
  const { ctx: base, create } = setup(true);
  const entityUnit = unit('domainEntity', 'Publication', data, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/publication.ts`);
  const baseUnits = (base as unknown as { units: M12Unit[] }).units.filter(item => !(item.definition.artifactType === 'domainEntity' && item.definition.artifactId === 'Publication'));
  const editorUnit = unit('domainEntity', 'Editor', { entityId: 'Editor', storageTarget: 'mdm', fields: [] }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/editor.ts`);
  const others = extraEntities.map(id => unit('domainEntity', id, { entityId: id, storageTarget: 'moduleDatabase', fields: [] }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/${id}.ts`));
  const ctx = { ...(base as object), units: [...baseUnits, entityUnit, editorUnit, ...others] } as never;
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: { [keyOf(entityUnit.output as M12FileInfo)]: { getContent: async () => publicationTs } }, getKeyToFile: keyOf } };
  try {
    const [records] = [await childRecordFieldsOf(ctx, create)];
    return new Map(records[0].fields.map(field => [field.path, field]));
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
}

void test('d1_396 s3: a reference to a person of the MDM that the system fills is the person of the session, and the value of the screen is ignored', async () => {
  // d1_413 s4: the fixed rule is gone. Without `origins`, even a derived reference comes from the input and names the field when it is missing.
  const byPath = await publicationWith(fields => fields.map(field => (field.name === 'editorId' ? { ...field, derived: true } : field)));
  const origin = byPath.get('editorId')?.origin ?? '';
  assert.match(origin, /from the input/u);
  assert.match(origin, /throw an error that names the field/u);
  assert.equal(PERSON_ORIGIN.test(origin), false, 'the session is not invented');
  assert.equal(IGNORED.test(origin), false);
});

void test('d1_396 s3: the moment the system fills is `ctx.clock.nowIso()`, and a derived reference to an entity of the module is a reference of the input, as any other', async () => {
  const byPath = await publicationWith(fields => [...fields.map(field => (field.name === 'editorId' ? { ...field, derived: true } : field)), { name: 'relatedId', type: 'record', ref: 'Related', derived: true }], ['Related']);
  assert.equal(byPath.get('publishedAt')?.origin, 'the moment of the write: `ctx.clock.nowIso()`');
  assert.match(byPath.get('relatedId')?.origin ?? '', /^Related: the id of that record, from the input;/u);
  const plain = await publicationWith(fields => fields);
  assert.match(plain.get('editorId')?.origin ?? '', /^Editor: the id of that record, from the input;/u, 'd1_413 s4: a reference with no origin comes from the input');
});

void test('d1_396 s3: the section of the child says what a system value without a fixed origin follows', () => {
  const text = childRecordSection([{ entityId: 'Child', port: 'ChildRepository', parentId: 'Parent', fields: [] }], []);
  assert.match(text, /Another value the system fills is the one the l4 description of the field gives, never the screen's and never a value made up/u);
});

void test('d1_396 s3: the entity a create or an update writes gets the fields the system fills, each with its origin, and a read or a calculation gets none', async () => {
  const ownFields = [
    { name: 'id', type: 'uuid', derived: true }, { name: 'version', type: 'integer', derived: true },
    { name: 'openedById', type: 'record', ref: 'Editor', derived: true },
    { name: 'reviewerId', type: 'record', ref: 'Editor' },
    { name: 'closedAt', type: 'timestamp', derived: true },
    { name: 'total', type: 'number', derived: true },
    { name: 'path', type: 'string' },
  ];
  const operations = ['create', 'update', 'list'];
  await withHost(async () => {
    for (const operation of operations) {
      const { ctx: base } = setup(false);
      const baseCtx = base as unknown as { units: M12Unit[] };
      const own = unit('domainEntity', 'ContentFile', { entityId: 'ContentFile', storageTarget: 'moduleDatabase', fields: ownFields }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/contentFile.ts`);
      const editor = unit('domainEntity', 'Editor', { entityId: 'Editor', storageTarget: 'mdm', fields: [] }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/editor.ts`);
      const usecase = unit('usecase', `${operation}ContentFile`, {
        usecaseId: `${operation}ContentFile`, entityId: 'ContentFile', operation, rulesApplied: [], effects: [],
        functions: [{ functionName: `${operation}ContentFile`, input: [{ name: 'path', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
      }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/${operation}ContentFile.ts`, [portRef('contentFile').replace('.ts', '.defs.ts')]);
      const ctx = { ...(base as object), units: [...baseCtx.units.filter(item => item.definition.artifactType !== 'domainEntity' && item.definition.artifactType !== 'usecase'), own, editor, usecase] } as never;
      const loaded = await loadUsecaseContext(ctx, usecase);
      const start = loaded.human.indexOf('## Fields the system fills in this entity');
      if (operation === 'list') {
        assert.equal(start, -1, 'a read writes nothing');
        continue;
      }
      assert.notEqual(start, -1, `${operation}: the prompt carries the section`);
      const section = loaded.human.slice(start).split('\n## ')[0];
      // d1_413 s4: a def with no `origins` does not call the reference the person of the session. The timestamp stays.
      assert.equal(/openedById/u.test(section), false);
      assert.match(section, /- closedAt \(timestamp\): the moment of the write: `ctx\.clock\.nowIso\(\)`/u);
      assert.match(section, /never takes one from the screen or the input|ignores any value the screen/u, 'the screen is not the source');
      assert.equal(/reviewerId|total|- path|- id |- version/u.test(section), false, 'a field the person fills, a calculation, the identity and the version are not listed');
    }
  });
});

// d1_396 s3b: the system fills the origin on a create; an update keeps the value stored, unless the l4 description says the field marks the last change.
async function systemSectionOf(operation: 'create' | 'update'): Promise<string> {
  return withHost(async () => {
    const { ctx: base } = setup(false);
    const baseCtx = base as unknown as { units: M12Unit[] };
    const ownFields = [
      { name: 'openedById', type: 'record', ref: 'Editor', derived: true },
      { name: 'closedAt', type: 'timestamp', derived: true },
      { name: 'path', type: 'string' },
    ];
    const own = unit('domainEntity', 'ContentFile', { entityId: 'ContentFile', storageTarget: 'moduleDatabase', fields: ownFields }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/contentFile.ts`);
    const editor = unit('domainEntity', 'Editor', { entityId: 'Editor', storageTarget: 'mdm', fields: [] }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/editor.ts`);
    const usecase = unit('usecase', `${operation}ContentFile`, {
      usecaseId: `${operation}ContentFile`, entityId: 'ContentFile', operation, rulesApplied: [], effects: [],
      functions: [{ functionName: `${operation}ContentFile`, input: [{ name: 'path', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
    }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/${operation}ContentFile.ts`, [portRef('contentFile').replace('.ts', '.defs.ts')]);
    const ctx = { ...(base as object), units: [...baseCtx.units.filter(item => item.definition.artifactType !== 'domainEntity' && item.definition.artifactType !== 'usecase'), own, editor, usecase] } as never;
    const loaded = await loadUsecaseContext(ctx, usecase);
    return loaded.human.slice(loaded.human.indexOf('## Fields the system fills in this entity')).split('\n## ')[0];
  });
}

void test('d1_396 s3b: on a create the usecase writes the origin of each field the system fills', async () => {
  const section = await systemSectionOf('create');
  assert.match(section, /on a create the usecase ignores any value the screen or the input carries for them and writes the origin below/u);
  // d1_413 s4: openedById is not the session unless `origins` says so.
  assert.equal(/openedById/u.test(section), false);
  assert.match(section, /- closedAt \(timestamp\): the moment of the write: `ctx\.clock\.nowIso\(\)`/u);
  assert.equal(/keeps the value (already )?stored/u.test(section), false, 'a create has no stored value to keep');
});

void test('d1_398 s1: the create section tells the model to leave a moment empty when the l4 description names a later operation', () => {
  const text = systemFieldsSection([{
    path: 'finishedAt',
    type: 'timestamp',
    origin: 'the moment of the write: `ctx.clock.nowIso()`',
  }], 'create');
  assert.match(text, /does not name a later moment/);
  assert.match(text, /leaves that field empty/);
  assert.match(text, /l4 description decides/u);
});

void test('d1_396 s3b: on an update the usecase keeps the stored value, never the screen\'s, and writes the origin only when the l4 description marks the last change', async () => {
  const section = await systemSectionOf('update');
  assert.match(section, /on an update the usecase keeps the value already stored in the record and never takes one from the screen or the input/u);
  assert.match(section, /does not write the origin below/u, 'an update does not write the origin');
  assert.match(section, /whose l4 description says it marks the last change/u, 'the exception is the l4 description, which the model decides');
  assert.equal(/on a create and on an update/u.test(section), false, 'no longer one rule for both operations');
  assert.equal(/writes the origin below\./u.test(section), false, 'the update is not told to write the origin');
  assert.equal(/openedById/u.test(section), false, 'd1_413 s4: an update has no origins, so the reference is not named as the session');
});

void test('d1_413 s4: origins name the field, and a many child is a list only on create', () => {
  const entity = unit('domainEntity', 'Despesa', {
    entityId: 'Despesa', storageTarget: 'moduleDatabase',
    fields: [{ name: 'colaboradorId', type: 'record', ref: 'Colaborador' }, { name: 'openedAt', type: 'timestamp', derived: true }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/despesa.ts`);
  const data = {
    usecaseId: 'createDespesa', entityId: 'Despesa', operation: 'create', rulesApplied: [], effects: [],
    functions: [{ functionName: 'createDespesa', input: [], output: [] }],
    origins: [
      { field: 'colaboradorId', kind: 'session' },
      { field: 'amount', kind: 'input' },
      { field: 'number', kind: 'computed' },
      { field: 'price', kind: 'fromRelated', relationship: 'tabItemMenuItem', source: 'details.price' },
      { field: 'registrantId', kind: 'resolve', capability: 'register.createOrAttach' },
    ],
    mdm: { calls: [{ id: 'createPerson', method: 'create', target: 'entity', capabilities: ['register.createOrAttach'] }, { id: 'attachRole', method: 'attachRole', target: 'entity', capabilities: ['register.createOrAttach'] }] },
    children: [{ childId: 'ContratoItem', relationshipId: 'contratoItens', cardinality: 'many' }],
  };
  const create = unit('usecase', 'createDespesa', data, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createDespesa.ts`, [
    portRef('despesa'), `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/listMenuItem.defs.ts`,
  ]);
  const childPort = unit('repositoryPort', 'ContratoItemRepository', { entityId: 'ContratoItem', interfaceName: 'ContratoItemRepository' }, portRef('contratoItem'));
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [create, entity, childPort], read: async () => null } as never;
  create.definition.dependencies = [childPort.defRef, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/listMenuItem.defs.ts`];
  const lines = systemFieldsOf(ctx, create).map(field => `${field.path}: ${field.origin}`).join('\n');
  assert.match(lines, /colaboradorId \(reference to Colaborador\)|colaboradorId: Colaborador, the person of the session: `ctx\.sessionContext\.person\.mdmId`/u);
  assert.match(lines, /amount: from the input; if the input does not carry it, throw an error that names the field/u);
  assert.match(lines, /number: as the l4 description of the field says, with the data the usecase reads/u);
  assert.equal(/no read of another entity/u.test(lines), false);
  assert.match(lines, /price: read from MenuItem\.details\.price through the usecase `listMenuItem`/u);
  assert.match(lines, /registrantId: through the MDM call `createPerson` and `attachRole` \(`register\.createOrAttach`\)/u);
  assert.match(lines, /openedAt: the moment of the write/u);
  const child = { entityId: 'ContratoItem', port: 'ContratoItemRepository', cardinality: 'many', relationshipId: 'contratoItens', owned: true };
  const created = childRecordSection([child], [], 'create');
  assert.match(created, /contratoItens: ContratoItem\[\]/u);
  assert.match(created, /One create per item/u);
  const returned = childRecordSection([child], [], 'transition');
  // s6b: only an owned child stays stored. The prompt does not tell the model to read or update it.
  assert.match(returned, /The stored child records stay as they are, unless the L4 says this operation changes them\. Never create a child record\./u);
  assert.equal(/resolveRepository|repository\.create|read the records|Read the children/u.test(returned), false);
  const added = childRecordSection([{ entityId: 'ConductChange', port: 'ConductChangeRepository', owned: false }], [], 'update');
  assert.match(added, /resolveRepository<ConductChangeRepository>\(ctx, 'ConductChangeRepository'\)/u);
  assert.match(added, /await repository\.create\(record\)/u);
  assert.equal(/stay as they are/u.test(added), false);
});
