/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/viewProduct.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "viewProduct",
  "description": "Read one product with its name and unit of measure.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Produto.defs.ts",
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
      "name": "id",
      "type": "string",
      "required": true
    },
    {
      "name": "details.identification.name",
      "type": "string",
      "required": true
    },
    {
      "name": "details.product.unitOfMeasure",
      "type": "string",
      "required": false
    }
  ],
  "reads": [
    {
      "port": "ProdutoPort",
      "function": "read_byId",
      "args": [
        "input.id"
      ]
    }
  ],
  "writes": [],
  "rules": [],
  "access": [
    {
      "actor": "comprador",
      "how": "Reads a product by id to fill its name and unit of measure on purchase request and order screens."
    },
    {
      "actor": "gerenteCompras",
      "how": "Reads a product by id to show its name and unit of measure on requests, orders and the dashboard."
    },
    {
      "actor": "almoxarife",
      "how": "Reads a product by id to confer the product name and unit of measure when recording a receipt."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "productNotFound",
      "category": "notFound",
      "defaultTextEn": "Product not found.",
      "i18nKey": "compras.errors.productNotFound"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
