/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/AbastecimentoPort.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-port-v1",
  "artifactType": "l1Port",
  "artifactId": "AbastecimentoPort",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/tdm.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Abastecimento.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/Abastecimento.defs.ts"
  ],
  "data": {
    "entity": "Abastecimento",
    "entityDef": "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Abastecimento.defs.ts",
    "family": "tdm",
    "functions": [
      {
        "name": "create",
        "capability": "create",
        "params": [
          {
            "name": "record",
            "type": "{ data: string; details: { kmPainel: number; litros: number; valor: string }; veiculoId: string }"
          }
        ],
        "returns": "Row",
        "sentence": "Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation",
        "writeFields": [
          "data",
          "details.kmPainel",
          "details.litros",
          "details.valor",
          "veiculoId"
        ]
      },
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
            "type": "{ id?: string; veiculoId?: string; data?: string }"
          },
          {
            "name": "orderBy",
            "type": "{ field: \"id\" | \"veiculoId\" | \"data\"; direction: \"asc\" | \"desc\" }",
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
        "name": "listByForeignKey",
        "capability": "listByForeignKey",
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
        "sentence": "Lists the rows that point at one record, or at many records at once · findMany({ where: { <fk> } }), and findManyByValues({ field, values }) to fill a whole list without one query per line · a record screen showing its movements"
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
      },
      {
        "name": "count",
        "capability": "count",
        "params": [
          {
            "name": "where",
            "type": "{ id?: string; veiculoId?: string; data?: string }"
          }
        ],
        "returns": "number",
        "sentence": "Counts the rows a filter matches, ignoring the page · count(), the same WHERE as findMany · a total on a list header or a badge"
      }
    ],
    "notImplemented": []
  }
} as const;

export default definition;
