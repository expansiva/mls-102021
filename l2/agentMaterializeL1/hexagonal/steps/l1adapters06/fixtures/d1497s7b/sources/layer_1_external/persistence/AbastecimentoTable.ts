/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/AbastecimentoTable.ts" enhancement="_blank"/>
import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';

export const tableDefinition = {
  "moduleId": "manutencaoFrota",
  "repositoryName": "abastecimento",
  "tableName": "manutencaofrota_abastecimento",
  "purpose": "transacao",
  "description": "manutencaofrota_abastecimento",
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
      "name": "data",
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
      "name": "abastecimento_veiculoId",
      "columns": [
        "veiculoId"
      ]
    },
    {
      "name": "abastecimento_data",
      "columns": [
        "data"
      ]
    }
  ],
  "version": 1
} satisfies TableDefinition;
