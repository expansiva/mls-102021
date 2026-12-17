/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/closeStage4.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { closeStage4, type CloseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/decide/closeStage4.js';
import { readEndpointRequests, type EndpointRequest4 } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { legacyEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/decide/fixtures/legacyEndpointFiles.js';
import { unitsFromDecisions, type KeptDecision } from '/_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.js';
import { buildUsecaseCatalog, catalogBuildOf, scopeContract, type MappedUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import type { StageUsecaseAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';
import { WRITE_STAGE_USECASE } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

const PROJECT = 102099;

test('a cmd served by two writing use cases is refused', () => {
  const request = req('desk.saveItem#write:Item', 'saveItem', 'cmd');
  const result = closeStage4([page([request])], [request], [
    unit('saveItem', { 'desk.saveItem#write:Item': { id: 'id' } }, true, true),
    unit('saveAgain', { 'desk.saveItem#write:Item': { id: 'id' } }, true, true),
  ]);
  assert.match(result.errors.join('\n'), /route saveItem: a cmd calls 2 writing use cases/u);
});

test('a cmd whose writing use case has no transaction is refused', () => {
  const request = req('desk.saveItem#write:Item', 'saveItem', 'cmd');
  const result = closeStage4([page([request])], [request], [
    unit('saveItem', { 'desk.saveItem#write:Item': { id: 'id' } }, true, false),
  ]);
  assert.match(result.errors.join('\n'), /route saveItem: saveItem writes without a transaction/u);
});

test('a request with no use case is refused', () => {
  const request = req('desk.listItems#list:Item', 'listItems', 'qry');
  const result = closeStage4([page([request])], [request], []);
  assert.match(result.errors.join('\n'), /request desk\.listItems#list:Item: has no use case/u);
});

test('a happy close writes one call per request with the parameter map', () => {
  const list = req('desk.listItems#list:Item', 'listItems', 'qry', ['id']);
  const save = req('desk.saveItem#write:Item', 'saveItem', 'cmd', ['id']);
  const result = closeStage4([page([list, save])], [list, save], [
    unit('showItems', { 'desk.listItems#list:Item': { q: 'query' } }, false, false),
    unit('saveItem', { 'desk.saveItem#write:Item': { id: 'itemId' } }, true, true),
  ]);
  assert.deepEqual(result.errors, []);
  const text = result.files[0]?.content ?? '';
  const written = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as {
    routes: Array<{ route: string; calls: Array<{ as: string; needId: string; usecase: { name: string; file: string }; args: Record<string, string>; want: string[] }> }>;
  };
  const calls = Object.fromEntries(written.routes.map(route => [route.route, route.calls]));
  assert.deepEqual(calls.listItems, [{
    as: 'listItems#list:Item', needId: 'desk.listItems#list:Item', usecase: { name: 'showItems', file: 'layer_2_application/usecases/showItems.defs.ts' }, args: { q: 'query' }, want: ['id'],
  }]);
  assert.deepEqual(calls.saveItem, [{
    as: 'saveItem#write:Item', needId: 'desk.saveItem#write:Item', usecase: { name: 'saveItem', file: 'layer_2_application/usecases/saveItem.defs.ts' }, args: { id: 'itemId' }, want: ['id'],
  }]);
});

test('d1_489 s5b: /stage 4 on the endpoint fixture closes with route calls and matching hashes', async () => {
  const host = installStudio();
  const moduleName = 'manutencaoFrota';
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../endpoints/fixtures/frota');
  const tree = readDefs(root);
  for (const file of tree) {
    const match = /^l([124])\/manutencaoFrota\/(?:(.+)\/)?([^/]+)\.defs\.ts$/u.exec(file.path);
    if (!match?.[1] || !match[3]) continue;
    seed(host.files, { project: PROJECT, level: Number(match[1]), folder: match[2] ? `${moduleName}/${match[2]}` : moduleName, shortName: match[3], extension: '.defs.ts' }, file.text);
  }
  const stage1 = tree.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = tree.filter(file => file.path.includes('/ports/'));
  const inventory = inventoryFromFiles(tree);
  const written = legacyEndpointFiles(moduleName, buildEndpointRequests(inventory, stage1, stage2), inventory.grants, stage1, stage2);
  const stage3Files: Array<{ path: string; sha256: string }> = [];
  for (const file of written) {
    const slash = file.path.lastIndexOf('/');
    seed(host.files, { project: PROJECT, level: 1, folder: `${moduleName}/${file.path.slice(0, slash)}`, shortName: file.path.slice(slash + 1, -'.defs.ts'.length), extension: '.defs.ts' }, file.content);
    stage3Files.push({ path: file.path, sha256: sha(file.content) });
  }
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/decide', shortName: 'promptStageDecide', extension: '.md' }, 'Decide.\n');
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/usecases', shortName: 'promptStageUsecase', extension: '.md' }, 'Write the body.\n');
  seed(host.files, { project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: moduleName,
    stages: [
      { n: 1, files: await Promise.all(stage1.map(async file => ({ path: file.path.replace(/^l1\/[^/]+\//u, ''), sha256: sha(file.text) }))), finishedAt: 't', complete: true },
      { n: 2, files: await Promise.all(stage2.map(async file => ({ path: file.path.replace(/^l1\/[^/]+\//u, ''), sha256: sha(file.text) }))), finishedAt: 't', complete: true },
      { n: 3, files: stage3Files, finishedAt: 't', unitsDone: [], complete: true },
    ],
  }, null, 2)}\n`);
  const requests = readEndpointRequests(written.map(file => ({ path: file.path, text: file.content })));
  const picked = soleScopeRule(requests);
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${moduleName} /stage 4`);
  const stageStep = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stageStep, 'stage 4 did not open');
  let prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stageStep.step as mls.msg.AIAgentStep, 1);
  let current = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const accepted: Array<{ key: string; kind: 'new'; usecase: string; calls: string[]; reason: string }> = [];
  let serial = 1;
  for (let guard = 0; guard < 40 && current?.step.planning?.planId === 'stage4-decide'; guard += 1) {
    const step = current.step as mls.msg.AIAgentStep;
    const job = JSON.parse(step.prompt || '{}') as { unit: string };
    const rows = requests.filter(item => item.entity === job.unit).map(item => ({
      key: item.key, kind: 'new' as const, usecase: `serveRequest${serial++}`, calls: [...item.mustCall], reason: 'One use case for this request.',
      ...scopeDeclaration(item, picked),
    }));
    accepted.push(...rows);
    await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), step, guard + 2);
    const done = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), tool(step, 'writeDecision', { decisions: rows }), guard + 3);
    const status = done.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    if (status?.status === 'failed') throw new Error(status.traceMsg || 'decision failed');
    current = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  }
  assert.equal(current?.step.planning?.planId, 'stage3-usecase');
  const catalog = buildUsecaseCatalog(inventory, stage1, stage2);
  const stored = catalogBuildOf(catalog);
  const units = unitsFromDecisions({
    moduleName: stored.moduleName,
    facts: stored.facts,
    grants: stored.grants,
    routes: catalog.routes,
    rules: catalog.rules,
    scopes: catalog.scopes,
    derivedRuleIds: [],
  }, requests, accepted as KeptDecision[]);
  let bodyGuard = 0;
  while (current?.step.planning?.planId === 'stage3-usecase' && bodyGuard < 80) {
    bodyGuard += 1;
    const step = current.step as mls.msg.AIAgentStep;
    const job = JSON.parse(step.prompt || '{}') as { unit: string };
    const unit = units.find(item => item.name === job.unit);
    assert.ok(unit, job.unit);
    await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), step, bodyGuard + 100);
    const done = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), tool(step, WRITE_STAGE_USECASE, bodyFor(unit, requests)), bodyGuard + 101);
    const status = done.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    if (status?.status === 'failed') throw new Error(`${job.unit}: ${status.traceMsg}`);
    current = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
    if (!current) assert.match(status?.traceMsg ?? '', /is closed/u);
  }
  assert.equal(current, undefined);
  const stages = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })].content) as {
    stages: Array<{ n: number; complete?: boolean; files: Array<{ path: string; sha256: string }> }>;
  };
  assert.equal(stages.stages.find(item => item.n === 4)?.complete, true);
  for (const stage of stages.stages) {
    for (const file of stage.files) {
      const stored = host.files[fileKey(locate(moduleName, file.path))];
      assert.equal(sha(stored?.content ?? ''), file.sha256, `stage ${stage.n} file changed: ${file.path}`);
    }
  }
  const page = host.files[fileKey({ project: PROJECT, level: 1, folder: `${moduleName}/layer_1_external/http_controllers`, shortName: 'inicio_motorista', extension: '.defs.ts' })].content;
  assert.match(page, /"calls": \[\s*\{/u);
  const report = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })].content) as { closed?: true | string[] };
  assert.ok(report.closed === true || (Array.isArray(report.closed) && report.closed.length > 0));
});

function bodyFor(unit: MappedUsecaseUnit, requests: readonly EndpointRequest4[]): StageUsecaseAnswer {
  const empty: StageUsecaseAnswer = {
    input: [], output: [], reads: [], writes: [], calls: [], checks: [], computes: [], errors: [], transaction: false, serves: [],
  };
  if (unit.artifactType === 'l1ScopeUsecase') {
    const contract = scopeContract(unit.entity ?? '');
    return {
      ...empty,
      input: contract.input.map(field => ({ ...field })),
      output: contract.output.map(field => ({ ...field })),
      computes: [
        { field: 'visible', from: 'default:visible', formula: 'Keep the records the grant allows.' },
        ...unit.rules.applies.map(ruleId => ({ field: 'visible', from: ruleId, formula: 'The scope applies the rule.' })),
      ],
    };
  }
  if (unit.artifactType !== 'l1Usecase') return empty;
  const served = requests.filter(item => (unit.serves ?? []).includes(item.key));
  const input: StageUsecaseAnswer['input'] = [];
  const serves = served.map(request => ({
    key: request.key,
    args: request.params.flatMap(param => {
      if (param.dest !== 'filter' && param.dest !== 'identity' && param.dest !== 'writeField') return [];
      const name = param.name.replace(/[^A-Za-z0-9_]/gu, '') || 'value';
      if (!input.some(field => field.name === name)) input.push({ name, type: 'string', required: true });
      return [{ param: param.name, input: name }];
    }),
  }));
  const calls = [
    ...unit.scopes.map(name => ({ usecase: name, args: ['records'] })),
    ...unit.rules.calls.map(name => ({ usecase: name, args: [] as string[] })),
  ];
  const checks = unit.rules.applies.map(code => ({ code, category: 'ruleViolation', when: 'The rule does not hold.' }));
  const errors = [
    ...unit.rules.applies.map(code => ({ code, category: 'ruleViolation', defaultTextEn: 'The rule does not hold.' })),
  ];
  const cited = new Set(unit.rules.applies);
  for (const request of served) {
    for (const code of request.rules) {
      if (cited.has(code) || unit.rules.calls.includes(code) || errors.some(error => error.code === code)) continue;
      errors.push({ code, category: 'unavailable', defaultTextEn: 'The use case refuses because a datum is missing.' });
      cited.add(code);
    }
  }
  return { ...empty, input, calls, checks, errors, serves };
}

function soleScopeRule(requests: EndpointRequest4[]): { ruleId: string; keys: ReadonlySet<string> } | null {
  const users = new Map<string, EndpointRequest4[]>();
  for (const item of requests) {
    for (const ruleId of item.rules) {
      const rows = users.get(ruleId) ?? [];
      rows.push(item);
      users.set(ruleId, rows);
    }
  }
  for (const [ruleId, rows] of users) {
    if (rows.length > 0 && rows.every(item => item.mustCall.length > 0)) return { ruleId, keys: new Set(rows.map(item => item.key)) };
  }
  return null;
}

function scopeDeclaration(item: EndpointRequest4, picked: { ruleId: string; keys: ReadonlySet<string> } | null): { scopeRules: string[]; scopeRulesNone: string } {
  if (item.mustCall.length === 0) return { scopeRules: [], scopeRulesNone: '' };
  if (picked && picked.keys.has(item.key)) return { scopeRules: [picked.ruleId], scopeRulesNone: '' };
  return { scopeRules: [], scopeRulesNone: 'no chosen rule is the data scope of the actor' };
}

function req(key: string, routeId: string, kind: 'qry' | 'cmd', wants: string[] = ['id']): EndpointRequest4 {
  return {
    key, routeId, kind, entity: 'Item', slice: kind === 'cmd' ? 'write' : 'list', wants, params: [], rules: [], candidateRules: [],
    computed: [], interpretations: [], gaps: [], mustCall: [], purpose: 'Serve the request.',
  };
}

function unit(name: string, serves: Record<string, Record<string, string>>, writes: boolean, transaction: boolean): CloseUnit {
  return {
    name,
    file: `layer_2_application/usecases/${name}.defs.ts`,
    writes: writes ? [{}] : [],
    transaction,
    serves: Object.entries(serves).map(([key, args]) => ({ key, args })),
  };
}

function page(requests: readonly EndpointRequest4[]): { path: string; text: string } {
  const routes = new Map<string, EndpointRequest4[]>();
  for (const request of requests) {
    const list = routes.get(request.routeId) ?? [];
    list.push(request);
    routes.set(request.routeId, list);
  }
  const body = {
    artifactType: 'l1Endpoint',
    page: 'desk',
    routes: [...routes.entries()].map(([routeId, rows]) => ({
      route: routeId, kind: rows[0]?.kind, status: 'needs', needs: rows.map(row => ({ needId: row.key })), calls: [],
    })),
  };
  return {
    path: 'layer_1_external/http_controllers/desk.defs.ts',
    text: `/// <mls fileReference="_102099_/l1/shelf/layer_1_external/http_controllers/desk.defs.ts" enhancement="_blank"/>\n\nexport const definition = ${JSON.stringify(body, null, 2)} as const;\n`,
  };
}

function sha(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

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

function locate(moduleName: string, rel: string): { project: number; level: number; folder: string; shortName: string; extension: string } {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? '' : rel.slice(0, slash);
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  return { project: PROJECT, level: 1, folder: dir ? `${moduleName}/${dir}` : moduleName, shortName: base.slice(0, dot), extension: base.slice(dot) };
}

function blankFile(params: { project: number; level: number; folder: string; shortName: string; extension: string }): StoredFile {
  const file: StoredFile = { ...params, status: 'new', content: '', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
  return file;
}

function installStudio(): { files: Record<string, StoredFile> } {
  const files: Record<string, StoredFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    events: { fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: StoredFile) => {
        const file = blankFile(params);
        files[fileKey(file)] = file;
        return file;
      },
      localStor: { setContent: async (file: StoredFile, value: { content?: string | null }) => { file.content = value.content || ''; file.status = 'changed'; return true; } },
    },
  };
  return { files };
}

function seed(files: Record<string, StoredFile>, info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

function readDefs(root: string): DefsFile[] {
  const out: DefsFile[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) { walk(full); continue; }
      if (!name.endsWith('.defs.ts') && !name.endsWith('.json')) continue;
      out.push({ path: path.relative(root, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
}

function context(): mls.msg.ExecutionContext {
  const root: mls.msg.AIAgentStep = {
    type: 'agent', stepId: 1, interaction: null, stepTitle: 'defs', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  return {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '', senderId: 'u' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
}

function parentOf(ctx: mls.msg.ExecutionContext): mls.msg.AIAgentStep {
  return ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
}

function tool(step: mls.msg.AIAgentStep, name: string, args: unknown): mls.msg.AIAgentStep {
  return { ...step, interaction: { model: 'test-model', cost: 0.01, payload: [{ function: { name, arguments: args } }] } } as mls.msg.AIAgentStep;
}
