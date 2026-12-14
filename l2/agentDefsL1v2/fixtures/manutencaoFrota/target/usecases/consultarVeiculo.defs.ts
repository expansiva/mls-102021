/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/usecases/consultarVeiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "usecaseId": "consultarVeiculo",
  "purpose": "Devolve um veículo da frota como o ator da sessão pode vê-lo, com a quilometragem atual calculada.",
  "kind": "query",
  "input": {
    "veiculoId": {
      "type": "uuid",
      "required": true,
      "description": "Id MDM do veículo."
    }
  },
  "output": {
    "id": {
      "type": "uuid",
      "from": "veiculo.id"
    },
    "version": {
      "type": "integer",
      "from": "veiculo.version"
    },
    "details.identification.name": {
      "type": "string",
      "from": "veiculo.details.identification.name"
    },
    "details.assetVehicle.plate": {
      "type": "string",
      "from": "veiculo.details.assetVehicle.plate"
    },
    "details.assetVehicle.model": {
      "type": "string",
      "from": "veiculo.details.assetVehicle.model"
    },
    "details.assetVehicle.year": {
      "type": "integer",
      "from": "veiculo.details.assetVehicle.year"
    },
    "details.manutencaoFrota.motoristaId": {
      "type": "uuid",
      "optional": true,
      "from": "veiculo.details.manutencaoFrota.motoristaId"
    },
    "details.manutencaoFrota.quilometragemAtual": {
      "type": "integer",
      "optional": true,
      "from": "computes.quilometragemAtual"
    }
  },
  "actor": {
    "from": "session.actor",
    "person": "session.person.id"
  },
  "reads": [
    {
      "as": "veiculo",
      "entity": "Veiculo",
      "store": "mdm",
      "capability": "read.byId",
      "where": {
        "id": "input.veiculoId",
        "roleTag": "manutencaoFrota.Veiculo"
      },
      "notFound": {
        "code": "NOT_FOUND",
        "status": 404
      },
      "for": [
        "output"
      ],
      "order": 1
    },
    {
      "as": "kmMaisRecente",
      "entity": "Abastecimento",
      "store": "module",
      "capability": "listByForeignKey",
      "where": {
        "veiculoId": "input.veiculoId"
      },
      "aggregate": {
        "max": "details.kmPainel"
      },
      "onlyIfWanted": [
        "details.manutencaoFrota.quilometragemAtual"
      ],
      "for": [
        "computes.quilometragemAtual"
      ],
      "order": 3
    }
  ],
  "checks": [
    {
      "ruleId": "motoristaVeApenasVeiculosAtribuidos",
      "when": "session.actor == 'motorista'",
      "condition": "veiculo.details.manutencaoFrota.motoristaId == session.person.id",
      "onFail": {
        "code": "NOT_FOUND",
        "status": 404,
        "ruleId": null,
        "convention": "16 (visibilidade vence)"
      },
      "order": 2
    }
  ],
  "computes": [
    {
      "field": "quilometragemAtual",
      "ruleId": "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "formula": "kmMaisRecente (o maior details.kmPainel dos abastecimentos do veículo)",
      "whenEmpty": "ausente (o veículo sem abastecimento não tem quilometragem atual)",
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
      "actor": "motorista",
      "grant": "registrarAbastecimento",
      "entity": "Abastecimento",
      "access": "read",
      "disclosure": "aggregateOnly",
      "for": "computes.quilometragemAtual"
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
      "actor": "gestor",
      "grant": "gestorEstatisticaAbastecimento",
      "entity": "Abastecimento",
      "access": "read",
      "disclosure": "aggregateOnly",
      "for": "computes.quilometragemAtual"
    }
  ],
  "l4": [
    "ontology/Veiculo.defs.ts (fields, capabilities read.byId, rules)",
    "ontology/Abastecimento.defs.ts (veiculoId, details.kmPainel, listByForeignKey)",
    "rules.defs.ts (motoristaVeApenasVeiculosAtribuidos, quilometragemAtualIgualKmPainelAbastecimentoMaisRecente, abastecimentoKmMonotono)",
    "access.defs.ts (personEntity Motorista; grants)"
  ]
} as const;
export default definition;
