/// <mls fileReference="_102047_/l4/manutencaoFrota/access.defs.ts" enhancement="_blank"/>

import type { Ns5AccessArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaAccess = {
  "schemaVersion": "2026-09-12-ns5-access-v3",
  "moduleName": "manutencaoFrota",
  "actors": [
    {
      "actorId": "motorista",
      "kind": "internal",
      "origin": "named",
      "title": "Motorista",
      "description": "Motorista da transportadora que registra abastecimentos do veículo que dirige e consulta os veículos atribuídos a ele.",
      "personEntity": "Motorista"
    },
    {
      "actorId": "gestor",
      "kind": "internal",
      "origin": "named",
      "title": "Gestor de Frota",
      "description": "Gestor de frota que cadastra planos de manutenção preventiva por veículo, abre ordens de manutenção e acompanha os avisos de preventiva vencida.",
      "personEntity": ""
    }
  ],
  "grants": [
    {
      "grantId": "consultarVeiculosAtribuidos",
      "actorRef": "motorista",
      "title": "Consultar veículos atribuídos",
      "description": "Permite ao motorista localizar e consultar placa, modelo, ano e quilometragem atual apenas dos veículos atribuídos a ele.",
      "entityRefs": [
        "Veiculo"
      ],
      "dataScope": {
        "mode": "custom",
        "description": "Veículos cujo motorista atribuído (Veiculo.details.manutencaoFrota.motoristaId) é o Motorista da sessão."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O motorista lê o registro completo dos veículos a ele atribuídos."
      }
    },
    {
      "grantId": "registrarAbastecimento",
      "actorRef": "motorista",
      "title": "Registrar abastecimentos",
      "description": "Permite ao motorista registrar e consultar os abastecimentos dos veículos que dirige.",
      "entityRefs": [
        "Abastecimento"
      ],
      "dataScope": {
        "mode": "custom",
        "description": "Abastecimentos cujo veículo (Abastecimento.veiculoId) está atribuído ao Motorista da sessão via Veiculo.details.manutencaoFrota.motoristaId."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O motorista lê e escreve todos os campos do abastecimento (data, litros, valor, km do painel e veículo)."
      }
    },
    {
      "grantId": "gerirCadastrosFrota",
      "actorRef": "gestor",
      "title": "Gerir cadastros da frota",
      "description": "Permite ao gestor de frota cadastrar e manter veículos e motoristas da transportadora.",
      "entityRefs": [
        "Motorista",
        "Veiculo"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Registros de toda a organização: todos os veículos e motoristas da frota."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O gestor lê e escreve o registro completo de veículos e motoristas."
      }
    },
    {
      "grantId": "gerirManutencao",
      "actorRef": "gestor",
      "title": "Gerir manutenção da frota",
      "description": "Permite ao gestor de frota cadastrar planos de manutenção preventiva e abrir ordens de manutenção.",
      "entityRefs": [
        "PlanoManutencao",
        "OrdemManutencao"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Planos e ordens de manutenção de toda a frota da organização."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O gestor lê e escreve o registro completo de planos e ordens de manutenção."
      }
    },
    {
      "grantId": "gestorEstatisticaAbastecimento",
      "actorRef": "gestor",
      "title": "Quilometragem atual do veículo",
      "description": "Totais e contagens de Abastecimento para a quilometragem atual do veículo.",
      "entityRefs": [
        "Abastecimento"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Registros de toda a organização: todos os veículos e motoristas da frota."
      },
      "disclosure": {
        "mode": "aggregateOnly",
        "description": "Totais e contagens de Abastecimento para a quilometragem atual do veículo."
      }
    }
  ]
} as const satisfies Ns5Readonly<Ns5AccessArtifact>;

export type ManutencaoFrotaAccessType = typeof manutencaoFrotaAccess;

export default manutencaoFrotaAccess;
