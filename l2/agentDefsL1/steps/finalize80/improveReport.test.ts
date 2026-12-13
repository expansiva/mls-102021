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

interface S1Checks {
  entity: string;
  leaf: string;
  ruleId: string;
  onlyRoute: string;
  absentEvidence: string[];
  banned: string[];
  titleJunction: string;
  'pt-BR': { stopsCalculated: string; impact: string };
  en: { stopsCalculated: string; impact: string };
}

function keepRoute(body: unknown, route: string): unknown {
  if (!isRecord(body)) return body;
  const data = isRecord(body.data) ? body.data : body;
  if (!isRecord(data) || !Array.isArray(data.requests)) return body;
  const requests = data.requests.filter(item => isRecord(item) && item.route === route);
  if (data === body) return { ...body, requests };
  return { ...body, data: { ...data, requests } };
}

function dropListUses(body: unknown): unknown {
  if (!isRecord(body)) return body;
  const data = isRecord(body.data) ? body.data : body;
  if (!isRecord(data) || !Array.isArray(data.requests)) return body;
  const requests = data.requests.map(item => {
    if (!isRecord(item) || !Array.isArray(item.uses)) return item;
    return { ...item, uses: item.uses.filter(use => typeof use !== 'string' || !use.startsWith('list')) };
  });
  if (data === body) return { ...body, requests };
  return { ...body, data: { ...data, requests } };
}

test('a route that already returns the field on its record is not reported; a route that does not still is', () => {
  const reports = modules().map(name => ({ name, input: load(path.join(FIXTURES, name)) }));
  const frota = reports.find(item => derivedFieldSkips(item.input).some(skip => skip.rule === 5));
  assert.ok(frota);
  const checks = JSON.parse(readFileSync(path.join(FIXTURES, frota.name, 's1-checks.json'), 'utf8')) as S1Checks;
  assert.deepEqual(improveContributions(frota.input), []);
  const skipped = derivedFieldSkips(frota.input).filter(skip => skip.leaf === checks.leaf && skip.rule === 5);
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].requirement, `${checks.entity}.details.${frota.input.moduleName}.${checks.leaf}`);

  const controls = reports.filter(item => item !== frota);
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

  const route = frota.input.requests.flatMap(file => {
    const data = isRecord(file.body) && isRecord(file.body.data) ? file.body.data : file.body;
    const list = isRecord(data) && Array.isArray(data.requests) ? data.requests : [];
    return list.filter(isRecord).map(item => item.route).filter((item): item is string => typeof item === 'string' && item.endsWith(checks.onlyRoute));
  });
  assert.equal(route.length, 1);
  const open: ImproveReportInput = {
    ...frota.input,
    requests: frota.input.requests.map(file => ({ ...file, body: keepRoute(file.body, route[0]) })).filter(file => {
      const data = isRecord(file.body) && isRecord(file.body.data) ? file.body.data : file.body;
      return isRecord(data) && Array.isArray(data.requests) && data.requests.length > 0;
    }),
  };
  for (const language of ['pt-BR', 'en'] as const) {
    const [report] = improveContributions({ ...open, userLanguage: language });
    const text = checks[language];
    assert.ok(report, language);
    assert.equal(report.requirement, `${checks.entity}.details.${open.moduleName}.${checks.leaf}`);
    assert.equal(report.target, report.requirement);
    assert.equal(report.cause, 'DERIVED_SOURCE_UNDECLARED');
    assert.equal(report.classification, 'moduleGap');
    assert.equal(report.verificationStatus, 'verified');
    assert.equal(report.priority, 'must');
    const written = `${report.title}\n${report.motivation}\n${report.proposedChange}`;
    for (const word of checks.banned) assert.equal(written.includes(word), false, word);
    assert.equal(written.includes(checks.titleJunction), false);
    assert.ok((report.proposedChange ?? '').includes(text.stopsCalculated), language);
    assert.ok((report.proposedChange ?? '').includes(checks.ruleId));
    assert.equal((report.proposedChange ?? '').includes('tabela') || (report.proposedChange ?? '').includes('coluna'), false);
    assert.equal(report.source?.impact, text.impact);
    assert.ok(report.source?.evidenceRefs.includes('input.json'));
    for (const absent of checks.absentEvidence) {
      assert.equal(report.source?.evidenceRefs.some(ref => ref.endsWith(absent)), false, absent);
    }
  }
  assert.deepEqual(improveContributions(open), improveContributions(open));

  const noOrigin: ImproveReportInput = {
    ...open,
    requests: open.requests.map(file => ({ ...file, body: dropListUses(file.body) })),
  };
  assert.deepEqual(improveContributions(noOrigin), []);
  const own = derivedFieldSkips(noOrigin).filter(skip => skip.leaf === checks.leaf);
  assert.equal(own.length, 1);
  assert.equal(own[0].rule, 6);
});
