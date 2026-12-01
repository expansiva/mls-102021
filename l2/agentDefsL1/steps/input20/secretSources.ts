/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/secretSources.ts" enhancement="_blank"/>

// d1_351: a required field of the input of a call that is a `secret` field of an entity the module keeps (`details.accessKey` of TelegramBot, `accessKey` of
// the call) is not the screen's to send. The usecase of an entity kept outside takes the input of the call as its own (callInputs.ts), so the REQUEST that calls
// it reads the record that owns the secret, by the id of the route, on the server, and passes the field. The fields to carry a secret are the `inputSecrets` of the
// operation (and a required field that has the name of a secret). The owner is found first by name (the last segment of the secret path equals the field of the
// call); the name is not the only bridge: with no name that matches, every secret field of the entities the module keeps is a candidate. One candidate is the source;
// several are a closed choice the model makes (resolve25, a `callInput` gap); none is said (the code never stays silent). The id of the record is the field of the
// route input that names the owner (`id` or `<entity>Id`); with none or two, the gap is named.

import { catalogOperations } from '/_102021_/l2/agentMaterializeL1/emitters/connectionCatalog.js';
import { topParams } from '/_102021_/l2/agentDefsL1/steps/input20/deriveServe.js';
import type { D1CallInput, D1CallInputGap, D1SecretSource, D1SelectedRequest, D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { markedFields } from '/_102021_/l2/helpers/fieldMark/markedFields.js';

export interface SecretSourcesInput {
  usecases: readonly D1SelectedUsecase[];
  requests: D1SelectedRequest[];
  catalogTexts: Readonly<Record<string, string>>;
  entities: Readonly<Record<string, unknown>>;
  entityKind: ReadonlyMap<string, string>;
  /** The names of the fields of the input of each contract route, by route. */
  routeInputs: ReadonlyMap<string, readonly string[]>;
  /** The answers of resolve25 by unit (`usecase:<usecaseId>`): the owner chosen among several candidates. */
  answers?: ReadonlyMap<string, ReadonlyArray<{ path: string; choice: string }>>;
}

export interface SecretSourceProblem {
  code: 'SECRET_OWNER_NOT_READABLE' | 'INPUT_SECRET_WITHOUT_SOURCE';
  /** `error` stops the D1; `review` is written in the receipt and the module goes on. */
  severity: 'error' | 'review';
  route: string;
  message: string;
}

export interface SecretSourcesResult {
  problems: SecretSourceProblem[];
  /** d1_354: the field the request passes is the field of the INPUT of the usecase that makes the call (it does not read the owner: the request does). */
  callInputs: Array<{ usecaseId: string; input: D1CallInput }>;
  /** The fields with several candidate owners, for resolve25 (`callInput` gaps; the candidates are `secret:<Entity>.<path>`). */
  gaps: D1CallInputGap[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The paths of `fields` (nested through `fields`) marked `secret`, `onRequest` or `never`. */
export function secretPathsOf(fields: unknown, prefix = ''): string[] {
  return markedFields(fields, prefix).map(field => field.path);
}

function lastSegment(path: string): string {
  return path.slice(path.lastIndexOf('.') + 1);
}

/** Every marked field (`secret`, `onRequest` or `never`) of the entities the module keeps, by entity. `mark` is set only when it is not `secret` (d1_377). */
function storedSecrets(input: SecretSourcesInput): Array<{ entity: string; path: string; mark?: 'onRequest' | 'never' }> {
  const out: Array<{ entity: string; path: string; mark?: 'onRequest' | 'never' }> = [];
  for (const [entityId, entity] of Object.entries(input.entities).sort(([left], [right]) => left.localeCompare(right))) {
    const kind = input.entityKind.get(entityId);
    if (!kind || kind === 'external' || kind === 'role') continue;
    const record = isRecord(entity) && isRecord(entity.record) ? entity.record : null;
    for (const field of markedFields(record?.fields)) out.push({ entity: entityId, path: field.path, ...(field.mark === 'secret' ? {} : { mark: field.mark }) });
  }
  return out;
}

/** The field of the route input that holds the id of a record of `entity`: `id` or `<entity>Id` (first letter lower case). */
function idFieldOf(entity: string, inputNames: readonly string[]): string[] {
  const own = `${entity.charAt(0).toLowerCase()}${entity.slice(1)}Id`;
  return inputNames.filter(name => name === 'id' || name === own);
}

/**
 * For every request that calls an external usecase, where each secret field of the call input comes from. A request with one source changes: `uses` gains the usecase
 * that reads the owner and `secretFrom` says which field is passed from which record. Several candidate owners are returned as gaps for resolve25 until one is answered.
 */
export function applySecretSources(input: SecretSourcesInput): SecretSourcesResult {
  const result: SecretSourcesResult = { problems: [], gaps: [], callInputs: [] };
  const stored = storedSecrets(input);
  const gapped = new Set<string>();
  for (const request of input.requests) {
    for (const usecaseId of [...request.uses]) {
      const usecase = input.usecases.find(item => item.usecaseId === usecaseId);
      if (!usecase?.call || input.entityKind.get(usecase.entity) !== 'external') continue;
      const [connectionId, operationId] = usecase.call.split('.');
      const catalog = input.catalogTexts[connectionId];
      const operation = catalog ? catalogOperations(catalog)?.find(item => item.operationId === operationId) : undefined;
      if (!catalog || !operation) continue;
      const params = topParams(catalog, operation.inputType);
      const named = (field: string) => stored.filter(secret => lastSegment(secret.path) === field);
      // The fields that carry a secret: the declared `inputSecrets`, and a required field that has the name of a secret field.
      const fields = [...new Set([...operation.inputSecrets, ...params.filter(param => !param.optional && named(param.name).length > 0).map(param => param.name)])]
        .filter(field => params.some(param => param.name === field))
        .sort();
      for (const field of fields) {
        const byName = named(field);
        const candidates = byName.length > 0 ? byName : stored;
        if (candidates.length === 0) {
          result.problems.push({
            code: 'INPUT_SECRET_WITHOUT_SOURCE',
            severity: 'review',
            route: request.route,
            message: `Route ${request.route} calls ${usecase.usecaseId}, whose input ${field} is declared a secret (inputSecrets of ${usecase.call}), and no entity the module keeps has a secret field. Nothing reads it for the call: say where the key comes from.`,
          });
          continue;
        }
        let owner = candidates.length === 1 ? candidates[0] : undefined;
        if (!owner) {
          const answered = (input.answers?.get(`usecase:${usecase.usecaseId}`) ?? []).find(item => item.path === `${usecase.call}.${field}`);
          const choice = answered?.choice ?? '';
          if (choice === 'none') {
            result.problems.push({
              code: 'INPUT_SECRET_WITHOUT_SOURCE',
              severity: 'review',
              route: request.route,
              message: `Route ${request.route} calls ${usecase.usecaseId}, whose input ${field} is a secret, and resolve25 found no secret field of the module that holds it. Nothing reads it for the call: say where the key comes from.`,
            });
            continue;
          }
          const chosen = /^secret:([A-Za-z_]\w*)\.([\w.]+)$/u.exec(choice);
          owner = chosen ? candidates.find(item => item.entity === chosen[1] && item.path === chosen[2]) : undefined;
          if (!owner) {
            const key = `${usecase.usecaseId}\u0000${field}`;
            if (!gapped.has(key)) {
              gapped.add(key);
              const list = candidates.map(item => `secret:${item.entity}.${item.path}`);
              result.gaps.push({
                usecaseId: usecase.usecaseId,
                call: usecase.call,
                field,
                candidates: list,
                reason: `The usecase ${usecase.usecaseId} calls ${usecase.call}, and its input \`${field}\` is a secret that the request passes from a stored record (never from the screen). Which secret field of the module holds it? ${list.map(item => `- ${item}`).join(' ')}`,
              });
            }
            continue;
          }
        }
        const inputNames = input.routeInputs.get(request.route) ?? [];
        const ids = idFieldOf(owner.entity, inputNames);
        const reads = input.usecases.filter(item => item.entity === owner.entity && (item.operation === 'get' || item.operation === 'list'));
        const read = reads.find(item => item.operation === 'get') ?? reads[0];
        if (ids.length !== 1 || !read) {
          const why = ids.length === 0 ? `the route input (${inputNames.join(', ') || 'empty'}) has no field that holds the id of the ${owner.entity} (\`id\` or \`${owner.entity.charAt(0).toLowerCase()}${owner.entity.slice(1)}Id\`)` : ids.length > 1 ? `the route input has more than one field for the id of the ${owner.entity} (${ids.join(', ')})` : `${owner.entity} has no get or list usecase`;
          result.problems.push({
            code: 'SECRET_OWNER_NOT_READABLE',
            severity: 'error',
            route: request.route,
            message: `Route ${request.route} calls ${usecase.usecaseId}, whose input ${field} is the secret ${owner.entity}.${owner.path}. The request must read that record by the id of the route on the server, and ${why}.`,
          });
          continue;
        }
        const source: D1SecretSource = { usecase: usecase.usecaseId, field, entity: owner.entity, path: owner.path, idFrom: ids[0], read: read.usecaseId, ...(owner.mark ? { mark: owner.mark } : {}) };
        if (!result.callInputs.some(item => item.usecaseId === usecase.usecaseId && item.input.field === field)) result.callInputs.push({ usecaseId: usecase.usecaseId, input: { call: usecase.call, field, from: { kind: 'input', field } } });
        if (!request.uses.includes(read.usecaseId)) request.uses.push(read.usecaseId);
        const have = request.secretFrom ?? [];
        if (!have.some(item => item.usecase === source.usecase && item.field === source.field)) request.secretFrom = [...have, source];
      }
    }
  }
  return result;
}
