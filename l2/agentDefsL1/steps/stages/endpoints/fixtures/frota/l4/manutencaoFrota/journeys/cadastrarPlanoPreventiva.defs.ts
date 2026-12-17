/// <mls fileReference="_102047_/l4/manutencaoFrota/journeys/cadastrarPlanoPreventiva.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const cadastrarPlanoPreventivaJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "cadastrarPlanoPreventiva",
  "business": {
    "actorRef": "gestor",
    "title": "Cadastrar plano de preventiva",
    "goal": "Cadastrar o plano de manutenção preventiva de um veículo, por quilometragem ou por tempo.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "selecionarVeiculo",
        "kind": "locate",
        "entity": "Veiculo",
        "title": "Selecionar veículo",
        "description": "Localiza o veículo para o qual o plano de manutenção preventiva será cadastrado."
      },
      {
        "stepId": "conferirVeiculo",
        "kind": "inspect",
        "entity": "Veiculo",
        "title": "Conferir veículo",
        "description": "Confere placa, modelo e quilometragem atual do veículo antes de definir o plano."
      },
      {
        "stepId": "cadastrarPlano",
        "kind": "act",
        "entity": "PlanoManutencao",
        "effect": "create",
        "title": "Cadastrar plano",
        "description": "Define a periodicidade da manutenção preventiva do veículo a cada N km ou a cada N meses."
      }
    ],
    "outcome": {
      "statement": "Plano de manutenção preventiva cadastrado para o veículo.",
      "evidence": [
        "Plano criado com periodicidade por quilometragem ou por tempo.",
        "Veículo vinculado ao plano."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CadastrarPlanoPreventivaJourneyType = typeof cadastrarPlanoPreventivaJourney;

export default cadastrarPlanoPreventivaJourney;
