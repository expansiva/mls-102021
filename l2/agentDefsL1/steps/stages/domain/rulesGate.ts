/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/rulesGate.ts" enhancement="_blank"/>

import {
  catalogSystemRoots,
  parseDefObject,
  renderDomain,
  listDerivedFields,
  type DomainDefinition,
  type DomainEntityData,
  type DomainError,
  type DomainField,
  type DomainRule,
  type DomainSourceFile,
  type DomainStorage,
  type DomainWrittenFile,
} from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';

export const RULES_TOOL = 'writeDomainRules';

const inputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'type', 'from'],
  properties: {
    name: { type: 'string' },
    type: { type: 'string' },
    from: { type: 'string' },
  },
} as const;

export const rulesToolSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['rules', 'derived'],
  properties: {
    rules: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['rule', 'entity', 'kind', 'inputs', 'output', 'computation', 'messageEn', 'sourceField', 'l4Quote', 'undefinedParts'],
        properties: {
          rule: { type: 'string' },
          entity: { type: 'string' },
          kind: { type: 'string', enum: ['validation', 'computation', 'visibility'] },
          sourceField: { type: 'string' },
          l4Quote: { type: 'string' },
          undefinedParts: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['part', 'citation'],
              properties: {
                part: { type: 'string' },
                citation: { type: 'string' },
              },
            },
          },
          inputs: { type: 'array', items: inputSchema },
          output: {
            type: 'object',
            additionalProperties: false,
            required: ['type'],
            properties: { type: { type: 'string' } },
          },
          computation: { type: 'string' },
          messageEn: { type: 'string' },
        },
      },
    },
    derived: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field', 'source', 'rule', 'l4Quote'],
        properties: {
          field: { type: 'string' },
          source: { type: 'string', enum: ['rule', 'platform', 'system', 'unstatedByL4'] },
          rule: { type: 'string' },
          l4Quote: { type: 'string' },
        },
      },
    },
  },
} as const;

export interface RuleInputAnswer {
  name: string;
  type: string;
  from: string;
}

/** One piece of a rule the L4 does not define. `citation` names an L4 file in the package. Not written to the def. */
export interface UndefinedPart {
  part: string;
  citation: string;
}

/** A derived field the L4 does not source, or one undefined piece of a rule. Read by the stage report. */
export type ForWagnerItem = string | { rule: string; part: string; citation: string };

export interface RuleLine {
  rule: string;
  entity: string;
  kind: 'validation' | 'computation' | 'visibility';
  inputs: RuleInputAnswer[];
  output: { type: string };
  computation: string;
  messageEn: string;
  /** `<Entity>.<path>` when the rule comes from a field description. Empty for a `rules.defs.ts` key. */
  sourceField: string;
  /** Literal substring of that field description. Empty for a `rules.defs.ts` key. Not written to the def. */
  l4Quote: string;
  /** Empty when the whole rule is defined. Each item is an undefined piece plus an L4 file citation. */
  undefinedParts: UndefinedPart[];
}

export interface DerivedLine {
  field: string;
  source: 'rule' | 'platform' | 'system' | 'unstatedByL4';
  rule: string;
  l4Quote: string;
}

export interface RulesAnswer {
  rules: RuleLine[];
  derived: DerivedLine[];
}

export interface AppliedRules {
  files: DomainWrittenFile[];
  forWagner: ForWagnerItem[];
}

const PT = /[áàâãéêíóôõúç]/iu;
const KINDS = new Set(['validation', 'computation', 'visibility']);
const SOURCES = new Set(['rule', 'platform', 'system', 'unstatedByL4']);

const FIXED_TEXT: Record<string, string> = {
  NOT_FOUND: 'Not found.',
  VERSION_CONFLICT: 'The record changed since it was read.',
  FORBIDDEN_ACTOR: 'The actor is not allowed.',
};

interface L4View {
  rules: Map<string, string>;
  entities: Set<string>;
  /** `<Entity>.<path>` to the L4 type, description and writer. */
  fields: Map<string, L4Field>;
}

/** Text the model receives: rule keys and sentences, entity fields, field descriptions, and derived titles. */
export function buildRulesPackage(files: readonly DomainSourceFile[]): string {
  const view = readL4(files);
  const derived = listDerivedFields(files);
  const ruleLines = [...view.rules.entries()].map(([key, phrase]) => `- ${key}: ${phrase}`).join('\n');
  const ordered = [...view.fields.entries()].sort(([a], [b]) => a.localeCompare(b));
  const fieldLines = ordered.map(([field, info]) => `- ${field} type=${info.type}`).join('\n');
  const descriptionLines = ordered.filter(([, info]) => info.description !== '').map(([field, info]) => `- ${field} description=${json(info.description)}`).join('\n');
  const derivedLines = derived.map(field => `- ${field.field} title=${json(field.title)} description=${json(field.description)} filledBy=${json(field.filledBy)}`).join('\n');
  return [
    '# Rules',
    ruleLines,
    '',
    '# Fields',
    fieldLines,
    '',
    '# Field descriptions',
    descriptionLines,
    '',
    '# Derived fields',
    derivedLines,
    '',
  ].join('\n');
}

/** Gate from the spec. An empty list means the answer is accepted. */
export function checkRulesAnswer(files: readonly DomainSourceFile[], answer: RulesAnswer): string[] {
  const errors: string[] = [];
  const view = readL4(files);
  const derived = listDerivedFields(files);
  const byKey = new Map<string, RuleLine>();
  for (const line of answer.rules) {
    if (byKey.has(line.rule)) errors.push(`rule ${line.rule} appears more than once`);
    byKey.set(line.rule, line);
  }
  for (const key of view.rules.keys()) {
    if (!byKey.has(key)) errors.push(`rule ${key} is missing`);
  }
  for (const line of answer.rules) {
    if (line.sourceField) {
      if (line.rule !== line.sourceField) errors.push(`rule ${line.rule} name must be the source field`);
      const field = view.fields.get(line.sourceField);
      if (!field) errors.push(`sourceField ${line.sourceField} is not a field`);
      else if (!field.description.includes(line.l4Quote) || line.l4Quote === '') {
        errors.push(`rule ${line.rule} needs a literal l4Quote of the field description`);
      }
    } else if (!view.rules.has(line.rule)) {
      errors.push(`rule ${line.rule} is not in the L4`);
    } else if (line.l4Quote !== '') {
      errors.push(`rule ${line.rule} from the L4 rule list must have an empty l4Quote`);
    }
    if (!view.entities.has(line.entity)) errors.push(`entity ${line.entity} does not exist`);
    if (!KINDS.has(line.kind)) errors.push(`rule ${line.rule} has a bad kind`);
    for (const input of line.inputs) {
      const cited = ruleName(input.from);
      if (cited !== undefined) {
        const target = byKey.get(cited);
        if (!target) errors.push(`from ${input.from} is not a rule of the module`);
        else if (target.kind !== 'computation') errors.push(`from ${input.from} is not a computation`);
        continue;
      }
      if (input.from !== 'actor' && !view.fields.has(input.from)) errors.push(`from ${input.from} is not a field or actor`);
    }
    if (line.kind === 'computation' && line.messageEn !== '') errors.push(`rule ${line.rule} is a computation and messageEn must be empty`);
    if (line.kind !== 'computation' && line.messageEn === '') errors.push(`rule ${line.rule} needs messageEn`);
    if (!Array.isArray(line.undefinedParts)) errors.push(`rule ${line.rule} needs undefinedParts`);
    else {
      for (const item of line.undefinedParts) {
        if (!item.part) errors.push(`rule ${line.rule} has an empty undefined part`);
        if (!item.citation || !citationInPackage(item.citation, files)) errors.push(`rule ${line.rule} cites an L4 file that is not in the package`);
        if (item.part && PT.test(item.part)) errors.push(`rule ${line.rule} has Portuguese text outside l4Quote`);
      }
    }
    const quoted = [line.rule, line.entity, line.computation, line.messageEn, line.sourceField, ...line.inputs.flatMap(input => [input.name, input.type, input.from])];
    if (quoted.some(text => PT.test(text))) errors.push(`rule ${line.rule} has Portuguese text outside l4Quote`);
  }
  const byField = new Map<string, DerivedLine>();
  for (const line of answer.derived) {
    if (byField.has(line.field)) errors.push(`derived ${line.field} appears more than once`);
    byField.set(line.field, line);
  }
  for (const field of derived) {
    const line = byField.get(field.field);
    if (!line) {
      errors.push(`derived ${field.field} has no source`);
      continue;
    }
    if (!SOURCES.has(line.source)) errors.push(`derived ${field.field} has a bad source`);
    if (PT.test(line.field) || PT.test(line.rule)) errors.push(`derived ${field.field} has Portuguese text outside l4Quote`);
    if (line.source === 'rule') {
      if (!line.rule) errors.push(`derived ${field.field} source rule needs a rule key`);
      const owner = line.rule ? byKey.get(line.rule) : undefined;
      const entity = field.field.slice(0, field.field.indexOf('.'));
      if (!owner || owner.kind !== 'computation' || owner.entity !== entity) {
        errors.push(`derived ${field.field} source rule must be a computation rule of ${entity}`);
      }
    } else if (line.rule !== '') {
      errors.push(`derived ${field.field} rule must be empty unless source is rule`);
    }
    if (line.source === 'unstatedByL4') {
      if (line.l4Quote !== '') errors.push(`derived ${field.field} unstatedByL4 must have an empty l4Quote`);
    } else if (line.source === 'platform' || line.source === 'system') {
      const cited = field.filledBy === 'system' && line.source === 'system';
      if (!cited && !quoteHits(line.l4Quote, field.title, field.description)) {
        errors.push(`derived ${field.field} ${line.source} needs a literal l4Quote`);
      }
    }
  }
  for (const line of answer.derived) {
    if (!derived.some(field => field.field === line.field)) errors.push(`derived ${line.field} is not in the L4`);
  }
  errors.push(...ruleCycles(answer.rules));
  return errors;
}

/** The citation names a file whose path is one of the L4 sources. */
function citationInPackage(citation: string, files: readonly DomainSourceFile[]): boolean {
  return files.some(file => {
    const base = file.path.split('/').pop() ?? '';
    return base !== '' && citation.includes(base);
  });
}

/** `rule:<name>` or `undefined` when `from` is a field or `actor`. */
function ruleName(from: string): string | undefined {
  if (!from.startsWith('rule:')) return undefined;
  return from.slice('rule:'.length);
}

/** A rule must not read itself, directly or through other `rule:` inputs. */
function ruleCycles(rules: readonly RuleLine[]): string[] {
  const reads = new Map<string, string[]>();
  for (const line of rules) {
    reads.set(line.rule, line.inputs.flatMap(input => {
      const cited = ruleName(input.from);
      return cited === undefined ? [] : [cited];
    }));
  }
  const errors: string[] = [];
  const seen = new Set<string>();
  const state = new Map<string, 'visiting' | 'done'>();
  const walk = (name: string, stack: string[]): void => {
    if (state.get(name) === 'done') return;
    if (state.get(name) === 'visiting') {
      const cycle = [...stack.slice(stack.indexOf(name)), name];
      const key = [...cycle].sort().join('|');
      if (!seen.has(key)) {
        seen.add(key);
        errors.push(`rule cycle ${cycle.join(' -> ')}`);
      }
      return;
    }
    state.set(name, 'visiting');
    for (const next of reads.get(name) ?? []) {
      if (reads.has(next)) walk(next, [...stack, name]);
    }
    state.set(name, 'done');
  };
  for (const name of reads.keys()) walk(name, []);
  return errors;
}

/** Writes rules, derived sources and rule errors onto the s3a files. `l4Quote` stays out of the def. Adds `rules.defs.ts` and ontologies cited by rule `from` values. */
export function applyRulesAnswer(
  written: readonly DomainWrittenFile[],
  answer: RulesAnswer,
  sources: readonly DomainSourceFile[],
): AppliedRules {
  const forWagner: ForWagnerItem[] = [];
  const rulesByEntity = new Map<string, DomainRule[]>();
  const extraErrors: DomainError[] = [];
  for (const line of answer.rules) {
    const list = rulesByEntity.get(line.entity) ?? [];
    list.push({
      name: line.rule,
      kind: line.kind,
      inputs: line.inputs.map(input => ({ name: input.name, type: input.type, from: input.from })),
      output: { type: line.output.type },
      computation: line.computation,
    });
    for (const item of line.undefinedParts) forWagner.push({ rule: line.rule, part: item.part, citation: item.citation });
    rulesByEntity.set(line.entity, list);
    if (line.kind === 'computation') continue;
    extraErrors.push({
      code: line.rule,
      category: line.kind === 'visibility' ? 'notFound' : 'ruleViolation',
      rule: line.rule,
      i18nKey: '',
      defaultTextEn: line.messageEn,
    });
  }
  const sourceByField = new Map(answer.derived.map(line => [line.field, line]));
  const catalog = l4Catalog(sources, projectOf(written[0]?.content ?? ''));
  const files = written.map(file => {
    const project = projectOf(file.content);
    const def = definitionOf(file.content);
    if (def.artifactType === 'l1DomainEntity') {
      const data = def.data as DomainEntityData;
      data.rules = rulesByEntity.get(def.artifactId) ?? [];
      for (const field of data.fields) applyField(def.artifactId, field, data.storage, sourceByField, forWagner);
      def.dependencies = entityDependencies(def.dependencies, data.rules, catalog);
    } else {
      const errors = (def.data as { errors: DomainError[] }).errors;
      for (const error of errors) {
        if (FIXED_TEXT[error.code]) error.defaultTextEn = FIXED_TEXT[error.code];
      }
      for (const error of extraErrors) {
        errors.push({ ...error, i18nKey: `${def.moduleName}.errors.${error.code}` });
      }
      def.dependencies = errorDependencies(def.dependencies, answer.rules, catalog);
    }
    return renderDomain(project, def);
  });
  return { files, forWagner };
}

interface L4Catalog {
  rulesPath: string;
  ontologyByEntity: Map<string, string>;
}

function l4Catalog(sources: readonly DomainSourceFile[], project: number): L4Catalog {
  const ontologyByEntity = new Map<string, string>();
  let rulesPath = '';
  for (const file of sources) {
    const path = file.path.replace(/^\/+/, '').replace(/^_\d+_\//, '');
    const qualified = `_${project}_/${path}`;
    if (path.endsWith('/rules.defs.ts')) rulesPath = qualified;
    if (/\/ontology\/[^/]+\.defs\.ts$/u.test(path) && !path.endsWith('/index.defs.ts')) {
      const record = asRecord(parseDefObject(file.text, file.path), path);
      const entityId = typeof record.entityId === 'string' ? record.entityId : '';
      if (entityId) ontologyByEntity.set(entityId, qualified);
    }
  }
  if (!rulesPath) throw new Error('rulesGate: sources have no rules.defs.ts');
  return { rulesPath, ontologyByEntity };
}

function entityDependencies(current: string[], rules: DomainRule[], catalog: L4Catalog): string[] {
  const deps = new Set(current);
  if (rules.length > 0) deps.add(catalog.rulesPath);
  for (const rule of rules) {
    for (const input of rule.inputs) addCitedOntology(deps, input.from, catalog);
  }
  return [...deps].sort();
}

/** Errors depend on `rules.defs.ts` and on the ontology of each description rule (`sourceField`). */
function errorDependencies(current: string[], rules: RuleLine[], catalog: L4Catalog): string[] {
  const deps = new Set(current);
  for (const rule of rules) {
    if (!rule.sourceField) continue;
    const dot = rule.sourceField.indexOf('.');
    if (dot <= 0) continue;
    const path = catalog.ontologyByEntity.get(rule.sourceField.slice(0, dot));
    if (path) deps.add(path);
  }
  return [...deps].sort();
}

function addCitedOntology(deps: Set<string>, from: string, catalog: L4Catalog): void {
  if (from === 'actor' || from.startsWith('rule:')) return;
  const dot = from.indexOf('.');
  if (dot <= 0) return;
  const path = catalog.ontologyByEntity.get(from.slice(0, dot));
  if (path) deps.add(path);
}

function applyField(entityId: string, field: DomainField, storage: DomainStorage, sourceByField: Map<string, DerivedLine>, forWagner: ForWagnerItem[]): void {
  if (!field.path.includes('.') && catalogSystemRoots(storage).has(field.path)) return;
  const line = sourceByField.get(`${entityId}.${field.path}`);
  if (!line) return;
  if (line.source === 'platform') {
    field.writtenBy = 'system';
    field.computedBy = 'platform';
  } else if (line.source === 'system') {
    field.writtenBy = 'system';
    delete field.computedBy;
  } else if (line.source === 'rule') {
    field.writtenBy = 'module';
    field.computedBy = line.rule;
  } else {
    field.writtenBy = 'module';
    delete field.computedBy;
    forWagner.push(line.field);
  }
}

function quoteHits(quote: string, title: string, description: string): boolean {
  if (!quote) return false;
  return title.includes(quote) || description.includes(quote);
}

function readL4(files: readonly DomainSourceFile[]): L4View {
  const rules = new Map<string, string>();
  const entities = new Set<string>();
  const fields = new Map<string, L4Field>();
  for (const file of files) {
    const path = file.path.replace(/^\/+/, '').replace(/^_\d+_\//, '');
    const value = parseDefObject(file.text, file.path);
    if (path.endsWith('/rules.defs.ts')) {
      const bag = asRecord(asRecord(value, path).rules, `${path} rules`);
      for (const [key, phrase] of Object.entries(bag)) {
        if (typeof phrase !== 'string') throw new Error(`rulesGate: rule ${key} has no sentence`);
        rules.set(key, phrase);
      }
    }
    if (/\/ontology\/[^/]+\.defs\.ts$/u.test(path) && !path.endsWith('/index.defs.ts')) {
      const record = asRecord(value, path);
      const entityId = typeof record.entityId === 'string' ? record.entityId : '';
      if (!entityId) throw new Error(`rulesGate: ${path} has no entityId`);
      entities.add(entityId);
      const storage: DomainStorage = record.kind === 'role' ? 'mdm' : 'table';
      collectFields(record.record, entityId, '', catalogSystemRoots(storage), fields, `${path} record`);
    }
  }
  if (rules.size === 0) throw new Error('rulesGate: no rule key');
  return { rules, entities, fields };
}

interface L4Field {
  type: string;
  description: string;
}

function collectFields(
  node: unknown,
  entityId: string,
  prefix: string,
  roots: ReadonlySet<string>,
  fields: Map<string, L4Field>,
  where: string,
): void {
  const record = asRecord(node, where);
  const bag = asRecord(record.fields, `${where}.fields`);
  for (const [name, raw] of Object.entries(bag)) {
    const field = asRecord(raw, `${where}.${name}`);
    const path = prefix ? `${prefix}.${name}` : name;
    if (!prefix && roots.has(name)) continue;
    if (field.fields && typeof field.fields === 'object') collectFields(field, entityId, path, roots, fields, path);
    else fields.set(`${entityId}.${path}`, {
      type: typeof field.type === 'string' ? field.type : '',
      description: typeof field.description === 'string' ? field.description : '',
    });
  }
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`rulesGate: ${where} is not an object`);
  return value as Record<string, unknown>;
}

function definitionOf(content: string): DomainDefinition {
  const marker = 'export const definition = ';
  const start = content.indexOf(marker);
  const end = content.lastIndexOf('} as const');
  if (start < 0 || end < start) throw new Error('rulesGate: written file has no definition');
  return JSON.parse(content.slice(start + marker.length, end + 1)) as DomainDefinition;
}

function projectOf(content: string): number {
  const match = /fileReference="_(\d+)_/u.exec(content);
  if (!match) throw new Error('rulesGate: written file has no project');
  return Number(match[1]);
}

function json(value: string): string {
  return JSON.stringify(value);
}
