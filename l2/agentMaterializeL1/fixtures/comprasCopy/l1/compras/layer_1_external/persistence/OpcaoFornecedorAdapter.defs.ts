/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/OpcaoFornecedorAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "OpcaoFornecedorAdapter",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/compras/layer_1_external/persistence/OpcaoFornecedorTable.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/OpcaoFornecedorPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "OpcaoFornecedor",
    "family": "tdm",
    "source": "_102047_/l4/compras/ontology/OpcaoFornecedor.defs.ts",
    "binding": {
      "kind": "table",
      "artifactId": "OpcaoFornecedorTable"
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
            "type": "{ id?: string; solicitacaoCompraId?: string; fornecedorId?: string }"
          },
          {
            "name": "orderBy",
            "type": "{ field: \"id\" | \"solicitacaoCompraId\" | \"fornecedorId\"; direction: \"asc\" | \"desc\" }",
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
            "type": "{ id?: string; solicitacaoCompraId?: string; fornecedorId?: string }"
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
            "type": "\"solicitacaoCompraId\" | \"fornecedorId\""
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
            "type": "{ details: { dataPesquisa: string; fonte: string; moeda: string; prazoEntrega: string; precoUnitario: string }; fornecedorId: string; solicitacaoCompraId: string }"
          }
        ],
        "returns": "Row",
        "catalog": "Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation",
        "writes": [
          "details.dataPesquisa",
          "details.fonte",
          "details.moeda",
          "details.prazoEntrega",
          "details.precoUnitario",
          "fornecedorId",
          "solicitacaoCompraId"
        ]
      },
      {
        "capability": "read.mdmRecord",
        "function": "read_mdmRecord",
        "params": [
          {
            "name": "fornecedorId",
            "type": "string"
          }
        ],
        "returns": "FornecedorRecord | null",
        "catalog": "Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement"
      }
    ],
    "mdmTargets": [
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
