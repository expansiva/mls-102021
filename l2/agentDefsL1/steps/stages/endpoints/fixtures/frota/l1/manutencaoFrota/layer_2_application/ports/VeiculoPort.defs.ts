/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/VeiculoPort.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-port-v1",
  "artifactType": "l1Port",
  "artifactId": "VeiculoPort",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/mdm.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/Veiculo.defs.ts"
  ],
  "data": {
    "entity": "Veiculo",
    "entityDef": "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.defs.ts",
    "family": "mdm",
    "functions": [
      {
        "name": "locate_byName",
        "capability": "locate.byName",
        "params": [
          {
            "name": "name",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "sentence": "Finds records whose name contains the typed text, anywhere in the string · listByType narrows by subtype and status in the index table and then matches the name in memory; aliases are not consulted and there is no default page size · anyone looking a record up · platform: partial · only records that already have the role of this module: any other person is not returned"
      },
      {
        "name": "locate_byRole",
        "capability": "locate.byTag",
        "params": [],
        "returns": "Row[]",
        "sentence": "Finds every record carrying a given label — which is how a secondary key works here · mdm.tag.findByTag, over the index idx_mdm_tag_lookup on (entityType, tag, module); the `namespace` column keeps one key space apart from another, and the login e-mail of locate.byLogin is nothing but the namespace 'login' · a module that has to find a record by a code of its own, such as a chart or a badge number · platform: ready"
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
        "sentence": "Reads one record, or a handful at once, when the id is already known · get, getMany and hydrateMany over the index plus the document store, O(1) each · any screen that already holds the mdmId, and every list that has to fill in the records it points at · platform: ready · only records that already have the role of this module: any other person is not returned"
      },
      {
        "name": "register_createOrAttach",
        "capability": "register.createOrAttach",
        "params": [
          {
            "name": "assetVehicle",
            "type": "{ model: string; plate: string; year: number }"
          },
          {
            "name": "identification",
            "type": "{ countryCode: string; name: string }"
          }
        ],
        "returns": "Row",
        "sentence": "Creates the record when it does not exist and, either way, marks it with the module role · locate.byDocument, create when absent, then attachRole writes details[moduleId], the tag, the audit row and the recomputed compact refs · whoever registers · platform: ready · a person that already exists keeps the stored data: what was sent is not written, only the role is given",
        "writeFields": [
          "details.assetVehicle.model",
          "details.assetVehicle.plate",
          "details.assetVehicle.year",
          "details.identification.countryCode",
          "details.identification.name"
        ]
      },
      {
        "name": "edit_platformFields",
        "capability": "edit.platformFields",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          },
          {
            "name": "patch",
            "type": "{ assetVehicle?: { model?: string; plate?: string; year?: number }; identification?: { countryCode?: string; name?: string } }"
          }
        ],
        "returns": "Row",
        "sentence": "Changes the name, document, addresses, consent and the other fields the platform owns · entity.update; touching an identification field also rewrites the index row · whoever maintains the record · platform: partial",
        "writeFields": [
          "details.assetVehicle.model",
          "details.assetVehicle.plate",
          "details.assetVehicle.year",
          "details.identification.countryCode",
          "details.identification.name"
        ],
        "nullable": []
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
            "name": "patch",
            "type": "{ details: { manutencaoFrota?: { motoristaId?: string | null } } }"
          }
        ],
        "returns": "Row",
        "sentence": "Changes only details[moduleId], which is what this module knows about the record · attachRole or update carrying the module key; any other module key is refused · the module itself · platform: ready",
        "writeFields": [
          "details.manutencaoFrota.motoristaId"
        ],
        "nullable": [
          "details.manutencaoFrota.motoristaId"
        ]
      },
      {
        "name": "inactivate",
        "capability": "inactivate",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row",
        "sentence": "Takes the record out of use without deleting it · status Active to Inactive, and reactivate undoes it · whoever maintains the record · platform: partial"
      }
    ],
    "notImplemented": []
  }
} as const;

export default definition;
