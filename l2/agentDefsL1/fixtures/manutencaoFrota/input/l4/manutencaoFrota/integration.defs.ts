/// <mls fileReference="_102047_/l4/manutencaoFrota/integration.defs.ts" enhancement="_blank"/>

import type { Ns5IntegrationArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaIntegration = {
  "schemaVersion": "2026-11-17-ns5-integration-v3",
  "moduleName": "manutencaoFrota",
  "inbound": [],
  "outbound": [
    {
      "id": "abastecimentoRegistrado",
      "kind": "event",
      "to": "any",
      "event": "abastecimentoRegistrado",
      "on": "Abastecimento.create",
      "description": "Publica o registro de um abastecimento feito pelo motorista no veículo que dirige, com data, litros, valor e km do painel.",
      "entityRefs": [
        "Abastecimento"
      ]
    },
    {
      "id": "planoManutencaoCadastrado",
      "kind": "event",
      "to": "any",
      "event": "planoManutencaoCadastrado",
      "on": "PlanoManutencao.create",
      "description": "Publica o cadastro de um plano de manutenção preventiva por veículo, com periodicidade em km ou em meses.",
      "entityRefs": [
        "PlanoManutencao"
      ]
    },
    {
      "id": "ordemManutencaoAberta",
      "kind": "event",
      "to": "any",
      "event": "ordemManutencaoAberta",
      "on": "OrdemManutencao.create",
      "description": "Publica a abertura de uma ordem de manutenção, por preventiva vencida ou por defeito, com oficina, descrição, custo e datas de entrada e saída.",
      "entityRefs": [
        "OrdemManutencao"
      ]
    }
  ],
  "plugins": []
} as const satisfies Ns5Readonly<Ns5IntegrationArtifact>;

export type ManutencaoFrotaIntegrationType = typeof manutencaoFrotaIntegration;

export default manutencaoFrotaIntegration;
