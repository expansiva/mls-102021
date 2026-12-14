/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/endpoints/cadastro_veiculos.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "page": "cadastro_veiculos",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/cadastro_veiculos.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
      "kind": "qry",
      "gaps": [
        {
          "kind": "contrato",
          "what": "a saída é 'veiculos: VeiculoFrota' (um só, sem página) e a entrada não tem page/pageSize, mas o texto da rota diz 'Página de veículos no formato { items, page, pageSize, hasMore }'",
          "goesTo": "report do DefsL1 (contrato)"
        }
      ],
      "unavailable": {
        "code": "ROUTE_UNAVAILABLE",
        "status": 501,
        "missing": "preventivaVencida (obrigatório na saída) pede o km previsto da próxima preventiva, que o L4 não tem",
        "improve": "l4Gap.situacaoDoPlano",
        "convention": "37"
      },
      "calls": [],
      "plannedCallsWhenL4Answers": "listarVeiculos { placaOuModeloContem ← input.busca, campos ← literal [details.assetVehicle.plate, details.assetVehicle.model] } want [items[].id, items[].details.identification.name, items[].details.assetVehicle.plate, items[].details.assetVehicle.model, items[].details.assetVehicle.year, items[].details.manutencaoFrota.quilometragemAtual]"
    },
    {
      "route": "manutencaoFrota.cadastro_veiculos.obterVeiculo",
      "kind": "qry",
      "gaps": [],
      "unavailable": {
        "code": "ROUTE_UNAVAILABLE",
        "status": 501,
        "missing": "preventivaVencida (obrigatório na saída) pede o km previsto da próxima preventiva, que o L4 não tem",
        "improve": "l4Gap.situacaoDoPlano",
        "convention": "37"
      },
      "calls": [],
      "plannedCallsWhenL4Answers": "consultarVeiculo { veiculoId ← input.id } want [id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.quilometragemAtual]"
    }
  ]
} as const;
export default definition;
