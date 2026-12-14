/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Io.ts" enhancement="_blank"/>

import type { D1ControllerGrant, D1ControllerProblem } from '/_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Contracts.js';
import { type D1RouteMark, serveControllerGrants } from '/_102021_/l2/helpers/l1Defs/d1Legacy/controllers60ServeGrants.js';
import { isRecord } from '/_102021_/l2/helpers/l1Defs/d1Legacy/d1Artifact.js';
import { isSafeToken, entityPath } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';
import { parseD1Source } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Source.js';
import { entityDeclaresAggregate, resolveAllowedFields } from '/_102021_/l2/helpers/l1Defs/disclosure.js';

/** Entity defs named by the ontology index. `read` receives the logical path of each entity file. */
export async function ontologyOf(
  moduleName: string,
  index: unknown,
  read: (logicalPath: string) => Promise<string | null>,
): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  if (!isRecord(index) || !Array.isArray(index.entities)) return out;
  for (const row of index.entities) {
    if (!isRecord(row) || typeof row.entityId !== 'string' || !isSafeToken(row.entityId)) continue;
    const text = await read(entityPath(moduleName, row.entityId));
    const parsed = text ? parseD1Source(text, 'defs') : null;
    if (isRecord(parsed)) out[row.entityId] = parsed;
  }
  return out;
}

/** `summaryOnly` is the L4 name of `fieldsOnly`. `aggregateOnly` stays, except on an entity the ontology already marks as an aggregate, where it is `fullRecord`. `aggregateOnly` with data scope `own` is an error. Any other mode is an error on the grant. */
export function accessGrantsOf(
  access: unknown,
  ontology: Record<string, unknown>,
  requests: readonly D1RouteMark[] = [],
): { grants: D1ControllerGrant[]; problems: D1ControllerProblem[] } {
  const synthetic = serveControllerGrants(requests);
  if (!isRecord(access) || !Array.isArray(access.grants)) return { grants: synthetic, problems: [] };
  const grants: D1ControllerGrant[] = [];
  const problems: D1ControllerProblem[] = [];
  for (const grant of access.grants) {
    if (!isRecord(grant) || typeof grant.grantId !== 'string' || typeof grant.actorRef !== 'string') continue;
    const disclosure = isRecord(grant.disclosure) ? grant.disclosure : {};
    const scope = isRecord(grant.dataScope) ? grant.dataScope : {};
    const declared = disclosure.mode;
    const known = declared === 'fullRecord' || declared === 'fieldsOnly' || declared === 'summaryOnly' || declared === 'aggregateOnly';
    if (!known) {
      problems.push({
        severity: 'error',
        code: 'DISCLOSURE_MODE',
        path: grant.grantId,
        message: `Grant ${grant.grantId} disclosure mode ${JSON.stringify(declared ?? null)} is not fullRecord, fieldsOnly, summaryOnly, or aggregateOnly.`,
      });
      continue;
    }
    if (declared === 'aggregateOnly' && scope.mode === 'own') {
      problems.push({
        severity: 'error',
        code: 'DISCLOSURE_MODE',
        path: grant.grantId,
        message: `Grant ${grant.grantId} disclosure mode aggregateOnly with data scope own is not covered.`,
      });
      continue;
    }
    const entityRefs = stringList(grant.entityRefs);
    const aggregateRecord = declared === 'aggregateOnly'
      && entityRefs.length > 0
      && entityRefs.every(entityId => entityDeclaresAggregate(ontology[entityId]));
    const mode = declared === 'summaryOnly' ? 'fieldsOnly' : aggregateRecord ? 'fullRecord' : declared;
    const allowedFields = stringList(disclosure.allowedFields);
    grants.push({
      grantId: grant.grantId,
      actorRef: grant.actorRef,
      entityRefs,
      disclosure: mode,
      allowedFields: mode === 'fieldsOnly'
        ? resolveAllowedFields({
          grantId: grant.grantId,
          entityRefs,
          allowedFields: Array.isArray(disclosure.allowedFields) ? allowedFields : undefined,
          deniedFields: stringList(disclosure.deniedFields),
        }, ontology)
        : allowedFields,
      anchorEntity: typeof scope.anchorEntity === 'string' ? scope.anchorEntity : '',
      scopeMode: typeof scope.mode === 'string' ? scope.mode : '',
    });
  }
  grants.push(...synthetic);
  return { grants, problems };
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}
