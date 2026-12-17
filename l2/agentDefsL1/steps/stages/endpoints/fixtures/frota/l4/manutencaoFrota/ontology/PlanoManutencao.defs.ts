/// <mls fileReference="_102047_/l4/manutencaoFrota/ontology/PlanoManutencao.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaEntityPlanoManutencao = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "manutencaoFrota",
  "entityId": "PlanoManutencao",
  "title": "Plano de Manutenção Preventiva",
  "description": "Periodicidade da manutenção preventiva de um veículo, a cada N km ou a cada N meses.",
  "displayField": "veiculoId",
  "relationships": {
    "veiculo": {
      "relationshipId": "veiculoPlanos",
      "to": "Veiculo",
      "via": "PlanoManutencao.veiculoId",
      "cardinality": "N:1",
      "title": "Veículo do plano",
      "description": "Veículo para o qual o plano de manutenção preventiva foi cadastrado.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "ordens": {
      "relationshipId": "planoOrdens",
      "to": "OrdemManutencao",
      "via": "OrdemManutencao.planoManutencaoId",
      "cardinality": "1:N",
      "title": "Ordens de manutenção",
      "description": "Ordens de manutenção preventiva abertas a partir do plano; ordens por defeito não apontam para plano.",
      "mode": "fk"
    }
  },
  "capabilities": {
    "create": "O gestor cadastra um plano de manutenção preventiva para um veículo, definindo a periodicidade por quilometragem ou por tempo.",
    "read.byId": "Lê um plano já conhecido pelo id, usado quando a tela já segura o id.",
    "locate.byColumn": "Lista planos filtrados por colunas indexadas, como o veículo, em telas de listagem.",
    "listByForeignKey": "Lista os planos de um veículo, mostrados na tela do veículo.",
    "update": "O gestor altera a periodicidade de um plano de manutenção preventiva.",
    "delete": "O gestor remove um plano de manutenção preventiva.",
    "read.mdmRecord": "Lê o registro do veículo apontado por veiculoId para mostrar placa, modelo e quilometragem junto do plano."
  },
  "rules": [
    "planoPreventivaPeriodicidadePorKmOuMeses"
  ],
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "manutencaofrota_planomanutencao",
    "kind": "relational"
  },
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "derived": true,
        "indexed": true,
        "title": "Id"
      },
      "version": {
        "type": "integer",
        "required": true,
        "derived": true
      },
      "veiculoId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Veiculo"
        ],
        "title": "Veículo",
        "description": "Veículo para o qual o plano de manutenção preventiva foi cadastrado."
      },
      "details": {
        "type": "object",
        "required": true,
        "fields": {
          "periodicidade": {
            "type": "object",
            "required": true,
            "title": "Periodicidade",
            "description": "Intervalo da manutenção preventiva, contado por quilometragem ou por tempo.",
            "fields": {
              "tipo": {
                "type": "enum",
                "required": true,
                "values": [
                  {
                    "value": "km",
                    "title": "Por quilometragem",
                    "description": "A cada N quilômetros."
                  },
                  {
                    "value": "months",
                    "title": "Por tempo",
                    "description": "A cada N meses."
                  }
                ],
                "title": "Tipo de periodicidade",
                "description": "Se a preventiva é contada por quilometragem ou por tempo."
              },
              "intervalo": {
                "type": "integer",
                "required": true,
                "title": "Intervalo",
                "description": "Valor N da periodicidade: em km quando o tipo é por quilometragem, em meses quando é por tempo.",
                "min": 1
              }
            }
          },
          "kmProximaPreventiva": {
            "type": "integer",
            "title": "Km da próxima preventiva",
            "description": "Quilometragem prevista para a próxima manutenção preventiva por quilometragem, comparada com a quilometragem atual do veículo."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ManutencaoFrotaEntityPlanoManutencaoType = typeof manutencaoFrotaEntityPlanoManutencao;

export default manutencaoFrotaEntityPlanoManutencao;
