/// <mls fileReference="_102021_/l2/agentReplayDecision/build488.ts" enhancement="_blank"/>

// l1_d1_488 s1: the second-wave catalog is the distinct cases of the first wave. The recall stays out of the request.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { NeedView } from '/_102021_/l2/agentReplayDecision/build485.js';
import type { Replay486File, Replay486Group } from '/_102021_/l2/agentReplayDecision/build486.js';
import type { Replay487File, Replay487Internal } from '/_102021_/l2/agentReplayDecision/build487.js';

const ASK = 'Which use case, other than the one this request already has, is closest to this request?';
const NONE = 'none';

export interface FirstWaveRow { entity: string; key: string; kind: string; usecase: string; calls: string[]; reason: string }
export interface FirstWaveFile { rows: FirstWaveRow[] }
export interface Replay488Serve { key: string; params: unknown; wants: unknown }
export interface Replay488CatalogItem {
  name: string;
  entity: string;
  kind: 'business';
  purpose: string;
  serves: Replay488Serve[];
  calls: string[];
}
export interface Replay488Question { id: string; instructions: string; options: string[] }
export interface Replay488Case { key: string; ownCase: string }
export interface Replay488Recall { key: string; ownCase: string; groupCases: string[] }
export interface Replay488File {
  schemaVersion: '488';
  source: string;
  packs: Array<{ pack: number; state: { requests: NeedView[]; catalog: Replay488CatalogItem[] }; questions: Replay488Question[] }>;
  internals: Replay487Internal[];
  /** Own case of every request. Not sent. */
  cases: Replay488Case[];
  /** Requests whose group has two or more members. Not sent. */
  recall: Replay488Recall[];
  key: [];
}

function needsOf(replay: Replay486File): NeedView[] {
  const round = replay.packs.find(item => item.round === 'R1');
  if (!round) throw new Error('replay has no R1');
  return round.state.needs;
}

function catalogOf(rows: readonly FirstWaveRow[], needs: readonly NeedView[]): Replay488CatalogItem[] {
  const byKey = new Map(needs.map(item => [item.key, item]));
  const order: string[] = [];
  const first = new Map<string, FirstWaveRow>();
  for (const row of rows) {
    if (!first.has(row.usecase)) {
      first.set(row.usecase, row);
      order.push(row.usecase);
    }
  }
  return order.map(name => {
    const row = first.get(name)!;
    const serves = rows.filter(item => item.usecase === name).map(item => {
      const need = byKey.get(item.key);
      if (!need) throw new Error(`request ${item.key} is not in the needs`);
      return { key: need.key, params: need.params, wants: need.wants };
    });
    return { name, entity: row.entity, kind: 'business', purpose: row.reason, serves, calls: [...row.calls] };
  });
}

function recallOf(needs: readonly NeedView[], rows: readonly FirstWaveRow[], groups: Record<string, Replay486Group>): { cases: Replay488Case[]; recall: Replay488Recall[] } {
  const own = new Map(rows.map(item => [item.key, item.usecase]));
  const cases = needs.map(need => {
    const ownCase = own.get(need.key);
    if (!ownCase) throw new Error(`request ${need.key} has no first-wave case`);
    return { key: need.key, ownCase };
  });
  const recall: Replay488Recall[] = [];
  const seen = new Set<string>();
  for (const group of Object.values(groups)) {
    if (group.members.length < 2) continue;
    for (const key of group.members) {
      if (seen.has(key)) continue;
      seen.add(key);
      const ownCase = own.get(key);
      if (!ownCase) throw new Error(`request ${key} has no first-wave case`);
      const groupCases: string[] = [];
      for (const other of group.members) {
        if (other === key) continue;
        const name = own.get(other);
        if (!name) throw new Error(`request ${other} has no first-wave case`);
        if (name !== ownCase && !groupCases.includes(name)) groupCases.push(name);
      }
      recall.push({ key, ownCase, groupCases });
    }
  }
  return { cases, recall };
}

export function buildReplay488(wave: FirstWaveFile, replay486: Replay486File, replay487: Replay487File): Replay488File {
  const needs = needsOf(replay486);
  const catalog = catalogOf(wave.rows, needs);
  const names = catalog.map(item => item.name);
  const { cases, recall } = recallOf(needs, wave.rows, replay486.groups);
  const questions = needs.map((need, index) => ({
    id: `r4_${index}`,
    instructions: `Need ${need.key}. ${ASK}`,
    options: [...names.filter(name => name !== cases[index].ownCase), NONE],
  }));
  return {
    schemaVersion: '488',
    source: replay486.source,
    packs: [{ pack: 1, state: { requests: needs, catalog }, questions }],
    internals: replay487.internals,
    cases,
    recall,
    key: [],
  };
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const wave = JSON.parse(readFileSync(path.join(HERE, 'firstWave488.json'), 'utf8')) as FirstWaveFile;
  const replay486 = JSON.parse(readFileSync(path.join(HERE, 'replay486.json'), 'utf8')) as Replay486File;
  const replay487 = JSON.parse(readFileSync(path.join(HERE, 'replay487.json'), 'utf8')) as Replay487File;
  writeFileSync(path.join(HERE, 'replay488.json'), `${JSON.stringify(buildReplay488(wave, replay486, replay487), null, 2)}\n`);
}
