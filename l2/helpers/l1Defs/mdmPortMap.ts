/// <mls fileReference="_102021_/l2/helpers/l1Defs/mdmPortMap.ts" enhancement="_blank"/>

import type { PortCall } from '/_102021_/l2/helpers/l1Defs/portSignatures.js';

/**
 * Capability → steps named in the mdm catalog phrase between the first and the second ` · `.
 * `does` is copied from that phrase. Where the phrase names no method, the id is in `MDM_HOW_UNCLEAR` and is not here.
 */
export const mdmPortMap: Record<string, readonly PortCall[]> = {
  'read.byId': [
    { call: 'get', does: 'over the index plus the document store, O(1) each' },
    { call: 'getMany', does: 'over the index plus the document store, O(1) each' },
    { call: 'hydrateMany', does: 'over the index plus the document store, O(1) each' },
  ],
  'locate.byDocument': [{ call: 'findByDocument', does: 'loads the index and filters in JS' }],
  'locate.byContact': [{ call: 'findByContact', does: 'loads every ContactChannel record' }],
  'locate.byDocumentField': [{ call: 'locate.byTag', does: 'already answers without any of that' }],
  'locate.byName': [
    { call: 'listByType', does: 'narrows by subtype and status' },
    { call: 'inMemory', does: 'matches the name' },
  ],
  'locate.byTag': [
    { call: 'mdm.tag.findByTag', does: 'over the index idx_mdm_tag_lookup on (entityType, tag, module)' },
    { call: 'locate.byLogin', does: "is nothing but the namespace 'login'" },
  ],
  'locate.users': [
    { call: 'ctx.mdm.identity.listUsers', does: 'filters a folded literal name, status Active by default or Inactive, Merged, Blocked or all, and one role tag with or without that tag' },
  ],
  'listLinks': [
    { call: 'relationship.list', does: 'and relatedOfMany' },
    { call: 'relatedOfMany', does: 'relatedOfMany' },
  ],
  'edit.platformFields': [{ call: 'entity.update', does: 'touching an identification field also rewrites the index row' }],
  'edit.moduleNamespace': [
    { call: 'attachRole', does: 'or update carrying the module key' },
    { call: 'update', does: 'carrying the module key' },
  ],
  'register.createOrAttach': [
    { call: 'locate.byDocument', does: 'locate.byDocument' },
    { call: 'create', does: 'when absent' },
    { call: 'attachRole', does: 'writes details[moduleId], the tag, the audit row and the recomputed compact refs' },
  ],
  'register.asProspect': [
    { call: 'prospect.create', does: 'with promotionSource and ttlExpiresAt' },
    { call: 'promoteToEntity', does: 'keeping the same mdmId' },
  ],
  'inactivate': [{ call: 'reactivate', does: 'undoes it' }],
  'merge': [{ call: 'mergeEntity', does: 'sets status Merged and mergedInto, but the facade neither exports nor routes it' }],
  'delete': [{ call: 'entity.delete', does: 'error MDM_DELETE_BLOCKED_BY_RELATIONSHIPS' }],
  'link': [{ call: 'link', does: 'the engine recomputes the compact keys on both sides' }],
  'unlink': [{ call: 'unlink', does: 'sets status Inactive' }],
  'link.contact': [
    { call: 'create', does: 'a ContactChannel record' },
    { call: 'link', does: 'it with HasContact' },
    { call: 'relationshipRefs.contacts', does: 'relationshipRefs.contacts' },
  ],
  'config.kv': [
    { call: 'mdm.kv.get', does: 'and mdm.kv.put over mdm_kv' },
    { call: 'mdm.kv.put', does: 'over mdm_kv, a shared table keyed by one `key` column' },
  ],
  'invite.login': [{ call: 'identity.invite', does: 'writes the mdm_tag login row and calls collab-auth' }],
  'register.self': [{ call: 'POST /session/register', does: 'reads the e-mail and the name from the resolved session, never from the body, and does not send an invite' }],
  'accessRequest.read': [
    { call: 'GET /session/registration/request?id=', does: 'and GET /session/registration/requests' },
    { call: 'GET /session/registration/requests', does: 'the list exists only while alpha authorities are on in this round' },
  ],
  'accessRequest.resolve': [{ call: 'POST /session/registration/resolve', does: 'accepts no e-mail, mdmId, name or organizationKey, sends no invite, and exists only while alpha authorities are on in this round' }],
};

/**
 * The mdm `how` names a table, a missing index, or a wish ("would need"), and no method.
 * Left out of `mdmPortMap` on purpose.
 */
export const MDM_HOW_UNCLEAR = [
  'locate.byLogin',
  'locate.semantic',
  'attach.document',
  'comment',
  'tag',
  'sequence.next',
  'statusHistory.read',
  'audit',
  'export.personalData',
  'anonymize',
] as const;

/** One string the port def can store. The materializer splits on `+`. */
export function mdmPortMethod(capability: string): string | null {
  const calls = mdmPortMap[capability];
  return calls ? calls.map(item => item.call).join('+') : null;
}
