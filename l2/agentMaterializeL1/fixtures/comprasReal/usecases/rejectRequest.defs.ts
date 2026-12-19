/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/rejectRequest.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "rejectRequest",
  "description": "Reject a purchase request with a rejection reason.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.defs.ts",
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
      "name": "details.motivoRejeicao",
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
    }
  ],
  "writes": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "update",
      "fields": [
        "status",
        "details.motivoRejeicao"
      ]
    }
  ],
  "rules": [
    {
      "rule": "rejeicaoExigeMotivo",
      "how": "Refuse the rejection when details.motivoRejeicao is not informed; otherwise move the request to status rejeitada and record details.motivoRejeicao."
    }
  ],
  "access": [
    {
      "actor": "gerenteCompras",
      "how": "May reject a purchase request that is awaiting authorization by recording the rejection reason."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "rejeicaoExigeMotivo",
      "category": "ruleViolation",
      "defaultTextEn": "A purchase request can only be rejected when the manager informs the reason.",
      "i18nKey": "compras.errors.rejeicaoExigeMotivo"
    },
    {
      "code": "solicitacaoNotFound",
      "category": "notFound",
      "defaultTextEn": "Purchase request not found.",
      "i18nKey": "compras.errors.solicitacaoNotFound"
    },
    {
      "code": "versionConflict",
      "category": "conflict",
      "defaultTextEn": "The purchase request was changed by someone else; reload and try again.",
      "i18nKey": "compras.errors.versionConflict"
    },
    {
      "code": "invalidState",
      "category": "conflict",
      "defaultTextEn": "The purchase request is not awaiting authorization and cannot be rejected.",
      "i18nKey": "compras.errors.invalidState"
    }
  ],
  "events": [],
  "transaction": true
} as const;

export default definition;
