/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usesFromCode/agentM12UsesFromCode.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_USES_FROM_CODE_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { readOptional, writeText, writeUnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { materializeUnit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { artifactFile } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Write.js';
import { commitD1Unit, logicalDefPath, progressFile, readAdoptedReceipts, readWriterReceipts, saveAdoptedReceipts, type D1UnitPart } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Receipt.js';
import { readD1Input } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Io.js';
import { hashesAgree, sourceIdentityHash } from '/_102021_/l2/helpers/l1Defs/identity.js';
import { readText } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Stor.js';
import { ontologyOf } from '/_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Io.js';
import { inputPaths } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';
import { parseD1Source } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Source.js';
import { applyUsesFromCode, mergeReceipts, resolveDefReceipt, type UsesApplyResult } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/applyUsesFromCode.js';
import { usesFromCodeReport, type UsesFromCodeFile, type UsesFromCodeReport } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.js';

/**
 * Builds the report, then writes the defs when the report has additions and no refusal.
 * A thrown read, a refusal, or a failed commit fails the step. The controller of a page
 * that did not commit is not emitted.
 */
export async function runUsesFromCode(deps: {
  report: () => Promise<UsesFromCodeReport>;
  write: (text: string) => Promise<unknown>;
  apply?: (report: UsesFromCodeReport) => Promise<UsesApplyResult>;
  emit?: (pages: readonly string[]) => Promise<void>;
  onRefusal?: (report: UsesFromCodeReport) => Promise<void>;
}): Promise<{ status: 'completed' | 'failed'; trace: string }> {
  try {
    const report = await deps.report();
    await deps.write(`${JSON.stringify(report, null, 2)}\n`);
    const line = report.unresolved
      ? `usesFromCode: unresolved: ${report.unresolved}`
      : `usesFromCode: ${report.additions.length} addition(s), ${report.handlerGrants.length} new handler grant(s), ${report.refusals.length} refusal(s).`;
    if (!deps.apply || report.unresolved) return { status: 'completed', trace: clip([`build ${M12_BUILD}`, line].join('\n'), 3000) };
    const applied = await deps.apply(report);
    const notes = applied.kind === 'idle' || applied.kind === 'written' ? applied.notes ?? [] : [];
    if (notes.length) {
      await deps.write(`${JSON.stringify({ ...report, notWritten: notes }, null, 2)}\n`);
    }
    const noteLine = notes.length ? notes.join('\n') : '';
    if (applied.kind === 'idle') return { status: 'completed', trace: clip([noteLine, `build ${M12_BUILD}`, line].filter(Boolean).join('\n'), 3000) };
    if (applied.kind === 'refused') {
      await deps.onRefusal?.(report);
      return { status: 'failed', trace: clip(applied.messages.join('\n')) };
    }
    const pages = applied.kind === 'written' ? applied.pages : applied.writtenPages;
    if (pages.length && deps.emit) await deps.emit(pages);
    if (applied.kind === 'failed') return { status: 'failed', trace: clip(`usesFromCode: page ${applied.pageId} stopped: ${applied.message}`) };
    return { status: 'completed', trace: clip([noteLine, `build ${M12_BUILD}`, line, `wrote ${pages.join(', ')}`].filter(Boolean).join('\n'), 3000) };
  } catch (error) {
    const message = errorText(error);
    const trace = clip(`usesFromCode: page stopped: ${message}`);
    try {
      await deps.write(`${JSON.stringify({ error: message }, null, 2)}\n`);
    } catch {
      // The trace already carries the message.
    }
    return { status: 'failed', trace };
  }
}

/** Reads the request code, writes the report, and commits the defs the code requires. */
export function createAgent(): IAgentAsync {
  async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
    const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
    if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
    const done = await runUsesFromCode({
      report: () => reportOf(parsed.project, parsed.module),
      write: text => writeText(
        { project: parsed.project, level: 1, folder: `${parsed.module}/pipeline/agentMaterializeL1`, shortName: 'usesFromCode', extension: '.json' },
        text,
      ),
      apply: report => applyOf(parsed.project, parsed.module, report),
      emit: pages => emitControllers(parsed.project, parsed.module, pages),
      onRefusal: report => recordRefusals(parsed.project, parsed.module, report),
    });
    return [updateM12Status(context, parentStep, step, hookSequential, done.status, done.trace)];
  }
  return {
    agentName: M12_USES_FROM_CODE_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/steps/usesFromCode',
    agentDescription: 'Complete the request uses and the controller grants from the materialized code',
    visibility: 'private',
    beforePromptStep,
  };
}

async function applyOf(project: number, moduleName: string, report: UsesFromCodeReport): Promise<UsesApplyResult> {
  const requestDefs: UsesFromCodeFile[] = [];
  const controllerDefs: UsesFromCodeFile[] = [];
  for (const entry of storEntries()) {
    if (entry.project !== project || entry.status === 'deleted' || !entry.shortName || entry.level !== 1 || entry.extension !== '.defs.ts') continue;
    if (entry.folder === `${moduleName}/layer_2_application/requests`) {
      const text = await readOptional({ project, level: 1, folder: entry.folder, shortName: entry.shortName, extension: '.defs.ts' });
      if (text !== null) requestDefs.push({ path: `l1/${entry.folder}/${entry.shortName}.defs.ts`, text });
    }
    if (entry.folder === `${moduleName}/layer_1_external/adapters/http/controllers`) {
      const text = await readOptional({ project, level: 1, folder: entry.folder, shortName: entry.shortName, extension: '.defs.ts' });
      if (text !== null) controllerDefs.push({ path: `l1/${entry.folder}/${entry.shortName}.defs.ts`, text });
    }
  }
  return applyUsesFromCode({
    project,
    report,
    requestDefs,
    controllerDefs,
    commit: (pageId, parts) => commitPage(project, moduleName, pageId, parts),
  });
}

async function commitPage(
  project: number,
  moduleName: string,
  pageId: string,
  parts: readonly { defPath: string; source: string }[],
): Promise<{ issues: string[]; note?: string }> {
  const earlier = await readProgress(project, moduleName);
  const priorHash = new Map((earlier?.files ?? []).map(file => [logicalDefPath(file.defPath), file.desiredHash || '']));
  const adopted = await readAdoptedReceipts(project, moduleName);
  const live = await readD1Input(project, moduleName);
  const writer = new Map<string, string>();
  for (const receipt of await readWriterReceipts(project, moduleName)) {
    const current = writer.get(receipt.defPath);
    if (current && current !== receipt.desiredHash) writer.set(receipt.defPath, '');
    else writer.set(receipt.defPath, receipt.desiredHash);
  }
  const receiptHashes = new Map<string, string>();
  const absent: string[] = [];
  for (const part of parts) {
    const logical = logicalDefPath(part.defPath);
    const info = artifactFile(project, part.defPath);
    const disk = info ? await readText(info) : null;
    const snapshot = live?.files?.find(item => item.defPath === logical)?.contentHash
      || live?.removed?.find(item => item.defPath === logical)?.contentHash
      || '';
    const candidates = [adopted.get(logical) || '', priorHash.get(logical) || '', snapshot, writer.get(logical) || ''];
    const agreed = new Set<string>();
    if (disk != null) {
      for (const hash of candidates) if (hash && await hashesAgree(disk, hash)) agreed.add(hash);
    }
    const resolved = resolveDefReceipt({
      adopted: adopted.get(logical),
      progress: priorHash.get(logical),
      snapshot,
      writer: writer.get(logical),
    }, hash => agreed.has(hash));
    if ('absent' in resolved) {
      absent.push(logical);
      continue;
    }
    if ('mismatch' in resolved) {
      return { issues: [`Receipt hash for ${logical} does not match the bytes on disk. The file was not overwritten.`] };
    }
    receiptHashes.set(logical, resolved.hash);
  }
  if (absent.length) {
    return { issues: [], note: `page ${pageId} was not written: no D1 receipt for ${absent.join(', ')}` };
  }
  const replacing = new Set(parts.map(part => logicalDefPath(part.defPath)));
  const keep: D1UnitPart[] = [];
  for (const file of earlier?.files ?? []) {
    if (file.action === 'remove') continue;
    if (replacing.has(logicalDefPath(file.defPath))) continue;
    const info = artifactFile(project, file.defPath);
    const source = info ? await readText(info) : null;
    if (source == null) continue;
    keep.push({ defPath: file.defPath, source, receiptHash: file.desiredHash || '' });
  }
  const committed = await commitD1Unit({
    project,
    moduleName,
    step: 'controllers60',
    unitId: 'controllers60',
    draftText: `usesFromCode ${pageId}\n`,
    ...(earlier?.runId ? { runId: earlier.runId } : {}),
    ...(earlier?.snapshotHash ? { snapshotHash: earlier.snapshotHash } : {}),
    parts: [
      ...keep,
      ...parts.map(part => ({ defPath: part.defPath, source: part.source, receiptHash: receiptHashes.get(logicalDefPath(part.defPath)) || '' })),
    ],
  });
  if (!committed.finalized && committed.issues.length === 0) {
    return { issues: [`commit of ${pageId} did not finalize`] };
  }
  if (committed.finalized) await keepReceipts(project, moduleName, parts);
  return { issues: committed.issues };
}

// commitD1Unit reads writer receipts only when the source key changed (d1_363). A later
// controllers60 run with the same sources would then see a def this step rewrote as having
// no receipt. Adopted receipts are the ones that run still reads. Untouched defs stay in the map.
async function keepReceipts(
  project: number,
  moduleName: string,
  parts: readonly { defPath: string; source: string }[],
): Promise<void> {
  const prior = await readAdoptedReceipts(project, moduleName);
  for (const receipt of await readWriterReceipts(project, moduleName)) {
    if (!prior.has(receipt.defPath)) prior.set(receipt.defPath, receipt.desiredHash);
  }
  const written: { defPath: string; hash: string }[] = [];
  for (const part of parts) written.push({ defPath: part.defPath, hash: await sourceIdentityHash(part.source) });
  await saveAdoptedReceipts(project, moduleName, mergeReceipts(prior, written));
}

async function readProgress(project: number, moduleName: string): Promise<{ runId?: string; snapshotHash?: string; files?: Array<{ defPath: string; action?: string; desiredHash?: string }> } | null> {
  const text = await readText(progressFile(project, moduleName, 'controllers60', 'controllers60'));
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as { runId?: string; snapshotHash?: string; files?: Array<{ defPath: string; action?: string; desiredHash?: string }> };
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function emitControllers(project: number, moduleName: string, pages: readonly string[]): Promise<void> {
  const loaded = await loadRun({ project, module: moduleName, scope: '', target: '', force: true });
  const ctx = { ...loaded.ctx, run: { ...loaded.ctx.run, force: true } };
  for (const pageId of pages) {
    const unit = ctx.units.find(item => item.layer === 'controllers' && (String(item.definition.data.pageId ?? '') === pageId || item.unitId === pageId));
    if (!unit) throw new Error(`usesFromCode: no controller unit for ${pageId}`);
    const outcome = await materializeUnit(ctx, unit);
    if (outcome.status === 'failed') throw new Error(outcome.line);
  }
}

async function recordRefusals(project: number, moduleName: string, report: UsesFromCodeReport): Promise<void> {
  const pages = new Map<string, string[]>();
  for (const refusal of report.refusals) {
    const pageId = report.additions.find(item => item.route === refusal.route)?.pageId || refusal.route.split('.')[1] || '';
    const message = `route ${refusal.route} cannot use ${refusal.usecase}: the actor has no grant on ${refusal.entity}`;
    const list = pages.get(pageId) || [];
    list.push(message);
    pages.set(pageId, list);
  }
  for (const [pageId, messages] of pages) {
    if (!pageId) continue;
    await writeUnitStatus(project, moduleName, {
      layer: 'requests',
      unitId: pageId,
      defRef: '',
      status: 'failed',
      code: 'AUTHORITY_REQUIRED_BY_CODE',
      attempt: 1,
      diagnostic: messages.join('\n'),
      inputHash: '',
      outputs: {},
    });
  }
}

async function reportOf(project: number, moduleName: string) {
  const entries = storEntries().filter(item => item.project === project && item.status !== 'deleted' && item.shortName);
  const read = async (level: number, folder: string, shortName: string, extension: string): Promise<UsesFromCodeFile | null> => {
    const text = await readOptional({ project, level, folder, shortName, extension });
    if (text === null) return null;
    const prefix = level === 1 ? `l1/${folder}/${shortName}${extension}` : `l${level}/${folder}/${shortName}${extension}`;
    return { path: prefix, text };
  };
  const requestDefs: UsesFromCodeFile[] = [];
  const requestSources: UsesFromCodeFile[] = [];
  const usecaseDefs: UsesFromCodeFile[] = [];
  const contracts: UsesFromCodeFile[] = [];
  for (const entry of entries) {
    if (entry.level === 1 && entry.folder === `${moduleName}/layer_2_application/requests` && entry.extension === '.defs.ts') {
      const file = await read(1, entry.folder, entry.shortName, '.defs.ts');
      if (file) requestDefs.push(file);
    }
    if (entry.level === 1 && entry.folder === `${moduleName}/layer_2_application/requests` && entry.extension === '.ts') {
      const file = await read(1, entry.folder, entry.shortName, '.ts');
      if (file) requestSources.push(file);
    }
    if (entry.level === 1 && entry.folder === `${moduleName}/layer_2_application/usecases` && entry.extension === '.defs.ts') {
      const file = await read(1, entry.folder, entry.shortName, '.defs.ts');
      if (file) usecaseDefs.push(file);
    }
    if (entry.level === 2 && entry.folder === `${moduleName}/web/contracts` && entry.extension === '.defs.ts') {
      const file = await read(2, entry.folder, entry.shortName, '.defs.ts');
      if (file) contracts.push(file);
    }
  }
  const access = await readOptional({ project, level: 4, folder: moduleName, shortName: 'access', extension: '.defs.ts' });
  // d1_428: the plan's `uses` per route (what the defs generator derives, with no addition of this step): the base of what the code adds.
  const plan = new Map<string, readonly string[]>();
  for (const request of (await readD1Input(project, moduleName))?.selection?.requests ?? []) plan.set(request.route, request.uses.filter(id => !(request.fromCode ?? []).includes(id)));
  const indexText = await readLogical(project, inputPaths(moduleName).ontologyIndex);
  const index = indexText ? parseD1Source(indexText, 'defs') : null;
  const ontology = await ontologyOf(moduleName, index, logical => readLogical(project, logical));
  return usesFromCodeReport({
    moduleName,
    project,
    requestDefs,
    requestSources,
    usecaseDefs,
    contracts,
    accessText: access || '',
    ontology,
    ...(plan.size ? { plan } : {}),
  });
}

async function readLogical(project: number, logical: string): Promise<string | null> {
  const match = /^l(\d+)\/(.+)\.defs\.ts$/u.exec(logical);
  if (!match) return null;
  const slash = match[2].lastIndexOf('/');
  if (slash < 0) return null;
  return readOptional({
    project,
    level: Number(match[1]),
    folder: match[2].slice(0, slash),
    shortName: match[2].slice(slash + 1),
    extension: '.defs.ts',
  });
}
