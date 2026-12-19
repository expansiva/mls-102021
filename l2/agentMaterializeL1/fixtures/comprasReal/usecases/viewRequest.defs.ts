/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/viewRequest.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "viewRequest",
  "description": "Read one purchase request with its options and product and supplier names.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/FornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/OpcaoFornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Fornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/OpcaoFornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Produto.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.defs.ts",
    "_102047_/l4/compras/access.defs.ts"
  ],
  "input": [
    {
      "name": "id",
      "type": "string",
      "required": true
    }
  ],
  "output": [
    {
      "name": "solicitacao",
      "type": "SolicitacaoCompra",
      "required": true
    },
    {
      "name": "produto",
      "type": "Produto",
      "required": true
    },
    {
      "name": "opcoes",
      "type": "OpcaoFornecedor[]",
      "required": true
    },
    {
      "name": "fornecedores",
      "type": "Fornecedor[]",
      "required": true
    },
    {
      "name": "pedido",
      "type": "PedidoCompra",
      "required": false
    }
  ],
  "reads": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "read_byId",
      "args": [
        "input.id"
      ]
    },
    {
      "port": "ProdutoPort",
      "function": "read_byId",
      "args": [
        "solicitacao.produtoId"
      ]
    },
    {
      "port": "PedidoCompraPort",
      "function": "listByForeignKey",
      "args": [
        "\"solicitacaoCompraId\"",
        "solicitacao.id"
      ]
    },
    {
      "port": "OpcaoFornecedorPort",
      "function": "listByForeignKey",
      "args": [
        "\"solicitacaoCompraId\"",
        "solicitacao.id"
      ]
    },
    {
      "port": "FornecedorPort",
      "function": "read_byId",
      "args": [
        "opcao.fornecedorId"
      ]
    }
  ],
  "writes": [],
  "rules": [],
  "access": [
    {
      "actor": "comprador",
      "how": "Reads one purchase request by id, with its product name and the generated order number when it exists."
    },
    {
      "actor": "gerenteCompras",
      "how": "Reads one purchase request by id, with its product name, the supplier options and their supplier names."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "requestNotFound",
      "category": "notFound",
      "defaultTextEn": "Purchase request not found.",
      "i18nKey": "compras.errors.requestNotFound"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
