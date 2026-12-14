/// <mls fileReference="_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target/usecases/localizarMotoristas.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1v2",
  "usecaseId": "localizarMotoristas",
  "purpose": "Lista os motoristas da organização (pessoas com login e o papel de motorista), com busca opcional pelo nome, página e o e-mail de login.",
  "kind": "query",
  "input": {
    "nomeContem": {
      "type": "string",
      "optional": true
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
      "from": "pessoa.id"
    },
    "items[].details.identification.name": {
      "type": "string",
      "from": "pessoa.details.identification.name"
    },
    "items[].details.manutencaoFrota.loginEmail": {
      "type": "string",
      "optional": true,
      "from": "pessoa.loginEmail (da capacidade locate.users)"
    },
    "page": {
      "type": "integer",
      "from": "paging.page"
    },
    "pageSize": {
      "type": "integer",
      "from": "paging.pageSize"
    },
    "hasMore": {
      "type": "boolean",
      "from": "paging.hasMore"
    }
  },
  "actor": {
    "from": "session.actor"
  },
  "reads": [
    {
      "as": "pessoas",
      "entity": "Motorista",
      "store": "mdm",
      "capability": "locate.users",
      "where": {},
      "all": true,
      "returns": "as pessoas da organização com login, cada uma com o e-mail de login",
      "order": 1,
      "itemAs": "pessoa",
      "itemAsConvention": "41"
    }
  ],
  "checks": [
    {
      "order": 2,
      "kind": "roleFilter",
      "condition": "mantém só as pessoas cujas tags contêm 'manutencaoFrota.Motorista'",
      "roleTag": "manutencaoFrota.Motorista",
      "interpretation": {
        "reading": "o L4 do Motorista só declara locate.users (todas as pessoas com login, 'para o gestor escolher quem é motorista'); a página quer os motoristas, então filtra pelo papel (convenção 33: cada pessoa de locate.users traz as tags)",
        "basedOn": [
          "l4/manutencaoFrota/ontology/Motorista.defs.ts#locate.users"
        ],
        "improve": "ambiguity.motoristasDoModulo",
        "convention": "39"
      }
    }
  ],
  "search": {
    "order": 3,
    "term": "input.nomeContem",
    "fields": [
      "details.identification.name"
    ],
    "comparison": "contém, sem diferenciar maiúsculas de minúsculas",
    "comparisonSource": "o texto da rota ('correspondência parcial e sem diferenciar maiúsculas de minúsculas')",
    "where": "memória"
  },
  "paging": {
    "order": 4,
    "sort": "details.identification.name crescente",
    "sortSource": "nome (displayField do papel Person)",
    "as": "pagina"
  },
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
    "ontology/Motorista.defs.ts (kind role Person, roleTag, capability locate.users, details.manutencaoFrota.loginEmail derived)",
    "access.defs.ts (gerirCadastrosFrota)"
  ]
} as const;
export default definition;
