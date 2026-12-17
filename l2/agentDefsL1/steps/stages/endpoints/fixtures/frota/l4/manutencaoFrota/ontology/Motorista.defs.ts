/// <mls fileReference="_102047_/l4/manutencaoFrota/ontology/Motorista.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaEntityMotorista = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "manutencaoFrota",
  "entityId": "Motorista",
  "title": "Motorista",
  "description": "Motorista da transportadora, usuário da organização, responsável pelos veículos a ele atribuídos.",
  "displayField": "details.identification.name",
  "relationships": {
    "veiculos": {
      "relationshipId": "motoristaVeiculos",
      "to": "Veiculo",
      "via": "Veiculo.details.manutencaoFrota.motoristaId",
      "cardinality": "1:N",
      "title": "Veículos atribuídos",
      "description": "Veículos da frota atribuídos a este motorista; cada veículo aponta para o motorista responsável pelo campo motoristaId.",
      "mode": "fk"
    }
  },
  "capabilities": {
    "locate.users": "Lista as pessoas da organização que já possuem login, para o gestor escolher quem é motorista; o e-mail de login distingue usuários de mesmo nome.",
    "read.byId": "Lê o registro do motorista quando uma lista de veículos ou uma ordem aponta para ele.",
    "edit.moduleNamespace": "Atribui ou remove o papel de motorista a um usuário escolhido, escrevendo a tag manutencaoFrota.Motorista; o namespace do módulo fica vazio."
  },
  "rules": [
    "rule-identity-never-in-namespace",
    "rule-person-privacy-consent-required-br-eu"
  ],
  "writer": "crud",
  "kind": "role",
  "subtype": "Person",
  "roleTag": "manutencaoFrota.Motorista",
  "source": "/_102034_/l4/ontology/mdm.defs.ts",
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "description": "mdmId; stable through promotion and merge."
      },
      "version": {
        "type": "integer",
        "required": true,
        "filledBy": "system",
        "writePrecondition": true,
        "description": "Bumped by the engine on every write; optimistic concurrency."
      },
      "details": {
        "type": "object",
        "required": true,
        "description": "Documento do registro, ramo por ramo.",
        "fields": {
          "identification": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "subtype": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "filledBy": "system",
                "values": [
                  {
                    "value": "Person",
                    "title": "Pessoa"
                  }
                ],
                "description": "Subtipo do registro; sempre Person para o papel de Motorista.",
                "title": "Subtipo"
              },
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Nome do motorista, como é reconhecido na organização.",
                "title": "Nome"
              },
              "status": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "filledBy": "system",
                "values": [
                  {
                    "value": "Active",
                    "title": "Ativo"
                  },
                  {
                    "value": "Inactive",
                    "title": "Inativo"
                  },
                  {
                    "value": "Merged",
                    "title": "Mesclado"
                  },
                  {
                    "value": "Blocked",
                    "title": "Bloqueado"
                  }
                ],
                "title": "Status",
                "description": "Situação do registro na MDM; apenas motorista ativo recebe veículos."
              }
            },
            "description": "Colunas do índice: subtipo, nome e status do motorista."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "O que todo registro tem; nada aqui é filtrado por este módulo."
          },
          "person": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Pessoa natural; este módulo não usa os campos de pessoa."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Campos promovidos pela organização; o módulo lê e não declara."
          },
          "manutencaoFrota": {
            "type": "object",
            "owner": "module",
            "fields": {
              "loginEmail": {
                "type": "string",
                "derived": true,
                "title": "E-mail de login",
                "description": "E-mail de login da pessoa, lido do índice de login da plataforma; nunca digitado nem armazenado pelo módulo."
              }
            },
            "description": "Namespace do módulo manutencaoFrota; vazio para o motorista, pois a atribuição de veículos vive no Veiculo."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ManutencaoFrotaEntityMotoristaType = typeof manutencaoFrotaEntityMotorista;

export default manutencaoFrotaEntityMotorista;
