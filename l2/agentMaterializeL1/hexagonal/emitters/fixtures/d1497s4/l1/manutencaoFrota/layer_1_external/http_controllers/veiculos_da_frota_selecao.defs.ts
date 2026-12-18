/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/veiculos_da_frota_selecao.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "veiculos_da_frota_selecao",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculos_da_frota_selecao.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota",
      "function": "manutencaoFrota_veiculos_da_frota_selecao_listarVeiculosFrota",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculos_da_frota_selecao.defs.ts",
      "needs": [
        "I need the vehicles carrying the role manutencaoFrota.Veiculo in the manager's organization, from the port list by role.",
        "When input.plate is informed, I need the list filtered in memory to keep only the vehicles whose details.assetVehicle.plate contains the input.plate text.",
        "I need the result paginated by input.page and input.pageSize, with hasMore indicating whether a next page exists.",
        "I need the items of the returned page to bring id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model and details.assetVehicle.year."
      ],
      "usecases": [
        "listFleetVehicles"
      ]
    }
  ]
} as const;
