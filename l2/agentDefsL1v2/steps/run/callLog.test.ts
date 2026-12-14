/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/run/callLog.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { publishModule } from '/_102021_/l2/agentDefsL1v2/steps/publish/runPublish.js';
import { answeredCall, publishedMessage, readCallLog, recordModelCall, resetCallLog } from '/_102021_/l2/agentDefsL1v2/steps/run/callLog.js';

const AGENT = fileURLToPath(new URL('../..', import.meta.url));
const PROJECT = 102047;
const MODULE = 'mod';

const PRIMARY = "provider: deepseek model:deepseek-v4-pro alias:reasoning user:'ask' inputTokens:10 outputTokens:20 cost:$0.1391 llmTime: 00:05:26.525";
const RESERVE = "provider: openai model:gpt-6.2-sol alias:reasoning user:'ask' inputTokens:10 outputTokens:20 cost:$0.0804 llmTime: 00:00:33.000";
const FALLBACK = "provider: deepseek model:deepseek-v4-pro alias:reasoning stage:primary ERROR(FALLBACK_HTTP_402) cost:$0.0000 llmTime: 00:00:01.000";

interface StoredFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

function fileKey(info: { project: number; level: number; folder: string; shortName: string; extension: string }): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function installStudio(): void {
  const files: Record<string, StoredFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: StoredFile) => {
        const file: StoredFile = {
          ...params,
          status: 'new',
          content: '',
          getValueInfo: async () => ({ content: file.content }),
          getContent: async () => file.content,
        };
        files[fileKey(file)] = file;
        return file;
      },
      localStor: {
        setContent: async (file: StoredFile, value: { content?: string | null }) => {
          file.content = value.content || '';
          return true;
        },
      },
    },
  };
}

function step(plan: string, trace: string[], prompt: Record<string, unknown>): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 7,
    interaction: { input: [], cost: 0, trace, payload: null },
    stepTitle: plan,
    status: 'waiting_after_prompt',
    nextSteps: [],
    agentName: 'agentDefsL1v2',
    prompt: JSON.stringify({ run: true, project: PROJECT, moduleName: MODULE, ...prompt }),
    rags: [],
    planning: { planId: plan, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

test('a primary error followed by the reserve model is a fallback, with the reserve cost', () => {
  const call = answeredCall([FALLBACK, RESERVE]);
  assert.equal(call?.fallback, true);
  assert.equal(call?.model, 'gpt-6.2-sol');
  assert.equal(call?.provider, 'openai');
  assert.equal(call?.alias, 'reasoning');
  assert.equal(call?.cost, 0.0804);
  assert.equal(call?.seconds, 33);
  assert.equal(publishedMessage(MODULE, 1), `Published ${MODULE}. Fallbacks: 1.`);
});

test('a trace with no error is not a fallback', () => {
  const call = answeredCall([PRIMARY]);
  assert.equal(call?.fallback, false);
  assert.equal(call?.model, 'deepseek-v4-pro');
  assert.equal(call?.cost, 0.1391);
  assert.equal(call?.seconds, 5 * 60 + 26.525);
  assert.equal(publishedMessage(MODULE, 0), `Published ${MODULE}.`);
});

test('the report keeps the calls of the round and counts fallbacks', async () => {
  installStudio();
  await resetCallLog(PROJECT, MODULE);
  await recordModelCall(PROJECT, MODULE, step('route', [FALLBACK, RESERVE], { routeId: 'mod.page.one' }));
  await recordModelCall(PROJECT, MODULE, step('blind', [PRIMARY], { pageId: 'page' }));
  const stored = await readCallLog(PROJECT, MODULE);
  assert.equal(stored.length, 2);
  assert.equal(stored[0]?.route, 'mod.page.one');
  assert.equal(stored[0]?.fallback, true);
  assert.equal(stored[1]?.page, 'page');
  assert.equal(stored[1]?.fallback, false);
  const report = await publishModule(PROJECT, MODULE, []);
  assert.equal(report.fallbacks, 1);
  assert.equal(report.calls.length, 2);
  assert.equal(report.calls[0]?.model, 'gpt-6.2-sol');
  const again = await readCallLog(PROJECT, MODULE);
  assert.equal(again.length, 2);
  await resetCallLog(PROJECT, MODULE);
  assert.deepEqual(await readCallLog(PROJECT, MODULE), []);
});

test('every agent prompt names an accepted modelType on the first line', () => {
  const skill = readFileSync('/Volumes/WagnerSSD1/collab/mls-base/skills/modelTypes.md', 'utf8');
  const accepted = new Set<string>();
  const union = skill.match(/type ModelType =\s*([^;]+);/u);
  for (const match of union?.[1]?.matchAll(/"([^"]+)"/gu) ?? []) accepted.add(match[1] ?? '');
  const aliases = skill.split('## Accepted aliases')[1]?.split(/\n## /u)[0] ?? '';
  for (const match of aliases.matchAll(/`([^`]+)`/gu)) accepted.add(match[1] ?? '');
  for (const match of skill.matchAll(/^## Alias `([^`]+)`/gmu)) accepted.add(match[1] ?? '');
  accepted.delete('');
  assert.ok(accepted.has('reasoning'));
  assert.ok(accepted.has('reasoning_high'));
  const prompts = readdirSync(path.join(AGENT, 'steps'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => path.join(AGENT, 'steps', entry.name, 'prompt.md'))
    .filter(file => {
      try {
        readFileSync(file);
        return true;
      } catch {
        return false;
      }
    });
  assert.ok(prompts.length >= 2);
  for (const file of prompts) {
    const first = readFileSync(file, 'utf8').split('\n')[0] ?? '';
    const mark = first.match(/^<!-- modelType:\s*([A-Za-z0-9_]+)\s*-->$/u);
    assert.ok(mark, `${file} first line: ${first}`);
    assert.ok(accepted.has(mark?.[1] ?? ''), `${file} uses ${mark?.[1]}, accepted: ${[...accepted].join(', ')}`);
  }
});
