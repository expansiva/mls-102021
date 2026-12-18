/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-domain-v2",
  "artifactType": "l1DomainEntity",
  "artifactId": "Veiculo",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/mdm.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/Veiculo.defs.ts"
  ],
  "data": {
    "storage": "mdm",
    "fields": [
      {
        "path": "details.assetVehicle.model",
        "writtenBy": "module"
      },
      {
        "path": "details.assetVehicle.plate",
        "writtenBy": "module"
      },
      {
        "path": "details.assetVehicle.year",
        "writtenBy": "module"
      },
      {
        "path": "details.general",
        "writtenBy": "organization"
      },
      {
        "path": "details.identification.countryCode",
        "writtenBy": "module"
      },
      {
        "path": "details.identification.name",
        "writtenBy": "module"
      },
      {
        "path": "details.manutencaoFrota.motoristaId",
        "writtenBy": "module"
      },
      {
        "path": "details.manutencaoFrota.quilometragemAtual",
        "derived": true
      },
      {
        "path": "id",
        "writtenBy": "system"
      },
      {
        "path": "version",
        "writtenBy": "system"
      }
    ]
  }
} as const;

export default definition;
