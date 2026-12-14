/// <mls fileReference="_102021_/l2/helpers/l1Defs/portSignatures.ts" enhancement="_blank"/>

/** One method shape per `source: "table"` id of the tdm and ddm catalogs. The materializer reads `params` and `returns`, not the catalog sentence. */
export interface CapabilitySignature {
  params: readonly string[];
  returns: string;
}

export const tableCapabilitySignatures: Record<string, CapabilitySignature> = {
  'read.byId': { params: ['id'], returns: 'Row | null' },
  'locate.byColumn': { params: ['where', 'orderBy', 'limit', 'offset'], returns: 'Row[]' },
  'locate.byText': { params: ['ilike', 'orderBy', 'limit', 'offset'], returns: 'Row[]' },
  'count': { params: ['where'], returns: 'number' },
  'listByForeignKey': { params: ['field', 'value'], returns: 'Row[]' },
  'create': { params: ['record'], returns: 'Row' },
  'update': { params: ['where', 'patch'], returns: 'Row' },
  'delete': { params: ['where'], returns: 'void' },
  'transition': { params: ['id', 'status'], returns: 'Row' },
  'uniqueKey': { params: ['columns'], returns: 'void' },
  'transaction': { params: ['work'], returns: 'void' },
  'aggregate.byWindow': { params: ['window', 'groupBy'], returns: 'Row[]' },
  'store.timeSeries': { params: ['timeColumn'], returns: 'void' },
  'read.window': { params: ['where', 'orderBy', 'limit', 'offset'], returns: 'Row[]' },
  'refresh': { params: [], returns: 'void' },
  'rebuild': { params: [], returns: 'void' },
  'resample': { params: ['granularity'], returns: 'Row[]' },
  'retain': { params: ['olderThan'], returns: 'void' },
  'backfill': { params: ['from', 'to'], returns: 'void' },
};
