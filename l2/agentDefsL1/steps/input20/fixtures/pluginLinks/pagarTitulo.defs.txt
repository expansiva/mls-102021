/// <mls fileReference="_102047_/l4/financeiro/journeys/pagarTitulo.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const pagarTituloJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "pagarTitulo",
  "business": {
    "actorRef": "pagador",
    "title": "Pagar título",
    "goal": "Pagar um título em aberto com cartão.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "escolherTitulo",
        "kind": "locate",
        "entity": "Titulo",
        "title": "Escolher título",
        "description": "Selecionar um título em aberto para pagamento."
      },
      {
        "stepId": "consultarTitulo",
        "kind": "inspect",
        "entity": "Titulo",
        "title": "Consultar título",
        "description": "Ver o valor e o vencimento do título em aberto."
      },
      {
        "stepId": "pagarComCartao",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "create",
        "title": "Pagar com cartão",
        "description": "Pagar o título em aberto com cartão via Stripe e dar baixa no título."
      }
    ],
    "outcome": {
      "statement": "O título foi pago com cartão e o pagamento ficou registrado.",
      "evidence": [
        "Recebimento criado com cartão",
        "Título baixado"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type PagarTituloJourneyType = typeof pagarTituloJourney;

export default pagarTituloJourney;
