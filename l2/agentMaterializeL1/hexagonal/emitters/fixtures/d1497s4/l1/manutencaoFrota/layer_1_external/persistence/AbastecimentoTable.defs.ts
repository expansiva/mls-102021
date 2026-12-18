/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/AbastecimentoTable.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Table",
  "artifactId": "AbastecimentoTable",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "Abastecimento",
    "source": "_102047_/l4/manutencaoFrota/ontology/Abastecimento.defs.ts",
    "tableName": "manutencaofrota_abastecimento",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "required": true
      },
      {
        "name": "version",
        "type": "integer",
        "required": true
      },
      {
        "name": "veiculoId",
        "type": "record",
        "required": true
      },
      {
        "name": "data",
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
        "column": "veiculoId",
        "to": "Veiculo",
        "indexed": true
      }
    ],
    "indexes": [
      "veiculoId",
      "data"
    ],
    "uniqueKeys": []
  }
} as const;

export default definition;
