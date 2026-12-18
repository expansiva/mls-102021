/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/OrdemManutencaoTable.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Table",
  "artifactId": "OrdemManutencaoTable",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "OrdemManutencao",
    "source": "_102047_/l4/manutencaoFrota/ontology/OrdemManutencao.defs.ts",
    "tableName": "manutencaofrota_ordemmanutencao",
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
        "name": "planoManutencaoId",
        "type": "record",
        "required": false
      },
      {
        "name": "motivo",
        "type": "enum",
        "required": true,
        "enum": [
          "preventivaVencida",
          "defeito"
        ]
      },
      {
        "name": "dataEntrada",
        "type": "date",
        "required": true
      },
      {
        "name": "dataSaida",
        "type": "date",
        "required": false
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
      },
      {
        "column": "planoManutencaoId",
        "to": "PlanoManutencao",
        "indexed": true
      }
    ],
    "indexes": [
      "veiculoId",
      "planoManutencaoId",
      "motivo",
      "dataEntrada",
      "dataSaida"
    ],
    "uniqueKeys": []
  }
} as const;

export default definition;
