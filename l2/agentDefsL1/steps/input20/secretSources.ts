/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/secretSources.ts" enhancement="_blank"/>

// d1_351: a required field of the input of a call that is a `secret` field of an entity the module keeps (`details.accessKey` of TelegramBot, `accessKey` of
// the call) is not the screen's to send. The usecase of an entity kept outside takes the input of the call as its own (callInputs.ts), so the REQUEST that calls
// it reads the record that owns the secret, by the id of the route, on the server, and passes the field. The code finds the owner by name (the last segment of
// the secret path equals the field of the call) and never chooses between two: with no single owner, a read usecase or an id in the route input, it says so.

import { catalogOperations } from '/_102021_/l2/agentMaterializeL1/emitters/connectionCatalog.js';
import { topParams } from '/_102021_/l2/agentDefsL1/steps/input20/deriveServe.js';
import type { D1SecretSource, D1SelectedRequest, D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';

export interface SecretSourcesInput {
  usecases: readonly D1SelectedUsecase[];
  requests: D1SelectedRequest[];
  catalogTexts: Readonly<Record<string, string>>;
  entities: Readonly<Record<string, unknown>>;
  entityKind: ReadonlyMap<string, string>;
  /** The names of the fields of the input of each contract route, by route. */
  routeInputs: ReadonlyMap<string, readonly string[]>;
}

export interface SecretSourceProblem {
  code: 'SECRET_OWNER_AMBIGUOUS' | 'SECRET_OWNER_NOT_READABLE';
  route: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The paths of `fields` (nested through `fields`) that the ontology marks `secret: true`. */
export function secretPathsOf(fields: unknown, prefix = ''): string[] {
  if (!isRecord(fields)) return [];
  const out: string[] = [];
  for (const [name, meta] of Object.entries(fields)) {
    if (!isRecord(meta)) continue;
    const path = prefix ? `${prefix}.${name}` : name;
    if (meta.secret === true) out.push(path);
    out.push(...secretPathsOf(meta.fields, path));
  }
  return out;
}

function lastSegment(path: string): string {
  return path.slice(path.lastIndexOf('.') + 1);
}

/** The owners of a secret input: the entities the module keeps with a `secret` field whose last segment is `field`. */
function ownersOf(field: string, input: SecretSourcesInput): Array<{ entity: string; path: string }> {
  const owners: Array<{ entity: string; path: string }> = [];
  for (const [entityId, entity] of Object.entries(input.entities).sort(([left], [right]) => left.localeCompare(right))) {
    const kind = input.entityKind.get(entityId);
    if (!kind || kind === 'external' || kind === 'role') continue;
    const record = isRecord(entity) && isRecord(entity.record) ? entity.record : null;
    for (const path of secretPathsOf(record?.fields)) if (lastSegment(path) === field) owners.push({ entity: entityId, path });
  }
  return owners;
}

/**
 * For every request that calls an external usecase, the secret fields of the call input and where each comes from. Changes the request: `uses` gains the usecase
 * that reads the owner and `secretFrom` says which field is passed from which record. A request that already has the same source is left as it is.
 */
export function applySecretSources(input: SecretSourcesInput): SecretSourceProblem[] {
  const problems: SecretSourceProblem[] = [];
  for (const request of input.requests) {
    for (const usecaseId of [...request.uses]) {
      const usecase = input.usecases.find(item => item.usecaseId === usecaseId);
      if (!usecase?.call || input.entityKind.get(usecase.entity) !== 'external') continue;
      const [connectionId, operationId] = usecase.call.split('.');
      const catalog = input.catalogTexts[connectionId];
      const operation = catalog ? catalogOperations(catalog)?.find(item => item.operationId === operationId) : undefined;
      if (!catalog || !operation) continue;
      for (const param of topParams(catalog, operation.inputType).filter(item => !item.optional)) {
        const owners = ownersOf(param.name, input);
        if (owners.length === 0) continue;
        if (owners.length > 1) {
          problems.push({
            code: 'SECRET_OWNER_AMBIGUOUS',
            route: request.route,
            message: `Route ${request.route} calls ${usecase.usecaseId}, whose input ${param.name} is a secret field of more than one entity (${owners.map(owner => `${owner.entity}.${owner.path}`).join(', ')}). The code does not choose: say which record the key belongs to.`,
          });
          continue;
        }
        const [owner] = owners;
        const inputNames = input.routeInputs.get(request.route) ?? [];
        const reads = input.usecases.filter(item => item.entity === owner.entity && (item.operation === 'get' || item.operation === 'list'));
        const read = reads.find(item => item.operation === 'get') ?? reads[0];
        if (!inputNames.includes('id') || !read) {
          problems.push({
            code: 'SECRET_OWNER_NOT_READABLE',
            route: request.route,
            message: `Route ${request.route} calls ${usecase.usecaseId}, whose input ${param.name} is the secret ${owner.entity}.${owner.path}. The request must read that record by the id of the route on the server, and ${!inputNames.includes('id') ? 'the route input has no `id`' : `${owner.entity} has no get or list usecase`}.`,
          });
          continue;
        }
        const source: D1SecretSource = { usecase: usecase.usecaseId, field: param.name, entity: owner.entity, path: owner.path, idFrom: 'id', read: read.usecaseId };
        if (!request.uses.includes(read.usecaseId)) request.uses.push(read.usecaseId);
        const have = request.secretFrom ?? [];
        if (!have.some(item => item.usecase === source.usecase && item.field === source.field)) request.secretFrom = [...have, source];
      }
    }
  }
  return problems;
}
