/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/integration.test.ts" enhancement="_blank"/>

/** The `siblings` section, with invented modules read from a fake stor. No model. */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildP1Package,
  loadP1PackageSources,
  p1Actions,
} from '/_102021_/l2/agentPlannerL1/steps/answer20/package.js';

const PROJECT = 109999;
const MODULE = 'cityLibrary';
const V3 = '2026-09-17-ns5-ontology-v3.1';

function defs(value: unknown): string {
  return `export const artifact = ${JSON.stringify(value, null, 2)} as const;\n`;
}

function entity(entityId: string, fields: Record<string, unknown>): string {
  return defs({ schemaVersion: V3, entityId, kind: 'entity', class: 'core', record: { fields }, capabilities: {} });
}

/** The library receives from the school and the gym, and the school and the kiosk receive its events. */
const OWN = {
  'ontology/index.defs.ts': defs({ entities: ['Membership', 'Loan'] }),
  'ontology/Membership.defs.ts': entity('Membership', {
    id: { type: 'uuid', required: true, derived: true },
    readerName: { type: 'string', required: true },
    since: { type: 'date', required: true },
    card: { type: 'string', required: true },
    shelf: { type: 'string', required: true },
    channel: { type: 'string', required: true },
    branch: { type: 'string', required: true },
    fee: { type: 'money', required: true },
  }),
  'ontology/Loan.defs.ts': entity('Loan', {
    id: { type: 'uuid', required: true, derived: true },
    dueDate: { type: 'date', required: true },
    details: { type: 'object', fields: { lateDays: { type: 'integer', derived: true }, note: { type: 'text' } } },
  }),
};

const INTEGRATION = defs({
  inbound: [
    {
      id: 'pupilEnrolled', kind: 'event', from: 'schoolOffice', description: 'A pupil becomes a member.',
      entityEffects: [{ entityId: 'Membership', effects: ['create'] }],
      maps: [
        { field: 'Membership.readerName', from: 'Pupil.fullName' },
        { field: 'Membership.since', from: 'Pupil.enrolledOn' },
        { field: 'Membership.card', from: 'Pupil.oldCode' },
        { field: 'Membership.shelf', from: '', whenMissing: { kind: 'fixed', how: 'the children shelf' } },
        { field: 'Membership.channel', from: '' },
        { field: 'Membership.fee', from: '' },
      ],
    },
    { id: 'athleteJoined', kind: 'event', from: 'townGym', description: 'An athlete joins.', entityEffects: [{ entityId: 'Membership', effects: ['create'] }] },
    { id: 'swimmerJoined', kind: 'event', from: 'townPool', description: 'A swimmer joins.' },
    { id: 'guestSigned', kind: 'event', from: 'farHostel', description: 'A guest signs.' },
  ],
  outbound: [
    { id: 'loanOpened', kind: 'event', on: 'Loan.create', description: 'Publishes the loan.', carries: ['Loan.dueDate', 'Loan.details.lateDays'] },
    { id: 'loanClosed', kind: 'event', on: 'Loan.close', description: 'Nobody receives it.' },
  ],
});

const SIBLINGS: Record<string, Record<string, string>> = {
  schoolOffice: {
    'ontology/index.defs.ts': defs({ entities: ['Pupil', 'Classroom'] }),
    'ontology/Pupil.defs.ts': entity('Pupil', {
      id: { type: 'uuid', required: true, derived: true },
      fullName: { type: 'string', derived: true },
      enrolledOn: { type: 'date', required: true },
      totals: { type: 'object', derived: true, fields: { absences: { type: 'integer' } } },
    }),
    'ontology/Classroom.defs.ts': entity('Classroom', { teacherSecret: { type: 'string' } }),
    'integration.defs.ts': defs({
      outbound: [{ id: 'pupilEnrolled', kind: 'event', on: 'Pupil.create', description: 'Publishes the pupil.' }],
      inbound: [{
        id: 'bookLent', kind: 'event', from: MODULE, event: 'loanOpened', description: 'The school notes the loan.',
        maps: [
          { field: 'Note.due', from: 'Loan.dueDate' },
          { field: 'Note.late', from: 'Loan.details.lateDays' },
          { field: 'Note.text', from: 'Loan.details.note' },
          { field: 'Note.class', from: '' },
        ],
      }],
    }),
  },
  townGym: {
    'ontology/index.defs.ts': defs({ entities: [] }),
    'integration.defs.ts': defs({ outbound: [] }),
  },
  /** Registered, with no L4 yet. */
  townPool: {},
  cityKiosk: {
    'ontology/index.defs.ts': defs({ entities: [] }),
    'integration.defs.ts': defs({ inbound: [{ id: 'loanSeen', kind: 'event', from: MODULE, event: 'loanOpened', description: 'The kiosk shows it.' }] }),
  },
};

function install(own: Record<string, string>): void {
  const files: Record<string, unknown> = {};
  const keyOf = (info: { project: number; level: number; folder: string; shortName: string; extension: string }) =>
    `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
  const seed = (level: number, path: string, content: string) => {
    const parts = path.split('/');
    const name = parts.pop() as string;
    const dot = name.indexOf('.');
    const file = {
      project: PROJECT, level, folder: parts.join('/'), shortName: name.slice(0, dot), extension: name.slice(dot),
      status: 'changed', versionRef: '1', getValueInfo: async () => ({ content }), getContent: async () => content,
    };
    files[keyOf(file)] = file;
  };
  const registered = [MODULE, ...Object.keys(SIBLINGS)].map(moduleName => ({ moduleName, roles: [] }));
  seed(4, 'organization/registry.defs.ts', defs({ modules: registered }));
  for (const [path, content] of Object.entries(own)) seed(4, `${MODULE}/${path}`, content);
  for (const [moduleName, l4] of Object.entries(SIBLINGS)) {
    for (const [path, content] of Object.entries(l4)) seed(4, `${moduleName}/${path}`, content);
  }
  seed(1, `${MODULE}/pipeline/agentDefsL1/report.json`, JSON.stringify({
    arrivalValues: [{ consumes: 'schoolOffice.pupilEnrolled', field: 'Membership.fee', value: '0' }],
  }));
  (globalThis as unknown as Record<string, unknown>).mls = {
    actualProject: PROJECT,
    stor: { files, getKeyToFile: keyOf },
  };
}

async function siblingsOf(own: Record<string, string>): Promise<string> {
  install(own);
  const sources = await loadP1PackageSources(MODULE);
  const out = buildP1Package({ ...sources, actions: p1Actions(sources.files, []) });
  const start = out.indexOf('\n## siblings\n');
  const end = out.indexOf('\n## platform\n');
  assert.ok(start > out.indexOf('\n## integration\n') && end > start, 'siblings goes between integration and platform');
  return out.slice(start, end).replace('\n## siblings\n', '').trim();
}

function block(text: string, heading: string): string[] {
  const found = text.split(/\n\n(?=### )/u).find(part => part.startsWith(`### ${heading}`));
  assert.ok(found, `missing block ${heading}`);
  return found.split('\n').slice(1);
}

void test('an arrival says what the publisher carries and where each field it needs comes from', async () => {
  const text = await siblingsOf({ ...OWN, 'integration.defs.ts': INTEGRATION });

  assert.deepEqual(block(text, 'arrival.pupilEnrolled: event pupilEnrolled, published by schoolOffice'), [
    'The event carries (Pupil):',
    '- Pupil.id: uuid, derived',
    '- Pupil.fullName: string, derived',
    '- Pupil.enrolledOn: date',
    '- Pupil.totals.absences: integer, derived',
    'Fields this arrival needs:',
    // No row, a name the publisher no longer has, a row with `whenMissing` and two with nothing.
    // The report of the L1 fills `Membership.fee`: it is not read, the L4 alone decides.
    '- Membership.branch: notMapped, from ""',
    '- Membership.card: staleSource, from "Pupil.oldCode", published Pupil',
    '- Membership.channel: noSource, from ""',
    '- Membership.fee: noSource, from ""',
    '- Membership.readerName: ok, from "Pupil.fullName"',
    '- Membership.shelf: handled, from "", value "the children shelf"',
    '- Membership.since: ok, from "Pupil.enrolledOn"',
  ]);
  assert.equal(block(text, 'arrival.athleteJoined')[0], 'townGym does not publish this event.');
  assert.equal(block(text, 'arrival.swimmerJoined')[0], 'townPool has no L4 yet: what the event carries is not known.');
  assert.match(text, /^arrival\.guestSigned: farHostel is not a module of this project; what it sends is not known\.$/mu);
  // Only what is cited of the other side.
  assert.doesNotMatch(text, /Classroom|teacherSecret/);
});

void test('a published event says who receives it and what each one asks for', async () => {
  const text = await siblingsOf({ ...OWN, 'integration.defs.ts': INTEGRATION });

  assert.deepEqual(block(text, 'event.loanOpened'), [
    'Received by cityKiosk (its arrival loanSeen), which asks for:',
    '(no field)',
    'Received by schoolOffice (its arrival bookLent), which asks for:',
    '- Loan.dueDate: date -> Note.due',
    '- Loan.details.lateDays: integer, derived -> Note.late',
    '- Loan.details.note: text -> Note.text (not in what this event carries)',
  ]);
  assert.doesNotMatch(text, /event\.loanClosed/);
});

void test('a module with no integration says there is no other side', async () => {
  assert.equal(await siblingsOf(OWN), '(none)');
});
