/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/OrdemManutencaoAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "OrdemManutencaoAdapter",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_1_external/persistence/OrdemManutencaoTable.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/OrdemManutencaoPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "OrdemManutencao",
    "family": "tdm",
    "source": "_102047_/l4/manutencaoFrota/ontology/OrdemManutencao.defs.ts",
    "binding": {
      "kind": "table",
      "artifactId": "OrdemManutencaoTable"
    },
    "functions": [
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
            "type": "{ id?: string; veiculoId?: string; planoManutencaoId?: string; motivo?: \"preventivaVencida\" | \"defeito\"; dataEntrada?: string; dataSaida?: string }"
          },
          {
            "name": "orderBy",
            "type": "{ field: \"id\" | \"veiculoId\" | \"planoManutencaoId\" | \"motivo\" | \"dataEntrada\" | \"dataSaida\"; direction: \"asc\" | \"desc\" }",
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
        "capability": "locate.byText",
        "function": "locate_byText",
        "params": [
          {
            "name": "text",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "catalog": "Finds rows whose column contains the typed text, anywhere in the string · findMany({ ilike }), one case-insensitive substring per column, ILIKE in Postgres · a search box over a list · no index serves a leading wildcard, so it reads the table"
      },
      {
        "capability": "count",
        "function": "count",
        "params": [
          {
            "name": "where",
            "type": "{ id?: string; veiculoId?: string; planoManutencaoId?: string; motivo?: \"preventivaVencida\" | \"defeito\"; dataEntrada?: string; dataSaida?: string }"
          }
        ],
        "returns": "number",
        "catalog": "Counts the rows a filter matches, ignoring the page · count(), the same WHERE as findMany · a total on a list header or a badge"
      },
      {
        "capability": "listByForeignKey",
        "function": "listByForeignKey",
        "params": [
          {
            "name": "field",
            "type": "\"veiculoId\" | \"planoManutencaoId\""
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
        "capability": "create",
        "function": "create",
        "params": [
          {
            "name": "record",
            "type": "{ dataEntrada: string; dataSaida?: string; details: { custo?: string; descricao: string; oficina: string }; motivo: \"preventivaVencida\" | \"defeito\"; planoManutencaoId?: string; veiculoId: string }"
          }
        ],
        "returns": "Row",
        "catalog": "Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation",
        "writes": [
          "dataEntrada",
          "dataSaida",
          "details.custo",
          "details.descricao",
          "details.oficina",
          "motivo",
          "planoManutencaoId",
          "veiculoId"
        ]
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
            "type": "{ dataEntrada?: string; dataSaida?: string | null; details?: { custo?: string | null; descricao?: string; oficina?: string }; motivo?: \"preventivaVencida\" | \"defeito\"; planoManutencaoId?: string | null; veiculoId?: string }"
          }
        ],
        "returns": "Row",
        "catalog": "Changes part of a row · the write filters by the version that was read and increments the version; a stale version returns 409 · whoever maintains the movement",
        "writes": [
          "dataEntrada",
          "dataSaida",
          "details.custo",
          "details.descricao",
          "details.oficina",
          "motivo",
          "planoManutencaoId",
          "veiculoId"
        ]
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
