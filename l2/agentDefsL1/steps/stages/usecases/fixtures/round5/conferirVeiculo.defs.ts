/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/conferirVeiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-usecase-v1",
  "artifactType": "l1Usecase",
  "name": "conferirVeiculo",
  "rules": {
    "applies": [],
    "calls": [
      "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "veiculoAlemKmProximaPreventiva"
    ]
  },
  "scopes": [
    "scope:consultarVeiculosAtribuidos"
  ],
  "events": [],
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/VeiculoPort.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_3_domain/errors.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/quilometragemAtualIgualKmPainelAbastecimentoMaisRecente.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/scopes/consultarVeiculosAtribuidos.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/veiculoAlemKmProximaPreventiva.defs.ts"
  ],
  "input": [
    {
      "name": "id",
      "type": "string",
      "required": true
    }
  ],
  "output": [
    {
      "name": "veiculo",
      "type": "VeiculoFrota",
      "required": true
    }
  ],
  "reads": [
    {
      "args": [
        "id"
      ],
      "port": "VeiculoPort",
      "function": "read_byId"
    }
  ],
  "writes": [],
  "calls": [
    {
      "args": [
        "id"
      ],
      "usecase": "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
    },
    {
      "args": [
        "id"
      ],
      "usecase": "veiculoAlemKmProximaPreventiva"
    },
    {
      "args": [
        "id"
      ],
      "usecase": "scope:consultarVeiculosAtribuidos"
    }
  ],
  "checks": [
    {
      "code": "NOT_FOUND",
      "when": "no vehicle exists for the given id",
      "category": "notFound"
    },
    {
      "code": "NOT_FOUND",
      "when": "the scope consultarVeiculosAtribuidos returns no visible record",
      "category": "notFound"
    }
  ],
  "computes": [
    {
      "from": "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "field": "veiculo.details.manutencaoFrota.quilometragemAtual",
      "formula": "the odometer reading of the most recent refueling registered for the vehicle"
    },
    {
      "from": "veiculoAlemKmProximaPreventiva",
      "field": "veiculo.preventivaVencida",
      "formula": "the current odometer reading exceeds the km forecast for the next preventive maintenance"
    }
  ],
  "errors": [],
  "transaction": false
} as const;

export default definition;
