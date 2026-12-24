/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/MotoristaPort.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-port-v1",
  "artifactType": "l1Port",
  "artifactId": "MotoristaPort",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/mdm.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/Motorista.defs.ts"
  ],
  "data": {
    "entity": "Motorista",
    "entityDef": "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.defs.ts",
    "family": "mdm",
    "functions": [
      {
        "name": "locate_users",
        "capability": "locate.users",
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
        "returns": "{ items: Array<Row & { loginEmail?: string }>; nextCursor?: string }",
        "sentence": "Lists people who already have a platform login · ctx.mdm.identity.listUsers({ name?, status?, roleTag?, roleTagMode?, pageSize?, cursor? }) filters a folded literal name, status Active by default or Inactive, Merged, Blocked or all, and one role tag with or without that tag; pages of 1 to 100, default 20, ordered by mdmId in UTF-8 byte order and continued by nextCursor, which is navigation and not a snapshot · the MDM is the one shared by the organization and the VM, with no project filter · ctx.mdm.identity.getLoginEmail(mdmId) reads the login of one person · platform: ready, proved in memory and on PostgreSQL · each item brings loginEmail; a person without the role has no details.manutencaoFrota"
      },
      {
        "name": "read_byId",
        "capability": "read.byId",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row | null",
        "sentence": "Reads one record, or a handful at once, when the id is already known · get, getMany and hydrateMany over the index plus the document store, O(1) each · any screen that already holds the mdmId, and every list that has to fill in the records it points at · platform: ready · only records that already have the role of this module: any other record is not returned; locate_users reads who does not have it yet"
      },
      {
        "name": "edit_moduleNamespace",
        "capability": "edit.moduleNamespace",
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
        "sentence": "Changes only details[moduleId], which is what this module knows about the record · attachRole or update carrying the module key; any other module key is refused · the module itself · platform: ready",
        "writeFields": [],
        "nullable": []
      }
    ],
    "notImplemented": []
  }
} as const;

export default definition;
