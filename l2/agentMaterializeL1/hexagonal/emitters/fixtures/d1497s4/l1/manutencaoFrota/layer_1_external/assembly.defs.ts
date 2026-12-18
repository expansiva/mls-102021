/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/assembly.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Assembly",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "moduleName": "manutencaoFrota",
  "adapters": [
    "manutencaoFrota/layer_1_external/persistence/AbastecimentoAdapter.defs.ts",
    "manutencaoFrota/layer_1_external/persistence/MotoristaAdapter.defs.ts",
    "manutencaoFrota/layer_1_external/persistence/OrdemManutencaoAdapter.defs.ts",
    "manutencaoFrota/layer_1_external/persistence/PlanoManutencaoAdapter.defs.ts",
    "manutencaoFrota/layer_1_external/persistence/VeiculoAdapter.defs.ts"
  ],
  "access": "l4/manutencaoFrota/access.defs.ts",
  "grants": [
    "consultarVeiculosAtribuidos",
    "gerirCadastrosFrota",
    "gerirManutencao",
    "gestorEstatisticaAbastecimento",
    "registrarAbastecimento"
  ],
  "integration": "l4/manutencaoFrota/integration.defs.ts",
  "events": [
    "abastecimentoRegistrado",
    "ordemManutencaoAberta",
    "planoManutencaoCadastrado"
  ],
  "derived": []
} as const;

export default definition;
