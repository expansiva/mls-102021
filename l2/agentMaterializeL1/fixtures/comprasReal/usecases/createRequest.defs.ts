/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/createRequest.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "createRequest",
  "description": "Create a purchase request with product, quantity, justification and required date.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Produto.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.defs.ts",
    "_102047_/l4/compras/access.defs.ts"
  ],
  "input": [
    {
      "name": "produtoId",
      "type": "string",
      "required": true
    },
    {
      "name": "dataNecessaria",
      "type": "string",
      "required": true
    },
    {
      "name": "details.quantidade",
      "type": "number",
      "required": true
    },
    {
      "name": "details.justificativa",
      "type": "string",
      "required": true
    }
  ],
  "output": [
    {
      "name": "request",
      "type": "SolicitacaoCompra",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "sequence_next",
      "args": []
    },
    {
      "port": "ProdutoPort",
      "function": "read_byId",
      "args": [
        "produtoId"
      ]
    }
  ],
  "writes": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "create",
      "fields": [
        "dataNecessaria",
        "details.justificativa",
        "details.quantidade",
        "numero",
        "produtoId",
        "status"
      ]
    }
  ],
  "rules": [],
  "access": [
    {
      "actor": "comprador",
      "how": "The comprador opens a new purchase request with the product, the quantity, the justification and the required date; the request is created in the rascunho status."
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
  "transaction": true
} as const;

export default definition;
