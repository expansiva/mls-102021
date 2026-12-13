/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/veiculo_atribuido.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "veiculo_atribuido",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/createAbastecimento.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/getVeiculo.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAbastecimento.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listVeiculo.defs.ts"
  ],
  "data": {
    "pageId": "veiculo_atribuido",
    "requests": [
      {
        "route": "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
        "kind": "qry",
        "uses": [
          "getVeiculo",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "entity",
            "path": "veiculo.details.assetVehicle",
            "entity": "Veiculo",
            "fields": [
              {
                "field": "plate",
                "path": "details.assetVehicle.plate"
              },
              {
                "field": "model",
                "path": "details.assetVehicle.model"
              },
              {
                "field": "year",
                "path": "details.assetVehicle.year"
              }
            ]
          },
          {
            "kind": "computed",
            "path": "veiculo.details.manutencaoFrota",
            "rules": [
              "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
            ]
          }
        ],
        "params": [],
        "rules": [
          "motoristaVeApenasVeiculosAtribuidos",
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
        ],
        "doc": {
          "raw": "Finalidade: Carrega o veículo atribuído ao motorista para que ele confira placa, modelo, ano e quilometragem atual antes de registrar o abastecimento.\nEntrada: veiculoId é o identificador do veículo atribuído, vindo da URL ou da seleção feita na página anterior.\nProcessamento: Lê o veículo pelo id. Aplica a regra motoristaVeApenasVeiculosAtribuidos e devolve o veículo somente se ele estiver atribuído ao motorista autenticado. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente do veículo, conforme quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é derivado e nunca é gravado por esta consulta.\nSaída: O veículo atribuído, com placa, modelo, ano e quilometragem atual.",
          "purpose": "Carrega o veículo atribuído ao motorista para que ele confira placa, modelo, ano e quilometragem atual antes de registrar o abastecimento.",
          "input": "veiculoId é o identificador do veículo atribuído, vindo da URL ou da seleção feita na página anterior.",
          "processing": "Lê o veículo pelo id. Aplica a regra motoristaVeApenasVeiculosAtribuidos e devolve o veículo somente se ele estiver atribuído ao motorista autenticado. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente do veículo, conforme quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é derivado e nunca é gravado por esta consulta.",
          "output": "O veículo atribuído, com placa, modelo, ano e quilometragem atual."
        }
      },
      {
        "route": "manutencaoFrota.veiculo_atribuido.salvarAbastecimento",
        "kind": "cmd",
        "uses": [
          "createAbastecimento"
        ],
        "transaction": "single",
        "output": [
          {
            "kind": "entity",
            "path": "abastecimento",
            "entity": "Abastecimento",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "version",
                "path": "version"
              },
              {
                "field": "veiculoId",
                "path": "veiculoId"
              },
              {
                "field": "data",
                "path": "data"
              },
              {
                "field": "details",
                "path": "details"
              }
            ]
          }
        ],
        "params": [],
        "rules": [
          "abastecimentoValoresPositivos",
          "abastecimentoKmMonotono",
          "abastecimentoVeiculoAtribuidoAoMotorista",
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
        ],
        "doc": {
          "raw": "Finalidade: Registra um abastecimento para o veículo atribuído, com data, litros, valor e quilometragem do painel, e atualiza a quilometragem atual do veículo.\nEntrada: veiculoId é o veículo atribuído ao motorista; data é a data em que o abastecimento foi realizado; details.litros é a quantidade de litros; details.valor é o valor pago; details.kmPainel é a quilometragem lida no painel no momento do abastecimento.\nProcessamento: Antes de criar, valida abastecimentoValoresPositivos (litros e valor maiores que zero), abastecimentoKmMonotono (kmPainel não pode ser menor que a do abastecimento anterior do mesmo veículo) e abastecimentoVeiculoAtribuidoAoMotorista (o veículo deve estar atribuído ao motorista). Cria o abastecimento e, conforme quilometragemAtualIgualKmPainelAbastecimentoMaisRecente, a quilometragem atual do veículo passa a ser o kmPainel registrado quando este é o abastecimento mais recente.\nSaída: O abastecimento criado no novo estado, com id, version, veiculoId, data e details (litros, valor e kmPainel).",
          "purpose": "Registra um abastecimento para o veículo atribuído, com data, litros, valor e quilometragem do painel, e atualiza a quilometragem atual do veículo.",
          "input": "veiculoId é o veículo atribuído ao motorista; data é a data em que o abastecimento foi realizado; details.litros é a quantidade de litros; details.valor é o valor pago; details.kmPainel é a quilometragem lida no painel no momento do abastecimento.",
          "processing": "Antes de criar, valida abastecimentoValoresPositivos (litros e valor maiores que zero), abastecimentoKmMonotono (kmPainel não pode ser menor que a do abastecimento anterior do mesmo veículo) e abastecimentoVeiculoAtribuidoAoMotorista (o veículo deve estar atribuído ao motorista). Cria o abastecimento e, conforme quilometragemAtualIgualKmPainelAbastecimentoMaisRecente, a quilometragem atual do veículo passa a ser o kmPainel registrado quando este é o abastecimento mais recente.",
          "output": "O abastecimento criado no novo estado, com id, version, veiculoId, data e details (litros, valor e kmPainel)."
        }
      },
      {
        "route": "manutencaoFrota.veiculo_atribuido.listVeiculo",
        "kind": "qry",
        "uses": [
          "listVeiculo",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "list",
            "path": "options",
            "entity": "Veiculo",
            "items": "",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "details.identification.name",
                "path": "details.identification.name"
              }
            ]
          }
        ],
        "params": [],
        "rules": [],
        "doc": {
          "raw": "Finalidade: Lists Veiculo so the form can choose one.\nEntrada: None.\nProcessamento: Reads Veiculo the page actors can see.\nSaída: Options with the id and the display field of Veiculo.",
          "purpose": "Lists Veiculo so the form can choose one.",
          "input": "None.",
          "processing": "Reads Veiculo the page actors can see.",
          "output": "Options with the id and the display field of Veiculo."
        }
      }
    ]
  }
} as const;

export default definition;
