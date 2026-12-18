/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/OrdemManutencaoPort.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-port-v1",
  "artifactType": "l1Port",
  "artifactId": "OrdemManutencaoPort",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/tdm.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/OrdemManutencao.defs.ts"
  ],
  "data": {
    "entity": "OrdemManutencao",
    "entityDef": "_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.defs.ts",
    "family": "tdm",
    "functions": [
      {
        "name": "read_byId",
        "capability": "read.byId",
        "params": [
          {
            "name": "id",
            "type": "string"
          }
        ],
        "returns": "Row | null",
        "sentence": "Reads one row when the id is already known · findOne({ where: { id } }) on the repository of the table · any screen that already holds the id"
      },
      {
        "name": "locate_byColumn",
        "capability": "locate.byColumn",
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
        "sentence": "Lists rows filtered by equality on indexed columns, ordered and paged · findMany({ where, orderBy, limit, offset }); the page is 20 by default and is cut at 200, and the envelope declares the size actually used · any list screen"
      },
      {
        "name": "locate_byText",
        "capability": "locate.byText",
        "params": [
          {
            "name": "text",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "sentence": "Finds rows whose column contains the typed text, anywhere in the string · findMany({ ilike }), one case-insensitive substring per column, ILIKE in Postgres · a search box over a list · no index serves a leading wildcard, so it reads the table"
      },
      {
        "name": "count",
        "capability": "count",
        "params": [
          {
            "name": "where",
            "type": "{ id?: string; veiculoId?: string; planoManutencaoId?: string; motivo?: \"preventivaVencida\" | \"defeito\"; dataEntrada?: string; dataSaida?: string }"
          }
        ],
        "returns": "number",
        "sentence": "Counts the rows a filter matches, ignoring the page · count(), the same WHERE as findMany · a total on a list header or a badge"
      },
      {
        "name": "listByForeignKey",
        "capability": "listByForeignKey",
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
        "sentence": "Lists the rows that point at one record, or at many records at once · findMany({ where: { <fk> } }), and findManyByValues({ field, values }) to fill a whole list without one query per line · a record screen showing its movements"
      },
      {
        "name": "create",
        "capability": "create",
        "params": [
          {
            "name": "record",
            "type": "{ dataEntrada: string; dataSaida?: string; details: { custo?: string; descricao: string; oficina: string }; motivo: \"preventivaVencida\" | \"defeito\"; planoManutencaoId?: string; veiculoId: string }"
          }
        ],
        "returns": "Row",
        "sentence": "Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation",
        "writeFields": [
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
        "name": "update",
        "capability": "update",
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
        "sentence": "Changes part of a row · the write filters by the version that was read and increments the version; a stale version returns 409 · whoever maintains the movement",
        "writeFields": [
          "dataEntrada",
          "dataSaida",
          "details.custo",
          "details.descricao",
          "details.oficina",
          "motivo",
          "planoManutencaoId",
          "veiculoId"
        ],
        "nullable": [
          "dataSaida",
          "details.custo",
          "planoManutencaoId"
        ]
      },
      {
        "name": "read_mdmRecord",
        "capability": "read.mdmRecord",
        "params": [
          {
            "name": "veiculoId",
            "type": "string"
          }
        ],
        "returns": "VeiculoRecord | null",
        "sentence": "Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement"
      }
    ],
    "notImplemented": []
  }
} as const;

export default definition;
