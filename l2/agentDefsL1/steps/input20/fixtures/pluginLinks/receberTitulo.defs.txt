/// <mls fileReference="_102047_/l4/financeiro/journeys/receberTitulo.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const receberTituloJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "receberTitulo",
  "business": {
    "actorRef": "caixa",
    "title": "Receber título",
    "goal": "Receber um título a receber, de forma integral ou parcial, pelo método de pagamento escolhido.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarTitulo",
        "kind": "locate",
        "entity": "Titulo",
        "title": "Localizar título",
        "description": "Encontrar o título a receber pelo pagador, documento ou vencimento."
      },
      {
        "stepId": "consultarTitulo",
        "kind": "inspect",
        "entity": "Titulo",
        "title": "Consultar título",
        "description": "Ver o pagador, valor, vencimento e origem do título."
      },
      {
        "stepId": "registrarRecebimento",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "create",
        "title": "Registrar recebimento",
        "description": "Registrar o recebimento em dinheiro, pix ou cartão via Stripe e dar baixa total ou parcial no título."
      }
    ],
    "outcome": {
      "statement": "O título foi recebido, integral ou parcialmente, e o recebimento ficou registrado com o método escolhido.",
      "evidence": [
        "Recebimento criado com valor e método de pagamento",
        "Título com saldo atualizado, pago ou parcialmente pago"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ReceberTituloJourneyType = typeof receberTituloJourney;

export default receberTituloJourney;
