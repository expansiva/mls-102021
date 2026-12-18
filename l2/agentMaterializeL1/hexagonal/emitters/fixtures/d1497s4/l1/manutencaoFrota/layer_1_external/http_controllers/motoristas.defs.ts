/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/motoristas.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "motoristas",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/motoristas.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.motoristas.localizarMotoristas",
      "function": "manutencaoFrota_motoristas_localizarMotoristas",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/motoristas.defs.ts",
      "needs": [
        "I need the list of Motorista records of the whole organization from the Motorista list, filtering by input.nome as a case-insensitive partial match on Motorista.details.identification.name when it is provided.",
        "I need the page of those records selected by input.page and input.pageSize.",
        "After the list, I need the login email of each motorista on the page, read from the platform login index, because Motorista.details.manutencaoFrota.loginEmail is derived and never stored.",
        "I need hasMore for the returned page."
      ],
      "usecases": [
        "searchDrivers"
      ]
    },
    {
      "route": "manutencaoFrota.motoristas.consultarMotorista",
      "function": "manutencaoFrota_motoristas_consultarMotorista",
      "contract": "_102047_/l2/manutencaoFrota/web/contracts/motoristas.defs.ts",
      "needs": [
        "I need the Motorista record by input.id, and motorista.id from it.",
        "after the record read, I need motorista.details.manutencaoFrota.loginEmail from the platform login index for the motorista id."
      ],
      "usecases": [
        "viewDriver"
      ]
    }
  ]
} as const;
