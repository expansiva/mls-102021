/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/authorizeRequest.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "authorizeRequest",
  "description": "Authorize a purchase request by choosing a supplier option and generate the purchase order.",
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
    "_102047_/l4/compras/access.defs.ts",
    "_102047_/l4/compras/rules.defs.ts"
  ],
  "input": [
    {
      "name": "id",
      "type": "string",
      "required": true
    },
    {
      "name": "version",
      "type": "number",
      "required": true
    },
    {
      "name": "opcaoEscolhidaId",
      "type": "string",
      "required": false
    }
  ],
  "output": [
    {
      "name": "solicitacao",
      "type": "SolicitacaoCompra",
      "required": true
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
      "port": "OpcaoFornecedorPort",
      "function": "listByForeignKey",
      "args": [
        "\"solicitacaoCompraId\"",
        "input.id"
      ]
    },
    {
      "port": "OpcaoFornecedorPort",
      "function": "read_byId",
      "args": [
        "input.opcaoEscolhidaId"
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
      "port": "FornecedorPort",
      "function": "read_byId",
      "args": [
        "opcao.fornecedorId"
      ]
    },
    {
      "port": "PedidoCompraPort",
      "function": "sequence_next",
      "args": [
        "PedidoCompra"
      ]
    }
  ],
  "writes": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "update",
      "fields": [
        "opcaoEscolhidaId"
      ]
    },
    {
      "port": "SolicitacaoCompraPort",
      "function": "transition",
      "fields": []
    },
    {
      "port": "PedidoCompraPort",
      "function": "create",
      "fields": [
        "dataEmissao",
        "dataPrevistaEntrega",
        "details.moeda",
        "details.precoUnitario",
        "details.quantidade",
        "fornecedorId",
        "numero",
        "produtoId",
        "solicitacaoCompraId",
        "status"
      ]
    }
  ],
  "rules": [
    {
      "rule": "autorizacaoExigeOpcao",
      "how": "Refuses the authorization when input.opcaoEscolhidaId is absent or is not one of the supplier options listed for the solicitation; otherwise writes it on the solicitation and moves the solicitation to autorizada."
    },
    {
      "rule": "pedidoGeradoDeSolicitacaoAutorizada",
      "how": "After the solicitation is autorizada, creates PedidoCompra from that solicitation with its produtoId and quantidade and the chosen option's precoUnitario, moeda, fornecedorId and prazoEntrega, emitting numero from the sequence and status open."
    }
  ],
  "access": [
    {
      "actor": "gerenteCompras",
      "how": "Authorizes a purchase request that is awaiting authorization by choosing a researched supplier option and generates the purchase order."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "solicitacaoNaoEncontrada",
      "category": "notFound",
      "defaultTextEn": "Purchase request not found.",
      "i18nKey": "compras.errors.solicitacaoNaoEncontrada"
    },
    {
      "code": "versionMismatch",
      "category": "conflict",
      "defaultTextEn": "The purchase request version does not match the current record.",
      "i18nKey": "compras.errors.versionMismatch"
    },
    {
      "code": "autorizacaoExigeOpcao",
      "category": "ruleViolation",
      "defaultTextEn": "Choose a researched supplier option to authorize the purchase request.",
      "i18nKey": "compras.errors.autorizacaoExigeOpcao"
    },
    {
      "code": "opcaoNaoEncontrada",
      "category": "notFound",
      "defaultTextEn": "The chosen supplier option was not found.",
      "i18nKey": "compras.errors.opcaoNaoEncontrada"
    },
    {
      "code": "statusInvalidoParaAutorizar",
      "category": "conflict",
      "defaultTextEn": "Only a purchase request awaiting authorization can be authorized.",
      "i18nKey": "compras.errors.statusInvalidoParaAutorizar"
    }
  ],
  "events": [],
  "transaction": true
} as const;

export default definition;
