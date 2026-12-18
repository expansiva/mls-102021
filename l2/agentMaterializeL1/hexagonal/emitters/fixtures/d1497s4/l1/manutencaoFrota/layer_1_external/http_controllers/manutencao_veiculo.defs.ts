/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/manutencao_veiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "manutencao_veiculo",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/manutencao_veiculo.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo",
      "function": "manutencaoFrota_manutencao_veiculo_getManutencaoVeiculo",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/manutencao_veiculo.defs.ts",
      "needs": [
        "I need the vehicle read by input.veiculoId, returning id, plate, model and year, with quilometragemAtual computed by rule quilometragemAtualIgualKmPainelAbastecimentoMaisRecente and avisoPreventiva computed by rule veiculoAlemKmProximaPreventiva.",
        "I need the planos linked to the vehicle filtered by input.veiculoId, returning id, veiculoId, details.periodicidade.tipo, details.periodicidade.intervalo and details.kmProximaPreventiva.",
        "I need the ordens linked to the vehicle filtered by input.veiculoId, returning id, veiculoId, planoManutencaoId, motivo, dataEntrada, dataSaida, details.oficina, details.descricao and details.custo."
      ],
      "usecases": [
        "viewVehicleMaintenance"
      ]
    },
    {
      "route": "manutencaoFrota.manutencao_veiculo.cadastrarPlano",
      "function": "manutencaoFrota_manutencao_veiculo_cadastrarPlano",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/manutencao_veiculo.defs.ts",
      "needs": [
        "I need to write the PlanoManutencao with veiculoId from input.veiculoId, tipo from input.details.periodicidade.tipo, intervalo from input.details.periodicidade.intervalo and kmProximaPreventiva from input.details.kmProximaPreventiva, and get back the created record with id, veiculoId, tipo, intervalo and kmProximaPreventiva.",
        "I need the write to enforce the rule planoPreventivaPeriodicidadePorKmOuMeses."
      ],
      "usecases": [
        "registerMaintenancePlan"
      ]
    },
    {
      "route": "manutencaoFrota.manutencao_veiculo.abrirOrdem",
      "function": "manutencaoFrota_manutencao_veiculo_abrirOrdem",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/manutencao_veiculo.defs.ts",
      "needs": [
        "I need to write the OrdemManutencao record with veiculoId from input.veiculoId, planoManutencaoId from input.planoManutencaoId, motivo from input.motivo, dataEntrada from input.dataEntrada, dataSaida from input.dataSaida, details.oficina from input.details.oficina, details.descricao from input.details.descricao and details.custo from input.details.custo; the write enforces dataSaidaAposDataEntrada and motivoCoerenteComPlano; the created record comes back with id, veiculoId, planoManutencaoId, motivo, dataEntrada, dataSaida, oficina, descricao and custo."
      ],
      "usecases": [
        "openMaintenanceOrder"
      ]
    },
    {
      "route": "manutencaoFrota.manutencao_veiculo.listVeiculo",
      "function": "manutencaoFrota_manutencao_veiculo_listVeiculo",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/manutencao_veiculo.defs.ts",
      "needs": [
        "the list of Veiculo records the whole organization can see, read from the Veiculo port list with no actor restriction",
        "for each visible Veiculo record, the option with the id and the display field details.identification.name"
      ],
      "usecases": [
        "selectVehicle"
      ]
    }
  ]
} as const;
