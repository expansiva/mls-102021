/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/inicio_motorista.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "inicio_motorista",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/inicio_motorista.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
      "function": "manutencaoFrota_inicio_motorista_listarVeiculosAtribuidos",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/inicio_motorista.defs.ts",
      "needs": [
        "From the session I need the authenticated Motorista id.",
        "The vehicles are filtered by the rule motoristaVeApenasVeiculosAtribuidos so that only the ones whose details.manutencaoFrota.motoristaId matches the session Motorista come back, each with its id and details.assetVehicle.plate.",
        "For each assigned vehicle I need the most recent Abastecimento by data for that vehicle, and its details.kmPainel becomes details.manutencaoFrota.quilometragemAtual per the rule quilometragemAtualIgualKmPainelAbastecimentoMaisRecente."
      ],
      "usecases": [
        "listAssignedVehicles"
      ]
    }
  ]
} as const;
