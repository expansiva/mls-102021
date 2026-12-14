/// <mls fileReference="_102021_/l2/helpers/l1Defs/portSignatures.ts" enhancement="_blank"/>

/** One step the catalog names in the phrase between the first and the second ` · `. `does` is copied from that phrase. */
export interface PortCall {
  call: string;
  does: string;
}

/** The phrase between the first and the second ` · `. Empty when the catalog has no such phrase. */
export function catalogHow(sentence: string): string {
  const parts = sentence.split(' · ');
  return parts.length >= 2 ? parts[1] : '';
}

/** One method shape per `source: "table"` id of the tdm and ddm catalogs. The materializer reads this, not the catalog sentence. `calls` are the methods that phrase names. */
export interface CapabilitySignature {
  params: readonly string[];
  returns: string;
  calls: readonly PortCall[];
}

export const tableCapabilitySignatures: Record<string, CapabilitySignature> = {
  'read.byId': { params: ['id'], returns: 'Row | null', calls: [{ call: 'findOne', does: '({ where: { id } }) on the repository of the table' }] },
  'locate.byColumn': { params: ['where', 'orderBy', 'limit', 'offset'], returns: 'Row[]', calls: [{ call: 'findMany', does: '({ where, orderBy, limit, offset })' }] },
  'locate.byText': { params: ['ilike', 'orderBy', 'limit', 'offset'], returns: 'Row[]', calls: [{ call: 'findMany', does: '({ ilike }), one case-insensitive substring per column, ILIKE in Postgres' }] },
  'count': { params: ['where'], returns: 'number', calls: [{ call: 'count', does: '()' }, { call: 'findMany', does: 'the same WHERE as findMany' }] },
  'listByForeignKey': { params: ['field', 'value'], returns: 'Row[]', calls: [{ call: 'findMany', does: '({ where: { <fk> } })' }, { call: 'findManyByValues', does: '({ field, values }) to fill a whole list without one query per line' }] },
  'create': { params: ['record'], returns: 'Row', calls: [{ call: 'insert', does: '({ record })' }, { call: 'upsert', does: 'when the same key may arrive twice' }] },
  'update': { params: ['where', 'patch'], returns: 'Row', calls: [{ call: 'update', does: '({ where, patch }), the patch written as it comes' }] },
  'delete': { params: ['where'], returns: 'void', calls: [{ call: 'delete', does: '({ where })' }] },
  'transition': { params: ['id', 'status'], returns: 'Row', calls: [{ call: 'update', does: 'of the indexed status column' }] },
  'uniqueKey': { params: ['columns'], returns: 'void', calls: [] },
  'transaction': { params: ['work'], returns: 'void', calls: [{ call: 'runInTransaction', does: 'over the module data runtime' }] },
  'aggregate.byWindow': { params: ['window', 'groupBy'], returns: 'Row[]', calls: [] },
  'store.timeSeries': { params: ['timeColumn'], returns: 'void', calls: [] },
  'read.window': { params: ['where', 'orderBy', 'limit', 'offset'], returns: 'Row[]', calls: [{ call: 'findMany', does: '({ where, orderBy, limit, offset })' }] },
  'refresh': { params: [], returns: 'void', calls: [] },
  'rebuild': { params: [], returns: 'void', calls: [] },
  'resample': { params: ['granularity'], returns: 'Row[]', calls: [] },
  'retain': { params: ['olderThan'], returns: 'void', calls: [] },
  'backfill': { params: ['from', 'to'], returns: 'void', calls: [] },
};

/**
 * Platform-source capabilities of tdm and ddm whose `how` names a method.
 * sequence.next, attach.document, comment and tag name a table in that phrase, not a method: they stay out of here.
 */
export const platformProxyCalls: Record<string, readonly PortCall[]> = {
  'read.mdmRecord': [
    { call: 'ctx.mdm.entity.get', does: '({ mdmId })' },
    { call: 'collection.getMany', does: 'to hydrate a whole' },
  ],
};

/** `how` names no method. The port still exists; `calls` stays empty. Reported, not invented. */
export const TABLE_HOW_UNCLEAR = [
  'uniqueKey',
  'aggregate.byWindow',
  'store.timeSeries',
  'refresh',
  'rebuild',
  'resample',
  'retain',
  'backfill',
  'sequence.next',
  'attach.document',
  'comment',
  'tag',
  'statusHistory.read',
  'audit',
] as const;
