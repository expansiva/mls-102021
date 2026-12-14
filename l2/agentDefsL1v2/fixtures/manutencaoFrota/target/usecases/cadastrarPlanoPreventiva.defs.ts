/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/usecases/cadastrarPlanoPreventiva.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "usecaseId": "cadastrarPlanoPreventiva",
  "purpose": "O gestor cadastra o plano de manutenção preventiva de um veículo, por quilometragem ou por tempo.",
  "kind": "command",
  "input": {
    "veiculoId": {
      "type": "uuid",
      "required": true
    },
    "details.periodicidade.tipo": {
      "type": "enum",
      "values": [
        "km",
        "months"
      ],
      "required": true
    },
    "details.periodicidade.intervalo": {
      "type": "integer",
      "required": true,
      "min": 1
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
    "details.periodicidade.tipo": {
      "type": "enum",
      "from": "criado.details.periodicidade.tipo"
    },
    "details.periodicidade.intervalo": {
      "type": "integer",
      "from": "criado.details.periodicidade.intervalo"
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
      "for": [
        "existência do veículo (convenção 29)"
      ],
      "order": 1
    }
  ],
  "checks": [],
  "computes": [],
  "writes": [
    {
      "as": "criado",
      "entity": "PlanoManutencao",
      "store": "module",
      "operation": "create",
      "fields": {
        "id": "system",
        "version": "system",
        "veiculoId": "input.veiculoId",
        "details.periodicidade.tipo": "input.details.periodicidade.tipo",
        "details.periodicidade.intervalo": "input.details.periodicidade.intervalo"
      }
    }
  ],
  "events": [
    {
      "eventId": "planoManutencaoCadastrado",
      "on": "PlanoManutencao.create",
      "payload": "criado",
      "source": "integration.defs.ts outbound"
    }
  ],
  "transaction": "single",
  "authority": [
    {
      "actor": "gestor",
      "grant": "gerirManutencao",
      "entity": "PlanoManutencao",
      "access": "write",
      "disclosure": "fullRecord",
      "for": "writes"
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
    "ontology/PlanoManutencao.defs.ts (fields, enum, intervalo min 1, create, rules)",
    "rules.defs.ts (planoPreventivaPeriodicidadePorKmOuMeses)",
    "integration.defs.ts (planoManutencaoCadastrado)"
  ],
  "rulesCoveredByInput": [
    {
      "ruleId": "planoPreventivaPeriodicidadePorKmOuMeses",
      "by": "input: tipo enum km|months e intervalo integer min 1 (do L4)",
      "error": "field.enum / field.min (convenção 22)"
    }
  ]
} as const;
export default definition;
