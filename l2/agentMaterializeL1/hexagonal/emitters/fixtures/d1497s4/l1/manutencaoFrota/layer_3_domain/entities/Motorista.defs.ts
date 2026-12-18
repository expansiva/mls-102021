/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-domain-v2",
  "artifactType": "l1DomainEntity",
  "artifactId": "Motorista",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102034_/l4/ontology/mdm.defs.ts",
    "_102047_/l4/manutencaoFrota/ontology/Motorista.defs.ts"
  ],
  "data": {
    "storage": "mdm",
    "fields": [
      {
        "path": "details.general",
        "writtenBy": "organization"
      },
      {
        "path": "details.identification.name",
        "writtenBy": "module"
      },
      {
        "path": "details.identification.status",
        "writtenBy": "system"
      },
      {
        "path": "details.identification.subtype",
        "writtenBy": "system"
      },
      {
        "path": "details.manutencaoFrota.loginEmail",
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
