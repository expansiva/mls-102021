/// <mls fileReference="_102021_/l2/agentSkillFolder.test.ts" enhancement="_blank"/>

/**
 * Each listed L1 agent keeps a people-facing `skill/README.md` with the four
 * sections. Production `.ts` under `l2/` must not read that folder.
 * `skills/` (plural) stays allowed. A new `l2/agent*` is either listed or a bench.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const L2_ROOT = dirname(fileURLToPath(import.meta.url));
const AGENTS = [
  'agentDefsL1',
  'agentMaterializeL1',
  'agentPlannerL1',
  'agentNewReleaseL1',
] as const;
const BENCHES = ['agentProvaDecision', 'agentReplayDecision', 'agentReplayReasoning'] as const;
const PATH_PREFIXES = ['steps/', 'hexagonal/', 'helpers/', 'docs/', 'testing/', 'skills/'] as const;

function skipDir(name: string): boolean {
  return name === 'node_modules' || name === 'obj' || name === 'dist' || name === '.git' || name.startsWith('.');
}

function isSkippedTs(rel: string): boolean {
  if (rel.endsWith('.test.ts')) return true;
  const parts = rel.split('/');
  return parts.includes('fixtures');
}

function walkTs(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    if (skipDir(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkTs(full, out);
      continue;
    }
    if (!entry.endsWith('.ts') || entry.endsWith('.d.ts')) continue;
    const rel = relative(L2_ROOT, full).replace(/\\/g, '/');
    if (isSkippedTs(rel)) continue;
    out.push(full);
  }
}

function lineHasQuotedSkillSlash(line: string): boolean {
  return line.includes("'/skill/'") || line.includes('"/skill/"');
}

function lineHasAgentSkillFolder(line: string): boolean {
  for (const agent of AGENTS) {
    if (line.includes(`folder: '${agent}/skill'`) || line.includes(`folder: "${agent}/skill"`)) return true;
  }
  return false;
}

function isSingularSkillArg(line: string, needle: string): boolean {
  let from = 0;
  while (from < line.length) {
    const i = line.indexOf(needle, from);
    if (i < 0) return false;
    const after = line[i + needle.length] ?? '';
    if (after !== 's') return true;
    from = i + 1;
  }
  return false;
}

function lineHasReadP1Skill(line: string): boolean {
  return isSingularSkillArg(line, "readP1AgentText('skill") || isSingularSkillArg(line, 'readP1AgentText("skill');
}

function lineHasUnquotedSkillPath(line: string): boolean {
  let from = 0;
  while (from < line.length) {
    const i = line.indexOf('/skill/', from);
    if (i < 0) return false;
    const before = i > 0 ? line[i - 1] : '';
    if (before !== 's') return true;
    from = i + 1;
  }
  return false;
}

function findSkillReads(): string[] {
  const files: string[] = [];
  walkTs(L2_ROOT, files);
  const hits: string[] = [];
  for (const full of files) {
    const rel = `l2/${relative(L2_ROOT, full).replace(/\\/g, '/')}`;
    const lines = readFileSync(full, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (
        lineHasQuotedSkillSlash(line) ||
        lineHasAgentSkillFolder(line) ||
        lineHasReadP1Skill(line) ||
        lineHasUnquotedSkillPath(line)
      ) {
        hits.push(`${rel}:${i + 1} reads the skill folder`);
      }
    });
  }
  return hits.sort();
}

function skillFile(agent: string): string {
  return join(L2_ROOT, agent, 'skill', 'README.md');
}

function missingSections(): string[] {
  const missing: string[] = [];
  for (const agent of AGENTS) {
    const file = skillFile(agent);
    const rel = `l2/${agent}/skill/README.md`;
    if (!existsSync(file)) {
      missing.push(`${agent} has no ${rel}`);
      continue;
    }
    const text = readFileSync(file, 'utf8');
    const have = new Set<string>();
    for (const line of text.split('\n')) {
      const match = /^## ([1-4])\. /.exec(line);
      if (match) have.add(match[1]);
    }
    for (const n of ['1', '2', '3', '4']) {
      if (!have.has(n)) missing.push(`${agent} ${rel} is missing section ${n}`);
    }
  }
  return missing;
}

function agentsOutsideLists(): string[] {
  const listed = new Set<string>([...AGENTS, ...BENCHES]);
  const outside: string[] = [];
  for (const name of readdirSync(L2_ROOT)) {
    if (!name.startsWith('agent')) continue;
    const full = join(L2_ROOT, name);
    if (!statSync(full).isDirectory()) continue;
    if (!listed.has(name)) outside.push(`${name} is not in the skill list or the bench list`);
  }
  return outside.sort();
}

function backtickPaths(text: string): string[] {
  const found: string[] = [];
  const re = /`([^`\n]+)`/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const raw = match[1].trim();
    if (PATH_PREFIXES.some((prefix) => raw.startsWith(prefix))) found.push(raw);
  }
  return found;
}

function missingCitedPaths(): string[] {
  const missing: string[] = [];
  for (const agent of AGENTS) {
    const file = skillFile(agent);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    for (const cited of backtickPaths(text)) {
      if (!existsSync(join(L2_ROOT, agent, cited))) {
        missing.push(`${agent} cites missing ${cited}`);
      }
    }
  }
  return missing;
}

function childDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => !skipDir(name) && name !== 'fixtures' && statSync(join(dir, name)).isDirectory())
    .sort();
}

function stepFolders(agent: string): string[] {
  const root = join(L2_ROOT, agent);
  const folders = childDirs(join(root, 'steps')).map((name) => `steps/${name}`);
  if (agent === 'agentDefsL1') {
    for (const name of childDirs(join(root, 'steps', 'stages'))) folders.push(`steps/stages/${name}`);
  }
  if (agent === 'agentMaterializeL1') {
    for (const name of childDirs(join(root, 'hexagonal', 'steps'))) folders.push(`hexagonal/steps/${name}`);
  }
  return folders;
}

function skillCites(text: string, folder: string): boolean {
  let from = 0;
  while (from < text.length) {
    const i = text.indexOf(folder, from);
    if (i < 0) return false;
    const after = text[i + folder.length] ?? '';
    if (!/[A-Za-z0-9_]/.test(after)) return true;
    from = i + 1;
  }
  return false;
}

function uncitedStepFolders(): string[] {
  const missing: string[] = [];
  for (const agent of AGENTS) {
    const file = skillFile(agent);
    const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
    for (const folder of stepFolders(agent)) {
      if (!skillCites(text, folder)) missing.push(`${agent} does not cite ${folder}`);
    }
  }
  return missing;
}

test('each listed L1 agent has skill/README.md with sections 1 to 4', () => {
  const missing = missingSections();
  assert.deepEqual(missing, [], missing.join('\n'));
});

test('every l2/agent* is listed or a bench', () => {
  const outside = agentsOutsideLists();
  assert.deepEqual(outside, [], outside.join('\n'));
});

test('no production l2 .ts reads the skill folder', () => {
  const hits = findSkillReads();
  assert.deepEqual(hits, [], hits.join('\n'));
});

test('backtick paths in each skill exist in that agent folder', () => {
  const missing = missingCitedPaths();
  assert.deepEqual(missing, [], missing.join('\n'));
});

test('each agent skill cites its step folders', () => {
  const missing = uncitedStepFolders();
  assert.deepEqual(missing, [], missing.join('\n'));
});
