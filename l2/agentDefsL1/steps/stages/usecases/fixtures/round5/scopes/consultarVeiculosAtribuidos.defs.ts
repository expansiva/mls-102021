/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/scopes/consultarVeiculosAtribuidos.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-usecase-v1",
  "artifactType": "l1ScopeUsecase",
  "name": "consultarVeiculosAtribuidos",
  "rules": {
    "applies": [
      "motoristaVeApenasVeiculosAtribuidos"
    ],
    "calls": []
  },
  "scopes": [],
  "events": [],
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.defs.ts",
    "_102047_/l4/manutencaoFrota/access.defs.ts",
    "_102047_/l4/manutencaoFrota/rules.defs.ts"
  ],
  "input": [
    {
      "name": "records",
      "type": "VeiculoRow[]",
      "required": true
    }
  ],
  "output": [
    {
      "name": "visible",
      "type": "VeiculoRow[]",
      "required": true
    }
  ],
  "reads": [],
  "writes": [],
  "calls": [],
  "checks": [],
  "computes": [
    {
      "from": "motoristaVeApenasVeiculosAtribuidos",
      "field": "visible",
      "formula": "records.filter(r => r.details.manutencaoFrota.motoristaId === sessionActor.mdmId)"
    }
  ],
  "errors": [],
  "transaction": false,
  "grant": "consultarVeiculosAtribuidos",
  "entity": "Veiculo",
  "appliesTo": [
    "motorista"
  ],
  "passThroughFor": [
    "gestor"
  ]
} as const;

export default definition;
