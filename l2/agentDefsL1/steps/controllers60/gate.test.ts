/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/gate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { seedControllerRequest } from '/_102021_/l2/agentDefsL1/steps/controllers60/fixtures/cases.js';
import { buildD1Controllers, grantUnionIssues } from '/_102021_/l2/agentDefsL1/steps/controllers60/gate.js';
import { outputViews } from '/_102021_/l2/helpers/l1Defs/requestTree.js';
import type { D1ControllerBuild, D1ControllerGrant, D1ControllerRequest, D1HandlerBinding } from '/_102021_/l2/agentDefsL1/steps/controllers60/contracts.js';

/** The frozen v2 seed and its renamed copy. Ids are read from the request, never named here. */
const SEEDS = [['controleEstoque-39a5166', 'controleEstoque'], ['ledgerBin-39a5166', 'ledgerBin']] as const;

function seed(): D1ControllerRequest {
  return seedControllerRequest(SEEDS[0][0], SEEDS[0][1]);
}

function errors(build: D1ControllerBuild): string {
  return build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ');
}

/**
 * The routes the controller would not serve: each is an ERROR `ROUTE_WITHOUT_HANDLER` (d1_195) and keeps the review
 * (`AUTHORITY_REQUIRED` here) that says why. Nothing else is an error in these builds.
 */
function droppedRoutes(build: D1ControllerBuild): string[] {
  const dropped = build.problems.filter(item => item.code === 'ROUTE_WITHOUT_HANDLER' && item.severity === 'error').map(item => item.path);
  for (const route of dropped) {
    assert.equal(build.problems.some(item => item.code === 'AUTHORITY_REQUIRED' && item.severity === 'review' && item.path === route), true, route);
    assert.equal(build.controllers.flatMap(item => item.handlers).some(item => item.route === route), false, route);
  }
  assert.equal(build.problems.filter(item => item.severity === 'error').every(item => item.code === 'ROUTE_WITHOUT_HANDLER'), true, errors(build));
  assert.equal(build.ok, dropped.length === 0, errors(build));
  return dropped;
}

/** A page with one query and one command, and the entity the query projects. */
function pageWithQueryAndCommand(request: D1ControllerRequest): { pageId: string; query: string; command: string; entity: string } {
  for (const page of request.pages) {
    const rows = (request.serviceRequests || []).filter(item => item.pageId === page.pageId);
    const query = rows.find(item => item.kind === 'qry' && item.outputs.length === 1);
    const command = rows.find(item => item.kind === 'cmd');
    if (query && command) return { pageId: page.pageId, query: query.route, command: command.route, entity: query.outputs[0].entity };
  }
  assert.fail('the seed has no page with one single-entity query and one command');
}

void test('each contract route is one handler of its page controller, an adapter with a verified session', () => {
  for (const [id, moduleName] of SEEDS) {
    const request = seedControllerRequest(id, moduleName);
    const build = buildD1Controllers(request);
    assert.equal(build.ok, true, `${id} ${errors(build)}`);
    assert.equal(build.llmCalls, 0);
    const selected = request.serviceRequests || [];
    assert.equal(build.measuredRoutes, selected.length);
    assert.equal(build.measuredPages, request.pages.length);
    assert.deepEqual(build.controllers.map(item => item.pageId), request.pages.map(item => item.pageId).sort());
    assert.equal(build.emit.filter(item => item.definition.artifactType === 'httpController').length, request.pages.length);
    const handlers = build.controllers.flatMap(item => item.handlers);
    assert.deepEqual(handlers.map(item => item.route).sort(), selected.map(item => item.route).sort());
    for (const handler of handlers) {
      assert.equal(handler.serviceFunction, handler.route);
      assert.equal(handler.usecaseId, '');
      assert.equal(handler.session, 'verified');
      assert.deepEqual(handler.steps, ['transport', 'session', 'authorize', 'call', 'project', 'bff']);
      assert.equal(handler.projection.envelope, 'passthrough');
      assert.equal(handler.grantIds.length > 0, true, handler.route);
    }
    const controllers = build.emit.filter(item => item.definition.artifactType === 'httpController');
    for (const item of controllers) {
      const files = item.pipeline[0]?.dependsFiles || [];
      assert.equal(files.filter(file => file.includes('/requests/')).length, 1, files.join(','));
      assert.equal(files.some(file => file.includes('/usecases/') || file.includes('/l2/')), false, files.join(','));
      assert.equal((item.pipeline[0]?.dependsOn || []).some(dep => dep.includes('repositoryAdapter')), false);
    }
    assert.equal(JSON.stringify(build.emit).includes('ctx.mdm'), false);
    assert.deepEqual(build.enumerations, []);
  }
});

void test('a disclosed field the page grant does not allow is not fixed by a grant of another actor', () => {
  const request = seed();
  const { pageId, query, entity } = pageWithQueryAndCommand(request);
  const row = (request.serviceRequests || []).find(item => item.route === query);
  const fields = outputViews(buildD1Controllers(seed()).services.find(item => item.pageId === pageId)?.requests.find(item => item.route === query)?.output ?? [])[0]?.fields || [];
  assert.ok(row && fields.length >= 2, query);
  const hidden = fields[fields.length - 1];
  const page = request.pages.find(item => item.pageId === pageId);
  assert.ok(page);
  const actor = page.actors[0];
  request.grants = [
    grant(`${actor}Narrow`, actor, [entity], 'fieldsOnly', fields.slice(0, -1).map(field => `${entity}.${field}`)),
    grant('otherActorFull', 'otherActor', [entity], 'fullRecord', []),
    ...request.grants.filter(item => !item.entityRefs.includes(entity)).map(item => ({ ...item })),
  ];
  const build = buildD1Controllers(request);
  const bound = handler(build.controllers.flatMap(item => item.handlers), query);
  assert.deepEqual(bound.grantIds, [`${actor}Narrow`]);
  assert.deepEqual(grantUnionIssues(page.actors, ['otherActorFull'], request.grants), ['otherActorFull']);
  assert.equal(build.problems.some(item => item.code === 'DISCLOSURE' && item.severity === 'review' && item.path === query && item.message.includes(hidden)), true, errors(build));
  // The grant of the entity was replaced: the routes of the other pages that lose their authority are dropped, not the routes of this page.
  const lost = droppedRoutes(build);
  assert.equal(lost.length > 0 && !lost.includes(query), true, lost.join(','));
  assert.equal(build.ok, false);
  assert.equal(bound.projection.fields.includes(hidden), false);
  assert.equal(JSON.stringify(build.services.find(item => item.pageId === pageId)?.requests.find(item => item.route === query)?.output).includes(`"field":"${hidden}"`), false);
});

void test('fieldsOnly covers a branch and its descendants, not its parent or a sibling', () => {
  const base = seed();
  const { query, entity } = pageWithQueryAndCommand(base);
  const pageId = (base.serviceRequests || []).find(item => item.route === query)?.pageId || '';
  const fields = outputViews(buildD1Controllers(seed()).services.find(item => item.pageId === pageId)?.requests.find(item => item.route === query)?.output ?? [])[0]?.fields || [];
  const nested = fields.filter(field => field.split('.').length >= 3);
  assert.ok(nested.length >= 2, fields.join(','));
  const branch = nested[0].split('.').slice(0, 2).join('.');
  const actor = base.pages.find(item => item.pageId === pageId)?.actors[0] || '';
  const narrow = (allowed: string[]): D1ControllerRequest => {
    const request = seed();
    request.grants = [
      grant('narrow', actor, [entity], 'fieldsOnly', allowed.map(field => `${entity}.${field}`)),
      ...request.grants.filter(item => !item.entityRefs.includes(entity)).map(item => ({ ...item })),
    ];
    return request;
  };

  const whole = buildD1Controllers(narrow(fields.map(field => field.split('.').slice(0, 2).join('.'))));
  const kept = handler(whole.controllers.flatMap(item => item.handlers), query);
  assert.equal(whole.problems.some(item => item.code === 'DISCLOSURE' && item.path === query), false, errors(whole));
  assert.deepEqual(kept.projection.fields, fields);

  const outside = fields.filter(field => !field.startsWith(`${branch}.`));
  const leaf = nested.filter(field => field.startsWith(`${branch}.`));
  const partial = buildD1Controllers(narrow([...outside, leaf[0]]));
  const cut = partial.problems.filter(item => item.code === 'DISCLOSURE' && item.path === query);
  if (leaf.length > 1) {
    assert.equal(cut.some(item => item.message.includes(leaf[1])), true, errors(partial));
    assert.equal(cut.every(item => item.severity === 'review'), true);
    // The disclosure is a review; the build only fails for the routes of other pages left without authority by the replaced grant.
    const lost = droppedRoutes(partial);
    assert.equal(lost.length > 0 && !lost.includes(query), true, lost.join(','));
  }
  assert.equal(cut.some(item => item.message.includes(leaf[0])), false);

  const parent = buildD1Controllers(narrow([...outside, branch.split('.')[0]]));
  assert.equal(parent.problems.some(item => item.code === 'DISCLOSURE' && item.path === query), false, errors(parent));
  const sibling = buildD1Controllers(narrow([...outside, `${branch}X`]));
  assert.equal(sibling.problems.some(item => item.code === 'DISCLOSURE' && item.path === query && item.message.includes(leaf[0])), true);
});

void test('fieldsOnly that omits the declared concurrency field still discloses it; a business field stays refused', () => {
  const request = withVersion(seed());
  const { pageId, query, entity } = pageWithQueryAndCommand(request);
  const fields = outputViews(buildD1Controllers(request).services.find(item => item.pageId === pageId)?.requests.find(item => item.route === query)?.output ?? [])[0]?.fields || [];
  assert.ok(fields.includes('version'), fields.join(','));
  const business = fields.find(field => field !== 'id' && field !== 'version');
  assert.ok(business, fields.join(','));
  const page = request.pages.find(item => item.pageId === pageId);
  assert.ok(page);
  const allowed = fields.filter(field => field !== 'version' && field !== business);
  request.grants = [
    grant(`${page.actors[0]}Narrow`, page.actors[0], [entity], 'fieldsOnly', allowed.map(field => `${entity}.${field}`)),
    ...request.grants.filter(item => !item.entityRefs.includes(entity)).map(item => ({ ...item })),
  ];
  const build = buildD1Controllers(request);
  const disclosed = build.problems.filter(item => item.code === 'DISCLOSURE' && item.path === query);
  assert.equal(disclosed.some(item => item.message.includes('version')), false, errors(build));
  assert.equal(disclosed.some(item => item.message.includes(business)), true, errors(build));
});

void test('version is refused when the entity does not declare it as a concurrency field', () => {
  const request = withVersion(seed());
  const { pageId, query, entity } = pageWithQueryAndCommand(request);
  const body = request.ontology?.[entity];
  const record = body && typeof body === 'object' && body !== null && 'record' in body ? (body as { record?: { fields?: Record<string, { derived?: boolean }> } }).record : undefined;
  assert.ok(record?.fields?.version);
  record.fields.version.derived = false;
  const fields = outputViews(buildD1Controllers(request).services.find(item => item.pageId === pageId)?.requests.find(item => item.route === query)?.output ?? [])[0]?.fields || [];
  const page = request.pages.find(item => item.pageId === pageId);
  assert.ok(page);
  request.grants = [
    grant(`${page.actors[0]}Narrow`, page.actors[0], [entity], 'fieldsOnly', fields.filter(field => field !== 'version').map(field => `${entity}.${field}`)),
    ...request.grants.filter(item => !item.entityRefs.includes(entity)).map(item => ({ ...item })),
  ];
  const build = buildD1Controllers(request);
  assert.equal(build.problems.some(item => item.code === 'DISCLOSURE' && item.path === query && item.message.includes('version')), true, errors(build));
});

void test('an empty contract is CONTRACT_UNPARSED and plans no handler', () => {
  const request = seed();
  const contract = request.contracts[0];
  contract.source = '';
  const build = buildD1Controllers(request);
  const problem = build.problems.find(item => item.code === 'CONTRACT_UNPARSED' && item.path === contract.path);
  assert.ok(problem, errors(build));
  assert.equal(build.controllers.some(item => item.pageId === contract.pageId), false);
  assert.equal(build.ok, false);
  assert.equal(build.emit.length, 0);
});

void test('an unclosed contract is CONTRACT_UNPARSED and plans no handler', () => {
  const request = seed();
  const contract = request.contracts[0];
  contract.source = contract.source.slice(0, Math.floor(contract.source.length / 2));
  const build = buildD1Controllers(request);
  const problem = build.problems.find(item => item.code === 'CONTRACT_UNPARSED' && item.path === contract.path);
  assert.ok(problem, errors(build));
  assert.equal(build.controllers.some(item => item.pageId === contract.pageId), false);
  assert.equal(build.ok, false);
  assert.equal(build.emit.length, 0);
});

void test('a foreign contract is CONTRACT_UNPARSED and plans no handler', () => {
  const moved = seed();
  const [first, second] = moved.contracts;
  assert.ok(first && second);
  first.source = second.source;
  const foreign = buildD1Controllers(moved);
  assert.equal(foreign.problems.some(item => item.code === 'CONTRACT_UNPARSED' && item.path === first.path && item.message.includes(second.pageId)), true, JSON.stringify(foreign.problems));
  assert.equal(foreign.controllers.some(item => item.pageId === first.pageId), false);
  assert.equal(foreign.ok, false);
  assert.equal(foreign.emit.length, 0);
});

void test('negatives: stale file, unreadable file, no authority', () => {
  const request = seed();
  const pageId = request.pages[0].pageId;
  const ghost = `${request.moduleName}.${pageId}.ghost`;
  request.existing = [{ pageId, routes: [ghost], handlers: [], unreadable: false }];
  const staled = buildD1Controllers(request);
  assert.equal(staled.problems.some(item => item.code === 'STALE_ARTIFACT' && item.message.includes(ghost)), true);
  assert.deepEqual(staled.controllers.find(item => item.pageId === pageId)?.staleRoutes, [ghost]);
  assert.equal(staled.emit.length, 0);

  const unreadable = seed();
  unreadable.existing = [{ pageId, routes: [], handlers: [], unreadable: true }];
  const broken = buildD1Controllers(unreadable);
  assert.equal(broken.problems.some(item => item.code === 'STALE_ARTIFACT' && item.message.includes('did not parse')), true);
  assert.equal(broken.ok, false);

  const open = seed();
  open.pages[0].actors = [];
  const unauthorised = buildD1Controllers(open);
  const routes = (open.serviceRequests || []).filter(item => item.pageId === pageId).map(item => item.route);
  assert.equal(unauthorised.problems.some(item => item.code === 'AUTHORITY_REQUIRED' && item.severity === 'review' && item.message.includes('No permissive fallback')), true);
  for (const route of routes) {
    assert.equal(unauthorised.controllers.flatMap(item => item.handlers).some(item => item.route === route), false, route);
    const row = unauthorised.services.flatMap(item => item.requests).find(item => item.route === route);
    assert.equal(row?.output.length, 1);
    assert.equal(row?.output[0].kind, 'unresolved');
    assert.equal(row?.output[0].kind === 'unresolved' && row.output[0].path, route);
  }
  // Every route of the page without actors is dropped, with its review, and that is an error.
  assert.deepEqual(droppedRoutes(unauthorised).sort(), [...routes].sort());
  assert.equal(unauthorised.ok, false);

  const noGrant = seed();
  noGrant.grants = [];
  const ungranted = buildD1Controllers(noGrant).problems.filter(item => item.code === 'AUTHORITY_REQUIRED');
  for (const item of noGrant.serviceRequests || []) assert.equal(ungranted.some(problem => problem.path === item.route), true, item.route);
});

void test('an update keeps the done handlers of the same page and plans the others fresh', () => {
  const request = seed();
  const { pageId, query, command } = pageWithQueryAndCommand(request);
  const row = (request.serviceRequests || []).find(item => item.route === query);
  assert.ok(row);
  for (const usecase of request.usecases) if (row.uses.includes(usecase.usecaseId)) usecase.status = 'done';
  // The grants of the L4 access artifact: the technical callers of a pseudo-page belong to that page, not to this one.
  const original = request.grants.filter(item => !item.actorRef.startsWith('module:') && !item.actorRef.startsWith('connection:')).map(item => item.grantId);
  const extra = { ...request.grants[0], grantId: `${request.grants[0].grantId}Extra`, entityRefs: [...request.grants[0].entityRefs], allowedFields: [] };
  request.grants.push(extra);
  request.existing = [{
    pageId,
    routes: [query],
    handlers: [{ route: query, kind: 'query', usecaseId: '', serviceFunction: query, grantIds: [...original] }],
    unreadable: false,
  }];
  const build = buildD1Controllers(request);
  assert.equal(build.ok, true, errors(build));
  const kept = handler(build.controllers.flatMap(item => item.handlers), query);
  const fresh = handler(build.controllers.flatMap(item => item.handlers), command);
  assert.equal(kept.status, 'done');
  assert.equal(kept.preserved, true);
  assert.deepEqual(kept.grantIds, original);
  assert.equal(fresh.preserved, false);
  assert.deepEqual(fresh.grantIds, [...original, extra.grantId]);
  const emitted = build.emit.find(item => item.definition.artifactType === 'httpController' && item.definition.artifactId === pageId);
  const data = emitted?.definition.data as { handlers: Array<{ route: string; grantIds: string[] }> };
  assert.deepEqual(data.handlers.find(item => item.route === query)?.grantIds, original);

  // d1_381: usecases done and no handler on disk: the contract gained the route over usecases that already existed. It is a new route (its handler is made), not a refusal.
  const missing = seed();
  for (const usecase of missing.usecases) if (row.uses.includes(usecase.usecaseId)) usecase.status = 'done';
  const created = buildD1Controllers(missing);
  assert.equal(created.problems.some(item => item.code === 'HANDLER_MISSING'), false, errors(created));
  assert.equal(created.ok, true, errors(created));
  const madeHere = handler(created.controllers.flatMap(item => item.handlers), query);
  assert.equal(madeHere.status, 'toCreate');
  assert.equal(madeHere.preserved, false);
  assert.equal(madeHere.grantIds.length > 0, true);

  const changed = seed();
  for (const usecase of changed.usecases) if (row.uses.includes(usecase.usecaseId)) usecase.status = 'done';
  changed.existing = [{
    pageId,
    routes: [query],
    handlers: [{ route: query, kind: 'query', usecaseId: '', serviceFunction: `${query}Other`, grantIds: [...original] }],
    unreadable: false,
  }];
  assert.equal(buildD1Controllers(changed).problems.some(item => item.code === 'STALE_ARTIFACT' && item.path === query), true);
});

// d1_381: only a done route with NO handler on disk changed (it is new). Every route that has its handler stays done and preserved, with the grants of the file.
void test('with every usecase done and every handler on disk, every route stays done and preserved (nothing becomes new)', () => {
  const request = seed();
  const fresh = buildD1Controllers(seed());
  for (const usecase of request.usecases) usecase.status = 'done';
  request.existing = request.pages.map(page => {
    const handlers = fresh.controllers.find(item => item.pageId === page.pageId)?.handlers || [];
    return { pageId: page.pageId, routes: handlers.map(item => item.route), handlers: handlers.map(item => ({ route: item.route, kind: item.kind, usecaseId: '', serviceFunction: item.serviceFunction, grantIds: [...item.grantIds] })), unreadable: false };
  });
  const build = buildD1Controllers(request);
  const handlers = build.controllers.flatMap(item => item.handlers);
  assert.equal(handlers.length > 0, true);
  assert.equal(build.problems.some(item => item.code === 'HANDLER_MISSING'), false, errors(build));
  for (const item of handlers) {
    assert.equal(item.status, 'done', item.route);
    assert.equal(item.preserved, true, item.route);
  }
});

void test('removing one route keeps the page controller; removing the page reports its def', () => {
  const request = seed();
  const { pageId, command } = pageWithQueryAndCommand(request);
  const contract = request.contracts.find(item => item.pageId === pageId);
  assert.ok(contract);
  contract.source = withoutRoute(contract.source, command);
  request.serviceRequests = (request.serviceRequests || []).filter(item => item.route !== command);
  const defPath = `l1/${request.moduleName}/layer_1_external/adapters/http/controllers/${pageId}.defs.ts`;
  request.existing = [{ pageId, routes: (request.serviceRequests || []).filter(item => item.pageId === pageId).map(item => item.route).concat(command), handlers: [], unreadable: false }];
  request.removedRoutes = [{ route: command, pageId, defPath, contentHash: `sha256:${'ab'.repeat(32)}` }];
  const build = buildD1Controllers(request);
  assert.equal(build.ok, true, errors(build));
  const handlers = build.controllers.find(item => item.pageId === pageId)?.handlers || [];
  assert.equal(handlers.some(item => item.route === command), false);
  assert.ok(handlers.length >= 1);
  assert.equal(build.removals.length, 0);
  assert.equal(build.emit.some(item => item.definition.artifactType === 'httpController' && item.definition.artifactId === pageId), true);

  const gone = seed();
  const routes = (gone.serviceRequests || []).filter(item => item.pageId === pageId);
  gone.contracts = gone.contracts.filter(item => item.pageId !== pageId);
  gone.pages = gone.pages.filter(item => item.pageId !== pageId);
  gone.serviceRequests = (gone.serviceRequests || []).filter(item => item.pageId !== pageId);
  gone.removedRoutes = routes.map(item => ({ route: item.route, pageId, defPath, contentHash: `sha256:${'cd'.repeat(32)}` }));
  const empty = buildD1Controllers(gone);
  assert.equal(empty.ok, true, errors(empty));
  assert.equal(empty.emit.some(item => item.definition.artifactId === pageId), false);
  assert.equal(empty.removals.length, 1);
  assert.match(empty.removals[0].outputTs[0] || '', new RegExp(`${pageId}\\.ts$`));
  assert.ok(empty.emit.length > 0);
});

/** Drops one route block from a v2 contract text. */
function withoutRoute(source: string, route: string): string {
  const start = source.indexOf(`  '${route}': {`);
  assert.ok(start >= 0, route);
  const end = source.indexOf('\n  };\n', start);
  assert.ok(end > start, route);
  return source.slice(0, start) + source.slice(end + '\n  };\n'.length);
}

/** Puts `version` on every output interface that already projects `id`. */
function withVersion(request: D1ControllerRequest): D1ControllerRequest {
  for (const contract of request.contracts) {
    contract.source = contract.source.replaceAll('id: string;', 'id: string;\n  version: number;');
  }
  return request;
}

function grant(
  grantId: string,
  actorRef: string,
  entityRefs: string[],
  disclosure: 'fieldsOnly' | 'fullRecord',
  allowedFields: string[],
): D1ControllerGrant {
  return { grantId, actorRef, entityRefs, disclosure, allowedFields, anchorEntity: '', scopeMode: 'organization' };
}

function handler(handlers: D1HandlerBinding[], route: string): D1HandlerBinding {
  const found = handlers.find(item => item.route === route);
  assert.ok(found, route);
  return found;
}

void test('d1_63: a calculated value leaves only under fullRecord; otherwise COMPUTED_NOT_DISCLOSED names route and path', () => {
  const base = seed();
  const { pageId, query, entity } = pageWithQueryAndCommand(base);
  const fields = outputViews(buildD1Controllers(seed()).services.find(item => item.pageId === pageId)?.requests.find(item => item.route === query)?.output ?? [])[0]?.fields || [];
  const actor = base.pages.find(item => item.pageId === pageId)?.actors[0] || '';
  const calculated = fields[fields.length - 1];
  const withComputed = (mode: 'fieldsOnly' | 'fullRecord'): D1ControllerRequest => {
    const request = seed();
    const row = (request.serviceRequests || []).find(item => item.route === query);
    assert.ok(row, query);
    row.outputs[0].computed = [calculated];
    request.grants = [
      grant('only', actor, [entity], mode, mode === 'fieldsOnly' ? [entity] : []),
      ...request.grants.filter(item => !item.entityRefs.includes(entity)).map(item => ({ ...item })),
    ];
    return request;
  };
  const closed = buildD1Controllers(withComputed('fieldsOnly'));
  assert.equal(closed.problems.some(item => item.code === 'COMPUTED_NOT_DISCLOSED' && item.path === query && item.message === `COMPUTED_NOT_DISCLOSED: ${query} ${calculated}`), true, errors(closed));
  assert.equal(closed.problems.some(item => item.code === 'DISCLOSURE' && item.path === query), false, errors(closed));
  assert.equal(closed.problems.find(item => item.code === 'COMPUTED_NOT_DISCLOSED')?.severity, 'review');
  const lost = droppedRoutes(closed);
  assert.equal(lost.length > 0 && !lost.includes(query), true, lost.join(','));
  assert.equal(closed.ok, false);
  const closedRow = closed.services.flatMap(item => item.requests).find(item => item.route === query);
  assert.equal(closedRow?.output.some(node => node.kind === 'computed' && node.path.endsWith(calculated)), false);
  assert.equal(closedRow?.output.some(node => node.kind === 'unresolved' && node.reason.includes(calculated)), true);
  const open = buildD1Controllers(withComputed('fullRecord'));
  assert.equal(open.problems.some(item => item.path === query && (item.code === 'COMPUTED_NOT_DISCLOSED' || item.code === 'DISCLOSURE')), false, errors(open));
});

const CONNECTION = 'cm';

function connectionRequest(withGrant: boolean): D1ControllerRequest {
  const moduleName = 'agents';
  return {
    project: 102099,
    moduleName,
    pages: [{
      pageId: CONNECTION,
      actors: [`connection:${CONNECTION}`],
      defPath: `l1/${moduleName}/layer_1_external/adapters/http/controllers/${CONNECTION}.defs.ts`,
    }],
    usecases: [{
      usecaseId: 'AgentExecution_create',
      entity: 'AgentExecution',
      operation: 'create',
      status: 'toCreate',
      functionName: 'AgentExecution_create',
      defPath: `l1/${moduleName}/layer_2_application/usecases/AgentExecution_create.defs.ts`,
    }],
    grants: withGrant ? [{
      grantId: 'connection_cm',
      actorRef: `connection:${CONNECTION}`,
      entityRefs: [],
      disclosure: 'fullRecord',
      allowedFields: [],
      anchorEntity: '',
      scopeMode: 'organization',
    }] : [],
    relationships: [],
    contracts: [],
    existing: [],
    enumerations: [],
    accessRead: true,
    actorsRead: true,
    serviceRequests: [
      {
        route: 'agents.cm.record',
        pageId: CONNECTION,
        kind: 'cmd',
        uses: ['AgentExecution_create'],
        outputs: [],
        params: [],
        serves: 'cm.record',
      },
      {
        route: 'agents.cm.describe',
        pageId: CONNECTION,
        kind: 'qry',
        uses: [],
        outputs: [],
        params: [],
        serves: 'cm.describe',
      },
    ],
  };
}

void test('a connection page emits a controller and a request service without an L2 contract', () => {
  const build = buildD1Controllers(connectionRequest(true));
  assert.equal(build.ok, true, errors(build));
  const service = build.services.find(item => item.pageId === CONNECTION);
  assert.ok(service?.definition);
  assert.deepEqual(service.requests.map(row => row.route), ['agents.cm.describe', 'agents.cm.record']);
  assert.equal(service.requests.every(row => Boolean(row.serves) && row.output.length === 0), true);
  const controller = build.controllers.find(item => item.pageId === CONNECTION);
  const handlers = (controller?.definition?.data as { handlers?: Array<Record<string, unknown>> }).handlers || [];
  assert.equal(handlers.length, 2);
  for (const handler of handlers) {
    assert.deepEqual(Object.keys(handler).sort(), ['grantIds', 'kind', 'route', 'serviceFunction']);
    assert.deepEqual(handler.grantIds, ['connection_cm']);
    assert.equal(handler.serviceFunction, handler.route);
  }
  const deps = controller?.definition?.dependencies || [];
  assert.equal(deps.some(path => path.includes('/scope/accessScope.defs.ts')), true);
  assert.equal(deps.some(path => path.includes('/auth/authorityMap.defs.ts')), true);
  const plain = seed();
  const plainBuild = buildD1Controllers(plain);
  assert.equal(plainBuild.ok, true, errors(plainBuild));
  assert.equal(plainBuild.services.some(item => item.requests.some(row => row.serves)), false);
  assert.deepEqual(plainBuild.controllers.map(item => item.pageId), plain.pages.map(item => item.pageId).sort());
});

void test('a page handler without a contract stays INVALID_REF, and a connection without a grant stays AUTHORITY_REQUIRED', () => {
  const page = seed();
  const contract = page.contracts[0];
  assert.ok(contract);
  contract.source = contract.source.replace(
    /enhancement="_blank"\/>\n\n/,
    'enhancement="_blank"/>\n\nexport interface ExtraContracts {\n  ready: boolean;\n}\n\n',
  );
  const broken = buildD1Controllers(page);
  assert.equal(broken.problems.some(item => item.code === 'INVALID_REF' && item.path && contract.source !== ''), true, errors(broken));
  const open = buildD1Controllers(connectionRequest(false));
  assert.equal(open.problems.some(item => item.code === 'AUTHORITY_REQUIRED'), true, errors(open));
  assert.equal(open.controllers.find(item => item.pageId === CONNECTION)?.handlers.length || 0, 0);
});

void test('d1_262: a route the contract of the page no longer has is dropped from a controller the D1 owns; a route the contract still has, or any route of a controller it does not own, stays stale', () => {
  const ghostOf = (request: ReturnType<typeof seed>) => {
    const pageId = request.contracts[0].pageId;
    return { pageId, ghost: `${request.moduleName}.${pageId}.listMyConductHistory` };
  };
  // Owned (the plan recomposes it): the route that left the contract is not stale and the controller is written without it.
  const owned = seed();
  const { pageId, ghost } = ghostOf(owned);
  owned.existing = [{ pageId, routes: [ghost], handlers: [], unreadable: false }];
  owned.plannedActions = { [pageId]: 'recompose' };
  const built = buildD1Controllers(owned);
  assert.equal(built.problems.some(item => item.code === 'STALE_ARTIFACT'), false, JSON.stringify(built.problems));
  assert.equal(built.problems.some(item => item.code === 'ROUTE_LEFT_CONTRACT' && item.severity === 'review' && item.message.includes(ghost)), true);
  assert.deepEqual(built.controllers.find(item => item.pageId === pageId)?.staleRoutes, []);
  assert.equal(built.controllers.find(item => item.pageId === pageId)?.handlers.some(handler => handler.route === ghost), false);
  // `update` is owned too.
  const updated = seed();
  updated.existing = [{ pageId, routes: [ghost], handlers: [], unreadable: false }];
  updated.plannedActions = { [pageId]: 'update' };
  assert.equal(buildD1Controllers(updated).problems.some(item => item.code === 'STALE_ARTIFACT'), false);
  // Not owned (no plan, or `create`/`conflict`): nothing says the route had a contract to leave. Still stale.
  for (const action of [undefined, 'create', 'conflict', 'preserve']) {
    const other = seed();
    other.existing = [{ pageId, routes: [ghost], handlers: [], unreadable: false }];
    if (action) other.plannedActions = { [pageId]: action };
    const refused = buildD1Controllers(other);
    assert.equal(refused.problems.some(item => item.code === 'STALE_ARTIFACT' && item.message.includes(ghost)), true, String(action));
    assert.deepEqual(refused.controllers.find(item => item.pageId === pageId)?.staleRoutes, [ghost]);
  }
  // Owned, but the route is one the contract still has and nothing selects: stale, the gate stays.
  const kept = seed();
  const route = (kept.serviceRequests || []).find(item => item.pageId === pageId)!.route;
  kept.serviceRequests = (kept.serviceRequests || []).filter(item => item.route !== route);
  kept.existing = [{ pageId, routes: [route], handlers: [], unreadable: false }];
  kept.plannedActions = { [pageId]: 'recompose' };
  assert.equal(buildD1Controllers(kept).problems.some(item => item.code === 'STALE_ARTIFACT' && item.message.includes(route)), true);
});
