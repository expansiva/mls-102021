/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/PlanoManutencaoTable.ts" enhancement="_blank"/>
import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';

export const tableDefinition = {
  "moduleId": "manutencaoFrota",
  "repositoryName": "planoManutencao",
  "tableName": "manutencaofrota_planomanutencao",
  "purpose": "transacao",
  "description": "manutencaofrota_planomanutencao",
  "backupHot": false,
  "storageProfile": "postgres",
  "writeMode": "sync",
  "columns": [
    {
      "name": "id",
      "postgresType": "TEXT"
    },
    {
      "name": "version",
      "postgresType": "INTEGER"
    },
    {
      "name": "veiculoId",
      "postgresType": "TEXT"
    },
    {
      "name": "details",
      "postgresType": "JSONB"
    }
  ],
  "primaryKey": [
    "id"
  ],
  "indexes": [
    {
      "name": "planoManutencao_veiculoId",
      "columns": [
        "veiculoId"
      ]
    }
  ],
  "version": 1
} satisfies TableDefinition;
