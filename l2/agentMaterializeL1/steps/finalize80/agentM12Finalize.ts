/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { deleteFile } from '/_102027_/l2/libStor.js';
import { M12_FINALIZE_AGENT_NAME, M12_LAYERS, clip, errorText, parseM12StepInvocation, type M12Layer, type M12RunArgs } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, m12Result, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { M12_UNIT_STATUS_VERSION, readJsonOptional, readOptional, readUnitStatus, storExists, writeJson, type M12UnitState, type M12UnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { orphanOfTarget, removeOrphan } from '/_102021_/l2/agentMaterializeL1/helpers/m12Orphans.js';
import { registrationFile, reportFile, runFolder, seedDropsFile, smokeFile } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { moduleDefEntries, registersModule, requestModules, storEntries, type M12StorEntry, type M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { smokeInputsHash, smokeState, type M12SmokeState, type SmokeFile } from '/_102021_/l2/agentMaterializeL1/helpers/m12Smoke.js';
import { arrivalPendingText, type D1PendingArrival } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';
import { readD1Input } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Io.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';
import { hasV3Usecase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import { refusalFileRef } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/refusals09/refusalTexts.js';
import { loadRoutes } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';
import { loadUsecaseDefs, usecaseFileRef } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';
import { isStageUsecase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

export function createAgent(): IAgentAsync {
  return { agentName: M12_FINALIZE_AGENT_NAME, agentProject: 102021, agentFolder: 'agentMaterializeL1/steps/finalize80', agentDescription: 'Report every unit of the run from its status file', visibility: 'private', beforePromptStep };
}

export const M12_REPORT_VERSION = '2026-10-05-m12-report-v1' as const;

export interface M12Report {
  schemaVersion: typeof M12_REPORT_VERSION;
  project: number;
  moduleName: string;
  /** complete: every selected unit done or reused (a declared platform gap allowed); partial otherwise. */
  status: 'complete' | 'partial';
  counts: Record<M12UnitState, number>;
  byLayer: Partial<Record<M12Layer, Record<string, number>>>;
  /** Every unit that is not done or reused, with its code: nothing is dropped. */
  open: Array<{ layer: M12Layer; unitId: string; status: M12UnitState; code: string; diagnostic: string }>;
  /** Units generated and through every gate that no compiler proved (COMPILE_UNAVAILABLE_L1). */
  notCompiled: string[];
  /** Selected units with no status file (the phase did not reach them). */
  missing: string[];
  defProblems: Array<{ defRef: string; code: string; detail: string }>;
  registration: { action: string; detail: string } | null;
  /** d1_333: what the smoke says of the module (absent: this report did not look). `complete` needs it ok. */
  smoke?: M12SmokeState;
  /** d1_345: the scenario seed rows the last seed emission left out (`table/scenario: reason`). Listed, never hidden; not an open item. */
  seedDrops?: string[];
  /** d1_415: arrivals the defs left ungenerated. Omitted when there is none, so a report without one stays the same. */
  pendingArrivals?: M12PendingArrival[];
  /** d1_506: defs counted on disk. Omitted when the module has no hexagonal use case and no route. */
  coverage?: { usecases: HexBucket; routes: HexBucket };
  createdAt: string;
}

export interface HexBucket {
  defs: number;
  generated: number;
  /** A route whose body, aside from authorizeRoute and actorOf, is only a throw, and whose record is not `notGenerated:`. */
  declaredByModel: number;
  notGenerated: number;
  absent: string[];
}

export interface M12PendingArrival {
  event: string;
  route: string;
  needs: Array<{ field: string; status: string }>;
  usecases: string[];
}

/** Reads `pendingArrivals` already on the defs snapshot. Does not recompute the fit. Absent or empty: the report is unchanged. */
export function applyPendingArrivals(report: M12Report, rows: readonly D1PendingArrival[] | undefined): void {
  if (!rows?.length) return;
  report.pendingArrivals = rows.map(row => ({
    event: row.consumes,
    route: row.route,
    needs: row.needs.map(need => ({ field: need.field, status: need.status })),
    usecases: [...row.usecases],
  }));
  report.status = 'partial';
}

export function buildM12Report(project: number, moduleName: string, units: readonly M12UnitStatus[], missing: readonly string[], defProblems: M12Report['defProblems'], registration: M12Report['registration'], smoke?: M12SmokeState): M12Report {
  const counts: Record<M12UnitState, number> = { done: 0, reused: 0, blocked: 0, gap: 0, failed: 0, skipped: 0 };
  const byLayer: M12Report['byLayer'] = {};
  for (const unit of units) {
    counts[unit.status] += 1;
    const layer = byLayer[unit.layer] ?? {};
    layer[unit.status] = (layer[unit.status] ?? 0) + 1;
    byLayer[unit.layer] = layer;
  }
  const open = units
    .filter(unit => unit.status !== 'done' && unit.status !== 'reused')
    .map(unit => ({ layer: unit.layer, unitId: unit.unitId, status: unit.status, code: unit.code, diagnostic: clip(unit.diagnostic, 600) }));
  // A connection serve route has no page test: that declared skip is not an open item, same as a platform gap.
  const clean = open.every(item => item.status === 'gap') && missing.length === 0 && defProblems.length === 0 && (smoke === undefined || smoke.ok);
  const notCompiled = units.filter(unit => (unit.status === 'done' || unit.status === 'reused') && unit.code === 'COMPILE_UNAVAILABLE_L1').map(unit => `${unit.layer}/${unit.unitId}`);
  return { schemaVersion: M12_REPORT_VERSION, project, moduleName, status: clean ? 'complete' : 'partial', counts, byLayer, open, notCompiled, missing: [...missing], defProblems, registration, ...(smoke ? { smoke } : {}), createdAt: new Date().toISOString() };
}

export function summarizeM12Report(report: M12Report): string {
  const lines = [
    `agentMaterializeL1 ${report.moduleName} (project ${report.project}): ${report.status}.`,
    `done ${report.counts.done}, reused ${report.counts.reused}, blocked ${report.counts.blocked}, gap ${report.counts.gap}, failed ${report.counts.failed}, skipped ${report.counts.skipped}.`,
  ];
  for (const layer of M12_LAYERS) {
    const row = report.byLayer[layer];
    if (row) lines.push(`- ${layer}: ${Object.entries(row).map(([state, count]) => `${state} ${count}`).join(', ')}`);
  }
  const notGenerated = report.open;
  const arrivals = report.pendingArrivals ?? [];
  if (notGenerated.length || arrivals.length) {
    lines.push('', 'Not generated:');
    for (const item of notGenerated) lines.push(`- ${item.layer}/${item.unitId}: ${item.status} ${item.code} — ${clip(item.diagnostic, 240)}`);
    for (const row of arrivals) lines.push(`- ${arrivalPendingText({ consumes: row.event, needs: row.needs, usecases: row.usecases })}`);
  }
  if (report.notCompiled.length) lines.push('', `Generated, not proven by a compiler (COMPILE_UNAVAILABLE_L1): ${report.notCompiled.length} unit(s).`);
  if (report.missing.length) lines.push('', `No status for: ${report.missing.join(', ')}`);
  if (report.defProblems.length) lines.push('', 'Defs not planned:', ...report.defProblems.map(item => `- ${item.defRef}: ${item.code} ${clip(item.detail, 200)}`));
  if (report.seedDrops?.length) lines.push('', `SEED_ROWS_DROPPED ${report.seedDrops.length}: ${report.seedDrops.map(item => clip(item, 200)).join(' || ')}`);
  if (report.registration) lines.push('', `l5 registration: ${clip(report.registration.detail, 600)}`);
  if (report.smoke) lines.push('', report.smoke.ok ? `Smoke: ${report.smoke.detail}.` : `Smoke ${report.smoke.code}: ${clip(report.smoke.detail, 600)}`);
  if (report.coverage) {
    const usecases = report.coverage.usecases;
    const routes = report.coverage.routes;
    lines.push('', `Coverage: use cases ${usecases.defs} = ${usecases.generated} + ${usecases.notGenerated} + absent ${usecases.absent.length}`);
    lines.push(`Coverage: routes ${routes.defs} = ${routes.generated} + ${routes.declaredByModel} + ${routes.notGenerated} + absent ${routes.absent.length}`);
    for (const name of usecases.absent) lines.push(`- use case ${name}`);
    for (const name of routes.absent) lines.push(`- route ${name}`);
  }
  return lines.join('\n');
}

function noteOf(text: string | null): string {
  if (!text) return '';
  let value: unknown;
  try { value = JSON.parse(text); } catch { return ''; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  const note = Object.getOwnPropertyDescriptor(value, 'reportNote')?.value;
  return typeof note === 'string' ? note : '';
}

const isDeclared = (note: string): boolean => note.startsWith('notGenerated:');

/** Statements of a function body. Strings and nested brackets stay inside one statement. */
function statementsOf(body: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote = '';
  let depth = 0;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i] ?? '';
    if (quote) {
      current += ch;
      if (ch === '\\') { current += body[i + 1] ?? ''; i += 1; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; current += ch; continue; }
    if (ch === '(' || ch === '{' || ch === '[') depth += 1;
    else if (ch === ')' || ch === '}' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ';' && depth === 0) {
      if (current.trim()) out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

function routeFunctionBody(page: string, fn: string): string {
  const start = page.indexOf(`function ${fn}(`);
  if (start < 0) return '';
  const open = page.indexOf('{', start);
  if (open < 0) return '';
  let depth = 0;
  let quote = '';
  for (let i = open; i < page.length; i += 1) {
    const ch = page[i] ?? '';
    if (quote) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return page.slice(open + 1, i);
    }
  }
  return '';
}

const isAuthLine = (statement: string): boolean => /^(?:const|let)\s+[A-Za-z_][A-Za-z0-9_]*\s*=\s*(?:authorizeRoute|actorOf)\s*\(/u.test(statement);

/** The body, aside from authorizeRoute and actorOf, is one throw. */
function declaredThrow(body: string): boolean {
  const kept = statementsOf(body).filter(statement => !isAuthLine(statement));
  return kept.length === 1 && kept[0]?.startsWith('throw ') === true;
}

/** Counts use cases and routes from the files. It does not write and it does not decide the run. */
export async function hexCoverage(io: EndpointsIo, moduleName: string): Promise<{ usecases: HexBucket; routes: HexBucket }> {
  const usecases: HexBucket = { defs: 0, generated: 0, declaredByModel: 0, notGenerated: 0, absent: [] };
  const loaded = await loadUsecaseDefs(io, moduleName);
  for (const [name, { def }] of [...loaded.defs].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    usecases.defs += 1;
    const file = await io.read(usecaseFileRef(moduleName, name));
    if (file === null) { usecases.absent.push(name); continue; }
    const declared = (isStageUsecase(def) && def.notGenerated === true) || isDeclared(noteOf(await io.read(`${moduleName}/pipeline/agentMaterializeL1/usecases/${name}.json`)));
    if (declared) usecases.notGenerated += 1;
    else usecases.generated += 1;
  }
  const routes: HexBucket = { defs: 0, generated: 0, declaredByModel: 0, notGenerated: 0, absent: [] };
  for (const [name, row] of [...await loadRoutes(io, moduleName)].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    routes.defs += 1;
    const page = (await io.read(`${moduleName}/layer_1_external/http_controllers/${row.page}.ts`)) ?? '';
    if (!page.includes(`function ${row.route.function}(`)) { routes.absent.push(name); continue; }
    const note = noteOf(await io.read(`${moduleName}/pipeline/agentMaterializeL1/routes/${name.replaceAll('.', '--')}.json`));
    if (isDeclared(note)) routes.notGenerated += 1;
    else if (declaredThrow(routeFunctionBody(page, row.route.function))) routes.declaredByModel += 1;
    else routes.generated += 1;
  }
  return { usecases, routes };
}

/** Attaches the disk count. No hexagonal def: the report stays as it was. An absent name makes the module partial. */
export function applyHexCoverage(report: M12Report, coverage: { usecases: HexBucket; routes: HexBucket }): void {
  if (coverage.usecases.defs === 0 && coverage.routes.defs === 0) return;
  report.coverage = coverage;
  if (coverage.usecases.absent.length > 0 || coverage.routes.absent.length > 0) report.status = 'partial';
}

/**
 * d1_333: `smoke.json` of the module and the hash of what it ran on, now. The smoke cannot run here (child process, `tsx`, `git`): `smokeCli --write` runs it and writes the file; the
 * `complete` asks that the file exists, that the receipts and contracts of the module are the ones it ran on, and that nothing blocks.
 */
export async function readSmokeState(project: number, moduleName: string): Promise<M12SmokeState> {
  const entries = storEntries().filter(item => item.project === project && item.status !== 'deleted');
  const receipts: Array<{ key: string; outputs: Record<string, string> }> = [];
  for (const layer of M12_LAYERS) {
    const folder = `${moduleName}/pipeline/agentMaterializeL1/${layer}`;
    for (const entry of entries.filter(item => item.level === 1 && item.folder === folder && item.extension === '.json' && !!item.shortName)) {
      const status = await readUnitStatus(project, moduleName, layer, entry.shortName);
      if (status) receipts.push({ key: `${layer}/${entry.shortName}`, outputs: status.outputs ?? {} });
    }
  }
  const contracts: Array<{ name: string; text: string }> = [];
  for (const entry of entries.filter(item => item.level === 2 && item.folder === `${moduleName}/web/contracts` && item.extension === '.defs.ts' && !!item.shortName)) {
    const text = await readOptional({ project, level: 2, folder: entry.folder, shortName: entry.shortName, extension: '.defs.ts' });
    if (text !== null) contracts.push({ name: `${entry.shortName}.defs.ts`, text });
  }
  const file = await readJsonOptional<SmokeFile>(smokeFile(project, moduleName));
  return smokeState(file, await smokeInputsHash(receipts, contracts));
}

function keptWithoutReceipt(unit: M12Unit): M12UnitStatus {
  return {
    schemaVersion: M12_UNIT_STATUS_VERSION, layer: unit.layer, unitId: unit.unitId, defRef: unit.defRef, status: 'reused',
    code: '', attempt: 0, diagnostic: '', inputHash: '', outputs: {}, updatedAt: '',
  };
}

/**
 * d1_555: the module is finished and clean: nothing of this agent's run folder is left, every def has its `.ts` (`integration/outbound` has none),
 * and the two files without a def are there when the module asks for them (refusal texts, seeds). Reads the stor, writes nothing.
 */
export async function isFinishedModule(project: number, moduleName: string): Promise<boolean> {
  const entries = storEntries();
  if (runFiles(project, moduleName).length) return false;
  const defs = moduleDefEntries(project, moduleName, entries);
  if (!defs.length) return false;
  const unwritten = defs.some(def => !(def.folder === `${moduleName}/layer_1_external/integration` && def.shortName === 'outbound')
    && !storExists({ project, level: 1, folder: def.folder, shortName: def.shortName, extension: '.ts' }));
  if (unwritten) return false;
  const persistence = `${moduleName}/layer_1_external/persistence`;
  if (defs.some(def => def.folder === persistence && def.shortName.endsWith('Table'))
    && !storExists({ project, level: 1, folder: persistence, shortName: 'seeds', extension: '.ts' })) return false;
  const io = storEndpointsIo(project);
  return !await hasV3Usecase(io, moduleName) || await io.read(refusalFileRef(moduleName)) !== null;
}

/** Live files of this agent's run folder of one module. */
function runFiles(project: number, moduleName: string): M12StorEntry[] {
  const folder = runFolder(moduleName);
  return storEntries().filter(file => file.project === project && file.level === 1 && file.status !== 'deleted'
    && (file.folder === folder || file.folder.startsWith(`${folder}/`)));
}

export const finishedText = (moduleName: string): string => `nothing to do: ${moduleName} is finished`;

/** What keeps the run folder: the run covered part of the module, the report is not `complete`, or a use case or route was not generated. */
function heldBy(run: M12RunArgs, report: M12Report): string[] {
  const held: string[] = [];
  if (!registersModule(run, report.moduleName)) held.push('the run did not cover the whole module');
  if (report.status !== 'complete') held.push(`the report is ${report.status}`);
  if (report.coverage?.usecases.notGenerated) held.push(`${report.coverage.usecases.notGenerated} use case(s) not generated`);
  if (report.coverage?.routes.notGenerated) held.push(`${report.coverage.routes.notGenerated} route(s) not generated`);
  return held;
}

/**
 * d1_555: a module that finished whole loses this agent's run folder, `report.json` last so that a fall in the middle can be resumed, then the empty
 * folders where the host can. The notebook at the root of the module is outside it. Otherwise nothing is deleted. One line that says which.
 */
export async function closeRun(run: M12RunArgs, report: M12Report): Promise<string> {
  const held = heldBy(run, report);
  if (held.length) return `Run folder kept: ${held.join('; ')}.`;
  const last = reportFile(run.project, report.moduleName);
  const isReport = (file: M12StorEntry): boolean => file.folder === last.folder && file.shortName === last.shortName && file.extension === last.extension;
  const files = runFiles(run.project, report.moduleName).sort((left, right) => Number(isReport(left)) - Number(isReport(right)));
  for (const file of files) await deleteFile(file as unknown as mls.stor.IFileInfo);
  return `Run folder removed: ${files.length} file(s). ${await removeEmptyFolders(run.project, report.moduleName)}`;
}

/** The host keeps a folder that still holds a file and returns those files; `pipeline/` stays while another folder or file is in it. */
async function removeEmptyFolders(project: number, moduleName: string): Promise<string> {
  const { hostRemoveDir } = await import('/_102035_/l2/solution/fs.js');
  const removeDir = hostRemoveDir();
  if (!removeDir) return 'Folders not removed (this program cannot remove folders).';
  const lines: string[] = [];
  for (const folder of [runFolder(moduleName), `${moduleName}/pipeline`]) {
    const held = await removeDir(project, 1, folder);
    if (held.length) {
      lines.push(`Folder ${folder}/ kept, it holds: ${held.join(', ')}.`);
      break;
    }
    lines.push(`Folder ${folder}/ removed.`);
  }
  return lines.join(' ');
}

/** The report of one module from the receipts that exist (`finalize80` and `{"report":true}`): reads, never generates. */
export async function writeModuleReport(run: M12RunArgs, selected: readonly M12Unit[], problems: Array<{ defRef: string; code: string; detail: string }>): Promise<{ report: M12Report }> {
  const { project, module: moduleName } = run;
  const units: M12UnitStatus[] = [];
  const missing: string[] = [];
  // Only the units this run selected: a dependency from an earlier run is not reported again.
  for (const unit of selected) {
    const status = await readUnitStatus(project, moduleName, unit.layer, unit.unitId);
    if (status) units.push(status);
    // d1_555: a finished module keeps no receipts. The `.ts` in place is what says the unit is there.
    else if (storExists(unit.output)) units.push(keptWithoutReceipt(unit));
    else missing.push(`${unit.layer}/${unit.unitId}`);
  }
  const registration = registersModule(run, moduleName)
    ? await readJsonOptional<{ action: string; detail: string }>(registrationFile(project, moduleName))
    : null;
  const report = buildM12Report(project, moduleName, units, missing, problems, registration ? { action: registration.action, detail: registration.detail } : null, await readSmokeState(project, moduleName));
  const dropped = await readJsonOptional<{ drops?: string[] }>(seedDropsFile(project, moduleName));
  if (dropped?.drops?.length) report.seedDrops = dropped.drops;
  const snapshot = await readD1Input(project, moduleName);
  applyPendingArrivals(report, snapshot?.selection.pendingArrivals);
  applyHexCoverage(report, await hexCoverage(storEndpointsIo(project), moduleName));
  await writeJson(reportFile(project, moduleName), { ...report, scope: run.scope, target: run.target, force: run.force });
  return { report };
}

/** d1_343: `{"report":true,"scope":"<module>"}`: step 3 of the smoke procedure. No unit is generated, with or without a model. */
export async function reportScope(project: number, scope: string): Promise<string> {
  const found = requestModules(project, { scope, target: '', force: false }, storEntries());
  if (found.refusal) return found.refusal;
  const lines = [`report — ${scope || 'whole project'} (nothing generated)`];
  for (const moduleName of found.modules) {
    const run: M12RunArgs = { project, module: moduleName, scope, target: '', force: false };
    const { selected, problems } = await loadRun(run);
    // d1_555: a finished module with no new smoke has nothing to report, and writing one would bring the run folder back.
    if (!problems.length && await isFinishedModule(project, moduleName)) {
      lines.push('', finishedText(moduleName));
      continue;
    }
    const { report } = await writeModuleReport(run, selected, problems);
    lines.push('', `## ${moduleName}: ${report.status}`, await closeRun(run, report), summarizeM12Report(report));
  }
  return lines.join('\n');
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const run = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
  if (run.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', run.diagnostic)];
  try {
    const { project, module: moduleName } = run;
    const { ctx, selected, problems } = await loadRun(run);
    // d1_252: `target` of a def that no longer exists: remove the output this agent wrote for it (unedited only) and the status file.
    const orphan = !selected.length && run.target ? await orphanOfTarget(project, moduleName, run.target, ctx.units) : null;
    if (orphan) {
      const lines = await removeOrphan(orphan);
      return [
        addM12Step(context, parentStep.stepId, m12Result('Orphan removal', clip(lines.join('\n'), 3000), 'finalize80-orphan')),
        updateM12Status(context, parentStep, step, hookSequential, 'completed', `Orphan ${orphan.layer}/${orphan.unitId}: ${lines.length} line(s)`),
      ];
    }
    const { report } = await writeModuleReport(run, selected, problems);
    const cleanup = await closeRun(run, report);
    const summary = clip(`${cleanup}\n${summarizeM12Report(report)}`, 6000);
    return [
      addM12Step(context, parentStep.stepId, m12Result('Materialization report', summary, 'finalize80-report')),
      updateM12Status(context, parentStep, step, hookSequential, 'completed', `Report: ${report.status}`),
    ];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
  }
}
