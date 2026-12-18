/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/PlanoManutencao.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-domain-v2",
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
    "fields": [
      {
        "path": "details.kmProximaPreventiva",
        "writtenBy": "module"
      },
      {
        "path": "details.periodicidade.intervalo",
        "writtenBy": "module"
      },
      {
        "path": "details.periodicidade.tipo",
        "writtenBy": "module"
      },
      {
        "path": "id",
        "writtenBy": "system"
      },
      {
        "path": "veiculoId",
        "writtenBy": "module"
      },
      {
        "path": "version",
        "writtenBy": "system"
      }
    ]
  }
} as const;

export default definition;
