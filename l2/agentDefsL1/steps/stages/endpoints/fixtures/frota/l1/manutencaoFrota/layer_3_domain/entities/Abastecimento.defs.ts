/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Abastecimento.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-domain-v1",
  "artifactType": "l1DomainEntity",
  "artifactId": "Abastecimento",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/tdm.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/Abastecimento.defs.ts"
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
        "path": "data",
        "type": "date",
        "required": true,
        "indexed": true,
        "writtenBy": "module"
      },
      {
        "path": "details.kmPainel",
        "type": "integer",
        "required": true,
        "min": 0,
        "writtenBy": "module"
      },
      {
        "path": "details.litros",
        "type": "number",
        "required": true,
        "min": 0,
        "writtenBy": "module"
      },
      {
        "path": "details.valor",
        "type": "money",
        "required": true,
        "min": 0,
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
