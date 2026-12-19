/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/sendRequest.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "sendRequest",
  "description": "Send a completed purchase request for authorization.",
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
    }
  ],
  "output": [
    {
      "name": "numero",
      "type": "string",
      "required": true
    },
    {
      "name": "status",
      "type": "string",
      "required": true
    },
    {
      "name": "produto",
      "type": "string",
      "required": true
    },
    {
      "name": "fornecedor",
      "type": "string",
      "required": false
    },
    {
      "name": "dataNecessaria",
      "type": "string",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "read_byId",
      "args": [
        "id"
      ]
    },
    {
      "port": "SolicitacaoCompraPort",
      "function": "read_mdmRecord",
      "args": [
        "produtoId"
      ]
    }
  ],
  "writes": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "transition",
      "fields": []
    }
  ],
  "rules": [
    {
      "rule": "solicitacaoCompletaParaEnvio",
      "how": "Before transitioning, the body reads the solicitacao and checks that produtoId, details.quantidade, details.justificativa and dataNecessaria are all present; if any of them is missing it refuses to send."
    }
  ],
  "access": [
    {
      "actor": "comprador",
      "how": "May send a completed purchase request, moving it from rascunho to aguardandoAutorizacao."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "solicitacaoNaoEncontrada",
      "category": "notFound",
      "defaultTextEn": "The purchase request was not found.",
      "i18nKey": "compras.errors.solicitacaoNaoEncontrada"
    },
    {
      "code": "solicitacaoIncompletaParaEnvio",
      "category": "ruleViolation",
      "defaultTextEn": "The purchase request is incomplete and cannot be sent for authorization.",
      "i18nKey": "compras.errors.solicitacaoIncompletaParaEnvio"
    },
    {
      "code": "versaoConflitante",
      "category": "conflict",
      "defaultTextEn": "The purchase request was modified by another user; reload and try again.",
      "i18nKey": "compras.errors.versaoConflitante"
    }
  ],
  "events": [],
  "transaction": true
} as const;

export default definition;
