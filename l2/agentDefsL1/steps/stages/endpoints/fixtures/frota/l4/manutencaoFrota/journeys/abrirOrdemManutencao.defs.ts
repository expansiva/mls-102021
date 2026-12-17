/// <mls fileReference="_102047_/l4/manutencaoFrota/journeys/abrirOrdemManutencao.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const abrirOrdemManutencaoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "abrirOrdemManutencao",
  "business": {
    "actorRef": "gestor",
    "title": "Abrir ordem de manutenção",
    "goal": "Abrir uma ordem de manutenção para um veículo, por vencimento de preventiva ou por defeito, com oficina, descrição, custo e datas.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "selecionarVeiculo",
        "kind": "locate",
        "entity": "Veiculo",
        "title": "Selecionar veículo",
        "description": "Localiza o veículo que precisa de manutenção."
      },
      {
        "stepId": "conferirVeiculo",
        "kind": "inspect",
        "entity": "Veiculo",
        "title": "Conferir veículo",
        "description": "Confere o veículo e a situação da preventiva antes de abrir a ordem."
      },
      {
        "stepId": "abrirOrdem",
        "kind": "act",
        "entity": "OrdemManutencao",
        "effect": "create",
        "title": "Abrir ordem",
        "description": "Abre a ordem com oficina, descrição, custo e datas de entrada e saída, por preventiva vencida ou por defeito."
      }
    ],
    "outcome": {
      "statement": "Ordem de manutenção aberta para o veículo.",
      "evidence": [
        "Ordem criada com oficina, descrição, custo e datas de entrada e saída.",
        "Veículo vinculado à ordem."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type AbrirOrdemManutencaoJourneyType = typeof abrirOrdemManutencaoJourney;

export default abrirOrdemManutencaoJourney;
