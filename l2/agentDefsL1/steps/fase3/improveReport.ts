/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/improveReport.ts" enhancement="_blank"/>

import { IMPROVE_PRIORITIES, type ImproveArtifact, type ImproveContribution, type ImprovePriority } from '/_102035_/l2/solution/improve/types.js';
import { readImproveStore, writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import { improveSuggestionIdForReport } from '/_102035_/l2/solution/improve/model.js';
import { readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { oneLine, proposedChangeOf, readingCauseOf, type GapGroup4, type L4Kinds } from '/_102021_/l2/agentDefsL1/steps/fase3/improveGroups.js';

/** What the round reports to the Improve: one suggestion per missing thing (the L4 gaps) and one per reading (the interpretations). The contract gaps go to the L2. */
export interface Fase3ImproveReport {
  /** The L4 revision the suggestions are made on; empty when it could not be read. */
  baseRevision: string;
  written: boolean;
  /** Why nothing was written: the option, an unreadable revision or the error of the store. */
  why?: string;
  groups: Array<{ cause: string; routes: string[]; proposedChange: string }>;
  readings: Array<{ cause: string; routes: string[] }>;
  /** The readings that cite nothing of the L4: they stay in the report of the round and go to no suggestion. */
  readingsOutside: Array<{ cause: string; route: string; reading: string }>;
  /** The contract gaps, for the L2 (they are not suggestions to the L4). */
  contract: Array<{ cause: string; routes: string[]; what: string[] }>;
  /** Files this round wrote outside `l1/<module>`. Empty when the Improve store was not written. */
  outside?: string[];
}

export interface ReadingRow {
  route: string;
  needs: ReadonlyArray<Pick<L1Need, 'interpretations'>>;
}

let revisionReader: (project: number, moduleName: string) => Promise<string> = readCurrentL4ReleaseId;
let improveWriter: (project: number, moduleName: string, contributions: readonly ImproveContribution[]) => Promise<unknown> = writeImproveContribution;

let improveReader: (project: number, moduleName: string) => Promise<ImproveArtifact> = readImproveStore;

/** A test gives the reader of the Improve store. */
export function useImproveReader(reader: ((project: number, moduleName: string) => Promise<ImproveArtifact>) | null): void {
  improveReader = reader ?? readImproveStore;
}

/** A test gives the writer of the Improve store. */
export function useImproveWriter(writer: ((project: number, moduleName: string, contributions: readonly ImproveContribution[]) => Promise<unknown>) | null): void {
  improveWriter = writer ?? writeImproveContribution;
}

/**
 * Path of the L4 Improve file this round writes outside `l1/<module>`.
 * The store reads `l4/<module>/improve.defs.ts` (mls-102035/l2/solution/improve/store.ts:6).
 */
export function improveFileOf(moduleName: string): string {
  return `l4/${moduleName}/improve.defs.ts`;
}

/** The Improve writer of this round. `/publish` uses the same hook as step 4. */
export async function writeRoundImprove(project: number, moduleName: string, contributions: readonly ImproveContribution[]): Promise<void> {
  await improveWriter(project, moduleName, contributions);
}

/** A test gives the reader of the current L4 revision (the one the Improve compares). */
export function useRevisionReader(reader: ((project: number, moduleName: string) => Promise<string>) | null): void {
  revisionReader = reader ?? readCurrentL4ReleaseId;
}

/** The readings of the round by the cause they take in the Improve (the first name the L4 has); the ones that cite nothing of the L4 are only in the report. */
export function readingsByCause(readings: readonly ReadingRow[], kinds: L4Kinds): { improve: Map<string, { routes: Set<string>; texts: string[] }>; outside: Array<{ cause: string; route: string; reading: string }> } {
  const improve = new Map<string, { routes: Set<string>; texts: string[] }>();
  const outside: Array<{ cause: string; route: string; reading: string }> = [];
  for (const row of readings) {
    for (const need of row.needs) {
      for (const item of need.interpretations ?? []) {
        if (!item.cause.startsWith('ambiguity.')) continue;
        const cause = readingCauseOf(item.basedOn, kinds);
        const text = oneLine(item.reading);
        if (!cause) {
          outside.push({ cause: item.cause, route: row.route, reading: text });
          continue;
        }
        const entry = improve.get(cause) ?? { routes: new Set<string>(), texts: [] };
        entry.routes.add(row.route);
        if (text && !entry.texts.includes(text)) entry.texts.push(text);
        improve.set(cause, entry);
      }
    }
  }
  return { improve, outside };
}

/** The L4 revision of now, or why it is empty. An empty revision always carries the reason; callers report it and write nothing on it. */
export async function readL4Revision(project: number, moduleName: string): Promise<{ revision: string; reason: string }> {
  try {
    const revision = (await revisionReader(project, moduleName)).trim();
    if (revision) return { revision, reason: '' };
    return { revision: '', reason: 'the current L4 revision is empty' };
  } catch (error) {
    return { revision: '', reason: `the current L4 revision could not be read: ${error instanceof Error ? error.message : String(error)}` };
  }
}

export interface ModuleGapInput {
  project: number;
  module: string;
  gaps: ReadonlyArray<{ name: string; text: string; evidenceRefs: readonly string[] }>;
}

/** One verified `moduleGap` per name, for the seed gaps of the materializer. A failure is the reason text; the caller goes on. */
export async function recordModuleGaps(input: ModuleGapInput): Promise<string | undefined> {
  const read = await readL4Revision(input.project, input.module);
  if (!read.revision) return read.reason;
  let kept: Map<string, ImprovePriority>;
  try {
    kept = await suggestionPriorities(input.project, input.module);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  const seenAt = new Date().toISOString();
  const contributions: ImproveContribution[] = input.gaps.map(gap => ({
    moduleName: input.module,
    seenAt,
    baseRevision: read.revision,
    requirement: gap.name,
    target: gap.name,
    cause: gap.name,
    title: gap.text,
    motivation: gap.text,
    // The Improve merge writes the priority of the newest contribution. Keep the one already on this key.
    priority: kept.get(gap.name) ?? 'should',
    // The gate has just confirmed in code that the L4 does not hold this name. Improve makes a suggestion only from a verified module gap.
    verificationStatus: 'verified',
    classification: 'moduleGap',
    source: { producer: 'agentDefsL1', layer: 'L1', code: gap.name, authorId: 'agentDefsL1', evidenceRefs: [...gap.evidenceRefs] },
  }));
  try {
    await improveWriter(input.project, input.module, contributions);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** Priority already stored for a requirement. The merge in 102035 replaces it with the incoming one. */
async function suggestionPriorities(project: number, moduleName: string): Promise<Map<string, ImprovePriority>> {
  const artifact = await improveReader(project, moduleName);
  const out = new Map<string, ImprovePriority>();
  for (const report of artifact.reports) {
    const suggestion = artifact.suggestions.find(item => item.id === improveSuggestionIdForReport(report.id));
    if (!suggestion || !(IMPROVE_PRIORITIES as readonly string[]).includes(suggestion.priority)) continue;
    out.set(report.requirement, suggestion.priority);
  }
  return out;
}

/** One suggestion per group of the L4 (priority `must`: the gap is confirmed by code and the route answers an error because of it) and one per reading. */
export function contributionsOf(
  moduleName: string,
  groups: readonly GapGroup4[],
  readings: readonly ReadingRow[],
  kinds: L4Kinds,
  baseRevision: string,
  seenAt: string,
): ImproveContribution[] {
  const names = kinds.names;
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
  const byCause = readingsByCause(readings, kinds).improve;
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
  kinds: L4Kinds;
  seenAt: string;
  write: boolean;
}): Promise<Fase3ImproveReport> {
  const l4 = input.groups.filter(group => group.family === 'l4Gap');
  const report: Fase3ImproveReport = {
    baseRevision: '',
    written: false,
    groups: l4.map(group => ({ cause: group.cause, routes: group.routes, proposedChange: proposedChangeOf(group, input.kinds.names) })),
    readings: [],
    readingsOutside: readingsByCause(input.readings, input.kinds).outside,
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
  const contributions = contributionsOf(input.moduleName, input.groups, input.readings, input.kinds, report.baseRevision, input.seenAt);
  report.readings = contributions.filter(item => (item.cause ?? '').startsWith('ambiguity.')).map(item => ({ cause: item.cause ?? '', routes: item.source?.evidenceRefs ?? [] }));
  if (!report.why && contributions.length) {
    try {
      await improveWriter(input.project, input.moduleName, contributions);
      report.written = true;
      report.outside = [improveFileOf(input.moduleName)];
    } catch (error) {
      report.why = `the Improve store refused the write: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  return report;
}

/**
 * d1_477 s1e. A capacity the ports do not have is a suggestion of its own (priority `should`): the lists that show a derived field read the other data one id at a time, once per row.
 * `entities` are the ones whose derived def computes a field with a port call; nothing is written when there is none or when the revision cannot be read.
 */
export async function reportReadCapacity(input: { project: number; moduleName: string; entities: readonly string[]; seenAt: string }): Promise<{ written: boolean; why?: string; outside?: string[] }> {
  if (!input.entities.length) return { written: false, why: 'no computed field reads another port' };
  const read = await readL4Revision(input.project, input.moduleName);
  if (!read.revision) return { written: false, why: read.reason };
  const baseRevision = read.revision;
  const cause = 'capacity.readByManyIds';
  const entities = [...input.entities].sort();
  const contribution: ImproveContribution = {
    moduleName: input.moduleName,
    seenAt: input.seenAt,
    baseRevision,
    requirement: cause,
    target: cause,
    cause,
    title: cause,
    motivation: `A list that shows a derived field reads the data it is worked out from once per row: no port reads several ids at once (${entities.join(', ')}).`,
    priority: 'should',
    proposedChange: 'Which port function should read several ids in one call, so a list costs one read and not one per row?',
    verificationStatus: 'verified',
    classification: 'unclassified',
    source: { producer: 'agentDefsL1', layer: 'L1', code: cause, authorId: 'agentDefsL1', evidenceRefs: entities },
  };
  try {
    await improveWriter(input.project, input.moduleName, [contribution]);
    return { written: true, outside: [improveFileOf(input.moduleName)] };
  } catch (error) {
    return { written: false, why: `the Improve store refused the write: ${error instanceof Error ? error.message : String(error)}` };
  }
}
