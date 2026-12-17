/// <mls fileReference="_102047_/l4/manutencaoFrota/journeys/registrarAbastecimento.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const registrarAbastecimentoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "registrarAbastecimento",
  "business": {
    "actorRef": "motorista",
    "title": "Registrar abastecimento",
    "goal": "Registrar o abastecimento do veículo que dirige, com data, litros, valor e quilometragem do painel.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "selecionarVeiculo",
        "kind": "locate",
        "entity": "Veiculo",
        "title": "Selecionar veículo",
        "description": "Identifica o veículo atribuído ao motorista para o abastecimento."
      },
      {
        "stepId": "conferirVeiculo",
        "kind": "inspect",
        "entity": "Veiculo",
        "title": "Conferir veículo",
        "description": "Confere placa, modelo e quilometragem atual antes de lançar o abastecimento."
      },
      {
        "stepId": "registrarAbastecimento",
        "kind": "act",
        "entity": "Abastecimento",
        "effect": "create",
        "title": "Registrar abastecimento",
        "description": "Registra data, litros, valor e quilometragem do painel do abastecimento, atualizando também a quilometragem atual do veículo."
      }
    ],
    "outcome": {
      "statement": "Abastecimento registrado para o veículo.",
      "evidence": [
        "Abastecimento criado com data, litros, valor e quilometragem do painel.",
        "Quilometragem atual do veículo atualizada."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type RegistrarAbastecimentoJourneyType = typeof registrarAbastecimentoJourney;

export default registrarAbastecimentoJourney;
