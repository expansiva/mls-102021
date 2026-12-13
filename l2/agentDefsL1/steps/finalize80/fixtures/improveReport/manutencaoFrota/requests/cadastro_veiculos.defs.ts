/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/cadastro_veiculos.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "cadastro_veiculos",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/getVeiculo.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAbastecimento.defs.ts"
  ],
  "data": {
    "pageId": "cadastro_veiculos",
    "requests": [
      {
        "route": "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
        "kind": "qry",
        "uses": [
          "getVeiculo",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "entity",
            "path": "veiculos",
            "entity": "Veiculo",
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
            "kind": "computed",
            "path": "veiculos.preventivaVencida",
            "entity": "Veiculo",
            "rules": [
              "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
              "veiculoAlemKmProximaPreventiva"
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
            "path": "veiculos.details.manutencaoFrota",
            "rules": [
              "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
            ]
          }
        ],
        "params": [
          {
            "name": "busca",
            "target": "veiculos",
            "optional": true
          }
        ],
        "rules": [
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
          "veiculoAlemKmProximaPreventiva"
        ],
        "doc": {
          "raw": "Finalidade: Lista os veículos da frota para o gestor localizar e selecionar por placa ou modelo, com a quilometragem atual e o aviso de preventiva vencida.\nEntrada: busca: texto opcional que filtra por placa ou modelo; page e pageSize definem a página da listagem.\nProcessamento: Lê os veículos da transportadora no escopo da organização do gestor. Quando busca é informada, filtra os veículos cuja placa ou modelo contém o texto. Para cada veículo, calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida comparando a quilometragem atual com o km previsto do plano de preventiva por quilometragem (regra veiculoAlemKmProximaPreventiva). Pagina o resultado em page/pageSize.\nSaída: Página de veículos no formato { items, page, pageSize, hasMore }; cada item traz id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.quilometragemAtual e preventivaVencida.",
          "purpose": "Lista os veículos da frota para o gestor localizar e selecionar por placa ou modelo, com a quilometragem atual e o aviso de preventiva vencida.",
          "input": "busca: texto opcional que filtra por placa ou modelo; page e pageSize definem a página da listagem.",
          "processing": "Lê os veículos da transportadora no escopo da organização do gestor. Quando busca é informada, filtra os veículos cuja placa ou modelo contém o texto. Para cada veículo, calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida comparando a quilometragem atual com o km previsto do plano de preventiva por quilometragem (regra veiculoAlemKmProximaPreventiva). Pagina o resultado em page/pageSize.",
          "output": "Página de veículos no formato { items, page, pageSize, hasMore }; cada item traz id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.quilometragemAtual e preventivaVencida."
        }
      },
      {
        "route": "manutencaoFrota.cadastro_veiculos.obterVeiculo",
        "kind": "qry",
        "uses": [
          "getVeiculo",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "entity",
            "path": "veiculo",
            "entity": "Veiculo",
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
            "kind": "computed",
            "path": "veiculo.preventivaVencida",
            "entity": "Veiculo",
            "rules": [
              "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
              "veiculoAlemKmProximaPreventiva"
            ]
          },
          {
            "kind": "related",
            "path": "veiculo.details.identification",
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
        "params": [
          {
            "name": "id",
            "target": "veiculo",
            "field": "id"
          }
        ],
        "rules": [
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
          "veiculoAlemKmProximaPreventiva"
        ],
        "doc": {
          "raw": "Finalidade: Lê um veículo pelo id para o formulário conferir e editar nome, placa, modelo, ano e quilometragem atual.\nEntrada: id: id do veículo selecionado na lista ou recebido do contexto.\nProcessamento: Lê o veículo pelo id no escopo da organização do gestor. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida pela regra veiculoAlemKmProximaPreventiva.\nSaída: O veículo com id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.quilometragemAtual e preventivaVencida.",
          "purpose": "Lê um veículo pelo id para o formulário conferir e editar nome, placa, modelo, ano e quilometragem atual.",
          "input": "id: id do veículo selecionado na lista ou recebido do contexto.",
          "processing": "Lê o veículo pelo id no escopo da organização do gestor. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida pela regra veiculoAlemKmProximaPreventiva.",
          "output": "O veículo com id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.quilometragemAtual e preventivaVencida."
        }
      }
    ]
  }
} as const;

export default definition;
