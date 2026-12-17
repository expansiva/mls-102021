/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-domain-v1",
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
    "groups": [
      {
        "path": "details",
        "required": true
      },
      {
        "path": "details.assetVehicle",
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
      }
    ],
    "fields": [
      {
        "path": "details.assetVehicle.model",
        "type": "string",
        "required": true,
        "writtenBy": "module"
      },
      {
        "path": "details.assetVehicle.plate",
        "type": "string",
        "required": true,
        "writtenBy": "module"
      },
      {
        "path": "details.assetVehicle.year",
        "type": "integer",
        "required": true,
        "writtenBy": "module"
      },
      {
        "path": "details.general",
        "type": "object",
        "required": false,
        "open": true,
        "writtenBy": "organization"
      },
      {
        "path": "details.identification.countryCode",
        "type": "string",
        "required": true,
        "indexed": true,
        "pattern": "^[A-Z]{2}$",
        "default": "US",
        "maxLength": 2,
        "writtenBy": "module"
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
        "path": "details.manutencaoFrota.motoristaId",
        "type": "record",
        "required": false,
        "to": [
          "Motorista"
        ],
        "writtenBy": "module"
      },
      {
        "path": "details.manutencaoFrota.quilometragemAtual",
        "type": "integer",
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
