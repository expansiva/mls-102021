/// <mls fileReference="_102047_/l4/manutencaoFrota/ontology/OrdemManutencao.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaEntityOrdemManutencao = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "manutencaoFrota",
  "entityId": "OrdemManutencao",
  "title": "Ordem de Manutenção",
  "description": "Ordem de manutenção de um veículo, por preventiva vencida ou por defeito, com oficina, descrição, custo e datas de entrada e saída.",
  "displayField": "details.descricao",
  "relationships": {
    "veiculo": {
      "relationshipId": "veiculoOrdens",
      "to": "Veiculo",
      "via": "OrdemManutencao.veiculoId",
      "cardinality": "N:1",
      "title": "Veículo da ordem",
      "description": "Cada ordem pertence a exatamente um veículo, tanto por preventiva vencida quanto por defeito.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "plano": {
      "relationshipId": "planoOrdens",
      "to": "PlanoManutencao",
      "via": "OrdemManutencao.planoManutencaoId",
      "cardinality": "N:1",
      "title": "Plano de manutenção",
      "description": "Plano de preventiva que originou a ordem; vazio em ordens abertas por defeito.",
      "mode": "fk",
      "direction": "to"
    }
  },
  "capabilities": {
    "read.byId": "Lê uma ordem de manutenção quando a tela já tem o id, para conferir oficina, descrição, custo e datas; usado pelo gestor.",
    "locate.byColumn": "Lista ordens filtradas por veículo, motivo (preventiva vencida ou defeito) e datas, paginadas; usado na lista de ordens do gestor.",
    "locate.byText": "Encontra ordens pelo texto da descrição ou da oficina; usado na busca do gestor.",
    "count": "Conta as ordens que o filtro seleciona para o total da lista; usado pelo gestor.",
    "listByForeignKey": "Lista as ordens de um veículo e as de um plano de manutenção para a tela do veículo ou do plano; usado pelo gestor.",
    "create": "Abre uma nova ordem de manutenção com veículo, motivo, oficina, descrição, custo e datas; usado pelo gestor ao tratar preventiva vencida ou defeito.",
    "update": "Altera oficina, descrição, custo ou datas de uma ordem; usado pelo gestor para manter a ordem atualizada.",
    "read.mdmRecord": "Lê a placa e o modelo do veículo por trás da ordem para exibir na tela; usado pelo gestor."
  },
  "rules": [
    "dataSaidaAposDataEntrada",
    "motivoCoerenteComPlano"
  ],
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "manutencaofrota_ordemmanutencao",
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
        "description": "Veículo que passará pela manutenção; escolhido pelo gestor ao abrir a ordem."
      },
      "planoManutencaoId": {
        "type": "record",
        "indexed": true,
        "to": [
          "PlanoManutencao"
        ],
        "title": "Plano de manutenção",
        "description": "Plano de preventiva que venceu e originou a ordem; fica vazio em ordens abertas por defeito."
      },
      "motivo": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "preventivaVencida",
            "title": "Preventiva vencida"
          },
          {
            "value": "defeito",
            "title": "Defeito"
          }
        ],
        "title": "Motivo",
        "description": "Por que a ordem foi aberta: vencimento da preventiva ou defeito no veículo."
      },
      "dataEntrada": {
        "type": "date",
        "required": true,
        "indexed": true,
        "title": "Data de entrada",
        "description": "Data em que o veículo entrou na oficina."
      },
      "dataSaida": {
        "type": "date",
        "indexed": true,
        "title": "Data de saída",
        "description": "Data em que o veículo saiu da oficina; vazia enquanto a ordem está em andamento."
      },
      "details": {
        "type": "object",
        "required": true,
        "fields": {
          "oficina": {
            "type": "string",
            "required": true,
            "title": "Oficina",
            "description": "Oficina que executa a manutenção do veículo."
          },
          "descricao": {
            "type": "text",
            "required": true,
            "title": "Descrição",
            "description": "Descrição do serviço preventivo ou do defeito a resolver."
          },
          "custo": {
            "type": "money",
            "title": "Custo",
            "description": "Custo da manutenção; preenchido quando o valor é conhecido."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ManutencaoFrotaEntityOrdemManutencaoType = typeof manutencaoFrotaEntityOrdemManutencao;

export default manutencaoFrotaEntityOrdemManutencao;
