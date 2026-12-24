/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/ports/buildStagePorts.ts" enhancement="_blank"/>

import type { PortParam } from '/_102034_/l1/mdm/defs/ontologyTypes.js';

import {
  ASSIGN_ROLE_FUNCTION,
  assemblePort,
  portSentence,
  stateField,
  transitionPatchFields,
  type GenericSignature,
  type PortGap,
} from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { DOMAIN_SCHEMA, parseDefObject, type DomainField, type DomainStorage } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { folderFor, isDefFileName } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

export const STAGE_PORT_SCHEMA = '2026-12-16-l1-port-v1';

export interface StagePortSourceFile {
  /** Path after `_NNNNN_/`, or already qualified. */
  path: string;
  text: string;
}

export interface StagePortWrittenFile {
  /** Path under `l1/<module>/`, no leading slash. */
  path: string;
  content: string;
}

/** A fill `assemblePort` reported and this stage does not copy onto the port. Read by stage 3 (the report). */
export interface StagePortGap {
  entity: string;
  capability: string;
  missingFromL4?: readonly string[];
  generic?: GenericSignature;
}

export interface StagePortFunction {
  /** `assemblePort` function name (`locate.byColumn` → `locate_byColumn`). Read by stages 3 and 5. */
  name: string;
  /** Catalog capability id. Read by stages 3 and 5. */
  capability: string;
  /** Catalog signature parameters. Read by stage 3 and the materializer. */
  params: PortParam[];
  /** Catalog signature return type. Read by stage 3 and the materializer. */
  returns: string;
  /** English sentence from the platform catalog, not the L4 phrase. Read by stage 3. */
  sentence: string;
  /** Stage 1 paths this write function sends, text unchanged. Only on write functions. Read by stages 3 and 5. */
  writeFields?: string[];
  /** Optional write fields that accept `null` to clear. Only on `update` and `edit_*`. Read by stage 3 and the materializer. */
  nullable?: string[];
}

export interface StagePortData {
  /** Entity name. Read by stage 5 (the adapter that implements the port). */
  entity: string;
  /** Path of the stage 1 entity def. Row is this entity's fields without the `derived` ones; `organization` and `system` fields are in Row and are never written. Read by stage 3 (the record type) and the materializer. */
  entityDef: string;
  /** `mdm` or `tdm`, the same as stage 1 `storage` (`mdm` → `mdm`, `table` → `tdm`). Read by stage 5. */
  family: 'mdm' | 'tdm';
  functions: StagePortFunction[];
  /** Capabilities that have no function. Read by stage 3. */
  notImplemented: PortGap[];
}

export interface StagePortDefinition {
  schemaVersion: typeof STAGE_PORT_SCHEMA;
  artifactType: 'l1Port';
  artifactId: string;
  moduleName: string;
  status: 'pending';
  dependencies: string[];
  data: StagePortData;
}

export interface StagePortsEntry {
  /** Entity name in lowerCamel. Read by stages 3 and 6. */
  field: string;
  /** `<Entity>Port`. Read by stages 3 and 6. */
  port: string;
  /** Qualified path of this port def. Read by stages 3 and 6. */
  def: string;
}

export interface StagePortsEvent {
  /** L4 outbound `event`. Read by stages 3 and 5. */
  name: string;
  /** L4 outbound `on`. Read by stages 3 and 5. */
  on: string;
  /** First `entityRefs` entry. Read by stages 3 and 5. */
  entity: string;
}

export interface StagePortsIndexData {
  /** One entry per entity port. Read by stages 3 and 6. */
  ports: StagePortsEntry[];
  /** Outbound L4 events. Empty when there is no integration file or no event. Read by stages 3 and 5. */
  events: StagePortsEvent[];
  /**
   * Runs cb inside the transaction already recorded in the context, or opens one with the platform and records it; every port inside cb is bound to it. An error anywhere in the chain rolls everything back. Read by stage 3 (a write use case calls it) and stage 6 (the assembly implements it).
   */
  transaction: StagePortsTransaction;
}

/** The one transaction contract on `Ports.defs.ts`. The callback receives the ports bound to that transaction. */
export interface StagePortsTransaction {
  name: 'transaction';
  params: [{ name: 'cb'; type: '(ports: Ports) => Promise<T>' }];
  returns: 'Promise<T>';
}

export interface StagePortsIndex {
  schemaVersion: typeof STAGE_PORT_SCHEMA;
  artifactType: 'l1Ports';
  artifactId: 'Ports';
  moduleName: string;
  status: 'pending';
  dependencies: string[];
  data: StagePortsIndexData;
}

export interface StagePortsBuild {
  files: StagePortWrittenFile[];
  gaps: StagePortGap[];
}

interface LoadedEntity {
  entityId: string;
  l4Path: string;
  l4Text: string;
  l4: Record<string, unknown>;
  storage: DomainStorage;
  fields: DomainField[];
}

/** Builds one port def per entity and `Ports.defs.ts`. No model. */
export function buildStagePorts(
  project: number,
  moduleName: string,
  l4Files: readonly StagePortSourceFile[],
  entityDefs: readonly StagePortSourceFile[],
): StagePortsBuild {
  if (!Number.isInteger(project) || project <= 0) throw new Error('buildStagePorts: project is required');
  if (!moduleName || moduleName.includes('/') || moduleName.includes('.')) throw new Error('buildStagePorts: module name is required');

  const ontology: Array<{ path: string; text: string; value: Record<string, unknown> }> = [];
  let integrationPath: string | null = null;
  let integration: Record<string, unknown> | null = null;
  for (const file of l4Files) {
    const path = stripProject(file.path);
    if (isIntegrationPath(path)) {
      integrationPath = path;
      integration = asRecord(parseDefObject(file.text, path), path);
      continue;
    }
    if (!isOntologyPath(path)) continue;
    const value = asRecord(parseDefObject(file.text, path), path);
    if (typeof value.entityId !== 'string') continue;
    ontology.push({ path, text: file.text, value });
  }
  if (ontology.length === 0) throw new Error('buildStagePorts: no ontology file');

  const byEntity = new Map<string, { storage: DomainStorage; fields: DomainField[] }>();
  for (const file of entityDefs) {
    const path = stripProject(file.path);
    if (!isEntityDefPath(path)) continue;
    const value = asRecord(parseDefObject(file.text, path), path);
    if (value.artifactType !== 'l1DomainEntity') continue;
    const entityId = typeof value.artifactId === 'string' ? value.artifactId : '';
    if (value.schemaVersion !== DOMAIN_SCHEMA) {
      throw new Error(`buildStagePorts: ${entityId || path} model schema is ${String(value.schemaVersion)}, expected ${DOMAIN_SCHEMA}`);
    }
    const data = asRecord(value.data, `${path} data`);
    const storage = data.storage;
    if (storage !== 'mdm' && storage !== 'table') throw new Error(`buildStagePorts: ${entityId || path} has no storage`);
    if (!Array.isArray(data.fields)) throw new Error(`buildStagePorts: ${entityId || path} has no fields`);
    byEntity.set(entityId, { storage, fields: data.fields as DomainField[] });
  }

  const loaded: LoadedEntity[] = ontology.map(file => {
    const entityId = file.value.entityId as string;
    const stage = byEntity.get(entityId);
    if (!stage) throw new Error(`buildStagePorts: ${entityId} has no stage 1 entity def`);
    return { entityId, l4Path: file.path, l4Text: file.text, l4: file.value, storage: stage.storage, fields: stage.fields };
  });
  loaded.sort((a, b) => a.entityId.localeCompare(b.entityId, 'en'));

  const gaps: StagePortGap[] = [];
  const ports: StagePortDefinition[] = [];
  for (const entity of loaded) {
    const writeFields = entity.fields.filter(field => field.writtenBy === 'module').map(field => field.path);
    const built = assemblePort(moduleName, entity.l4, integration, {
      project,
      sourceFile: entity.l4Path,
      sourceText: entity.l4Text,
      entities: loaded.map(item => item.l4),
      writeFields,
    });
    const expected = entity.storage === 'mdm' ? 'mdm' : 'tdm';
    if (built.port.data.family !== expected) {
      throw new Error(`buildStagePorts: ${entity.entityId} family is ${built.port.data.family}, stage 1 storage says ${expected}`);
    }
    for (const fn of built.port.data.functions) {
      if (fn.missingFromL4 && fn.missingFromL4.length > 0) {
        gaps.push({ entity: entity.entityId, capability: fn.capability, missingFromL4: fn.missingFromL4 });
      }
    }
    for (const generic of built.genericSignatures) {
      gaps.push({ entity: entity.entityId, capability: generic.capability, generic });
    }
    const entityDef = qualify(project, `l1/${moduleName}/${folderFor('entity').folder}/${entity.entityId}.defs.ts`);
    const functions = built.port.data.functions.map(fn => stageFunction(fn, expected, entity.fields, entity.l4, moduleName));
    const dependencies = [
      entityDef,
      qualify(project, entity.l4Path),
      `_102034_/l4/ontology/${expected}.defs.ts`,
    ].sort((a, b) => a.localeCompare(b, 'en'));
    ports.push({
      schemaVersion: STAGE_PORT_SCHEMA,
      artifactType: 'l1Port',
      artifactId: `${entity.entityId}Port`,
      moduleName,
      status: 'pending',
      dependencies,
      data: {
        entity: entity.entityId,
        entityDef,
        family: expected,
        functions,
        notImplemented: built.port.data.notImplemented,
      },
    });
  }

  const folder = folderFor('port').folder;
  const files = ports.map(def => renderDef(project, moduleName, `${folder}/${def.artifactId}.defs.ts`, def));
  const index = portsIndex(project, moduleName, ports, integration, integrationPath);
  files.push(renderDef(project, moduleName, `${folder}/Ports.defs.ts`, index));
  files.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return { files, gaps };
}

function stageFunction(
  fn: { capability: string; function: string; params: PortParam[]; returns: string },
  family: 'mdm' | 'tdm',
  fields: readonly DomainField[],
  l4: Record<string, unknown>,
  moduleName: string,
): StagePortFunction {
  const out: StagePortFunction = {
    name: fn.function,
    capability: fn.capability,
    params: fn.params,
    returns: fn.returns,
    sentence: '',
  };
  const selected = stageWriteFields(fn, fields, l4, moduleName);
  // A `transition` without `patch` fields still writes the state.
  const state = fn.function === 'transition' ? stateField(l4) : null;
  const written = [...(selected ?? []), ...(state ? [state.name] : [])];
  out.sentence = portSentence(fn.function, fn.capability, family, { moduleName, entity: l4, written });
  if (selected) {
    out.writeFields = selected;
    if (fn.function === 'update' || fn.function.startsWith('edit_')) {
      out.nullable = selected.filter(path => isOptionalWrite(path, l4));
    }
  }
  return out;
}

/** Module paths from the stage 1 def. `roleTag:` stays out; a role assignment writes nothing. */
function stageWriteFields(
  fn: { function: string; params: PortParam[] },
  fields: readonly DomainField[],
  l4: Record<string, unknown>,
  moduleName: string,
): string[] | undefined {
  const modulePaths = fields.filter(field => field.writtenBy === 'module').map(field => field.path);
  const prefix = `details.${moduleName}.`;
  const underModule = (path: string) => path === `details.${moduleName}` || path.startsWith(prefix);
  if (fn.function === 'create' || fn.function === 'update') return modulePaths;
  // A `transition` that takes the version writes the state first, then the `patch` fields.
  if (fn.function === 'transition' && fn.params.some(param => param.name === 'expectedVersion')) {
    const state = stateField(l4);
    return state ? [state.name, ...transitionPatchFields(l4, modulePaths, state.name)] : undefined;
  }
  if (fn.function === 'register_createOrAttach' || fn.function === 'edit_platformFields') {
    return modulePaths.filter(path => !underModule(path));
  }
  if (fn.function === ASSIGN_ROLE_FUNCTION) return modulePaths.filter(underModule);
  if (fn.function === 'edit_moduleNamespace') {
    if (fn.params.some(param => param.name === 'assign')) return [];
    return modulePaths.filter(underModule);
  }
  return undefined;
}

/** Optional when the L4 leaf is present and not `required: true`. A path the L4 does not have is not optional. */
function isOptionalWrite(path: string, l4: Record<string, unknown>): boolean {
  const record = asRecord(l4.record, 'l4 record');
  let bag = asRecord(record.fields, 'l4 record.fields');
  const parts = path.split('.');
  for (let index = 0; index < parts.length; index += 1) {
    const raw = bag[parts[index]];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const field = raw as Record<string, unknown>;
    if (index === parts.length - 1) return field.required !== true;
    if (!field.fields || typeof field.fields !== 'object' || Array.isArray(field.fields)) return false;
    bag = field.fields as Record<string, unknown>;
  }
  return false;
}

function portsIndex(
  project: number,
  moduleName: string,
  ports: readonly StagePortDefinition[],
  integration: Record<string, unknown> | null,
  integrationPath: string | null,
): StagePortsIndex {
  const folder = folderFor('port').folder;
  const dependencies = ports.map(port => qualify(project, `l1/${moduleName}/${folder}/${port.artifactId}.defs.ts`));
  if (integrationPath) dependencies.push(qualify(project, integrationPath));
  dependencies.sort((a, b) => a.localeCompare(b, 'en'));
  return {
    schemaVersion: STAGE_PORT_SCHEMA,
    artifactType: 'l1Ports',
    artifactId: 'Ports',
    moduleName,
    status: 'pending',
    dependencies,
    data: {
      ports: ports.map(port => ({
        field: lowerCamel(port.data.entity),
        port: port.artifactId,
        def: qualify(project, `l1/${moduleName}/${folder}/${port.artifactId}.defs.ts`),
      })),
      events: eventsOf(integration),
      transaction: {
        name: 'transaction',
        params: [{ name: 'cb', type: '(ports: Ports) => Promise<T>' }],
        returns: 'Promise<T>',
      },
    },
  };
}

function eventsOf(integration: Record<string, unknown> | null): StagePortsEvent[] {
  const outbound = Array.isArray(integration?.outbound) ? integration.outbound : [];
  const events: StagePortsEvent[] = [];
  for (const item of outbound) {
    const row = asRecord(item, 'integration outbound');
    if (row.kind !== 'event') continue;
    const name = typeof row.event === 'string' ? row.event : '';
    const on = typeof row.on === 'string' ? row.on : '';
    const refs = Array.isArray(row.entityRefs) ? row.entityRefs : [];
    const entity = typeof refs[0] === 'string' ? refs[0] : '';
    if (!name || !on || !entity) throw new Error('buildStagePorts: an outbound event needs event, on and entityRefs[0]');
    events.push({ name, on, entity });
  }
  return events;
}

function renderDef(project: number, moduleName: string, relative: string, def: StagePortDefinition | StagePortsIndex): StagePortWrittenFile {
  const fileName = relative.slice(relative.lastIndexOf('/') + 1);
  if (!isDefFileName(fileName)) throw new Error(`buildStagePorts: bad file name ${fileName}`);
  const content = [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/${relative}" enhancement="_blank"/>`,
    '',
    `export const definition = ${JSON.stringify(def, null, 2)} as const;`,
    '',
    'export default definition;',
    '',
  ].join('\n');
  return { path: relative, content };
}

function lowerCamel(name: string): string {
  return name.slice(0, 1).toLowerCase() + name.slice(1);
}

function qualify(project: number, path: string): string {
  return `_${project}_/${stripProject(path)}`;
}

function stripProject(path: string): string {
  return path.replace(/^\/+/, '').replace(/^_\d+_\//, '');
}

function isOntologyPath(path: string): boolean {
  return /\/ontology\/[^/]+\.defs\.ts$/u.test(path) && !path.endsWith('/index.defs.ts');
}

function isIntegrationPath(path: string): boolean {
  return /\/integration\.defs\.ts$/u.test(path);
}

function isEntityDefPath(path: string): boolean {
  return /\/layer_3_domain\/entities\/[^/]+\.defs\.ts$/u.test(path);
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`buildStagePorts: ${where} is not an object`);
  return value as Record<string, unknown>;
}
