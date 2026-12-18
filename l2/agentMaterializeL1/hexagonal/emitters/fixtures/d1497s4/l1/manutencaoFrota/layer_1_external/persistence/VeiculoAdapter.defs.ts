/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/VeiculoAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "VeiculoAdapter",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/VeiculoPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "Veiculo",
    "family": "mdm",
    "source": "_102047_/l4/manutencaoFrota/ontology/Veiculo.defs.ts",
    "binding": {
      "kind": "mdm"
    },
    "functions": [
      {
        "capability": "locate.byName",
        "function": "locate_byName",
        "params": [
          {
            "name": "name",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "catalog": "Finds records whose name contains the typed text, anywhere in the string · listByType narrows by subtype and status in the index table and then matches the name in memory; aliases are not consulted and there is no default page size · anyone looking a record up · platform: partial"
      },
      {
        "capability": "locate.byTag",
        "function": "locate_byRole",
        "params": [],
        "returns": "Row[]",
        "catalog": "Finds every record carrying a given label — which is how a secondary key works here · mdm.tag.findByTag, over the index idx_mdm_tag_lookup on (entityType, tag, module); the `namespace` column keeps one key space apart from another, and the login e-mail of locate.byLogin is nothing but the namespace 'login' · a module that has to find a record by a code of its own, such as a chart or a badge number · platform: ready"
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
        "capability": "register.createOrAttach",
        "function": "register_createOrAttach",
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
        "catalog": "Creates the record when it does not exist and, either way, marks it with the module role · locate.byDocument, create when absent, then attachRole writes details[moduleId], the tag, the audit row and the recomputed compact refs · whoever registers · platform: ready",
        "writes": [
          "details.assetVehicle.model",
          "details.assetVehicle.plate",
          "details.assetVehicle.year",
          "details.identification.countryCode",
          "details.identification.name"
        ],
        "missingFromL4": [
          "lookupKey"
        ]
      },
      {
        "capability": "edit.platformFields",
        "function": "edit_platformFields",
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
        "catalog": "Changes the name, document, addresses, consent and the other fields the platform owns · entity.update; touching an identification field also rewrites the index row · whoever maintains the record · platform: partial",
        "writes": [
          "details.assetVehicle.model",
          "details.assetVehicle.plate",
          "details.assetVehicle.year",
          "details.identification.countryCode",
          "details.identification.name"
        ]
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
            "name": "patch",
            "type": "{ details: { manutencaoFrota?: { motoristaId?: string | null } } }"
          }
        ],
        "returns": "Row",
        "catalog": "Changes only details[moduleId], which is what this module knows about the record · attachRole or update carrying the module key; any other module key is refused · the module itself · platform: ready",
        "writes": [
          "details.manutencaoFrota.motoristaId"
        ]
      },
      {
        "capability": "inactivate",
        "function": "inactivate",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row",
        "catalog": "Takes the record out of use without deleting it · status Active to Inactive, and reactivate undoes it · whoever maintains the record · platform: partial",
        "writes": [
          "status"
        ]
      }
    ],
    "roleTag": "manutencaoFrota.Veiculo",
    "subtype": "AssetVehicle",
    "fieldMap": [
      {
        "from": "identification.name",
        "to": "name",
        "required": true,
        "type": "string"
      },
      {
        "from": "identification.countryCode",
        "to": "countryCode",
        "required": true,
        "type": "string"
      },
      {
        "from": "assetVehicle.plate",
        "to": "plate",
        "required": true,
        "type": "string"
      },
      {
        "from": "assetVehicle.model",
        "to": "model",
        "required": true,
        "type": "string"
      },
      {
        "from": "assetVehicle.year",
        "to": "year",
        "required": true,
        "type": "number"
      },
      {
        "from": "manutencaoFrota.motoristaId",
        "to": "manutencaoFrota.motoristaId",
        "required": false,
        "type": "string"
      }
    ]
  }
} as const;

export default definition;
