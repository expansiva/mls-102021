/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/support70Contracts.ts" enhancement="_blank"/>

type D1EnumOwner = 'platform' | 'module' | 'external' | 'unresolved';

type D1EnumWriter = 'platform' | 'module' | 'external' | 'derived' | 'unresolved';

type D1EnumRestriction = 'inherited' | 'subset' | 'own' | 'invalid' | 'unresolved';

type D1EnumPurpose = 'seedScenario' | 'usecaseDef' | 'domainDef';

/** One proved use. A homonymous literal on another entity or path is not this use. */
export interface D1EnumUse {
  purpose: D1EnumPurpose;
  consumer: string;
  entityId: string;
  path: string;
  values: string[];
  /** False when the field is derived, a role binding, or the literal is only on an output. */
  editable: boolean;
}

/** Catalog owner, writer and restriction. They are not one badge. */
export interface D1EnumOrigin {
  owner: D1EnumOwner;
  writer: D1EnumWriter;
  derived: boolean;
  restriction: D1EnumRestriction;
  catalogValues: string[];
  catalogSource: string;
  roleBinding: boolean;
}
