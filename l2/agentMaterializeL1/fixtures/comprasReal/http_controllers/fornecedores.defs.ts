/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/fornecedores.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "fornecedores",
  "contract": "_102047_/l2/compras/web/contracts/fornecedores.defs.ts",
  "routes": [
    {
      "route": "compras.fornecedores.listarFornecedores",
      "function": "compras_fornecedores_listarFornecedores",
      "contract": "_102047_/l2/compras/web/contracts/fornecedores.defs.ts",
      "needs": [
        "List the suppliers controlled by input.page and input.pageSize, and return each supplier with its id, name, CNPJ (docId), status and its list of precos.",
        "For each preco on each supplier, return the product name read from the Produto record identified by precos.produtoId, alongside the precoUnitario and moeda of that preco."
      ],
      "usecases": [
        "listSuppliers"
      ]
    },
    {
      "route": "compras.fornecedores.buscarFornecedor",
      "function": "compras_fornecedores_buscarFornecedor",
      "contract": "_102047_/l2/compras/web/contracts/fornecedores.defs.ts",
      "needs": [
        "I need the Fornecedor records whose details.identification.name contains input.nome, from FornecedorPort.locate_byName, and I get back the matching Fornecedor rows.",
        "I need the Fornecedor record whose details.identification.docId equals input.cnpj, from FornecedorPort.locate_byDocument with docType CNPJ, and I get back that Fornecedor row.",
        "I need the matching Fornecedor rows paginated by input.page and input.pageSize, and I get back the page of rows plus hasMore.",
        "For each Fornecedor in the page, I need id, details.identification.name, details.identification.docId, details.identification.status, and the details.compras.precos collection with produtoId, precoUnitario and moeda, and I get them back in fornecedores.items.",
        "For each preco, I need the Produto record identified by details.compras.precos.produtoId, from ProdutoPort.read_byId, and I get back its details.identification.name for precos[].produto.details.identification.name."
      ],
      "usecases": [
        "listSuppliers"
      ]
    },
    {
      "route": "compras.fornecedores.obterFornecedor",
      "function": "compras_fornecedores_obterFornecedor",
      "contract": "_102047_/l2/compras/web/contracts/fornecedores.defs.ts",
      "needs": [
        "Read the Fornecedor by input.id and get its id, version, identification name, docId, countryCode and company legalName.",
        "After reading the Fornecedor, for each preco in its precos list, read the Produto by the preco's produtoId to obtain the product name.",
        "Return the Fornecedor with its identification data and the precos list carrying produtoId, precoUnitario, moeda and the product name."
      ],
      "usecases": [
        "viewSupplier"
      ]
    },
    {
      "route": "compras.fornecedores.cadastrarFornecedor",
      "function": "compras_fornecedores_cadastrarFornecedor",
      "contract": "_102047_/l2/compras/web/contracts/fornecedores.defs.ts",
      "needs": [
        "From input.details.identification.name, input.details.identification.docId, input.details.identification.countryCode and input.details.company.legalName, create the Fornecedor in the organization with document type CNPJ and the compras.Fornecedor role; the engine assigns the id, the version and the Active status.",
        "Refuse the creation when details.company.legalName is absent (rule-company-legal-name-required).",
        "From input.contacts, for each ContactChannelInput, store the contact channel type and value on the created Fornecedor.",
        "After the write, read the Fornecedor by the created id and return it with id, version, the informed identification and company data, and an empty precos list with the product name behind each preco."
      ],
      "usecases": [
        "registerSupplier"
      ]
    },
    {
      "route": "compras.fornecedores.vincularProdutos",
      "function": "compras_fornecedores_vincularProdutos",
      "contract": "_102047_/l2/compras/web/contracts/fornecedores.defs.ts",
      "needs": [
        "I need the Fornecedor record identified by input.id and input.version, with its identification and company data, for the optimistic update before writing.",
        "I need to update the compras namespace of the Fornecedor identified by input.id and input.version, storing for each item of input.precos the product id, the unit price and the currency.",
        "I need to store the contact channels of input.contacts through the platform, each with its contactType and value.",
        "After the write, I need the updated Fornecedor record with the linked products, each one with the product name read by its product id, the unit price and the currency."
      ],
      "usecases": [
        "linkProductsToSupplier"
      ]
    }
  ]
} as const;
