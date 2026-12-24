/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loginReads.test.ts" enhancement="_blank"/>

/**
 * d1_563. A role whose record requires a field in its module block and carries the derived login e-mail there: the code writes
 * `read_byId`, `locate_byName` and `locate_byRole`, with an invented module over the memory MDM.
 */

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createRequestContext } from '/_102034_/l1/server/layer_2_controllers/execBff.js';
import { createMemoryDataRuntime } from '/_102034_/l1/mdm/layer_1_external/data/memory/MdmDataRuntimeMemory.js';
import type { AdapterFunction, L1AdapterDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { buildDomain, parseDefObject, type DomainEntityData } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { buildStagePorts, type StagePortDefinition } from '/_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.js';
import { runPersistenceStage5 } from '/_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.js';
import { emitDomainEntity } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/domainEmitter.js';
import { emitStagePort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { defHash, defSlice, isCodeWritten, methodHead, methodSource } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1Adapters.js';
import { useAdapterCompiler, useRealAdapterCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('l1adapters06', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));

const PROJECT = 102099;
const MODULE = 'library';
const ENTITY = 'Librarian';
const ROLE = 'library.Librarian';
const L4_PATH = `l4/${MODULE}/ontology/${ENTITY}.defs.ts`;

function ontology(derivedEmail: boolean): Record<string, unknown> {
  return {
    entityId: ENTITY,
    kind: 'role',
    subtype: 'Person',
    roleTag: ROLE,
    capabilities: {
      'locate.users': 'Lists the people with a login.',
      'read.byId': 'Reads one librarian.',
      'locate.byName': 'Finds a librarian by name.',
      'locate.byTag': 'Lists the librarians.',
      'edit.moduleNamespace': 'Gives the role to the chosen person, informs or corrects the desk.',
    },
    record: {
      fields: {
        id: { type: 'uuid', required: true },
        version: { type: 'number', required: true },
        details: {
          type: 'object',
          required: true,
          fields: {
            identification: { type: 'object', fields: { name: { type: 'string', required: true } } },
            library: {
              type: 'object',
              fields: {
                desk: { type: 'string', required: true },
                ...(derivedEmail ? { loginEmail: { type: 'string', derived: true } } : {}),
              },
            },
          },
        },
      },
    },
  };
}

interface StudioFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  content: string;
  getValueInfo(): Promise<{ content: string }>;
  getContent(): Promise<string>;
}

type FileKey = Pick<StudioFile, 'project' | 'level' | 'folder' | 'shortName' | 'extension'>;

const keyOf = (info: FileKey): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function studio() {
  const files: Record<string, StudioFile> = {};
  const put = (level: number, relative: string, content: string): StudioFile => {
    const slash = relative.lastIndexOf('/');
    const base = relative.slice(slash + 1);
    const dot = base.indexOf('.');
    const file: StudioFile = {
      project: PROJECT, level, folder: relative.slice(0, slash), shortName: base.slice(0, dot), extension: base.slice(dot), status: 'changed', content,
      getValueInfo: async () => ({ content: file.content }),
      getContent: async () => file.content,
    };
    files[keyOf(file)] = file;
    return file;
  };
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: FileKey & { source?: string }) => files[keyOf(info)] ?? put(info.level, `${info.folder}/${info.shortName}${info.extension}`, info.source ?? ''),
      localStor: { setContent: async (file: StudioFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return { files, put };
}

/** The defs and the code-emitted `.ts` of the invented module, built by the two agents' own code. */
async function moduleFiles(derivedEmail: boolean) {
  const l4 = ontology(derivedEmail);
  const l4Text = `export const librarian = ${JSON.stringify(l4)} as const;\nexport default librarian;\n`;
  const domain = buildDomain(PROJECT, MODULE, [{ path: L4_PATH, text: l4Text }]);
  const entityDef = domain.find(file => file.path.endsWith(`/${ENTITY}.defs.ts`));
  assert.ok(entityDef);
  const parsed = parseDefObject(entityDef.content, entityDef.path) as { artifactId: string; data: DomainEntityData };
  const entitySource = emitDomainEntity({ project: PROJECT, moduleName: MODULE, artifactId: parsed.artifactId, data: parsed.data, ontology: l4 });
  const stage = buildStagePorts(PROJECT, MODULE, [{ path: L4_PATH, text: l4Text }], domain.map(file => ({ path: `l1/${MODULE}/${file.path}`, text: file.content })));
  const portDef = stage.files.find(file => file.path.endsWith(`/${ENTITY}Port.defs.ts`));
  assert.ok(portDef);
  const portSource = emitStagePort(parseDefObject(portDef.content, portDef.path) as StagePortDefinition, PROJECT);
  const store = studio();
  store.put(4, `${MODULE}/ontology/${ENTITY}.defs.ts`, l4Text);
  for (const file of [...domain, ...stage.files]) store.put(1, `${MODULE}/${file.path.replace(new RegExp(`^l1/${MODULE}/`, 'u'), '')}`, file.content);
  const persisted = await runPersistenceStage5({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const written = persisted.files.find(file => file.path.endsWith(`/${ENTITY}Adapter.defs.ts`));
  assert.ok(written);
  const adapterDef = parseDefObject(written.content, written.path) as L1AdapterDef;
  return { adapterDef, adapterDefText: written.content, entitySource, portSource, domain, stage };
}

interface Librarian {
  id: string;
  details: { identification: { name: string }; library?: { desk: string; loginEmail?: string } };
}

interface LibrarianAdapter {
  read_byId(mdmId: string): Promise<Librarian | null>;
  locate_byName(name: string): Promise<Librarian[]>;
  locate_byRole(): Promise<Librarian[]>;
}

const READS = ['locate_byName', 'locate_byRole', 'read_byId'];

test('d1_563: without the derived e-mail in the module block, the reads stay with the model', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  try {
    const { adapterDef } = await moduleFiles(false);
    assert.deepEqual(adapterDef.data.functions.filter(fn => READS.includes(fn.function)).map(fn => fn.function).sort(), READS);
    assert.deepEqual(adapterDef.data.functions.filter(fn => isCodeWritten(adapterDef, fn)).map(fn => fn.function), ['assign_role']);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

test('d1_563: the code writes the three reads of the role; only the other two functions are asked, and a file with the old gap is joined again', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  const dir = mkdtempSync(path.join(tmpdir(), 'l1-login-reads-'));
  try {
    const built = await moduleFiles(true);
    const { adapterDef } = built;
    const fnOf = (name: string): AdapterFunction => {
      const found = adapterDef.data.functions.find(fn => fn.function === name);
      assert.ok(found, name);
      return found;
    };
    assert.deepEqual(adapterDef.data.functions.filter(fn => isCodeWritten(adapterDef, fn)).map(fn => fn.function).sort(), ['assign_role', ...READS].sort());

    const store = studio();
    for (const file of [...built.domain, ...built.stage.files]) store.put(1, `${MODULE}/${file.path.replace(new RegExp(`^l1/${MODULE}/`, 'u'), '')}`, file.content);
    store.put(1, `${MODULE}/layer_3_domain/entities/${ENTITY}.ts`, built.entitySource);
    store.put(1, `${MODULE}/layer_2_application/ports/${ENTITY}Port.ts`, built.portSource);
    store.put(1, `${MODULE}/layer_1_external/persistence/${ENTITY}Adapter.defs.ts`, built.adapterDefText);
    useAdapterCompiler(async () => '');

    const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
    const step = (stepId: number, prompt: string, planId: string): mls.msg.AIAgentStep => ({ type: 'agent', stepId, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep);
    const context = { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-1' } } as mls.msg.ExecutionContext;
    const phase = createPhase();
    const dispatch = () => phase.beforePromptStep!(phase, context, step(1, '', 'root'), step(4, run, `l1adapters06-${MODULE}`), 1);
    const asked = (intents: mls.msg.AgentIntent[]): unknown => intents.flatMap(item => item.type === 'add-step' ? ((item as { executionMode?: { args?: string[] } }).executionMode?.args ?? []) : []);

    assert.deepEqual(asked(await dispatch()), [`${ENTITY}Adapter.locate_users`, `${ENTITY}Adapter.edit_moduleNamespace`]);

    const record = `${ENTITY}Record`;
    const bodies: Record<string, string> = {
      locate_users: `${methodHead(fnOf('locate_users'), record)} {\n  const result = await this.ctx.mdm.identity.listUsers({ ...(name !== undefined ? { name } : {}), ...(status !== undefined ? { status } : {}), ...(roleTag !== undefined ? { roleTag } : {}), ...(roleTagMode !== undefined ? { roleTagMode } : {}), ...(pageSize !== undefined ? { pageSize } : {}), ...(cursor !== undefined ? { cursor } : {}) });\n  const reads = await this.ctx.mdm.collection.getMany({ mdmIds: result.items.map(item => item.mdmId) });\n  const items = await Promise.all(reads.map(async read => ({ ...this.fromMdm(read), loginEmail: (await this.ctx.mdm.identity.getLoginEmail(read.mdmId)) ?? undefined })));\n  return { items, nextCursor: result.nextCursor ?? undefined };\n}`,
      edit_moduleNamespace: `${methodHead(fnOf('edit_moduleNamespace'), record)} {\n  const read = await this.ctx.mdm.entity.get({ mdmId });\n  this.assertRole(read);\n  return this.fromMdm(await this.ctx.mdm.entity.update({ mdmId, expectedVersion: read.version, patch: this.toMdmPatch(patch.details, read) }));\n}`,
    };
    for (const [name, body] of Object.entries(bodies)) {
      const slice = defSlice(fnOf(name), adapterDef, null);
      store.put(1, `${MODULE}/pipeline/agentMaterializeL1/adapters/${ENTITY}/${name}.json`, JSON.stringify({ body, inputHash: 'saved', attempts: 1, model: 'none', fallback: false, cost: 0, seconds: 0, defHash: defHash(slice), defSlice: slice }));
    }
    const adapterKey = keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/persistence`, shortName: `${ENTITY}Adapter`, extension: '.ts' });
    assert.deepEqual(asked(await dispatch()), []);
    const written = store.files[adapterKey]?.content ?? '';
    for (const name of READS) assert.ok(methodSource(written, name), name);
    assert.doesNotMatch(written, /was not generated/u);

    // The file an older round left, with the declared gap in place of a read: same command, same file again, no call.
    const gap = `async read_byId(mdmId: string): Promise<${ENTITY} | null> {\n    throw new AppError("NOT_FOUND", "${ENTITY}Adapter.read_byId was not generated", STATUS.unavailable);\n  }`;
    const byId = methodSource(written, 'read_byId') ?? '';
    const indented = byId.split('\n').join('\n  ');
    assert.ok(written.includes(indented));
    // Written through the agent's writer: it keeps what it wrote in memory.
    await writeText({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/persistence`, shortName: `${ENTITY}Adapter`, extension: '.ts' }, written.replace(indented, gap));
    assert.match(store.files[adapterKey]?.content ?? '', /was not generated/u);
    assert.deepEqual(asked(await dispatch()), []);
    assert.equal(store.files[adapterKey]?.content, written);

    // The written file compiles strict and runs on the memory MDM.
    for (const folder of ['layer_3_domain/entities', 'layer_2_application/ports', 'layer_1_external/adapters']) mkdirSync(path.join(dir, folder), { recursive: true });
    writeFileSync(path.join(dir, `layer_3_domain/entities/${ENTITY}.ts`), built.entitySource);
    writeFileSync(path.join(dir, `layer_2_application/ports/${ENTITY}Port.ts`), built.portSource);
    const file = path.join(dir, `layer_1_external/adapters/${ENTITY}Adapter.ts`);
    writeFileSync(file, written);
    assert.equal(typecheckStrict(dir), '', written);
    const loaded = await import(pathToFileURL(file).href) as { LibrarianAdapter: new (ctx: unknown) => LibrarianAdapter };
    const data = createMemoryDataRuntime({ sandbox: true });
    const platform = createRequestContext(data, { sandbox: true });
    const ctx = createRequestContext(data, { sandbox: true, moduleId: MODULE });
    const adapter = new loaded.LibrarianAdapter(ctx);
    const person = async (name: string, docId: string, email?: string): Promise<string> => {
      const id = (await platform.mdm.entity.create({ details: { subtype: 'Person', name, docType: 'Other', docId, countryCode: 'US' } })).mdmId;
      if (email) await platform.mdm.identity.setLogin(id, email);
      return id;
    };
    const ana = await person('Ana Lima', 'L-1', 'ana@example.test');
    const bia = await person('Bia Lima', 'L-2');
    const caio = await person('Caio Lima', 'L-3', 'caio@example.test');
    const outsider = await person('Duda Lima', 'L-4', 'duda@example.test');
    await ctx.mdm.entity.attachRole(ana, ROLE, { desk: 'front' });
    await ctx.mdm.entity.attachRole(bia, ROLE, { desk: 'back' });
    await ctx.mdm.entity.attachRole(caio, ROLE, { desk: 'loans' });

    assert.deepEqual((await adapter.read_byId(ana))?.details.library, { desk: 'front', loginEmail: 'ana@example.test' });
    assert.deepEqual((await adapter.read_byId(bia))?.details.library, { desk: 'back', loginEmail: undefined });
    assert.equal(await adapter.read_byId(outsider), null);
    assert.equal(await adapter.read_byId('00000000-0000-0000-0000-000000000000'), null);

    // One record per page: both lists still return everyone who has the role.
    const collection = ctx.mdm.collection;
    const listByType = collection.listByType.bind(collection);
    const pages: number[] = [];
    collection.listByType = async input => {
      pages.push(input.page ?? 1);
      return listByType({ ...input, pageSize: 1 });
    };
    const emails = (list: Librarian[]): string[] => list.map(item => `${item.details.identification.name}:${item.details.library?.loginEmail ?? '-'}`).sort();
    const everyone = ['Ana Lima:ana@example.test', 'Bia Lima:-', 'Caio Lima:caio@example.test'];
    assert.deepEqual(emails(await adapter.locate_byRole()), everyone);
    assert.deepEqual(pages, [1, 2, 3]);
    pages.length = 0;
    assert.deepEqual(emails(await adapter.locate_byName('lima')), everyone);
    assert.deepEqual(pages, [1, 2, 3]);
    assert.deepEqual(emails(await adapter.locate_byName('bia')), ['Bia Lima:-']);
    assert.deepEqual(await adapter.locate_byName('duda'), []);
  } finally {
    useRealAdapterCompiler();
    rmSync(dir, { recursive: true, force: true });
    (globalThis as { mls?: unknown }).mls = previous;
  }
});
