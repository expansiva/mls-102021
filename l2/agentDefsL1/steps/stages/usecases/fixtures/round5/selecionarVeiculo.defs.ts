/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/selecionarVeiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-usecase-v1",
  "artifactType": "l1Usecase",
  "name": "selecionarVeiculo",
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
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/quilometragemAtualIgualKmPainelAbastecimentoMaisRecente.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/scopes/consultarVeiculosAtribuidos.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/veiculoAlemKmProximaPreventiva.defs.ts"
  ],
  "input": [],
  "output": [
    {
      "name": "veiculos",
      "type": "VeiculoRow[]",
      "required": true
    }
  ],
  "reads": [
    {
      "args": [],
      "port": "VeiculoPort",
      "function": "locate_byRole"
    }
  ],
  "writes": [],
  "calls": [
    {
      "args": [
        "veiculos"
      ],
      "usecase": "scope:consultarVeiculosAtribuidos"
    },
    {
      "args": [
        "visible"
      ],
      "usecase": "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
    },
    {
      "args": [
        "visible"
      ],
      "usecase": "veiculoAlemKmProximaPreventiva"
    }
  ],
  "checks": [],
  "computes": [
    {
      "from": "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "field": "details.manutencaoFrota.quilometragemAtual",
      "formula": "Current odometer, from the most recent refueling of the vehicle."
    },
    {
      "from": "veiculoAlemKmProximaPreventiva",
      "field": "preventivaVencida",
      "formula": "Warns when the current odometer exceeds the km scheduled for the next preventive maintenance."
    }
  ],
  "errors": [],
  "transaction": false
} as const;

export default definition;
