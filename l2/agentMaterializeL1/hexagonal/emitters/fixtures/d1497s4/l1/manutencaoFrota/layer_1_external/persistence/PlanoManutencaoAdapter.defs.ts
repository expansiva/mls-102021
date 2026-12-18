/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/PlanoManutencaoAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "PlanoManutencaoAdapter",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_1_external/persistence/PlanoManutencaoTable.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/PlanoManutencaoPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "PlanoManutencao",
    "family": "tdm",
    "source": "_102047_/l4/manutencaoFrota/ontology/PlanoManutencao.defs.ts",
    "binding": {
      "kind": "table",
      "artifactId": "PlanoManutencaoTable"
    },
    "functions": [
      {
        "capability": "create",
        "function": "create",
        "params": [
          {
            "name": "record",
            "type": "{ details: { kmProximaPreventiva?: number; periodicidade: { intervalo: number; tipo: \"km\" | \"months\" } }; veiculoId: string }"
          }
        ],
        "returns": "Row",
        "catalog": "Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation",
        "writes": [
          "details.kmProximaPreventiva",
          "details.periodicidade.intervalo",
          "details.periodicidade.tipo",
          "veiculoId"
        ]
      },
      {
        "capability": "read.byId",
        "function": "read_byId",
        "params": [
          {
            "name": "id",
            "type": "string"
          }
        ],
        "returns": "Row | null",
        "catalog": "Reads one row when the id is already known · findOne({ where: { id } }) on the repository of the table · any screen that already holds the id"
      },
      {
        "capability": "locate.byColumn",
        "function": "locate_byColumn",
        "params": [
          {
            "name": "where",
            "type": "{ id?: string; veiculoId?: string }"
          },
          {
            "name": "orderBy",
            "type": "{ field: \"id\" | \"veiculoId\"; direction: \"asc\" | \"desc\" }",
            "optional": true
          },
          {
            "name": "limit",
            "type": "number",
            "optional": true,
            "default": 20
          },
          {
            "name": "offset",
            "type": "number",
            "optional": true
          }
        ],
        "returns": "{ items: Row[]; pageSize: number }",
        "catalog": "Lists rows filtered by equality on indexed columns, ordered and paged · findMany({ where, orderBy, limit, offset }); the page is 20 by default and is cut at 200, and the envelope declares the size actually used · any list screen"
      },
      {
        "capability": "listByForeignKey",
        "function": "listByForeignKey",
        "params": [
          {
            "name": "field",
            "type": "\"veiculoId\""
          },
          {
            "name": "value",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "catalog": "Lists the rows that point at one record, or at many records at once · findMany({ where: { <fk> } }), and findManyByValues({ field, values }) to fill a whole list without one query per line · a record screen showing its movements"
      },
      {
        "capability": "update",
        "function": "update",
        "params": [
          {
            "name": "id",
            "type": "string"
          },
          {
            "name": "expectedVersion",
            "type": "number"
          },
          {
            "name": "patch",
            "type": "{ details?: { kmProximaPreventiva?: number | null; periodicidade?: { intervalo?: number; tipo?: \"km\" | \"months\" } }; veiculoId?: string }"
          }
        ],
        "returns": "Row",
        "catalog": "Changes part of a row · the write filters by the version that was read and increments the version; a stale version returns 409 · whoever maintains the movement",
        "writes": [
          "details.kmProximaPreventiva",
          "details.periodicidade.intervalo",
          "details.periodicidade.tipo",
          "veiculoId"
        ]
      },
      {
        "capability": "delete",
        "function": "delete",
        "params": [
          {
            "name": "id",
            "type": "string"
          }
        ],
        "returns": "void",
        "catalog": "Removes the row physically · delete({ where }) · an administrator · nothing blocks it: unlike the master record, a module table has no relationship check before a delete"
      },
      {
        "capability": "read.mdmRecord",
        "function": "read_mdmRecord",
        "params": [
          {
            "name": "veiculoId",
            "type": "string"
          }
        ],
        "returns": "VeiculoRecord | null",
        "catalog": "Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement"
      }
    ],
    "mdmTargets": [
      {
        "entityId": "Veiculo",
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
        ],
        "missingFromRuntime": []
      }
    ]
  }
} as const;

export default definition;
