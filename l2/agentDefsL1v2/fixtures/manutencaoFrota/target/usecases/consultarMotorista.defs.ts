/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/usecases/consultarMotorista.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "usecaseId": "consultarMotorista",
  "purpose": "Devolve um motorista pelo id, com o e-mail de login.",
  "kind": "query",
  "input": {
    "motoristaId": {
      "type": "uuid",
      "required": true
    }
  },
  "output": {
    "id": {
      "type": "uuid",
      "from": "motorista.id"
    },
    "details.identification.name": {
      "type": "string",
      "from": "motorista.details.identification.name"
    },
    "details.manutencaoFrota.loginEmail": {
      "type": "string",
      "optional": true,
      "from": "login.loginEmail"
    }
  },
  "actor": {
    "from": "session.actor"
  },
  "reads": [
    {
      "as": "motorista",
      "entity": "Motorista",
      "store": "mdm",
      "capability": "read.byId",
      "where": {
        "id": "input.motoristaId",
        "roleTag": "manutencaoFrota.Motorista"
      },
      "notFound": {
        "code": "NOT_FOUND",
        "status": 404
      },
      "order": 1
    },
    {
      "as": "login",
      "entity": "Motorista",
      "store": "mdm",
      "capability": "locate.users",
      "where": {
        "id": "input.motoristaId"
      },
      "all": true,
      "pick": "convenção 33: escolhe pelo id em memória; sem a pessoa (sem login), loginEmail ausente",
      "why": "o e-mail de login é derived no L4 e 'lido do índice de login da plataforma'; a única capacidade do L4 que o traz é locate.users",
      "onlyIfWanted": [
        "details.manutencaoFrota.loginEmail"
      ],
      "order": 2
    }
  ],
  "checks": [],
  "computes": [],
  "writes": [],
  "events": [],
  "transaction": "none",
  "authority": [
    {
      "actor": "gestor",
      "grant": "gerirCadastrosFrota",
      "entity": "Motorista",
      "access": "read",
      "disclosure": "fullRecord",
      "for": "output"
    }
  ],
  "l4": [
    "ontology/Motorista.defs.ts (read.byId, locate.users, loginEmail derived)"
  ]
} as const;
export default definition;
