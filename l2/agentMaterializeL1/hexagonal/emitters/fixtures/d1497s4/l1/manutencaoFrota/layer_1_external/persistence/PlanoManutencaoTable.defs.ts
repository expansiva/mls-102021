/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/PlanoManutencaoTable.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Table",
  "artifactId": "PlanoManutencaoTable",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "PlanoManutencao",
    "source": "_102047_/l4/manutencaoFrota/ontology/PlanoManutencao.defs.ts",
    "tableName": "manutencaofrota_planomanutencao",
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
      "veiculoId"
    ],
    "uniqueKeys": []
  }
} as const;

export default definition;
