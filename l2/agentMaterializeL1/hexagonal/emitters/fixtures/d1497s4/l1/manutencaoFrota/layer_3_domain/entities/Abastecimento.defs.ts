/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Abastecimento.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-domain-v2",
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
    "fields": [
      {
        "path": "data",
        "writtenBy": "module"
      },
      {
        "path": "details.kmPainel",
        "writtenBy": "module"
      },
      {
        "path": "details.litros",
        "writtenBy": "module"
      },
      {
        "path": "details.valor",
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
