/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/improveReport.ts" enhancement="_blank"/>

import type { ImproveContribution } from '/_102035_/l2/solution/improve/types.js';
import { writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import { readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { oneLine, proposedChangeOf, type GapGroup4 } from '/_102021_/l2/agentDefsL1/steps/fase3/improveGroups.js';

/** What the round reports to the Improve: one suggestion per missing thing (the L4 gaps) and one per reading (the interpretations). The contract gaps go to the L2. */
export interface Fase3ImproveReport {
  /** The L4 revision the suggestions are made on; empty when it could not be read. */
  baseRevision: string;
  written: boolean;
  /** Why nothing was written: the option, an unreadable revision or the error of the store. */
  why?: string;
  groups: Array<{ cause: string; routes: string[]; proposedChange: string }>;
  readings: Array<{ cause: string; routes: string[] }>;
  /** The contract gaps, for the L2 (they are not suggestions to the L4). */
  contract: Array<{ cause: string; routes: string[]; what: string[] }>;
}

export interface ReadingRow {
  route: string;
  needs: ReadonlyArray<Pick<L1Need, 'interpretations'>>;
}

let revisionReader: (project: number, moduleName: string) => Promise<string> = readCurrentL4ReleaseId;
let improveWriter: (project: number, moduleName: string, contributions: readonly ImproveContribution[]) => Promise<unknown> = writeImproveContribution;

/** A test gives the writer of the Improve store. */
export function useImproveWriter(writer: ((project: number, moduleName: string, contributions: readonly ImproveContribution[]) => Promise<unknown>) | null): void {
  improveWriter = writer ?? writeImproveContribution;
}

/** A test gives the reader of the current L4 revision (the one the Improve compares). */
export function useRevisionReader(reader: ((project: number, moduleName: string) => Promise<string>) | null): void {
  revisionReader = reader ?? readCurrentL4ReleaseId;
}

/** One suggestion per group of the L4 (priority `must`: the gap is confirmed by code and the route answers an error because of it) and one per reading. */
export function contributionsOf(
  moduleName: string,
  groups: readonly GapGroup4[],
  readings: readonly ReadingRow[],
  names: ReadonlySet<string>,
  baseRevision: string,
  seenAt: string,
): ImproveContribution[] {
  const out: ImproveContribution[] = [];
  for (const group of groups.filter(item => item.family === 'l4Gap')) {
    out.push({
      moduleName,
      seenAt,
      baseRevision,
      requirement: group.cause,
      target: group.cause,
      cause: group.cause,
      title: group.cause,
      motivation: oneLine(group.whats.join(' ')),
      priority: 'must',
      proposedChange: proposedChangeOf(group, names),
      verificationStatus: 'verified',
      classification: 'moduleGap',
      source: { producer: 'agentDefsL1', layer: 'L1', code: group.cause, authorId: 'agentDefsL1', evidenceRefs: group.routes },
    });
  }
  const byCause = new Map<string, { routes: Set<string>; texts: string[] }>();
  for (const row of readings) {
    for (const need of row.needs) {
      for (const item of need.interpretations ?? []) {
        if (!item.cause.startsWith('ambiguity.')) continue;
        const entry = byCause.get(item.cause) ?? { routes: new Set<string>(), texts: [] };
        entry.routes.add(row.route);
        const text = oneLine(item.reading);
        if (text && !entry.texts.includes(text)) entry.texts.push(text);
        byCause.set(item.cause, entry);
      }
    }
  }
  for (const [cause, entry] of [...byCause.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
    const reading = entry.texts.join(' ');
    out.push({
      moduleName,
      seenAt,
      baseRevision,
      requirement: cause,
      target: cause,
      cause,
      title: cause,
      motivation: reading,
      proposedChange: reading ? `Which reading should hold? ${reading}` : 'Which reading should hold?',
      verificationStatus: 'notMeasured',
      classification: 'unclassified',
      source: { producer: 'agentDefsL1', layer: 'L1', code: cause, authorId: 'agentDefsL1', evidenceRefs: [...entry.routes].sort() },
    });
  }
  return out;
}

/**
 * The end of step 4: the report goes to the Improve of the L4, unless the round asks not to (`noimprove`), and always into the report of the round.
 * Nothing is written when the current L4 revision cannot be read: a suggestion with no revision is dropped without a word by the store.
 */
export async function reportToImprove(input: {
  project: number;
  moduleName: string;
  groups: readonly GapGroup4[];
  readings: readonly ReadingRow[];
  names: ReadonlySet<string>;
  seenAt: string;
  write: boolean;
}): Promise<Fase3ImproveReport> {
  const l4 = input.groups.filter(group => group.family === 'l4Gap');
  const report: Fase3ImproveReport = {
    baseRevision: '',
    written: false,
    groups: l4.map(group => ({ cause: group.cause, routes: group.routes, proposedChange: proposedChangeOf(group, input.names) })),
    readings: [],
    contract: input.groups.filter(group => group.family === 'l2Contract').map(group => ({ cause: group.cause, routes: group.routes, what: group.whats })),
  };
  if (!input.write) {
    report.why = 'the round asked not to write the Improve (noimprove)';
  } else {
    try {
      report.baseRevision = (await revisionReader(input.project, input.moduleName)).trim();
    } catch (error) {
      report.why = `the current L4 revision could not be read: ${error instanceof Error ? error.message : String(error)}`;
    }
    if (input.write && !report.baseRevision && !report.why) report.why = 'the current L4 revision is empty';
  }
  const contributions = contributionsOf(input.moduleName, input.groups, input.readings, input.names, report.baseRevision, input.seenAt);
  report.readings = contributions.filter(item => (item.cause ?? '').startsWith('ambiguity.')).map(item => ({ cause: item.cause ?? '', routes: item.source?.evidenceRefs ?? [] }));
  if (!report.why && contributions.length) {
    try {
      await improveWriter(input.project, input.moduleName, contributions);
      report.written = true;
    } catch (error) {
      report.why = `the Improve store refused the write: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  return report;
}
