/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/MotoristaAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "MotoristaAdapter",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/MotoristaPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "Motorista",
    "family": "mdm",
    "source": "_102047_/l4/manutencaoFrota/ontology/Motorista.defs.ts",
    "binding": {
      "kind": "mdm"
    },
    "functions": [
      {
        "capability": "locate.users",
        "function": "locate_users",
        "params": [
          {
            "name": "name",
            "type": "string",
            "optional": true
          },
          {
            "name": "status",
            "type": "\"Active\" | \"Inactive\" | \"Merged\" | \"Blocked\" | \"all\"",
            "optional": true,
            "default": "Active"
          },
          {
            "name": "roleTag",
            "type": "string",
            "optional": true
          },
          {
            "name": "roleTagMode",
            "type": "\"with\" | \"without\"",
            "optional": true
          },
          {
            "name": "pageSize",
            "type": "number",
            "optional": true,
            "default": 20
          },
          {
            "name": "cursor",
            "type": "string",
            "optional": true
          }
        ],
        "returns": "{ items: Row[]; nextCursor?: string }",
        "catalog": "Lists people who already have a platform login · ctx.mdm.identity.listUsers({ name?, status?, roleTag?, roleTagMode?, pageSize?, cursor? }) filters a folded literal name, status Active by default or Inactive, Merged, Blocked or all, and one role tag with or without that tag; pages of 1 to 100, default 20, ordered by mdmId in UTF-8 byte order and continued by nextCursor, which is navigation and not a snapshot · the MDM is the one shared by the organization and the VM, with no project filter · ctx.mdm.identity.getLoginEmail(mdmId) reads the login of one person · platform: ready, proved in memory and on PostgreSQL"
      },
      {
        "capability": "read.byId",
        "function": "read_byId",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row | null",
        "catalog": "Reads one record, or a handful at once, when the id is already known · get, getMany and hydrateMany over the index plus the document store, O(1) each · any screen that already holds the mdmId, and every list that has to fill in the records it points at · platform: ready"
      },
      {
        "capability": "edit.moduleNamespace",
        "function": "edit_moduleNamespace",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          },
          {
            "name": "assign",
            "type": "boolean"
          }
        ],
        "returns": "Row",
        "catalog": "Changes only details[moduleId], which is what this module knows about the record · attachRole or update carrying the module key; any other module key is refused · the module itself · platform: ready",
        "writes": []
      }
    ],
    "roleTag": "manutencaoFrota.Motorista",
    "subtype": "Person",
    "fieldMap": [
      {
        "from": "identification.name",
        "to": "name",
        "required": true,
        "type": "string"
      }
    ]
  }
} as const;

export default definition;
