/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/usecases/abrirOrdemManutencao.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "usecaseId": "abrirOrdemManutencao",
  "purpose": "O gestor abre uma ordem de manutenção de um veículo, por preventiva vencida (ligada ao plano) ou por defeito (sem plano).",
  "kind": "command",
  "input": {
    "veiculoId": {
      "type": "uuid",
      "required": true
    },
    "planoManutencaoId": {
      "type": "uuid",
      "optional": true
    },
    "motivo": {
      "type": "enum",
      "values": [
        "preventivaVencida",
        "defeito"
      ],
      "required": true
    },
    "dataEntrada": {
      "type": "date",
      "required": true
    },
    "dataSaida": {
      "type": "date",
      "optional": true
    },
    "details.oficina": {
      "type": "string",
      "required": true
    },
    "details.descricao": {
      "type": "text",
      "required": true
    },
    "details.custo": {
      "type": "money",
      "optional": true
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
    "planoManutencaoId": {
      "type": "uuid",
      "optional": true,
      "from": "criado.planoManutencaoId"
    },
    "motivo": {
      "type": "enum",
      "from": "criado.motivo"
    },
    "dataEntrada": {
      "type": "date",
      "from": "criado.dataEntrada"
    },
    "dataSaida": {
      "type": "date",
      "optional": true,
      "from": "criado.dataSaida"
    },
    "details.oficina": {
      "type": "string",
      "from": "criado.details.oficina"
    },
    "details.descricao": {
      "type": "text",
      "from": "criado.details.descricao"
    },
    "details.custo": {
      "type": "money",
      "optional": true,
      "from": "criado.details.custo"
    }
  },
  "actor": {
    "from": "session.actor"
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
      "order": 1,
      "for": [
        "existência do veículo (convenção 29)"
      ]
    },
    {
      "as": "plano",
      "entity": "PlanoManutencao",
      "store": "module",
      "capability": "read.byId",
      "where": {
        "id": "input.planoManutencaoId"
      },
      "onlyIf": "input.planoManutencaoId presente",
      "notFound": {
        "code": "NOT_FOUND",
        "status": 404
      },
      "order": 3
    }
  ],
  "checks": [
    {
      "order": 2,
      "ruleId": "motivoCoerenteComPlano",
      "condition": "(motivo == 'preventivaVencida' && planoManutencaoId presente) || (motivo == 'defeito' && planoManutencaoId ausente)",
      "onFail": {
        "code": "VALIDATION_ERROR",
        "status": 400
      },
      "variant": "motivoSemPlanoCoerente"
    },
    {
      "order": 4,
      "ruleId": "motivoCoerenteComPlano",
      "condition": "plano ausente || plano.veiculoId == input.veiculoId",
      "interpretation": {
        "reading": "'o plano vencido' da ordem é um plano do mesmo veículo",
        "basedOn": [
          "l4/manutencaoFrota/rules.defs.ts#motivoCoerenteComPlano",
          "l4/manutencaoFrota/ontology/PlanoManutencao.defs.ts#veiculoId"
        ],
        "improve": "ambiguity.planoDaOrdem",
        "convention": "39"
      },
      "onFail": {
        "code": "VALIDATION_ERROR",
        "status": 400
      },
      "variant": "planoDeOutroVeiculo"
    },
    {
      "order": 5,
      "ruleId": "dataSaidaAposDataEntrada",
      "condition": "dataSaida ausente || dataSaida > dataEntrada",
      "why": "'posterior' = estritamente depois (mesmo dia não é posterior)",
      "onFail": {
        "code": "VALIDATION_ERROR",
        "status": 400
      }
    },
    {
      "order": 6,
      "ruleId": "motivoCoerenteComPlano",
      "variant": "planoVencidoSemFonte",
      "unavailableWhen": "input.motivo == 'preventivaVencida'",
      "part": "o plano referenciado está de fato vencido",
      "why": "o L4 não tem como saber se um plano venceu (o Plano tem só periodicidade; a Ordem não tem km; não há data ou km da última preventiva)",
      "onFail": {
        "code": "ROUTE_UNAVAILABLE",
        "status": 501
      },
      "improve": "l4Gap.situacaoDoPlano",
      "convention": "38"
    }
  ],
  "computes": [],
  "writes": [
    {
      "as": "criado",
      "entity": "OrdemManutencao",
      "store": "module",
      "operation": "create",
      "fields": {
        "id": "system",
        "version": "system",
        "veiculoId": "input.veiculoId",
        "planoManutencaoId": "input.planoManutencaoId",
        "motivo": "input.motivo",
        "dataEntrada": "input.dataEntrada",
        "dataSaida": "input.dataSaida",
        "details.oficina": "input.details.oficina",
        "details.descricao": "input.details.descricao",
        "details.custo": "input.details.custo"
      }
    }
  ],
  "events": [
    {
      "eventId": "ordemManutencaoAberta",
      "on": "OrdemManutencao.create",
      "payload": "criado",
      "source": "integration.defs.ts outbound"
    }
  ],
  "transaction": "single",
  "authority": [
    {
      "actor": "gestor",
      "grant": "gerirManutencao",
      "entity": "OrdemManutencao",
      "access": "write",
      "disclosure": "fullRecord",
      "for": "writes"
    },
    {
      "actor": "gestor",
      "grant": "gerirManutencao",
      "entity": "PlanoManutencao",
      "access": "read",
      "disclosure": "fullRecord",
      "for": "checks"
    },
    {
      "actor": "gestor",
      "grant": "gerirCadastrosFrota",
      "entity": "Veiculo",
      "access": "read",
      "disclosure": "fullRecord",
      "for": "existência do veículo"
    }
  ],
  "l4": [
    "ontology/OrdemManutencao.defs.ts (fields, enum motivo, create, rules)",
    "ontology/PlanoManutencao.defs.ts (read.byId, veiculoId)",
    "rules.defs.ts (dataSaidaAposDataEntrada, motivoCoerenteComPlano)",
    "integration.defs.ts (ordemManutencaoAberta)"
  ]
} as const;
export default definition;
