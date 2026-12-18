/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-domain-v2",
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
    "fields": [
      {
        "path": "dataEntrada",
        "writtenBy": "module"
      },
      {
        "path": "dataSaida",
        "writtenBy": "module"
      },
      {
        "path": "details.custo",
        "writtenBy": "module"
      },
      {
        "path": "details.descricao",
        "writtenBy": "module"
      },
      {
        "path": "details.oficina",
        "writtenBy": "module"
      },
      {
        "path": "id",
        "writtenBy": "system"
      },
      {
        "path": "motivo",
        "writtenBy": "module"
      },
      {
        "path": "planoManutencaoId",
        "writtenBy": "module"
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
