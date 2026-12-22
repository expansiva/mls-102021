/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/OpcaoFornecedorTable.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Table",
  "artifactId": "OpcaoFornecedorTable",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "OpcaoFornecedor",
    "source": "_102047_/l4/compras/ontology/OpcaoFornecedor.defs.ts",
    "tableName": "compras_opcaofornecedor",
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
        "name": "solicitacaoCompraId",
        "type": "record",
        "required": true
      },
      {
        "name": "fornecedorId",
        "type": "record",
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
        "column": "solicitacaoCompraId",
        "to": "SolicitacaoCompra",
        "indexed": true
      },
      {
        "column": "fornecedorId",
        "to": "Fornecedor",
        "indexed": true
      }
    ],
    "indexes": [
      "solicitacaoCompraId",
      "fornecedorId"
    ],
    "uniqueKeys": [],
    "missingFromL4": [
      "foreignKey:opcaoEscolhidaId"
    ]
  }
} as const;

export default definition;
