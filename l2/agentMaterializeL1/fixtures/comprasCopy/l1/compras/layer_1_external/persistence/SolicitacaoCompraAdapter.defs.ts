/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/SolicitacaoCompraAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "SolicitacaoCompraAdapter",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/compras/layer_1_external/persistence/SolicitacaoCompraTable.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "SolicitacaoCompra",
    "family": "tdm",
    "source": "_102047_/l4/compras/ontology/SolicitacaoCompra.defs.ts",
    "binding": {
      "kind": "table",
      "artifactId": "SolicitacaoCompraTable"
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
            "type": "{ id?: string; numero?: string; status?: \"rascunho\" | \"aguardandoAutorizacao\" | \"autorizada\" | \"rejeitada\"; produtoId?: string; opcaoEscolhidaId?: string; dataNecessaria?: string }"
          },
          {
            "name": "orderBy",
            "type": "{ field: \"id\" | \"numero\" | \"status\" | \"produtoId\" | \"opcaoEscolhidaId\" | \"dataNecessaria\"; direction: \"asc\" | \"desc\" }",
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
        "capability": "count",
        "function": "count",
        "params": [
          {
            "name": "where",
            "type": "{ id?: string; numero?: string; status?: \"rascunho\" | \"aguardandoAutorizacao\" | \"autorizada\" | \"rejeitada\"; produtoId?: string; opcaoEscolhidaId?: string; dataNecessaria?: string }"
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
            "type": "\"produtoId\" | \"opcaoEscolhidaId\""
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
            "type": "{ dataNecessaria: string; details: { justificativa: string; motivoRejeicao?: string; quantidade: number }; numero: string; opcaoEscolhidaId?: string; produtoId: string; status: \"rascunho\" | \"aguardandoAutorizacao\" | \"autorizada\" | \"rejeitada\" }"
          }
        ],
        "returns": "Row",
        "catalog": "Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation",
        "writes": [
          "dataNecessaria",
          "details.justificativa",
          "details.motivoRejeicao",
          "details.quantidade",
          "numero",
          "opcaoEscolhidaId",
          "produtoId",
          "status"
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
            "type": "{ dataNecessaria?: string; details?: { justificativa?: string; motivoRejeicao?: string | null; quantidade?: number }; numero?: string; opcaoEscolhidaId?: string | null; produtoId?: string; status?: \"rascunho\" | \"aguardandoAutorizacao\" | \"autorizada\" | \"rejeitada\" }"
          }
        ],
        "returns": "Row",
        "catalog": "Changes part of a row · the write filters by the version that was read and increments the version; a stale version returns 409 · whoever maintains the movement",
        "writes": [
          "dataNecessaria",
          "details.justificativa",
          "details.motivoRejeicao",
          "details.quantidade",
          "numero",
          "opcaoEscolhidaId",
          "produtoId",
          "status"
        ]
      },
      {
        "capability": "transition",
        "function": "transition",
        "params": [
          {
            "name": "id",
            "type": "string"
          },
          {
            "name": "status",
            "type": "\"rascunho\" | \"aguardandoAutorizacao\" | \"autorizada\" | \"rejeitada\""
          }
        ],
        "returns": "Row",
        "catalog": "Moves the row from one lifecycle state to the next · an update of the indexed status column; the engine has no transition primitive, so the rule that guards it lives in the module · whoever the transition names"
      },
      {
        "capability": "read.mdmRecord",
        "function": "read_mdmRecord",
        "params": [
          {
            "name": "produtoId",
            "type": "string"
          }
        ],
        "returns": "ProdutoRecord | null",
        "catalog": "Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement"
      },
      {
        "capability": "sequence.next",
        "function": "sequence_next",
        "params": [
          {
            "name": "scope",
            "type": "string",
            "optional": true,
            "default": "global"
          }
        ],
        "returns": "string",
        "catalog": "Issues the next number of a counter, such as an order or a receipt number · mdm_number_sequence with SELECT … FOR UPDATE, key {module}.{entityType}.{scope} · the module, on create · a module usecase reaches it as ctx.mdm.sequence.next; the key is built from the caller module and the entity type"
      }
    ],
    "mdmTargets": [
      {
        "entityId": "Produto",
        "roleTag": "compras.Produto",
        "subtype": "Product",
        "fieldMap": [
          {
            "from": "identification.name",
            "to": "name",
            "required": true,
            "type": "string"
          },
          {
            "from": "product.sku",
            "to": "sku",
            "required": false,
            "type": "string"
          },
          {
            "from": "product.unitOfMeasure",
            "to": "unitOfMeasure",
            "required": false,
            "type": "string"
          },
          {
            "from": "product.isInventoried",
            "to": "isInventoried",
            "required": false,
            "type": "boolean"
          }
        ],
        "missingFromRuntime": []
      }
    ]
  }
} as const;

export default definition;
