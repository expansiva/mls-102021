/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/endpoints/inicio_gestor.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "page": "inicio_gestor",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/inicio_gestor.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.inicio_gestor.resumoFrota",
      "kind": "qry",
      "calls": [
        {
          "as": "v",
          "usecase": {
            "nome": "listarVeiculos",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listarVeiculos.defs.ts"
          },
          "args": {
            "page": {
              "literal": 1,
              "why": "resumo sem página no contrato"
            },
            "pageSize": {
              "literal": 200,
              "why": "o máximo da plataforma"
            }
          },
          "want": [
            "items[].id",
            "items[].details.manutencaoFrota.quilometragemAtual"
          ]
        },
        {
          "as": "m",
          "usecase": {
            "nome": "localizarMotoristas",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/localizarMotoristas.defs.ts"
          },
          "args": {
            "page": {
              "literal": 1,
              "why": "resumo sem página no contrato"
            },
            "pageSize": {
              "literal": 200,
              "why": "o máximo da plataforma"
            }
          },
          "want": [
            "items[].id",
            "items[].details.manutencaoFrota.loginEmail"
          ]
        }
      ],
      "output": {
        "veiculos[].id": "v.items[].id",
        "veiculos[].details.manutencaoFrota.quilometragemAtual": "v.items[].details.manutencaoFrota.quilometragemAtual",
        "motoristas[].id": "m.items[].id",
        "motoristas[].details.manutencaoFrota.loginEmail": "m.items[].details.manutencaoFrota.loginEmail"
      },
      "rulesCovered": {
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
          "kind": "limite",
          "what": "a lista de motoristas traz no máximo 200",
          "why": "o contrato não tem página",
          "goesTo": "report do DefsL1 (contrato)"
        },
        {
          "kind": "contrato",
          "what": "o contrato não cita o grant gestorEstatisticaAbastecimento, que o cálculo do km usa",
          "goesTo": "report do DefsL1 (contrato)",
          "effect": "nenhum na geração: o controller confere pelo L4 (convenção 34)"
        }
      ]
    }
  ]
} as const;
export default definition;
