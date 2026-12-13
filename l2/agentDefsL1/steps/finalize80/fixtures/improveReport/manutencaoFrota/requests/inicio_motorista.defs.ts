/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/inicio_motorista.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "inicio_motorista",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAbastecimento.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listVeiculo.defs.ts"
  ],
  "data": {
    "pageId": "inicio_motorista",
    "requests": [
      {
        "route": "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
        "kind": "qry",
        "uses": [
          "listVeiculo",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "list",
            "path": "veiculos",
            "entity": "Veiculo",
            "items": "",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "details.assetVehicle.plate",
                "path": "details.assetVehicle.plate"
              },
              {
                "field": "details.manutencaoFrota.quilometragemAtual",
                "path": "details.manutencaoFrota.quilometragemAtual"
              }
            ]
          }
        ],
        "params": [],
        "rules": [
          "motoristaVeApenasVeiculosAtribuidos",
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
        ],
        "doc": {
          "raw": "Finalidade: Lista os veículos atribuídos ao motorista autenticado, com a placa e a quilometragem atual de cada um, para a consulta rápida na tela inicial.\nEntrada: Não recebe parâmetros: o motorista é identificado pela sessão autenticada.\nProcessamento: Filtra os veículos pela regra motoristaVeApenasVeiculosAtribuidos, retornando somente os veículos cujo details.manutencaoFrota.motoristaId corresponde ao motorista autenticado. Para cada veículo, calcula details.manutencaoFrota.quilometragemAtual conforme a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente: é a quilometragem do painel do abastecimento mais recente registrado para o veículo (campo derivado, nunca gravado).\nSaída: Retorna a lista de veículos atribuídos, cada um com id, placa e quilometragem atual.",
          "purpose": "Lista os veículos atribuídos ao motorista autenticado, com a placa e a quilometragem atual de cada um, para a consulta rápida na tela inicial.",
          "input": "Não recebe parâmetros: o motorista é identificado pela sessão autenticada.",
          "processing": "Filtra os veículos pela regra motoristaVeApenasVeiculosAtribuidos, retornando somente os veículos cujo details.manutencaoFrota.motoristaId corresponde ao motorista autenticado. Para cada veículo, calcula details.manutencaoFrota.quilometragemAtual conforme a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente: é a quilometragem do painel do abastecimento mais recente registrado para o veículo (campo derivado, nunca gravado).",
          "output": "Retorna a lista de veículos atribuídos, cada um com id, placa e quilometragem atual."
        }
      }
    ]
  }
} as const;

export default definition;
