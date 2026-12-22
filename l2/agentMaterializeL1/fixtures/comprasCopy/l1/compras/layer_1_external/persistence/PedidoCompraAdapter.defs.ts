/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/PedidoCompraAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "PedidoCompraAdapter",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/compras/layer_1_external/persistence/PedidoCompraTable.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "PedidoCompra",
    "family": "tdm",
    "source": "_102047_/l4/compras/ontology/PedidoCompra.defs.ts",
    "binding": {
      "kind": "table",
      "artifactId": "PedidoCompraTable"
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
            "type": "{ id?: string; numero?: string; solicitacaoCompraId?: string; produtoId?: string; fornecedorId?: string; status?: \"open\" | \"received\"; dataEmissao?: string; dataPrevistaEntrega?: string }"
          },
          {
            "name": "orderBy",
            "type": "{ field: \"id\" | \"numero\" | \"solicitacaoCompraId\" | \"produtoId\" | \"fornecedorId\" | \"status\" | \"dataEmissao\" | \"dataPrevistaEntrega\"; direction: \"asc\" | \"desc\" }",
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
            "type": "{ id?: string; numero?: string; solicitacaoCompraId?: string; produtoId?: string; fornecedorId?: string; status?: \"open\" | \"received\"; dataEmissao?: string; dataPrevistaEntrega?: string }"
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
            "type": "\"solicitacaoCompraId\" | \"produtoId\" | \"fornecedorId\""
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
            "type": "{ dataEmissao: string; dataPrevistaEntrega: string; details: { moeda: string; precoUnitario: string; quantidade: number }; fornecedorId: string; numero: string; produtoId: string; solicitacaoCompraId: string; status: \"open\" | \"received\" }"
          }
        ],
        "returns": "Row",
        "catalog": "Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation",
        "writes": [
          "dataEmissao",
          "dataPrevistaEntrega",
          "details.moeda",
          "details.precoUnitario",
          "details.quantidade",
          "fornecedorId",
          "numero",
          "produtoId",
          "solicitacaoCompraId",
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
            "type": "{ dataEmissao?: string; dataPrevistaEntrega?: string; details?: { moeda?: string; precoUnitario?: string; quantidade?: number }; fornecedorId?: string; numero?: string; produtoId?: string; solicitacaoCompraId?: string; status?: \"open\" | \"received\" }"
          }
        ],
        "returns": "Row",
        "catalog": "Changes part of a row · the write filters by the version that was read and increments the version; a stale version returns 409 · whoever maintains the movement",
        "writes": [
          "dataEmissao",
          "dataPrevistaEntrega",
          "details.moeda",
          "details.precoUnitario",
          "details.quantidade",
          "fornecedorId",
          "numero",
          "produtoId",
          "solicitacaoCompraId",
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
            "type": "\"open\" | \"received\""
          }
        ],
        "returns": "Row",
        "catalog": "Moves the row from one lifecycle state to the next · an update of the indexed status column; the engine has no transition primitive, so the rule that guards it lives in the module · whoever the transition names"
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
      },
      {
        "capability": "read.mdmRecord",
        "function": "read_mdmRecord",
        "params": [
          {
            "name": "field",
            "type": "\"produtoId\" | \"fornecedorId\""
          },
          {
            "name": "value",
            "type": "string"
          }
        ],
        "returns": "ProdutoRecord | FornecedorRecord | null",
        "catalog": "Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement"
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
      },
      {
        "entityId": "Fornecedor",
        "roleTag": "compras.Fornecedor",
        "subtype": "Company",
        "fieldMap": [
          {
            "from": "identification.name",
            "to": "name",
            "required": true,
            "type": "string"
          },
          {
            "from": "identification.docType",
            "to": "docType",
            "required": true,
            "type": "string"
          },
          {
            "from": "identification.docId",
            "to": "docId",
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
            "from": "base.contacts",
            "to": "contacts",
            "required": true,
            "type": "list",
            "readOnly": true
          },
          {
            "from": "base.relationshipRefs",
            "to": "relationshipRefs",
            "required": true,
            "type": "object",
            "readOnly": true
          },
          {
            "from": "company.legalName",
            "to": "legalName",
            "required": true,
            "type": "string"
          },
          {
            "from": "compras.precos",
            "to": "compras.precos",
            "required": false,
            "type": "list"
          }
        ],
        "missingFromRuntime": []
      }
    ]
  }
} as const;

export default definition;
