/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/join4.ts" enhancement="_blank"/>

import type { L1Authority, L1Call, L1EndpointDef, L1Gap, L1Need, L1Unavailable, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import { L1_DEFS_SCHEMA_VERSION } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { ACTOR_INPUT, SESSION_ACTOR_ORIGIN, derivedFieldsWritten, isActorParam, outputKeyFor, outputMiss, outputMissKind } from '/_102021_/l2/agentDefsL1/steps/fase3/usecases.js';
import { isHeldLeaf } from '/_102021_/l2/agentDefsL1/steps/fase3/needs.js';

/**
 * Convention 37, with the status the fase-3 spec fixes at 422. A gap stays in `l4Gap.`; an interpretation stays in `ambiguity.`;
 * a route the contract of the L2 and the use case cannot agree on stays in `l2Contract.` (it goes to the L2, not to the L4).
 */
export function unavailableOf(missing: string, improve?: string): L1Unavailable {
  const cause = improve && (improve.startsWith('l4Gap.') || improve.startsWith('ambiguity.') || improve.startsWith('l2Contract.')) ? improve : 'l4Gap.unplaced';
  return {
    code: 'ROUTE_UNAVAILABLE',
    status: 422,
    missing,
    improve: cause,
    convention: '37',
  };
}

export interface CloseRouteInput {
  routeId: string;
  kind: 'qry' | 'cmd';
  actors: string[];
  needs: readonly L1Need[];
  gaps: readonly L1Gap[];
  outputLeaves: readonly string[];
  derived: readonly string[];
  derivedByEntity: Readonly<Record<string, readonly string[]>>;
  moduleName: string;
  /** endpoint + needId → use-case name from the accepted decision. */
  decided: ReadonlyMap<string, string>;
  usecases: readonly L1UsecaseDef[];
}

export interface CloseRouteResult {
  errors: string[];
  def: L1EndpointDef | null;
  /** Every error is a cardinality difference: step 1 cannot change the contract, so the route goes to `unavailable` with no return. */
  unfixable?: boolean;
}

/** Step 4, by code. Fills each call from the decision and the use case, then closes `needs` into `ready`. */
export function closeRoute(input: CloseRouteInput): CloseRouteResult {
  const errors: string[] = [];
  const calls: L1Call[] = [];
  const byName = new Map(input.usecases.map(def => [def.usecaseId, def]));
  const writers = new Set<string>();
  const useKeys = new Map<string, Map<string, string>>();
  let cardinality = 0;
  const needKey = (needId: string): string => needId;
  for (const need of input.needs) {
    const name = input.decided.get(`${input.routeId}\n${need.needId}`);
    if (!name) {
      errors.push(`need ${need.needId} has no decision`);
      continue;
    }
    const def = byName.get(name);
    if (!def) {
      errors.push(`use case ${name} is missing`);
      continue;
    }
    const file = `${input.moduleName}/layer_2_application/usecases/${name}.defs.ts`;
    const serves = def.serves.find(item => item.endpoint === input.routeId && item.needId === need.needId);
    if (!serves) {
      errors.push(`need ${need.needId} has no serves on ${name}`);
      continue;
    }
    const args: Record<string, string> = {};
    for (const [paramName, inputName] of Object.entries(serves.args)) {
      const param = need.params.find(item => item.name === paramName);
      if (!param) {
        errors.push(`serves ${paramName} is not a parameter of ${need.needId}`);
        continue;
      }
      if (isActorParam(param)) {
        errors.push(`serves ${paramName} is the actor: the code passes it`);
        continue;
      }
      if (typeof inputName !== 'string' || !inputName) {
        errors.push(`serves ${paramName} does not name an input`);
        continue;
      }
      if (inputName === ACTOR_INPUT) {
        errors.push(`serves ${paramName} is mapped to ${ACTOR_INPUT}: it is the actor the endpoint passes, never a parameter`);
        continue;
      }
      args[inputName] = param.from;
    }
    // The actor of every use case is the session actor of the endpoint, not a parameter of the need.
    if (Object.prototype.hasOwnProperty.call(def.input, ACTOR_INPUT)) args[ACTOR_INPUT] = SESSION_ACTOR_ORIGIN;
    for (const inputName of Object.keys(args)) {
      if (!Object.prototype.hasOwnProperty.call(def.input, inputName)) errors.push(`argument ${inputName} is not an input of ${name}`);
    }
    for (const [inputName, field] of Object.entries(def.input)) {
      if (field.required && !Object.prototype.hasOwnProperty.call(args, inputName)) errors.push(`input ${inputName} has no argument`);
    }
    // A leaf a gap holds is no part of the call (convention 37): the use case was never asked for it.
    const asked = need.wants.filter(want => !isHeldLeaf(want, input.gaps));
    const keys = new Map<string, string>();
    for (const want of asked) {
      // The output of the use case is named by the domain: the want is fed by the key that matches its tail, with the same cardinality.
      const key = outputKeyFor(def.output, want, serves.output, true);
      if (!key) {
        errors.push(outputMiss(def.output, want, name, serves.output));
        if (outputMissKind(def.output, want, serves.output) === 'cardinality') cardinality += 1;
      } else keys.set(want, key);
    }
    useKeys.set(needKey(need.needId), keys);
    if (def.writes.length) writers.add(def.usecaseId);
    const writesRun = input.kind === 'cmd' || need.writes;
    if (writesRun) {
      for (const write of def.writes) {
        for (const field of derivedFieldsWritten(write, input.derivedByEntity)) errors.push(`derived ${field} of ${write.entity} is written`);
      }
    }
    calls.push({
      as: need.needId,
      needId: need.needId,
      usecase: { name, file },
      args,
      want: asked,
    });
  }
  if (input.kind === 'cmd' && writers.size > 1) errors.push('a command calls more than one use case that writes');
  const output: Record<string, string> = {};
  for (const leaf of input.outputLeaves) {
    // The want that is written as the leaf feeds it first; a looser match (the tail, a whole object) only when none is.
    let origin = '';
    let originKey = '';
    for (const exact of [true, false]) {
      for (const call of calls) {
        for (const want of call.want) {
          if (origin || (leaf === want) !== exact) continue;
          const path = wantPath(leaf, want);
          if (!path) continue;
          // The origin names the key of the use case output that feeds the want, not the name the endpoint gives it.
          const key = useKeys.get(call.needId)?.get(want);
          originKey = key && path === want ? key : path;
          origin = `${call.as}.${originKey}`;
        }
      }
    }
    // A held leaf has no origin: the route is partial there, and the gap says why.
    if (!origin && isHeldLeaf(leaf, input.gaps)) continue;
    if (!origin) errors.push(`output ${leaf} has no origin`);
    // A collection leaf fed by a field of a record (`ficha.id` for `planos[].id`) is the wrong origin. A key that is the whole collection (`widgets`) is fine.
    else if (leaf.includes('[]') && originKey.includes('.') && !originKey.includes('[]')) errors.push(`output ${leaf} is a leaf of a collection and its origin ${origin} is a field of a record, not of a collection`);
    else output[leaf] = origin;
  }
  const authority = mergeAuthority(input.kind, input.needs, calls, byName);
  if (errors.length) return { errors, def: null, ...(cardinality > 0 && cardinality === errors.length ? { unfixable: true } : {}) };
  const def: L1EndpointDef = {
    route: input.routeId,
    kind: input.kind,
    status: 'ready',
    actors: [...input.actors],
    needs: input.needs.map(need => ({ ...need, params: need.params.map(param => ({ ...param })), wants: [...need.wants], rules: [...need.rules] })),
    calls,
    output,
    authority,
    gaps: input.gaps.map(gap => ({ ...gap, basedOn: [...gap.basedOn] })),
  };
  const fileErrors = validateL1Endpoint({
    artifactType: 'l1Endpoint',
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1',
    page: 'page',
    contract: 'contract',
    routes: [def],
  });
  if (fileErrors.length) return { errors: fileErrors, def: null };
  return { errors: [], def };
}

/** Convention 34: grants of the reads and writes that run for this want. A query does not run writes. */
function mergeAuthority(
  kind: 'qry' | 'cmd',
  needs: readonly L1Need[],
  calls: readonly L1Call[],
  byName: ReadonlyMap<string, L1UsecaseDef>,
): L1Authority[] {
  const seen = new Set<string>();
  const out: L1Authority[] = [];
  for (const call of calls) {
    const def = call.usecase ? byName.get(call.usecase.name) : undefined;
    if (!def) continue;
    const need = needs.find(item => item.needId === call.needId);
    const running = new Set<string>();
    if (call.want.length) {
      for (const read of def.reads) {
        running.add(read.as);
        running.add(read.entity);
      }
    }
    const writesRun = kind === 'cmd' || need?.writes === true;
    if (writesRun) {
      for (const write of def.writes) running.add(write.entity);
    }
    for (const row of def.authority) {
      if (row.access === 'write' && !writesRun) continue;
      if (row.access === 'read' && !call.want.length) continue;
      if (!running.has(row.for) && !running.has(row.entity) && !call.want.includes(row.for)) continue;
      const key = [row.actor, row.grant, row.entity, row.access, row.disclosure, row.for].join('\0');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...row });
    }
  }
  return out;
}

/** The path inside the called record that feeds an output leaf: `want` is the leaf, the tail of the leaf, or a whole object that holds it. */
function wantPath(leaf: string, rawWant: string): string {
  // A want is the exact path of an output leaf now (`rows[].id`): it feeds that leaf as written.
  if (leaf === rawWant) return rawWant;
  const want = rawWant.replaceAll('[]', '');
  // A leaf of a collection is fed only by a want of a collection, and a leaf of a record by a want of a record: `id` is a field of the
  // record and of every collection it holds, and a tail match must not take one for the other.
  const sameShape = leaf.includes('[]') === rawWant.includes('[]');
  if (sameShape && (leaf === want || leaf.endsWith(`.${want}`))) return want;
  if (leaf.startsWith(`${want}.`)) return leaf.slice(want.length + 1);
  if (sameShape && want.endsWith(`.${leaf}`)) return leaf;
  return '';
}

