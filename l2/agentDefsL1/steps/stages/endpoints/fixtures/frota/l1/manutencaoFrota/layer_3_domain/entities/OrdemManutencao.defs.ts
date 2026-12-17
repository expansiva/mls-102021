/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-domain-v1",
  "artifactType": "l1DomainEntity",
  "artifactId": "OrdemManutencao",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/tdm.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/OrdemManutencao.defs.ts"
  ],
  "data": {
    "storage": "table",
    "groups": [
      {
        "path": "details",
        "required": true
      }
    ],
    "fields": [
      {
        "path": "dataEntrada",
        "type": "date",
        "required": true,
        "indexed": true,
        "writtenBy": "module"
      },
      {
        "path": "dataSaida",
        "type": "date",
        "required": false,
        "indexed": true,
        "writtenBy": "module"
      },
      {
        "path": "details.custo",
        "type": "money",
        "required": false,
        "writtenBy": "module"
      },
      {
        "path": "details.descricao",
        "type": "text",
        "required": true,
        "writtenBy": "module"
      },
      {
        "path": "details.oficina",
        "type": "string",
        "required": true,
        "writtenBy": "module"
      },
      {
        "path": "id",
        "type": "uuid",
        "required": true,
        "indexed": true,
        "writtenBy": "system"
      },
      {
        "path": "motivo",
        "type": "enum",
        "required": true,
        "enum": [
          "preventivaVencida",
          "defeito"
        ],
        "indexed": true,
        "writtenBy": "module"
      },
      {
        "path": "planoManutencaoId",
        "type": "record",
        "required": false,
        "to": [
          "PlanoManutencao"
        ],
        "indexed": true,
        "writtenBy": "module"
      },
      {
        "path": "veiculoId",
        "type": "record",
        "required": true,
        "to": [
          "Veiculo"
        ],
        "indexed": true,
        "writtenBy": "module"
      },
      {
        "path": "version",
        "type": "integer",
        "required": true,
        "writtenBy": "system"
      }
    ]
  }
} as const;

export default definition;
