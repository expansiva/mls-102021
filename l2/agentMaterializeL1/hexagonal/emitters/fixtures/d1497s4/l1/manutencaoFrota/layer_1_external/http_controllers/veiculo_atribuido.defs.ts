/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/veiculo_atribuido.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "veiculo_atribuido",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculo_atribuido.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
      "function": "manutencaoFrota_veiculo_atribuido_carregarVeiculoAtribuido",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculo_atribuido.defs.ts",
      "needs": [
        "From input.veiculoId, I need the Veiculo record by that id, returning the plate, model and year.",
        "The actor comes from ctx; I need the vehicle returned only when its Veiculo.details.manutencaoFrota.motoristaId is the Motorista of the session, per rule motoristaVeApenasVeiculosAtribuidos.",
        "After reading the vehicle, I need the panel mileage of its most recent Abastecimento to fill Veiculo.details.manutencaoFrota.quilometragemAtual, per rule quilometragemAtualIgualKmPainelAbastecimentoMaisRecente."
      ],
      "usecases": [
        "viewAssignedVehicle"
      ]
    },
    {
      "route": "manutencaoFrota.veiculo_atribuido.salvarAbastecimento",
      "function": "manutencaoFrota_veiculo_atribuido_salvarAbastecimento",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculo_atribuido.defs.ts",
      "needs": [
        "the liters from input.details.litros and the value from input.details.valor pass the abastecimentoValoresPositivos rule",
        "the panel mileage from input.details.kmPainel passes the abastecimentoKmMonotono rule against the previous abastecimento of the same vehicle, listed via the Abastecimento listByForeignKey for input.veiculoId",
        "the vehicle from input.veiculoId passes the abastecimentoVeiculoAtribuidoAoMotorista rule for the driver of the session from ctx",
        "the write creates the abastecimento with veiculoId from input.veiculoId, data from input.data, liters from input.details.litros, value from input.details.valor, and panel mileage from input.details.kmPainel",
        "after the write, I need the abastecimento record by the created id, with id, version, veiculoId, data and details (litros, valor and kmPainel)",
        "the vehicle quilometragemAtual follows the quilometragemAtualIgualKmPainelAbastecimentoMaisRecente rule when this abastecimento is the most recent"
      ],
      "usecases": [
        "recordRefueling"
      ]
    },
    {
      "route": "manutencaoFrota.veiculo_atribuido.listVeiculo",
      "function": "manutencaoFrota_veiculo_atribuido_listVeiculo",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculo_atribuido.defs.ts",
      "needs": [
        "from the session I need the Motorista of the session",
        "I need the list of Veiculo records",
        "from the listed Veiculo records I need only those whose details.manutencaoFrota.motoristaId equals the Motorista of the session, per the actor scope consultarVeiculosAtribuidos and the rule motoristaVeApenasVeiculosAtribuidos",
        "from the visible Veiculo records I need options[].id and options[].details.identification.name"
      ],
      "usecases": [
        "listAssignedVehicles"
      ]
    }
  ]
} as const;
