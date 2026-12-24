/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyDerive.ts" enhancement="_blank"/>

import type { InventoryPlan } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { folderFor, isDefFileName } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import { USECASE_SCHEMA, type UsecaseAnswer, type UsecaseError } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import type { BodySourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.js';
import { MONEY, readOutputTypes, type OutputTypes } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.js';

export interface DerivedEvent {
  name: string;
  on: string;
  entity: string;
  /** `does` of the approved `event.<outbound id>` operation of the backend plan, word for word. */
  publishes?: string;
  /** `carries` of the L4 outbound event. */
  carries?: string[];
}

/** Where what a notice takes comes from: the L4 of the module and its approved backend plan. */
export interface NoticeSources {
  l4: readonly BodySourceFile[];
  plan?: InventoryPlan;
}

export interface DerivedBody {
  events: DerivedEvent[];
  transaction: boolean;
  dependencies: string[];
}

/** What one route served by the use case asks for, as its controller says it. */
export interface UsecaseNeeds {
  route: string;
  needs: string[];
}

export interface RenderedUsecaseDef {
  path: string;
  content: string;
}

interface LoadedPort {
  artifactId: string;
  entity: string;
}

/** Events, transaction and dependencies the code writes. The model does not send them. */
export function deriveBody(
  project: number,
  moduleName: string,
  answer: UsecaseAnswer,
  portFiles: BodySourceFile[],
  portsIndex: BodySourceFile,
  sources: NoticeSources = { l4: [] },
): DerivedBody {
  const ports = new Map<string, LoadedPort>();
  for (const file of portFiles) {
    const loaded = loadEntityPort(file);
    if (loaded) ports.set(loaded.artifactId, loaded);
  }
  const touched = new Map<string, string>();
  for (const call of [...answer.reads, ...answer.writes]) {
    const port = ports.get(call.port);
    if (!port) throw new Error(`bodyDerive: unknown port ${call.port}`);
    touched.set(port.artifactId, port.entity);
  }
  const ons = new Set(answer.writes.flatMap(write => {
    const port = ports.get(write.port);
    if (!port) throw new Error(`bodyDerive: unknown port ${write.port}`);
    const on = `${port.entity}.${write.function}`;
    return write.transition ? [on, `${port.entity}.${write.transition}`] : [on];
  }));
  const events = indexEvents(portsIndex).filter(event => ons.has(event.on));
  const unique = new Map<string, DerivedEvent>();
  for (const event of events) unique.set(`${event.name}|${event.on}|${event.entity}`, event);
  const dependencies = [
    qualify(project, `l1/${moduleName}/${folderFor('port').folder}/Ports.defs.ts`),
  ];
  for (const [artifactId, entity] of [...touched.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en'))) {
    dependencies.push(qualify(project, `l1/${moduleName}/${folderFor('port').folder}/${artifactId}.defs.ts`));
    dependencies.push(qualify(project, `l1/${moduleName}/${folderFor('entity').folder}/${entity}.defs.ts`));
  }
  if (answer.rules.length > 0) dependencies.push(qualify(project, `l4/${moduleName}/rules.defs.ts`));
  if (answer.access.length > 0) dependencies.push(qualify(project, `l4/${moduleName}/access.defs.ts`));
  dependencies.sort((a, b) => a.localeCompare(b, 'en'));
  return {
    events: withNotices(moduleName, [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')), sources),
    transaction: answer.writes.length > 0,
    dependencies,
  };
}

/** The session actor on the input when the use case declares access. Empty access leaves the input as it is. */
export function withActorInput(
  input: readonly UsecaseAnswer['input'][number][],
  access: readonly unknown[],
): readonly UsecaseAnswer['input'][number][] {
  if (access.length === 0) return input;
  return [...input, { name: 'actor', type: 'SessionActor', required: true }];
}

/** The use case def: the output interfaces the model wrote, and the derived fields filled by code. */
export function renderUsecaseDef(
  project: number,
  moduleName: string,
  name: string,
  description: string,
  needs: readonly UsecaseNeeds[],
  answer: UsecaseAnswer,
  derived: DerivedBody,
  models: readonly string[],
): RenderedUsecaseDef {
  const types = readOutputTypes(answer.output, name, models);
  if (types.errors.length) throw new Error(`bodyDerive: ${name}: ${types.errors.join(' | ')}`);
  const definition = {
    schemaVersion: USECASE_SCHEMA,
    artifactType: 'l1Usecase' as const,
    name,
    description,
    needs,
    dependencies: derived.dependencies,
    input: withActorInput(answer.input, answer.access),
    output: `${name}Output`,
    reads: answer.reads,
    writes: answer.writes.map(({ transition, ...write }) => (transition ? { ...write, transition } : write)),
    rules: answer.rules,
    access: answer.access,
    gaps: answer.gaps,
    errors: answer.errors.map(error => withI18n(moduleName, error)),
    events: derived.events,
    transaction: derived.transaction,
  };
  return render(project, moduleName, name, definition, typeBlocks(project, moduleName, types, answer.output));
}

/** What goes above the definition: the `import type` of the cited models, `Money` when cited, and the interfaces. */
function typeBlocks(project: number, moduleName: string, types: OutputTypes, interfaces: string): string[] {
  const blocks: string[] = [];
  const folder = `l1/${moduleName}/${folderFor('entity').folder}`;
  if (types.models.length) {
    blocks.push(types.models.map(model => `import type { ${model} } from '/${qualify(project, `${folder}/${model}.js`)}';`).join('\n'));
  }
  if (types.money) blocks.push(`/** An amount: exact decimal text, as the platform stores it. */\nexport type ${MONEY} = string;`);
  blocks.push(interfaces.trim());
  return blocks;
}

/** A use case the gate refused twice. The endpoint still points at this file. */
export function renderNotGeneratedDef(
  project: number,
  moduleName: string,
  name: string,
  description: string,
  needs: readonly UsecaseNeeds[],
  defaultTextEn: string,
): RenderedUsecaseDef {
  const definition = {
    schemaVersion: USECASE_SCHEMA,
    artifactType: 'l1Usecase' as const,
    name,
    description,
    needs,
    notGenerated: true as const,
    dependencies: [] as string[],
    input: [] as UsecaseAnswer['input'],
    output: '',
    reads: [] as UsecaseAnswer['reads'],
    writes: [] as UsecaseAnswer['writes'],
    rules: [] as UsecaseAnswer['rules'],
    access: [] as UsecaseAnswer['access'],
    gaps: [] as UsecaseAnswer['gaps'],
    errors: [withI18n(moduleName, {
      code: 'USECASE_NOT_DEFINED',
      category: 'unavailable',
      defaultTextEn,
    })],
    events: [] as DerivedEvent[],
    transaction: false,
  };
  return render(project, moduleName, name, definition);
}

export function render(
  project: number,
  moduleName: string,
  name: string,
  definition: object,
  blocks: readonly string[] = [],
  relative = `l1/${moduleName}/${folderFor('usecase').folder}/${name}.defs.ts`,
): RenderedUsecaseDef {
  const fileName = relative.slice(relative.lastIndexOf('/') + 1);
  if (!isDefFileName(fileName)) throw new Error(`bodyDerive: bad file name ${fileName}`);
  const content = [
    `/// <mls fileReference="_${project}_/${relative}" enhancement="_blank"/>`,
    '',
    ...blocks.flatMap(block => [block, '']),
    `export const definition = ${JSON.stringify(definition, null, 2)} as const;`,
    '',
    'export default definition;',
    '',
  ].join('\n');
  return { path: relative, content };
}

function withI18n(moduleName: string, error: UsecaseError): UsecaseError & { i18nKey: string } {
  return { ...error, i18nKey: `${moduleName}.errors.${error.code}` };
}

function indexEvents(file: BodySourceFile): DerivedEvent[] {
  const value = asRecord(parseDefObject(file.text, file.path), file.path);
  const data = asRecord(value.data, `${file.path} data`);
  if (!Array.isArray(data.events)) throw new Error(`bodyDerive: ${file.path} has no events`);
  return data.events.map(item => {
    const event = asRecord(item, `${file.path} event`);
    return {
      name: requiredString(event, 'name', file.path),
      on: requiredString(event, 'on', file.path),
      entity: requiredString(event, 'entity', file.path),
    };
  });
}

/** Adds what the L4 and the plan say each notice takes. A notice they say nothing about stays as it is. */
function withNotices(moduleName: string, events: DerivedEvent[], sources: NoticeSources): DerivedEvent[] {
  if (events.length === 0) return events;
  const file = sources.l4.find(item => item.path === `l4/${moduleName}/integration.defs.ts`);
  const outbound = file ? asRecord(parseDefObject(file.text, file.path), file.path).outbound : undefined;
  const rows = (Array.isArray(outbound) ? outbound : [])
    .map(item => asRecord(item, `l4/${moduleName}/integration.defs.ts outbound`))
    .filter(row => row.kind === 'event');
  return events.map(event => {
    const row = rows.find(item => item.event === event.name && item.on === event.on);
    // The plan names the operation by the outbound `id`, which is not always the event name.
    const operationId = `event.${typeof row?.id === 'string' && row.id !== '' ? row.id : event.name}`;
    const publishes = sources.plan?.operations.find(item => item.operationId === operationId)?.does;
    const carries = row ? carriesOf(row, `l4/${moduleName}/integration.defs.ts ${event.name}`) : [];
    return {
      ...event,
      ...(publishes?.trim() ? { publishes } : {}),
      ...(carries.length ? { carries } : {}),
    };
  });
}

function carriesOf(row: Record<string, unknown>, where: string): string[] {
  const value = row.carries;
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === 'string' && item !== '')) {
    throw new Error(`bodyDerive: ${where} carries is not a list of field names`);
  }
  return [...value];
}

function loadEntityPort(file: BodySourceFile): LoadedPort | undefined {
  const value = asRecord(parseDefObject(file.text, file.path), file.path);
  if (value.artifactType !== 'l1Port') return undefined;
  const data = asRecord(value.data, `${file.path} data`);
  if (typeof data.entity !== 'string') return undefined;
  return { artifactId: requiredString(value, 'artifactId', file.path), entity: data.entity };
}

function qualify(project: number, relative: string): string {
  return `_${project}_/${relative}`;
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`bodyDerive: ${where} is not an object`);
  return value as Record<string, unknown>;
}

function requiredString(record: Record<string, unknown>, key: string, where: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value === '') throw new Error(`bodyDerive: ${where} ${key} is empty`);
  return value;
}
