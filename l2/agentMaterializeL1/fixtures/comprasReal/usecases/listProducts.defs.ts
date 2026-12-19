/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/listProducts.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "listProducts",
  "description": "List the products visible to the buyer with filters and pagination.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Produto.defs.ts",
    "_102047_/l4/compras/access.defs.ts"
  ],
  "input": [
    {
      "name": "nome",
      "type": "string",
      "required": false
    }
  ],
  "output": [
    {
      "name": "products",
      "type": "Produto[]",
      "required": true
    },
    {
      "name": "page",
      "type": "number",
      "required": true
    },
    {
      "name": "pageSize",
      "type": "number",
      "required": true
    },
    {
      "name": "hasMore",
      "type": "boolean",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "ProdutoPort",
      "function": "locate_byName",
      "args": [
        "nome"
      ]
    }
  ],
  "writes": [],
  "rules": [],
  "access": [
    {
      "actor": "comprador",
      "how": "The comprador lists the products of the organization to choose what to buy when opening a request."
    }
  ],
  "gaps": [
    {
      "name": "l4Gap.whichProductsAreVisibleToTheBuyerInTheOrganization",
      "text": "The L4 defines Produto.locate.byName to find products by name but no operation that lists every product of the organization; when input.nome is not provided the use case cannot obtain the product rows visible to the buyer."
    }
  ],
  "errors": [
    {
      "code": "l4Gap.whichProductsAreVisibleToTheBuyerInTheOrganization",
      "category": "unavailable",
      "defaultTextEn": "The L4 does not define how to list the products visible to the buyer without a name filter.",
      "i18nKey": "compras.errors.l4Gap.whichProductsAreVisibleToTheBuyerInTheOrganization"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
