/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/PlanoManutencao.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-domain-v1",
  "artifactType": "l1DomainEntity",
  "artifactId": "PlanoManutencao",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/tdm.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/PlanoManutencao.defs.ts"
  ],
  "data": {
    "storage": "table",
    "groups": [
      {
        "path": "details",
        "required": true
      },
      {
        "path": "details.periodicidade",
        "required": true
      }
    ],
    "fields": [
      {
        "path": "details.kmProximaPreventiva",
        "type": "integer",
        "required": false,
        "writtenBy": "module"
      },
      {
        "path": "details.periodicidade.intervalo",
        "type": "integer",
        "required": true,
        "min": 1,
        "writtenBy": "module"
      },
      {
        "path": "details.periodicidade.tipo",
        "type": "enum",
        "required": true,
        "enum": [
          "km",
          "months"
        ],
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
