/// <mls fileReference="_102047_/l4/manutencaoFrota/journeys/index.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyIndexArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaJourneyIndex = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "moduleName": "manutencaoFrota",
  "journeys": [
    {
      "journeyId": "registrarAbastecimento",
      "actorRef": "motorista",
      "title": "Registrar abastecimento"
    },
    {
      "journeyId": "consultarVeiculosAtribuidos",
      "actorRef": "motorista",
      "title": "Consultar veículos atribuídos"
    },
    {
      "journeyId": "cadastrarPlanoPreventiva",
      "actorRef": "gestor",
      "title": "Cadastrar plano de preventiva"
    },
    {
      "journeyId": "abrirOrdemManutencao",
      "actorRef": "gestor",
      "title": "Abrir ordem de manutenção"
    },
    {
      "journeyId": "tratarAvisoPreventiva",
      "actorRef": "gestor",
      "title": "Tratar aviso de preventiva"
    }
  ],
  "systemDecisions": []
} as const satisfies Ns5Readonly<Ns5JourneyIndexArtifact>;

export type ManutencaoFrotaJourneyIndexType = typeof manutencaoFrotaJourneyIndex;

export default manutencaoFrotaJourneyIndex;
