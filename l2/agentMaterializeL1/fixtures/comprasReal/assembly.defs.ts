/// <mls fileReference="_102047_/l1/compras/layer_1_external/assembly.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Assembly",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "moduleName": "compras",
  "adapters": [
    "compras/layer_1_external/persistence/FornecedorAdapter.defs.ts",
    "compras/layer_1_external/persistence/OpcaoFornecedorAdapter.defs.ts",
    "compras/layer_1_external/persistence/PedidoCompraAdapter.defs.ts",
    "compras/layer_1_external/persistence/ProdutoAdapter.defs.ts",
    "compras/layer_1_external/persistence/RecebimentoAdapter.defs.ts",
    "compras/layer_1_external/persistence/SolicitacaoCompraAdapter.defs.ts"
  ],
  "access": "l4/compras/access.defs.ts",
  "grants": [
    "acompanharPainelCompras",
    "autorizarSolicitacoes",
    "cadastrarFornecedores",
    "compradorEstatisticaRecebimento",
    "gerenteComprasEstatisticaRecebimento",
    "gerirSolicitacoesComprador",
    "registrarRecebimento"
  ],
  "integration": "l4/compras/integration.defs.ts",
  "events": [
    "recebimentoRegistrado"
  ],
  "derived": []
} as const;

export default definition;
