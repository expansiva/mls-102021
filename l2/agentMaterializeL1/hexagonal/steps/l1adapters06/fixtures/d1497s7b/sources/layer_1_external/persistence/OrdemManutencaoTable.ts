/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/persistence/OrdemManutencaoTable.ts" enhancement="_blank"/>
import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';

export const tableDefinition = {
  "moduleId": "manutencaoFrota",
  "repositoryName": "ordemManutencao",
  "tableName": "manutencaofrota_ordemmanutencao",
  "purpose": "transacao",
  "description": "manutencaofrota_ordemmanutencao",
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
      "name": "planoManutencaoId",
      "postgresType": "TEXT",
      "nullable": true
    },
    {
      "name": "motivo",
      "postgresType": "TEXT"
    },
    {
      "name": "dataEntrada",
      "postgresType": "TEXT"
    },
    {
      "name": "dataSaida",
      "postgresType": "TEXT",
      "nullable": true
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
      "name": "ordemManutencao_veiculoId",
      "columns": [
        "veiculoId"
      ]
    },
    {
      "name": "ordemManutencao_planoManutencaoId",
      "columns": [
        "planoManutencaoId"
      ]
    },
    {
      "name": "ordemManutencao_motivo",
      "columns": [
        "motivo"
      ]
    },
    {
      "name": "ordemManutencao_dataEntrada",
      "columns": [
        "dataEntrada"
      ]
    },
    {
      "name": "ordemManutencao_dataSaida",
      "columns": [
        "dataSaida"
      ]
    }
  ],
  "version": 1
} satisfies TableDefinition;
