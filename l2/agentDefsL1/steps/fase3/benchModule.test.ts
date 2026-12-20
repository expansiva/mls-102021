/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/benchModule.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { readInventoryFromStor } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { DERIVED_NOT_A_READING, renderNeedsPackage } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
import { readDerivedDefTexts, readPorts } from '/_102021_/l2/agentDefsL1/steps/fase3/runFase3.js';
import { checkUsecase, usecaseFacts, type UsecaseFacts } from '/_102021_/l2/agentDefsL1/steps/fase3/usecases.js';
import type { DecisionNeed } from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';
import { renderL4Inventory } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { L1_DEFS_SCHEMA_VERSION, type L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

/** A library, not the fleet. The files are the disk the generator reads. */
const BENCH = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/stacksBench.json', import.meta.url)), 'utf8')) as {
  moduleName: string;
  project: number;
  routeId: string;
  files: Array<{ level: number; folder: string; shortName: string; extension: string; text: string }>;
};

const C1 = 'check 1: the rule rule-listed-without-text is not a source of this check; cite a rule of the module, or the L4 field whose description states the requirement (`<Entity>.<path>`); a platform rule is applied by the platform';
const C3 = 'a 409 is a version conflict and needs the version of the record in the input of the need; without it, drop the 409';
const C2 = 'dueCount is already computed by its derived def; drop the compute (if it is an output, only project it)';

interface Stored {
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

function install(withDerived: boolean): void {
  const files: Record<string, Stored> = {};
  const keyOf = (info: { project: number; level: number; folder: string; shortName: string; extension: string }) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  (globalThis as { mls: unknown }).mls = {
    actualProject: BENCH.project,
    events: { fireFileAction() {} },
    stor: { files, getKeyToFile: keyOf },
  };
  for (const row of BENCH.files) {
    if (!withDerived && row.shortName.endsWith('Derived')) continue;
    const file: Stored = {
      project: BENCH.project,
      level: row.level,
      folder: row.folder,
      shortName: row.shortName,
      extension: row.extension,
      status: 'changed',
      content: row.text,
      getValueInfo: async () => ({ content: file.content }),
      getContent: async () => file.content,
    };
    files[keyOf(file)] = file;
  }
}

const text = (type: string) => ({ type, required: true as const });
const need = (patch: Partial<DecisionNeed> & Pick<DecisionNeed, 'endpoint' | 'needId' | 'params' | 'wants' | 'writes'>): DecisionNeed => ({
  purpose: 'A loan.',
  rules: [],
  held: [],
  heldLeaves: [],
  ...patch,
});

function usecase(id: string, patch: Partial<L1UsecaseDef>): L1UsecaseDef {
  return {
    artifactType: 'l1Usecase',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    usecaseId: id,
    purpose: id,
    input: { title: text('string') },
    output: { 'volume.id': text('string') },
    actor: { from: 'input.actor' },
    reads: [],
    checks: [],
    computes: [],
    writes: [],
    events: [],
    authority: [],
    serves: [{ endpoint: 'loans.open', needId: 'open', args: { title: 'title' } }],
    ...patch,
  };
}

const changeNeed = need({
  endpoint: 'loans.change',
  needId: 'change',
  params: [{ name: 'title', type: 'string', from: 'input.title' }, { name: 'version', type: 'integer', from: 'input.version' }],
  wants: ['volume.id'],
  writes: true,
});
const openNeed = need({
  endpoint: 'loans.open',
  needId: 'open',
  params: [{ name: 'title', type: 'string', from: 'input.title' }],
  wants: ['volume.id'],
  writes: false,
});

void test('d1_477 s1kn: gates and the derived mark hold on a bench module that is not the fleet', async () => {
  install(true);
  const inventory = await readInventoryFromStor(BENCH.project, BENCH.moduleName);
  const derived = await readDerivedDefTexts(BENCH.project, BENCH.moduleName);
  const ports = await readPorts(BENCH.project, BENCH.moduleName);
  const picked = usecaseFacts(inventory, ports, derived);
  assert.deepEqual(picked.moduleRules, ['loanIsOpen']);
  assert.ok(picked.rules.includes('rule-listed-without-text'));
  assert.ok(picked.fields?.includes('Reader.details.identification.status'));
  assert.ok(picked.explained.includes('dueCount') && picked.explained.includes('shelfMark'));
  assert.equal(picked.explained.includes('lostNote'), false);

  const facts = (one: DecisionNeed): UsecaseFacts => ({ ...picked, needs: [one], priorServes: [] });
  const accepted: Array<[string, L1UsecaseDef, DecisionNeed]> = [
    ['ChangeLoan', usecase('ChangeLoan', {
      input: { title: text('string'), version: text('integer') },
      reads: [{ as: 'volume', entity: 'Volume', store: 'mdm', capability: 'read.byId', port: 'VolumePort', function: 'read_byId' }],
      writes: [{ entity: 'Volume', store: 'mdm', operation: 'update', fields: ['title'], port: 'VolumePort', function: 'update' }],
      checks: [
        { grant: 'lend', when: 'the volume is not visible to the actor argument', error: 404 },
        { when: 'the version read is not the version received', error: 409 },
      ],
      serves: [{ endpoint: 'loans.change', needId: 'change', args: { title: 'title', version: 'version' } }],
    }), changeNeed],
    ['RefuseClosedLoan', usecase('RefuseClosedLoan', {
      checks: [{ rule: 'loanIsOpen', when: 'the loan is already closed', error: 422 }],
    }), openNeed],
    ['RefuseInactiveReader', usecase('RefuseInactiveReader', {
      checks: [{ rule: 'Reader.details.identification.status', when: 'the reader is not active', error: 422 }],
    }), openNeed],
    ['StampTitle', usecase('StampTitle', {
      output: { 'volume.title': text('string') },
      computes: [{ field: 'title', rule: 'loanIsOpen', formula: 'The title the caller sent.' }],
      serves: [{ endpoint: 'loans.open', needId: 'open', args: { title: 'title' } }],
    }), { ...openNeed, wants: ['volume.title'] }],
    ['ShowDue', usecase('ShowDue', {
      output: { 'volume.dueCount': text('number') },
      computes: [{ field: 'dueCount', formula: 'The open loans, already on the record.' }],
      serves: [{ endpoint: 'loans.open', needId: 'open', args: { title: 'title' } }],
    }), { ...openNeed, wants: ['volume.dueCount'] }],
  ];
  for (const [name, def, one] of accepted) {
    assert.deepEqual(checkUsecase(facts(one), def), [], name);
  }

  const platform = usecase('CitePlatform', {
    checks: [{ rule: 'rule-listed-without-text', when: 'the platform owns this', error: 422 }],
  });
  assert.deepEqual(checkUsecase(facts(openNeed), platform), [C1]);

  const createConflict = usecase('CreateWithConflict', {
    checks: [{ when: 'the version read is not the version received', error: 409 }],
  });
  assert.deepEqual(checkUsecase(facts(openNeed), createConflict), [C3]);

  const offOutput = usecase('ComputeDueOffOutput', {
    computes: [{ field: 'dueCount', formula: 'Count the open loans again.' }],
  });
  assert.deepEqual(checkUsecase(facts(openNeed), offOutput), [C2]);

  const l4 = renderL4Inventory(inventory);
  const hex = '## Use cases in the hexagonal architecture\n- A use case is an application service.';
  const marked = renderNeedsPackage(inventory, BENCH.routeId, l4, ports, hex, derived);
  const line = (name: string) => marked.split('\n').find(item => item.startsWith(`- ${name}:`)) ?? '';
  assert.match(line('dueCount'), new RegExp(DERIVED_NOT_A_READING, 'u'));
  assert.equal(line('shelfMark').includes(DERIVED_NOT_A_READING), false);
  assert.equal(line('lostNote').includes(DERIVED_NOT_A_READING), false);
  assert.equal(line('title').includes(DERIVED_NOT_A_READING), false);

  install(false);
  const bareInventory = await readInventoryFromStor(BENCH.project, BENCH.moduleName);
  const barePorts = await readPorts(BENCH.project, BENCH.moduleName);
  const bareL4 = renderL4Inventory(bareInventory);
  const plain = renderNeedsPackage(bareInventory, BENCH.routeId, bareL4, barePorts, hex);
  assert.equal(renderNeedsPackage(bareInventory, BENCH.routeId, bareL4, barePorts, hex, []), plain);
  assert.equal(plain.includes(DERIVED_NOT_A_READING), false);
});
