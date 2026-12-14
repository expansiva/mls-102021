/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/usecases/listarVeiculos.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "usecaseId": "listarVeiculos",
  "purpose": "Lista os veículos da frota que o ator da sessão pode ver, com busca opcional, página e, quando pedida, a quilometragem atual de cada um.",
  "kind": "query",
  "input": {
    "placaOuModeloContem": {
      "type": "string",
      "optional": true,
      "description": "Texto buscado; vazio ou ausente = sem busca."
    },
    "campos": {
      "type": "enum[]",
      "values": [
        "details.assetVehicle.plate",
        "details.assetVehicle.model"
      ],
      "optional": true,
      "default": [
        "details.assetVehicle.plate"
      ],
      "description": "Em quais campos o texto é buscado."
    },
    "page": {
      "type": "integer",
      "optional": true,
      "default": 1
    },
    "pageSize": {
      "type": "integer",
      "optional": true,
      "default": 20
    }
  },
  "output": {
    "items[].id": {
      "type": "uuid",
      "from": "veiculo.id"
    },
    "items[].details.identification.name": {
      "type": "string",
      "from": "veiculo.details.identification.name"
    },
    "items[].details.assetVehicle.plate": {
      "type": "string",
      "from": "veiculo.details.assetVehicle.plate"
    },
    "items[].details.assetVehicle.model": {
      "type": "string",
      "from": "veiculo.details.assetVehicle.model"
    },
    "items[].details.assetVehicle.year": {
      "type": "integer",
      "from": "veiculo.details.assetVehicle.year"
    },
    "items[].details.manutencaoFrota.motoristaId": {
      "type": "uuid",
      "optional": true,
      "from": "veiculo.details.manutencaoFrota.motoristaId"
    },
    "items[].details.manutencaoFrota.quilometragemAtual": {
      "type": "integer",
      "optional": true,
      "from": "computes.quilometragemAtual (do item)"
    },
    "page": {
      "type": "integer",
      "from": "paging.page (resolvido, convenção 20)"
    },
    "pageSize": {
      "type": "integer",
      "from": "paging.pageSize (resolvido, convenção 20)"
    },
    "hasMore": {
      "type": "boolean",
      "from": "paging.hasMore"
    }
  },
  "actor": {
    "from": "session.actor",
    "person": "session.person.id"
  },
  "reads": [
    {
      "as": "veiculos",
      "entity": "Veiculo",
      "store": "mdm",
      "capability": "locate.byTag",
      "where": {
        "roleTag": "manutencaoFrota.Veiculo"
      },
      "all": true,
      "why": "o MDM do Veículo só localiza por nome ou por tag (L4); a busca pela placa e o filtro do motorista são feitos em memória, antes da página",
      "for": [
        "output"
      ],
      "order": 1,
      "itemAs": "veiculo",
      "itemAsConvention": "41"
    },
    {
      "as": "kmPorVeiculo",
      "entity": "Abastecimento",
      "store": "module",
      "capability": "listByForeignKey",
      "where": {
        "veiculoId": "in:pagina.items[].id"
      },
      "aggregate": {
        "max": "details.kmPainel",
        "groupBy": "veiculoId"
      },
      "onlyIfWanted": [
        "items[].details.manutencaoFrota.quilometragemAtual"
      ],
      "for": [
        "computes.quilometragemAtual"
      ],
      "order": 5,
      "why": "depois da página: só os veículos que saem"
    }
  ],
  "checks": [
    {
      "ruleId": "motoristaVeApenasVeiculosAtribuidos",
      "when": "session.actor == 'motorista'",
      "kind": "filter",
      "condition": "mantém só os veículos com details.manutencaoFrota.motoristaId == session.person.id",
      "order": 2
    }
  ],
  "search": {
    "term": "input.placaOuModeloContem",
    "fields": "input.campos",
    "comparison": "contém, sem diferenciar maiúsculas de minúsculas",
    "comparisonSource": "o texto das rotas que chamam ('contém'); maiúsculas: decisão de projeto do flow (placa digitada em minúsculas acha a mesma placa)",
    "where": "memória, depois do filtro do ator",
    "order": 3
  },
  "computes": [
    {
      "field": "items[].details.manutencaoFrota.quilometragemAtual",
      "ruleId": "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "formula": "kmPorVeiculo[veiculo.id] (o maior details.kmPainel do veículo)",
      "whenEmpty": "ausente",
      "interpretation": {
        "reading": "'mais recente' = maior kmPainel: a regra abastecimentoKmMonotono garante que o km nunca diminui, e o Abastecimento só tem a data, sem hora",
        "basedOn": [
          "l4/manutencaoFrota/rules.defs.ts#quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
          "l4/manutencaoFrota/rules.defs.ts#abastecimentoKmMonotono",
          "l4/manutencaoFrota/ontology/Abastecimento.defs.ts#data"
        ],
        "improve": "ambiguity.abastecimentoMaisRecente",
        "convention": "39"
      }
    }
  ],
  "paging": {
    "order": 4,
    "sort": "details.identification.name crescente",
    "sortSource": "displayField do Veiculo (L4)",
    "as": "pagina"
  },
  "writes": [],
  "events": [],
  "transaction": "none",
  "authority": [
    {
      "actor": "motorista",
      "grant": "consultarVeiculosAtribuidos",
      "entity": "Veiculo",
      "access": "read",
      "disclosure": "fullRecord",
      "for": "output"
    },
    {
      "actor": "gestor",
      "grant": "gerirCadastrosFrota",
      "entity": "Veiculo",
      "access": "read",
      "disclosure": "fullRecord",
      "for": "output"
    },
    {
      "actor": "motorista",
      "grant": "registrarAbastecimento",
      "entity": "Abastecimento",
      "access": "read",
      "disclosure": "aggregateOnly",
      "for": "computes (só com o km pedido)"
    },
    {
      "actor": "gestor",
      "grant": "gestorEstatisticaAbastecimento",
      "entity": "Abastecimento",
      "access": "read",
      "disclosure": "aggregateOnly",
      "for": "computes (só com o km pedido)"
    }
  ],
  "l4": [
    "ontology/Veiculo.defs.ts (capabilities locate.byTag/locate.byName, displayField, roleTag)",
    "rules.defs.ts (motoristaVeApenasVeiculosAtribuidos)",
    "access.defs.ts (consultarVeiculosAtribuidos dataScope custom)",
    "ontology/Abastecimento.defs.ts (veiculoId, details.kmPainel); rules.defs.ts (quilometragemAtualIgualKmPainelAbastecimentoMaisRecente, abastecimentoKmMonotono)"
  ]
} as const;
export default definition;
