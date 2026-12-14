/// <mls fileReference="_102021_/l2/helpers/l1Defs/mdmPortMap.ts" enhancement="_blank"/>

/**
 * Capability → MDM facade calls.
 * Copied as data from agentDefsL1 `mdmCapabilityCalls` (usecases50/mdmBinding.ts). Not imported from that agent.
 * Several calls on one capability are one port method, joined with `+` when the def is rendered.
 */
export const mdmPortMap: Record<string, readonly string[]> = {
  'read.byId': ['entity.get'],
  'locate.byDocument': ['findByDocument'],
  'locate.byContact': ['findByContact'],
  'locate.byName': ['listByType'],
  'locate.byTag': ['listByType'],
  'locate.users': ['identity.listUsers'],
  'listLinks': ['relatedOfMany'],
  'edit.platformFields': ['update'],
  'edit.moduleNamespace': ['update'],
  'register.createOrAttach': ['findByDocument', 'create', 'attachRole'],
  'inactivate': ['inactivate', 'reactivate'],
  'invite.login': ['invite'],
  'link.contact': ['link'],
};

/** One string the port def can store. The materializer splits on `+`. */
export function mdmPortMethod(capability: string): string | null {
  const calls = mdmPortMap[capability];
  return calls ? calls.join('+') : null;
}
