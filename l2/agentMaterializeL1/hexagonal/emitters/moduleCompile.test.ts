/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/moduleCompile.test.ts" enhancement="_blank"/>

// d1_497 s4. The code emitters build one module from the copied defs and the recorded answers, then tsc runs on the whole module.
// An error is allowed only inside a method body the model wrote, and only when that file, method and code are in the known set.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { L1AdapterDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { joinAdapter, methodAtLine, type JoinedMethod } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { readOptional, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { infoOfRef, type M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { loadModuleUnits, type M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { runDomainLayer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/domain10/runDomain.js';
import { runEndpoints, type EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { emitTables, planJoin, useRealAdapterCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';
import { runPortLayer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/ports05/runPorts.js';
import { writeMdmSeed } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/loop.js';
import { useMdmSources } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/mdmRecords.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('l1adapters06', readFileSync(fileURLToPath(new URL('../steps/l1adapters06/prompt.md', import.meta.url)), 'utf8'));

const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const FIXTURE = fileURLToPath(new URL('./fixtures/d1497s4', import.meta.url));
const PLATFORM = fileURLToPath(new URL('../../../../../mls-102034/l1/mdm', import.meta.url));

/** File, method and tsc code of a body the model wrote. Anything else fails the proof. */
const KNOWN_MODEL_ERRORS = new Set([
  'MotoristaAdapter.ts read_byId TS2353',
  'MotoristaAdapter.ts edit_moduleNamespace TS2353',
  'VeiculoAdapter.ts edit_moduleNamespace TS2559',
]);

interface FakeFile extends M12FileInfo {
  status: string;
  content: string;
  updatedAt: string;
  getContent(): Promise<string>;
  getValueInfo(): Promise<{ content: string }>;
}

const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function installStor(): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      server: { loadProjectInfoIfNeeded: async () => undefined },
      addOrUpdateFile: async (info: M12FileInfo) => {
        const file: FakeFile = { ...info, status: 'new', content: '', updatedAt: 'now', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
        files[keyOf(info)] = file;
        return file;
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content || ''; file.status = 'changed'; return true; } },
    },
  };
  return files;
}

function put(files: Record<string, FakeFile>, info: M12FileInfo, content: string): void {
  const file: FakeFile = { ...info, status: 'changed', content, updatedAt: 'seed', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
  files[keyOf(info)] = file;
}

function loadFixture(files: Record<string, FakeFile>): void {
  for (const full of walk(FIXTURE)) {
    const rel = path.relative(FIXTURE, full).split(path.sep).join('/');
    const level = rel.startsWith('l1/') ? 1 : rel.startsWith('l4/') ? 4 : rel.startsWith('l2/') ? 2 : 0;
    if (!level) continue;
    const info = infoOfRef(`_${PROJECT}_/${rel}`, PROJECT);
    if (!info) throw new Error(`fixture path is not a stor file: ${rel}`);
    put(files, info, readFileSync(full, 'utf8'));
  }
}

function refInfo(ref: string): M12FileInfo | null {
  if (ref.startsWith('l4/') || ref.startsWith('l2/') || ref.startsWith('l1/')) return infoOfRef(ref, PROJECT);
  return infoOfRef(`l1/${ref}`, PROJECT);
}

function ioOf(): EndpointsIo {
  return {
    read: async ref => {
      const info = refInfo(ref);
      return info ? readOptional(info) : null;
    },
    list: async folder => {
      const index = mls.stor.files as Record<string, FakeFile>;
      return Object.values(index)
        .filter(file => file.folder === folder && file.extension === '.defs.ts' && file.status !== 'deleted')
        .map(file => `${file.folder}/${file.shortName}${file.extension}`)
        .sort();
    },
    write: async (ref, text) => {
      const info = refInfo(ref);
      if (!info) throw new Error(`cannot write ${ref}`);
      await writeText(info, text);
    },
  };
}

function adapterOf(unit: M12Unit): L1AdapterDef | null {
  return unit.definition.artifactType === 'l1Adapter' ? unit.definition as unknown as L1AdapterDef : null;
}

async function textAt(folder: string, shortName: string): Promise<string> {
  return (await readOptional({ project: PROJECT, level: 1, folder, shortName, extension: '.ts' })) ?? '';
}

async function joinRecorded(units: readonly M12Unit[]): Promise<Map<string, JoinedMethod[]>> {
  const byFile = new Map<string, JoinedMethod[]>();
  for (const unit of units) {
    const adapter = adapterOf(unit);
    if (!adapter) continue;
    const bodies = new Map<string, string>();
    for (const fn of adapter.data.functions) {
      const saved = await readOptional({
        project: PROJECT, level: 1,
        folder: `${MODULE}/pipeline/agentMaterializeL1/adapters/${adapter.data.entityId}`,
        shortName: fn.function, extension: '.json',
      });
      const body = saved ? (JSON.parse(saved) as { body?: unknown }).body : null;
      if (typeof body === 'string') bodies.set(fn.function, body);
    }
    const ports = new Map<string, string>();
    const entities = new Map<string, string>();
    const ids = [adapter.data.entityId, ...(adapter.data.mdmTargets ?? []).map(target => target.entityId)];
    for (const id of ids) {
      const port = await textAt(`${MODULE}/layer_2_application/ports`, `${id}Port`);
      const entity = await textAt(`${MODULE}/layer_3_domain/entities`, id);
      if (port) ports.set(id, port);
      if (entity) entities.set(id, entity);
    }
    const joined = joinAdapter(adapter, bodies, PROJECT, ports, entities, unit.def.folder);
    assert.ok(!('missing' in joined), `${adapter.artifactId} missing ${'missing' in joined ? joined.missing.join(', ') : ''}`);
    if ('missing' in joined) continue;
    await writeText(unit.output, joined.source.endsWith('\n') ? joined.source : `${joined.source}\n`);
    byFile.set(`${adapter.artifactId}.ts`, joined.methods);
  }
  return byFile;
}

function moduleDir(): { dir: string; files: string[] } {
  const dir = mkdtempSync(path.join(tmpdir(), 'd1497-s4-'));
  const index = mls.stor.files as Record<string, FakeFile>;
  const written: string[] = [];
  for (const file of Object.values(index)) {
    if (file.project !== PROJECT || file.level !== 1 || file.status === 'deleted') continue;
    if (!file.folder.startsWith(`${MODULE}/`) || (file.extension !== '.ts' && file.extension !== '.test.ts')) continue;
    if (file.folder.includes('/pipeline/')) continue;
    const rel = `${file.folder.slice(MODULE.length + 1)}/${file.shortName}${file.extension}`;
    const target = path.join(dir, rel);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, file.content);
    written.push(rel);
  }
  return { dir, files: written };
}

interface Hit { file: string; method: string; code: string }

function hitsOf(raw: string, methods: Map<string, JoinedMethod[]>): { known: Hit[]; outside: string[] } {
  const known: Hit[] = [];
  const outside: string[] = [];
  for (const line of raw.split('\n')) {
    const match = /([^/\\]+\.ts)\((\d+),\d+\): error (TS\d+):/u.exec(line)
      ?? /([^/\\]+\.ts):(\d+):\d+ - error (TS\d+):/u.exec(line);
    if (!match) continue;
    const file = match[1];
    const lineNo = Number(match[2]);
    const code = match[3];
    const method = methodAtLine(methods.get(file) ?? [], lineNo);
    const model = adapterOfName(file) && method && KNOWN_MODEL_ERRORS.has(`${file} ${method} ${code}`);
    if (model && method) known.push({ file, method, code });
    else outside.push(line.trim());
  }
  return { known, outside };
}

function adapterOfName(file: string): boolean {
  return file.endsWith('Adapter.ts');
}

void test('d1_497 s4: the module the code emitters build compiles, except the known model bodies', { timeout: 180_000 }, async () => {
  const files = installStor();
  loadFixture(files);
  useRealAdapterCompiler();
  useMdmSources(async () => ({
    table: readFileSync(path.join(PLATFORM, 'persistence.ts'), 'utf8'),
    ontology: readFileSync(path.join(PLATFORM, 'defs/ontology.ts'), 'utf8'),
  }));
  try {
    const run = parseM12StepInvocation(JSON.stringify({ project: PROJECT, module: MODULE, refresh: true }), PROJECT);
    assert.notEqual(run.kind, 'refusal');
    if (run.kind === 'refusal') return;
    const domain = await runDomainLayer(run);
    assert.equal(domain.some(line => line.includes('failed')), false, domain.join('\n'));
    const ports = await runPortLayer({ ...run, refresh: true });
    assert.equal(ports.some(line => line.includes('failed')), false, ports.join('\n'));
    const loaded = await loadModuleUnits(PROJECT, MODULE, Object.values(files));
    assert.equal(loaded.problems.length, 0, JSON.stringify(loaded.problems));
    const tables = await emitTables(PROJECT, MODULE, loaded.units);
    assert.equal(tables.some(line => line.includes('failed')), false, tables.join('\n'));
    const io = ioOf();
    const endpoints = await runEndpoints(io, PROJECT, MODULE, true);
    assert.equal(endpoints.failed, false, endpoints.lines.join('\n'));
    const methods = await joinRecorded(loaded.units);
    const joined = await planJoin(PROJECT, MODULE, loaded.units);
    assert.equal(joined.report.includes('COMPILE_IN_TRANSLATOR'), false, joined.report);
    assert.equal(joined.report.includes('generator defect'), false, joined.report);
    await writeMdmSeed(io, PROJECT, MODULE);
    const authority = await textAt(`${MODULE}/layer_1_external/auth`, 'authorityMap');
    const seeds = await textAt(`${MODULE}/layer_1_external/persistence`, 'seeds');
    assert.match(authority, /export const entries/u);
    assert.match(seeds, /export const seedRows0/u);
    const built = moduleDir();
    try {
      assert.ok(built.files.includes('layer_2_application/usecases/viewVehicle.ts'));
      assert.equal(built.files.filter(file => file.startsWith('layer_2_application/usecases/') && file.endsWith('.ts') && !file.endsWith('.defs.ts')).length, 15);
      const page = 'layer_1_external/http_controllers/veiculos_da_frota_selecao.ts';
      assert.ok(built.files.includes(page));
      const pageText = readFileSync(path.join(built.dir, page), 'utf8');
      assert.match(pageText, /callRead\(input\.ctx, listFleetVehicles/u);
      assert.match(pageText, /callWrite\(input\.ctx, registerMaintenancePlan/u);
      const contractDir = path.join(built.dir, '__l2', 'web', 'contracts');
      mkdirSync(contractDir, { recursive: true });
      copyFileSync(
        path.join(FIXTURE, 'l2', MODULE, 'web', 'contracts', 'veiculos_da_frota_selecao.defs.ts'),
        path.join(contractDir, 'veiculos_da_frota_selecao.defs.ts'),
      );
      const raw = typecheckStrict(built.dir);
      const { known, outside } = hitsOf(raw, methods);
      assert.deepEqual(outside, [], raw);
      const seen = [...new Set(known.map(hit => `${hit.file} ${hit.method} ${hit.code}`))].sort();
      assert.deepEqual(seen, [...KNOWN_MODEL_ERRORS].sort());
    } finally {
      rmSync(built.dir, { recursive: true, force: true });
    }
  } finally {
    useMdmSources(null);
    useRealAdapterCompiler();
  }
});
