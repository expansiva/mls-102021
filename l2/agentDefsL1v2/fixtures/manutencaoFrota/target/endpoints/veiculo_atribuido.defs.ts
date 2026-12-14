/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/endpoints/veiculo_atribuido.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "page": "veiculo_atribuido",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/veiculo_atribuido.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
      "kind": "qry",
      "calls": [
        {
          "as": "v",
          "usecase": {
            "nome": "consultarVeiculo",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/consultarVeiculo.defs.ts"
          },
          "args": {
            "veiculoId": "input.veiculoId"
          },
          "want": [
            "details.assetVehicle.plate",
            "details.assetVehicle.model",
            "details.assetVehicle.year",
            "details.manutencaoFrota.quilometragemAtual"
          ]
        }
      ],
      "output": {
        "veiculo.details.assetVehicle.plate": "v.details.assetVehicle.plate",
        "veiculo.details.assetVehicle.model": "v.details.assetVehicle.model",
        "veiculo.details.assetVehicle.year": "v.details.assetVehicle.year",
        "veiculo.details.manutencaoFrota.quilometragemAtual": "v.details.manutencaoFrota.quilometragemAtual"
      },
      "rulesCovered": {
        "motoristaVeApenasVeiculosAtribuidos": "consultarVeiculo.checks",
        "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente": "consultarVeiculo.computes"
      },
      "gaps": []
    },
    {
      "route": "manutencaoFrota.veiculo_atribuido.salvarAbastecimento",
      "kind": "cmd",
      "calls": [
        {
          "as": "a",
          "usecase": {
            "nome": "registrarAbastecimento",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/registrarAbastecimento.defs.ts"
          },
          "args": {
            "veiculoId": "input.veiculoId",
            "data": "input.data",
            "details.litros": "input.details.litros",
            "details.valor": "input.details.valor",
            "details.kmPainel": "input.details.kmPainel"
          },
          "want": [
            "id",
            "version",
            "veiculoId",
            "data",
            "details.litros",
            "details.valor",
            "details.kmPainel"
          ]
        }
      ],
      "output": {
        "abastecimento.id": "a.id",
        "abastecimento.version": "a.version",
        "abastecimento.veiculoId": "a.veiculoId",
        "abastecimento.data": "a.data",
        "abastecimento.details.litros": "a.details.litros",
        "abastecimento.details.valor": "a.details.valor",
        "abastecimento.details.kmPainel": "a.details.kmPainel"
      },
      "rulesCovered": {
        "abastecimentoValoresPositivos": "registrarAbastecimento.checks",
        "abastecimentoKmMonotono": "registrarAbastecimento.checks",
        "abastecimentoVeiculoAtribuidoAoMotorista": "registrarAbastecimento.checks",
        "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente": "registrarAbastecimento.notWritten (derivada; cumprida pela gravação do abastecimento)"
      },
      "gaps": [
        {
          "kind": "contrato",
          "what": "o contrato cita só registrarAbastecimento; ler o veículo pede consultarVeiculosAtribuidos",
          "goesTo": "report do DefsL1 (contrato)",
          "effect": "nenhum na geração: o controller confere pelo L4 (convenção 34)"
        }
      ]
    },
    {
      "route": "manutencaoFrota.veiculo_atribuido.listVeiculo",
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
              "why": "lista de opção do formulário, sem página na tela"
            },
            "pageSize": {
              "literal": 200,
              "why": "o máximo da plataforma"
            }
          },
          "want": [
            "items[].id",
            "items[].details.identification.name"
          ]
        }
      ],
      "output": {
        "options[].id": "l.items[].id",
        "options[].details.identification.name": "l.items[].details.identification.name"
      },
      "rulesCovered": {
        "escopo do grant consultarVeiculosAtribuidos (dataScope custom: veículos do Motorista da sessão)": "listarVeiculos.checks (motoristaVeApenasVeiculosAtribuidos, como filtro)"
      },
      "gaps": [
        {
          "kind": "limite",
          "what": "a lista de opção traz no máximo 200 veículos; com mais, o hasMore é descartado e a lista sai cortada",
          "why": "o contrato não tem página nesta rota",
          "goesTo": "report do DefsL1 (contrato), não Improve"
        }
      ]
    }
  ]
} as const;
export default definition;
