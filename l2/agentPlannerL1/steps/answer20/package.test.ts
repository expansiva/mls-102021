/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/package.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { SESSION_ACTOR } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/portEmitter.js';
import {
  buildP1Package,
  loadP1PackageSources,
  p1Actions,
  type P1Action,
} from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

const PROJECT = 109999;
const MODULE = 'cityLibrary';

function defs(name: string, value: unknown): string {
  return `/// <mls fileReference="_109999_/l4/${MODULE}/${name}" enhancement="_blank"/>\n\nexport const artifact = ${JSON.stringify(value, null, 2)} as const;\n`;
}

/** The L4 of an invented module: every one of these goes whole to the model. */
const L4: Record<string, string> = {
  'module.defs.ts': defs('module.defs.ts', { moduleName: MODULE, sourcePrompt: 'the city library lends books to its members' }),
  'journeys/index.defs.ts': defs('journeys/index.defs.ts', { journeys: [{ journeyId: 'lendBook' }] }),
  'journeys/lendBook.defs.ts': defs('journeys/lendBook.defs.ts', {
    journeyId: 'lendBook',
    business: {
      goal: 'hand a copy to a member',
      steps: [
        { stepId: 'register', kind: 'act', title: 'Register the loan', description: 'The librarian records who takes the copy.' },
      ],
    },
  }),
  'ontology/index.defs.ts': defs('ontology/index.defs.ts', { entities: ['Loan', 'Reader'] }),
  'ontology/Loan.defs.ts': defs('ontology/Loan.defs.ts', {
    entityId: 'Loan',
    kind: 'entity',
    class: 'core',
    record: {
      fields: {
        id: { type: 'uuid', required: true, filledBy: 'system' },
        readerId: { type: 'record', to: ['Reader'], required: true, indexed: true },
        dueDate: { type: 'date', required: true, indexed: true },
        note: { type: 'string' },
        lateDays: { type: 'integer', derived: true },
      },
    },
    capabilities: {
      'read.byId': 'Reads one loan.',
      'locate.byColumn': 'Lists loans by reader.',
      'read.mdmRecord': 'Reads the reader of a loan.',
      'transaction': 'Lends and counts in one write.',
      'attach.document': 'Keeps the signed slip of a loan.',
      'cityLibrary.printSlip': 'Prints the slip of a loan.',
    },
  }),
  'ontology/Reader.defs.ts': defs('ontology/Reader.defs.ts', {
    entityId: 'Reader',
    kind: 'role',
    subtype: 'Person',
    source: '/_102034_/l4/ontology/mdm.defs.ts',
    record: {
      fields: {
        id: { type: 'uuid', required: true, filledBy: 'system' },
        details: {
          type: 'object',
          fields: { identification: { type: 'object', fields: { name: { type: 'string', required: true } } } },
        },
      },
    },
    capabilities: { 'locate.byName': 'Finds a reader by name.' },
  }),
  'rules.defs.ts': defs('rules.defs.ts', { rules: [{ ruleId: 'threeBooksAtMost', text: 'A reader holds three books at most.' }] }),
  'access.defs.ts': defs('access.defs.ts', { actors: [{ actorId: 'librarian' }] }),
  'workflows.defs.ts': defs('workflows.defs.ts', {
    processes: [{
      processId: 'lateReturn',
      tasks: [
        { taskId: 'markLate', kind: 'mechanical', description: 'Marks the loan as late.' },
        { taskId: 'callReader', kind: 'human', description: 'The librarian calls the reader.' },
        { taskId: 'draftNotice', kind: 'llm', description: 'Writes the notice.' },
        { taskId: 'pause', kind: 'wait', description: 'Waits a week.' },
        { taskId: 'weeklyCheck', kind: 'alert', description: 'Check the late list every week.' },
      ],
      functions: [
        { functionId: 'countLate', description: 'Counts the late loans of a reader.' },
        { functionId: 'takeBack', receives: 'kiosk.returnBook', description: 'Takes a book back from the kiosk.' },
      ],
    }],
  }),
  'integration.defs.ts': defs('integration.defs.ts', {
    inbound: [{ id: 'readerEnrolled', description: 'A school enrolled a reader.' }],
    outbound: [{ id: 'loanOpened', on: 'Loan.create', description: 'Publishes the loan.' }],
    connections: [
      { connectionId: 'kiosk', operationId: 'listLoans', direction: 'serve', effect: 'list', description: 'The kiosk lists loans.' },
      { connectionId: 'kiosk', operationId: 'returnBook', direction: 'serve', effect: 'update', description: 'The kiosk returns a book.' },
      { connectionId: 'mail', operationId: 'send', direction: 'call', description: 'Sends the notice.' },
    ],
  }),
};

/** In the stor, and not part of the L4 the model reads. */
const LEFT_OUT: Array<[folder: string, shortName: string, extension: string]> = [
  ['', 'improve', '.defs.ts'],
  ['pool/l1', 'note', '.defs.ts'],
  ['pool/l1/web', 'needs', '.json'],
  ['pipeline', 'draft', '.defs.ts'],
  ['pipeline', 'pipeline', '.json'],
  ['tobe/plan', 'module', '.defs.ts'],
  ['tobe/plan/ontology', 'Loan', '.defs.ts'],
  ['', 'tobe_backend', '.json'],
  ['', 'tobe_frontend', '.json'],
];

const FRONTEND = JSON.stringify({
  frontend: 'web',
  pages: [
    {
      pageId: 'loans', label: 'Loans desk', explain: { short: 'Where a book is lent.', more: 'Long help.' }, icon: 'book',
      actors: ['librarian'],
      shows: [{ entity: 'Loan', maintenance: 'CRUD', fields: ['Loan.dueDate'] }],
      does: [],
      contract: 'l2/cityLibrary/web/contracts/loans.defs.ts',
    },
    {
      pageId: 'shelves', label: 'Shelf map', explain: { short: 'Nothing to answer.', more: '' },
      actors: ['librarian'], shows: [], does: [],
    },
  ],
});

const RECEIVED: P1Action[] = [{
  answerId: 'web.loans.lend',
  actors: ['librarian'],
  kind: 'do',
  act: '',
  from: ['Loan.create'],
  steps: ['lendBook.register'],
  informs: [{ what: 'The reader', field: 'Loan.readerId', required: true }],
  order: [],
}];

function install(): void {
  const files: Record<string, unknown> = {};
  const keyOf = (info: { project: number; level: number; folder: string; shortName: string; extension: string }) =>
    `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  const seed = (folder: string, shortName: string, extension: string, content: string, status = 'changed') => {
    const file = {
      project: PROJECT, level: 4, folder: folder ? `${MODULE}/${folder}` : MODULE, shortName, extension, status,
      versionRef: '1', getValueInfo: async () => ({ content }), getContent: async () => content,
    };
    files[keyOf(file)] = file;
  };
  for (const [path, content] of Object.entries(L4)) {
    const parts = path.replace(/\.defs\.ts$/, '').split('/');
    const shortName = parts.pop() as string;
    seed(parts.join('/'), shortName, '.defs.ts', content);
  }
  for (const [folder, shortName, extension] of LEFT_OUT) {
    seed(folder, shortName, extension, `LEFT-OUT ${folder}/${shortName}${extension}`);
  }
  seed('journeys', 'oldJourney', '.defs.ts', 'LEFT-OUT deleted', 'deleted');
  (globalThis as unknown as Record<string, unknown>).mls = {
    actualProject: PROJECT,
    stor: { files, getKeyToFile: keyOf },
  };
}

async function packageOfModule(): Promise<string> {
  install();
  const sources = await loadP1PackageSources(MODULE);
  return buildP1Package({ ...sources, frontend: FRONTEND, actions: p1Actions(sources.files, RECEIVED) });
}

function section(text: string, name: string, next?: string): string {
  const start = text.indexOf(`\n## ${name}\n`);
  const end = next ? text.indexOf(`\n## ${next}\n`) : text.length;
  assert.ok(start >= 0 || text.startsWith(`## ${name}\n`), `missing section ${name}`);
  return text.slice(Math.max(start, 0), end);
}

void test('the package carries the whole L4, in order, and nothing from improve, pool, pipeline or tobe', async () => {
  const out = await packageOfModule();

  assert.match(out, /hand a copy to a member/);
  assert.match(out, /A reader holds three books at most\./);
  assert.match(out, /"sourcePrompt": "the city library lends books to its members"/);
  for (const content of Object.values(L4)) assert.ok(out.includes(content), 'an L4 file is not whole in the package');
  assert.doesNotMatch(out, /LEFT-OUT/);

  assert.deepEqual(
    [...out.matchAll(/^## (\S+)$/gmu)].map(match => match[1]),
    ['module', 'journeys', 'ontology', 'rules', 'access', 'workflows', 'integration', 'siblings', 'platform', 'screens', 'actions'],
  );
  // No registry: no module on the other side.
  assert.equal(section(out, 'siblings', 'platform').trim(), '## siblings\n\n(none)');
  assert.deepEqual(
    [...out.matchAll(/^### (\S+\.defs\.ts)$/gmu)].map(match => match[1]),
    [
      'module.defs.ts', 'journeys/index.defs.ts', 'journeys/lendBook.defs.ts',
      'ontology/Loan.defs.ts', 'ontology/Reader.defs.ts', 'ontology/index.defs.ts',
      'rules.defs.ts', 'access.defs.ts', 'workflows.defs.ts', 'integration.defs.ts',
    ],
  );
});

void test('a declared capability has sentence and signature; an undeclared one only its name', async () => {
  const platform = section(await packageOfModule(), 'platform', 'screens');

  assert.match(platform, /### Loan \(tdm\)\n- read\.byId\(id: string\) -> Row \| null: Reads one row/);
  // The signature is the one of the generated function: what it filters and orders by is named.
  assert.match(platform, /- locate\.byColumn\(where: \{ readerId\?: string; dueDate\?: string \}, orderBy\?: \{ field: "readerId" \| "dueDate"; direction: "asc" \| "desc" \}, limit\?: number = 20, offset\?: number\) -> .*: Lists rows filtered by equality on indexed columns/);
  // With no column that points at a master record, the catalog signature stays, and the mark says why.
  assert.match(platform, /- read\.mdmRecord\(field: MdmField\) -> MdmRecord: .* \[the L4 does not state: mdmFk\]/);
  // No signature anywhere: only name and sentence, never an empty one.
  assert.match(platform, /- attach\.document: Stores a photo/);
  assert.doesNotMatch(platform, /-> :|the L4 does not state: signature/);
  assert.match(platform, /- transaction \(no function: runtimeService\): /);
  assert.match(platform, /- cityLibrary\.printSlip \(no function: notInCatalog\): not in the platform catalog/);
  assert.match(platform, /### Reader \(mdm\)\n- locate\.byName\(name: string\) -> Row\[\]: Finds records whose name/);
  assert.doesNotMatch(platform, /could not be generated/);

  assert.ok(platform.includes(`- details: ${tdm.storage.details}`));
  assert.ok(platform.includes(`- indexes: ${tdm.storage.indexes}`));
  assert.equal(platform.split(tdm.storage.details).length, 2);

  const names = /^- tdm: (.*)$/mu.exec(platform)?.[1].split(', ') ?? [];
  assert.ok(names.includes('locate.byText'));
  assert.ok(!names.includes('read.byId'));
  assert.equal(platform.split('locate.byText').length, 2);
  assert.ok(!platform.includes(tdm.capabilities['locate.byText'].sentence));
  assert.match(platform, /^- mdm: .*locate\.byDocument/mu);
  assert.doesNotMatch(platform, /^- ddm:/mu);
});

void test('the platform says what the session gives a use case, in the shape the port emitter writes', async () => {
  const platform = section(await packageOfModule(), 'platform', 'screens');

  assert.ok(platform.includes(
    '### session\nWhat a use case knows of who is signed in. `mdmId` is null when the login is not linked to a person.'
    + ` Nothing else about the person comes.\n${SESSION_ACTOR}\n\n`,
  ));
  assert.equal(platform.split('### session').length, 2);
});

void test('only the screens with an action to answer go, with what they show', async () => {
  const out = await packageOfModule();
  const screens = JSON.parse(section(out, 'screens', 'actions').replace('\n## screens\n', '')) as unknown[];

  assert.deepEqual(screens, [{
    pageId: 'loans',
    label: 'Loans desk',
    explain: 'Where a book is lent.',
    actors: ['librarian'],
    shows: [{ entity: 'Loan', maintenance: 'CRUD', fields: ['Loan.dueDate'] }],
  }]);
  assert.doesNotMatch(out, /Shelf map/);
});

void test('what a screen shows of a pointed record goes with each of its two reading actions', async () => {
  // The loan points at the reader. The other action of the screen reads readers for something else.
  const shows = [
    { what: 'The open loans', entity: 'Loan', fields: ['Loan.dueDate', 'Loan.readerId'] },
    { what: 'Who holds each one', entity: 'Reader', fields: ['Reader.details.identification.name'] },
  ];
  const desk = { pageId: 'loans', label: 'Loans desk', explain: 'Where a book is lent.', actors: ['librarian'], shows };
  const page = { ...desk, explain: { short: desk.explain, more: '' }, does: [] };
  const frontend = JSON.stringify({ frontend: 'web', pages: [page] });
  const actions: P1Action[] = [
    see('openLoans', ['Loan.locate.byColumn']),
    see('readersWhoMayBorrow', ['Reader.locate.byName']),
  ];
  install();
  const sources = await loadP1PackageSources(MODULE);

  // Together, as in the first round, and each one alone, as when only one of them is asked again.
  for (const asked of [actions, [actions[0]], [actions[1]]]) {
    const out = buildP1Package({ ...sources, frontend, actions: asked });

    assert.deepEqual(JSON.parse(section(out, 'screens', 'actions').replace('\n## screens\n', '')), [desk]);
    const sent = JSON.parse(section(out, 'actions').replace('\n## actions\n', '')) as P1Action[];
    assert.deepEqual(sent.map(action => action.answerId), asked.map(action => action.answerId));
  }
});

void test('the actions are the received ones and the ones with no screen that the L4 asks for', async () => {
  const out = await packageOfModule();
  const actions = JSON.parse(section(out, 'actions').replace('\n## actions\n', '')) as P1Action[];

  const { act: _act, ...received } = RECEIVED[0];
  assert.deepEqual(actions[0], {
    ...received,
    steps: [{ place: 'journeys.lendBook.register', title: 'Register the loan', description: 'The librarian records who takes the copy.' }],
  });
  assert.deepEqual(actions.slice(1).map(action => [action.answerId, action.kind]), [
    ['arrival.readerEnrolled', 'do'],
    ['event.loanOpened', 'do'],
    ['arrival.kiosk.listLoans', 'see'],
    ['arrival.kiosk.returnBook', 'do'],
    ['process.lateReturn.markLate', 'do'],
    ['process.lateReturn.draftNotice', 'do'],
    ['process.lateReturn.weeklyCheck', 'do'],
    // A function is backend work too; the one that `receives` is already the arrival of the kiosk.
    ['process.lateReturn.countLate', 'do'],
  ]);
  assert.deepEqual(
    actions.filter(action => action.answerId.startsWith('process.')).map(action => action.from),
    [
      ['workflows.lateReturn.markLate'],
      ['workflows.lateReturn.draftNotice'],
      ['workflows.lateReturn.weeklyCheck'],
      ['workflows.lateReturn.countLate'],
    ],
  );
  for (const action of actions.slice(1)) assert.deepEqual(action.actors, []);
  assert.deepEqual(actions[2], {
    answerId: 'event.loanOpened', actors: [], kind: 'do', act: 'Publishes the loan.',
    from: ['integration.outbound.loanOpened'], steps: [], informs: [], order: [],
  });
});

function journey(journeyId: string, actorRef: string, stepIds: string[]): { path: string; text: string } {
  const steps = stepIds.map(stepId => ({ stepId, kind: 'act', title: `Title of ${stepId}`, description: `Text of ${stepId}.` }));
  const path = `journeys/${journeyId}.defs.ts`;
  return { path, text: defs(path, { journeyId, business: { actorRef, steps } }) };
}

function sentOf(out: string): Array<Record<string, unknown>> {
  return JSON.parse(section(out, 'actions').replace('\n## actions\n', '')) as Array<Record<string, unknown>>;
}

function stepText(ref: string): Record<string, string> {
  const stepId = ref.split('.')[1];
  return { place: `journeys.${ref}`, title: `Title of ${stepId}`, description: `Text of ${stepId}.` };
}

void test('a screen action reaches the model with the text of each of its steps, its detail and no act', async () => {
  install();
  const sources = await loadP1PackageSources(MODULE);
  const files = [...sources.files, journey('shelving', 'librarian', ['find', 'sort', 'keep'])];
  const steps = ['shelving.find', 'shelving.sort', 'shelving.keep'];
  const action = see('shelf', ['Loan.locate.byColumn'], { steps, detail: 'Brings the closed loans too.' });
  const [sent] = sentOf(buildP1Package({ ...sources, files, actions: [action], offers: false }));

  assert.deepEqual(sent.steps, steps.map(stepText));
  assert.equal(sent.detail, 'Brings the closed loans too.');
  assert.ok(!('act' in sent));
  assert.ok(!('expects' in sent));
});

void test('on one screen of two actors, each action arrives with the actor of its step and not with both', async () => {
  install();
  const sources = await loadP1PackageSources(MODULE);
  const files = [...sources.files, journey('clerkSettings', 'clerk', ['retire']), journey('keeperSettings', 'keeper', ['rename'])];
  const page = {
    pageId: 'settings', label: 'Settings', explain: { short: 'The base tables.', more: '' }, actors: ['clerk', 'keeper'], shows: [],
  };
  const actions = [
    see('retireLoan', ['Loan.update'], { kind: 'do', actors: ['clerk'], steps: ['clerkSettings.retire'] }),
    see('renameReader', ['Reader.update'], { kind: 'do', actors: ['keeper'], steps: ['keeperSettings.rename'] }),
  ];
  const frontend = JSON.stringify({ frontend: 'web', pages: [page] });
  const sent = sentOf(buildP1Package({ ...sources, files, frontend, actions }));

  assert.deepEqual(sent.map(item => [item.actors, item.steps]), [
    [['clerk'], [stepText('clerkSettings.retire')]],
    [['keeper'], [stepText('keeperSettings.rename')]],
  ]);
});

void test('a step that the L4 does not have is an error that names it', async () => {
  install();
  const sources = await loadP1PackageSources(MODULE);
  for (const step of ['lendBook.vanished', 'noJourney.register']) {
    assert.throws(
      () => buildP1Package({ ...sources, actions: [see('lost', ['Loan.read.byId'], { steps: [step] })] }),
      new RegExp(`step '${step.replace('.', '\\.')}' of action 'web\\.loans\\.lost' is not in the L4`),
    );
  }
});

void test('the screens follow the actions of the call, and a broken L4 file is not dropped in silence', async () => {
  install();
  const sources = await loadP1PackageSources(MODULE);
  const alone = buildP1Package({ ...sources, actions: p1Actions(sources.files, RECEIVED).slice(1, 2) });
  assert.match(section(alone, 'screens', 'actions'), /\[\]/);

  const broken = sources.files.map(file => (file.path === 'integration.defs.ts' ? { ...file, text: 'export const x = {' } : file));
  assert.throws(() => p1Actions(broken, RECEIVED), /cannot read integration\.defs\.ts: .+/);
});

void test('when the functions cannot be generated, the catalog signature stays and a line says why', async () => {
  install();
  const sources = await loadP1PackageSources(MODULE);
  // A table of the module in a family stages 1 and 2 do not take.
  const files = sources.files.map(file => (file.path === 'ontology/Loan.defs.ts'
    ? { ...file, text: file.text.replace('"class": "core"', '"class": "derived"') }
    : file));
  const warned: string[] = [];
  const warn = console.warn;
  console.warn = (message: string) => { warned.push(message); };
  try {
    const platform = section(buildP1Package({ ...sources, files, actions: RECEIVED }), 'platform', 'screens');
    assert.match(platform, /could not be generated, so the signatures below are the generic ones of the catalog\. Cause: buildStagePorts: Loan family is ddm/);
    assert.match(platform, /- locate\.byName\(name: string\) -> Row\[\]: /);
    assert.doesNotMatch(platform, /no function:/);
  } finally {
    console.warn = warn;
  }
  assert.match(warned[0], /catalog signatures for cityLibrary: buildStagePorts/);
});

/** A table with everything `unused` has to leave out, and a list function that takes no column. */
const COPY = defs('ontology/Copy.defs.ts', {
  entityId: 'Copy',
  kind: 'entity',
  class: 'core',
  record: {
    fields: {
      id: { type: 'uuid', required: true, indexed: true, derived: true },
      code: { type: 'string', required: true, indexed: true },
      shelf: { type: 'string', indexed: true },
      price: { type: 'money', indexed: true },
      out: { type: 'boolean', indexed: true, derived: true },
      loanId: { type: 'record', to: ['Loan'], indexed: true },
      details: { type: 'object', fields: { colour: { type: 'string', indexed: true } } },
    },
  },
  capabilities: {
    'read.byId': 'Reads one copy.',
    'locate.byColumn': 'Lists copies.',
    'locate.byText': 'Finds a copy by its code.',
    'listByForeignKey': 'Lists the copies of a loan.',
  },
});

const COPY_ACCESS = defs('access.defs.ts', {
  actors: [{ actorId: 'librarian' }, { actorId: 'manager' }],
  grants: [
    {
      grantId: 'lend', actorRef: 'librarian', entityRefs: ['Copy', 'Reader'],
      disclosure: { mode: 'fieldsOnly', deniedFields: ['Copy.price'] },
    },
    { grantId: 'keep', actorRef: 'manager', entityRefs: ['Copy'], disclosure: { mode: 'fullRecord' } },
  ],
});

function see(id: string, from: string[], extra: Partial<P1Action> = {}): P1Action {
  return { answerId: `web.loans.${id}`, actors: ['librarian'], kind: 'see', act: '', from, steps: [], informs: [], order: [], ...extra };
}

/** `unused` of each action, by the last part of its `answerId`; null when the key is not there. */
async function unusedOfActions(actions: P1Action[], change: (text: string) => string = text => text): Promise<Record<string, unknown>> {
  install();
  const sources = await loadP1PackageSources(MODULE);
  const files = [
    ...sources.files.filter(file => file.path !== 'access.defs.ts'),
    { path: 'access.defs.ts', text: COPY_ACCESS },
    { path: 'ontology/Copy.defs.ts', text: change(COPY) },
  ].map(file => (file.path === 'ontology/Reader.defs.ts'
    ? { ...file, text: file.text.replace('"locate.byName"', '"locate.byTag": "Finds readers of a group.",\n    "locate.byName"') }
    : file));
  const out = buildP1Package({ ...sources, files, actions });
  const sent = JSON.parse(section(out, 'actions').replace('\n## actions\n', '')) as Array<P1Action & { unused?: unknown }>;
  return Object.fromEntries(sent.map(action => [action.answerId.split('.').pop() as string, action.unused ?? null]));
}

void test('a reading list action is told what its function takes and it does not ask for', async () => {
  const shelf = { informs: [{ what: 'The shelf', field: 'Copy.shelf', required: false }] };
  const unused = await unusedOfActions([
    see('list', ['Copy.locate.byColumn'], shelf),
    see('manage', ['Copy.locate.byColumn'], { ...shelf, actors: ['manager'] }),
    see('both', ['Copy.locate.byColumn'], { ...shelf, actors: ['manager', 'librarian'] }),
  ]);

  // Not `id`, not calculated, not inside `details`; `price` is denied to the librarian.
  // `loanId` is a `record` field: it filters, and it does not order.
  assert.deepEqual(unused.list, {
    filters: ['Copy.code', 'Copy.loanId'],
    order: ['Copy.code', 'Copy.shelf'],
    search: true,
  });
  assert.deepEqual(unused.manage, {
    filters: ['Copy.code', 'Copy.price', 'Copy.loanId'],
    order: ['Copy.code', 'Copy.shelf', 'Copy.price'],
    search: true,
  });
  assert.deepEqual(unused.both, unused.list);
});

void test('an order the action already brings is not offered again', async () => {
  const unused = await unusedOfActions([
    see('sorted', ['Copy.locate.byColumn'], { order: ['Copy.shelf'] }),
  ]);

  assert.deepEqual(unused.sorted, {
    filters: ['Copy.code', 'Copy.shelf', 'Copy.loanId'],
    order: ['Copy.code'],
    search: true,
  });
});

void test('with nothing left, no generated function or no list, there is no unused', async () => {
  const unused = await unusedOfActions([
    see('search', ['Copy.locate.byText']),
    see('byLoan', ['Copy.listByForeignKey']),
    see('tagged', ['Reader.locate.byTag']),
    see('named', ['Reader.locate.byName']),
    see('open', ['Copy.read.byId']),
    see('undeclared', ['Reader.locate.byColumn']),
    see('write', ['Copy.locate.byColumn'], { kind: 'do' }),
  ]);

  assert.deepEqual(unused, {
    search: null,
    // No column to filter or order by; the text search of the entity is still not asked for.
    byLoan: { search: true },
    tagged: { search: true },
    named: null,
    open: null,
    undeclared: null,
    write: null,
  });

  const warn = console.warn;
  console.warn = () => {};
  try {
    const refused = await unusedOfActions([see('list', ['Copy.locate.byColumn'])],
      text => text.replace('"class": "core"', '"class": "derived"'));
    assert.deepEqual(refused, { list: null });
  } finally {
    console.warn = warn;
  }
});
