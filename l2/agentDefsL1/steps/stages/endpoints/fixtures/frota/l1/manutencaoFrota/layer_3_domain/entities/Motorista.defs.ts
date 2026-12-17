/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-domain-v1",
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
    "groups": [
      {
        "path": "details",
        "required": true
      },
      {
        "path": "details.base",
        "required": false
      },
      {
        "path": "details.identification",
        "required": true
      },
      {
        "path": "details.manutencaoFrota",
        "required": false
      },
      {
        "path": "details.person",
        "required": false
      }
    ],
    "fields": [
      {
        "path": "details.general",
        "type": "object",
        "required": false,
        "open": true,
        "writtenBy": "organization"
      },
      {
        "path": "details.identification.name",
        "type": "string",
        "required": true,
        "indexed": true,
        "maxLength": 200,
        "writtenBy": "module"
      },
      {
        "path": "details.identification.status",
        "type": "enum",
        "required": true,
        "enum": [
          "Active",
          "Inactive",
          "Merged",
          "Blocked"
        ],
        "indexed": true,
        "writtenBy": "system"
      },
      {
        "path": "details.identification.subtype",
        "type": "enum",
        "required": true,
        "enum": [
          "Person"
        ],
        "indexed": true,
        "writtenBy": "system"
      },
      {
        "path": "details.manutencaoFrota.loginEmail",
        "type": "string",
        "required": false,
        "derived": true
      },
      {
        "path": "id",
        "type": "uuid",
        "required": true,
        "indexed": true,
        "writtenBy": "system"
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
