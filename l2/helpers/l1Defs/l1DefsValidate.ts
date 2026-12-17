/// <mls fileReference="_102021_/l2/helpers/l1Defs/l1DefsValidate.ts" enhancement="_blank"/>

import {
  L1_DEFS_SCHEMA_VERSION,
  type L1NamedDef,
} from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const STATUSES = ['needs', 'ready', 'unavailable'] as const;
const FROM_INPUT = /^input\.[A-Za-z_][\w.]*$/u;
const FROM_SESSION = /^session\.[A-Za-z_][\w.]*$/u;
const FROM_NEED = /^[A-Za-z_][\w]*\.[A-Za-z_][\w.[\]]*$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function need(errors: string[], ok: boolean, message: string): void {
  if (!ok) errors.push(message);
}

function stringField(errors: string[], value: unknown, label: string): void {
  need(errors, typeof value === 'string' && value.length > 0, `${label} must be a non-empty string`);
}

function stringArray(errors: string[], value: unknown, label: string): void {
  need(errors, Array.isArray(value) && value.every(item => typeof item === 'string'), `${label} must be an array of strings`);
}

function fromOk(from: string): boolean {
  return FROM_INPUT.test(from) || FROM_SESSION.test(from) || FROM_NEED.test(from);
}

function checkAuthority(errors: string[], value: unknown, label: string): void {
  if (!Array.isArray(value)) {
    errors.push(`${label} must be an array`);
    return;
  }
  value.forEach((item, index) => {
    const at = `${label} ${index}`;
    if (!isRecord(item)) {
      errors.push(`${at} must be an object`);
      return;
    }
    for (const key of ['actor', 'grant', 'entity', 'access', 'disclosure', 'for']) stringField(errors, item[key], `${at} ${key}`);
    need(errors, item.access === 'read' || item.access === 'write', `${at} access must be read or write`);
  });
}

/** English error list. Empty means the endpoint file matches the fase-3 shape. */
export function validateL1Endpoint(def: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(def)) return ['endpoint def must be an object'];
  need(errors, def.artifactType === 'l1Endpoint', 'artifactType must be l1Endpoint');
  need(errors, def.schemaVersion === L1_DEFS_SCHEMA_VERSION, `schemaVersion must be ${L1_DEFS_SCHEMA_VERSION}`);
  need(errors, def.generatedBy === 'agentDefsL1', 'generatedBy must be agentDefsL1');
  stringField(errors, def.page, 'page');
  stringField(errors, def.contract, 'contract');
  if (!Array.isArray(def.routes)) {
    errors.push('routes must be an array');
    return errors;
  }
  if (def.routes.some(isProseRoute)) {
    def.routes.forEach((route, index) => checkProseRoute(errors, route, index));
    return errors;
  }
  def.routes.forEach((route, index) => checkRoute(errors, route, index));
  return errors;
}

const PROSE_KEYS = ['route', 'function', 'contract', 'needs', 'usecases'] as const;

function isProseRoute(route: unknown): boolean {
  if (!isRecord(route)) return false;
  if (typeof route.function === 'string') return true;
  return Array.isArray(route.needs) && route.needs.length > 0 && route.needs.every(item => typeof item === 'string');
}

function checkProseRoute(errors: string[], route: unknown, index: number): void {
  const at = `routes ${index}`;
  if (!isRecord(route)) {
    errors.push(`${at} must be an object`);
    return;
  }
  for (const key of Object.keys(route)) {
    if (!(PROSE_KEYS as readonly string[]).includes(key)) errors.push(`${at} ${key} is not a field of the endpoint def`);
  }
  stringField(errors, route.route, `${at} route`);
  stringField(errors, route.function, `${at} function`);
  stringField(errors, route.contract, `${at} contract`);
  if (typeof route.route === 'string' && typeof route.function === 'string') {
    need(errors, route.function === route.route.replaceAll('.', '_'), `${at} function must be the route with dots replaced by underscores`);
  }
  if (!Array.isArray(route.needs)) errors.push(`${at} needs must be an array of strings`);
  else {
    need(errors, route.needs.length >= 1, `${at} needs must have at least one sentence`);
    route.needs.forEach((item, itemIndex) => need(errors, typeof item === 'string' && item.trim() !== '', `${at} needs ${itemIndex} must be a sentence`));
  }
  stringArray(errors, route.usecases, `${at} usecases`);
}

function checkRoute(errors: string[], route: unknown, index: number): void {
  const at = `routes ${index}`;
  if (!isRecord(route)) {
    errors.push(`${at} must be an object`);
    return;
  }
  stringField(errors, route.route, `${at} route`);
  need(errors, route.kind === 'qry' || route.kind === 'cmd', `${at} kind must be qry or cmd`);
  const status = route.status;
  need(errors, status === 'needs' || status === 'ready' || status === 'unavailable', `${at} status must be ${STATUSES.join(', ')}`);
  stringArray(errors, route.actors, `${at} actors`);
  checkNeeds(errors, route.needs, at);
  checkCalls(errors, route.calls, at, status);
  if (status === 'ready') {
    need(errors, isRecord(route.output), `${at} status ready requires output`);
    if (isRecord(route.output)) {
      for (const [leaf, origin] of Object.entries(route.output)) {
        need(errors, typeof origin === 'string' && FROM_NEED.test(origin), `${at} output ${leaf} must come from <as>.<path>`);
      }
    }
  } else if (route.output !== undefined) {
    need(errors, isRecord(route.output), `${at} output must be an object`);
  }
  checkAuthority(errors, route.authority, `${at} authority`);
  if (!Array.isArray(route.gaps)) errors.push(`${at} gaps must be an array`);
  else {
    route.gaps.forEach((gap, gapIndex) => {
      if (!isRecord(gap)) errors.push(`${at} gaps ${gapIndex} must be an object`);
      else {
        stringField(errors, gap.what, `${at} gaps ${gapIndex} what`);
        stringArray(errors, gap.basedOn, `${at} gaps ${gapIndex} basedOn`);
        stringField(errors, gap.cause, `${at} gaps ${gapIndex} cause`);
      }
    });
  }
  if (status === 'unavailable') checkUnavailable(errors, route.unavailable, at);
  else if (route.unavailable !== undefined) checkUnavailable(errors, route.unavailable, at);
}

function checkNeeds(errors: string[], needs: unknown, at: string): void {
  if (!Array.isArray(needs)) {
    errors.push(`${at} needs must be an array`);
    return;
  }
  needs.forEach((needItem, index) => {
    const label = `${at} needs ${index}`;
    if (!isRecord(needItem)) {
      errors.push(`${label} must be an object`);
      return;
    }
    stringField(errors, needItem.needId, `${label} needId`);
    stringField(errors, needItem.purpose, `${label} purpose`);
    if (!Array.isArray(needItem.params)) errors.push(`${label} params must be an array`);
    else {
      needItem.params.forEach((param, paramIndex) => {
        const paramAt = `${label} params ${paramIndex}`;
        if (!isRecord(param)) {
          errors.push(`${paramAt} must be an object`);
          return;
        }
        stringField(errors, param.name, `${paramAt} name`);
        stringField(errors, param.type, `${paramAt} type`);
        need(errors, typeof param.from === 'string' && fromOk(param.from), `${paramAt} from must be input.<path>, session.<x> or <needId>.<field>`);
      });
    }
    stringArray(errors, needItem.wants, `${label} wants`);
    need(errors, typeof needItem.writes === 'boolean', `${label} writes must be a boolean`);
    stringArray(errors, needItem.rules, `${label} rules`);
    if (needItem.paging === undefined) errors.push(`${label} paging is required (null when the output is not paged)`);
    else if (needItem.paging !== null) {
      const paging = needItem.paging;
      if (!isRecord(paging)) errors.push(`${label} paging must be null or an object`);
      else {
        need(errors, typeof paging.page === 'string' && FROM_INPUT.test(paging.page), `${label} paging page must be input.<path>`);
        need(errors, typeof paging.pageSize === 'string' && FROM_INPUT.test(paging.pageSize), `${label} paging pageSize must be input.<path>`);
        need(errors, Array.isArray(paging.leaves) && paging.leaves.length > 0 && paging.leaves.every(leaf => typeof leaf === 'string' && leaf.length > 0), `${label} paging leaves must be a non-empty array of output leaves`);
      }
    }
    if (needItem.computed !== undefined) {
      if (!Array.isArray(needItem.computed) || needItem.computed.length === 0) errors.push(`${label} computed must be a non-empty array when present`);
      else {
        needItem.computed.forEach((item, itemIndex) => {
          const itemAt = `${label} computed ${itemIndex}`;
          if (!isRecord(item)) {
            errors.push(`${itemAt} must be an object`);
            return;
          }
          stringField(errors, item.leaf, `${itemAt} leaf`);
          stringField(errors, item.how, `${itemAt} how`);
          stringArray(errors, item.rules, `${itemAt} rules`);
          need(errors, Array.isArray(item.from) && item.from.length > 0 && item.from.every(name => typeof name === 'string' && name.length > 0), `${itemAt} from must be a non-empty array of strings`);
        });
      }
    }
    if (!Array.isArray(needItem.interpretations)) errors.push(`${label} interpretations must be an array`);
    else {
      needItem.interpretations.forEach((item, itemIndex) => {
        const itemAt = `${label} interpretations ${itemIndex}`;
        if (!isRecord(item)) {
          errors.push(`${itemAt} must be an object`);
          return;
        }
        stringField(errors, item.reading, `${itemAt} reading`);
        need(errors, Array.isArray(item.basedOn) && item.basedOn.length > 0 && item.basedOn.every(name => typeof name === 'string' && name.length > 0), `${itemAt} basedOn must be a non-empty array of strings`);
        stringField(errors, item.cause, `${itemAt} cause`);
      });
    }
  });
}

function checkCalls(errors: string[], calls: unknown, at: string, status: unknown): void {
  if (!Array.isArray(calls)) {
    errors.push(`${at} calls must be an array`);
    return;
  }
  calls.forEach((call, index) => {
    const label = `${at} calls ${index}`;
    if (!isRecord(call)) {
      errors.push(`${label} must be an object`);
      return;
    }
    stringField(errors, call.as, `${label} as`);
    stringField(errors, call.needId, `${label} needId`);
    if (call.usecase === null) {
      need(errors, status !== 'ready', `${label} status ready requires a usecase`);
    } else if (!isRecord(call.usecase)) {
      errors.push(`${label} usecase must be an object or null`);
    } else {
      stringField(errors, call.usecase.name, `${label} usecase name`);
      stringField(errors, call.usecase.file, `${label} usecase file`);
    }
    need(errors, isRecord(call.args), `${label} args must be an object`);
    stringArray(errors, call.want, `${label} want`);
  });
}

function checkUnavailable(errors: string[], value: unknown, at: string): void {
  if (!isRecord(value)) {
    errors.push(`${at} unavailable must be an object`);
    return;
  }
  stringField(errors, value.code, `${at} unavailable code`);
  need(errors, value.status === 501, `${at} unavailable status must be 501`);
  stringField(errors, value.message, `${at} unavailable message`);
  stringField(errors, value.improve, `${at} unavailable improve`);
  const details = isRecord(value.details) ? value.details : null;
  need(errors, details !== null && Array.isArray(details.missing), `${at} unavailable details.missing must be a list`);
  if (details && Array.isArray(details.missing)) {
    for (const item of details.missing) {
      need(errors, isRecord(item) && typeof item.cause === 'string' && typeof item.what === 'string', `${at} unavailable details.missing items need cause and what`);
    }
  }
}

/** English error list. Empty means the use-case def matches the fase-3 shape. */
export function validateL1Usecase(def: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(def)) return ['usecase def must be an object'];
  need(errors, def.artifactType === 'l1Usecase', 'artifactType must be l1Usecase');
  need(errors, def.schemaVersion === L1_DEFS_SCHEMA_VERSION, `schemaVersion must be ${L1_DEFS_SCHEMA_VERSION}`);
  need(errors, def.generatedBy === 'agentDefsL1', 'generatedBy must be agentDefsL1');
  stringField(errors, def.usecaseId, 'usecaseId');
  stringField(errors, def.purpose, 'purpose');
  checkFields(errors, def.input, 'input');
  checkFields(errors, def.output, 'output');
  need(errors, isRecord(def.actor) && Object.values(def.actor).every(item => typeof item === 'string'), 'actor must be an argument object of strings');
  checkReads(errors, def.reads);
  checkChecks(errors, def.checks);
  if (!Array.isArray(def.computes)) errors.push('computes must be an array');
  else def.computes.forEach((item, index) => need(errors, isRecord(item), `computes ${index} must be an object`));
  checkWrites(errors, def.writes);
  checkEvents(errors, def.events);
  if (def.paging !== undefined) {
    need(errors, isRecord(def.paging) && typeof def.paging.order === 'number' && typeof def.paging.as === 'string' && def.paging.as.length > 0, 'paging must have order and as');
  }
  if (Array.isArray(def.writes) && def.writes.length > 0) stringField(errors, def.transaction, 'transaction (required when writes is not empty)');
  else if (def.transaction !== undefined) stringField(errors, def.transaction, 'transaction');
  checkAuthority(errors, def.authority, 'authority');
  checkServes(errors, def.serves);
  return errors;
}

function checkFields(errors: string[], value: unknown, label: string): void {
  if (!isRecord(value)) {
    errors.push(`${label} must be an object`);
    return;
  }
  for (const [name, field] of Object.entries(value)) {
    if (!isRecord(field)) errors.push(`${label} ${name} must be an object`);
    else stringField(errors, field.type, `${label} ${name} type`);
  }
}

function checkReads(errors: string[], value: unknown): void {
  if (!Array.isArray(value)) {
    errors.push('reads must be an array');
    return;
  }
  value.forEach((item, index) => {
    const at = `reads ${index}`;
    if (!isRecord(item)) {
      errors.push(`${at} must be an object`);
      return;
    }
    for (const key of ['as', 'entity', 'store', 'capability', 'port', 'function']) stringField(errors, item[key], `${at} ${key}`);
  });
}

function checkChecks(errors: string[], value: unknown): void {
  if (!Array.isArray(value)) {
    errors.push('checks must be an array');
    return;
  }
  value.forEach((item, index) => {
    const at = `checks ${index}`;
    if (!isRecord(item)) {
      errors.push(`${at} must be an object`);
      return;
    }
    if (item.error === 404) stringField(errors, item.grant, `${at} grant`);
    else if (item.error !== 409) stringField(errors, item.rule, `${at} rule`);
    stringField(errors, item.when, `${at} when`);
    need(errors, item.error === 404 || item.error === 403 || item.error === 422 || item.error === 409, `${at} error must be 404, 403, 422 or 409`);
  });
}

function checkWrites(errors: string[], value: unknown): void {
  if (!Array.isArray(value)) {
    errors.push('writes must be an array');
    return;
  }
  value.forEach((item, index) => {
    const at = `writes ${index}`;
    if (!isRecord(item)) {
      errors.push(`${at} must be an object`);
      return;
    }
    for (const key of ['entity', 'store', 'operation', 'port', 'function']) stringField(errors, item[key], `${at} ${key}`);
    need(errors, Array.isArray(item.fields) && item.fields.length > 0 && item.fields.every(field => typeof field === 'string' && field.length > 0), `${at} fields must be a non-empty array of field paths`);
  });
}

function checkEvents(errors: string[], value: unknown): void {
  if (!Array.isArray(value)) {
    errors.push('events must be an array');
    return;
  }
  value.forEach((item, index) => {
    if (!isRecord(item)) errors.push(`events ${index} must be an object`);
    else stringField(errors, item.eventId, `events ${index} eventId`);
  });
}

function checkServes(errors: string[], value: unknown): void {
  if (!Array.isArray(value)) {
    errors.push('serves must be an array');
    return;
  }
  value.forEach((item, index) => {
    const at = `serves ${index}`;
    if (!isRecord(item)) {
      errors.push(`${at} must be an object`);
      return;
    }
    stringField(errors, item.endpoint, `${at} endpoint`);
    stringField(errors, item.needId, `${at} needId`);
    if (!('args' in item)) errors.push(`${at} missing args`);
    else need(errors, isRecord(item.args) && Object.values(item.args).every(entry => typeof entry === 'string'), `${at} args must map each need param to a use-case input`);
    if ('output' in item) need(errors, isRecord(item.output) && Object.values(item.output).every(entry => typeof entry === 'string'), `${at} output must map each endpoint collection to a collection of the use case`);
  });
}

function endpointHasStatus(def: Record<string, unknown>): boolean {
  if (!Array.isArray(def.routes) || def.routes.length === 0) return false;
  return def.routes.every(route => isRecord(route) && (
    route.status === 'needs' || route.status === 'ready' || route.status === 'unavailable' || isProseRoute(route)
  ));
}

/**
 * Files of `l1Endpoint` or `l1Usecase` that are not the fase-3 shape:
 * missing the new schemaVersion, or an endpoint whose routes have no status.
 * The fase-3 run refuses these and does not delete them.
 */
export function legacyDefFiles(files: readonly L1NamedDef[]): string[] {
  const listed: string[] = [];
  for (const item of files) {
    if (!isRecord(item.def)) continue;
    const kind = item.def.artifactType;
    if (kind !== 'l1Endpoint' && kind !== 'l1Usecase') continue;
    const current = item.def.schemaVersion === L1_DEFS_SCHEMA_VERSION;
    const statusOk = kind === 'l1Usecase' || endpointHasStatus(item.def);
    if (!current || !statusOk) listed.push(item.file);
  }
  return listed;
}
