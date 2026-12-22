/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/SolicitacaoCompraTable.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Table",
  "artifactId": "SolicitacaoCompraTable",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "SolicitacaoCompra",
    "source": "_102047_/l4/compras/ontology/SolicitacaoCompra.defs.ts",
    "tableName": "compras_solicitacaocompra",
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
        "name": "numero",
        "type": "string",
        "required": true,
        "maxLength": 60
      },
      {
        "name": "status",
        "type": "enum",
        "required": true,
        "enum": [
          "rascunho",
          "aguardandoAutorizacao",
          "autorizada",
          "rejeitada"
        ]
      },
      {
        "name": "produtoId",
        "type": "record",
        "required": true
      },
      {
        "name": "opcaoEscolhidaId",
        "type": "record",
        "required": false
      },
      {
        "name": "dataNecessaria",
        "type": "date",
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
        "column": "produtoId",
        "to": "Produto",
        "indexed": true
      },
      {
        "column": "opcaoEscolhidaId",
        "to": "OpcaoFornecedor",
        "indexed": true
      }
    ],
    "indexes": [
      "numero",
      "status",
      "produtoId",
      "opcaoEscolhidaId",
      "dataNecessaria"
    ],
    "uniqueKeys": [
      {
        "columns": [
          "numero"
        ]
      }
    ],
    "state": {
      "column": "status",
      "values": [
        "rascunho",
        "aguardandoAutorizacao",
        "autorizada",
        "rejeitada"
      ]
    },
    "missingFromL4": [
      "foreignKey:solicitacaoCompraId",
      "foreignKey:solicitacaoCompraId"
    ]
  }
} as const;

export default definition;
