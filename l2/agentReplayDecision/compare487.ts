/// <mls fileReference="_102021_/l2/agentReplayDecision/compare487.ts" enhancement="_blank"/>

// l1_d1_487 s3: partition score of the present needs, form check, and the markdown report.
// Writes nothing. The ficha need stays out of the score. One pass, no repair.

import { decisionsOfReasoning, groupsByName, partitionScore486, reasoningFindings486 } from '/_102021_/l2/agentReplayDecision/compare486.js';
import type { Replay486File } from '/_102021_/l2/agentReplayDecision/build486.js';
import type { Replay487File } from '/_102021_/l2/agentReplayDecision/build487.js';
import { checkDecisionForm, formCall, type FormError } from '/_102021_/l2/agentReplayReasoning/reasoningPack.js';

export interface Decision487 {
  key: string;
  kind: string;
  usecase: string;
  calls: string[];
  reason: string;
}

export interface Score487 {
  right: number;
  present: number;
  absent: string[];
  errors: { need: string; obtained: string[]; accepted: string[][] }[];
}

export interface Mark487 {
  key: string;
  mark: 'pego pelo código' | 'só na leitura';
  rule?: 'i' | 'ii' | 'iii' | 'iv';
  message: string;
}

export interface R3Form487 {
  errors: FormError[];
  note: '(ii) não aplicável: a R3 não tinha `calls`';
}

export interface Report487Input {
  replay486: Replay486File;
  replay487: Replay487File;
  sends: readonly { entity: string; send: string; cost: number | null; raw: unknown }[];
  r3Raws: readonly unknown[];
}

const R3_NOTE = '(ii) não aplicável: a R3 não tinha `calls`' as const;

function noteKeys(replay: Replay486File): string[] {
  const ficha = new Set<string>(replay.groups.ficha?.members ?? []);
  for (const item of replay.key) if (item.group === 'ficha') ficha.add(item.needKey);
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const [name, group] of Object.entries(replay.groups)) {
    if (name === 'ficha') continue;
    for (const key of group.members) {
      if (ficha.has(key) || seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

function presentReplay(replay: Replay486File, present: ReadonlySet<string>): Replay486File {
  const groups: Replay486File['groups'] = {};
  for (const [name, group] of Object.entries(replay.groups)) {
    if (name === 'ficha') {
      groups[name] = group;
      continue;
    }
    const members = group.members.filter(key => present.has(key));
    if (members.length === 0) continue;
    const partitions = group.partitions
      .map(partition => partition.map(block => block.filter(key => present.has(key))).filter(block => block.length > 0))
      .filter(partition => partition.length > 0);
    groups[name] = { members, partitions };
  }
  return { ...replay, groups };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** Decisions of one reasoning reply, including `calls` (missing means none). */
export function decisions487(raw: unknown): Decision487[] {
  const named = decisionsOfReasoning(raw);
  const root = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const payload = Array.isArray(root.payload) ? root.payload : [];
  const first = payload[0] && typeof payload[0] === 'object' ? payload[0] as { result?: { arguments?: { decisions?: unknown } } } : null;
  const nested = first?.result?.arguments?.decisions;
  const list = Array.isArray(nested) ? nested : Array.isArray(root.decisions) ? root.decisions : [];
  const rows = list.filter(row => !!row && typeof row === 'object' && typeof (row as { key?: unknown }).key === 'string' && typeof (row as { kind?: unknown }).kind === 'string' && typeof (row as { usecase?: unknown }).usecase === 'string');
  return named.map((item, index) => ({ ...item, calls: strings((rows[index] as { calls?: unknown } | undefined)?.calls) }));
}

/** Partition score of the needs that have a decision. Accepted blocks keep only those needs. The ficha stays out. */
export function score487(replay486: Replay486File, _replay487: Replay487File, decisions: readonly Pick<Decision487, 'key' | 'usecase'>[]): Score487 {
  const scored = noteKeys(replay486);
  const answered = new Set(decisions.map(item => item.key));
  const present = new Set(scored.filter(key => answered.has(key)));
  const absent = scored.filter(key => !present.has(key));
  const groups = groupsByName(decisions.filter(item => present.has(item.key)));
  const score = partitionScore486(presentReplay(replay486, present), groups);
  return {
    right: score.right,
    present: score.scored,
    absent,
    errors: score.errors.map(error => ({ need: error.needKey, obtained: error.obtained, accepted: error.accepted })),
  };
}

/** Form errors of the decisions, one `checkDecisionForm` call per entity. */
export function formErrors487(replay: Replay487File, decisions: readonly unknown[]): FormError[] {
  const entities = [...new Set(replay.requests.map(item => item.entity))];
  const errors: FormError[] = [];
  for (const entity of entities) {
    const call = formCall(replay, entity);
    const keys = new Set(call.requests.map(item => item.key));
    const rows = decisions.filter(item => {
      const row = item && typeof item === 'object' ? item as { key?: unknown } : null;
      return typeof row?.key === 'string' && keys.has(row.key);
    });
    errors.push(...checkDecisionForm(call.requests, rows));
  }
  return errors;
}

/** A partition miss is read against the answer key. A form miss is caught by code. An actor-filter hint is read, not caught. */
export function markErrors487(replay486: Replay486File, replay487: Replay487File, decisions: readonly Decision487[]): Mark487[] {
  const score = score487(replay486, replay487, decisions);
  const marks: Mark487[] = score.errors.map(error => ({
    key: error.need,
    mark: 'só na leitura',
    message: `obtained ${error.obtained.join(', ') || '—'}`,
  }));
  for (const error of formErrors487(replay487, decisions)) {
    marks.push({ key: error.key, mark: 'pego pelo código', rule: error.rule, message: error.message });
  }
  for (const row of reasoningFindings486(decisions, replay486).rows) {
    if (!row.actorFilterCandidate) continue;
    marks.push({ key: row.key, mark: 'só na leitura', message: 'actorFilterCandidate' });
  }
  return marks;
}

/** The same form check on the R3 replies. Those replies had no `calls`, so rule (ii) does not apply. */
export function applyFormToR3(replay: Replay487File, r3Raws: readonly unknown[]): R3Form487 {
  const cleared: Replay487File = { ...replay, requests: replay.requests.map(item => ({ ...item, mustCall: [] })) };
  const decisions = r3Raws.flatMap(raw => decisions487(raw).map(item => ({ ...item, calls: [] as string[] })));
  return { errors: formErrors487(cleared, decisions).filter(error => error.rule !== 'ii'), note: R3_NOTE };
}

function money(cost: number | null): string {
  return cost === null ? '—' : `US$ ${cost.toFixed(4)}`;
}

/** Markdown report. The prose is Portuguese. */
export function buildReport487(input: Report487Input): string {
  const decisions = input.sends.flatMap(send => decisions487(send.raw));
  const score = score487(input.replay486, input.replay487, decisions);
  const marks = markErrors487(input.replay486, input.replay487, decisions);
  const form = formErrors487(input.replay487, decisions);
  const formKeys = new Set(form.map(error => error.key));
  const passed = decisions.filter(item => !formKeys.has(item.key)).map(item => item.key);
  const r3 = applyFormToR3(input.replay487, input.r3Raws);
  const answered = new Set(decisions.map(item => item.key));
  const absentEntities = [...new Set(input.replay487.requests.filter(item => !answered.has(item.key)).map(item => item.entity))];
  const total = input.sends.reduce((sum, send) => sum + (send.cost ?? 0), 0);
  const lines = [
    '# Ensaio 487',
    '',
    '## Custo',
    ...input.sends.map(send => `- ${send.send}: ${money(send.cost)}`),
    `- total: ${money(total)}`,
    '',
    '## Nota da R1',
    `${score.right} de ${score.present}`,
    ...score.errors.map(error => `- ${error.need}: obtido ${error.obtained.join(', ') || '—'}; aceito ${error.accepted.map(block => block.join(', ')).join(' | ') || '—'}`),
    '',
    '## Ausentes',
    score.absent.length ? score.absent.join(', ') : '—',
    '',
    '## Marcas',
    ...marks.map(mark => `- ${mark.key}: ${mark.mark}${mark.rule ? ` (${mark.rule})` : ''} — ${mark.message}`),
    '',
    '## Pedidos',
    '| key | kind | usecase | calls |',
    '| --- | --- | --- | --- |',
    ...decisions.map(item => `| ${item.key} | ${item.kind} | ${item.usecase} | ${item.calls.join(', ') || '—'} |`),
    '',
    '## Conferência de forma da R1',
    `- passou: ${passed.join(', ') || '—'}`,
    ...form.map(error => `- ${error.key}: (${error.rule}) ${error.message}`),
    '',
    '## R3',
    r3.note,
    ...r3.errors.map(error => `- ${error.key}: (${error.rule}) ${error.message}`),
    '',
    '## Limites',
    `- entidades ausentes: ${absentEntities.join(', ') || '—'}`,
    '- 1 vez',
    '- sem reparo',
    '',
  ];
  return lines.join('\n');
}
