/// <mls fileReference="_102047_/l4/manutencaoFrota/journeys/tratarAvisoPreventiva.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const tratarAvisoPreventivaJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "tratarAvisoPreventiva",
  "business": {
    "actorRef": "gestor",
    "title": "Tratar aviso de preventiva",
    "goal": "A partir do aviso de que um veículo passou do km previsto, abrir a ordem de manutenção preventiva.",
    "entry": {
      "mode": "fromNotification"
    },
    "steps": [
      {
        "stepId": "conferirVeiculoNotificado",
        "kind": "inspect",
        "entity": "Veiculo",
        "title": "Conferir veículo notificado",
        "description": "Confere o veículo que ultrapassou o km previsto para a próxima preventiva."
      },
      {
        "stepId": "abrirOrdemPreventiva",
        "kind": "act",
        "entity": "OrdemManutencao",
        "effect": "create",
        "title": "Abrir ordem preventiva",
        "description": "Abre a ordem de manutenção para a preventiva vencida do veículo notificado."
      }
    ],
    "outcome": {
      "statement": "Ordem de manutenção preventiva aberta a partir do aviso.",
      "evidence": [
        "Ordem criada para o veículo notificado.",
        "Aviso de preventiva tratado."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type TratarAvisoPreventivaJourneyType = typeof tratarAvisoPreventivaJourney;

export default tratarAvisoPreventivaJourney;
