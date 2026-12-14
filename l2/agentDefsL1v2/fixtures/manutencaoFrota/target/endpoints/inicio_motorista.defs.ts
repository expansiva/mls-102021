/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/endpoints/inicio_motorista.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "page": "inicio_motorista",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/inicio_motorista.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
      "kind": "qry",
      "calls": [
        {
          "as": "l",
          "usecase": {
            "nome": "listarVeiculos",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listarVeiculos.defs.ts"
          },
          "args": {
            "page": {
              "literal": 1,
              "why": "lista sem página no contrato"
            },
            "pageSize": {
              "literal": 200,
              "why": "o máximo da plataforma"
            }
          },
          "want": [
            "items[].id",
            "items[].details.assetVehicle.plate",
            "items[].details.manutencaoFrota.quilometragemAtual"
          ]
        }
      ],
      "output": {
        "veiculos[].id": "l.items[].id",
        "veiculos[].details.assetVehicle.plate": "l.items[].details.assetVehicle.plate",
        "veiculos[].details.manutencaoFrota.quilometragemAtual": "l.items[].details.manutencaoFrota.quilometragemAtual"
      },
      "rulesCovered": {
        "motoristaVeApenasVeiculosAtribuidos": "listarVeiculos.checks (filtro)",
        "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente": "listarVeiculos.computes"
      },
      "gaps": [
        {
          "kind": "limite",
          "what": "a lista traz no máximo 200 veículos; com mais, sai cortada (hasMore descartado)",
          "why": "o contrato não tem página nesta rota",
          "goesTo": "report do DefsL1 (contrato)"
        },
        {
          "kind": "contrato",
          "what": "o contrato não cita o grant registrarAbastecimento, que o cálculo do km usa",
          "goesTo": "report do DefsL1 (contrato)",
          "effect": "nenhum na geração: o controller confere pelo L4 (convenção 34)"
        }
      ]
    }
  ]
} as const;
export default definition;
