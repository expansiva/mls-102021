/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/mdmAdapterTestEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildFase2, type L1AdapterDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { buildPort } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { joinAdapter, methodHead, type AdapterFunction } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import {
  emitMdmAdapterTest,
  emitMdmRecordAdapterTest,
  roleDetailsFor,
  materializeMdmAdapterTest,
  materializeMdmRecordAdapterTest,
} from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmAdapterTestEmitter.js';
import { emitPort } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import { emitTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';

const INPUT = fileURLToPath(new URL('../../../agentDefsL1/fixtures/manutencaoFrota/input/l4/manutencaoFrota/', import.meta.url));
const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const MDM = ['Veiculo', 'Motorista'] as const;
const TDM = ['Abastecimento', 'OrdemManutencao', 'PlanoManutencao'] as const;

function parseDefs(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function entities(): Record<string, unknown>[] {
  return readdirSync(path.join(INPUT, 'ontology'))
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .map(name => parseDefs(readFileSync(path.join(INPUT, 'ontology', name), 'utf8')));
}

function builtOf(name: string) {
  const integration = parseDefs(readFileSync(path.join(INPUT, 'integration.defs.ts'), 'utf8'));
  const all = entities();
  const entity = parseDefs(readFileSync(path.join(INPUT, 'ontology', `${name}.defs.ts`), 'utf8'));
  const built = buildFase2(MODULE, entity, integration, {
    project: PROJECT,
    sourceFile: `l4/${MODULE}/ontology/${name}.defs.ts`,
    entities: all,
  }, PROJECT);
  const port = buildPort(MODULE, entity, integration, {
    project: PROJECT,
    sourceFile: `l4/${MODULE}/ontology/${name}`,
    entities: all,
  });
  return { built, port };
}

function handBody(fn: AdapterFunction, record: string): string {
  const head = methodHead(fn, record);
  return `${head} {\n  throw new AppError('NOT_IMPLEMENTED', 'not implemented', 400);\n}`;
}

function typecheck(dir: string): string {
  const config = {
    compilerOptions: {
      strict: true,
      noEmit: true,
      target: 'ES2022',
      module: 'esnext',
      moduleResolution: 'bundler',
      skipLibCheck: true,
      esModuleInterop: true,
      baseUrl: MLS,
      paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'], [`/_${PROJECT}_/*`]: [`${dir}/*`] },
      typeRoots: [path.join(MLS, 'node_modules/@types')],
      types: ['node'],
    },
    include: ['**/*.ts'],
  };
  writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(config));
  const tsc = path.join(MLS, 'node_modules/typescript/bin/tsc');
  try {
    execFileSync(process.execPath, [tsc, '-p', path.join(dir, 'tsconfig.json'), '--pretty', 'false'], { stdio: 'pipe' });
    return '';
  } catch (error) {
    const failed = error as { stdout?: Buffer; stderr?: Buffer };
    return `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
  }
}

function counts(source: string): string[] {
  return [...source.matchAll(/^test\((.+),/gmu)].map(match => match[1] ?? '');
}

test('d1_500 s5: the emitted role seed skips a list, an object, and a read-only field', () => {
  const details = roleDetailsFor([
    { from: 'base.contacts', to: 'contacts', required: true, type: 'list', readOnly: true },
    { from: 'base.relationshipRefs', to: 'relationshipRefs', required: true, type: 'object', readOnly: true },
    { from: 'ledger.rates', to: 'ledger.rates', required: true, type: 'list' },
    { from: 'ledger.settings', to: 'ledger.settings', required: false, type: 'object' },
    { from: 'ledger.note', to: 'note', required: true, type: 'string' },
  ]);
  assert.equal(details.includes('contacts'), false);
  assert.equal(details.includes('rates'), false);
  assert.equal(details.includes('relationshipRefs'), false);
  assert.match(details, /"note": "sample-note"/u);
});

test('fleet mdm adapter tests compile, skip without the database, and a second write does nothing', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'l1-mdm-adapter-test-'));
  const files = new Map<string, string>();
  try {
    const titles = new Map<string, string[]>();
    const pending: string[] = [];
    const moduleRoot = path.join(root, 'l1', MODULE);
    mkdirSync(path.join(moduleRoot, 'layer_1_external/adapters'), { recursive: true });
    mkdirSync(path.join(moduleRoot, 'layer_2_application/ports'), { recursive: true });
    mkdirSync(path.join(moduleRoot, 'layer_1_external/persistence'), { recursive: true });

    for (const name of MDM) {
      const { built, port } = builtOf(name);
      assert.equal(built.adapter.data.family, 'mdm');
      const emitted = emitMdmAdapterTest({ adapter: built.adapter, fields: port.data.record.fields, project: PROJECT });
      pending.push(...emitted.pending);
      const adapterPath = `l1/${MODULE}/layer_1_external/adapters/${name}Adapter.ts`;
      files.set(adapterPath, 'adapter');
      assert.equal(materializeMdmAdapterTest(files, adapterPath, emitted.source), true);
      assert.equal(materializeMdmAdapterTest(files, adapterPath, 'again'), false);
      assert.match(emitted.source, /collab_app_test/);
      assert.match(emitted.source, /l1f2_/);
      assert.match(emitted.source, /DROP SCHEMA/);
      assert.match(emitted.source, /CASCADE/);
      assert.match(emitted.source, /l1f2_%/);
      // d1_473 s5b: a seeded role row carries the required keys the translator reads, and the role is proved on the index tags (attachRole updates details.tags).
      assert.match(emitted.source, /const ROLE_DETAILS: Record<string, string \| number \| boolean> = \{/u);
      assert.match(emitted.source, /\$2 = ANY\(/u);
      assert.equal(emitted.source.includes('TABLES.tag)'), false, name);
      // d1_473 s5b r2: the login index is unique per (namespace, tag, module): no fixed e-mail, one e-mail per seed made from the id.
      assert.equal(/driver\.one@/u.test(emitted.source), false, name);
      assert.match(emitted.source, /const email = label \+ '-' \+ mdmId \+ '@example\.com';/u);
      if (name === 'Veiculo') {
        assert.match(emitted.source, /"plate": "sample-plate"/u);
        assert.match(emitted.source, /"year": 2020/u);
      }
      assert.match(emitted.source, /RUN_INTEGRATION_TESTS/);
      assert.match(emitted.source, /L1F2_TEST_PG_URL/);
      assert.match(emitted.source, /createRequestContext/);
      assert.match(emitted.source, /createPostgresDataRuntime/);
      assert.match(emitted.source, /tableDefinitions/);
      assert.match(emitted.source, /resolved\.length !== 16/);
      assert.equal(/catch\s*\{\s*\/\*/u.test(emitted.source), false, name);
      assert.match(emitted.source, /DROP SCHEMA ' \+ schema \+ ' failed:/u);
      titles.set(name, counts(emitted.source));
      assert.equal(emitted.testCount, built.adapter.data.functions.length, name);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters', `${name}Adapter.test.ts`), emitted.source);
      writeFileSync(path.join(moduleRoot, 'layer_2_application/ports', `${name}Port.ts`), emitPort(port, PROJECT));
      const bodies = new Map(built.adapter.data.functions.map(fn => [fn.function, handBody(fn, `${name}Record`)]));
      const ports = new Map<string, string>([[name, emitPort(port, PROJECT)]]);
      const joined = joinAdapter(built.adapter, bodies, PROJECT, ports);
      assert.ok(!('missing' in joined), name);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters', `${name}Adapter.ts`), joined.source);
    }

    for (const name of TDM) {
      const { built, port } = builtOf(name);
      assert.ok(built.adapter.data.mdmTargets?.length, name);
      const emitted = emitMdmRecordAdapterTest({ adapter: built.adapter, fields: port.data.record.fields, project: PROJECT });
      pending.push(...emitted.pending);
      const adapterPath = `l1/${MODULE}/layer_1_external/adapters/${name}Adapter.ts`;
      files.set(adapterPath, 'adapter');
      assert.equal(materializeMdmRecordAdapterTest(files, adapterPath, emitted.source), true);
      assert.equal(materializeMdmRecordAdapterTest(files, adapterPath, 'again'), false);
      assert.match(emitted.source, /null as never/);
      assert.equal(emitted.source.includes(`${name}Adapter.test.ts`), false, name);
      titles.set(`${name}MdmRecord`, counts(emitted.source));
      assert.equal(emitted.testCount, 1, name);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters', `${name}AdapterMdmRecord.test.ts`), emitted.source);
      writeFileSync(path.join(moduleRoot, 'layer_2_application/ports', `${name}Port.ts`), emitPort(port, PROJECT));
      writeFileSync(path.join(moduleRoot, 'layer_1_external/persistence', `${name}Table.ts`), emitTable(built.table!, PROJECT).source);
      const bodies = new Map(built.adapter.data.functions.map(fn => [fn.function, handBody(fn, `${name}Record`)]));
      const ports = new Map<string, string>([[name, emitPort(port, PROJECT)]]);
      const veiculo = builtOf('Veiculo').port;
      ports.set('Veiculo', emitPort(veiculo, PROJECT));
      writeFileSync(path.join(moduleRoot, 'layer_2_application/ports', 'VeiculoPort.ts'), emitPort(veiculo, PROJECT));
      const joined = joinAdapter(built.adapter, bodies, PROJECT, ports);
      assert.ok(!('missing' in joined), name);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters', `${name}Adapter.ts`), joined.source);
    }

    const errors = typecheck(root);
    assert.equal(errors, '', errors);
    assert.equal(pending.length, 0, pending.join('\n'));
    // d1_474 s6e: the tag lookup is a proxy now, so Veiculo has no platform-gap test left.
    assert.equal(titles.get('Veiculo')?.some(title => title.includes('PLATFORM_')), false);
    assert.equal(titles.get('Motorista')?.some(title => title.includes('PLATFORM_')), true);
    assert.equal(titles.get('Veiculo')?.length, 7);
    assert.equal(titles.get('Motorista')?.length, 3);
    assert.equal(titles.get('AbastecimentoMdmRecord')?.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('d1_561 s2: the users test reads loginEmail where the return of locate_users declares it', () => {
  const { built, port } = builtOf('Motorista');
  const atTop = '{ items: Array<Row & { loginEmail?: string }>; nextCursor?: string }';
  const cases = [
    { returns: atTop, read: 'loginEmail' },
    { returns: '{ items: Row[]; nextCursor?: string }', read: 'details.manutencaoFrota.loginEmail' },
  ];
  for (const { returns, read } of cases) {
    const declare = <T extends { function: string; returns: string }>(fn: T): T => fn.function === 'locate_users' ? { ...fn, returns } : fn;
    const adapter: L1AdapterDef = { ...built.adapter, data: { ...built.adapter.data, functions: built.adapter.data.functions.map(declare) } };
    const casePort = { ...port, data: { ...port.data, functions: port.data.functions.map(declare) } };
    const emitted = emitMdmAdapterTest({ adapter, fields: port.data.record.fields, project: PROJECT });
    const usersTest = emitted.source.slice(emitted.source.indexOf('test("Motorista.locate_users'));
    assert.ok(usersTest.includes(`readMapped(hit as unknown as Record<string, unknown>, "${read}"), email)`), usersTest);
    // Only the users test moves: read_byId keeps the module path.
    assert.match(emitted.source, /readMapped\(found as unknown as Record<string, unknown>, "details\.manutencaoFrota\.loginEmail"\)/u);

    const root = mkdtempSync(path.join(tmpdir(), 'l1-mdm-users-test-'));
    try {
      const moduleRoot = path.join(root, 'l1', MODULE);
      for (const folder of ['layer_1_external/adapters', 'layer_2_application/ports']) mkdirSync(path.join(moduleRoot, folder), { recursive: true });
      const portSource = emitPort(casePort, PROJECT);
      const bodies = new Map(adapter.data.functions.map(fn => [fn.function, handBody(fn, 'MotoristaRecord')]));
      const joined = joinAdapter(adapter, bodies, PROJECT, new Map([['Motorista', portSource]]));
      assert.ok(!('missing' in joined));
      writeFileSync(path.join(moduleRoot, 'layer_2_application/ports/MotoristaPort.ts'), portSource);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters/MotoristaAdapter.ts'), joined.source);
      writeFileSync(path.join(moduleRoot, 'layer_1_external/adapters/MotoristaAdapter.test.ts'), emitted.source);
      const errors = typecheck(root);
      assert.equal(errors, '', errors);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

function vendorAdapter(writes: string[], patchType: string): L1AdapterDef {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'VendorAdapter',
    moduleName: 'supply',
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Vendor',
      family: 'mdm',
      source: 'l4/supply/ontology/Vendor.defs.ts',
      binding: { kind: 'mdm' },
      roleTag: 'supply.Vendor',
      subtype: 'Company',
      fieldMap: [{ from: 'supply.prices', to: 'supply.prices', required: false, type: 'list' }],
      functions: [
        {
          capability: 'register.createOrAttach',
          function: 'register_createOrAttach',
          params: [{ name: 'identification', type: '{ countryCode: string; docType: "X"; name: string }' }],
          returns: 'Vendor',
          catalog: 'register',
        },
        {
          capability: 'edit.moduleNamespace',
          function: 'edit_moduleNamespace',
          params: [
            { name: 'mdmId', type: 'string' },
            { name: 'patch', type: patchType },
          ],
          returns: 'Vendor',
          writes,
          catalog: 'edit the namespace',
        },
        {
          capability: 'read.mdmRecord',
          function: 'read_mdmRecord',
          params: [
            { name: 'field', type: '"aId" | "bId"' },
            { name: 'value', type: 'string' },
          ],
          returns: 'Vendor | null',
          catalog: 'read one linked record',
        },
      ],
      mdmTargets: [{
        entityId: 'Part',
        roleTag: 'supply.Part',
        subtype: 'AssetGeneric',
        fieldMap: [],
        missingFromRuntime: [],
      }],
    },
  };
}

test('d1_505 s1: a literal leaf is filled, a list namespace write is skipped, and a record selector uses its first literal', () => {
  const listed = vendorAdapter(
    ['details.supply.prices.amount'],
    '{ details: { supply?: { prices?: { amount: string }[] } } }',
  );
  const emitted = emitMdmAdapterTest({ adapter: listed, fields: [], project: PROJECT });
  const record = emitMdmRecordAdapterTest({ adapter: listed, fields: [], project: PROJECT });
  assert.match(emitted.source, /"docType":"X"/u);
  assert.match(emitted.source, /"countryCode":"BR"/u);
  assert.match(emitted.source, /"name":"name-1"/u);
  assert.match(emitted.source, /skip: "not measured: the namespace write is a list of objects"/u);
  assert.equal(emitted.pending.some(item => item.includes('the namespace write is a list of objects')), true);
  assert.match(record.source, /read_mdmRecord\("aId",/u);
  assert.equal(record.source.includes('"field"'), false);

  const literalWrite = vendorAdapter(
    ['details.supply.status'],
    '{ details: { supply?: { status?: "open" | "closed" } } }',
  );
  literalWrite.data.fieldMap = [];
  const literal = emitMdmAdapterTest({ adapter: literalWrite, fields: [], project: PROJECT });
  assert.match(literal.source, /"status":"open"/u);
  assert.equal(literal.source.includes('00000000-0000-4000-8000-000000000077'), false);

  const root = mkdtempSync(path.join(tmpdir(), 'l1-mdm-literal-'));
  try {
    const dir = path.join(root, 'l1', 'supply', 'layer_1_external', 'persistence');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'VendorAdapter.test.ts'), emitted.source);
    writeFileSync(path.join(dir, 'VendorAdapterMdmRecord.test.ts'), record.source);
    writeFileSync(path.join(dir, 'VendorAdapter.ts'), `export class VendorAdapter {
  constructor(_ctx: unknown, _record?: unknown) {}
  async register_createOrAttach(identification: { countryCode: string; docType: "X"; name: string }): Promise<{ id: string }> {
    void identification;
    return { id: '1' };
  }
  async edit_moduleNamespace(mdmId: string, patch: { details: { supply?: { prices?: { amount: string }[] } } }): Promise<{ id: string }> {
    void mdmId;
    void patch;
    return { id: '1' };
  }
  async read_mdmRecord(field: "aId" | "bId", value: string): Promise<{ id: string } | null> {
    void field;
    void value;
    return null;
  }
}
`);
    const errors = typecheck(root);
    assert.equal(errors, '', errors);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('d1_505 s1b: a required nullable scalar stays in the fixture and a literal union drops null', () => {
  const adapter = vendorAdapter([], '{ details: { supply?: { status?: string } } }');
  const register = adapter.data.functions[0];
  assert.ok(register);
  register.params = [{
    name: 'identification',
    type: '{ a: string | null; b: number | undefined; d: string; e: boolean | null; s: "X" | null }',
  }];
  const emitted = emitMdmAdapterTest({ adapter, fields: [], project: PROJECT });
  assert.match(emitted.source, /\{"a":"a-1","b":2019,"d":"d-1","e":true,"s":"X"\}/u);
});

test('d1_474 s6e: locate.byTag of a role adapter is proved by listing the role row by its tag, and the entry has no missing piece', () => {
  const { built, port } = builtOf('Veiculo');
  const byTag = built.adapter.data.functions.find(fn => fn.capability === 'locate.byTag');
  assert.ok(byTag, 'Veiculo has locate.byTag');
  assert.equal(byTag.missingFromCatalog, undefined);
  assert.equal(byTag.missingFromL4, undefined);
  const emitted = emitMdmAdapterTest({ adapter: built.adapter, fields: port.data.record.fields, project: PROJECT });
  assert.match(emitted.source, /locate_byRole.*lists the row that carries the role/u);
  assert.match(emitted.source, /adapter\.locate_byRole\(\)/u);
  assert.equal(/locate_byRole\(/u.test(emitted.source), true);
  assert.equal(/locate_byTag/u.test(emitted.source), false);
});

test('locate_users seeds the login also when the module declares no login e-mail, and checks the e-mail only when it does', () => {
  const entity = MDM[1];
  const { built, port } = builtOf(entity);
  const emit = (fields: typeof port.data.record.fields) => emitMdmAdapterTest({ adapter: built.adapter, fields, project: PROJECT }).source;
  const without = emit(port.data.record.fields.filter(field => !field.name.endsWith('loginEmail')));
  const block = without.split(/\ntest\(/u).find(item => item.startsWith(`"${entity}.locate_users`)) ?? '';
  assert.match(block, /await seedLogin\(withRole, 'driver'\);/u);
  assert.equal(block.includes('const email'), false);
  assert.equal(block.includes('assert.equal(readMapped'), false);
  assert.match(emit(port.data.record.fields), /const email = await seedLogin\(withRole, 'driver'\);/u);
});

test('the value an edit writes comes from the L4 limits, and the role is seeded with the required block', () => {
  const entity = MDM[0];
  const { built, port } = builtOf(entity);
  const fields = port.data.record.fields.map(field => field.name.endsWith('countryCode') ? { ...field, maxLength: 2, pattern: '^[A-Z]{2}$' } : field);
  const adapter: L1AdapterDef = JSON.parse(JSON.stringify(built.adapter)) as L1AdapterDef;
  const edit = adapter.data.functions.find(fn => fn.capability === 'edit.platformFields');
  assert.ok(edit);
  edit.writes = ['details.identification.countryCode'];
  adapter.data.fieldMap = [
    ...(adapter.data.fieldMap ?? []),
    { from: `${MODULE}.tier`, to: `${MODULE}.tier`, required: true, type: 'string' },
    { from: `${MODULE}.open`, to: `${MODULE}.open`, required: true, type: 'boolean' },
    { from: `${MODULE}.note`, to: `${MODULE}.note`, required: false, type: 'string' },
  ];
  const source = emitMdmAdapterTest({
    adapter, project: PROJECT,
    fields: [...fields, { name: `details.${MODULE}.tier`, type: '"gold" | "silver"', required: true }],
  }).source;
  const block = source.split(/\ntest\(/u).find(item => item.startsWith(`"${entity}.${edit.function}`)) ?? '';
  const written = /"countryCode":"([^"]*)"/u.exec(block)?.[1] ?? '';
  assert.match(written, /^[A-Z]{2}$/u);
  assert.notEqual(written, 'BR');
  assert.match(source, /const ROLE_BLOCK: Record<string, string \| number \| boolean> = \{ "tier": "silver", "open": false \};/u);
  assert.match(source, /attachRole\(created\.mdmId, roleTag, ROLE_BLOCK\);/u);
});

test('link_contact and unlink share one proof: the phone is registered once and ended', () => {
  const entity = MDM[0];
  const { built, port } = builtOf(entity);
  const adapter: L1AdapterDef = JSON.parse(JSON.stringify(built.adapter)) as L1AdapterDef;
  const fn = (name: string, capability: string): AdapterFunction => ({ function: name, capability, params: [], returns: 'void', catalog: '' });
  const contacts = [fn('link_contact', 'link.contact'), fn('list_contacts', 'link.contact'), fn('unlink', 'unlink')];
  const emit = (added: AdapterFunction[]) => {
    adapter.data.functions = [...built.adapter.data.functions, ...added];
    return emitMdmAdapterTest({ adapter, fields: port.data.record.fields, project: PROJECT });
  };
  const all = emit(contacts);
  assert.match(all.source, /\.link_contact and unlink register a phone once and end it"/u);
  assert.equal(counts(all.source).some(title => title === `"${entity}.unlink"`), false);
  // Without the list there is nothing to read the result with: the two stay unmeasured.
  assert.match(emit(contacts.filter(item => item.function !== 'list_contacts')).source, /not measured: unlink is outside the mdm proof/u);
});
