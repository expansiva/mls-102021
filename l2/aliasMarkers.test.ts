/// <mls fileReference="_102021_/l2/aliasMarkers.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { DEFS_FANOUT_CONTENT, defsAgentInteraction } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { m12AgentInteraction } from '/_102021_/l2/agentMaterializeL1/helpers/m12Alias.js';
import { p1AgentInteraction } from '/_102021_/l2/agentPlannerL1/helpers/p1Alias.js';

const L2 = dirname(fileURLToPath(import.meta.url));
const THIS_FILE = fileURLToPath(import.meta.url);

/** Seed of collab-llm plus reasoning and agent. cost is absent on purpose. */
const ALIASES = new Set([
  'claude', 'code', 'code2', 'codeflash', 'codeflash3', 'codegrok', 'codeinstruct', 'codereasoning',
  'decision', 'deepseekchat', 'deepseekreasoner', 'geminiChat', 'geminiChat3', 'imageGemini', 'imageGemini3',
  'imageGptImage1', 'mini', 'minireasoning', 'nano', 'textEmbedding3Large', 'textEmbedding3Small', 'translate',
  'reasoning', 'agent',
]);

/** collab-llm proxy.ts accepted efforts. */
const EFFORTS = new Set(['max', 'xhigh', 'high', 'medium', 'low', 'minimal', 'none']);

const MODEL_TYPE = /<!--\s*modelType:\s*([A-Za-z0-9_]+)\s*-->/gu;
const EFFORT = /<!--\s*reasoningEffort:\s*([A-Za-z0-9_]+)\s*-->/gu;
const FORBIDDEN = 'reasoning_high';

/** Steps planted by a hook: the host runs their prompt through `prompt_ready` (or never calls a model). */
const WAITS_FOR_PROMPT = /status:[^,]*['"](?:waiting_human_input|waiting_dependency|failed)['"]/u;

const INTERACTION_BUILDERS: Record<string, () => { input: Array<{ type: string; content: string }> }> = {
  m12AgentInteraction,
  defsAgentInteraction,
  p1AgentInteraction,
};

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'obj' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

function isTestOrFixture(path: string): boolean {
  const rel = relative(L2, path);
  return rel.endsWith('.test.ts') || rel.split('/').some(part => part === 'fixture' || part === 'fixtures');
}

function markerIn(value: unknown): boolean {
  return typeof value === 'string' && /<!--\s*modelType:\s*\S+\s*-->/u.test(value);
}

function interactionHasMarker(interaction: { input?: Array<{ content?: string }> } | null): boolean {
  return Boolean(interaction?.input?.some(item => markerIn(item.content)));
}

/** Object literal that contains the `type: 'agent'` at `index`. */
function objectAround(source: string, index: number): string | null {
  let start = -1;
  let depth = 0;
  let quote: "'" | '"' | '`' | null = null;
  for (let i = index; i >= 0; i -= 1) {
    const ch = source[i];
    if (quote) {
      if (ch === quote && source[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '}') depth += 1;
    else if (ch === '{') {
      if (depth === 0) { start = i; break; }
      depth -= 1;
    }
  }
  if (start < 0) return null;
  depth = 0;
  quote = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === quote && source[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

function lineOf(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (source[i] === '\n') line += 1;
  return line;
}

function agentSites(source: string): Array<{ line: number; object: string }> {
  const sites: Array<{ line: number; object: string }> = [];
  const re = /type:\s*['"]agent['"]/gu;
  for (const match of source.matchAll(re)) {
    const index = match.index ?? 0;
    const object = objectAround(source, index);
    if (!object) sites.push({ line: lineOf(source, index), object: '' });
    else sites.push({ line: lineOf(source, index), object });
  }
  return sites;
}

function checkAgentObject(rel: string, line: number, object: string): string | null {
  if (!object) return `${rel}:${line} agent step literal is not an object`;
  const interaction = /interaction\s*:/u.exec(object);
  if (!interaction) return `${rel}:${line} agent step has no interaction`;
  const after = object.slice(interaction.index + interaction[0].length).trimStart();
  if (after.startsWith('null')) {
    // collab-messages tasks.ts:493 (continueBeforePrompt) refuses a waiting step whose interaction is set. The alias of such a step
    // comes from the `prompt_ready` systemPrompt, which the require*SystemPrompt helpers check. A step that goes straight to the host must carry the marker.
    if (WAITS_FOR_PROMPT.test(object)) return null;
    return `${rel}:${line} agent step has interaction: null and does not wait for a prompt_ready`;
  }
  if (WAITS_FOR_PROMPT.test(object)) return `${rel}:${line} a step that waits for prompt_ready must have interaction: null (collab-messages tasks.ts:493 answers HTTP 409 otherwise)`;
  if (markerIn(object)) return null;
  const call = /^([A-Za-z_][A-Za-z0-9_]*)\s*\(/u.exec(after);
  if (call) {
    const build = INTERACTION_BUILDERS[call[1]];
    if (!build) return `${rel}:${line} agent step calls ${call[1]}, which this test does not run`;
    if (!interactionHasMarker(build())) return `${rel}:${line} ${call[1]}() has no modelType marker`;
    return null;
  }
  if (after.startsWith('{') && object.includes('DEFS_FANOUT_CONTENT')) {
    if (!markerIn(DEFS_FANOUT_CONTENT)) return `${rel}:${line} DEFS_FANOUT_CONTENT has no modelType marker`;
    return null;
  }
  return `${rel}:${line} agent step interaction has no readable modelType marker`;
}

/** Addenda: `promptAddendum` (workflows45/context.ts) appends them to `workflows45/prompt.md`, which declares the alias. They are never a system prompt of their own. */
const PROMPT_ADDENDA = new Set([
  'agentMaterializeL1/steps/workflows45/promptFunction.md',
  'agentMaterializeL1/steps/workflows45/promptSkeleton.md',
]);

test('promptStageEndpoint declares reasoning with high effort', () => {
  const text = readFileSync(join(L2, 'agentDefsL1/steps/stages/endpoints/promptStageEndpoint.md'), 'utf8');
  assert.match(text, /<!-- modelType: reasoning -->\n<!-- reasoningEffort: high -->\n<!-- x-tool-strict: true -->/u);
});

test('stage 4 prompts declare reasoning with high effort', () => {
  for (const name of ['promptStageBusinessCases.md', 'promptStageUsecaseBody.md']) {
    const text = readFileSync(join(L2, 'agentDefsL1/steps/stages/usecases', name), 'utf8');
    assert.match(text, /<!-- modelType: reasoning -->\n<!-- reasoningEffort: high -->\n<!-- x-tool-strict: true -->/u);
  }
});

test('prompt files declare an alias the host can resolve', () => {
  const prompts = walk(L2).filter(path => {
    const rel = relative(L2, path);
    return rel.startsWith('agent') && /(?:^|\/)prompt[^/]*\.md$/u.test(rel) && !PROMPT_ADDENDA.has(rel);
  });
  assert.ok(prompts.length > 0);
  const problems: string[] = [];
  for (const path of prompts) {
    const rel = relative(L2, path);
    const text = readFileSync(path, 'utf8');
    const aliases = [...text.matchAll(MODEL_TYPE)].map(match => match[1]);
    if (aliases.length === 0) problems.push(`${rel} has no modelType marker`);
    for (const alias of aliases) {
      if (!ALIASES.has(alias)) problems.push(`${rel} alias ${alias} is not in the host list`);
    }
    if (rel.startsWith('agentDefsL1/') && aliases.includes('reasoning')) {
      const lines = text.split('\n');
      for (let i = 0; i < lines.length; i += 1) {
        if (/<!--\s*modelType:\s*reasoning\s*-->/u.test(lines[i]) && lines[i + 1] !== '<!-- reasoningEffort: high -->') {
          problems.push(`${rel}:${i + 1} reasoning is not followed by reasoningEffort: high`);
        }
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('l2 has no reasoning_high and every reasoningEffort is accepted', () => {
  const problems: string[] = [];
  for (const path of walk(L2)) {
    if (!path.endsWith('.md') && !path.endsWith('.ts')) continue;
    if (path === THIS_FILE) continue;
    const rel = relative(L2, path);
    const text = readFileSync(path, 'utf8');
    if (text.includes(FORBIDDEN)) problems.push(`${rel} contains ${FORBIDDEN}`);
    for (const match of text.matchAll(EFFORT)) {
      if (!EFFORTS.has(match[1])) problems.push(`${rel} reasoningEffort ${match[1]} is not accepted`);
    }
  }
  assert.deepEqual(problems, []);
});

test('every production agent step carries a modelType marker', () => {
  const problems: string[] = [];
  let seen = 0;
  for (const path of walk(L2)) {
    if (!path.endsWith('.ts') || isTestOrFixture(path)) continue;
    const rel = relative(L2, path);
    const source = readFileSync(path, 'utf8');
    for (const site of agentSites(source)) {
      seen += 1;
      const problem = checkAgentObject(rel, site.line, site.object);
      if (problem) problems.push(problem);
    }
  }
  assert.ok(seen > 0, 'no agent step literals found');
  assert.deepEqual(problems, []);
  assert.equal(interactionHasMarker(defsAgentInteraction([], DEFS_FANOUT_CONTENT)), true);
});
