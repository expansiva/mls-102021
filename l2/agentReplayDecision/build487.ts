/// <mls fileReference="_102021_/l2/agentReplayDecision/build487.ts" enhancement="_blank"/>

// l1_d1_487 s1: one replay of the seventeen needs, with mustCall taken from the route access. The answer key stays out.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { NeedView } from '/_102021_/l2/agentReplayDecision/build485.js';
import type { Replay486File } from '/_102021_/l2/agentReplayDecision/build486.js';

export interface Replay487Request extends NeedView { mustCall: string[] }
export interface Replay487Internal { name: string; entity: string; kind: string; purpose: string; input: string; output: string }
export interface Replay487File {
  schemaVersion: '487';
  source: string;
  requests: Replay487Request[];
  internals: Replay487Internal[];
}

interface RouteAccess { grants: string[]; scope: string }

/** `access` of one route inside a contract file. */
export function routeAccess(source: string, routeId: string): RouteAccess {
  const at = source.indexOf(`'${routeId}':`);
  if (at < 0) throw new Error(`route ${routeId} is not in the contract`);
  const body = source.slice(at, at + 6000).match(/access:\s*\{[^}]*\}/u);
  if (!body) throw new Error(`route ${routeId} has no access`);
  const scope = body[0].match(/scope:\s*'([^']*)'/u);
  const grants = body[0].match(/grants:\s*\[([^\]]*)\]/u);
  if (!scope || !grants) throw new Error(`route ${routeId} access is not readable`);
  return { scope: scope[1], grants: [...grants[1].matchAll(/'([^']*)'/gu)].map(item => item[1]) };
}

function sourceParts(source: string): { commit: string; moduleName: string } {
  const match = source.match(/@([0-9a-f]+):l1\/([^/]+)\//u);
  if (!match) throw new Error('replay source has no commit and module');
  return { commit: match[1], moduleName: match[2] };
}

/** Scopes of this entity listed on a custom grant. Any other scope stays off the request. */
export function mustCallOf(need: NeedView, access: RouteAccess, internals: readonly Replay487Internal[]): string[] {
  if (access.scope !== 'custom') return [];
  const own = new Set(internals.filter(item => item.kind === 'scope' && item.entity === need.entity).map(item => item.name));
  return access.grants.filter(name => own.has(name));
}

export function buildReplay487(replay: Replay486File, contract: (page: string) => string): Replay487File {
  const round = replay.packs.find(item => item.round === 'R1');
  if (!round) throw new Error('replay has no R1');
  const internals = round.state.catalog
    .filter(item => item.kind === 'scope' || item.kind === 'rule')
    .map(item => ({ name: item.name, entity: item.entity, kind: item.kind, purpose: item.purpose, input: item.input, output: item.output }));
  const { moduleName } = sourceParts(replay.source);
  const cache = new Map<string, string>();
  const textOf = (page: string): string => {
    const found = cache.get(page);
    if (found !== undefined) return found;
    const text = contract(page);
    cache.set(page, text);
    return text;
  };
  const requests = round.state.needs.map(need => {
    const page = need.key.split('.')[0] ?? '';
    const route = need.key.split('#')[0] ?? '';
    const access = routeAccess(textOf(page), `${moduleName}.${route}`);
    return { ...need, mustCall: mustCallOf(need, access, internals) };
  });
  return { schemaVersion: '487', source: replay.source, requests, internals };
}

export function readContract(source: string, page: string, repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../mls-102047')): string {
  const { commit, moduleName } = sourceParts(source);
  return execFileSync('git', ['show', `${commit}:l2/${moduleName}/web/contracts/${page}.defs.ts`], { cwd: repo, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const replay = JSON.parse(readFileSync(path.join(HERE, 'replay486.json'), 'utf8')) as Replay486File;
  const built = buildReplay487(replay, page => readContract(replay.source, page));
  writeFileSync(path.join(HERE, 'replay487.json'), `${JSON.stringify(built, null, 2)}\n`);
}
