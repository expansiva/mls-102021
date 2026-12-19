/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/viewSupplier.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "viewSupplier",
  "description": "Read one supplier with its identification, company data and linked products.",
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
    }
  ],
  "output": [
    {
      "name": "fornecedor",
      "type": "Fornecedor",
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
        "details.compras.precos[].produtoId"
      ]
    }
  ],
  "writes": [],
  "rules": [],
  "access": [
    {
      "actor": "comprador",
      "how": "Reads the full supplier record with its identification, company data and the linked product prices."
    },
    {
      "actor": "gerenteCompras",
      "how": "Reads the full supplier record with its identification, company data and the linked product prices when searching suppliers and following the purchasing dashboard."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "supplierNotFound",
      "category": "notFound",
      "defaultTextEn": "Supplier not found.",
      "i18nKey": "compras.errors.supplierNotFound"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
