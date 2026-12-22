/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/RecebimentoTable.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Table",
  "artifactId": "RecebimentoTable",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "Recebimento",
    "source": "_102047_/l4/compras/ontology/Recebimento.defs.ts",
    "tableName": "compras_recebimento",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "required": true
      },
      {
        "name": "version",
        "type": "integer",
        "required": true,
        "default": 1
      },
      {
        "name": "pedidoCompraId",
        "type": "record",
        "required": true
      },
      {
        "name": "dataRecebimento",
        "type": "timestamp",
        "required": true
      },
      {
        "name": "details",
        "type": "object",
        "required": true
      }
    ],
    "primaryKey": [
      "id"
    ],
    "foreignKeys": [
      {
        "column": "pedidoCompraId",
        "to": "PedidoCompra",
        "indexed": true
      }
    ],
    "indexes": [
      "pedidoCompraId",
      "dataRecebimento"
    ],
    "uniqueKeys": []
  }
} as const;

export default definition;
