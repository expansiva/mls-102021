/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/inicio_gestor.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "inicio_gestor",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/inicio_gestor.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.inicio_gestor.resumoFrota",
      "function": "manutencaoFrota_inicio_gestor_resumoFrota",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/inicio_gestor.defs.ts",
      "needs": [
        "I need the organization's vehicles to produce veiculos[].id and veiculos[].details.identification.name.",
        "After the list of vehicles, for each vehicle I need the abastecimentos of that vehicle to produce veiculos[].details.manutencaoFrota.quilometragemAtual per rule quilometragemAtualIgualKmPainelAbastecimentoMaisRecente.",
        "I need the organization's motoristas to produce motoristas[].id and motoristas[].details.identification.name.",
        "After the list of motoristas, for each motorista I need the login email from the platform login index to produce motoristas[].details.manutencaoFrota.loginEmail."
      ],
      "usecases": [
        "viewFleetSummary"
      ]
    }
  ]
} as const;
