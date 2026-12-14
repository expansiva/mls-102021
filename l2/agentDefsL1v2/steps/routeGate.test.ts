/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/routeGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { routeAnswerSchema } from '/_102021_/l2/agentDefsL1v2/helpers/defsTypes.js';
import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1v2/steps/inventory.js';
import { checkRouteAnswer, usecaseInterpretations, usecaseOperation } from '/_102021_/l2/agentDefsL1v2/steps/routeGate.js';
import { buildRoutePackage } from '/_102021_/l2/agentDefsL1v2/steps/routePackage.js';

const FIXTURE = fileURLToPath(new URL('../fixtures/manutencaoFrota/', import.meta.url));
const INPUT = path.join(FIXTURE, 'input');
const TARGET = path.join(FIXTURE, 'target');

function readTree(dir: string, prefix: string): DefsFile[] {
  const out: DefsFile[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    const rel = `${prefix}${name.name}`;
    if (name.isDirectory()) out.push(...readTree(full, `${rel}/`));
    else if (name.name.endsWith('.defs.ts')) out.push({ path: rel, text: readFileSync(full, 'utf8') });
  }
  return out;
}

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  const value: unknown = JSON.parse(text.slice(start + 2, end));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('definition is not an object');
  return value as Record<string, unknown>;
}

function loadDir(dir: string): Array<Record<string, unknown>> {
  return readdirSync(dir).filter(name => name.endsWith('.defs.ts')).map(name => parseDefinition(readFileSync(path.join(dir, name), 'utf8')));
}

const inventory = inventoryFromFiles(readTree(INPUT, ''));
const endpoints = loadDir(path.join(TARGET, 'endpoints'));
const usecases = new Map(loadDir(path.join(TARGET, 'usecases')).map(item => [String(item.usecaseId), item]));

interface Built { routeId: string; answer: Record<string, unknown>; project: number }

function answers(): Built[] {
  const out: Built[] = [];
  for (const endpoint of endpoints) {
    const contract = String(endpoint.contract ?? '');
    const project = Number(/^_(\d+)_/u.exec(contract)?.[1]);
    for (const route of (endpoint.routes as Array<Record<string, unknown>>)) {
      const routeId = String(route.route);
      const short = routeId.split('.').slice(1).join('.');
      const calls = Array.isArray(route.calls) ? route.calls as Array<Record<string, unknown>> : [];
      const used = calls.map(call => {
        const nome = String((call.usecase as { nome?: string } | undefined)?.nome ?? '');
        const def = usecases.get(nome);
        if (!def) throw new Error(`missing use case ${nome}`);
        return structuredClone(def);
      });
      const seen = new Set<string>();
      out.push({
        routeId: short,
        project,
        answer: {
          route: routeId,
          endpoint: structuredClone(route),
          usecases: used.filter(item => {
            const id = String(item.usecaseId);
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
          }),
          contractIssues: Array.isArray(route.gaps) ? structuredClone(route.gaps) : [],
        },
      });
    }
  }
  return out;
}

void test('d1_468 s3: the schema file matches the gate schema', () => {
  const file = JSON.parse(readFileSync(fileURLToPath(new URL('../schemas/routeAnswer.schema.json', import.meta.url)), 'utf8')) as unknown;
  assert.deepEqual(file, routeAnswerSchema);
});

void test('d1_468 s3: the 15 target routes pass the gate', () => {
  const built = answers();
  assert.equal(built.length, 15);
  const failures: string[] = [];
  for (const item of built) {
    const pack = buildRoutePackage(inventory, item.routeId);
    const errors = checkRouteAnswer(pack, item.answer, item.project, inventory.grants);
    if (errors.length) failures.push(`${item.answer.route}\n${errors.join('\n')}`);
  }
  assert.deepEqual(failures, []);
});

void test('d1_468 s3: one mutation per gate rule is refused with that rule in the message', () => {
  const built = answers();
  const byRoute = new Map(built.map(item => [String(item.answer.route), item]));
  const load = byRoute.get('manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido');
  const save = byRoute.get('manutencaoFrota.veiculo_atribuido.salvarAbastecimento');
  const closed = byRoute.get('manutencaoFrota.cadastro_veiculos.listarVeiculosFrota');
  if (!load || !save || !closed) throw new Error('fixture routes missing');

  const cases: Array<{ name: string; item: Built; mutate: (answer: Record<string, unknown>) => void; message: RegExp }> = [
    {
      name: 'schema',
      item: load,
      mutate: answer => { delete answer.route; },
      message: /^schema:/u,
    },
    {
      name: 'ruleId',
      item: load,
      mutate: answer => { ((answer.usecases as Array<Record<string, unknown>>)[0].checks as Array<Record<string, unknown>>)[0].ruleId = 'noSuchRule'; },
      message: /ruleId: "noSuchRule"/u,
    },
    {
      name: 'capability',
      item: load,
      mutate: answer => { ((answer.usecases as Array<Record<string, unknown>>)[0].reads as Array<Record<string, unknown>>)[0].capability = 'noSuchCapability'; },
      message: /capability:/u,
    },
    {
      name: 'origin',
      item: load,
      mutate: answer => {
        const call = ((answer.endpoint as Record<string, unknown>).calls as Array<Record<string, unknown>>)[0];
        (call.args as Record<string, unknown>).veiculoId = 'input.noSuchField';
      },
      message: /origin: input\.noSuchField/u,
    },
    {
      name: 'output',
      item: load,
      mutate: answer => { delete ((answer.endpoint as Record<string, unknown>).output as Record<string, unknown>)['veiculo.details.assetVehicle.plate']; },
      message: /output: required contract field "veiculo\.details\.assetVehicle\.plate"/u,
    },
    {
      name: 'arquivo',
      item: load,
      mutate: answer => {
        const call = ((answer.endpoint as Record<string, unknown>).calls as Array<Record<string, unknown>>)[0];
        ((call.usecase as Record<string, unknown>).arquivo) = 'wrong.defs.ts';
      },
      message: /arquivo:/u,
    },
    {
      name: 'grant',
      item: load,
      mutate: answer => { ((answer.usecases as Array<Record<string, unknown>>)[0].authority as Array<Record<string, unknown>>)[0].grant = 'noSuchGrant'; },
      message: /grant:/u,
    },
    {
      name: 'unavailable',
      item: closed,
      mutate: answer => { ((answer.endpoint as Record<string, unknown>).unavailable as Record<string, unknown>).improve = 'ambiguity.notAGap'; },
      message: /unavailable: improve must start with "l4Gap\."/u,
    },
    {
      name: 'event',
      item: save,
      mutate: answer => {
        const call = ((answer.endpoint as Record<string, unknown>).calls as Array<Record<string, unknown>>)[0];
        call.want = ['id'];
        ((answer.usecases as Array<Record<string, unknown>>)[0].events as Array<Record<string, unknown>>)[0].eventId = 'noSuchEvent';
      },
      message: /event: "noSuchEvent"/u,
    },
  ];

  for (const item of cases) {
    const answer = structuredClone(item.item.answer);
    item.mutate(answer);
    const pack = buildRoutePackage(inventory, item.item.routeId);
    const errors = checkRouteAnswer(pack, answer, item.item.project, inventory.grants);
    assert.ok(errors.some(error => item.message.test(error)), `${item.name}: ${errors.join(' | ')}`);
  }
});

void test('d1_469 s0: transaction, want and rulesCovered are required, and the recorded first route is refused', () => {
  const built = answers();
  const load = built.find(item => String(item.answer.route) === 'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido');
  if (!load) throw new Error('load route missing');
  const refuse = (mutate: (answer: Record<string, unknown>) => void, message: RegExp) => {
    const answer = structuredClone(load.answer);
    mutate(answer);
    const errors = checkRouteAnswer(buildRoutePackage(inventory, load.routeId), answer, load.project, inventory.grants);
    assert.ok(errors.some(error => message.test(error)), errors.join(' | '));
  };
  refuse(answer => { delete (answer.usecases as Array<Record<string, unknown>>)[0].transaction; }, /missing transaction/u);
  refuse(answer => { ((answer.usecases as Array<Record<string, unknown>>)[0].transaction) = 'implicit'; }, /must be single or none/u);
  refuse(answer => { delete ((answer.endpoint as Record<string, unknown>).calls as Array<Record<string, unknown>>)[0].want; }, /missing want/u);
  refuse(answer => { delete ((answer.endpoint as Record<string, unknown>).rulesCovered as Record<string, unknown>).motoristaVeApenasVeiculosAtribuidos; }, /rulesCovered: contract rule "motoristaVeApenasVeiculosAtribuidos" is missing/u);
  refuse(answer => { ((answer.endpoint as Record<string, unknown>).rulesCovered as Record<string, unknown>).motoristaVeApenasVeiculosAtribuidos = 'checks'; }, /does not name a called use case/u);

  const recorded = JSON.parse(readFileSync(path.join(FIXTURE, 'recorded/s6_carregarVeiculoAtribuido.json'), 'utf8')) as { answer: Record<string, unknown> };
  const errors = checkRouteAnswer(buildRoutePackage(inventory, load.routeId), structuredClone(recorded.answer), load.project, inventory.grants);
  assert.ok(errors.some(error => /missing transaction/u.test(error)), errors.join(' | '));
  assert.ok(errors.some(error => /missing want/u.test(error)), errors.join(' | '));
});

void test('d1_469 s0: the gate writes the interpretation cause and does not require the model to', () => {
  const built = answers();
  const load = built.find(item => String(item.answer.route) === 'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido');
  if (!load) throw new Error('load route missing');
  const answer = structuredClone(load.answer);
  const compute = ((answer.usecases as Array<Record<string, unknown>>)[0].computes as Array<Record<string, unknown>>)[0];
  const interpretation = compute.interpretation as Record<string, unknown>;
  delete interpretation.improve;
  const errors = checkRouteAnswer(buildRoutePackage(inventory, load.routeId), answer, load.project, inventory.grants);
  assert.deepEqual(errors, []);
  assert.equal(interpretation.improve, 'ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente');
});

void test('d1_468 s3: convention 41 refuses an undeclared item, a paging name used too early, and itemAs outside items[]', () => {
  const built = answers();
  const list = built.find(item => String(item.answer.route) === 'manutencaoFrota.inicio_gestor.resumoFrota');
  if (!list) throw new Error('list route missing');
  const usecase = (answer: Record<string, unknown>) => (answer.usecases as Array<Record<string, unknown>>).find(item => item.usecaseId === 'listarVeiculos');
  const cases: Array<{ name: string; mutate: (answer: Record<string, unknown>) => void; message: RegExp }> = [
    {
      name: 'itemAs missing',
      mutate: answer => {
        const read = (usecase(answer)?.reads as Array<Record<string, unknown>>).find(item => item.itemAs === 'veiculo');
        if (!read) throw new Error('itemAs read missing');
        delete read.itemAs;
      },
      message: /"veiculo" is not declared as itemAs on a list read \(convention 41\)/u,
    },
    {
      name: 'paging order',
      mutate: answer => {
        const paging = usecase(answer)?.paging as Record<string, unknown>;
        paging.order = 5;
      },
      message: /"pagina" is a paging name and is only valid in a read with order greater than the paging \(convention 41\)/u,
    },
    {
      name: 'itemAs outside items',
      mutate: answer => {
        const output = usecase(answer)?.output as Record<string, Record<string, unknown>>;
        output.page.from = 'veiculo.id';
      },
      message: /"veiculo" is an itemAs name and is only valid on items\[\] output and items\[\] computes \(convention 41\)/u,
    },
  ];
  for (const item of cases) {
    const answer = structuredClone(list.answer);
    item.mutate(answer);
    const pack = buildRoutePackage(inventory, list.routeId);
    const errors = checkRouteAnswer(pack, answer, list.project, inventory.grants);
    assert.ok(errors.some(error => item.message.test(error)), `${item.name}: ${errors.join(' | ')}`);
  }
});

void test('d1_469 s4: search.fields is an input origin, a record path is refused with the way out', () => {
  const built = answers();
  const list = built.find(item => String(item.answer.route) === 'manutencaoFrota.inicio_gestor.resumoFrota');
  if (!list) throw new Error('list route missing');
  for (const fields of ['veiculo.details.assetVehicle.plate', 'details.assetVehicle.plate']) {
    const answer = structuredClone(list.answer);
    const usecase = (answer.usecases as Array<Record<string, unknown>>).find(item => item.usecaseId === 'listarVeiculos');
    const search = usecase?.search as Record<string, unknown> | undefined;
    if (!search) throw new Error('search missing');
    search.fields = fields;
    const errors = checkRouteAnswer(buildRoutePackage(inventory, list.routeId), answer, list.project, inventory.grants);
    assert.ok(errors.some(error => /search\.fields: .*not a path of the record \(convention 18\)/u.test(error)), `${fields}: ${errors.join(' | ')}`);
  }
});

void test('d1_469 s4: an aggregate on a module table must use listByForeignKey (convention 28)', () => {
  const built = answers();
  const list = built.find(item => String(item.answer.route) === 'manutencaoFrota.inicio_gestor.resumoFrota');
  if (!list) throw new Error('list route missing');
  const answer = structuredClone(list.answer);
  const reads = (answer.usecases as Array<Record<string, unknown>>).flatMap(item => asReadList(item.reads));
  const aggregated = reads.find(read => read.aggregate && read.store === 'module');
  if (!aggregated) throw new Error('fixture has no aggregate read on a module table');
  assert.deepEqual(checkRouteAnswer(buildRoutePackage(inventory, list.routeId), structuredClone(list.answer), list.project, inventory.grants), []);
  aggregated.capability = 'locate.byColumn';
  const errors = checkRouteAnswer(buildRoutePackage(inventory, list.routeId), answer, list.project, inventory.grants);
  assert.ok(errors.some(error => /aggregate on a module table.*\(convention 28\)/u.test(error)), errors.join(' | '));
});

function asReadList(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object') : [];
}

void test('d1_469 s4: a contract rule the called use case does not cover is refused (rulesCovered)', () => {
  const built = answers();
  let tested = 0;
  for (const item of built) {
    const covered = (item.answer.endpoint as Record<string, unknown>).rulesCovered as Record<string, string> | undefined;
    for (const usecase of item.answer.usecases as Array<Record<string, unknown>>) {
      const checks = asReadList(usecase.checks);
      const target = checks.find(check => typeof check.ruleId === 'string' && covered && check.ruleId in covered && !String(covered[check.ruleId]).includes('notWritten'));
      if (!target) continue;
      const answer = structuredClone(item.answer);
      const own = (answer.usecases as Array<Record<string, unknown>>).find(candidate => candidate.usecaseId === usecase.usecaseId);
      if (!own) continue;
      own.checks = asReadList(own.checks).filter(check => check.ruleId !== target.ruleId);
      const errors = checkRouteAnswer(buildRoutePackage(inventory, item.routeId), answer, item.project, inventory.grants);
      assert.ok(errors.some(error => new RegExp(`rulesCovered: "${String(target.ruleId)}" is not a check`, 'u').test(error)), `${item.routeId}: ${errors.join(' | ')}`);
      tested += 1;
      break;
    }
    if (tested) break;
  }
  assert.equal(tested, 1);
});

void test('d1_469 s4: a cause has one reading in the module, the catalog wins (convention 44)', () => {
  const built = answers();
  const first = built.find(item => (item.answer.usecases as Array<Record<string, unknown>>).some(usecase => usecaseInterpretations(usecase).length > 0));
  if (!first) throw new Error('fixture has no interpretation');
  const holder = (first.answer.usecases as Array<Record<string, unknown>>).find(usecase => usecaseInterpretations(usecase).length > 0);
  if (!holder) throw new Error('use case missing');
  const [entry] = usecaseInterpretations(holder);
  const other = built.find(item => item !== first && (item.answer.usecases as Array<Record<string, unknown>>).some(usecase => usecase.usecaseId !== holder.usecaseId && usecaseInterpretations(usecase).some(known => known.cause === entry.cause)));
  if (!other) throw new Error('fixture has no second use case with the same cause');
  const pack = buildRoutePackage(inventory, other.routeId, [{ id: String(holder.usecaseId), route: 'm.p.r', purpose: '', input: '', output: '', reads: '', writes: '', required: [], rules: [], interpretations: [{ cause: entry.cause, reading: 'the catalog reading' }] }]);
  const errors = checkRouteAnswer(pack, structuredClone(other.answer), other.project, inventory.grants);
  assert.ok(errors.some(error => error.includes(`${entry.cause} already has another reading in this module (convention 44); write exactly this reading: the catalog reading`)), errors.join(' | '));
});

void test('d1_469 s4: a stored reference needs a read with notFound before the write (convention 45)', () => {
  const built = answers();
  let tested = 0;
  for (const item of built) {
    for (const usecase of item.answer.usecases as Array<Record<string, unknown>>) {
      const writes = asReadList(usecase.writes);
      const reads = asReadList(usecase.reads);
      const guarded = reads.find(read => read.notFound && typeof (read.where as Record<string, unknown> | undefined)?.id === 'string');
      if (!writes.length || !guarded) continue;
      const answer = structuredClone(item.answer);
      const own = (answer.usecases as Array<Record<string, unknown>>).find(candidate => candidate.usecaseId === usecase.usecaseId);
      if (!own) continue;
      own.reads = asReadList(own.reads).filter(read => !(read.entity === guarded.entity && read.notFound));
      const errors = checkRouteAnswer(buildRoutePackage(inventory, item.routeId), answer, item.project, inventory.grants);
      assert.ok(errors.some(error => /\(convention 45\)/u.test(error)), `${item.routeId}: ${errors.join(' | ')}`);
      tested += 1;
      break;
    }
    if (tested) break;
  }
  assert.equal(tested, 1);
});

void test('d1_469 s4: every required input has an origin in args (convention 46); the recorded round 2 route without args is refused', () => {
  const recorded = JSON.parse(readFileSync(new URL('../fixtures/manutencaoFrota/recorded/r2_cadastrarPlano.json', import.meta.url), 'utf8')) as { answer: Record<string, unknown> };
  const route = String(recorded.answer.route);
  const errors = checkRouteAnswer(buildRoutePackage(inventory, route), recorded.answer, 102047, inventory.grants);
  for (const field of ['veiculoId', 'details.periodicidade.tipo', 'details.periodicidade.intervalo']) {
    assert.ok(errors.some(error => error.includes(`has no origin for the required input "${field}" (convention 46)`)), `${field}: ${errors.join(' | ')}`);
  }
  const built = answers();
  const item = built.find(candidate => String(candidate.answer.route) === route);
  if (!item) throw new Error('target route missing');
  assert.deepEqual(checkRouteAnswer(buildRoutePackage(inventory, item.routeId), structuredClone(item.answer), item.project, inventory.grants).filter(error => error.includes('convention 46')), []);
});

void test('d1_469 s4: a use case is an operation: a second list of the same entity needs newBecause (convention 47)', () => {
  const built = answers();
  const list = built.find(item => String(item.answer.route) === 'manutencaoFrota.inicio_gestor.resumoFrota');
  if (!list) throw new Error('list route missing');
  const source = (list.answer.usecases as Array<Record<string, unknown>>).find(item => item.usecaseId === 'listarVeiculos');
  if (!source) throw new Error('list use case missing');
  const operation = usecaseOperation(source);
  assert.match(operation, / list$/u);
  const catalog = [{ id: 'listarVeiculos', route: 'm.p.r', purpose: '', input: '', output: '', reads: '', writes: '', operation, required: [], rules: [], interpretations: [] }];
  const other = built.find(item => String(item.answer.route) === 'manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos') ?? list;
  const answer = structuredClone(other.answer);
  const copy = structuredClone(source);
  copy.usecaseId = 'listarMaisUmaVez';
  (answer.usecases as Array<Record<string, unknown>>).push(copy);
  const refused = checkRouteAnswer(buildRoutePackage(inventory, other.routeId, catalog), answer, other.project, inventory.grants);
  assert.ok(refused.some(error => /"listarMaisUmaVez" does the operation "[A-Za-z]+ list" of the catalog use case "listarVeiculos".*\(convention 47\)/u.test(error)), refused.join(' | '));
  copy.newBecause = 'a reason';
  const allowed = checkRouteAnswer(buildRoutePackage(inventory, other.routeId, catalog), answer, other.project, inventory.grants);
  assert.equal(allowed.some(error => error.includes('convention 47')), false, allowed.join(' | '));
});
