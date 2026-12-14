/// <mls fileReference="_102047_/l4/manutencaoFrota/rules.defs.ts" enhancement="_blank"/>

import type { Ns5RulesArtifactV2, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaRules = {
  "schemaVersion": "2026-09-16-ns5-rules-v2",
  "moduleName": "manutencaoFrota",
  "rules": {
    "abastecimentoValoresPositivos": "A quantidade de litros e o valor do abastecimento devem ser maiores que zero.",
    "abastecimentoKmMonotono": "A quilometragem do painel de um abastecimento não pode ser menor que a do abastecimento anterior do mesmo veículo.",
    "dataSaidaAposDataEntrada": "A data de saída da ordem de manutenção, quando informada, deve ser posterior à data de entrada.",
    "motivoCoerenteComPlano": "O motivo da ordem de manutenção deve ser coerente com o plano: ordens por vencimento de preventiva referenciam o plano vencido e ordens por defeito não referenciam plano.",
    "motoristaVeApenasVeiculosAtribuidos": "O motorista visualiza somente os veículos atribuídos a ele.",
    "abastecimentoVeiculoAtribuidoAoMotorista": "O motorista registra abastecimento somente para o veículo atribuído a ele.",
    "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente": "A quilometragem atual do veículo é a quilometragem do painel do abastecimento mais recente registrado para o veículo.",
    "veiculoAlemKmProximaPreventiva": "O sistema avisa quando a quilometragem atual do veículo ultrapassa o km previsto para a próxima manutenção preventiva.",
    "planoPreventivaPeriodicidadePorKmOuMeses": "A periodicidade da manutenção preventiva é contada por quilometragem ou por tempo, com o intervalo na unidade correspondente."
  }
} as const satisfies Ns5Readonly<Ns5RulesArtifactV2>;

export type ManutencaoFrotaRulesType = typeof manutencaoFrotaRules;

export default manutencaoFrotaRules;
