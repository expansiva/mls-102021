/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/endpoints/veiculos_da_frota_selecao.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "page": "veiculos_da_frota_selecao",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculos_da_frota_selecao.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota",
      "kind": "qry",
      "calls": [
        {
          "as": "l",
          "usecase": {
            "nome": "listarVeiculos",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listarVeiculos.defs.ts"
          },
          "args": {
            "placaOuModeloContem": "input.details.assetVehicle.plate",
            "campos": {
              "literal": [
                "details.assetVehicle.plate"
              ],
              "why": "o texto da rota busca só a placa"
            },
            "page": "input.page",
            "pageSize": "input.pageSize"
          },
          "want": [
            "items[].id",
            "items[].details.identification.name",
            "items[].details.assetVehicle.plate",
            "items[].details.assetVehicle.model",
            "items[].details.assetVehicle.year",
            "page",
            "pageSize",
            "hasMore"
          ]
        }
      ],
      "output": {
        "items.items[].id": "l.items[].id",
        "items.items[].details.identification.name": "l.items[].details.identification.name",
        "items.items[].details.assetVehicle.plate": "l.items[].details.assetVehicle.plate",
        "items.items[].details.assetVehicle.model": "l.items[].details.assetVehicle.model",
        "items.items[].details.assetVehicle.year": "l.items[].details.assetVehicle.year",
        "items.page": "l.page",
        "items.pageSize": "l.pageSize",
        "items.hasMore": "l.hasMore"
      },
      "rulesCovered": {},
      "gaps": []
    }
  ]
} as const;
export default definition;
