/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/listSuppliers.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "listSuppliers",
  "description": "List the organization suppliers with filters and pagination.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/FornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Fornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Produto.defs.ts",
    "_102047_/l4/compras/access.defs.ts"
  ],
  "input": [
    {
      "name": "nome",
      "type": "string",
      "required": false
    },
    {
      "name": "cnpj",
      "type": "string",
      "required": false
    }
  ],
  "output": [
    {
      "name": "fornecedores",
      "type": "Fornecedor[]",
      "required": true
    },
    {
      "name": "produtos",
      "type": "Produto[]",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "FornecedorPort",
      "function": "locate_byName",
      "args": [
        "nome"
      ]
    },
    {
      "port": "FornecedorPort",
      "function": "locate_byDocument",
      "args": [
        "\"CNPJ\"",
        "cnpj"
      ]
    },
    {
      "port": "ProdutoPort",
      "function": "read_byId",
      "args": [
        "details.compras.precos.produtoId"
      ]
    }
  ],
  "writes": [],
  "rules": [],
  "access": [
    {
      "actor": "comprador",
      "how": "May list the organization suppliers and read the products referenced by their prices."
    },
    {
      "actor": "gerenteCompras",
      "how": "May list the organization suppliers and read the products referenced by their prices."
    }
  ],
  "gaps": [
    {
      "name": "l4Gap.listAllFornecedores",
      "text": "The L4 defines locate.byName and locate.byDocument for Fornecedor but no operation that lists every supplier of the organization; when neither nome nor cnpj is provided the operation cannot obtain the supplier rows."
    }
  ],
  "errors": [
    {
      "code": "l4Gap.listAllFornecedores",
      "category": "unavailable",
      "defaultTextEn": "The L4 does not define how to list all suppliers of the organization without a name or document filter.",
      "i18nKey": "compras.errors.l4Gap.listAllFornecedores"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
