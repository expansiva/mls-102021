/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/linkProductsToSupplier.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "linkProductsToSupplier",
  "description": "Update a supplier's linked products and contact channels.",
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
      "name": "precos.produtoId",
      "type": "string",
      "required": true
    },
    {
      "name": "precos.precoUnitario",
      "type": "string",
      "required": true
    },
    {
      "name": "precos.moeda",
      "type": "string",
      "required": true
    },
    {
      "name": "contacts.contactType",
      "type": "string",
      "required": true
    },
    {
      "name": "contacts.value",
      "type": "string",
      "required": true
    }
  ],
  "output": [
    {
      "name": "fornecedor",
      "type": "Fornecedor",
      "required": true
    },
    {
      "name": "produtos.produtoId",
      "type": "string",
      "required": true
    },
    {
      "name": "produtos.nome",
      "type": "string",
      "required": true
    },
    {
      "name": "produtos.precoUnitario",
      "type": "string",
      "required": true
    },
    {
      "name": "produtos.moeda",
      "type": "string",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "FornecedorPort",
      "function": "read_byId",
      "args": [
        "id"
      ]
    },
    {
      "port": "ProdutoPort",
      "function": "read_byId",
      "args": [
        "precos.produtoId"
      ]
    }
  ],
  "writes": [
    {
      "port": "FornecedorPort",
      "function": "edit_moduleNamespace",
      "fields": [
        "details.compras.precos.moeda",
        "details.compras.precos.precoUnitario",
        "details.compras.precos.produtoId"
      ]
    }
  ],
  "rules": [],
  "access": [
    {
      "actor": "comprador",
      "how": "The buyer links the products the supplier provides with their combined unit price and currency and adds the supplier's contact channels."
    }
  ],
  "gaps": [
    {
      "name": "l4Gap.contactType",
      "text": "The L4 does not define a contactType field on the Fornecedor contact channels; FornecedorPort.link_contact accepts only the contact value, so the channel type required to store each item of input.contacts cannot be persisted."
    }
  ],
  "errors": [
    {
      "code": "l4Gap.contactType",
      "category": "unavailable",
      "defaultTextEn": "The contact channel type is not defined by the L4 and cannot be stored.",
      "i18nKey": "compras.errors.l4Gap.contactType"
    },
    {
      "code": "FornecedorNotFound",
      "category": "notFound",
      "defaultTextEn": "Supplier not found.",
      "i18nKey": "compras.errors.FornecedorNotFound"
    },
    {
      "code": "VersionConflict",
      "category": "conflict",
      "defaultTextEn": "The supplier record changed since it was read; reload and try again.",
      "i18nKey": "compras.errors.VersionConflict"
    }
  ],
  "events": [],
  "transaction": true
} as const;

export default definition;
