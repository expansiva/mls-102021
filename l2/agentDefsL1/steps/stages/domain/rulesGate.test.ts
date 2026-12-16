/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/rulesGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import { buildDomain, type DomainEntityData, type DomainError } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import {
  applyRulesAnswer,
  buildRulesPackage,
  checkRulesAnswer,
  rulesToolSchema,
  type RulesAnswer,
} from '/_102021_/l2/agentDefsL1/steps/stages/domain/rulesGate.js';

function wrap(name: string, object: string): string {
  return `import type { Ns5Thing } from '/_102035_/l2/solution/types.js';\n\nexport const ${name} = ${object} as const;\n\nexport default ${name};\n`;
}

const MODULE = 'shelf';

const NOTE = wrap('shelfEntityNote', `{
  "entityId": "Note",
  "kind": "entity",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system", "derived": true, "title": "Identifier", "description": "System stamp" },
      "version": { "type": "integer", "required": true },
      "token": { "type": "string", "derived": true, "filledBy": "system", "title": "Token", "description": "System token" },
      "title": { "type": "string", "required": true, "description": "Only an active keeper stores a title." },
      "score": { "type": "number" },
      "badge": { "type": "string", "derived": true, "title": "Badge", "description": "Filled by the platform catalog" },
      "rank": { "type": "number", "derived": true, "title": "Rank", "description": "A number on the note" },
      "stamp": { "type": "string", "derived": true, "title": "Stamp", "description": "From the score" }
    }
  }
}`);

const RULES = wrap('shelfRules', `{
  "rules": {
    "scoreStaysInRange": "Score stays between the bounds.",
    "titleVisible": "A title the actor may see.",
    "stampFromScore": "The stamp is the score."
  }
}`);

function files() {
  return [
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: NOTE },
    { path: `l4/${MODULE}/rules.defs.ts`, text: RULES },
  ];
}

function accepted(): RulesAnswer {
  return {
    rules: [
      {
        rule: 'scoreStaysInRange',
        entity: 'Note',
        kind: 'validation',
        inputs: [{ name: 'score', type: 'number', from: 'Note.score' }],
        output: { type: 'boolean' },
        computation: 'Score stays between the bounds.',
        messageEn: 'Score is out of range.',
        sourceField: '',
        l4Quote: '',
        undefinedParts: [],
      },
      {
        rule: 'titleVisible',
        entity: 'Note',
        kind: 'visibility',
        inputs: [{ name: 'actor', type: 'actor', from: 'actor' }],
        output: { type: 'boolean' },
        computation: 'The actor may see the title.',
        messageEn: 'The note is not visible.',
        sourceField: '',
        l4Quote: '',
        undefinedParts: [],
      },
      {
        rule: 'stampFromScore',
        entity: 'Note',
        kind: 'computation',
        inputs: [{ name: 'score', type: 'number', from: 'Note.score' }],
        output: { type: 'string' },
        computation: 'The stamp is the score.',
        messageEn: '',
        sourceField: '',
        l4Quote: '',
        undefinedParts: [],
      },
    ],
    derived: [
      { field: 'Note.token', source: 'system', rule: '', l4Quote: '' },
      { field: 'Note.badge', source: 'platform', rule: '', l4Quote: 'platform catalog' },
      { field: 'Note.rank', source: 'unstatedByL4', rule: '', l4Quote: '' },
      { field: 'Note.stamp', source: 'rule', rule: 'stampFromScore', l4Quote: '' },
    ],
  };
}

void test('d1_480 s3b1: the tool schema lints', () => {
  assert.equal(lintToolSchema(JSON.stringify(rulesToolSchema)), null);
});

void test('d1_480 s3b1: the prompt names the model and forbids a guess', () => {
  const prompt = readFileSync(new URL('./promptDomain.md', import.meta.url), 'utf8');
  assert.match(prompt, /^<!-- modelType: reasoning_high -->/u);
  assert.match(prompt, /unstatedByL4/u);
  assert.match(prompt, /do not guess/iu);
  assert.equal(/shelf|todo\//u.test(prompt), false);
});

void test('d1_480 s5b: the prompt states the three rule kinds and keeps every L4 condition', () => {
  const prompt = readFileSync(new URL('./promptDomain.md', import.meta.url), 'utf8');
  assert.match(prompt, /validation[\s\S]*operation is refused when the rule fails/u);
  assert.match(prompt, /visibility[\s\S]*which records the actor sees or acts on[\s\S]*not found/u);
  assert.match(prompt, /computation[\s\S]*warning or a signal that does not block[\s\S]*boolean/u);
  assert.match(prompt, /Every condition in the L4 sentence appears in `computation`/u);
  assert.match(prompt, /Every datum that condition uses appears in `inputs`/u);
  assert.equal(/shelf|todo\//u.test(prompt), false);
});

void test('d1_480 s6a: the prompt allows a rule input when another rule calculates the value', () => {
  const prompt = readFileSync(new URL('./promptDomain.md', import.meta.url), 'utf8');
  assert.equal(prompt.includes('`rule:<name>` when a condition of this rule depends on a value that another rule calculates'), true);
  assert.match(prompt, /does not read itself, directly or through other rules/u);
  assert.equal(/shelf|todo\//u.test(prompt), false);
});

void test('d1_480 s8: the prompt lists an undefined part only when the L4 sentence names it', () => {
  const prompt = readFileSync(new URL('./promptDomain.md', import.meta.url), 'utf8');
  assert.equal(prompt.includes('When only part of a rule is defined by the L4, write the defined part in `computation` and list the undefined part in `undefinedParts`; do not drop the whole rule.'), true);
  assert.equal(prompt.includes('Report an undefined part only when the rule\'s own L4 sentence names a condition that nothing in the package defines.'), true);
  assert.equal(prompt.includes('Implementation details (ordering ties, empty cases, how the actor maps to a record) are not undefined parts'), true);
  assert.equal(/shelf|todo\//u.test(prompt), false);
});

void test('d1_480 s7a: the prompt skips a declared constraint and a restated rule', () => {
  const prompt = readFileSync(new URL('./promptDomain.md', import.meta.url), 'utf8');
  assert.equal(prompt.includes('A constraint the field structure already declares (enum, pattern, required, maxLength, min, max) is not a rule.'), true);
  assert.equal(prompt.includes('A description that restates a rule already in the rules list is not a new rule.'), true);
  assert.equal(prompt.includes('written by the system'), false);
  assert.equal(/shelf|todo\//u.test(prompt), false);
});

void test('d1_480 s5c: the prompt takes a rule from a field description and names it by that field', () => {
  const prompt = readFileSync(new URL('./promptDomain.md', import.meta.url), 'utf8');
  assert.match(prompt, /description of each field/u);
  assert.match(prompt, /requirement written in a field `description` is also a rule/u);
  assert.match(prompt, /rule name is the `sourceField` itself/u);
  assert.match(prompt, /Do not invent a name/u);
  assert.equal(/shelf|todo\//u.test(prompt), false);
});

void test('d1_480 s3b1: the package lists rules, fields and derived titles', () => {
  const text = buildRulesPackage(files());
  assert.match(text, /scoreStaysInRange: Score stays between the bounds/u);
  assert.match(text, /Note\.score type=number/u);
  assert.match(text, /# Field descriptions[\s\S]*Note\.title description="Only an active keeper stores a title\."/u);
  assert.match(text, /Note\.badge title="Badge"/u);
  assert.equal(text.includes('Note.id'), false);
  assert.equal(text.includes('Note.version'), false);
  assert.match(text, /Note\.token title="Token"/u);
});

void test('d1_480 s3b1: the gate accepts one row per L4 rule and one source per derived field', () => {
  assert.deepEqual(checkRulesAnswer(files(), accepted()), []);
});

void test('d1_480 s3b1: the gate refuses a missing rule and a repeated rule', () => {
  const missing = accepted();
  missing.rules = missing.rules.filter(line => line.rule !== 'titleVisible');
  assert.ok(checkRulesAnswer(files(), missing).some(error => error.includes('titleVisible is missing')));
  const repeated = accepted();
  repeated.rules.push({ ...repeated.rules[0] });
  assert.ok(checkRulesAnswer(files(), repeated).some(error => error.includes('more than once')));
});

void test('d1_480 s3b1: the gate refuses an unknown entity', () => {
  const answer = accepted();
  answer.rules[0].entity = 'Other';
  assert.ok(checkRulesAnswer(files(), answer).some(error => error.includes('Other does not exist')));
});

void test('d1_480 s3b1: the gate refuses a from that is not a field or actor', () => {
  const answer = accepted();
  answer.rules[0].inputs[0].from = 'Note.missing';
  assert.ok(checkRulesAnswer(files(), answer).some(error => error.includes('not a field or actor')));
});

void test('d1_480 s3b1: the gate refuses a derived field with no source', () => {
  const answer = accepted();
  answer.derived = answer.derived.filter(line => line.field !== 'Note.rank');
  assert.ok(checkRulesAnswer(files(), answer).some(error => error.includes('Note.rank has no source')));
});

void test('d1_480 s3b1: the gate refuses a rule source that is not a computation of that entity', () => {
  const answer = accepted();
  const rank = answer.derived.find(line => line.field === 'Note.rank');
  if (!rank) throw new Error('missing rank');
  rank.source = 'rule';
  rank.rule = 'scoreStaysInRange';
  assert.ok(checkRulesAnswer(files(), answer).some(error => error.includes('computation rule of Note')));
});

void test('d1_480 s3b1: the gate refuses platform and system without a literal quote, and accepts filledBy system without one', () => {
  const platform = accepted();
  const badge = platform.derived.find(line => line.field === 'Note.badge');
  if (!badge) throw new Error('missing badge');
  badge.l4Quote = 'not in the L4';
  assert.ok(checkRulesAnswer(files(), platform).some(error => error.includes('literal l4Quote')));
  const system = accepted();
  const asSystem = system.derived.find(line => line.field === 'Note.badge');
  if (!asSystem) throw new Error('missing badge');
  asSystem.source = 'system';
  asSystem.l4Quote = '';
  assert.ok(checkRulesAnswer(files(), system).some(error => error.includes('literal l4Quote')));
  assert.deepEqual(checkRulesAnswer(files(), accepted()), []);
});

void test('d1_480 s3b1: the gate refuses a computation with messageEn and a validation without it', () => {
  const computation = accepted();
  const stamp = computation.rules.find(line => line.rule === 'stampFromScore');
  if (!stamp) throw new Error('missing stamp');
  stamp.messageEn = 'unused';
  assert.ok(checkRulesAnswer(files(), computation).some(error => error.includes('messageEn must be empty')));
  const validation = accepted();
  validation.rules[0].messageEn = '';
  assert.ok(checkRulesAnswer(files(), validation).some(error => error.includes('needs messageEn')));
});

void test('d1_480 s5c: a rule from a field description is accepted and a fake quote is refused', () => {
  const answer = accepted();
  answer.rules.push({
    rule: 'Note.title',
    entity: 'Note',
    kind: 'validation',
    inputs: [{ name: 'title', type: 'string', from: 'Note.title' }],
    output: { type: 'boolean' },
    computation: 'Only an active keeper stores a title.',
    messageEn: 'The title needs an active keeper.',
    sourceField: 'Note.title',
    l4Quote: 'Only an active keeper stores a title.',
    undefinedParts: [],
  });
  assert.deepEqual(checkRulesAnswer(files(), answer), []);
  const written = buildDomain(102099, MODULE, files());
  const applied = applyRulesAnswer(written, answer, files());
  const note = definition(applied.files.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const data = note.data as DomainEntityData;
  assert.equal(data.rules.some(rule => rule.name === 'Note.title'), true);
  const errors = (definition(applied.files.find(file => file.path.endsWith('/errors.defs.ts'))?.content ?? '').data as { errors: DomainError[] }).errors;
  const error = errors.find(item => item.code === 'Note.title');
  assert.equal(error?.rule, 'Note.title');
  assert.equal(error?.defaultTextEn, 'The title needs an active keeper.');
  assert.equal(applied.files.map(file => file.content).join('\n').includes('l4Quote'), false);
  const fake = accepted();
  fake.rules.push({ ...answer.rules[answer.rules.length - 1], l4Quote: 'not in the description' });
  assert.ok(checkRulesAnswer(files(), fake).some(item => item.includes('literal l4Quote')));
});

void test('d1_480 s3b1: the gate refuses Portuguese outside l4Quote', () => {
  const answer = accepted();
  answer.rules[0].messageEn = 'Pontuação inválida.';
  assert.ok(checkRulesAnswer(files(), answer).some(error => error.includes('Portuguese')));
});

void test('d1_480 s3b1: apply writes rules and sources, drops l4Quote, and lists unstated', () => {
  const written = buildDomain(102099, MODULE, files());
  const quote = 'preenchido pela plataforma';
  const answer = accepted();
  const badge = answer.derived.find(line => line.field === 'Note.badge');
  if (!badge) throw new Error('missing badge');
  badge.l4Quote = quote;
  const noteText = NOTE.replace('Filled by the platform catalog', quote);
  const quotedFiles = [
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: noteText },
    { path: `l4/${MODULE}/rules.defs.ts`, text: RULES },
  ];
  assert.deepEqual(checkRulesAnswer(quotedFiles, answer), []);
  const applied = applyRulesAnswer(written, answer, files());
  const joined = applied.files.map(file => file.content).join('\n');
  assert.equal(joined.includes('l4Quote'), false);
  assert.equal(joined.includes(quote), false);
  assert.equal(/[áàâãéêíóôõúç]/iu.test(joined), false);
  assert.deepEqual(applied.forWagner, ['Note.rank']);
  const note = definition(applied.files.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const data = note.data as DomainEntityData;
  assert.equal(data.rules.length, 3);
  const byPath = new Map(data.fields.map(field => [field.path, field]));
  assert.equal(byPath.get('id')?.writtenBy, 'system');
  assert.equal(byPath.get('version')?.writtenBy, 'system');
  assert.equal(byPath.get('token')?.writtenBy, 'system');
  assert.equal(byPath.get('token')?.computedBy, undefined);
  assert.equal(byPath.get('badge')?.writtenBy, 'system');
  assert.equal(byPath.get('badge')?.computedBy, 'platform');
  assert.equal(byPath.get('rank')?.writtenBy, 'module');
  assert.equal(byPath.get('rank')?.computedBy, undefined);
  assert.equal(byPath.get('stamp')?.writtenBy, 'module');
  assert.equal(byPath.get('stamp')?.computedBy, 'stampFromScore');
  const errors = (definition(applied.files.find(file => file.path.endsWith('/errors.defs.ts'))?.content ?? '').data as { errors: DomainError[] }).errors;
  const byCode = new Map(errors.map(error => [error.code, error]));
  assert.equal(byCode.get('NOT_FOUND')?.defaultTextEn, 'Not found.');
  assert.equal(byCode.get('VERSION_CONFLICT')?.defaultTextEn, 'The record changed since it was read.');
  assert.equal(byCode.get('FORBIDDEN_ACTOR')?.defaultTextEn, 'The actor is not allowed.');
  assert.equal(byCode.get('scoreStaysInRange')?.category, 'ruleViolation');
  assert.equal(byCode.get('titleVisible')?.category, 'notFound');
  assert.equal(byCode.get('stampFromScore'), undefined);
  assert.equal(byCode.get('scoreStaysInRange')?.defaultTextEn, 'Score is out of range.');
  assert.equal(byCode.get('scoreStaysInRange')?.i18nKey, 'shelf.errors.scoreStaysInRange');
  const forged = accepted();
  forged.derived.push({ field: 'Note.id', source: 'unstatedByL4', rule: '', l4Quote: '' });
  forged.derived.push({ field: 'Note.version', source: 'unstatedByL4', rule: '', l4Quote: '' });
  const kept = applyRulesAnswer(written, forged, files());
  assert.deepEqual(kept.forWagner, ['Note.rank']);
  const keptNote = definition(kept.files.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const keptFields = new Map((keptNote.data as DomainEntityData).fields.map(field => [field.path, field]));
  assert.equal(keptFields.get('id')?.writtenBy, 'system');
  assert.equal(keptFields.get('version')?.writtenBy, 'system');
});

void test('d1_480 s6a: a rule may read a computation, and the gate refuses a missing rule and a cycle', () => {
  const rules = wrap('shelfRules', `{
    "rules": {
      "scoreStaysInRange": "Score stays between the bounds.",
      "titleVisible": "A title the actor may see.",
      "stampFromScore": "The stamp is the score.",
      "markFromStamp": "The mark follows the stamp."
    }
  }`);
  const sources = [
    { path: `l4/${MODULE}/ontology/Note.defs.ts`, text: NOTE },
    { path: `l4/${MODULE}/rules.defs.ts`, text: rules },
  ];
  const answer = accepted();
  answer.rules.push({
    rule: 'markFromStamp',
    entity: 'Note',
    kind: 'computation',
    inputs: [{ name: 'stamp', type: 'string', from: 'rule:stampFromScore' }],
    output: { type: 'string' },
    computation: 'The mark follows the stamp.',
    messageEn: '',
    sourceField: '',
    l4Quote: '',
    undefinedParts: [],
  });
  answer.rules[0].inputs.push({ name: 'mark', type: 'string', from: 'rule:markFromStamp' });
  assert.deepEqual(checkRulesAnswer(sources, answer), []);

  const missing = accepted();
  missing.rules[0].inputs[0].from = 'rule:notARule';
  assert.ok(checkRulesAnswer(files(), missing).some(error => error.includes('rule:notARule is not a rule of the module')));

  const notComputation = accepted();
  notComputation.rules[2].inputs.push({ name: 'range', type: 'boolean', from: 'rule:scoreStaysInRange' });
  assert.ok(checkRulesAnswer(files(), notComputation).some(error => error.includes('rule:scoreStaysInRange is not a computation')));

  const self = accepted();
  self.rules[2].inputs.push({ name: 'stamp', type: 'string', from: 'rule:stampFromScore' });
  assert.ok(checkRulesAnswer(files(), self).some(error => error.includes('rule cycle stampFromScore -> stampFromScore')));

  const cycle = accepted();
  cycle.rules.push({
    rule: 'markFromStamp',
    entity: 'Note',
    kind: 'computation',
    inputs: [{ name: 'stamp', type: 'string', from: 'rule:stampFromScore' }],
    output: { type: 'string' },
    computation: 'The mark follows the stamp.',
    messageEn: '',
    sourceField: '',
    l4Quote: '',
    undefinedParts: [],
  });
  cycle.rules[2].inputs.push({ name: 'mark', type: 'string', from: 'rule:markFromStamp' });
  assert.ok(checkRulesAnswer(sources, cycle).some(error => error.includes('rule cycle')));

  const written = buildDomain(102099, MODULE, sources);
  const applied = applyRulesAnswer(written, answer, sources);
  const note = definition(applied.files.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const data = note.data as DomainEntityData;
  const range = data.rules.find(rule => rule.name === 'scoreStaysInRange');
  assert.equal(range?.inputs.some(input => input.from === 'rule:markFromStamp'), true);
  assert.deepEqual(note.dependencies, [
    '_102034_/l4/ontology/tdm.defs.ts',
    `_102099_/l4/${MODULE}/ontology/Note.defs.ts`,
    `_102099_/l4/${MODULE}/rules.defs.ts`,
  ]);
});

void test('d1_480 s5a: a rule that cites another entity adds that ontology, and an entity with no rule keeps only its own', () => {
  const clerk = wrap('shelfEntityClerk', `{
    "entityId": "Clerk",
    "kind": "role",
    "record": { "fields": { "id": { "type": "uuid", "required": true }, "name": { "type": "string", "required": true } } }
  }`);
  const sources = [...files(), { path: `l4/${MODULE}/ontology/Clerk.defs.ts`, text: clerk }];
  const written = buildDomain(102099, MODULE, sources);
  const answer = accepted();
  answer.rules[0].inputs.push({ name: 'clerk', type: 'string', from: 'Clerk.name' });
  const applied = applyRulesAnswer(written, answer, sources);
  const note = definition(applied.files.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const clerkDef = definition(applied.files.find(file => file.path.endsWith('/Clerk.defs.ts'))?.content ?? '');
  const errors = definition(applied.files.find(file => file.path.endsWith('/errors.defs.ts'))?.content ?? '');
  assert.deepEqual(note.dependencies, [
    '_102034_/l4/ontology/tdm.defs.ts',
    `_102099_/l4/${MODULE}/ontology/Clerk.defs.ts`,
    `_102099_/l4/${MODULE}/ontology/Note.defs.ts`,
    `_102099_/l4/${MODULE}/rules.defs.ts`,
  ]);
  assert.deepEqual(clerkDef.dependencies, [
    '_102034_/l4/ontology/mdm.defs.ts',
    `_102099_/l4/${MODULE}/ontology/Clerk.defs.ts`,
  ]);
  assert.deepEqual(errors.dependencies, [
    `_102099_/l4/${MODULE}/rules.defs.ts`,
  ]);
});

void test('d1_480 s6b: error defs cite only description-rule ontologies', () => {
  const answer = accepted();
  answer.rules.push({
    rule: 'Note.title',
    entity: 'Note',
    kind: 'validation',
    inputs: [{ name: 'title', type: 'string', from: 'Note.title' }],
    output: { type: 'boolean' },
    computation: 'Only an active keeper stores a title.',
    messageEn: 'The title needs an active keeper.',
    sourceField: 'Note.title',
    l4Quote: 'Only an active keeper stores a title.',
    undefinedParts: [],
  });
  const written = buildDomain(102099, MODULE, files());
  const applied = applyRulesAnswer(written, answer, files());
  const errors = definition(applied.files.find(file => file.path.endsWith('/errors.defs.ts'))?.content ?? '');
  assert.deepEqual(errors.dependencies, [
    `_102099_/l4/${MODULE}/ontology/Note.defs.ts`,
    `_102099_/l4/${MODULE}/rules.defs.ts`,
  ]);
});

void test('d1_480 s7b: a partly defined rule keeps the defined part and sends the rest to forWagner', () => {
  const answer = accepted();
  const range = answer.rules.find(line => line.rule === 'scoreStaysInRange');
  if (!range) throw new Error('missing score rule');
  range.computation = 'Score stays between the bounds.';
  range.undefinedParts = ['the month interval is not defined'];
  assert.deepEqual(checkRulesAnswer(files(), answer), []);
  const emptyPart = accepted();
  const broken = emptyPart.rules.find(line => line.rule === 'scoreStaysInRange');
  if (!broken) throw new Error('missing score rule');
  broken.undefinedParts = [''];
  assert.ok(checkRulesAnswer(files(), emptyPart).some(error => error.includes('empty undefined part')));
  const written = buildDomain(102099, MODULE, files());
  const applied = applyRulesAnswer(written, answer, files());
  const note = definition(applied.files.find(file => file.path.endsWith('/Note.defs.ts'))?.content ?? '');
  const data = note.data as DomainEntityData;
  const saved = data.rules.find(rule => rule.name === 'scoreStaysInRange');
  assert.equal(saved?.computation, 'Score stays between the bounds.');
  assert.equal(saved?.inputs.some(input => input.from === 'Note.score'), true);
  assert.equal(JSON.stringify(saved).includes('undefinedParts'), false);
  assert.equal(JSON.stringify(saved).includes('the month interval is not defined'), false);
  assert.deepEqual(applied.forWagner, [
    { rule: 'scoreStaysInRange', part: 'the month interval is not defined' },
    'Note.rank',
  ]);
});

function definition(content: string): { data: unknown; dependencies: string[] } {
  const marker = 'export const definition = ';
  const start = content.indexOf(marker);
  const end = content.lastIndexOf('}');
  return JSON.parse(content.slice(start + marker.length, end + 1)) as { data: unknown; dependencies: string[] };
}
