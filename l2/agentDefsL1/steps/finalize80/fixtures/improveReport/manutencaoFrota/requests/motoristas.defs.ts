/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/motoristas.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "motoristas",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/getMotorista.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listMotorista.defs.ts"
  ],
  "data": {
    "pageId": "motoristas",
    "requests": [
      {
        "route": "manutencaoFrota.motoristas.localizarMotoristas",
        "kind": "qry",
        "uses": [
          "listMotorista"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "list",
            "path": "items",
            "entity": "Motorista",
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
                "field": "details.manutencaoFrota.loginEmail",
                "path": "details.manutencaoFrota.loginEmail"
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
            "name": "nome",
            "target": "items",
            "field": "details.identification.name",
            "optional": true
          }
        ],
        "rules": [],
        "doc": {
          "raw": "Finalidade: Localiza os motoristas da transportadora pelo nome e devolve o e-mail de login de cada um para a lista da página.\nEntrada: nome: termo parcial de busca pelo nome do motorista; ausente ou vazio retorna todos. page: número da página, a partir de 1. pageSize: quantidade de registros por página.\nProcessamento: Consulta os registros de Motorista no escopo da organização visíveis à concessão gerirCadastrosFrota. Quando nome é informado, filtra por correspondência parcial e sem diferenciar maiúsculas de minúsculas em Motorista.details.identification.name. O e-mail de login em Motorista.details.manutencaoFrota.loginEmail é campo derivado, lido do índice de login da plataforma e nunca digitado nem armazenado pelo módulo. Pagina o resultado por page e pageSize e calcula hasMore verificando se há registros além da página retornada. Nenhuma regra de negócio adicional altera o processamento desta consulta.\nSaída: A página de resumos de motoristas: items com id, nome e e-mail de login de cada motorista, além de page, pageSize e hasMore.",
          "purpose": "Localiza os motoristas da transportadora pelo nome e devolve o e-mail de login de cada um para a lista da página.",
          "input": "nome: termo parcial de busca pelo nome do motorista; ausente ou vazio retorna todos. page: número da página, a partir de 1. pageSize: quantidade de registros por página.",
          "processing": "Consulta os registros de Motorista no escopo da organização visíveis à concessão gerirCadastrosFrota. Quando nome é informado, filtra por correspondência parcial e sem diferenciar maiúsculas de minúsculas em Motorista.details.identification.name. O e-mail de login em Motorista.details.manutencaoFrota.loginEmail é campo derivado, lido do índice de login da plataforma e nunca digitado nem armazenado pelo módulo. Pagina o resultado por page e pageSize e calcula hasMore verificando se há registros além da página retornada. Nenhuma regra de negócio adicional altera o processamento desta consulta.",
          "output": "A página de resumos de motoristas: items com id, nome e e-mail de login de cada motorista, além de page, pageSize e hasMore."
        }
      },
      {
        "route": "manutencaoFrota.motoristas.consultarMotorista",
        "kind": "qry",
        "uses": [
          "getMotorista"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "entity",
            "path": "motorista",
            "entity": "Motorista",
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
        "params": [
          {
            "name": "id",
            "target": "motorista",
            "field": "id"
          }
        ],
        "rules": [],
        "doc": {
          "raw": "Finalidade: Consulta um motorista pelo id e devolve o e-mail de login para o formulário da página.\nEntrada: id: identificador do motorista selecionado na lista.\nProcessamento: Lê o registro de Motorista pelo id no escopo da organização visível à concessão gerirCadastrosFrota. O e-mail de login em Motorista.details.manutencaoFrota.loginEmail é campo derivado, lido do índice de login da plataforma. Nenhuma regra de negócio adicional altera o processamento desta consulta.\nSaída: O registro cadastral do motorista: id e loginEmail no estado atual.",
          "purpose": "Consulta um motorista pelo id e devolve o e-mail de login para o formulário da página.",
          "input": "id: identificador do motorista selecionado na lista.",
          "processing": "Lê o registro de Motorista pelo id no escopo da organização visível à concessão gerirCadastrosFrota. O e-mail de login em Motorista.details.manutencaoFrota.loginEmail é campo derivado, lido do índice de login da plataforma. Nenhuma regra de negócio adicional altera o processamento desta consulta.",
          "output": "O registro cadastral do motorista: id e loginEmail no estado atual."
        }
      }
    ]
  }
} as const;

export default definition;
