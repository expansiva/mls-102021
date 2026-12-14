/// <mls fileReference="_102021_/l2/helpers/l1Defs/portSignatures.ts" enhancement="_blank"/>

/** One parameter of a port function. `type` is a TypeScript type expression, without `Promise`. `Row` stands for this entity's record. */
export interface PortParam {
  name: string;
  type: string;
  optional?: boolean;
  /** Present only when the catalog states a default. A cut-off is not a default. */
  default?: string | number | boolean;
}

/** One method shape per catalog capability. The materializer reads `params` and `returns`, not the catalog sentence. */
export interface CapabilitySignature {
  params: readonly PortParam[];
  returns: string;
}

const page = (withDefault: boolean): PortParam[] => [
  { name: 'orderBy', type: 'OrderBy', optional: true },
  withDefault
    ? { name: 'limit', type: 'number', optional: true, default: 20 }
    : { name: 'limit', type: 'number', optional: true },
  { name: 'offset', type: 'number', optional: true },
];

/**
 * Page envelope of `locate.byColumn`. The tdm sentence says the envelope declares the size actually used.
 * `locate.byText`, `listByForeignKey`, `read.window` and `resample` name `findMany` or a list and do not
 * say that envelope, so they stay `Row[]`. `locate.byName` says there is no default page size.
 */
const PAGE_ENVELOPE = '{ items: Row[]; pageSize: number }';

/**
 * Closed sets copied from `mls-102034/l1/mdm/layer_3_usecases/identityUsersContracts.ts`.
 * `portSignatures.test.ts` reads that file and fails when a literal changes.
 * `SelfRegistrationStatus`, `AccessRequestStatus` and `AccessRequestDecision` in `registrationContracts.ts`
 * are not parameters of a catalog capability, so they are not copied here.
 */
export const MDM_USER_STATUS = '"Active" | "Inactive" | "Merged" | "Blocked"';
export const MDM_LIST_USERS_STATUS = `${MDM_USER_STATUS} | "all"`;
export const MDM_ROLE_TAG_MODE = '"with" | "without"';

/**
 * Catalog words that name a closed set and that no `*Contracts.ts` type declares.
 * The param stays `string` and the port def lists the param in `missingFromCatalog`.
 * Empty: every closed set the signatures use is declared in `identityUsersContracts.ts`.
 */
export const MISSING_RUNTIME_TYPES: readonly { capability: string; param: string }[] = [];

/** `source: "table"` ids of the tdm and ddm catalogs, plus `read.mdmRecord` (source `platform`, filled from the L4). */
export const tableCapabilitySignatures: Record<string, CapabilitySignature> = {
  'read.byId': { params: [{ name: 'id', type: 'string' }], returns: 'Row | null' },
  'locate.byColumn': { params: [{ name: 'where', type: 'Where' }, ...page(true)], returns: PAGE_ENVELOPE },
  'locate.byText': { params: [{ name: 'text', type: 'string' }, { name: 'fields', type: 'SearchFields' }], returns: 'Row[]' },
  'count': { params: [{ name: 'where', type: 'Where' }], returns: 'number' },
  'listByForeignKey': { params: [{ name: 'field', type: 'ForeignKey' }, { name: 'value', type: 'string' }], returns: 'Row[]' },
  'create': { params: [{ name: 'record', type: 'Row' }], returns: 'Row' },
  'update': { params: [{ name: 'where', type: 'Where' }, { name: 'patch', type: 'Partial<Row>' }], returns: 'Row' },
  'delete': { params: [{ name: 'where', type: 'Where' }], returns: 'void' },
  'transition': { params: [{ name: 'id', type: 'string' }, { name: 'status', type: 'Status' }], returns: 'Row' },
  'uniqueKey': { params: [{ name: 'columns', type: 'readonly string[]' }], returns: 'void' },
  'transaction': { params: [{ name: 'work', type: '() => void' }], returns: 'void' },
  'aggregate.byWindow': { params: [{ name: 'window', type: 'string' }, { name: 'groupBy', type: 'readonly string[]' }], returns: 'Row[]' },
  'store.timeSeries': { params: [{ name: 'timeColumn', type: 'string' }], returns: 'void' },
  'read.window': { params: [{ name: 'where', type: 'Where' }, ...page(false)], returns: 'Row[]' },
  'refresh': { params: [], returns: 'void' },
  'rebuild': { params: [], returns: 'void' },
  'resample': { params: [{ name: 'granularity', type: 'string' }], returns: 'Row[]' },
  'retain': { params: [{ name: 'olderThan', type: 'string' }], returns: 'void' },
  'backfill': { params: [{ name: 'from', type: 'string' }, { name: 'to', type: 'string' }], returns: 'void' },
  'read.mdmRecord': { params: [{ name: 'field', type: 'MdmField' }], returns: 'MdmRecord' },
};

const doc = '"SSN" | "EIN" | "Passport" | "DriversLicense" | "NationalId" | "CPF" | "CNPJ" | "VAT" | "Other"';

/** Every id of `mdm.capabilities`. Sentences that name a call shape supply the parameters; the rest name the one value the sentence asks for. */
export const mdmCapabilitySignatures: Record<string, CapabilitySignature> = {
  'read.byId': { params: [{ name: 'mdmId', type: 'string' }], returns: 'Row | null' },
  'locate.byName': { params: [{ name: 'name', type: 'string' }], returns: 'Row[]' },
  'locate.byDocument': { params: [{ name: 'docType', type: doc }, { name: 'docId', type: 'string' }], returns: 'Row | null' },
  'locate.byContact': { params: [{ name: 'value', type: 'string' }], returns: 'Row | null' },
  'locate.byLogin': { params: [{ name: 'email', type: 'string' }], returns: 'Row | null' },
  'locate.users': {
    params: [
      { name: 'name', type: 'string', optional: true },
      { name: 'status', type: MDM_LIST_USERS_STATUS, optional: true, default: 'Active' },
      { name: 'roleTag', type: 'string', optional: true },
      { name: 'roleTagMode', type: MDM_ROLE_TAG_MODE, optional: true },
      { name: 'pageSize', type: 'number', optional: true, default: 20 },
      { name: 'cursor', type: 'string', optional: true },
    ],
    returns: '{ items: Row[]; nextCursor?: string }',
  },
  'locate.byTag': { params: [{ name: 'tag', type: 'string' }, { name: 'namespace', type: 'string', optional: true }], returns: 'Row[]' },
  'locate.semantic': { params: [{ name: 'text', type: 'string' }], returns: 'Row[]' },
  'locate.byDocumentField': { params: [{ name: 'field', type: 'string' }], returns: 'Row[]' },
  'register.createOrAttach': { params: [{ name: 'name', type: 'string' }, { name: 'docType', type: doc }, { name: 'docId', type: 'string' }], returns: 'Row' },
  'register.asProspect': { params: [{ name: 'name', type: 'string' }], returns: 'Row' },
  'edit.platformFields': { params: [{ name: 'mdmId', type: 'string' }, { name: 'patch', type: 'PlatformPatch' }], returns: 'Row' },
  'edit.moduleNamespace': { params: [{ name: 'mdmId', type: 'string' }, { name: 'patch', type: 'NamespacePatch' }], returns: 'Row' },
  'inactivate': { params: [{ name: 'mdmId', type: 'string' }], returns: 'Row' },
  'merge': { params: [{ name: 'loser', type: 'string' }, { name: 'winner', type: 'string' }], returns: 'void' },
  'delete': { params: [{ name: 'mdmId', type: 'string' }], returns: 'void' },
  'link': { params: [{ name: 'from', type: 'string' }, { name: 'to', type: 'string' }, { name: 'type', type: 'string' }, { name: 'role', type: 'string' }], returns: 'void' },
  'unlink': { params: [{ name: 'from', type: 'string' }, { name: 'to', type: 'string' }], returns: 'void' },
  'link.contact': { params: [{ name: 'mdmId', type: 'string' }, { name: 'value', type: 'string' }], returns: 'Row' },
  'listLinks': { params: [{ name: 'mdmId', type: 'string' }], returns: 'Row[]' },
  'attach.document': { params: [{ name: 'mdmId', type: 'string' }, { name: 'category', type: 'string' }], returns: 'void' },
  'comment': { params: [{ name: 'mdmId', type: 'string' }, { name: 'text', type: 'string' }], returns: 'void' },
  'tag': { params: [{ name: 'mdmId', type: 'string' }, { name: 'tag', type: 'string' }], returns: 'void' },
  'sequence.next': { params: [{ name: 'scope', type: 'string' }], returns: 'number' },
  'config.kv': { params: [{ name: 'key', type: 'string' }, { name: 'value', type: 'string', optional: true }], returns: 'string' },
  'statusHistory.read': { params: [{ name: 'mdmId', type: 'string' }], returns: 'Row[]' },
  'audit': { params: [{ name: 'mdmId', type: 'string' }], returns: 'Row[]' },
  'invite.login': { params: [{ name: 'mdmId', type: 'string' }], returns: 'void' },
  'register.self': { params: [], returns: 'Row' },
  'accessRequest.read': { params: [{ name: 'id', type: 'string', optional: true }], returns: 'Row[]' },
  'accessRequest.resolve': { params: [{ name: 'requestId', type: 'string' }, { name: 'expectedVersion', type: 'number' }, { name: 'candidateToken', type: 'string', optional: true }], returns: 'void' },
  'export.personalData': { params: [{ name: 'mdmId', type: 'string' }], returns: 'string' },
  'anonymize': { params: [{ name: 'mdmId', type: 'string' }], returns: 'void' },
};
