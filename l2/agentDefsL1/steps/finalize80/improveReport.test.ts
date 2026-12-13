/// <mls fileReference="_102021_/l2/agentDefsL1/steps/finalize80/improveReport.test.ts" enhancement="_blank"/>

// d1_464: the pure rule over the copied receipts. One calculated field without a declared read, and none on the controls.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/source.js';
import { derivedFieldSkips, improveContributions, type ImproveReportInput, type ImproveReportRequest } from '/_102021_/l2/agentDefsL1/steps/finalize80/improveReport.js';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/improveReport');
const SEEN_AT = '20261213154428.1000';
const BASE = 'rev-fixture';

const PANEL_LEAVES = [
  'solicitacoesAguardandoAutorizacao',
  'pedidosEmAberto',
  'pedidosAtrasados',
  'totalComprado',
  'quantidadePedidos',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function load(moduleDir: string): ImproveReportInput {
  const read = (file: string) => readFileSync(path.join(moduleDir, file), 'utf8');
  const moduleBody = parseD1Source(read('module.defs.ts'), 'defs');
  const input = JSON.parse(read('input.json')) as { problems?: ImproveReportInput['problems']; selection?: unknown };
  const ontologyDir = path.join(moduleDir, 'ontology');
  const entities: Record<string, unknown> = {};
  for (const name of readdirSync(ontologyDir)) {
    if (!name.endsWith('.defs.ts') || name === 'index.defs.ts') continue;
    const body = parseD1Source(readFileSync(path.join(ontologyDir, name), 'utf8'), 'defs');
    if (isRecord(body) && typeof body.entityId === 'string') entities[body.entityId] = body;
  }
  const requestDir = path.join(moduleDir, 'requests');
  const requests: ImproveReportRequest[] = [];
  try {
    for (const name of readdirSync(requestDir)) {
      if (!name.endsWith('.defs.ts')) continue;
      requests.push({
        path: path.posix.join('requests', name),
        body: parseD1Source(readFileSync(path.join(requestDir, name), 'utf8'), 'defs'),
      });
    }
  } catch {
    // A control receipt has no request defs. The rule then has only the unresolved routes.
  }
  const moduleName = isRecord(moduleBody) && typeof moduleBody.moduleName === 'string' ? moduleBody.moduleName : '';
  const userLanguage = isRecord(moduleBody) && typeof moduleBody.userLanguage === 'string' ? moduleBody.userLanguage : 'en';
  return {
    moduleName,
    problems: input.problems ?? [],
    selection: input.selection,
    entities,
    requests,
    inputPath: 'input.json',
    userLanguage,
    seenAt: SEEN_AT,
    baseRevision: BASE,
  };
}

function modules(): string[] {
  return readdirSync(FIXTURES).filter(name => !name.startsWith('.')).sort();
}

test('one calculated field without a declared read is reported; the controls report nothing', () => {
  const reports = modules().map(name => ({ name, input: load(path.join(FIXTURES, name)) }));
  const hits = reports.filter(item => improveContributions(item.input).length > 0);
  assert.equal(hits.length, 1, hits.map(item => item.name).join(','));
  const input = hits[0].input;
  const [report] = improveContributions(input);
  assert.equal(report.requirement, `Veiculo.details.${input.moduleName}.quilometragemAtual`);
  assert.equal(report.target, report.requirement);
  assert.equal(report.cause, 'DERIVED_SOURCE_UNDECLARED');
  assert.equal(input.userLanguage, 'pt-BR');
  assert.match(report.title, /Quilometragem atual do veículo: é a quilometragem do painel do abastecimento mais recente registrado para o veículo\./);
  assert.match(report.title, /a especificação não diz de onde vem o valor$/);
  assert.match(report.motivation, /getManutencaoVeiculo/);
  assert.match(report.motivation, /listarVeiculosFrota/);
  assert.match(report.motivation, /veiculoAlemKmProximaPreventiva/);
  assert.equal(report.motivation.includes('avisoPreventiva'), false);
  assert.match(report.proposedChange ?? '', /como quilometragemAtual de Veiculo é obtido: por exemplo, guardar o valor vigente em Veiculo e atualizá-lo quando Abastecimento for registrado\.$/);
  assert.equal((report.proposedChange ?? '').includes('tabela') || (report.proposedChange ?? '').includes('coluna'), false);
  assert.equal(report.classification, 'moduleGap');
  assert.equal(report.verificationStatus, 'verified');
  assert.equal(report.priority, 'must');
  assert.equal(report.source?.producer, 'agentDefsL1');
  assert.equal(report.source?.layer, 'L1');
  assert.equal(report.source?.authorId, 'agentDefsL1');
  assert.equal(report.source?.code, 'DERIVED_SOURCE_UNDECLARED');
  assert.equal(report.source?.impact, 'o backend só entregaria o valor inventando a regra de leitura');
  assert.ok(report.source?.evidenceRefs.includes('input.json'));
  assert.deepEqual(improveContributions(input), improveContributions(input));

  const controls = reports.filter(item => item !== hits[0]);
  assert.equal(controls.length, 4);
  for (const control of controls) assert.deepEqual(improveContributions(control.input), []);

  const panel = reports.find(item => derivedFieldSkips(item.input).some(skip => skip.leaf === 'solicitacoesAguardandoAutorizacao'));
  assert.ok(panel);
  const skips = derivedFieldSkips(panel.input);
  const status = skips.filter(skip => skip.requirement.endsWith('details.identification.status'));
  assert.ok(status.length > 0);
  assert.ok(status.every(skip => skip.rule === 2), 'rule 2: platform section');
  const measures = skips.filter(skip => PANEL_LEAVES.includes(skip.leaf));
  assert.equal(measures.length, PANEL_LEAVES.length);
  assert.ok(measures.every(skip => skip.rule === 3), 'rule 3: the entity declares a window read');
});
