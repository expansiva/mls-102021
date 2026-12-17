/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-port-v1",
  "artifactType": "l1Ports",
  "artifactId": "Ports",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/AbastecimentoPort.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/MotoristaPort.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/OrdemManutencaoPort.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/PlanoManutencaoPort.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/ports/VeiculoPort.defs.ts",
    "_102047_/l4/manutencaoFrota/integration.defs.ts"
  ],
  "data": {
    "ports": [
      {
        "field": "abastecimento",
        "port": "AbastecimentoPort",
        "def": "_102047_/l1/manutencaoFrota/layer_2_application/ports/AbastecimentoPort.defs.ts"
      },
      {
        "field": "motorista",
        "port": "MotoristaPort",
        "def": "_102047_/l1/manutencaoFrota/layer_2_application/ports/MotoristaPort.defs.ts"
      },
      {
        "field": "ordemManutencao",
        "port": "OrdemManutencaoPort",
        "def": "_102047_/l1/manutencaoFrota/layer_2_application/ports/OrdemManutencaoPort.defs.ts"
      },
      {
        "field": "planoManutencao",
        "port": "PlanoManutencaoPort",
        "def": "_102047_/l1/manutencaoFrota/layer_2_application/ports/PlanoManutencaoPort.defs.ts"
      },
      {
        "field": "veiculo",
        "port": "VeiculoPort",
        "def": "_102047_/l1/manutencaoFrota/layer_2_application/ports/VeiculoPort.defs.ts"
      }
    ],
    "sessionActor": {
      "mdmId": "string | null",
      "organization": "string",
      "roles": "string[]"
    },
    "events": [
      {
        "name": "abastecimentoRegistrado",
        "on": "Abastecimento.create",
        "entity": "Abastecimento"
      },
      {
        "name": "planoManutencaoCadastrado",
        "on": "PlanoManutencao.create",
        "entity": "PlanoManutencao"
      },
      {
        "name": "ordemManutencaoAberta",
        "on": "OrdemManutencao.create",
        "entity": "OrdemManutencao"
      }
    ],
    "transaction": {
      "name": "transaction",
      "params": [
        {
          "name": "cb",
          "type": "(ports: Ports) => Promise<T>"
        }
      ],
      "returns": "Promise<T>"
    }
  }
} as const;

export default definition;
