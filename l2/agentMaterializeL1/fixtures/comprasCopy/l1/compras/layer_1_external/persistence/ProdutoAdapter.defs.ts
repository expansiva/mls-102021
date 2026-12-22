/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/ProdutoAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "ProdutoAdapter",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "Produto",
    "family": "mdm",
    "source": "_102047_/l4/compras/ontology/Produto.defs.ts",
    "binding": {
      "kind": "mdm"
    },
    "functions": [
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
        "capability": "listLinks",
        "function": "listLinks",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "catalog": "Shows the related records, with their validity and role · relationship.list and relatedOfMany · the record screen · platform: ready"
      }
    ],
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
    ]
  }
} as const;

export default definition;
