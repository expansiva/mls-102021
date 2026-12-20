/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/shared/sessionPaths.ts" enhancement="_blank"/>

/**
 * `session.*` paths an endpoint may name. Measured on `RequestSessionContext` and `PlatformSessionPerson`
 * in the runtime contracts: the person lives under `person`, and the actor, company, unit, scope,
 * workspace and channel are the scalar (or the one array the route already names) leaves of the session.
 */
export const SESSION_PATHS = [
  'session.person.mdmId',
  'session.person.email',
  'session.person.name',
  'session.actorId',
  'session.activeCompanyId',
  'session.activeUnitId',
  'session.actorScope',
  'session.workspaceId',
  'session.via',
  // the organization the request acts for (RequestOrganizationContext): where a value of the locale of the installation comes from, never from the UI language
  'session.organization.countryCode',
  'session.organization.currency',
  'session.organization.timezone',
] as const;

/**
 * Scalar leaves of the same interfaces that are not a session path, and why.
 * The test that reads the runtime contracts fails when a new scalar leaf is neither listed nor explained here.
 */
export const SESSION_PATH_OMITTED: Readonly<Record<string, string>> = {
  'businessContext.activeCompanyId': 'same value as session.activeCompanyId',
  'businessContext.activeUnitId': 'same value as session.activeUnitId',
  'actorSession.actorId': 'same value as session.actorId',
  'actorSession.scope': 'array; the endpoint names session.actorScope',
  'currentWorkspace.workspaceId': 'same value as session.workspaceId',
  'project.projectId': 'installation identity, not the actor of a business operation',
  'project.domain': 'installation identity, not the actor of a business operation',
  'project.port': 'installation identity, not the actor of a business operation',
  'project.databaseName': 'installation identity, not the actor of a business operation',
  'project.environment': 'installation identity, not the actor of a business operation',
  'project.studioEnabled': 'installation identity, not the actor of a business operation',
};
