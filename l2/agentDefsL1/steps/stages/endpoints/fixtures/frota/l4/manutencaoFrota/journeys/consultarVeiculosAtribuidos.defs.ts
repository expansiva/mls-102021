/// <mls fileReference="_102047_/l4/manutencaoFrota/journeys/consultarVeiculosAtribuidos.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarVeiculosAtribuidosJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarVeiculosAtribuidos",
  "business": {
    "actorRef": "motorista",
    "title": "Consultar veículos atribuídos",
    "goal": "Consultar os veículos atribuídos ao motorista e suas informações.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "listarVeiculos",
        "kind": "locate",
        "entity": "Veiculo",
        "title": "Listar veículos",
        "description": "Localiza os veículos atribuídos ao motorista."
      },
      {
        "stepId": "verDetalhesVeiculo",
        "kind": "inspect",
        "entity": "Veiculo",
        "title": "Ver detalhes do veículo",
        "description": "Consulta placa, modelo, ano e quilometragem atual do veículo selecionado."
      }
    ],
    "outcome": {
      "statement": "Veículos atribuídos ao motorista consultados.",
      "evidence": [
        "Lista de veículos atribuídos ao motorista.",
        "Detalhes do veículo selecionado exibidos."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarVeiculosAtribuidosJourneyType = typeof consultarVeiculosAtribuidosJourney;

export default consultarVeiculosAtribuidosJourney;
