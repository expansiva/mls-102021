/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/inicio_gestor.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "inicio_gestor",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAbastecimento.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listMotorista.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listVeiculo.defs.ts"
  ],
  "data": {
    "pageId": "inicio_gestor",
    "requests": [
      {
        "route": "manutencaoFrota.inicio_gestor.resumoFrota",
        "kind": "qry",
        "uses": [
          "listVeiculo",
          "listMotorista",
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
                "field": "details.manutencaoFrota.quilometragemAtual",
                "path": "details.manutencaoFrota.quilometragemAtual"
              }
            ]
          },
          {
            "kind": "list",
            "path": "motoristas",
            "entity": "Motorista",
            "items": "",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "details.manutencaoFrota.loginEmail",
                "path": "details.manutencaoFrota.loginEmail"
              }
            ]
          }
        ],
        "params": [],
        "rules": [
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
        ],
        "doc": {
          "raw": "Finalidade: Carrega o resumo de entrada do gestor com a quilometragem atual de cada veículo da frota e o e-mail de login de cada motorista.\nEntrada: A consulta não recebe entradas: é executada ao abrir a página e não aplica filtros.\nProcessamento: Lista os veículos da frota da organização. Para cada veículo, calcula a quilometragem atual como a quilometragem do painel do abastecimento mais recente registrado para o veículo, conforme a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é derivado e nunca é gravado por este endpoint. Lista os motoristas da organização e lê o e-mail de login de cada um do índice de login da plataforma; o e-mail é derivado e nunca é digitado nem armazenado pelo módulo.\nSaída: O resumo consolidado da frota, com a lista de veículos (id e quilometragem atual) e a lista de motoristas (id e e-mail de login).",
          "purpose": "Carrega o resumo de entrada do gestor com a quilometragem atual de cada veículo da frota e o e-mail de login de cada motorista.",
          "input": "A consulta não recebe entradas: é executada ao abrir a página e não aplica filtros.",
          "processing": "Lista os veículos da frota da organização. Para cada veículo, calcula a quilometragem atual como a quilometragem do painel do abastecimento mais recente registrado para o veículo, conforme a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é derivado e nunca é gravado por este endpoint. Lista os motoristas da organização e lê o e-mail de login de cada um do índice de login da plataforma; o e-mail é derivado e nunca é digitado nem armazenado pelo módulo.",
          "output": "O resumo consolidado da frota, com a lista de veículos (id e quilometragem atual) e a lista de motoristas (id e e-mail de login)."
        }
      }
    ]
  }
} as const;

export default definition;
