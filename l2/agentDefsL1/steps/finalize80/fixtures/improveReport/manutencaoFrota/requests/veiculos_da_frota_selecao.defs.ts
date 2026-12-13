/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/veiculos_da_frota_selecao.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "veiculos_da_frota_selecao",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAbastecimento.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listVeiculo.defs.ts"
  ],
  "data": {
    "pageId": "veiculos_da_frota_selecao",
    "requests": [
      {
        "route": "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota",
        "kind": "qry",
        "uses": [
          "listVeiculo",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "list",
            "path": "items",
            "entity": "Veiculo",
            "items": "",
            "page": "page",
            "pageSize": "pageSize",
            "hasMore": "hasMore",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "details.identification.name",
                "path": "details.identification.name"
              },
              {
                "field": "details.assetVehicle.plate",
                "path": "details.assetVehicle.plate"
              },
              {
                "field": "details.assetVehicle.model",
                "path": "details.assetVehicle.model"
              },
              {
                "field": "details.assetVehicle.year",
                "path": "details.assetVehicle.year"
              }
            ]
          }
        ],
        "params": [
          {
            "name": "page",
            "target": "items",
            "pages": "items"
          },
          {
            "name": "pageSize",
            "target": "items",
            "pages": "items"
          },
          {
            "name": "details",
            "target": "items",
            "field": "details"
          }
        ],
        "rules": [],
        "doc": {
          "raw": "Finalidade: Lista os veículos da frota da transportadora para o gestor escolher um veículo e seguir para a manutenção preventiva ou por defeito, localizando pela placa quando informada.\nEntrada: details.assetVehicle.plate — texto parcial ou completo da placa para filtrar a lista; vazio lista todos os veículos da frota da organização do gestor. page — número da página solicitada. pageSize — quantidade de veículos por página.\nProcessamento: Alcança os registros que carregam o papel manutencaoFrota.Veiculo no escopo da organização do gestor. Quando plate é informado, mantém apenas os veículos cuja placa contém o texto. Pagina o resultado em page/pageSize e calcula hasMore a partir da existência de veículos na página seguinte. Nenhuma regra de negócio restringe esta leitura para o gestor.\nSaída: Retorna a página solicitada da lista: items traz id, nome, placa, modelo e ano de cada veículo; page e pageSize repetem a página solicitada e hasMore indica se existe uma próxima página.",
          "purpose": "Lista os veículos da frota da transportadora para o gestor escolher um veículo e seguir para a manutenção preventiva ou por defeito, localizando pela placa quando informada.",
          "input": "details.assetVehicle.plate — texto parcial ou completo da placa para filtrar a lista; vazio lista todos os veículos da frota da organização do gestor. page — número da página solicitada. pageSize — quantidade de veículos por página.",
          "processing": "Alcança os registros que carregam o papel manutencaoFrota.Veiculo no escopo da organização do gestor. Quando plate é informado, mantém apenas os veículos cuja placa contém o texto. Pagina o resultado em page/pageSize e calcula hasMore a partir da existência de veículos na página seguinte. Nenhuma regra de negócio restringe esta leitura para o gestor.",
          "output": "Retorna a página solicitada da lista: items traz id, nome, placa, modelo e ano de cada veículo; page e pageSize repetem a página solicitada e hasMore indica se existe uma próxima página."
        }
      }
    ]
  }
} as const;

export default definition;
