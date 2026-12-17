/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/stageDefs.ts" enhancement="_blank"/>

// d1_494 s1. Reads the stage schemas (domain, ports, tables, adapters). A v2 envelope stays with the old reader.

import type { M12Layer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { STAGE_DEF_TYPES } from '/_102021_/l2/agentMaterializeL1/hexagonal/hexagonalTypes.js';
import { M1_DEFINITION_SCHEMA } from '/_102021_/l2/helpers/l1Defs/definition.js';

/** Same versions as `agentDefsL1` stages 1 and 2. */
const DOMAIN_SCHEMA = '2026-12-17-l1-domain-v2';
const ERRORS_SCHEMA = '2026-12-16-l1-domain-v1';
const PORT_SCHEMA = '2026-12-16-l1-port-v1';
const OUTBOUND_SCHEMA = '2026-12-17-l1-outbound-v1';

const TABLE_KEYS = ['generatedBy', 'entityId', 'source', 'tableName', 'columns', 'primaryKey', 'foreignKeys', 'indexes', 'uniqueKeys'];
const ADAPTER_KEYS = ['generatedBy', 'entityId', 'family', 'source', 'binding', 'functions'];

/** A stage file the hexagonal path owns (`owns`) or a v2 table/adapter the old reader still loads. */
/** `layer: null`: the def adds no layer to the plan. */
export type StageDefHit = { layer: M12Layer | null; owns: boolean; artifactId: string };

/** `null`: not a stage def (the old reader decides). `issues`: a stage def this loader refuses. */
export function readStageDefinition(definition: unknown): StageDefHit | { issues: string[] } | null {
  if (!isRecord(definition)) return null;
  const artifactType = typeof definition.artifactType === 'string' ? definition.artifactType : '';
  if (!STAGE_DEF_TYPES.has(artifactType)) return null;
  const schema = typeof definition.schemaVersion === 'string' ? definition.schemaVersion : '';
  const artifactId = typeof definition.artifactId === 'string' ? definition.artifactId : '';

  if (artifactType === 'l1DomainEntity') return domainEntity(definition, schema, artifactId);
  if (artifactType === 'l1DomainErrors') return domainErrors(definition, schema, artifactId);
  if (artifactType === 'l1Port') return port(definition, schema, artifactId);
  if (artifactType === 'l1Ports') return ports(definition, schema, artifactId);
  if (artifactType === 'l1Outbound') return outbound(definition, schema, artifactId);
  if (artifactType === 'l1Table' || artifactType === 'l1Adapter') return persistence(definition, artifactType, schema, artifactId);
  return null;
}

function domainEntity(definition: Record<string, unknown>, schema: string, artifactId: string): StageDefHit | { issues: string[] } {
  if (schema !== DOMAIN_SCHEMA) return { issues: [`l1DomainEntity schema is ${schema || 'missing'}, expected ${DOMAIN_SCHEMA}.`] };
  const data = definition.data;
  if (!isRecord(data) || (data.storage !== 'mdm' && data.storage !== 'table') || !Array.isArray(data.fields)) {
    return { issues: ['l1DomainEntity needs data.storage (mdm or table) and data.fields.'] };
  }
  return hit('domain', artifactId);
}

function domainErrors(definition: Record<string, unknown>, schema: string, artifactId: string): StageDefHit | { issues: string[] } {
  if (schema !== ERRORS_SCHEMA) return { issues: [`l1DomainErrors schema is ${schema || 'missing'}, expected ${ERRORS_SCHEMA}.`] };
  const data = definition.data;
  if (!isRecord(data) || !Array.isArray(data.errors)) return { issues: ['l1DomainErrors needs data.errors.'] };
  return hit('domain', artifactId);
}

function port(definition: Record<string, unknown>, schema: string, artifactId: string): StageDefHit | { issues: string[] } | null {
  if (schema === M1_DEFINITION_SCHEMA) return null;
  if (schema !== PORT_SCHEMA) return { issues: [`l1Port schema is ${schema || 'missing'}, expected ${PORT_SCHEMA} or the v2 envelope.`] };
  const data = definition.data;
  if (!isRecord(data) || typeof data.entity !== 'string' || typeof data.entityDef !== 'string' || (data.family !== 'mdm' && data.family !== 'tdm') || !Array.isArray(data.functions) || !Array.isArray(data.notImplemented)) {
    return { issues: ['l1Port needs data.entity, data.entityDef, data.family, data.functions and data.notImplemented.'] };
  }
  return hit('ports', artifactId);
}

function ports(definition: Record<string, unknown>, schema: string, artifactId: string): StageDefHit | { issues: string[] } {
  if (schema !== PORT_SCHEMA) return { issues: [`l1Ports schema is ${schema || 'missing'}, expected ${PORT_SCHEMA}.`] };
  const data = definition.data;
  if (!isRecord(data) || !Array.isArray(data.ports)) return { issues: ['l1Ports needs data.ports.'] };
  return hit('ports', artifactId);
}

/** Outbound events of the L4. No unit and no layer of its own: the assembly step reads the event ids. */
function outbound(definition: Record<string, unknown>, schema: string, artifactId: string): StageDefHit | { issues: string[] } {
  if (schema !== OUTBOUND_SCHEMA) return { issues: [`l1Outbound schema is ${schema || 'missing'}, expected ${OUTBOUND_SCHEMA}.`] };
  const data = definition.data;
  if (!isRecord(data) || !Array.isArray(data.events)) return { issues: ['l1Outbound needs data.events.'] };
  return { layer: null, owns: true, artifactId };
}

/** v2 table and adapter stay on the old reader. Any other schema is a stage file this loader refuses. */
function persistence(definition: Record<string, unknown>, artifactType: string, schema: string, artifactId: string): StageDefHit | { issues: string[] } | null {
  if (schema !== M1_DEFINITION_SCHEMA) return { issues: [`${artifactType} schema is ${schema || 'missing'}, expected ${M1_DEFINITION_SCHEMA}.`] };
  const data = definition.data;
  const keys = artifactType === 'l1Table' ? TABLE_KEYS : ADAPTER_KEYS;
  if (!isRecord(data) || keys.some(key => !(key in data))) return null;
  return { layer: 'l1adapters', owns: false, artifactId };
}

function hit(layer: M12Layer, artifactId: string): StageDefHit {
  return { layer, owns: true, artifactId };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
