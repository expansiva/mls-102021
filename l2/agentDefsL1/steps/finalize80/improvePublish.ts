/// <mls fileReference="_102021_/l2/agentDefsL1/steps/finalize80/improvePublish.ts" enhancement="_blank"/>

// d1_464: the same /run writes the calculated-field contributions. An empty list writes nothing.
// A failed write stays in the report and in the step trace, and the round continues.

import { displayPath, inputFile } from '/_102021_/l2/agentDefsL1/helpers/d1Core.js';
import { fingerprintProject } from '/_102021_/l2/agentDefsL1/helpers/d1Receipt.js';
import { readText } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/source.js';
import { readD1InputArtifacts } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import type { D1FinalizeFinding, D1FinalizeReport } from '/_102021_/l2/agentDefsL1/steps/finalize80/contracts.js';
import { improveContributions, type ImproveReportProblem, type ImproveReportRequest } from '/_102021_/l2/agentDefsL1/steps/finalize80/improveReport.js';
import { readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';

const WRITE_FAILED = 'IMPROVE_WRITE_FAILED';

export interface DerivedImproveSnapshot {
  problems?: readonly ImproveReportProblem[];
  selection?: unknown;
}

export function joinImproveTrace(message: string, trace: string): string {
  return trace ? `${message}\n${trace}` : message;
}

/** Writes the contributions of this round. `trace` is empty when the write was not needed or it landed. */
export async function publishDerivedImprove(
  project: number,
  moduleName: string,
  snapshot: DerivedImproveSnapshot | null,
  report: D1FinalizeReport,
  seenAt: string,
): Promise<{ report: D1FinalizeReport; trace: string }> {
  const artifacts = await readD1InputArtifacts(project, moduleName);
  const draft = improveContributions({
    moduleName,
    problems: snapshot?.problems ?? [],
    selection: snapshot?.selection,
    entities: artifacts.entities,
    requests: await requestDefs(project, moduleName),
    inputPath: displayPath(inputFile(project, moduleName)),
    userLanguage: languageOf(artifacts.module),
    seenAt,
    baseRevision: '',
  });
  if (!draft.length) return { report, trace: '' };
  try {
    const baseRevision = await readCurrentL4ReleaseId(project, moduleName);
    await writeImproveContribution(project, moduleName, draft.map(item => ({ ...item, baseRevision })));
    return { report, trace: '' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { report: withWriteFailure(report, moduleName, message), trace: `${WRITE_FAILED}: ${message}` };
  }
}

async function requestDefs(project: number, moduleName: string): Promise<ImproveReportRequest[]> {
  const folder = `${moduleName}/layer_2_application/requests`;
  const requests: ImproveReportRequest[] = [];
  for (const entry of await fingerprintProject(project)) {
    if (entry.level !== 1 || entry.folder !== folder || entry.extension !== '.defs.ts' || entry.status === 'deleted') continue;
    const info = { project, level: 1 as const, folder, shortName: entry.shortName, extension: entry.extension };
    const text = await readText(info);
    if (!text) continue;
    requests.push({ path: displayPath(info), body: parseD1Source(text, 'defs') });
  }
  return requests.sort((left, right) => left.path.localeCompare(right.path));
}

function languageOf(moduleBody: unknown): string {
  if (!moduleBody || typeof moduleBody !== 'object' || Array.isArray(moduleBody)) return 'en';
  const language = (moduleBody as { userLanguage?: unknown }).userLanguage;
  return typeof language === 'string' && language ? language : 'en';
}

function withWriteFailure(report: D1FinalizeReport, moduleName: string, message: string): D1FinalizeReport {
  const path = `l4/${moduleName}/improve.defs.ts`;
  const finding: D1FinalizeFinding = { severity: 'review', code: WRITE_FAILED, path, message, ownerRef: path };
  if (report.findings.some(item => item.code === finding.code && item.path === finding.path && item.message === finding.message)) return report;
  return { ...report, findings: [...report.findings, finding] };
}
