/// <mls fileReference="_102047_/l4/manutencaoFrota/ontology/Veiculo.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaEntityVeiculo = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "manutencaoFrota",
  "entityId": "Veiculo",
  "title": "Veículo",
  "description": "Veículo da frota da transportadora, com placa, modelo, ano e quilometragem atual derivada dos abastecimentos.",
  "displayField": "details.identification.name",
  "relationships": {
    "motorista": {
      "relationshipId": "motoristaVeiculos",
      "to": "Motorista",
      "via": "Veiculo.details.manutencaoFrota.motoristaId",
      "cardinality": "N:1",
      "title": "Motorista responsável",
      "description": "Motorista ao qual o veículo está atribuído; cada veículo aponta para o motorista responsável.",
      "mode": "fk",
      "direction": "to"
    },
    "abastecimentos": {
      "relationshipId": "veiculoAbastecimentos",
      "to": "Abastecimento",
      "via": "Abastecimento.veiculoId",
      "cardinality": "1:N",
      "title": "Abastecimentos",
      "description": "Abastecimentos registrados para o veículo.",
      "mode": "fk",
      "required": true
    },
    "planos": {
      "relationshipId": "veiculoPlanos",
      "to": "PlanoManutencao",
      "via": "PlanoManutencao.veiculoId",
      "cardinality": "1:N",
      "title": "Planos de manutenção preventiva",
      "description": "Planos de manutenção preventiva cadastrados para o veículo.",
      "mode": "fk",
      "required": true
    },
    "ordens": {
      "relationshipId": "veiculoOrdens",
      "to": "OrdemManutencao",
      "via": "OrdemManutencao.veiculoId",
      "cardinality": "1:N",
      "title": "Ordens de manutenção",
      "description": "Ordens de manutenção abertas para o veículo.",
      "mode": "fk",
      "required": true
    }
  },
  "capabilities": {
    "locate.byName": "Localiza veículos da frota pelo nome digitado · listByType restringe por subtipo e status no índice e casa o nome em memória · o motorista lista os veículos atribuídos a ele e o gestor localiza um veículo para cadastrar plano ou abrir ordem.",
    "locate.byTag": "Localiza os registros que carregam o papel manutencaoFrota.Veiculo · mdm.tag.findByTag sobre o índice idx_mdm_tag_lookup · o motorista e o gestor listam os veículos da frota.",
    "read.byId": "Lê um veículo quando o id já é conhecido · get sobre o índice e o documento · o motorista e o gestor conferem placa, modelo, ano e quilometragem atual antes de agir.",
    "register.createOrAttach": "Cria o veículo quando não existe e o marca com o papel da frota · o gestor cadastra os veículos como dado de referência.",
    "edit.platformFields": "Altera nome, placa, modelo e ano do veículo · entity.update sobre os campos da plataforma · o gestor mantém os dados da frota.",
    "edit.moduleNamespace": "Altera apenas details.manutencaoFrota para atribuir o veículo a um motorista · attachRole ou update com a chave do módulo · o gestor vincula cada veículo ao motorista responsável.",
    "inactivate": "Tira o veículo de uso sem apagá-lo · muda o status de ativo para inativo · o gestor inativa um veículo vendido ou fora da frota."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace",
    "motoristaVeApenasVeiculosAtribuidos",
    "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
    "veiculoAlemKmProximaPreventiva"
  ],
  "writer": "crud",
  "kind": "role",
  "subtype": "AssetVehicle",
  "roleTag": "manutencaoFrota.Veiculo",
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
        "description": "Documento do registro do veículo da frota, organizado por ramos.",
        "fields": {
          "identification": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Como o veículo é reconhecido na frota; usado para localizar e exibir o veículo.",
                "title": "Nome do veículo"
              },
              "countryCode": {
                "type": "string",
                "required": true,
                "indexed": true,
                "pattern": "^[A-Z]{2}$",
                "maxLength": 2,
                "default": "US",
                "description": "País de registro do veículo, em ISO 3166-1 alpha-2.",
                "title": "País"
              }
            },
            "description": "Campos de identificação do registro, mantidos pela plataforma."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Ramo base comum a todos os registros; este módulo não usa campos próprios aqui."
          },
          "assetVehicle": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "plate": {
                "type": "string",
                "title": "Placa",
                "description": "Placa do veículo, única na frota.",
                "required": true
              },
              "model": {
                "type": "string",
                "title": "Modelo",
                "description": "Modelo do veículo.",
                "required": true
              },
              "year": {
                "type": "integer",
                "title": "Ano",
                "description": "Ano de fabricação ou ano-modelo do veículo.",
                "required": true
              }
            },
            "description": "Dados específicos de veículo da plataforma: placa, modelo e ano."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Campos promovidos pela organização quando mais de um módulo precisou deles; este módulo apenas lê."
          },
          "manutencaoFrota": {
            "type": "object",
            "owner": "module",
            "fields": {
              "motoristaId": {
                "type": "record",
                "to": [
                  "Motorista"
                ],
                "title": "Motorista responsável",
                "description": "Motorista da transportadora ao qual o veículo está atribuído; o motorista vê apenas os veículos atribuídos a ele."
              },
              "quilometragemAtual": {
                "type": "integer",
                "derived": true,
                "title": "Quilometragem atual",
                "description": "Quilometragem atual do veículo: é a quilometragem do painel do abastecimento mais recente registrado para o veículo."
              }
            },
            "description": "O que este módulo sabe do veículo e mais ninguém precisa: o motorista responsável."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ManutencaoFrotaEntityVeiculoType = typeof manutencaoFrotaEntityVeiculo;

export default manutencaoFrotaEntityVeiculo;
