/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/endpoints/manutencao_veiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "page": "manutencao_veiculo",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/manutencao_veiculo.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo",
      "kind": "qry",
      "gaps": [],
      "unavailable": {
        "code": "ROUTE_UNAVAILABLE",
        "status": 501,
        "missing": "avisoPreventiva (obrigatório na saída) pede o km previsto da próxima preventiva, que o L4 não tem",
        "improve": "l4Gap.situacaoDoPlano",
        "convention": "37"
      },
      "calls": [],
      "plannedCallsWhenL4Answers": "consultarVeiculo { veiculoId } + a lista de planos e a de ordens do veículo (listByForeignKey veiculoId, que o L4 declara) — os dois casos de uso de lista não foram criados, porque a rota não é gerada e mais ninguém os chama"
    },
    {
      "route": "manutencaoFrota.manutencao_veiculo.cadastrarPlano",
      "kind": "cmd",
      "calls": [
        {
          "as": "p",
          "usecase": {
            "nome": "cadastrarPlanoPreventiva",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/cadastrarPlanoPreventiva.defs.ts"
          },
          "args": {
            "veiculoId": "input.veiculoId",
            "details.periodicidade.tipo": "input.details.periodicidade.tipo",
            "details.periodicidade.intervalo": "input.details.periodicidade.intervalo"
          },
          "want": [
            "id",
            "veiculoId",
            "details.periodicidade.tipo",
            "details.periodicidade.intervalo"
          ]
        }
      ],
      "output": {
        "id": "p.id",
        "veiculoId": "p.veiculoId",
        "tipo": "p.details.periodicidade.tipo",
        "intervalo": "p.details.periodicidade.intervalo"
      },
      "rulesCovered": {
        "planoPreventivaPeriodicidadePorKmOuMeses": "cadastrarPlanoPreventiva.checks"
      },
      "gaps": [
        {
          "kind": "contrato",
          "what": "o contrato cita só gerirManutencao; ler o veículo pede gerirCadastrosFrota",
          "goesTo": "report do DefsL1 (contrato)",
          "effect": "nenhum na geração: o controller confere pelo L4 (convenção 34)"
        }
      ]
    },
    {
      "route": "manutencaoFrota.manutencao_veiculo.abrirOrdem",
      "kind": "cmd",
      "calls": [
        {
          "as": "o",
          "usecase": {
            "nome": "abrirOrdemManutencao",
            "arquivo": "_102047_/l1/manutencaoFrota/layer_2_application/usecases/abrirOrdemManutencao.defs.ts"
          },
          "args": {
            "veiculoId": "input.veiculoId",
            "planoManutencaoId": "input.planoManutencaoId",
            "motivo": "input.motivo",
            "dataEntrada": "input.dataEntrada",
            "dataSaida": "input.dataSaida",
            "details.oficina": "input.details.oficina",
            "details.descricao": "input.details.descricao",
            "details.custo": "input.details.custo"
          },
          "want": [
            "id",
            "veiculoId",
            "planoManutencaoId",
            "motivo",
            "dataEntrada",
            "dataSaida",
            "details.oficina",
            "details.descricao",
            "details.custo"
          ]
        }
      ],
      "output": {
        "id": "o.id",
        "veiculoId": "o.veiculoId",
        "planoManutencaoId": "o.planoManutencaoId",
        "motivo": "o.motivo",
        "dataEntrada": "o.dataEntrada",
        "dataSaida": "o.dataSaida",
        "oficina": "o.details.oficina",
        "descricao": "o.details.descricao",
        "custo": "o.details.custo"
      },
      "rulesCovered": {
        "dataSaidaAposDataEntrada": "abrirOrdemManutencao.checks",
        "motivoCoerenteComPlano": "abrirOrdemManutencao.checks (menos 'o plano está vencido': Improve l4Gap.situacaoDoPlano)"
      },
      "gaps": [
        {
          "kind": "L4",
          "what": "motivoCoerenteComPlano pede que a ordem por preventiva vencida referencie 'o plano vencido'; o L4 não tem como saber se o plano venceu. A rota é gerada; a ordem por preventiva vencida devolve ROUTE_UNAVAILABLE (convenção 38)",
          "goesTo": "Improve l4Gap.situacaoDoPlano"
        },
        {
          "kind": "contrato",
          "what": "o contrato cita só gerirManutencao; ler o veículo pede gerirCadastrosFrota",
          "goesTo": "report do DefsL1 (contrato)",
          "effect": "nenhum na geração: o controller confere pelo L4 (convenção 34)"
        }
      ]
    },
    {
      "route": "manutencaoFrota.manutencao_veiculo.listVeiculo",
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
              "why": "lista de opção do formulário"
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
      "rulesCovered": {},
      "gaps": [
        {
          "kind": "limite",
          "what": "a lista traz no máximo 200 veículos; com mais, sai cortada (hasMore descartado)",
          "why": "o contrato não tem página nesta rota",
          "goesTo": "report do DefsL1 (contrato)"
        }
      ]
    }
  ]
} as const;
export default definition;
