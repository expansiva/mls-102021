/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/usecases/registrarAbastecimento.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "usecaseId": "registrarAbastecimento",
  "purpose": "O motorista registra um abastecimento do veículo atribuído a ele.",
  "kind": "command",
  "input": {
    "veiculoId": {
      "type": "uuid",
      "required": true
    },
    "data": {
      "type": "date",
      "required": true
    },
    "details.litros": {
      "type": "number",
      "required": true
    },
    "details.valor": {
      "type": "money",
      "required": true
    },
    "details.kmPainel": {
      "type": "integer",
      "required": true,
      "min": 0
    }
  },
  "output": {
    "id": {
      "type": "uuid",
      "from": "criado.id"
    },
    "version": {
      "type": "integer",
      "from": "criado.version"
    },
    "veiculoId": {
      "type": "uuid",
      "from": "criado.veiculoId"
    },
    "data": {
      "type": "date",
      "from": "criado.data"
    },
    "details.litros": {
      "type": "number",
      "from": "criado.details.litros"
    },
    "details.valor": {
      "type": "money",
      "from": "criado.details.valor"
    },
    "details.kmPainel": {
      "type": "integer",
      "from": "criado.details.kmPainel"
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
        "checks.abastecimentoVeiculoAtribuidoAoMotorista"
      ],
      "order": 1
    },
    {
      "as": "kmAnterior",
      "entity": "Abastecimento",
      "store": "module",
      "capability": "listByForeignKey",
      "where": {
        "veiculoId": "input.veiculoId"
      },
      "aggregate": {
        "max": "details.kmPainel"
      },
      "for": [
        "checks.abastecimentoKmMonotono"
      ],
      "order": 5
    }
  ],
  "checks": [
    {
      "order": 2,
      "ruleId": "abastecimentoVeiculoAtribuidoAoMotorista",
      "condition": "veiculo.details.manutencaoFrota.motoristaId == session.person.id",
      "onFail": {
        "code": "NOT_FOUND",
        "status": 404,
        "ruleId": null,
        "convention": "16: para o motorista, um veículo que não é dele está fora do que ele vê"
      }
    },
    {
      "order": 3,
      "ruleId": "abastecimentoValoresPositivos",
      "condition": "input.details.litros > 0 && input.details.valor > 0",
      "note": "valor é money (texto decimal): comparar como decimal, nunca como texto",
      "onFail": {
        "code": "VALIDATION_ERROR",
        "status": 400
      }
    },
    {
      "order": 6,
      "ruleId": "abastecimentoKmMonotono",
      "condition": "kmAnterior ausente || input.details.kmPainel >= kmAnterior",
      "onFail": {
        "code": "VALIDATION_ERROR",
        "status": 400
      },
      "interpretation": {
        "reading": "'o abastecimento anterior' = o maior km já registrado para o veículo, inclusive quando a data informada é anterior à dos registros existentes",
        "basedOn": [
          "l4/manutencaoFrota/rules.defs.ts#abastecimentoKmMonotono"
        ],
        "improve": "ambiguity.abastecimentoAnterior",
        "convention": "39"
      }
    }
  ],
  "computes": [],
  "writes": [
    {
      "as": "criado",
      "entity": "Abastecimento",
      "store": "module",
      "operation": "create",
      "fields": {
        "id": "system",
        "version": "system",
        "veiculoId": "input.veiculoId",
        "data": "input.data",
        "details.litros": "input.details.litros",
        "details.valor": "input.details.valor",
        "details.kmPainel": "input.details.kmPainel"
      }
    }
  ],
  "events": [
    {
      "eventId": "abastecimentoRegistrado",
      "on": "Abastecimento.create",
      "payload": "criado (o registro inteiro)",
      "source": "integration.defs.ts outbound"
    }
  ],
  "transaction": "single (a gravação e o evento juntos)",
  "notWritten": [
    {
      "field": "Veiculo.details.manutencaoFrota.quilometragemAtual",
      "why": "é derived no L4: sai do abastecimento de maior km (ver consultarVeiculo). Registrar o abastecimento já cumpre quilometragemAtualIgualKmPainelAbastecimentoMaisRecente."
    }
  ],
  "authority": [
    {
      "actor": "motorista",
      "grant": "registrarAbastecimento",
      "entity": "Abastecimento",
      "access": "write",
      "disclosure": "fullRecord",
      "for": "writes"
    },
    {
      "actor": "motorista",
      "grant": "registrarAbastecimento",
      "entity": "Abastecimento",
      "access": "read",
      "disclosure": "aggregateOnly",
      "for": "checks.abastecimentoKmMonotono"
    },
    {
      "actor": "motorista",
      "grant": "consultarVeiculosAtribuidos",
      "entity": "Veiculo",
      "access": "read",
      "disclosure": "fullRecord",
      "for": "checks"
    }
  ],
  "l4": [
    "ontology/Abastecimento.defs.ts (fields, min 0, create, listByForeignKey, rules)",
    "ontology/Veiculo.defs.ts (details.manutencaoFrota.motoristaId; quilometragemAtual derived)",
    "rules.defs.ts (as 4 regras citadas)",
    "integration.defs.ts (outbound abastecimentoRegistrado on Abastecimento.create)",
    "access.defs.ts (registrarAbastecimento)"
  ]
} as const;
export default definition;
