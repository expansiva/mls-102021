/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/meus_veiculos_selecao.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "meus_veiculos_selecao",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/getVeiculo.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAbastecimento.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listVeiculo.defs.ts"
  ],
  "data": {
    "pageId": "meus_veiculos_selecao",
    "requests": [
      {
        "route": "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
        "kind": "qry",
        "uses": [
          "listVeiculo",
          "getVeiculo",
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
                "field": "details",
                "path": "details"
              }
            ]
          },
          {
            "kind": "related",
            "path": "veiculos.details.identification",
            "entity": "Veiculo",
            "fields": [
              {
                "field": "name",
                "path": "details.identification.name"
              }
            ]
          },
          {
            "kind": "related",
            "path": "veiculos.details.assetVehicle",
            "entity": "Veiculo",
            "fields": [
              {
                "field": "plate",
                "path": "details.assetVehicle.plate"
              }
            ]
          },
          {
            "kind": "computed",
            "path": "veiculos.details.manutencaoFrota",
            "rules": [
              "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
            ]
          },
          {
            "kind": "unresolved",
            "path": "veiculos.details.identification",
            "reason": "Veiculo inside Veiculo needs one L4 relationship between them; found 0."
          },
          {
            "kind": "unresolved",
            "path": "veiculos.details.assetVehicle",
            "reason": "Veiculo inside Veiculo needs one L4 relationship between them; found 0."
          }
        ],
        "params": [],
        "rules": [
          "motoristaVeApenasVeiculosAtribuidos",
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
        ],
        "doc": {
          "raw": "Finalidade: Lista os veículos atribuídos ao motorista autenticado para que ele identifique cada um pela placa e abra a ficha do veículo.\nEntrada: Nenhum. O motorista é obtido da sessão autenticada.\nProcessamento: Filtra Veiculo por Veiculo.details.manutencaoFrota.motoristaId igual ao motorista autenticado, aplicando a regra motoristaVeApenasVeiculosAtribuidos (o motorista visualiza somente os veículos atribuídos a ele). Para cada veículo, calcula Veiculo.details.manutencaoFrota.quilometragemAtual como a quilometragem do painel (Abastecimento.details.kmPainel) do abastecimento mais recente do veículo, aplicando a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é calculado, nunca armazenado pelo endpoint.\nSaída: A lista de veículos atribuídos ao motorista, cada um com id, nome, placa e quilometragem atual.",
          "purpose": "Lista os veículos atribuídos ao motorista autenticado para que ele identifique cada um pela placa e abra a ficha do veículo.",
          "input": "Nenhum. O motorista é obtido da sessão autenticada.",
          "processing": "Filtra Veiculo por Veiculo.details.manutencaoFrota.motoristaId igual ao motorista autenticado, aplicando a regra motoristaVeApenasVeiculosAtribuidos (o motorista visualiza somente os veículos atribuídos a ele). Para cada veículo, calcula Veiculo.details.manutencaoFrota.quilometragemAtual como a quilometragem do painel (Abastecimento.details.kmPainel) do abastecimento mais recente do veículo, aplicando a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é calculado, nunca armazenado pelo endpoint.",
          "output": "A lista de veículos atribuídos ao motorista, cada um com id, nome, placa e quilometragem atual."
        }
      }
    ]
  }
} as const;

export default definition;
