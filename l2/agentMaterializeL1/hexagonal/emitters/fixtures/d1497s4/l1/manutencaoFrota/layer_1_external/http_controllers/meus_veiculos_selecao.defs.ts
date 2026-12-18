/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/meus_veiculos_selecao.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "meus_veiculos_selecao",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/meus_veiculos_selecao.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
      "function": "manutencaoFrota_meus_veiculos_selecao_listarVeiculosAtribuidos",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/meus_veiculos_selecao.defs.ts",
      "needs": [
        "the authenticated Motorista comes from the session and gives its id to filter the vehicles",
        "I need the visible Veiculo rows, filtered by details.manutencaoFrota.motoristaId equal to the session Motorista id, applying the rule motoristaVeApenasVeiculosAtribuidos; they come back with id, details.identification.name and details.assetVehicle.plate",
        "after the visible vehicles list, for each vehicle I need its Abastecimento rows by foreign key veiculoId ordered by data descending; the most recent one gives details.kmPainel as details.manutencaoFrota.quilometragemAtual, applying the rule quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
      ],
      "usecases": [
        "listAssignedVehicles"
      ]
    }
  ]
} as const;
