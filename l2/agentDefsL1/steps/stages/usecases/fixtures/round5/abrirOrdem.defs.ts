/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/abrirOrdem.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-usecase-v1",
  "artifactType": "l1Usecase",
  "name": "abrirOrdem",
  "rules": {
    "applies": [
      "dataSaidaAposDataEntrada",
      "motivoCoerenteComPlano"
    ],
    "calls": []
  },
  "scopes": [],
  "events": [
    {
      "name": "ordemManutencaoAberta",
      "on": "OrdemManutencao.create",
      "entity": "OrdemManutencao"
    }
  ],
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/OrdemManutencaoPort.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.defs.ts",
    "_102047_/l4/manutencaoFrota/rules.defs.ts"
  ],
  "input": [
    {
      "name": "veiculoId",
      "type": "string",
      "required": true
    },
    {
      "name": "planoManutencaoId",
      "type": "string",
      "required": false
    },
    {
      "name": "motivo",
      "type": "enum",
      "required": true
    },
    {
      "name": "dataEntrada",
      "type": "date",
      "required": true
    },
    {
      "name": "dataSaida",
      "type": "date",
      "required": false
    },
    {
      "name": "details",
      "type": "object",
      "required": true
    }
  ],
  "output": [
    {
      "name": "id",
      "type": "uuid",
      "required": true
    },
    {
      "name": "veiculoId",
      "type": "string",
      "required": true
    },
    {
      "name": "planoManutencaoId",
      "type": "string",
      "required": false
    },
    {
      "name": "motivo",
      "type": "enum",
      "required": true
    },
    {
      "name": "dataEntrada",
      "type": "date",
      "required": true
    },
    {
      "name": "dataSaida",
      "type": "date",
      "required": false
    },
    {
      "name": "oficina",
      "type": "string",
      "required": true
    },
    {
      "name": "descricao",
      "type": "string",
      "required": true
    },
    {
      "name": "custo",
      "type": "money",
      "required": false
    }
  ],
  "reads": [],
  "writes": [
    {
      "port": "OrdemManutencaoPort",
      "fields": [
        "dataEntrada",
        "dataSaida",
        "details.custo",
        "details.descricao",
        "details.oficina",
        "motivo",
        "planoManutencaoId",
        "veiculoId"
      ],
      "function": "create"
    }
  ],
  "calls": [],
  "checks": [
    {
      "code": "dataSaidaAposDataEntrada",
      "when": "dataSaida is present and dataSaida <= dataEntrada",
      "category": "ruleViolation"
    },
    {
      "code": "motivoCoerenteComPlano",
      "when": "motivo is preventivaVencida and planoManutencaoId is absent, or motivo is defeito and planoManutencaoId is present",
      "category": "ruleViolation"
    }
  ],
  "computes": [],
  "errors": [
    {
      "code": "dataSaidaAposDataEntrada",
      "category": "ruleViolation",
      "defaultTextEn": "The order departure date, when provided, must be after the entry date.",
      "i18nKey": "manutencaoFrota.errors.dataSaidaAposDataEntrada"
    },
    {
      "code": "motivoCoerenteComPlano",
      "category": "ruleViolation",
      "defaultTextEn": "The order reason must be consistent with the plan: preventive overdue orders reference the overdue plan and defect orders do not reference a plan.",
      "i18nKey": "manutencaoFrota.errors.motivoCoerenteComPlano"
    }
  ],
  "transaction": true
} as const;

export default definition;
