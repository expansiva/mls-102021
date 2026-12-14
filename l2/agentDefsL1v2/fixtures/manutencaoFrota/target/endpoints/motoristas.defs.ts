/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/endpoints/motoristas.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "page": "motoristas",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/motoristas.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.motoristas.localizarMotoristas",
      "kind": "qry",
      "calls": [
        {
          "as": "m",
          "usecase": {
            "nome": "localizarMotoristas",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/localizarMotoristas.defs.ts"
          },
          "args": {
            "nomeContem": "input.nome",
            "page": "input.page",
            "pageSize": "input.pageSize"
          },
          "want": [
            "items[].id",
            "items[].details.identification.name",
            "items[].details.manutencaoFrota.loginEmail",
            "page",
            "pageSize",
            "hasMore"
          ]
        }
      ],
      "output": {
        "items.items[].id": "m.items[].id",
        "items.items[].details.identification.name": "m.items[].details.identification.name",
        "items.items[].details.manutencaoFrota.loginEmail": "m.items[].details.manutencaoFrota.loginEmail",
        "items.page": "m.page",
        "items.pageSize": "m.pageSize",
        "items.hasMore": "m.hasMore"
      },
      "rulesCovered": {},
      "gaps": []
    },
    {
      "route": "manutencaoFrota.motoristas.consultarMotorista",
      "kind": "qry",
      "calls": [
        {
          "as": "m",
          "usecase": {
            "nome": "consultarMotorista",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/consultarMotorista.defs.ts"
          },
          "args": {
            "motoristaId": "input.id"
          },
          "want": [
            "id",
            "details.manutencaoFrota.loginEmail"
          ]
        }
      ],
      "output": {
        "motorista.id": "m.id",
        "motorista.details.manutencaoFrota.loginEmail": "m.details.manutencaoFrota.loginEmail"
      },
      "rulesCovered": {},
      "gaps": []
    }
  ]
} as const;
export default definition;
