/// <mls fileReference="_102047_/l4/manutencaoFrota/ontology/Abastecimento.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaEntityAbastecimento = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "manutencaoFrota",
  "entityId": "Abastecimento",
  "title": "Abastecimento",
  "description": "Registro de abastecimento de um veículo, com data, litros, valor e quilometragem do painel.",
  "displayField": "data",
  "relationships": {
    "veiculo": {
      "relationshipId": "veiculoAbastecimentos",
      "to": "Veiculo",
      "via": "Abastecimento.veiculoId",
      "cardinality": "N:1",
      "title": "Veículo",
      "description": "Veículo que recebeu o abastecimento; cada abastecimento aponta para exatamente um veículo.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "create": "Registra um novo abastecimento com data, litros, valor e quilometragem do painel do veículo atribuído; usado pelo motorista ao lançar um abastecimento.",
    "read.byId": "Lê um abastecimento quando o id já é conhecido; usado na tela que exibe um abastecimento.",
    "locate.byColumn": "Lista abastecimentos filtrados por colunas indexadas (veículo e data), ordenados e paginados; usado na lista de abastecimentos.",
    "listByForeignKey": "Lista os abastecimentos de um veículo pela chave veiculoId; usado na tela do veículo para exibir o histórico de abastecimentos.",
    "read.mdmRecord": "Lê o veículo (placa, modelo, quilometragem atual) apontado pelo abastecimento; usado para exibir o veículo em cada linha da lista.",
    "count": "Conta os abastecimentos que um filtro alcança, ignorando a página; usado em totais da lista."
  },
  "rules": [
    "abastecimentoValoresPositivos",
    "abastecimentoKmMonotono",
    "abastecimentoVeiculoAtribuidoAoMotorista"
  ],
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "manutencaofrota_abastecimento",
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
        "description": "Veículo que recebeu o abastecimento, atribuído ao motorista que lança o registro."
      },
      "data": {
        "type": "date",
        "required": true,
        "indexed": true,
        "title": "Data",
        "description": "Data em que o abastecimento foi realizado; é o campo exibido como título do registro."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes",
        "description": "Documento com os demais dados do abastecimento: litros, valor e quilometragem do painel.",
        "fields": {
          "litros": {
            "type": "number",
            "required": true,
            "title": "Litros",
            "description": "Quantidade de litros abastecidos.",
            "min": 0
          },
          "valor": {
            "type": "money",
            "required": true,
            "title": "Valor",
            "description": "Valor pago pelo abastecimento.",
            "min": 0
          },
          "kmPainel": {
            "type": "integer",
            "required": true,
            "title": "KM do painel",
            "description": "Quilometragem registrada no painel do veículo no momento do abastecimento; atualiza a quilometragem atual do veículo.",
            "min": 0
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ManutencaoFrotaEntityAbastecimentoType = typeof manutencaoFrotaEntityAbastecimento;

export default manutencaoFrotaEntityAbastecimento;
