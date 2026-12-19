/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/listRequests.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "listRequests",
  "description": "List the purchase requests with filters, options and product and supplier names.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/FornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/OpcaoFornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Fornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/OpcaoFornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Produto.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.defs.ts",
    "_102047_/l4/compras/access.defs.ts",
    "_102047_/l4/compras/rules.defs.ts"
  ],
  "input": [
    {
      "name": "vista",
      "type": "string",
      "required": true
    },
    {
      "name": "id",
      "type": "string",
      "required": false
    },
    {
      "name": "produtoId",
      "type": "string",
      "required": false
    },
    {
      "name": "status",
      "type": "string",
      "required": false
    },
    {
      "name": "dataNecessariaInicio",
      "type": "string",
      "required": false
    },
    {
      "name": "dataNecessariaFim",
      "type": "string",
      "required": false
    },
    {
      "name": "fornecedorId",
      "type": "string",
      "required": false
    }
  ],
  "output": [
    {
      "name": "solicitacoes",
      "type": "SolicitacaoCompra[]",
      "required": true
    },
    {
      "name": "produtos",
      "type": "Produto[]",
      "required": true
    },
    {
      "name": "opcoes",
      "type": "OpcaoFornecedor[]",
      "required": true
    },
    {
      "name": "fornecedoresDasOpcoes",
      "type": "Fornecedor[]",
      "required": true
    },
    {
      "name": "fornecedoresEscolhidos",
      "type": "Fornecedor[]",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "locate_byColumn",
      "args": [
        "Equality filters for the selected view. For pendentes, use only status aguardandoAutorizacao. For comprador, use the supplied id, produtoId and status, omitting absent filters. For gerente, use the supplied produtoId and status, defaulting absent status to aguardandoAutorizacao. Do not put range bounds into the equality predicate. Use only the organization-scoped port from the acting context.",
        "{ field: \"id\", direction: \"asc\" }",
        "Internal positive batch size, independent of HTTP pagination",
        "Internal scan position, initially zero; advance by the number of rows returned and continue until an empty batch. For comprador and gerente, keep only rows whose dataNecessaria meets each supplied inclusive bound. The gerente route maps periodoInicio and periodoFim to these bounds."
      ]
    },
    {
      "port": "OpcaoFornecedorPort",
      "function": "listByForeignKey",
      "args": [
        "\"solicitacaoCompraId\"",
        "The request id, for each gerente or pendentes candidate remaining after the request filters. In gerente, when fornecedorId is supplied, retain the request only if at least one of its options has that fornecedorId. Retain all options of each matching request, not just the matching option."
      ]
    },
    {
      "port": "OpcaoFornecedorPort",
      "function": "read_byId",
      "args": [
        "The retained request's opcaoEscolhidaId, only in the comprador view and only when present. Verify that the option belongs to the request; use it only to resolve the supplier, not as buyer output."
      ]
    },
    {
      "port": "ProdutoPort",
      "function": "read_byId",
      "args": [
        "Each retained request's produtoId; return each product once by id. A missing referenced product is produtoNaoEncontrado."
      ]
    },
    {
      "port": "FornecedorPort",
      "function": "read_byId",
      "args": [
        "The fornecedorId of each returned option in gerente or pendentes, or of each resolved chosen option in comprador. A missing referenced supplier is fornecedorNaoEncontrado."
      ]
    }
  ],
  "writes": [],
  "rules": [
    {
      "rule": "maxTresOpcoesPorSolicitacao",
      "how": "Read the persisted researched options for each request. The maximum of three is an invariant of option creation; listing neither adds options nor silently truncates stored rows."
    }
  ],
  "access": [
    {
      "actor": "comprador",
      "how": "May use only vista comprador, within the acting organization. May read requests, products and the supplier reached through the request's chosen option. The option lookup is internal to that relationship traversal; do not expose option records or scan other options for this view. Return the chosen suppliers in the same order as the subset of returned requests with opcaoEscolhidaId, repeating suppliers if necessary so the adapter can associate them before slicing the response. Requests without a chosen option have no supplier. The buyer route adapter applies HTTP pagination to the filtered ordered requests and joins product and supplier names."
    },
    {
      "actor": "gerenteCompras",
      "how": "May use vista gerente or pendentes, within the acting organization, with options and product and supplier masters. The manager search adapter joins options by solicitacaoCompraId and suppliers by fornecedorId and projects quantidade from details.quantidade. The panel adapter paginates the filtered ordered requests and joins all options and names for the requested page. In both views fornecedoresEscolhidos is unused."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "vistaInvalida",
      "category": "ruleViolation",
      "defaultTextEn": "The request list view must be comprador, gerente, or pendentes.",
      "i18nKey": "compras.errors.vistaInvalida"
    },
    {
      "code": "statusInvalido",
      "category": "ruleViolation",
      "defaultTextEn": "The purchase request status is not recognized.",
      "i18nKey": "compras.errors.statusInvalido"
    },
    {
      "code": "acessoNegado",
      "category": "forbidden",
      "defaultTextEn": "The actor cannot use this purchase request list view in the current organization.",
      "i18nKey": "compras.errors.acessoNegado"
    },
    {
      "code": "produtoNaoEncontrado",
      "category": "notFound",
      "defaultTextEn": "A product referenced by a listed purchase request was not found.",
      "i18nKey": "compras.errors.produtoNaoEncontrado"
    },
    {
      "code": "opcaoEscolhidaNaoEncontrada",
      "category": "notFound",
      "defaultTextEn": "The chosen supplier option was not found for the listed purchase request.",
      "i18nKey": "compras.errors.opcaoEscolhidaNaoEncontrada"
    },
    {
      "code": "fornecedorNaoEncontrado",
      "category": "notFound",
      "defaultTextEn": "A supplier referenced by a listed purchase request was not found.",
      "i18nKey": "compras.errors.fornecedorNaoEncontrado"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
